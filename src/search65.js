import { positionScore } from "./hybrid.js";
import { auxiliary } from "./auxiliary70.js";
import { phaseAdjustment, secondShare } from "./evaluation78.js";

const price = { p:100, n:320, b:335, r:510, q:940, k:20000 };
const mate = 30000, expired = Symbol("deadline");
const code = m => ((m.from * 128 + m.to) * 5 + " nbrq".indexOf(m.promotion ?? " "));
const sq = n => "abcdefgh"[n & 7] + (8 - (n >> 4));
const lan = m => sq(m.from) + sq(m.to) + (m.promotion || "");
const gain = m => (price[m.captured] || 0) + (m.promotion ? price[m.promotion] - 100 : 0);

// Bounded per worker. Only reuse scores at irreversible boundaries, where
// earlier repetitions can no longer affect the result. Else reuse move order.
const classicTable = new Map(), dualTable = new Map();
// Two-way replacement avoids the linear eviction stalls of a full JS Map.
// Keep full keys and a generation tag. Never reuse a score from a different evaluator.
export class SearchTable {
  constructor() {
    this.slots = new Array(65536);
    this.age = 0;
  }
  get(key) {
    const i = Number(key & 32767n)*2;
    for (let j=i;j<i+2;j++) {
      const entry = this.slots[j];
      if (entry?.key===key && entry.version===this.version) return entry;
    }
  }
  put(key, data) {
    const i = Number(key & 32767n)*2;
    const priority = e => !e || e.version!==this.version || e.key===key ? -Infinity :
      e.depth + Number(e.bound==="exact")*2 - 3*(this.age-e.age);
    const j = priority(this.slots[i])<=priority(this.slots[i+1]) ? i : i+1;
    const old = this.slots[j];
    if (old?.key===key && old.version===this.version && old.depth>data.depth &&
        old.bound==="exact" && old.fresh && !data.fresh) return;
    this.slots[j] = {...data,key,age:this.age,version:this.version};
  }
}
const modern = new SearchTable();
function remember(table, key, entry) {
  if (table===modern) return table.put(key,entry);
  if (table.size >= 16384 && !table.has(key)) table.delete(table.keys().next().value);
  table.set(key, entry);
}

// Follow legal recaptures by the cheapest attacker, including discovered
// defenders. Used for ordering, never as proof that a sacrifice fails.
export function exchangeScore(board, move, depth = 5) {
  if (!depth) return gain(move);
  board._makeMove(move);
  try {
    let cheapest;
    for (const reply of board._moves()) {
      if (reply.to !== move.to || !reply.captured) continue;
      if (!cheapest || price[reply.piece] < price[cheapest.piece]) cheapest = reply;
    }
    return gain(move) - (cheapest ? Math.max(0, exchangeScore(board, cheapest, depth - 1)) : 0);
  } finally {
    board._undoMove();
  }
}

