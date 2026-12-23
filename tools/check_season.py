"""Test both the court and Academy in a clean offline browser profile."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("GAMBIT_CHROMIUM"),args=["--disable-gpu"])
    p = browser.new_page(viewport={"width":390,"height":844},reduced_motion="reduce")
    errors=[]
    p.set_default_timeout(45000)
    p.on("pageerror",lambda e: (print(str(e),flush=True),errors.append(str(e))))
    p.goto(Path("dist/Gambit.html").resolve().as_uri())
    def fits(selector):
        assert p.eval_on_selector(selector, "d=>d.scrollWidth<=d.clientWidth+2"), selector
    def move(board,lan):
        for sq in (lan[:2],lan[2:]):
            p.click(f'#{board} [data-square="{sq}"]')
    fits("body")
    p.click("#firstLesson")
    fits("#lessonDialog")
    for m in ("e2e4","g1f3","f1b5"):
        move("lessonBoard",m)
    assert "Ruy" in p.inner_text("#lessonInstruction")
    p.click("#lessonFinish")
    p.wait_for_selector("#firstLesson",state="hidden")
    print("First lesson passed",flush=True)
    p.click("#openKingdom")
    p.click('[data-swatch="tide"]')
    p.select_option("#pieceFinish","slate")
    p.check("#minstrel")
    p.uncheck("#minstrel")
    fits("#kingdom")
    p.click("#kingdom .close")
    p.click("#openAcademy")
    p.click("#dailyStart")
    p.click("#drillHint")
    p.reload()
    assert p.get_attribute("body","data-theme")=="tide"
    assert p.get_attribute("body","data-finish")=="slate"
    p.click("#openAcademy")
    p.click("#dailyStart")
    for i in range(3):
        theme=p.inner_text("#drillTheme").lower()
        move("drillBoard",{"checkmate":"d8h4","fork":"e5f7","back rank":"e1e8"}[theme])
        assert p.is_enabled("#nextDrill")
        p.click("#nextDrill")
    assert "2 of 3 unaided" in p.inner_text("#dailyNote")
    fits("#academy")
    print("Music, themes and daily resume passed",flush=True)
    p.evaluate("""()=>{
      const data=JSON.parse(localStorage['gambit-court-v1']);
      data.players[0].archive=Array.from({length:12},(_,i)=>({
        opening:'Italian Game: Two Knights Defense',versusBot:true,side:i%2?'w':'b',
        time:Date.now()-10000*i,mode:'classic',result:'0-1',plies:4,
        pgn:'1. f3 e5 2. g4 Qh4# 0-1', outcome:i%2?'Loss':'Win'}));
      localStorage['gambit-court-v1']=JSON.stringify(data);
    }""")
    p.reload()
    p.click("#openKingdom")
    fits("#kingdom")
    assert p.locator(".heat .weak").count()==1
    assert p.locator(".heat .strong").count()==1
    p.click(".heat button")
    assert p.input_value("#archiveSearch")=="Italian Game"
    p.click(".archiveRow:first-child button")
    p.wait_for_function('document.querySelector("#reviewStatus").textContent.includes("reviewed")',timeout=120000)
    p.click("#turnCount")
    p.click("#turnList button:first-child")
    p.click("#sideBySide")
    assert p.locator("#twins .cell").count()==128
    fits("#twins")
    p.click("#twinsPrev")
    assert p.inner_text("#twinsStep")=="Start"
    p.keyboard.press("ArrowRight")
    assert "1 /" in p.inner_text("#twinsStep")
    p.set_viewport_size({"width":1280,"height":850})
    fits("#twins")
    assert not errors,errors
    print("Rolling score, heatmap, archived review and comparison passed")
    browser.close()
