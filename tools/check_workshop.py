"""Exercise opening preparation and endgames in a clean portable profile."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("GAMBIT_CHROMIUM"),args=["--disable-gpu"])
    p=browser.new_page(reduced_motion="reduce",viewport={"width":1280,"height":820})
    p.set_default_timeout(35000)
    errors=[]
    p.on("pageerror",lambda err: errors.append(str(err)))
    native=os.getenv("GAMBIT_PROBE")
    if native:
        import subprocess
        p.expose_function("gambitProbe",lambda fen: subprocess.check_output([native,"desktop/tables"],input=fen+"\n",text=True).strip())
        p.expose_function("gambitTables",lambda action,path: dict(folder="",running=False,status=""))
        p.context.set_offline(True)
    p.goto(Path("dist/Gambit.html").resolve().as_uri())
    p.click("#browse")
    p.wait_for_selector("#results article")
    p.click("#prepOpen")
    p.wait_for_selector("#prepBoard button")
    p.evaluate('window.cells=[...document.querySelectorAll("#prepBoard button")];window.images=[...document.querySelectorAll("#prepBoard img")]')
    assert p.locator('#prepBoard button[tabindex="0"]').count()==1
    p.focus('#prepBoard [data-square="e2"]')
    for k in ("Enter","ArrowUp","ArrowUp","Enter"):
        p.keyboard.press(k)
    assert p.inner_text("#prepMoves")=="1. e4"
    assert p.evaluate('document.activeElement.dataset.square')=='e4'
    assert p.evaluate('cells.every(c=>c.isConnected)&&images.filter(i=>i.isConnected).length===31')
    p.locator("#prepOptions button").filter(has_text="c5 ·").first.click()
    assert "Sicilian" in p.inner_text("#prepName")
    p.select_option("#prepSide","b")
    p.click("#prepSave button")
    assert p.is_disabled("#prepSave button")
    p.click("#prepUndo")
    assert p.inner_text("#prepMoves")=="1. e4"
    p.click("#prepPlay")
    assert "black" in p.inner_text("#practiceName").lower()
    print("Board reuse, keyboard, continuation, save and launch passed",flush=True)
    p.reload()
    p.set_viewport_size({"width":390,"height":844})
    p.click("#browse")
    p.wait_for_selector("#results article")
    p.click("#results article:first-child button:last-child")
    assert p.evaluate('document.querySelector("#preparation").scrollWidth<=document.querySelector("#preparation").clientWidth+2')
    p.click("#prepReset")
    p.click("#preparation .close")
    p.click("#tbOpen")
    p.click("#tbSample")
    assert not p.is_disabled("#tbQuery")
    p.fill("#tbFen","bad")
    p.click("#tbLoad")
    assert "FEN" in p.inner_text("#drillFeedback")
    fen="8/8/5k2/8/8/8/2P5/2K5 w - - 0 1"
    p.fill("#tbFen",fen)
    p.click("#tbLoad")
    if not os.getenv("GAMBIT_LIVE_TABLE"):
        p.route("https://tablebase.lichess.ovh/**",lambda route:route.fulfill(json={"category":"win","dtz":11,"dtm":43,"moves":[{"uci":"c1b2","category":"loss"}]},headers={"Access-Control-Allow-Origin":"*"}))
    if not native: p.check("#tbNetwork")
    p.click("#tbQuery")
    p.wait_for_function('!document.getElementById("tbQuery").disabled')
    print("Table result",p.inner_text("#tbOnline"),flush=True)
    if native: assert "Offline" in p.inner_text("#tbOnline")
    assert "Win" in p.inner_text("#tbOnline")
    assert "Kb2" in p.inner_text("#tbChoices")
    p.click("#repHint")
    assert p.input_value("#tbFen")!=fen
    p.click("#tbUndo")
    assert p.input_value("#tbFen")==fen
    assert p.evaluate('document.querySelector("#drills").scrollWidth<=document.querySelector("#drills").clientWidth+2')
    p.click("#tbPair")
    assert "mates in" in p.inner_text("#drillFeedback")
    assert not errors,errors
    print("Mobile, tablebase, undo and offline bishop study passed",flush=True)
    browser.close()
