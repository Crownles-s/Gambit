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
	content := updated(dir, retrieve)
	dst := filepath.Join(dir, "Gambit.html")
	if current, err := os.ReadFile(dst); err == nil && bytes.Equal(content, current) {
		return dst, nil
	}
	return dst, atomicWrite(dst, content)
}
func atomicWrite(dst string, data []byte) error {
	tmp, err := os.CreateTemp(filepath.Dir(dst), ".gambit-*")
	if err != nil {
		return err
	}
	defer os.Remove(tmp.Name())
	_, err = tmp.Write(data)
	closed := tmp.Close()
	if err != nil {
		return err
	}
	if closed != nil {
		return closed
	}
	return os.Rename(tmp.Name(), dst)
}
func main() {
	dir, err := os.UserConfigDir()
	if err != nil {
		fail(err)
		return
	}
	dir = filepath.Join(dir, "GambitChess")
	if setup() {
		return
	}
	file, err := install(dir)
	if err != nil {
		fail(err)
		return
	}
	launch(file, dir)
}
