"""Exercise the UI's side of the WebView2 bridge at three 1080p scales."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=os.getenv("GAMBIT_CHROMIUM"))
    for scale in (1,1.25,1.5):
        p=b.new_page(viewport=dict(width=int(1920/scale),height=int(1080/scale)),device_scale_factor=scale)
        p.add_init_script("window.gambitFullscreen=async enabled=>window.mode=enabled")
        p.goto(Path("dist/Gambit.html").resolve().as_uri())
        p.wait_for_function("window.mode===true")
        p.keyboard.press("F11")
        p.wait_for_function("window.mode===false")
        p.reload()
        p.wait_for_selector("#play")
        assert not p.evaluate("window.mode")
        p.click("#full")
        p.wait_for_function("window.mode===true")
        p.click("#play")
        p.click("#setup .cta")
        p.wait_for_selector("#board .cell img")
        edges=p.evaluate("""()=>['#board','#board .cell','#board .cell img'].map(s=>document.querySelector(s).getBoundingClientRect().width*devicePixelRatio)""")
        print(scale,edges,flush=True)
        board,cell,piece=edges
        assert abs(8*cell-board)<.2 and abs(cell-round(cell))<.03
        assert abs(piece-round(piece/16)*16)<.03
        assert p.locator("#board").bounding_box()["y"]+board/scale <= 1080/scale
        p.close()
    b.close()
