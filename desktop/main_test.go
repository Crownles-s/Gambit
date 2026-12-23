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
	dir := t.TempDir()
	offline := func(string, int64) ([]byte, error) { return nil, os.ErrNotExist }
	if !bytes.Equal(updated(dir, func(string, int64) ([]byte, error) { panic("network disabled") }), page) {
		t.Fatal("default")
	}
	os.WriteFile(filepath.Join(dir, "updates.txt"), []byte("user/project"), 0600)
	payload := []byte("Gambit · 4.10.0< window.gambitFiles=")
	get := func(url string, _ int64) ([]byte, error) {
		if strings.Contains(url, "api.github.com") {
			return []byte(fmt.Sprintf(`{"tag_name":"v4.10.0","assets":[{"name":"Gambit.gambit","digest":"sha256:%x"}]}`, sha256.Sum256(payload))), nil
		}
		return payload, nil
	}
	if !bytes.Equal(updated(dir, get), payload) || !bytes.Equal(updated(dir, offline), payload) {
		t.Fatal("offline cache")
	}
	os.WriteFile(filepath.Join(dir, "cached.html"), []byte("corrupted"), 0600)
	if !bytes.Equal(updated(dir, offline), page) {
		t.Fatal("rollback")
	}
	if newer("4.3.0", "4.10.0") || newer("4.5.0-rc", "4.3.0") {
		t.Fatal("version")
	}
}
