"""Compare one legal example per material class against python-chess."""
import chess, chess.syzygy, random, subprocess, sys
from pathlib import Path
root=Path("desktop/tables")
rng=random.Random(500)
files=sorted(root.glob("*.rtbw"))
assert len(files)==35
proc=subprocess.Popen([sys.argv[1],str(root)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
with chess.syzygy.open_tablebase(str(root)) as tables:
    for file in files:
        assert file.with_suffix(".rtbz").exists()
        a,b=file.stem.split("v")
        for _ in range(1000):
            pos=chess.Board(None)
            for square,piece in zip(rng.sample(range(64),len(a+b)),a+b.lower()):
                pos.set_piece_at(square,chess.Piece.from_symbol(piece))
            if pos.is_valid() and any(pos.legal_moves):break
        print(pos.fen(),file=proc.stdin,flush=True)
        raw=proc.stdout.readline().split()
        assert raw,(file,pos.fen())
        n=int(raw[0])
        move=chess.Move((n>>10)&63,(n>>4)&63,[None,5,4,3,2][(n>>16)&7])
        assert move in pos.legal_moves and (n&15)==2+tables.probe_wdl(pos),(file,move,pos.fen(),n)
        pos.push(move)
        assert -tables.probe_wdl(pos)==(n&15)-2
proc.stdin.close()
assert proc.wait()==0
print("35 material classes passed")
