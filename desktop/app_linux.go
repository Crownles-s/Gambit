package main

import (
	"fmt"
	"net/url"
	"os"
	"os/exec"
)

func fail(err error) { fmt.Fprintln(os.Stderr, err); os.Exit(1) }
func launch(file, dir string) {
	u := url.URL{Scheme: "file", Path: file}
	for _, name := range []string{"google-chrome", "chromium", "chromium-browser", "microsoft-edge"} {
		if path, err := exec.LookPath(name); err == nil {
			if err = exec.Command(path, "--app="+u.String()).Run(); err == nil {
				return
			}
		}
	}
	if err := exec.Command("xdg-open", file).Run(); err != nil {
		fail(fmt.Errorf("Open %s manually (%w)", file, err))
	}
}
func setup() bool { return false }
