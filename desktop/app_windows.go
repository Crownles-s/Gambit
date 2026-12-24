package main

import (
	"fmt"
	webview "github.com/jchv/go-webview2"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"unsafe"
)

func hideConsole(c *exec.Cmd) { c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true} }
func fail(err error) {
	msg, _ := syscall.UTF16PtrFromString(err.Error())
	title, _ := syscall.UTF16PtrFromString("Gambit")
	syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(msg)), uintptr(unsafe.Pointer(title)), 16)
}
func launch(file, dir string) {
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	w := webview.NewWithOptions(webview.WebViewOptions{AutoFocus: true, DataPath: filepath.Join(dir, "Profile"), WindowOptions: webview.WindowOptions{Title: "Gambit · Jonathan", Width: 1180, Height: 800, Center: true}})
	if w == nil {
		fail(fmt.Errorf("Install the Microsoft Edge WebView2 Runtime for Windows x64, then reopen Gambit."))
		return
	}
	defer w.Destroy()
	w.Bind("gambitFullscreen", displayMode(uintptr(w.Window())))
	u := url.URL{Scheme: "file", Path: "/" + filepath.ToSlash(file)}
	lib := &library{root: filepath.Join(dir, "Syzygy")}
	if err := lib.install(); err == nil {
		defer lib.close()
		w.Bind("gambitProbe", lib.query)
		w.Bind("gambitTables", lib.manage)
	} else {
		fail(fmt.Errorf("Offline tables unavailable: %v", err))
	}
	w.Navigate(u.String())
	w.Run()
}

// The setup edition is the same self-contained app with a different name.
func setup() bool {
	exe, err := os.Executable()
	if err != nil || !strings.EqualFold(filepath.Base(exe), "Gambit-Setup-x64.exe") {
		return false
	}
	base, err := os.UserConfigDir()
	if err != nil {
		fail(err)
		return true
	}
	dst := filepath.Join(base, "Microsoft", "Windows", "Start Menu", "Programs", "Gambit Chess", "Gambit.exe")
	box := func(msg string, flags uintptr) uintptr {
		m, _ := syscall.UTF16PtrFromString(msg)
		t, _ := syscall.UTF16PtrFromString("Gambit Setup")
		result, _, _ := syscall.NewLazyDLL("user32.dll").NewProc("MessageBoxW").Call(0, uintptr(unsafe.Pointer(m)), uintptr(unsafe.Pointer(t)), flags)
		return result
	}
	switch box("Yes — Install or update Gambit in your Start menu.\nNo — Remove Gambit from the Start menu.\nCancel — Exit setup.\n\nSaved games remain on this PC.", 3|32) {
	case 6:
		if err = os.MkdirAll(filepath.Dir(dst), 0700); err == nil {
			var data []byte
			data, err = os.ReadFile(exe)
			if err == nil {
				err = atomicWrite(dst, data)
			}
		}
		if err == nil {
			box("Installed. Open Gambit from the Start menu.", 64)
		}
	case 7:
		if box("Remove the installed Gambit app? Saved games will be kept.", 4|32) != 6 {
			return true
		}
		err = os.Remove(dst)
		if os.IsNotExist(err) {
			err = nil
		}
		if err == nil {
			box("Gambit removed.", 64)
		}
	}
	if err != nil {
		fail(err)
	}
	return true
}

func main() {
	enableDPI()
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
