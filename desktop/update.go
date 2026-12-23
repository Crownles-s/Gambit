package main

import (
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"
)

var version = "5.0.1"
var repository = regexp.MustCompile(`^[a-zA-Z0-9][a-zA-Z0-9-]*/[a-zA-Z0-9][a-zA-Z0-9_.-]*$`)
var semver = regexp.MustCompile(`^(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})\.(0|[1-9][0-9]{0,5})$`)

func newer(a, b string) bool {
	if !semver.MatchString(a) || !semver.MatchString(b) {
		return false
	}
	for i, v := range strings.Split(a, ".") {
		x, _ := strconv.Atoi(v)
		y, _ := strconv.Atoi(strings.Split(b, ".")[i])
		if x != y {
			return x > y
		}
	}
	return false
}

type edition struct{ Repo, Version, Digest string }

func (e edition) valid(data []byte) bool {
	return newer(e.Version, version) && e.Digest == fmt.Sprintf("sha256:%x", sha256.Sum256(data)) && bytes.Contains(data, []byte("window.gambitFiles=")) && bytes.Contains(data, []byte("Gambit · "+e.Version+"<"))
}
func retrieve(url string, limit int64) ([]byte, error) {
	c := http.Client{Timeout: 5 * time.Second, CheckRedirect: func(req *http.Request, via []*http.Request) error {
		if len(via) > 3 || req.URL.Scheme != "https" || req.URL.Host != "release-assets.githubusercontent.com" {
			return http.ErrUseLastResponse
		}
		return nil
	}}
	res, err := c.Get(url)
	if err != nil {
		return nil, err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, fmt.Errorf("HTTP %d", res.StatusCode)
	}
	data, err := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if int64(len(data)) > limit {
		return nil, fmt.Errorf("oversize")
	}
	return data, err
}

// Only a locally configured repository can supply updates. Cache the verified
// application independently of the installed executable for offline rollback.
func updated(dir string, get func(string, int64) ([]byte, error)) []byte {
	path := func(s string) string { return filepath.Join(dir, s) }
	raw, _ := os.ReadFile(path("updates.txt"))
	repo := strings.TrimSpace(string(raw))
	if !repository.MatchString(repo) {
		return page
	}
	current := page
	v := version
	var old edition
	meta, _ := os.ReadFile(path("edition.json"))
	if json.Unmarshal(meta, &old) == nil && old.Repo == repo {
		if data, err := os.ReadFile(path("cached.html")); err == nil && old.valid(data) {
			current = data
			v = old.Version
		}
	}
	raw, err := get("https://api.github.com/repos/"+repo+"/releases/latest", 1<<20)
	if err != nil {
		return current
	}
	var release struct {
		Tag               string `json:"tag_name"`
		Draft, Prerelease bool
		Assets            []struct{ Name, Digest string }
	}
	if json.Unmarshal(raw, &release) != nil || release.Draft || release.Prerelease || !strings.HasPrefix(release.Tag, "v") {
		return current
	}
	next := strings.TrimPrefix(release.Tag, "v")
	if !newer(next, v) {
		return current
	}
	for _, a := range release.Assets {
		if a.Name != "Gambit.gambit" || !strings.HasPrefix(a.Digest, "sha256:") {
			continue
		}
		e := edition{repo, next, a.Digest}
		data, err := get("https://github.com/"+repo+"/releases/"+release.Tag+"/download/Gambit.gambit", 10<<20)
		if err != nil || !e.valid(data) {
			return current
		}
		info, _ := json.Marshal(e)
		if atomicWrite(path("cached.html"), data) == nil && atomicWrite(path("edition.json"), info) == nil {
			return data
		}
	}
	return current
}
