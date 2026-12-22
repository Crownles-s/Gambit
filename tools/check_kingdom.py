"""Run after npm run portable and npm start, with Python Playwright."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright


def play(page, lane):
    for square in [lane[:2], lane[2:]]:
        page.click(f"#friendBoard [data-square={square}]")


def check(browser, url):
    errors = []
    def open_page(target):
        p = browser.new_page(viewport={"width":390,"height":844})
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.set_default_timeout(25000)
        p.goto(target)
        return p
    p = open_page(Path("dist/Gambit.html").resolve().as_uri())
    p.click("#openAcademy")
    p.click("#drillBoard [data-square=d8]")
    p.click("#drillBoard [data-square=h4]")
    assert "Qh4#" in p.inner_text("#drillNote")
    p.click("#academy .close")
    p.click("#openFriends")
    p.click("#passPlay")
    for lane in ["f2f3","e7e5","g2g4","d8h4"]:
        play(p,lane)
    assert "Black wins" in p.inner_text("#friendNote")
    p.click("#friends .close")
    p.click("#openKingdom")
    assert p.inner_text("#courtSolved")=="1"
    assert p.locator(".archiveRow").count()==1
    p.click(".archiveRow button:first-of-type")
    p.wait_for_function("document.querySelector('#reviewStatus').textContent.includes('reviewed')")
    p.click("#rvNext")
    p.click("#rvNext")
    assert "mate" in p.inner_text("#coachText").lower()
    p.click("#retryMove")
    assert p.locator("#drillBoard button").count()==64
    p.click("#academy .close")
    p.click("#report .close")
    p.click("#openKingdom")
    p.fill("#profileName","Knight")
    with p.expect_navigation():
        p.click("#newProfile button")
    p.click("#openKingdom")
    assert p.inner_text("#courtSolved")=="0"
    assert p.locator(".archiveRow").count()==0
    p.click("#challenge")
    assert p.locator('#options input[value="gentle"]').is_checked()
    print("Verified puzzle, local mate, archives, retry, profiles and gauntlet")
    w,b=open_page(url),open_page(url)
    for seat in (w,b):
        seat.click("#openFriends")
    w.click("#newRoom")
    w.wait_for_selector("#roomCode")
    code=w.inner_text("#roomCode").split()[1]
    b.fill("#joinCode",code)
    b.click("#joinRoom")
    for i,lane in enumerate(["f2f3","e7e5","g2g4","d8h4"]):
        seat=[w,b][i%2]
        seat.wait_for_function("c=>document.querySelector('#friendNote').textContent.startsWith(c)",arg=["White","Black"][i%2])
        play(seat,lane)
    for seat in (w,b):
        seat.wait_for_function("document.querySelector('#friendNote').textContent.includes('Black wins')")
    print("Verified online mate on two clients")
    assert not errors, errors

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--browser")
    parser.add_argument("--url", default="http://127.0.0.1:4173/")
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.browser)
        check(browser,args.url)
        browser.close()
