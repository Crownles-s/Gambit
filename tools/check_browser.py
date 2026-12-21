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
    resume("e4", 3000)
    page.wait_for_function('document.querySelector("#message").textContent.includes("depth")')
    page.click("#undo")
    page.wait_for_timeout(3300)
    assert page.evaluate('JSON.parse(localStorage.getItem("vg-game")).moves.length') == 0
    print("Cancelled search stayed cancelled")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", nargs="?", default=Path("dist/Gambit.html").resolve().as_uri())
    parser.add_argument("--browser", help="Custom Chromium executable")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.browser)
        check(browser.new_page(reduced_motion="reduce"), args.url)
        browser.close()
