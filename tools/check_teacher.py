"""Stockfish label and reference smoke test for the portable build."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=parser.parse_args().browser)
        page = browser.new_page()
        page.on("pageerror", lambda e: print(e))
        page.goto(Path("dist/Gambit.html").resolve().as_uri())
        page.click("#train")
        page.click("#databaseTab")
        page.select_option("#teacher","2500")
        page.set_input_files("#archives", dict(name="test.pgn",mimeType="text/plain",buffer=b"1. e4 e5 2. Nf3 Nc6 1-0\n\n"*4))
        page.click("#runDatabase")
        page.wait_for_function("document.querySelector('#databaseStatus').textContent.includes('Complete')")
        print(page.inner_text("#databaseStatus"))
        assert "4 learned" in page.inner_text("#databaseStatus")
        assert "Stockfish" in page.text_content("#runList")
        page.click("#benchmark")
        page.wait_for_function("document.querySelector('#trialStatus').textContent.includes('reference positions')",timeout=90000)
        print(page.inner_text("#trialStatus"))
        browser.close()
