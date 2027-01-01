"""Exercise the portable app with real self-play, storage, stop and rollback."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv("GAMBIT_CHROMIUM"), args=["--disable-gpu"])
    page = browser.new_page(reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog",lambda d: d.accept())
    page.set_default_timeout(120000)
    page.goto(Path("dist/Gambit.html").resolve().as_uri())
    def panel():
        page.click("#train")
        page.click("#treePanel > summary")
    panel()
    assert page.input_value("#treeChoice") == "search7910"
    page.select_option("#treeChoice", "student45")
    assert "additional Stockfish" in page.inner_text("#treeNote")
    page.select_option("#treeRounds", "0")
    page.click("#treeTrain")
    page.wait_for_function('localStorage["vg-tree"] && JSON.parse(localStorage["vg-tree"]).games>JSON.parse(localStorage["vg-tree-revert"]).games')
    page.click("#treeTrain")
    assert page.is_enabled("#treeChoice")
    print(page.inner_text("#treeProgress"),flush=True)
    original = page.evaluate('JSON.parse(localStorage["vg-tree-revert"])')
    page.reload()
    panel()
    assert page.input_value("#treeChoice")=="local"
    page.click("#treeRevert")
    assert page.evaluate('JSON.parse(localStorage.getItem("vg-tree-revert"))') is None
    assert page.evaluate('JSON.parse(localStorage["vg-tree"])') == original
    assert page.evaluate('JSON.parse(localStorage["vg-tree"]).extra45>0')
    assert not errors, errors
    print("Restored",page.inner_text("#treeNote"),flush=True)
    browser.close()
