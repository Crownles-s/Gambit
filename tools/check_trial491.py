"""Verify the trial display and per-duel consent in the portable app."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

report = json.loads(Path("docs/v491/results.json").read_text())
with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv("GAMBIT_CHROMIUM"), args=["--disable-gpu"])
    page = browser.new_page(reduced_motion="reduce")
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(Path("dist/Gambit.html").resolve().as_uri())
    page.click("#train")
    page.click("#treePanel > summary")
    current = json.loads(Path("docs/local60/results.json").read_text())["models"]
    for model in current.values():
        assert f'{model["points"]}/500' in page.inner_text("#treeResult")
    page.click("#treePanel details:has(#treeCalibration) > summary")
    assert str(report["training"]["elo"]) in page.inner_text("#treeCalibration")
    assert "Stockfish 19 Lite" in page.inner_text("#treeCalibration")
    page.click("#training .close")
    page.click("#play")
    page.click('#options label:has(input[value="tree"])')
    assert page.is_visible("#duelTable") and not page.is_checked("#duelTable")
    page.check("#duelTable")
    page.select_option("#timeControl", "180+2")
    assert page.is_hidden("#duelTable")
    page.select_option("#timeControl", "")
    page.click('#options label:has(input[value="elo"])')
    assert page.is_hidden("#duelTable")
    page.click("#setup .close")
    page.click("#play")
    page.click('#options label:has(input[value="tree"])')
    assert not page.is_checked("#duelTable")
    assert not errors, errors
    print("Trial, calibration, opt-in, timed and rated exclusions passed")
    browser.close()
