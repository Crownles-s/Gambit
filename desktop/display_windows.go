package main

import (
	"syscall"
	"unsafe"
)

var displayAPI = syscall.NewLazyDLL("user32.dll")

func enableDPI() {
	awareness := displayAPI.NewProc("SetProcessDpiAwarenessContext")
	if awareness.Find() == nil {
		if ok, _, _ := awareness.Call(^uintptr(3)); ok != 0 {
			return
		} // Per-monitor v2
	}
	displayAPI.NewProc("SetProcessDPIAware").Call()
}

type screenRect struct{ Left, Top, Right, Bottom int32 }
type monitorInfo struct {
	Size         uint32
	Bounds, Work screenRect
	Flags        uint32
}
type placement struct {
	Size, Flags, Show uint32
	Min, Max          [2]int32
	Normal            screenRect
}

func displayMode(hwnd uintptr) func(bool) bool {
	var saved placement
	var style uintptr
	full := false
	const styleIndex = ^uintptr(15)
	position := displayAPI.NewProc("SetWindowPos")
	setStyle := displayAPI.NewProc("SetWindowLongPtrW")
	return func(want bool) bool {
		if full == want {
			return full
		}
		if want {
			mon, _, _ := displayAPI.NewProc("MonitorFromWindow").Call(hwnd, 2)
			var info monitorInfo
			info.Size = uint32(unsafe.Sizeof(info))
			if ok, _, _ := displayAPI.NewProc("GetMonitorInfoW").Call(mon, uintptr(unsafe.Pointer(&info))); ok == 0 {
				return false
			}
			saved.Size = uint32(unsafe.Sizeof(saved))
			if ok, _, _ := displayAPI.NewProc("GetWindowPlacement").Call(hwnd, uintptr(unsafe.Pointer(&saved))); ok == 0 {
				return false
			}
			if saved.Show == 3 {
				displayAPI.NewProc("ShowWindow").Call(hwnd, 9)
			}
			style, _, _ = displayAPI.NewProc("GetWindowLongPtrW").Call(hwnd, styleIndex)
			r := info.Bounds
			// Strip WS_OVERLAPPEDWINDOW and apply the full monitor bounds, including taskbar area.
			prev, _, _ := setStyle.Call(hwnd, styleIndex, (style&^0xcf0000)|0x80000000)
			if prev != 0 {
				if ok, _, _ := position.Call(hwnd, 0, uintptr(r.Left), uintptr(r.Top), uintptr(r.Right-r.Left), uintptr(r.Bottom-r.Top), 0x20); ok != 0 {
					full = true
					return true
				}
			}
		}
		setStyle.Call(hwnd, styleIndex, style)
		displayAPI.NewProc("SetWindowPlacement").Call(hwnd, uintptr(unsafe.Pointer(&saved)))
		position.Call(hwnd, 0, 0, 0, 0, 0, 0x27)
		full = false
		return false
	}
}
