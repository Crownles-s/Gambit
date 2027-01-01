import { Chess } from "chess.js";

const value = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const mate = 100000;
const expired = Symbol("expired");

function evaluate(game) {
  let score = 0;
  game.board().forEach((rank, row) =>
    rank.forEach((piece, col) => {
      if (!piece) return;
      const center = 7 - Math.abs(col - 3.5) - Math.abs(row - 3.5);
      const advance = piece.color === "w" ? 7 - row : row;
      let bonus = 0;
      if (piece.type === "p") bonus = center * 3 + advance * 5;
      if ("nb".includes(piece.type)) bonus = center * 8;
      if (piece.type === "r") bonus = advance * 2;
      if (piece.type === "k" && (col === 6 || col === 2) && advance === 0)
        bonus = 30;
      score +=
        (piece.color === game.turn() ? 1 : -1) * (value[piece.type] + bonus);
    }),
  );
  return score;
}
function priority(move) {
  return (
    (move.captured ? value[move.captured] * 10 - value[move.piece] : 0) +
    (move.promotion ? value[move.promotion] : 0) +
    (move.san.includes("+") ? 45 : 0)
  );
}

// Cache ordering hints only. A repeated position can have a different
// draw history, so the original search score cannot safely be reused.
function search(game, depth, alpha, beta, ctx, ply) {
  if (performance.now() >= ctx.deadline) throw expired;
  if (game.isCheckmate()) return -mate + ply;
  if (game.isDraw()) return 0;
  const tactical = depth <= 0,
    check = game.inCheck();
  if (tactical) {
    const stand = evaluate(game);
    if (depth <= -3) return stand;
    if (!check) {
      if (stand >= beta) return beta;
      alpha = Math.max(alpha, stand);
      if (!game.moves().some((m) => m.includes("x") || m.includes("=")))
        return alpha;
    }
  }
  const key = game.hash(),
    hint = ctx.table.get(key);
  const rank = (m) => (m.lan === hint ? 100000 : 0) + priority(m);
  const moves = game
    .moves({ verbose: true })
    .filter((m) => !tactical || check || m.captured || m.promotion)
    .sort((a, b) => rank(b) - rank(a));
  for (const move of moves) {
    game.move(move);
    let score;
    try {
      score = -search(game, depth - 1, -beta, -alpha, ctx, ply + 1);
    } finally {
      game.undo();
    }
    if (score > alpha) {
      if (ctx.table.size < 16000) ctx.table.set(key, move.lan);
      if (score >= beta) return beta;
      alpha = score;
    }
  }
  return alpha;
}

export function replay(moves, Board = Chess, startFen) {
  const game = new Board(startFen);
  for (const move of moves) game.move(move);
  return game;
}

// The policy is a prior at the root. Completed search depths take precedence
// over incomplete passes, including when a slower phone hits the time budget.
export function choose(game, policy, level = "classic", budget = 1150) {
  if (game.isGameOver()) return null;
  const moves = game.moves({ verbose: true });
  const winning = moves.find((move) => move.san.endsWith("#"));
  if (winning) return winning;
  const logits = policy ? policy(game, moves) : moves.map(() => 0);
  const ranked = moves
    .map((move, i) => ({ move, logit: logits[i] }))
    .sort((a, b) => b.logit - a.logit);
  if (level === "gentle" && policy) return ranked[0].move;
  const ctx = { deadline: performance.now() + budget, table: new Map() };
  let best = ranked[0].move;
  const top = ranked[0].logit;
  for (let depth = 1; depth <= (level === "deep" ? 7 : 5); depth++) {
    let choice = best,
      bestScore = -Infinity;
    try {
      for (const { move, logit } of ranked) {
        const bonus = Math.max(-45, (logit - top) * 6);
        game.move(move);
        let score;
        try {
          score =
            -search(game, depth - 1, -Infinity, bonus - bestScore, ctx, 1) +
            bonus;
        } finally {
          game.undo();
        }
        if (score > bestScore) {
          choice = move;
          bestScore = score;
        }
      }
    } catch (error) {
      if (error !== expired) throw error;
      break;
    }
    best = choice;
    ranked.sort(
      (a, b) => Number(b.move === choice) - Number(a.move === choice),
    );
  }
  return best;
}
