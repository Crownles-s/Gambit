"""Smoke-test Gambit in an isolated Playwright profile."""
from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright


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
    page.select_option("#treeChoice", "student45")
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
    assert page.locator("#treeChoice option:not([hidden])").count()==22
    page.select_option("#treeChoice", "trained")
    assert "30,000 rated games" in page.inner_text("#treeNote")
    page.select_option("#treeChoice", "student45")
    assert "40k teacher" in page.inner_text("#treeNote")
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
    parser.add_argument("--extended", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.browser)
        check(browser.new_page(), args.url, args.extended)
        browser.close()
