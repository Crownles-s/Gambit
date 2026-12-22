"""Run against the portable build using Python Playwright."""
from pathlib import Path
import argparse
import gzip
from playwright.sync_api import sync_playwright

def check(page):
    page.set_default_timeout(60000)
    page.goto(Path("dist/Gambit.html").resolve().as_uri())
    page.click("#train")
    page.click("#databaseTab")
    body = b'[Event "Test"]\r\n\r\n1. e4 {hello} e5 2.Nf3 Nc6 1-0\r\n\r\n'
    files = [dict(name="one.pgn", mimeType="text/plain", buffer=body),
             dict(name="two.pgn.gz", mimeType="application/gzip", buffer=gzip.compress(body * 3))]
    page.set_input_files("#archives", files)
    page.click("#runDatabase")
    page.wait_for_function('document.querySelector("#databaseCount").textContent.includes("4 games studied · on this device")')
    print(page.inner_text("#databaseStatus"))
    page.reload()
    page.click("#train")
    page.click("#databaseTab")
    page.wait_for_function('document.querySelector("#databaseCount").textContent.includes("4 games studied")')
    page.click("#resetDatabase")
    page.click("#resetDatabase")
    page.wait_for_function('document.querySelector("#databaseCount").textContent.includes("0 games studied · on this device")')
    page.click("#training .close")
    page.click("#importGame")
    page.fill("#pgnText", "1. e4 e5 2. Nf3 Nc6 3. a3 a6 4. h3 h6 5. Nc3 Nf6 6. Be2 Be7 7. d3 d6 8. O-O O-O")
    page.click("#loadPgn")
    page.wait_for_function('document.querySelector("#reviewStatus").textContent.includes("reviewed")')
    for width,height in [(1440,960),(990,768),(390,844),(320,610)]:
        page.set_viewport_size(dict(width=width,height=height))
        page.evaluate('document.querySelector("#report").scrollTop=0')
        page.wait_for_timeout(350)
        def coords():
            return [page.locator("#rv"+name).bounding_box() for name in ("Prev","Next")]
        start = coords()
        for name in ("Next","Prev"):
            for i in range(15):
                page.click("#rv"+name)
                assert coords()==start,(width,name,i,coords(),start)
        print("Stable controls at",width,height)

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--browser")
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=parser.parse_args().browser)
        page=browser.new_page()
        page.on("pageerror",lambda e:print("Page error",e))
        check(page)
        browser.close()