// MCTS supplies the root order and a preference between close alternatives.
// A deadline interrupts the current iteration without replacing the last one.
export function refine(board, edges, votes, accumulator, end, limit, dual = false, net = {}) {
  const table = net.search75 ? modern : dual ? dualTable : classicTable;
  if (net.search75) {
    modern.age++;
    modern.version = net.search795 ? 795 : net.phase78 ? 78 : net.large77 ? 77 : net.fusion76 ? 76 : 75;
  }
  let pruned = 0, retries = 0;
  let consultations = 0;
  let nodes = 0, hits = 0, completed = 0, last;
  const history = new Int32Array(128 * 128), killers = [];
  const index = new Map(edges.map((e,i) => [e.move.lan, i]));
  const root = board._moves().map(move => ({move, i:index.get(lan(move))}))
    .filter(r => !edges[r.i].mate);
  if (root.length < 2 || performance.now() >= end) return null;
  const peak = Math.max(1, ...votes);
  for (const r of root) {
    r.prior = (votes[r.i] + 0.25 * edges[r.i].prior) / peak;
    r.order = r.prior;
    if (r.move.captured && performance.now() < end)
      r.order += Math.max(-1, Math.min(1, exchangeScore(board, r.move) / 300));
  }
  function make(m) {
    board._makeMove(m);
    board._incPositionCount();
    accumulator.push(m);
  }
  function undo() {
    accumulator.pop();
    board._decPositionCount(board._hash);
    board._undoMove();
  }
  function evaluate(mobility, alpha, beta) {
    const base = positionScore(board, true, true) + (net.phase78 ? phaseAdjustment(board) : 0);
    const neural = accumulator.evaluate(board, mobility) * 400;
    const local = base + Math.max(-110, Math.min(110, (neural - base) * 0.42));
    // Consult the independent net near the search window. Bound its influence
    // so that large material swings and proven mates stay Jonathan's decision.
    if (!dual || local < alpha - 220 || local > beta + 220 || board.inCheck())
      return Math.round(local);
    consultations++;
    const second = auxiliary(board) * 0.38;
    const share = net.fusion76 ? secondShare(local,second,neural,net.large77) : 0.62;
    return Math.round(local + Math.max(-210, Math.min(210, (second - local) * share)));
  }
  function search(depth, alpha, beta, ply) {
    if (nodes >= limit || performance.now() >= end) throw expired;
    nodes++;
    const check = board.inCheck(), quiet = depth <= 0;
    // For quiescence we only need a single legal move to rule out stalemate.
    // Check legality of the tactical subset as it is searched.
    const lazy = quiet && !check;
    const moves = board._moves({ legal: !lazy });
    if (!moves.length) return check ? -mate + ply : 0;
    if (lazy && !moves.some(m => {
      board._makeMove(m);
      try { return !board._isKingAttacked(m.color); }
      finally { board._undoMove(); }
    })) return 0;
    if (board.isDrawByFiftyMoves() || board.isThreefoldRepetition() ||
        board.isInsufficientMaterial()) return 0;
    const hash = quiet ? null : net.search75 ? board._hash : board.hash();
    const cached = quiet ? null : table.get(hash);
    if (cached?.fresh && board._halfMoves === 0 && cached.depth >= depth &&
        Math.abs(cached.score) < mate - 100 &&
        (cached.bound === "exact" || (cached.bound === "lower" && cached.score >= beta) ||
         (cached.bound === "upper" && cached.score <= alpha))) {
      hits++;
      return cached.score;
    }
    const initial = alpha;
    let best = -Infinity, choice;
    const floor = net.search795 ? -7 : -4;
    if (quiet && (!check || depth < floor)) {
      best = evaluate(moves.length, alpha, beta);
      if (best >= beta || depth <= floor) return best;
      alpha = Math.max(alpha, best);
    }
    const ordered = [];
    for (const m of moves) {
      const forcing = m.captured || m.promotion;
      if (quiet && !check && !forcing) continue;
      const id = code(m);
      const rank = id === cached?.choice ? 1000000 :
        forcing ? 100000 + 16 * gain(m) - price[m.piece] :
        id === killers[ply] ? 80000 : history[m.from * 128 + m.to];
      ordered.push({m, id, rank});
    }
    ordered.sort((a,b) => b.rank - a.rank);
    for (let i = 0; i < ordered.length; i++) {
      const {m, id} = ordered[i];
      make(m);
      let score;
      try {
        if (lazy && board._isKingAttacked(m.color)) continue;
        // Delta pruning is restricted to losing non-checking captures in
        // crowded positions. Never prune promotions, evasions or mate windows.
        if (net.search75 && lazy && moves.length>22 && m.captured && !m.promotion &&
            Math.abs(alpha)<2000 && best+gain(m)+310<alpha && !board.inCheck()) {
          pruned++;
          continue;
        }
        if (!i || quiet) score = -search(depth - 1, -beta, -alpha, ply + 1);
        else {
          const reduce = depth >= 3 && i >= 4 && !check && !m.captured &&
            !m.promotion && !board.inCheck() && id !== killers[ply];
          const reduction = !reduce ? 0 : net.search75 && depth>=5 && i>=10 &&
            !history[m.from*128+m.to] ? 2 : 1;
          score = -search(depth - 1 - reduction, -alpha - 1, -alpha, ply + 1);
          if (reduce && score > alpha)
            score = -search(depth - 1, -alpha - 1, -alpha, ply + 1);
          if (score > alpha && score < beta)
            score = -search(depth - 1, -beta, -alpha, ply + 1);
        }
      } finally {
        undo();
      }
      if (score > best) { best = score; choice = id; }
      alpha = Math.max(alpha, score);
      if (alpha >= beta) {
        if (!quiet && !m.captured && !m.promotion) {
          killers[ply] = id;
          history[m.from * 128 + m.to] += depth * depth;
        }
        break;
      }
    }
    if (!quiet) remember(table, hash, { fresh: board._halfMoves === 0, depth, score:best, choice,
      bound:best <= initial ? "upper" : best >= beta ? "lower" : "exact" });
    return best;
  }
  try {
    for (let depth = 1; depth <= (dual ? 14 : 8); depth++) {
      root.sort((a,b) => b.order - a.order);
      const scores = [];
      let best = -Infinity;
      for (const r of root) {
        make(r.move);
        let score;
        try {
          // Search the leading moves with a wide window. A late challenger
          // must improve on the current line before receiving a full search.
          if (net.search75 && depth>=3 && !scores.length && Math.abs(r.previous)<2000) {
            const low = r.previous-65, high = r.previous+65;
            score = -search(depth-1,-high,-low,1);
            if (score<=low || score>=high) {
              retries++;
              score = -search(depth-1,-Infinity,Infinity,1);
            }
          } else if (depth > 1 && scores.length >= 4) {
            score = -search(depth - 1, -best - 1, -best, 1);
            if (score > best) score = -search(depth - 1, -Infinity, -best, 1);
            else score = Math.min(score, best - 110);
          } else score = -search(depth - 1, -Infinity, 110 - best, 1);
        } finally {
          undo();
        }
        scores.push(score);
        best = Math.max(best, score);
      }
      last = votes.map(() => 0);
      root.forEach((r,i) => {
        const gap = best - scores[i];
        r.order = scores[i] + r.prior;
        r.previous = scores[i];
        last[r.i] = (dual ? 1 + 0.28 * r.prior : r.prior + 0.04) *
          Math.exp(-Math.min(60, gap / 65 + Math.max(0, gap - 50) / 15));
      });
      completed = depth;
      if (best > mate - 100) break;
    }
  } catch (error) {
    if (error !== expired) throw error;
  }
  return last ? { votes:last, depth:completed, nodes, hits, consultations, pruned, retries } : null;
}
