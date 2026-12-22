"""Spectator, strength selector and persisted lessons in the portable app."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright

def check(page):
    page.set_default_timeout(60000)
    page.goto(Path("dist/Gambit.html").resolve().as_uri())
    page.click("#openArena")
    page.select_option("#arenaJ","neural")
    page.select_option("#arenaSF","2000")
    page.select_option("#arenaSpeed","0")
    page.click("#arenaRun")
    page.wait_for_function("document.querySelector('#arenaStats').textContent.match(/^[1-9]/)")
    page.click("#arenaRun")
    assert page.inner_text("#arenaRun")=="Resume"
    frozen=page.inner_text("#arenaMoves")
    page.wait_for_timeout(550)
    assert page.inner_text("#arenaMoves")==frozen
    page.click("#arenaFlip")
    page.click("#arenaRun")
    page.wait_for_function("document.querySelector('#arenaRun').textContent==='Start match'",timeout=150000)
    print(page.inner_text("#arenaStatus"),page.inner_text("#arenaAdvice"),page.inner_text("#arenaStats"))
    assert "wins" in page.inner_text("#arenaStatus") or "Draw" in page.inner_text("#arenaStatus") or "Unfinished" in page.inner_text("#arenaStatus")
    assert page.evaluate("JSON.parse(localStorage.getItem('vg-lessons-v1')).length")>0
    page.click("#arenaReview")
    page.wait_for_selector("#scores button")
    page.click("#report .close")
    page.reload()
    page.click("#train")
    page.click("#databaseTab")
    page.wait_for_function("document.querySelector('#databaseCount').textContent.includes('1 games studied')")
    page.click("#trainArena")
    page.select_option("#arenaJ","max")
    page.select_option("#arenaSF","400")
    page.uncheck("#arenaLearn")
    page.click("#arenaRun")
    page.wait_for_function("document.querySelector('#arenaMoves').textContent.split(' ').length>3")
    page.click("#arenaStop")
    page.click("#arena .close")
    page.click("#play")
    page.click('#options label:has(input[value="elo"])')
    page.select_option("#duelRating","600")
    page.locator("#chooseSide label").last.click()
    page.click("#options .cta")
    page.wait_for_function("document.querySelector('#status').textContent==='Your move'")
    state=page.evaluate("JSON.parse(localStorage.getItem('vg-game'))")
    assert state['rating']=='600' and len(state["moves"])==1
    print("Verified reload, match review, Max vs 400 and Jonathan 600")

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--browser")
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=parser.parse_args().browser)
        page=browser.new_page()
        errors=[]
        page.on("pageerror",lambda e:errors.append(str(e)))
        check(page)
        assert not errors,errors
        browser.close()
