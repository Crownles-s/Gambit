"""Smoke-test Gambit in an isolated Playwright profile."""
from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright


def check_candidate(page, url):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(20000)
    page.add_init_script("""window.gambitFullscreen = async value => value;
        window.gambitOpenStorage = async () => {window.openedStorage = true};""")
    page.route("https://api.github.com/**", lambda route: route.fulfill(json={"tag_name": "v99.0.0"}))
    page.goto(url)
    click = page.click
    click("#guidedSetup")
    page.fill("#guideAccent", "#55ccaa")
    click("#applySetup")
    page.keyboard.press("F11")
    page.wait_for_function("localStorage['vg-borderless'] === 'false'")
    click("#optionsGame")
    assert page.input_value("#pref-accent") == "#55ccaa"
    click("#resetCategory")
    assert page.input_value("#pref-accent") == "#edb675"
    click("#prefTabs button:last-child")
    click("#openStorage")
    assert page.evaluate("window.openedStorage")
    click("#backupPanel button")
    page.wait_for_function("localStorage.getItem('vault-manual')")
    click("#preferences .close")
    click("[data-open=about]")
    click("#checkUpdates")
    page.wait_for_selector("#releaseLink")
    click("#about .close")
    click("#openStudio")
    click("[data-pane=sandbox]")
    page.fill("#studioFen","rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 17")
    click("#studioLoad")
    click("#positionShelf summary")
    page.fill("#positionNote", "Black to play")
    click("#savePosition")
    assert "Black to play" in page.inner_text("#positionList")
    click("#playFen")
    assert page.is_checked('#chooseSide [value="b"]')
    click("#setup .close")
    click("#openArena")
    click("#advancedMode")
    page.select_option("#advVersion","search85")
    for name, value in dict(Time=40, Sims=16, SFTime=50, Depth=3, Nodes=1500, Count=2, Elo=1712).items():
        page.fill("#adv" + name, str(value))
    page.select_option("#advSpeed", "0")
    page.fill("#presetName", "Quick")
    click("#savePreset")
    page.fill("#advCount", "100")
    click("#loadPreset")
    assert page.input_value("#advCount") == "2"
    click("#arenaRun")
    page.wait_for_function("JSON.parse(localStorage.getItem('vg-advanced'))?.partial?.moves.length >= 12")
    prefix = page.evaluate("JSON.parse(localStorage['vg-advanced']).partial.moves")
    page.reload()
    click("#recoveryNotice")
    page.wait_for_function("n => JSON.parse(localStorage['vg-advanced']).partial.moves.length > n", arg=len(prefix))
    assert page.evaluate("JSON.parse(localStorage['vg-advanced']).partial.moves")[:len(prefix)] == prefix
    click("#arenaStop")
    assert not errors, errors


