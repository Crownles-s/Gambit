"""Replay every game, verify color pairs, and bootstrap complete openings."""
from pathlib import Path
import io, json, math, random, sys
import chess.pgn
from hashlib import sha256
if not __debug__:
    raise RuntimeError("Run verification without -O")


root = Path(sys.argv[1] if len(sys.argv)>1 else 'runs/491')
dest = Path(sys.argv[2] if len(sys.argv)>2 else 'docs/v491')
dest.mkdir(parents=True, exist_ok=True)
fixtures = json.loads(Path("docs/v491/fixtures.json").read_text())
n = 2 * len(fixtures)
assert n == 500
starts = set()
for eco, name, pgn in fixtures:
    seed = chess.pgn.read_game(io.StringIO(pgn))
    assert not seed.errors and not seed.end().board().is_game_over()
    starts.add(tuple(seed.end().board().fen().split()[:4]))
assert len(starts) == n // 2
confirm = "--confirm" in sys.argv[3:]
levels = [1320,1500,1600,1800,2000] if confirm else [1400]
matches = {}
report = dict(games=n, openings=len(fixtures), simulations=8, nodes=500, stockfishSettings=levels)
for label in ('before', 'after'):
    scores, records = [], []
    for i in range(n):
        raw = json.loads((root / label / f'{i+1:03}.json').read_text())
        game = chess.pgn.read_game(io.StringIO(raw['pgn']))
        assert game and not game.errors and int(game.headers['Round'])==i+1
        assert game.headers['Black' if i%2 else 'White']=='Jonathan MCTS'
        assert game.headers['White' if i%2 else 'Black']==f'Stockfish 19 Lite {levels[(i//2)%len(levels)]}'
        line = chess.pgn.read_game(io.StringIO(fixtures[i//2][2]))
        opening = list(line.mainline_moves())
        moves = list(game.mainline_moves())
        assert not line.errors and opening==moves[:len(opening)] and len(moves)==raw['plies']
        board = game.end().board()
        assert board.is_game_over() or board.is_repetition(3) or board.is_fifty_moves()
        result = board.result(claim_draw=True)
        assert result!='*' and result==game.headers['Result']==raw['result']
        white = {'1-0':1,'0-1':0,'1/2-1/2':.5}[result]
        score = 1-white if i%2 else white
        assert raw['score']==score and raw['round']==i+1
        assert raw['color']==('b' if i%2 else 'w') and raw['opening']==len(opening)
        assert game.headers['ECO']==fixtures[i//2][0]
        scores.append(score)
        records.append(raw['pgn'].strip())
    (dest / (label+'.pgn')).write_text('\n\n'.join(records)+'\n')
    matches[label]=[sum(scores[i:i+2]) for i in range(0,n,2)]
    report[label]=dict(wins=scores.count(1),draws=scores.count(.5),losses=scores.count(0),points=sum(scores),white=sum(scores[::2]),black=sum(scores[1::2]),pairs=matches[label])
    report[label]["bands"]={str(level):sum(matches[label][j::len(levels)]) for j,level in enumerate(levels)}
    print(label, sum(scores), flush=True)
def elo(points):
    # Cap only extreme bootstrap replicates at a quarter point from the edges.
    x = min(n-.25,max(.25,points))
    return 400*math.log10(x/(n-x))
def compare(a,b):
    rng = random.Random(4545)
    pairs = list(zip(matches[a],matches[b]))
    bootstrap = []
    for _ in range(20000):
        one,two = zip(*rng.choices(pairs,k=len(pairs)))
        bootstrap.append(elo(sum(two))-elo(sum(one)))
    bootstrap.sort()
    return dict(elo=round(elo(report[b]['points'])-elo(report[a]['points']),2),
                interval=[round(bootstrap[i],2) for i in (500,19499)])
report["training"]=compare("before","after")
for label in matches:
    block=report[label]
    block["relativeElo"]=round(elo(block["points"]),2)
    rand=random.Random(491)
    trials=sorted(elo(sum(rand.choices(matches[label],k=n//2))) for _ in range(20000))
    block["interval"]=[round(trials[i],2) for i in (500,19499)]
for kind,file in (("before","frozen.json"),("after","student.json")):
    source=root.parent if confirm else root
    report[kind]["sha256"]=sha256((source/file).read_bytes()).hexdigest()
fit=json.loads((source/"fit.json").read_text())
assert fit["validation"]==4000 and len(fit["trace"])==128
for trace in fit["trace"]:
    board=chess.Board()
    for move in trace["moves"]:
        board.push_uci(move)
    assert trace["lost"] == (("w" if board.turn else "b") if board.is_checkmate() else None)
    assert len(trace["moves"])==120 or board.is_game_over() or board.is_repetition() or board.is_fifty_moves()
report["validation"]=fit["metrics"]
report["passed"]=(report["training"]["interval"][0]>0 and
                   all(fit["metrics"][1][k]<=fit["metrics"][0][k] for k in ("mse","loss")))
(dest/"fit.json").write_bytes((source/"fit.json").read_bytes())
(dest/"results.json").write_text(json.dumps(report,indent=2)+"\n")
print(report["training"],"passed", report["passed"])
