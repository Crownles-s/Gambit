import { Chess } from "chess.js";
// MCTS training and headless matches. Generate just the move fields the policy consumes.
// Pin chess.js 1.4.0 and test search parity before updating this adapter.
const sq = (n) => "abcdefgh"[n & 7] + (8 - (n >> 4));
export class FastBoard extends Chess {
  moves(o) {
    if (!o?.verbose || o.square) return super.moves(o);
    return this._moves().map((raw) => {
      const from = sq(raw.from),
        to = sq(raw.to);
      this._makeMove(raw);
      const check = this.inCheck() ? (this.isCheckmate() ? "#" : "+") : "";
      this._undoMove();
      return {
        raw,
        from,
        to,
        piece: raw.piece,
        captured: raw.captured,
        promotion: raw.promotion,
        lan: from + to + (raw.promotion || ""),
        san:
          (raw.piece === "k" && Math.abs(raw.from - raw.to) === 2
            ? "O-O"
            : "") + check,
      };
    });
  }
  move(m, ...args) {
    if (!m.raw) return super.move(m, ...args);
    this._makeMove(m.raw);
    this._incPositionCount();
    return m;
  }
  undo() {
    const hash = this._hash;
    if (this._undoMove()) this._decPositionCount(hash);
  }
}
