package main

import (
	webview "github.com/jchv/go-webview2"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"testing"
	"time"
)

func TestOfflineTables(t *testing.T) {
	lib := &library{root: t.TempDir()}
	if err := lib.install(); err != nil {
		t.Fatal(err)
	}
	defer lib.close()
	if lib.query("7k/8/4K3/8/1Q6/8/8/8 w - - 0 1") == "" {
		t.Fatal("offline KQvK probe failed")
	}
	if lib.query("invalid") != "" {
		t.Fatal("invalid position accepted")
	}
}

func TestNativeWindow(t *testing.T) {
	if os.Getenv("GAMBIT_WINDOW_TEST") != "1" {
		t.Skip("opt in to a temporary WebView2 window")
	}
	// Keep the profile alive until the WebView2 host and its children exit.
	dir := os.Getenv("GAMBIT_TEST_PROFILE")
	if dir == "" {
		dir = t.TempDir()
		exe, err := os.Executable()
		if err != nil {
			t.Fatal(err)
		}
		cmd := exec.Command(exe, "-test.run=^TestNativeWindow$")
		cmd.Env = append(os.Environ(), "GAMBIT_TEST_PROFILE="+dir)
		out, err := cmd.CombinedOutput()
		if err != nil {
			t.Fatalf("%v %s", err, out)
		}
		time.Sleep(time.Second)
		return
	}
	if filepath.Dir(filepath.Dir(dir)) != filepath.Clean(os.TempDir()) {
		t.Fatal("expected temporary profile")
	}
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	file, err := install(dir)
	if err != nil {
		t.Fatal(err)
	}
	w := webview.NewWithOptions(webview.WebViewOptions{DataPath: filepath.Join(dir, "Profile"), WindowOptions: webview.WindowOptions{Title: "Gambit smoke test", Width: 1024, Height: 768}})
	if w == nil {
		t.Fatal("WebView2 unavailable")
	}
	defer w.Destroy()
	result := "timeout"
	w.Bind("gambitFullscreen", displayMode(uintptr(w.Window())))
	w.Bind("windowResult", func(s string) { w.Dispatch(func() { result = s; w.Terminate() }) })
	w.Init(`window.addEventListener("load",async()=>{
 try {
 if(!location.href.startsWith("file:"))return;
 if(!window.gambitFiles || !document.getElementById("pref-workers"))throw Error("startup failed");
 if(!await gambitFullscreen(true) || await gambitFullscreen(false))throw Error("fullscreen failed");
 const ctx=new OfflineAudioContext(1,44100,44100);
 for(const name of ["./audio/0.mp3","./audio/1.mp3"]){
 const audio=await ctx.decodeAudioData(await (await fetch(window.gambitFiles[name])).arrayBuffer());
 if(!audio.length)throw Error("empty audio");
 }
 windowResult("ok");
 }catch(e){windowResult(String(e))}
})`)
	u := url.URL{Scheme: "file", Path: "/" + filepath.ToSlash(file)}
	w.Navigate(u.String())
	timer := time.AfterFunc(20*time.Second, func() { w.Dispatch(w.Terminate) })
	defer timer.Stop()
	w.Run()
	if result != "ok" {
		t.Fatal(result)
	}
}
