package main

import (
	"bufio"
	"bytes"
	"embed"
	"fmt"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

//go:embed tables/*.rtbw tables/*.rtbz tables/SOURCE-5.txt
var bundled embed.FS

//go:embed probe/probe.exe
var helper []byte
var allowedFen = regexp.MustCompile("^[KQRBNPkqrbnp1-8/]{15,78} [wb] - (-|[a-h][36]) [0-9]{1,2} [0-9]{1,8}$")

type library struct {
	mu                   sync.Mutex
	root, folder, status string
	running, cancel      bool
	cmd                  *exec.Cmd
	input                io.WriteCloser
	output               *bufio.Reader
}

func writeChanged(path string, data []byte) error {
	if old, e := os.ReadFile(path); e == nil && bytes.Equal(old, data) {
		return nil
	}
	return atomicWrite(path, data)
}
func (l *library) install() error {
	for _, sub := range []string{"base", "five"} {
		if e := os.MkdirAll(filepath.Join(l.root, sub), 0700); e != nil {
			return e
		}
	}
	entries, _ := bundled.ReadDir("tables")
	for _, item := range entries {
		name := item.Name()
		if !strings.Contains(name, ".rtb") {
			continue
		}
		data, _ := bundled.ReadFile("tables/" + name)
		if e := writeChanged(filepath.Join(l.root, "base", name), data); e != nil {
			return e
		}
	}
	return writeChanged(filepath.Join(l.root, "probe.exe"), helper)
}
func (l *library) close() {
	if l.cmd != nil {
		l.input.Close()
		l.cmd.Process.Kill()
		l.cmd.Wait()
		l.cmd = nil
	}
}
func (l *library) query(fen string) string {
	l.mu.Lock()
	defer l.mu.Unlock()
	if !allowedFen.MatchString(fen) {
		return ""
	}
	if l.cmd == nil {
		paths := "base;five"
		if l.folder != "" {
			paths += ";" + l.folder
		}
		c := exec.Command(filepath.Join(l.root, "probe.exe"), paths)
		c.Dir = l.root
		hideConsole(c)
		input, e := c.StdinPipe()
		if e != nil {
			return ""
		}
		out, e := c.StdoutPipe()
		if e != nil {
			return ""
		}
		if c.Start() != nil {
			return ""
		}
		l.cmd = c
		l.input = input
		l.output = bufio.NewReader(out)
	}
	if _, e := fmt.Fprintln(l.input, fen); e != nil {
		l.close()
		return ""
	}
	c := l.cmd
	timer := time.AfterFunc(4*time.Second, func() { c.Process.Kill() })
	line, e := l.output.ReadString('\n')
	timer.Stop()
	if e != nil {
		l.close()
		return ""
	}
	return strings.TrimSpace(line)
}
func fiveNames() []string {
	manifest, _ := bundled.ReadFile("tables/SOURCE-5.txt")
	var names []string
	for _, line := range strings.Fields(string(manifest)) {
		name := filepath.Base(line)
		if len(strings.Split(name, ".")[0]) == 6 {
			names = append(names, name)
		}
	}
	return names
}
func (l *library) manage(action, path string) map[string]any {
	l.mu.Lock()
	defer l.mu.Unlock()
	switch action {
	case "folder":
		path = strings.TrimSpace(path)
		if path != "" {
			if len(path) > 220 || !filepath.IsAbs(path) || len(filepath.VolumeName(path)) != 2 || strings.ContainsAny(path, ";\r\n") {
				return map[string]any{"error": "Use a local Windows drive and folder."}
			}
			files, _ := filepath.Glob(filepath.Join(path, "*.rtbw"))
			if len(files) == 0 {
				return map[string]any{"error": "Select a folder containing .rtbw files."}
			}
		}
		l.close()
		l.folder = path
	case "download":
		if !l.running {
			l.running = true
			l.cancel = false
			l.status = "Starting…"
			go l.download()
		}
	case "stop":
		l.cancel = true
	}
	return map[string]any{"folder": l.folder, "running": l.running, "status": l.status, "total": len(fiveNames())}
}
func (l *library) download() {
	status := "Five-piece tables ready"
	defer func() { l.mu.Lock(); defer l.mu.Unlock(); l.running = false; l.status = status; l.close() }()
	names := fiveNames()
	for i, n := range names {
		l.mu.Lock()
		stop := l.cancel
		l.status = fmt.Sprintf("%d / %d · %s", i+1, len(names), n)
		l.mu.Unlock()
		if stop {
			status = "Stopped · saved files kept"
			return
		}
		dst := filepath.Join(l.root, "five", n)
		if fi, e := os.Stat(dst); e == nil && fi.Size()%64 == 16 {
			continue
		}
		if e := fetchTable(n, dst); e != nil {
			status = "Paused at " + n + " · retry to resume"
			return
		}
	}
}
func fetchTable(name, dst string) error {
	ext := filepath.Ext(name)
	dir := "wdl"
	magic := []byte{0x71, 0xe8, 0x23, 0x5d}
	if ext == ".rtbz" {
		dir = "dtz"
		magic = []byte{0xd7, 0x66, 0x0c, 0xa5}
	}
	client := http.Client{Timeout: 10 * time.Minute, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	res, e := client.Get("https://tablebase.lichess.ovh/tables/standard/3-4-5-" + dir + "/" + name)
	if e != nil {
		return e
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return fmt.Errorf("HTTP %d", res.StatusCode)
	}
	header := make([]byte, 4)
	if _, e = io.ReadFull(res.Body, header); e != nil || !bytes.Equal(header, magic) {
		return fmt.Errorf("invalid table")
	}
	tmp, e := os.CreateTemp(filepath.Dir(dst), ".part-*")
	if e != nil {
		return e
	}
	defer os.Remove(tmp.Name())
	size, e := io.Copy(tmp, io.MultiReader(bytes.NewReader(header), io.LimitReader(res.Body, 512<<20)))
	closed := tmp.Close()
	if e != nil || closed != nil || size%64 != 16 || size > 512<<20 || (res.ContentLength >= 0 && size != res.ContentLength) {
		return fmt.Errorf("incomplete")
	}
	return os.Rename(tmp.Name(), dst)
}
