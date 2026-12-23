"""Run the complete matched experiment from the repository root."""

import argparse
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import shutil
import subprocess
import sys


def run(*args):
    subprocess.run([str(a) for a in args], check=True)


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("archive", type=Path)
    p.add_argument("work", type=Path)
    p.add_argument("--workers", type=int, default=4, choices=range(1, 9))
    a = p.parse_args()
    if (
        sha256(a.archive.read_bytes()).hexdigest()
        != "aa40b3671fa3cf1072eb182892cd90b0e1e003a4a5943492f64b77e7f3fd1635"
    ):
        p.error(
            "The release experiment requires the original January 2013 Lichess archive."
        )
    root = a.work
    root.mkdir(parents=True, exist_ok=False)
    (root / "before.json").write_bytes(subprocess.check_output(["git","show","v4.5.0:models/mcts-v3.0.json"]))

    def parallel(task):
        with ThreadPoolExecutor(max_workers=a.workers) as pool:
            list(pool.map(task, range(8)))

    def match(stage):
        print(stage, "100 games", flush=True)
        parallel(
            lambda i: run(
                "node",
                "tools/treeMatch.js",
                root / (stage + ".json"),
                root / stage,
                i,
                8,
            )
        )

    match("before")
    run(
        sys.executable,
        "tools/treeCorpus.py",
        a.archive,
        root / "corpus.jsonl",
        a.workers,
    )
    parallel(
        lambda i: run(
            "node",
            "tools/treeSamples.js",
            root / "corpus.jsonl",
            root / f"sample-{i}.bin",
            i,
            8,
        )
    )
    run(sys.executable, "tools/treeFit.py", root)
    print("1,024 games of MCTS self-play", flush=True)
    parallel(lambda i: run("node", "tools/treeLeague.js", root, i))
    run("node", "tools/treeLeague.js", root, "merge")
    match("after")
    run("node", "tools/treeValidate.js", root, root / "validation.json")
    run(sys.executable, "tools/treeReport.py", root, root / "report")


if __name__ == "__main__":
    main()
