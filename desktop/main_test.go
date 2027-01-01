package main

import (
	"bytes"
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

func TestUpgradePreservesProfileAndIgnoresOldUpdater(t *testing.T) {
	dir := t.TempDir()
	if err := os.Mkdir(filepath.Join(dir, "Profile"), 0700); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"updates.txt", "edition.json", "cached.html", "Gambit.html", "Profile/save"} {
		if err := os.WriteFile(filepath.Join(dir, name), []byte("previous edition"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	dst, err := install(dir)
	if err != nil || !matchesPage(dst) {
		t.Fatal("embedded page not activated", err)
	}
	if data, err := os.ReadFile(filepath.Join(dir, "Profile/save")); err != nil || string(data) != "previous edition" {
		t.Fatal("profile lost")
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
