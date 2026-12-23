package main

import (
	"bytes"
	"os"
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
