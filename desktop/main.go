// Gambit keeps a stable local origin so WebView2 can retain profiles and training.
package main

import (
	"bytes"
	_ "embed"
	"os"
	"path/filepath"
)

//go:embed Gambit.html
var page []byte

func install(dir string) (string, error) {
	if err := os.MkdirAll(dir, 0700); err != nil {
		return "", err
	}
	dst := filepath.Join(dir, "Gambit.html")
	if current, err := os.ReadFile(dst); err == nil && bytes.Equal(page, current) {
		return dst, nil
	}
	tmp, err := os.CreateTemp(dir, ".gambit-*")
	if err != nil {
		return "", err
	}
	defer os.Remove(tmp.Name())
	_, err = tmp.Write(page)
	closed := tmp.Close()
	if err != nil {
		return "", err
	}
	if closed != nil {
		return "", closed
	}
	return dst, os.Rename(tmp.Name(), dst)
}
func main() {
	dir, err := os.UserConfigDir()
	if err != nil {
		fail(err)
		return
	}
	dir = filepath.Join(dir, "GambitChess")
	file, err := install(dir)
	if err != nil {
		fail(err)
		return
	}
	launch(file, dir)
}
