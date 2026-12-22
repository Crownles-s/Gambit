"""Run one or more gated training rounds using fresh monthly Lichess archives."""
import argparse
from datetime import date
import json
from pathlib import Path
import shutil
import subprocess
import sys
from urllib.request import urlopen

import zstandard

from .corpus import build
from .spatial import train
from .export import export

ROOT = Path(__file__).resolve().parents[1]
MODEL = Path("models/jonathan.pt")
WEB = Path("public/policy.bin")
FIXTURE = Path("tests/torch.json")
STATE = Path("models/auto.json")


def next_month(month):
    year, number = map(int, month.split("-"))
    return date(year + number // 12, number % 12 + 1, 1).strftime("%Y-%m")


def download(month):
    dest = Path("data") / (month + ".zst")
    if dest.is_file():
        return dest
    dest.parent.mkdir(exist_ok=True)
    if month >= date.today().strftime("%Y-%m"):
        raise ValueError("Archive month is not complete")
    tmp = dest.with_suffix(".part")
    url = f"https://database.lichess.org/standard/lichess_db_standard_rated_{month}.pgn.zst"
    print("Downloading", url, flush=True)
    with urlopen(url, timeout=120) as response, tmp.open("wb") as file:
        shutil.copyfileobj(response, file)
        size = response.headers.get("Content-Length")
        if size and tmp.stat().st_size != int(size):
            raise IOError("Incomplete archive")
    # Parallel Zstandard encoders can prepend skippable frames.
    with zstandard.open(tmp, "rb") as stream:
        if not stream.read(128).lstrip().startswith(b"[Event "):
            raise ValueError("Expected a compressed Lichess PGN archive")
    tmp.replace(dest)
    return dest


def improves(report):
    new, old = report["candidate"], report["previous"]
    return (new["loss"] < old["loss"] and new["top1"] > old["top1"]
            and new["top5"] >= old["top5"])


def promote(folder):
    report = json.loads((folder / "metrics.json").read_text())
    if not improves(report):
        print("Quality gate failed. Keeping current weights.")
        return False
    backup = folder / "previous"
    backup.mkdir()
    files = [MODEL, WEB, FIXTURE]
    for path in files:
        shutil.copy2(path, backup / path.name)
    try:
        shutil.copyfile(folder / "candidate.pt", MODEL)
        export(MODEL, WEB)
        subprocess.run([sys.executable, "-m", "tools.reference"], check=True)
        npm = shutil.which("npm")
        if not npm:
            raise RuntimeError("Install Node.js and run npm ci first")
        subprocess.run([npm, "test"], check=True)
        subprocess.run([npm, "run", "portable"], check=True)
    except BaseException:
        for path in files:
            shutil.copy2(backup / path.name, path)
        raise
    print("Accepted. Play the updated dist/Gambit.html")
    return True


def run(rounds, workers, cap, epochs):
    state = json.loads(STATE.read_text())
    for _ in range(rounds):
        month = state["next"]
        holdout = next_month(month)
        destination = Path("runs/auto") / month
        destination.mkdir(parents=True, exist_ok=True)
        # Retries keep failed runs for inspection and never reuse their data files.
        attempt = destination / str(len(list(destination.iterdir())) + 1)
        attempt.mkdir()
        data, fit = attempt / "data", attempt / "fit"
        build([download(month)], download(holdout), data, 1800, workers, cap)
        manifest = json.loads((data / "manifest.json").read_text())
        if manifest["test"]["positions"] < 1000:
            raise ValueError("Not enough independent test positions")
        train(data, MODEL, fit, epochs, workers)
        accepted = promote(fit)
        state.update(last=month, accepted=accepted, next=next_month(holdout))
        tmp = STATE.with_suffix(".tmp")
        tmp.write_text(json.dumps(state, indent=2) + "\n")
        tmp.replace(STATE)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rounds", type=int, default=1)
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--cap", type=int, default=6500, help="Eligible training games per month, 0 for all")
    parser.add_argument("--epochs", type=int, default=4)
    cfg = parser.parse_args()
    if cfg.cap < 0 or min(cfg.rounds, cfg.epochs, cfg.workers) < 1 or Path.cwd() != ROOT:
        parser.error("Use positive options (cap can be zero) and run from the project root")
    run(**vars(cfg))
