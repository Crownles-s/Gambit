"""Replay 1,000 games. Keep the challenger only if the paired gain is convincing."""

from pathlib import Path
from hashlib import sha256
from collections import Counter
import json, sys
import numpy as np
from treeReport import verify, interval

LEVELS = [1320, 1400, 1600, 1800, 2000]


def gain(rate):
    p = np.clip(rate, 1e-6, 1 - 1e-6)
    return 400 * np.log10(p / (1 - p))


def compare(a, b):
    # All levels use the same 50 openings. Keep their results together.
    idx = np.random.default_rng(320).integers(0, 50, (50000, 50))

    def draws(x):
        return x.mean(axis=(0, 2))[idx].mean(axis=1)

    lo, hi = interval(gain(draws(b)) - gain(draws(a)))
    improved = int((b.sum(axis=(1, 2)) > a.sum(axis=(1, 2))).sum())
    return dict(
        elo=round(float(gain(b.mean()) - gain(a.mean())), 2),
        interval=[lo, hi],
        improved=improved,
        promoted=bool(lo > 0 and improved >= 3),
    )


def report(root, out, distilled=False):
    out.mkdir(parents=True, exist_ok=True)
    fixtures = json.loads(Path("docs/mcts/fixtures.json").read_text(encoding="utf8"))
    stats = {}
    matrices = []
    for stage, model in [("before", "supervised"), ("challenger", "candidate")]:
        path = root / (model + ".json")
        digest = sha256(path.read_bytes()).hexdigest()
        if stage == "before":
            assert path.read_bytes() == Path("tests/fixtures/treeWeights.json").read_bytes()
        assert digest == (root / stage / "weights.sha256").read_text().strip()
        records = []
        pgns = []
        for level in LEVELS:
            a, pgn = verify(root / stage / str(level), fixtures)
            assert pgn.count('"Stockfish 19 Lite ' + str(level) + '"') == 100
            pgns.append(pgn)
            records.append(a)
        mat = np.stack(records)
        matrices.append(mat)
        stats[stage] = dict(
            sha256=digest,
            points=float(mat.sum()),
            levels=dict(zip(LEVELS, mat.sum(axis=(1, 2)).tolist())),
            wins=int((mat == 1).sum()),
            draws=int((mat == 0.5).sum()),
            losses=int((mat == 0).sum()),
        )
        (out / (stage + ".pgn")).write_text("\n".join(pgns), encoding="utf8")
    stats["change"] = compare(*matrices)
    if distilled:
        model = json.loads((root / "candidate.json").read_text())
        for name in ["spatial34", "openings34"]:
            assert (
                sha256(Path("models", name + ".json").read_bytes()).hexdigest()
                == model[name]
            )
        stats["fit"] = json.loads((root / "fit.json").read_text())["selected"]
    else:
        counts = Counter()
        plies = 0
        for i in range(8):
            with (root / f"trace-{i}.jsonl").open() as f:
                for line in f:
                    game = json.loads(line)
                    counts[game["outcome"]] += 1
                    plies += len(game["moves"])
        assert sum(counts.values()) == 10000
        stats["selfplay"] = dict(games=10000, plies=plies, outcomes=counts)
    name = "candidate" if stats["change"]["promoted"] else "supervised"
    (out / "champion.json").write_bytes((root / (name + ".json")).read_bytes())
    text = json.dumps(stats, indent=2)
    print(text)
    (out / "results.json").write_text(text + "\n")


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Run without -O to enable replay checks")
    report(*map(Path, sys.argv[1:3]), distilled="--distilled" in sys.argv)
