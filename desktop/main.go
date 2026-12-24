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
	if err == nil {
		err = tmp.Sync()
	}
	closed := tmp.Close()
	if err != nil {
		return err
	}
	if closed != nil {
		return closed
	}
	return os.Rename(tmp.Name(), dst)
}

func writeDiagnostic(dir, line string) {
	if os.MkdirAll(dir, 0700) != nil {
		return
	}
	path := filepath.Join(dir, "diagnostics.log")
	if info, err := os.Stat(path); err == nil && info.Size()+int64(len(line)) > 256*1024 {
		if os.Rename(path, path+".1") != nil {
			return
		}
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_APPEND|os.O_WRONLY, 0600)
	if err != nil {
		return
	}
	defer f.Close()
	_, _ = f.WriteString(line)
}