def check(page, url, extended):
    errors = []
    page.on("pageerror", lambda err: (print(err, flush=True), errors.append(str(err))))
    page.set_default_timeout(12000)
    page.goto(url)
    click = page.click
    click("#browse")
    click("#results article:first-child .ink")
    click("#repOpen")
    click("#repNext")
    for square in ["g1", "h3"]:
        click(f'#repBoard [data-square="{square}"]')
    assert "Flawless" in page.inner_text("#drillFeedback")
    click("#studyDone")
    click("#deck .close")
    click("#mateOpen")
    click("#repHint")
    click("#mateNext")
    assert "2 / 22" in page.inner_text("#repTitle")
    click("#studyDone")
    click("#tbOpen")
    click("#tbPair")
    assert "mates in" in page.inner_text("#drillFeedback")
    click("#repHint")
    click("#tbPawn")
    assert "pawn move" in page.inner_text("#drillFeedback")
    click("#repHint")
    click("#tbRook")
    for _ in range(34):
        if page.is_disabled("#repHint"):
            break
        click("#repHint")
    assert page.inner_text("#drillFeedback") == "Checkmate"
    print("Repertoire and tablebase passed", flush=True)
    click("#studyDone")
    click("#book .close")
    click("#train")
    click("#treePanel > summary")
    page.select_option("#treeChoice", "search85")
    click("#treePanel > summary")
    click("#training .close")
    click("#play")
    click('#options label:has(input[value="tree"])')
    page.select_option("#timeControl", "180+2")
    click("#options .cta")
    assert page.locator(".timepiece").count() == 2
    assert page.is_disabled("#undo")
    click('#board [data-square="e2"]')
    click('#board [data-square="e4"]')
    page.wait_for_function("document.querySelector('#message').textContent.includes('MCTS')")
    assert page.evaluate("JSON.parse(localStorage['vg-game']).clock.w > 180000")
    print(page.inner_text("#message"), flush=True)
    click("#home")
    assert page.evaluate("JSON.parse(localStorage['vg-game']).clock.at === null")
    page.evaluate("""()=>{const g=JSON.parse(localStorage['vg-game']);g.clock.w=300;localStorage['vg-game']=JSON.stringify(g)}""")
    page.reload()
    click("#play")
    page.wait_for_selector("#over[open]")
    assert "Time expired" in page.inner_text("#over")
    assert page.evaluate("JSON.parse(localStorage['gambit-court-v1']).players[0].style.moves===1")
    print("MCTS, increment, pause, timeout and style passed", flush=True)
    click("#again")
    click('#options label:has(input[value="adaptive"])')
    click('#chooseSide label:last-child')
    page.select_option("#timeControl", "")
    click("#options .cta")
    page.wait_for_function("document.querySelector('#status').textContent==='Your move'")
    print(page.inner_text("#message"), flush=True)
    click("#home")
    click("#train")
    click("#treePanel > summary")
    assert page.locator("#treeChoice option:not([hidden])").count()==2
    page.select_option("#treeChoice", "hybrid80")
    assert "10M Lichess" in page.inner_text("#treeNote")
    page.select_option("#treeChoice", "search85")
    assert "8.5" in page.inner_text("#treeNote") and "10M Lichess" in page.inner_text("#treeNote")
    click("#treeTrain")
    page.wait_for_function("document.querySelector('#treeNote').textContent.includes('Playing')")
    if extended:
        page.wait_for_function("!document.querySelector('#treeRounds').disabled", timeout=110000)
        decision = page.evaluate("JSON.parse(localStorage['vg-tree-history'])[0]")
        assert decision["n"] or not decision["saved"]
        if decision["saved"]:
            assert decision["after"] < decision["before"]
            assert page.evaluate("JSON.parse(localStorage['vg-tree']).games === JSON.parse(localStorage['vg-tree-revert']).games + 1")
        else:
            assert page.evaluate("localStorage.getItem('vg-tree')") is None
    else:
        click("#treeTrain")
    click("#training .close")
    click("#openKingdom")
    click("#kingdom .vaultBox > summary")
    with page.expect_download() as dl:
        click("#vaultSave")
    file = dl.value.path()
    payload = json.loads(file.read_text())
    assert payload['local']['gambit-court-v1']['players'][0]['repertoire']
    page.evaluate("localStorage.removeItem('vg-game')")
    page.on("dialog", lambda d: d.accept())
    with page.expect_navigation():
        page.set_input_files("#vaultFile", file)
    assert page.evaluate("JSON.parse(localStorage['vg-game']).level==='adaptive'")
    print("Vault round trip passed", flush=True)
    click("#openArena")
    page.select_option("#arenaGames", "test")
    assert page.is_disabled("#arenaLearn") and not page.is_checked("#arenaLearn")
    assert page.input_value("#arenaSF") == "1320"
    page.select_option("#arenaJ", "neural")
    click("#arenaRun")
    page.wait_for_function("document.querySelector('#estimate').textContent.includes('pair · ')", timeout=120000)
    print(page.inner_text("#estimate"), flush=True)
    click("#arenaStop")
    assert not errors, errors


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--browser")
    parser.add_argument("--url", default=Path("dist/Gambit.html").resolve().as_uri())
    parser.add_argument("--candidate", action="store_true")
    parser.add_argument("--extended", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.browser)
        if args.candidate:
            check_candidate(browser.new_page(), args.url)
        else:
            check(browser.new_page(), args.url, args.extended)
        browser.close()
