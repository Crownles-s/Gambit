package main

import (
	"bytes"
	"golang.org/x/sys/windows/registry"
	"os"
	"os/exec"
	"path/filepath"
	"testing"
)

// Use a unique test-only key and a disposable profile, never Start or Installed Apps.
func TestSetupLifecycle(t *testing.T) {
	base := t.TempDir()
	t.Setenv("APPDATA", base)
	profile := filepath.Join(base, "GambitChess", "Profile")
	if err := os.MkdirAll(profile, 0700); err != nil {
		t.Fatal(err)
	}
	save := filepath.Join(profile, "player")
	if err := os.WriteFile(save, []byte("sentinel"), 0600); err != nil {
		t.Fatal(err)
	}
	key := "Software\\GambitSetupTest-" + filepath.Base(base) + filepath.Base(filepath.Dir(base))
	if k, err := registry.OpenKey(registry.CURRENT_USER, key, registry.READ); err == nil {
		k.Close()
		t.Fatal("test key exists")
	}
	defer registry.DeleteKey(registry.CURRENT_USER, key)
	exe, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	dst := filepath.Join(base, "Apps", "Gambit.exe")
	run := func(choice, confirm uintptr) {
		t.Helper()
		err := runSetup(base, exe, dst, key, false, func(_ string, flags uintptr) uintptr {
			if flags == 3|32 {
				return choice
			}
			return confirm
		})
		if err != nil {
			t.Fatal(err)
		}
	}
	absent := func() {
		if _, err := os.Stat(dst); !os.IsNotExist(err) {
			t.Fatal("installed file remains")
		}
		if k, err := registry.OpenKey(registry.CURRENT_USER, key, registry.READ); err != registry.ErrNotExist {
			k.Close()
			t.Fatal("unexpected registration", err)
		}
	}
	run(2, 0)
	absent()
	run(6, 0)
	if err := os.WriteFile(dst, []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	run(6, 0)
	run(7, 7)
	want, _ := os.ReadFile(exe)
	got, err := os.ReadFile(dst)
	if err != nil || !bytes.Equal(got, want) {
		t.Fatal("upgrade failed", err)
	}
	k, err := registry.OpenKey(registry.CURRENT_USER, key, registry.QUERY_VALUE)
	if err != nil {
		t.Fatal(err)
	}
	command, _, err := k.GetStringValue("UninstallString")
	k.Close()
	if err != nil || command != "\""+dst+"\" --uninstall" {
		t.Fatal(command, err)
	}
	// Run the installed test image so Windows holds a real executable lock.
	cmd := exec.Command(dst, "-test.run=^TestInstalledRemoval$")
	cmd.Env = append(os.Environ(), "GAMBIT_TEST_KEY="+key)
	if output, err := cmd.CombinedOutput(); err != nil {
		t.Fatalf("%v %s", err, output)
	}
	absent()
	dir := filepath.Join(base, "GambitChess")
	marker := filepath.Join(dir, ".gambit-removed-unrelated.tmp")
	if err := os.WriteFile(marker, []byte("preserve"), 0600); err != nil {
		t.Fatal(err)
	}
	if err := cleanupRemoved(dir); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(dir, removedName(want))); !os.IsNotExist(err) {
		t.Fatal("retired file remains")
	}
	if _, err := os.Stat(marker); err != nil {
		t.Fatal("unrelated file removed")
	}
	run(6, 0)
	run(7, 6)
	absent()
	data, err := os.ReadFile(save)
	if err != nil || string(data) != "sentinel" {
		t.Fatal("lost profile", err)
	}
}

func TestInstalledRemoval(t *testing.T) {
	key := os.Getenv("GAMBIT_TEST_KEY")
	if key == "" {
		t.Skip("child process only")
	}
	exe, _ := os.Executable()
	base := os.Getenv("APPDATA")
	if exe != filepath.Join(base, "Apps", "Gambit.exe") || key != "Software\\GambitSetupTest-"+filepath.Base(base)+filepath.Base(filepath.Dir(base)) {
		t.Fatal("unsafe test path")
	}
	if err := runSetup(base, exe, exe, key, true, func(string, uintptr) uintptr { return 6 }); err != nil {
		t.Fatal(err)
	}
}

func TestFailedRegistration(t *testing.T) {
	dir := t.TempDir()
	src, dst := filepath.Join(dir, "setup.exe"), filepath.Join(dir, "app.exe")
	if err := os.WriteFile(src, []byte("new"), 0600); err != nil {
		t.Fatal(err)
	}
	deny := func(string, string) error { return os.ErrPermission }
	if installApp(src, dst, "", deny) == nil {
		t.Fatal("registration failure ignored")
	}
	if _, err := os.Stat(dst); !os.IsNotExist(err) {
		t.Fatal("partial install")
	}
	if err := os.WriteFile(dst, []byte("old"), 0600); err != nil {
		t.Fatal(err)
	}
	if installApp(src, dst, "", deny) == nil {
		t.Fatal("upgrade failure ignored")
	}
	if got, err := os.ReadFile(dst); err != nil || string(got) != "old" {
		t.Fatal("lost old application")
	}
}
