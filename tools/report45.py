"""Replay every game, verify color pairs, and bootstrap complete openings."""
from pathlib import Path
import io, json, math, random, sys
import chess.pgn

root = Path(sys.argv[1] if len(sys.argv)>1 else 'runs/45')
dest = Path(sys.argv[2] if len(sys.argv)>2 else 'docs/v45')
dest.mkdir(parents=True, exist_ok=True)
fixtures = json.loads(Path("docs/v45/fixtures.json").read_text())
n = 2 * len(fixtures)
matches = {}
report = dict(games=n, openings=len(fixtures), simulations=16, nodes=1200, stockfishSetting=1400)
for label in ('before', 'control', 'after'):
    scores, records = [], []
    for i in range(n):
        raw = json.loads((root / label / f'{i+1:03}.json').read_text())
        game = chess.pgn.read_game(io.StringIO(raw['pgn']))
        assert game and not game.errors and int(game.headers['Round'])==i+1
        assert game.headers['Black' if i%2 else 'White']=='Jonathan MCTS'
        assert game.headers['White' if i%2 else 'Black']=='Stockfish 19 Lite 1400'
        line = chess.pgn.read_game(io.StringIO(fixtures[i//2][2]))
        opening = list(line.mainline_moves())
        moves = list(game.mainline_moves())
        assert not line.errors and opening==moves[:len(opening)] and len(moves)==raw['plies']
        board = game.end().board()
        result = board.result(claim_draw=True)
        assert result!='*' and result==game.headers['Result']==raw['result']
        white = {'1-0':1,'0-1':0,'1/2-1/2':.5}[result]
        score = 1-white if i%2 else white
        assert raw['score']==score
        scores.append(score)
        records.append(raw['pgn'].strip())
    (dest / (label+'.pgn')).write_text('\n\n'.join(records)+'\n')
    matches[label]=[sum(scores[i:i+2]) for i in range(0,n,2)]
    report[label]=dict(wins=scores.count(1),draws=scores.count(.5),losses=scores.count(0),points=sum(scores),pairs=matches[label])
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
report['search']=compare('before','control')
report['training']=compare('control','after')
report['overall']=compare('before','after')
(dest/'results.json').write_text(json.dumps(report,indent=2)+'\n')
print(report['training'], report['overall'])
