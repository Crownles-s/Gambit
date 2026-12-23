"""Offline Windows app payload using the real embedded Stockfish workers."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("GAMBIT_CHROMIUM"),args=["--disable-gpu"])
    p=browser.new_page(reduced_motion="reduce",viewport={"width":1280,"height":820})
    p.set_default_timeout(90000)
    errors=[]
    p.on("pageerror",lambda e: (errors.append(str(e)),print(str(e)[:160],flush=True)))
    p.goto(Path("dist/Gambit.html").resolve().as_uri())
    p.context.set_offline(True)
    p.click("#train")
    p.click("#toTree")
    assert p.is_visible("#treeChoice")
    p.click("#toForge")
    assert p.is_visible("#archives")
    p.click("#trainArena")
    p.select_option("#arenaJ","neural")
    p.select_option("#arenaSF","2000")
    p.select_option("#arenaSpeed","0")
    p.click("#arenaRun")
    p.wait_for_function("document.querySelector('#arenaStats').textContent.match(/^[1-9]/)")
    print("Offline coaching live",p.inner_text("#arenaStats"),flush=True)
    p.click("#arenaRun")
    assert p.inner_text("#arenaRun")=="Resume"
    p.click("#arenaRun")
    p.wait_for_function("document.querySelector('#arenaRun').textContent==='Start match'",timeout=360000)
    print(p.inner_text("#arenaStatus"),p.inner_text("#gameGain"),flush=True)
    assert 'Forge replay' in p.inner_text("#gameGain")
    assert p.locator("#coachLog li").count()==1
    p.reload()
    p.click("#train")
    assert "Last coached game" in p.inner_text("#trainingRecord")
    p.click("#quickCoach")
    assert p.input_value("#arenaJ")=="tree"
    p.wait_for_function("document.querySelector('#arenaStats').textContent.match(/^[1-9]/)")
    p.click("#arenaStop")
    p.select_option("#arenaGames","test500")
    assert not p.is_checked("#arenaLearn") and p.is_disabled("#arenaLearn")
    assert p.locator("#coachLog li").count()==1
    assert not errors,errors
    print("History restored, MCTS coaching and benchmark isolation passed",flush=True)
    browser.close()
