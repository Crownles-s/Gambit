package main

import (
	"fmt"
	webview "github.com/jchv/go-webview2"
	"net/url"
	"path/filepath"
	"runtime"
	"syscall"
	"unsafe"
)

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
		fail(fmt.Errorf("Install Microsoft Edge WebView2 Runtime or open %s in your browser.", file))
		return
	}
	defer w.Destroy()
	u := url.URL{Scheme: "file", Path: "/" + filepath.ToSlash(file)}
	w.Navigate(u.String())
	w.Run()
}
