package main

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestInstall(t *testing.T) {
	dir := t.TempDir()
	dst, err := install(dir)
	if err != nil {
		t.Fatal(err)
	}
	if err = os.WriteFile(dst, []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err = install(dir); err != nil {
		t.Fatal(err)
	}
	got, err := os.ReadFile(dst)
	if err != nil || !bytes.Equal(got, page) || !bytes.Contains(got, []byte("window.gambitFiles=")) {
		t.Fatal("invalid embedded edition")
	}
}

func TestUpdates(t *testing.T) {
	// Keep the historical upgrade fixture independent of the release version.
	installed := version
	version = "5.6.0"
	t.Cleanup(func() { version = installed })
	dir := t.TempDir()
	offline := func(string, int64) ([]byte, error) { return nil, os.ErrNotExist }
	if !bytes.Equal(updated(dir, func(string, int64) ([]byte, error) { panic("network disabled") }), page) {
		t.Fatal("default")
	}
	os.WriteFile(filepath.Join(dir, "updates.txt"), []byte("user/project"), 0600)
	payload := []byte("Gambit · 5.7.0< window.gambitFiles=")
	get := func(url string, _ int64) ([]byte, error) {
		if strings.Contains(url, "api.github.com") {
			return []byte(fmt.Sprintf(`{"tag_name":"v5.7.0","assets":[{"name":"Gambit.gambit","digest":"sha256:%x"}]}`, sha256.Sum256(payload))), nil
		}
		return payload, nil
	}
	if !bytes.Equal(updated(dir, get), payload) || !bytes.Equal(updated(dir, offline), payload) {
		t.Fatal("offline cache")
	}
	// An interrupted update must not destroy the active payload.
	os.WriteFile(filepath.Join(dir, "cached-next.html"), []byte("partial"), 0600)
	if !bytes.Equal(updated(dir, offline), payload) {
		t.Fatal("interrupted download lost active cache")
	}
	next := bytes.ReplaceAll(payload, []byte("5.7.0"), []byte("5.8.0"))
	upgrade := func(url string, _ int64) ([]byte, error) {
		if strings.Contains(url, "api.github.com") {
			return []byte(fmt.Sprintf("{\"tag_name\":\"v5.8.0\",\"assets\":[{\"name\":\"Gambit.gambit\",\"digest\":\"sha256:%x\"}]}", sha256.Sum256(next))), nil
		}
		return next, nil
	}
	if !bytes.Equal(updated(dir, upgrade), next) || !bytes.Equal(updated(dir, offline), next) {
		t.Fatal("alternate cache")
	}
	if data, _ := os.ReadFile(filepath.Join(dir, "cached.html")); !bytes.Equal(data, payload) {
		t.Fatal("previous payload overwritten")
	}
	os.WriteFile(filepath.Join(dir, "cached-next.html"), []byte("corrupted"), 0600)
	if !bytes.Equal(updated(dir, offline), payload) {
		t.Fatal("previous edition unavailable")
	}
	os.WriteFile(filepath.Join(dir, "cached.html"), []byte("corrupt too"), 0600)
	if !bytes.Equal(updated(dir, offline), page) {
		t.Fatal("embedded rollback")
	}
	if newer("4.3.0", "5.7.0") || newer("4.5.0-rc", "4.3.0") {
		t.Fatal("version")
	}
}

func TestDiagnostics(t *testing.T) {
	dir := t.TempDir()
	path := filepath.Join(dir, "diagnostics.log")
	writeDiagnostic(dir, strings.Repeat("a", 256*1024))
	writeDiagnostic(dir, "next")
	got, err := os.ReadFile(path)
	if err != nil || string(got) != "next" {
		t.Fatal("current log", err)
	}
	old, err := os.Stat(path + ".1")
	if err != nil || old.Size() != 256*1024 {
		t.Fatal("previous log", err)
	}
	writeDiagnostic(path, "unwritable")
}
