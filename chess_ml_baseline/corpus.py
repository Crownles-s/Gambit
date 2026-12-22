"""Build a compact training set from standard Lichess monthly PGN exports."""
import argparse
import hashlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import json
from itertools import islice
import sqlite3
import tempfile
from contextlib import closing
import random
import re
import chess
import numpy as np
import zstandard
from chess_position_inspector import board_to_tensor, move_to_index

# Store one common orientation. Black's home rank is reflected to the bottom.
def relative(board):
    return board if board.turn else board.mirror()


def encode_choices(board, moves):
    attacks = {}
    def mask(sq):
        if sq not in attacks:
            attacks[sq] = (int(board.is_attacked_by(chess.BLACK, sq)) |
                           2 * int(board.is_attacked_by(chess.WHITE, sq)) |
                           4 * int(bool(board.attackers_mask(chess.BLACK, sq) & board.pawns)))
        return attacks[sq]
    return [(move_to_index(m), mask(m.from_square), mask(m.to_square)) for m in moves]


def process(row):
    seed, text = row
    game = chess.Board()
    moves = []
    clean = re.sub(r'\{[^}]*\}|\d+\.+|\$\d+', ' ', text)
    try:
        for san in clean.split():
            if san in ('1-0', '0-1', '1/2-1/2', '*'):
                break
            moves.append(game.push_san(san.rstrip('?!')))
    except ValueError:
        return None
    if len(moves) < 30 or len(moves) > 400:
        return None
    samples = set(random.Random(seed).sample(range(len(moves)), min(36, len(moves))))
    game.reset()
    result = []
    for i, move in enumerate(moves):
        if i in samples:
            b = relative(game)
            choices = list(b.legal_moves)
            if 1 < len(choices) <= 96:
                target = move if game.turn else chess.Move(move.from_square ^ 56, move.to_square ^ 56, move.promotion)
                key = b._transposition_key()
                result.append((key, np.packbits(board_to_tensor(b)), np.asarray(encode_choices(b, choices),dtype=np.uint16), choices.index(target)))
        game.push(move)
    return tuple(m.uci() for m in moves), result


def checksum(path):
    digest = hashlib.sha256()
    with path.open('rb') as stream:
        for chunk in iter(lambda: stream.read(1048576), b''):
            digest.update(chunk)
    return digest.hexdigest()


def filtered(path, rating, cap):
    # PGN export has one movetext line per game.
    eligible, normal, elo = False, False, []
    accepted = 0
    with zstandard.open(path, 'rt', encoding='utf-8') as stream:
        for i, line in enumerate(stream):
            if line.startswith('[Event '):
                eligible = line.startswith(('[Event "Rated Classical ', '[Event "Rated Blitz ', '[Event "Rated Rapid '))
                elo = []
                normal = False
            elif line.startswith(('[WhiteElo ', '[BlackElo ')):
                val = line.split('"')[1]
                elo.append(int(val) if val.isdecimal() else 0)
            elif line.startswith('[Termination '):
                normal = line.startswith('[Termination "Normal"]')
            elif line.startswith('1.') and eligible and normal and len(elo)==2 and min(elo)>=rating:
                yield (i, line)
                accepted += 1
                if cap and accepted >= cap:
                    break


SHARD_SIZE = 32768


def batches(pool, source, workers):
    # ProcessPoolExecutor.map eagerly queues its inputs on Python 3.12.
    while batch := list(islice(source, 32 * workers)):
        yield from pool.map(process, batch, chunksize=8)


def save_rows(path, rows):
    # Leading zero masks padded actions. Top-5 metrics need five slots.
    width = max(5, max(len(r[2]) for r in rows))
    ids = np.zeros((len(rows), width, 3), np.uint16)
    for i, (_, _, legal, _) in enumerate(rows):
        ids[i, :len(legal)] = legal
        ids[i, :len(legal), 0] += 1
    np.savez(path, boards=np.stack([r[1] for r in rows]), moves=ids,
             target=np.array([r[3] for r in rows], dtype=np.int64))


def build(train, holdout, output, rating, workers, cap):
    if holdout.resolve() in {f.resolve() for f in train}:
        raise ValueError("Use a separate archive for validation and testing")
    if cap < 0 or workers < 1:
        raise ValueError("Use a non-negative cap and at least one worker")
    output.mkdir(parents=True, exist_ok=False)
    manifest = {}
    with (tempfile.TemporaryDirectory(dir=output) as temp,
          closing(sqlite3.connect(Path(temp) / "seen.sqlite")) as seen,
          ProcessPoolExecutor(max_workers=workers) as pool):
        seen.execute("CREATE TABLE seen (key BLOB PRIMARY KEY) WITHOUT ROWID")

        def fresh(key):
            return seen.execute("INSERT OR IGNORE INTO seen VALUES (?)", (key,)).rowcount

        for name, files in [('train', train), ('holdout', [holdout])]:
            rows = []
            positions = games = shards = 0
            for path in files:
                n = 0
                source = filtered(path, rating, cap if name == 'train' else 1800)
                for game in batches(pool, source, workers):
                    if not game or not fresh(b'G' + ' '.join(game[0]).encode()):
                        continue
                    n += 1
                    games += 1
                    for key, x, legal, y in game[1]:
                        if not fresh(b'P' + repr(key).encode()):
                            continue
                        rows.append((games, x, legal, y))
                        positions += 1
                        if name == 'train' and len(rows) >= SHARD_SIZE:
                            save_rows(output / f'train-{shards:06}.npz', rows)
                            shards += 1
                            rows.clear()
                            seen.commit()
                    if n % 500 == 0:
                        print(path.name, n, positions, flush=True)
                manifest[path.name] = dict(games=n, sha256=checksum(path))
                print(path.name, n, positions, flush=True)
            if not positions:
                raise ValueError('No eligible games')
            if name == 'train':
                if rows:
                    save_rows(output / f'train-{shards:06}.npz', rows)
                    shards += 1
                (output / 'shards.txt').write_text(str(shards))
                manifest[name] = dict(positions=positions, games=games)
            else:
                for split in ['validation', 'test']:
                    selected = [r for r in rows if (r[0] <= games//2) == (split == 'validation')]
                    if not selected:
                        raise ValueError("Supply more independent holdout games")
                    save_rows(output / (split + '.npz'), selected)
                    manifest[split] = dict(positions=len(selected), games=len(set(r[0] for r in selected)))
    manifest['rating'] = rating
    (output/'manifest.json').write_text(json.dumps(manifest, indent=2)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--train',type=Path,nargs='+',required=True)
    p.add_argument('--holdout',type=Path,required=True)
    p.add_argument('--output',type=Path,default=Path('runs/corpus'))
    p.add_argument('--rating',type=int,default=1800)
    p.add_argument('--workers',type=int,default=4)
    p.add_argument('--cap',type=int,default=0)
    build(**vars(p.parse_args()))
