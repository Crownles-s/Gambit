"""Opt-in Playwright regression checks for the Stockfish workers and local lessons."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright


def check(page, url):
    page.set_default_timeout(75000)
    page.goto(url)
    page.click("#train")
    page.select_option("#origin", "initial")
    page.click("#startTrain")
    page.wait_for_function('document.getElementById("progress").value >= 3')
    page.click("#training .close")
    page.wait_for_timeout(200)
    lessons = page.evaluate('JSON.parse(localStorage.getItem("vg-lessons-v1"))')
    assert lessons and lessons[0]["depth"] >= 4
    page.reload()
    page.click("#play")
    page.locator("#chooseSide label").last.click()
    page.locator('#options label:has(input[value="classic"])').click()
    page.click("#options .cta")
    page.wait_for_function('document.querySelector("#status").textContent === "Your move"')
    assert page.evaluate('JSON.parse(localStorage.getItem("vg-game")).moves[0]') == lessons[0]["move"]
    print("Retained", lessons[0]["move"], "after reload")
    page.click("#train")
    page.click("#forget")
    page.click("#forget")
    assert page.evaluate('localStorage.getItem("vg-lessons-v1")') == "[]"
    page.click("#training .close")

    # Use a game with at least eight out-of-book decisions on each side.
    line = "e4 e5 Nf3 Nc6 a3 a6 h3 h6 Nc3 Nf6 Be2 Be7 d3 d6 O-O O-O b4 b5 Re1 Re8 Bf1 Bf8 Bb2 Bb7".split()
    page.evaluate("""moves => localStorage.setItem("vg-game",
       JSON.stringify({moves,side:"w",level:"classic"}))""", line)
    page.reload()
    page.click("#play")
    page.click("#analyze")
    page.wait_for_function('document.querySelector("#reviewStatus").textContent.includes("reviewed")')
    assert page.locator("#scores button").count() == len(line)
    assert page.inner_text("#report").count("Est. Elo") == 2
    page.locator("#scores button").nth(4).click()
    page.click("#study")
    assert page.inner_text("#status") == "In review"
    page.wait_for_selector("svg.route")
    page.click("#prev")
    page.click("#hint")
    page.wait_for_selector("svg.route")
    page.click("#live")
    assert page.evaluate('JSON.parse(localStorage.getItem("vg-game")).moves.length') == len(line)
    page.click("#train")
    with page.expect_download() as dl:
        page.click("#backup")
    page.click("#forget")
    page.click("#forget")
    page.set_input_files("#lessonFile", dl.value.path())
    page.wait_for_function('document.querySelector("#trainStatus").textContent.includes("restored")')
    page.click("#training .close")
    print("Verified analysis, Elo bands, replay, advice and lesson restore")

    def resume(line, budget=1000):
        page.evaluate("""([moves, budget]) => {
           localStorage.setItem("vg-game",JSON.stringify({moves,side:"w",level:"deep"}));
           localStorage.setItem("vg-budget",JSON.stringify(budget));
        }""", [line.split(), budget])
        page.reload()
        page.click("#play")

    resume("d4 d5 c4 e6 cxd5 exd5 a3 Nf6 a4 Qd6 a5")
    page.wait_for_function('document.querySelector("#status").textContent === "Your move"')
    move = page.evaluate('JSON.parse(localStorage.getItem("vg-game")).moves.at(-1)')
    print("Queen test", move, page.inner_text("#message"))
    assert move != "d6h2" and "Stockfish" in page.inner_text("#message")
    resume("f3 e5 g4")
    page.wait_for_selector("#over[open]")
    assert page.evaluate('JSON.parse(localStorage.getItem("vg-game")).moves.at(-1)') == "d8h4"
    print("Mate found")
    page.click("#endReview")
    page.wait_for_function('document.querySelector("#reviewStatus").textContent.includes("reviewed")')
    assert page.locator("#scores button").last.inner_text().endswith("Mate")
    assert "Est. Elo" not in page.inner_text("#report")
    page.click("#report .close")
    page.reload()
    page.click("#lastDuel")
    assert "Jonathan wins" in page.inner_text("#status")
    resume("e4", 3000)
    page.wait_for_function('document.querySelector("#message").textContent.includes("depth")')
    page.click("#undo")
    page.wait_for_timeout(3300)
    assert page.evaluate('JSON.parse(localStorage.getItem("vg-game")).moves.length') == 0
    print("Cancelled search stayed cancelled")
    page.click("#home")
    page.click("#importGame")
    page.fill("#pgnText", "1. e4 bad")
    page.click("#loadPgn")
    assert page.inner_text("#pgnError")
    page.fill("#pgnText", "1. f3 e5 2. g4 Qh4#")
    page.click("#loadPgn")
    page.wait_for_function('document.getElementById("reviewStatus").innerText.includes("reviewed")')
    assert page.locator("#scores button").count() == 4
    page.click("#rvNext")
    page.click("#rvNext")
    page.click("#compare")
    page.click("#report .close")
    page.evaluate("""() => {
        localStorage.removeItem('vg-lessons-v1');
        localStorage.setItem("vg-game", JSON.stringify({moves:["f3","e5","g4"],side:"b",level:"gentle"}));
    }""")
    page.reload()
    page.click("#play")
    page.click("#resign")
    page.click("#giveup")
    page.wait_for_function('document.getElementById("learning").textContent.includes("reviewed")')
    page.reload()
    records = page.evaluate('JSON.parse(localStorage.getItem("vg-lessons-v1"))')
    assert any(r["correction"] and r["move"] != "g2g4" and "5P2" in r["fen"] for r in records)
    print("Verified PGN import and automatic correction after reload")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default=Path("dist/Gambit.html").resolve().as_uri())
    parser.add_argument("--browser", help="Custom Chromium executable")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.browser)
        check(browser.new_page(reduced_motion="reduce"), args.url)
        browser.close()
