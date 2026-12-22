"""Compare engine presets on common positions. This is a reference scale for review."""
from contextlib import ExitStack
from pathlib import Path
import random
import json
import math

import chess
import chess.engine

levels = [1320, 1750, 2200, 2650, 3190]
cmd = ['node', 'node_modules/stockfish/bin/stockfish-19-lite-single.js']
rng = random.Random(42)


def value(board):
    if board.is_game_over(claim_draw=True):
        return 0 if board.is_checkmate() else 50
    info = teacher.analyse(board, chess.engine.Limit(nodes=12000), game=object())
    move = info['pv'][0]
    cp = info['score'].relative.score(mate_score=100000)
    return (100/(1+math.exp(-cp/240)),move)


def mean(records):
    return [round(sum(row[i] for row in records)/len(records), 3) for i in range(len(levels))]


def evaluate(board):
    start, best = value(board)
    losses = {best:0}
    results = []
    for player in players:
        move = player.play(board, chess.engine.Limit(nodes=3500), game=object()).move
        if move not in losses:
            board.push(move)
            result = value(board)
            opp = result[0] if isinstance(result,tuple) else result
            board.pop()
            losses[move] = max(0,start+opp-100)
        results.append(round(losses[move],4))
    return results


if __name__ == '__main__':
    sample = []
    for line in Path('docs/selfplay.jsonl').read_text().splitlines():
        row = json.loads(line)
        board = chess.Board(row['start'])
        candidates = []
        for uci in row['moves'][:65]:
            if board.legal_moves.count() > 1 and not board.is_game_over(claim_draw=True):
                candidates.append(board.copy())
            board.push_uci(uci)
        sample.extend(rng.sample(candidates,min(4,len(candidates))))
    rng.shuffle(sample)
    with ExitStack() as stack:
        teacher = stack.enter_context(chess.engine.SimpleEngine.popen_uci(cmd))
        players = []
        for elo in levels:
            player = stack.enter_context(chess.engine.SimpleEngine.popen_uci(cmd))
            player.configure({'UCI_LimitStrength':True,'UCI_Elo':elo})
            players.append(player)
        records = []
        for i,board in enumerate(sample):
            records.append(evaluate(board))
            if i%15==0:
                print(i+1, mean(records),flush=True)
        print(len(records),mean(records),flush=True)
        Path('docs/calibration.json').write_text(json.dumps(dict(levels=levels,means=mean(records),losses=records),indent=2)+'\n')
