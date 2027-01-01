package main

import (
	"crypto/sha256"
	"errors"
	"fmt"
	webview "github.com/jchv/go-webview2"
	"golang.org/x/sys/windows/registry"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
	"syscall"
	"time"
	"unsafe"
)

func hideConsole(c *exec.Cmd) { c.SysProcAttr = &syscall.SysProcAttr{HideWindow: true} }

const uninstallKey = `Software\Microsoft\Windows\CurrentVersion\Uninstall\GambitChess`

func registerApp(dst, keyName string) error {
	key, _, err := registry.CreateKey(registry.CURRENT_USER, keyName, registry.SET_VALUE)
	if err != nil {
		return err
	}
	defer key.Close()
	for name, value := range map[string]string{
		"DisplayName": "Gambit Chess", "DisplayVersion": version, "DisplayIcon": dst,
		"UninstallString": "\"" + dst + "\" --uninstall",
	} {
		if err := key.SetStringValue(name, value); err != nil {
			return err
		}
	}
	return nil
}

func diagnostic(event string) {
	base, err := os.UserConfigDir()
	if err != nil {
		return
	}
	writeDiagnostic(filepath.Join(base, "GambitChess"), time.Now().UTC().Format(time.RFC3339)+" "+event+"\n")
}

func fail(err error) {
	diagnostic(err.Error())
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
	// Expose only the application directory, never a path supplied by web content.
	w.Bind("gambitOpenStorage", func() error {
		cmd := exec.Command(filepath.Join(os.Getenv("SystemRoot"), "explorer.exe"), dir)
		if err := cmd.Start(); err != nil {
			return err
		}
		return cmd.Process.Release()
	})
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
	remove := len(os.Args) == 2 && os.Args[1] == "--uninstall"
	if err != nil || (!remove && !strings.EqualFold(filepath.Base(exe), "Gambit-Setup-x64.exe")) {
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
	err = runSetup(base, exe, dst, uninstallKey, remove, box)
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
	diagnostic("Starting " + version)
	if err := cleanupRemoved(dir); err != nil {
		diagnostic(err.Error())
	}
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

func runSetup(base, exe, dst, keyName string, remove bool, box func(string, uintptr) uintptr) error {
	var err error
	choice := uintptr(7)
	if !remove {
		choice = box("Yes — Install or update Gambit in your Start menu.\nNo — Remove Gambit from the Start menu.\nCancel — Exit setup.\n\nSaved games remain on this PC.", 3|32)
	}
	switch choice {
	case 6:
		err = installApp(exe, dst, keyName, registerApp)
		if err == nil {
			diagnostic("Installed " + version)
			box("Installed. Open Gambit from the Start menu.", 64)
		}
	case 7:
		if box("Remove the installed Gambit app? Saved games will be kept.", 4|32) != 6 {
			return nil
		}
		if strings.EqualFold(exe, dst) {
			// Windows locks a running image. Move it outside Start until the next launch.
			err = stageRemoval(dst, filepath.Join(base, "GambitChess"))
		} else {
			err = os.Remove(dst)
		}
		if !strings.EqualFold(exe, dst) && os.IsNotExist(err) {
			err = nil
		}
		if err == nil {
			err = registry.DeleteKey(registry.CURRENT_USER, keyName)
			if err == registry.ErrNotExist {
				err = nil
			}
			if err == nil {
				diagnostic("Removed " + version)
				box("Gambit removed.", 64)
			}
		}
	}
	return err
}

func installApp(exe, dst, keyName string, register func(string, string) error) error {
	if err := os.MkdirAll(filepath.Dir(dst), 0700); err != nil {
		return err
	}
	data, err := os.ReadFile(exe)
	if err != nil {
		return err
	}
	old, readErr := os.ReadFile(dst)
	if readErr != nil && !os.IsNotExist(readErr) {
		return readErr
	}
	if err := atomicWrite(dst, data); err != nil {
		return err
	}
	if err := register(dst, keyName); err != nil {
		if os.IsNotExist(readErr) {
			return errors.Join(err, os.Remove(dst))
		}
		return errors.Join(err, atomicWrite(dst, old))
	}
	return nil
}

// Windows keeps the uninstalling image open. Only retire an image we can
// identify on the next launch, without touching unrelated files in the profile.
func removedName(data []byte) string {
	return fmt.Sprintf(".gambit-removed-%x.tmp", sha256.Sum256(data))
}
func stageRemoval(exe, dir string) error {
	data, err := os.ReadFile(exe)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(dir, 0700); err != nil {
		return err
	}
	target := filepath.Join(dir, removedName(data))
	if _, err := os.Lstat(target); !os.IsNotExist(err) {
		return fmt.Errorf("removal destination unavailable: %s", target)
	}
	return os.Rename(exe, target)
}
func cleanupRemoved(dir string) error {
	files, err := os.ReadDir(dir)
	if err != nil {
		return err
	}
	for _, file := range files {
		if !file.Type().IsRegular() || !strings.HasPrefix(file.Name(), ".gambit-removed-") || !strings.HasSuffix(file.Name(), ".tmp") {
			continue
		}
		path := filepath.Join(dir, file.Name())
		data, err := os.ReadFile(path)
		if err != nil {
			return err
		}
		if file.Name() == removedName(data) {
			if err := os.Remove(path); err != nil {
				return err
			}
		}
	}
	return nil
}
