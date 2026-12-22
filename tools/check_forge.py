"""Check a paused training run, model portability and rollback in the offline build."""
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import gzip
import json
from playwright.sync_api import sync_playwright


def check(page, folder):
    def open_forge():
        page.goto(Path("dist/Gambit.html").resolve().as_uri())
        page.click("#train")
        page.click("#databaseTab")

    def saved():
        page.wait_for_function("document.querySelector('#databaseCount').textContent.includes('on this device')")

    games = folder / "study.pgn.gz"
    game = b'[Event "Practice"]\n\n1. e4 c5 2. Nf3 Nc6 3. d4 cxd4 4. Nxd4 Nf6 1-0\n\n'
    games.write_bytes(gzip.compress(game * 1600 + b'1. bad *\n\n'))
    open_forge()
    page.set_input_files("#archives", games)
    page.click("#runDatabase")
    page.wait_for_function("document.querySelector('#forgeGames').textContent !== '0'")
    page.click("#runDatabase")
    page.wait_for_function("document.querySelector('#forgeState').textContent === 'Paused'")
    saved()
    count = page.inner_text("#forgeGames")
    print("Paused at",count)
    page.reload()
    open_forge()
    page.wait_for_function("document.querySelector('#forgeState').textContent === 'Paused'")
    assert count == page.inner_text("#forgeGames")
    page.set_input_files("#archives", Path("README.md"))
    assert page.is_disabled("#runDatabase")
    page.set_input_files("#archives", games)
    page.click("#runDatabase")
    page.wait_for_function("document.querySelector('#databaseStatus').textContent.includes('Complete')")
    saved()
    print(page.inner_text("#databaseStatus"))
    assert "1 skipped" in page.inner_text("#databaseStatus")
    assert page.locator("#runList li").count() == 1
    assert page.inner_text("#forgeLoss") != "—"
    with page.expect_download() as download:
        page.click("#exportModel")
    model = folder / "model.json"
    download.value.save_as(model)
    assert json.loads(model.read_text())["games"] == 1600
    page.click("#undoModel")
    assert page.inner_text("#databaseCount").startswith("0 games")
    page.set_input_files("#modelInput", model)
    page.wait_for_function("document.querySelector('#databaseStatus').textContent.includes('Imported')")
    saved()
    current = page.inner_text("#databaseCount")
    page.set_input_files("#modelInput", Path("package.json"))
    page.wait_for_function("document.querySelector('#databaseStatus').textContent.includes('Invalid')")
    assert page.inner_text("#databaseCount") == current
    print("Verified model export, rollback, import and invalid file handling")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser")
    with TemporaryDirectory() as temp, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=parser.parse_args().browser)
        page = browser.new_page(viewport={"width":390,"height":844})
        page.set_default_timeout(60000)
        page.on("pageerror",lambda e:print(e))
        check(page, Path(temp))
        browser.close()
