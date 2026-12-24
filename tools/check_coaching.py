"""Run the standalone edition with a saved duel awaiting actual Stockfish review."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as runner:
    browser=runner.chromium.launch(executable_path=os.getenv('GAMBIT_CHROMIUM'),args=['--disable-gpu'])
    p=browser.new_page(reduced_motion='reduce',viewport={'width':1280,'height':880})
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.set_default_timeout(90000)
    p.goto(Path("dist/Gambit.html").resolve().as_uri())
    p.evaluate("""()=>{
    const game={pgn:"1. f3 e5 2. g4 Qh4# 0-1",mode:"classic",time:45,result:"0-1",side:"w",versusBot:true,outcome:"Loss",opening:"Barnes Opening",plies:4};
    const player={name:"Knight",theme:"oak",archive:[game],puzzles:[],played:1,solved:0,wins:0};
    localStorage.setItem("gambit-court-v1",JSON.stringify({active:0,players:[player]}));
    localStorage.setItem("vg-pending-reviews",JSON.stringify([{moves:["f3","e5","g4","Qh4#"],side:"w",book:4,start:0,archivedAt:45}]));
    localStorage.setItem("vg-tree-choice",JSON.stringify("distilled"));
    }""")
    p.reload()
    try:
        p.click('#train')
        p.click('#treePanel > summary')
        assert p.input_value('#treeChoice')=='student45'
        assert p.locator('#treeChoice option:not([hidden])').count()==20
        p.click('#training .close')
        p.click('#openKingdom')
        p.wait_for_function('document.querySelector("#courtBreakdown").textContent.includes("1 of 1 reviewed")')
        print(p.inner_text('#courtBreakdown'),flush=True)
        p.select_option('#courtSide','b')
        assert 'No duels' in p.inner_text('#courtBreakdown')
        p.select_option('#courtSide','w')
        p.click('.themePractice button')
        p.click('#drillHint')
        p.click('#academy .close')
        p.wait_for_function('document.querySelector("#courtPractice").textContent.includes("1 attempt")')
        p.click('.archiveRow button:first-of-type')
        p.wait_for_function('document.querySelector("#reviewStatus").textContent.includes("reviewed")')
        p.click('#turnCount')
        p.select_option('#turnSide','w')
        p.click('#turnList button:first-child')
        print(p.inner_text('#turnList'),flush=True)
        assert 'mate' in p.inner_text('#coachText').lower()
        y=p.locator('#rvNext').bounding_box()['y']
        p.click('#rvPrev')
        assert abs(p.locator('#rvNext').bounding_box()['y']-y)<2
        p.click('#turnTrain')
        assert p.locator('#drillBoard button').count()==64
        p.click('#academy .close')
        p.set_viewport_size({'width':390,'height':844})
        assert p.evaluate('document.querySelector("#report").scrollWidth<=document.querySelector("#report").clientWidth+2')
        assert not errors,errors
        print("Coaching and progress passed",flush=True)
    finally:
        print(errors,flush=True)
        browser.close()
