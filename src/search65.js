import {history85, conversion85} from "./search85.js";
import gate80 from "../models/fusion80.json" with {type:"json"};
import { fuse80 } from "./hybrid80.js";
import { quietMoves } from "./speed7910.js";
import { publish, suggestion } from "./coordination7910.js";
import { pressure } from "./position7910.js";
import { materialCount, endingBonus, endingScore } from "./endgame799.js";
import { positionScore } from "./hybrid.js";
import { auxiliary } from "./auxiliary70.js";
import { phaseAdjustment, secondShare } from "./evaluation78.js";

const price = { p:100, n:320, b:335, r:510, q:940, k:20000 };
const mate = 30000, expired = Symbol("deadline");
const code = m => ((m.from * 128 + m.to) * 5 + " nbrq".indexOf(m.promotion ?? " "));
const sq = n => "abcdefgh"[n & 7] + (8 - (n >> 4));
const lan = m => sq(m.from) + sq(m.to) + (m.promotion || "");
const gain = m => (price[m.captured] || 0) + (m.promotion ? price[m.promotion] - 100 : 0);

// Legacy versions reuse scores only at irreversible boundaries. 7.9.9
// also tracks the reversible path for repeat visits within an iteration or retry.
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
// Exact static scores only. Draw history and terminal results are checked
// before consulting this cache and never stored here.
const static80 = new Array(65536), static85 = new Array(65536);
export function freePawnPush(board) {
  const us=board.turn(), k=board._kings[us], step=us==="w"?-16:16;
  // With the king out of check, a pawn off every king ray cannot be pinned.
  for(let s=16;s<104;s++){
    if(s&8){s+=7;continue;}
    const p=board._board[s];
    if(p?.color!==us || p.type!=="p" || board._board[s+step])continue;
    const dx=Math.abs((s&7)-(k&7)), dy=Math.abs((s>>4)-(k>>4));
    if(dx && dy && dx!==dy)return true;
  }
  return false;
}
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
export function refine(board, edges, votes, accumulator, end, limit, dual = false, net = {}, childScores, {hints,branch,preferences,onDepth}={}) {
  const pool=[], scores=[];
  // Follow only legal transposition-table replies from a completed iteration.
  function publishLine(depth, best, root){
    const order=root.map((r,i)=>({move:r.move,score:scores[i]})).sort((a,b)=>b.score-a.score);
    const pv=[];
    let move=order[0].move;
    try {
      while(move && pv.length<Math.min(depth,6)){
        board._makeMove(move);
        pv.push(lan(move));
        const reply=table.get(board._hash)?.choice;
        move=reply==null ? null : board._moves().find(m=>code(m)===reply);
      }
    } finally {
      for(let i=0;i<pv.length;i++)board._undoMove();
    }
    onDepth({depth,nodes,score:best,pv,candidates:order.slice(0,4).map(r=>lan(r.move))});
  }
  const shared=net.search7910 ? hints : undefined;
  const advanced = !!net.search799;
  const started = performance.now();
  let pieces = advanced ? materialCount(board) : 0;
  let singular, nullLine = false, previousBest, previousScore, stable = 0, tableHits = 0;
  const replies = advanced ? new Map() : null;
  const continuation = advanced ? new Map() : null;
  // Same reversible path within this search, or a new history after a
  // capture/pawn move. Bare position hashes still guide move ordering.
  const paths = [];
  let path = net.search85 ? history85(board,code,modern.age+1) : "root:" + (modern.age+1);
  function historyKey() { return board._halfMoves ? path : ""; }
  const table = net.search75 ? modern : dual ? dualTable : classicTable;
  if (net.search75) {
    modern.age++;
    modern.version = net.search85 ? 850 : net.hybrid80 ? 800 : net.search7910 ? 7910 : advanced ? 799 : net.search795 ? 795 : net.phase78 ? 78 : net.large77 ? 77 : net.fusion76 ? 76 : 75;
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
    // At 7.9.10, compare positional plans once per root move. Keep the
    // bounded preference out of tactical cutoffs and terminal scores.
    if(net.search7910 && pieces>=7) {
      board._makeMove(r.move);
      try { r.plan=-pressure(board,pieces-Number(!!r.move.captured)); }
      finally { board._undoMove(); }
      r.prior+=r.plan/180;
    }
    if(net.search7910) r.prior+=preferences?.[lan(r.move)]??0;
    if(net.hybrid80) r.prior+=1.2*edges[r.i].prior;
    r.order = r.prior;
    if(net.search7910 && branch) r.order+=((code(r.move)*31+branch*17)%43)/55;
    if (r.move.captured && performance.now() < end)
      r.order += Math.max(-1, Math.min(1, exchangeScore(board, r.move) / 300));
  }
  function make(m) {
    if (advanced) {
      paths.push(path);
      if(m.captured) pieces--;
      path = m.captured || m.piece==="p" ? "" :
        (path || board.hash()) + "/" + code(m);
    }
    board._makeMove(m);
    board._incPositionCount();
    accumulator.push(m);
  }
  function undo() {
    if (advanced) {
      path=paths.pop();
      if(board._history.at(-1).move.captured) pieces++;
    }
    accumulator.pop();
    board._decPositionCount(board._hash);
    board._undoMove();
  }
  function evaluate(mobility, alpha, beta) {
    const cache=net.search85?static85:static80;
    const slot=net.hybrid80 ? Number(board._hash&65535n) : -1;
    if(net.hybrid80 && cache[slot]?.key===board._hash){
      hits++;
      return cache[slot].value;
    }
    const phase = net.phase78 && (!net.search7910 || pieces<=12 || pieces>=26);
    const base = (net.search85 && pieces<=10 ? conversion85(board) : 0) + positionScore(board, true, true) + (advanced && pieces<=10 ? endingBonus(board) : 0) + (phase ? phaseAdjustment(board) : 0);
    // The neural correction is clamped to 110 cp. Outside the auxiliary
    // gate a bound is sufficient for a fail-high or fail-low.
    if(net.search7910 && !net.hybrid80){
      if(base-110>beta+220)return base-110;
      if(base+110<alpha-220)return base+110;
    }
    if(net.search85){
      if(base-320>=beta)return Math.floor(base-320);
      if(base+320<=alpha)return Math.ceil(base+320);
    }
    const neural = accumulator.evaluate(board, mobility) * 400;
    if(net.hybrid80){
      // Cloud scores predict a *searched* line. At a tactical leaf retain
      // material and the independent static evaluator so search doesn't
      // count the same future capture twice.
      if(base-320>=beta)return Math.floor(base-320);
      if(base+320<=alpha)return Math.ceil(base+320);
      consultations++;
      const second=auxiliary(board)*0.38;
      const forecast=fuse80(gate80,base,neural,second,pieces,
        board.inCheck(),board._castling.w||board._castling.b);
      const anchor=base+Math.max(-120,Math.min(120,(forecast-base)*0.46));
      const value=Math.round(anchor+Math.max(-200,Math.min(200,(second-anchor)*0.61)));
      cache[slot]={key:board._hash,value};
      return value;
    }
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
    const witness=net.hybrid80 && pieces>8 && !check && !(ply===1 && childScores) && freePawnPush(board);
    const floor=net.search795 ? -7 : -4;
    let stand;
    if(witness && !nullLine && (board.isDrawByFiftyMoves() || board.isThreefoldRepetition()))return 0;
    // 8.0's mobility coefficient is fixed at zero. Only generate tactical
    // moves after the static score fails to cut off this non-terminal node.
    if(witness && quiet){
      stand=evaluate(0,alpha,beta);
      if(stand>=beta || depth<=floor)return stand;
    }
    const moves = net.search7910 && lazy ? quietMoves(board,pool,ply) : board._moves({ legal: !lazy && !witness });
    if (!moves.length) return check ? -mate + ply : 0;
    if (lazy && !witness && !moves.some(m => {
      board._makeMove(m);
      try { return !board._isKingAttacked(m.color); }
      finally { board._undoMove(); }
    })) return 0;
    if (!witness && ((!nullLine && (board.isDrawByFiftyMoves() || board.isThreefoldRepetition())) ||
        board.isInsufficientMaterial())) return 0;
    if (advanced && !nullLine) {
      const exact = ply===1 && childScores ? childScores[lan(board._history.at(-1).move)] : undefined;
      if (Number.isFinite(exact)) { tableHits++; return exact; }
      if (pieces<=4) {
        const result = endingScore(board,pieces,ply);
        if(result!==null){ tableHits++; return result; }
      }
    }
    const hash = quiet ? null : net.search75 ? board._hash : board.hash();
    const cached = quiet ? null : table.get(hash);
    if (cached && (advanced ? !nullLine && cached.path===historyKey() :
        cached.fresh && board._halfMoves === 0) && cached.depth >= depth &&
        Math.abs(cached.score) < mate - 100 &&
        (cached.bound === "exact" || (cached.bound === "lower" && cached.score >= beta) ||
         (cached.bound === "upper" && cached.score <= alpha))) {
      hits++;
      return cached.score;
    }
    const initial = alpha;
    let best = -Infinity, choice;
    if (quiet && (!check || depth < floor)) {
      best = stand ?? evaluate(moves.length, alpha, beta);
      if (best >= beta || depth <= floor) return best;
      alpha = Math.max(alpha, best);
    }
    // Selectivity is restricted to non-PV nodes away from mate, draw
    // boundaries, low material and checks. Never store a synthetic null line.
    const selective = advanced && !quiet && !check && !nullLine && beta-alpha===1 &&
      Math.abs(beta)<1800 && pieces>=13 && board._halfMoves<80 &&
      board._getPositionCount(board._hash)===1 && moves.length>=6 &&
      moves.some(m => m.piece!=="p" && m.piece!=="k");
    if (selective) {
      const score=evaluate(moves.length,alpha,beta);
      if(depth<=2 && score-165*depth>=beta) {pruned++;return beta;}
      if(depth>=3 && score>=beta+60 && pieces>=16 &&
          moves.some(m=>m.piece==="r"||m.piece==="q")) {
        // chess.js 1.4.0 skips incremental hashing on a null move.
        const saved=board._hash;
        board._makeMove(board._moveFromSan("--",false));
        board._hash=board._computeHash();
        nullLine=true;
        let reduced;
        try { reduced=-search(depth-3,-beta,1-beta,ply+1); }
        finally { nullLine=false; board._undoMove(); board._hash=saved; }
        if(reduced>=beta && reduced<mate-100) {pruned++;return beta;}
      }
    }
    const previous = advanced ? code(board._history.at(-1).move) : 0;
    const counter = replies?.get(previous);
    const hint=shared && !quiet && !nullLine ? suggestion(shared,hash) : undefined;
    const ordered = [];
    for (const m of moves) {
      const forcing = m.captured || m.promotion;
      if (quiet && !check && !forcing) continue;
      const id = code(m);
      let rank = id === cached?.choice ? 1000000 :
        forcing ? 100000 + 16 * gain(m) - price[m.piece] :
        id === killers[ply] ? 80000 : history[m.from * 128 + m.to];
      if(advanced && id!==cached?.choice) {
        if(id===hint)rank+=500000;
        if (forcing && !quiet && depth>=2 && m.captured && price[m.piece]>gain(m) &&
            exchangeScore(board,m,2)<0) rank-=120000;
        if (!forcing) rank+=(counter===id?60000:0)+(continuation.get(previous*100000+id)??0);
      }
      ordered.push({m, id, rank});
    }
    ordered.sort((a,b) => b.rank - a.rank);
    for (let i = 0; i < ordered.length; i++) {
      const {m, id} = ordered[i];
      make(m);
      let score;
      try {
        if ((lazy || witness) && board._isKingAttacked(m.color)) continue;
        // Delta pruning is restricted to losing non-checking captures in
        // crowded positions. Never prune promotions, evasions or mate windows.
        if (net.search75 && lazy && moves.length>22 && m.captured && !m.promotion &&
            Math.abs(alpha)<2000 && best+gain(m)+310<alpha && !board.inCheck()) {
          pruned++;
          continue;
        }
        // ProbCut needs both a tactical and a reduced-depth confirmation.
        if (selective && depth>=5 && m.captured && i<3 && !m.promotion &&
            -search(0,-beta-180,-beta-179,ply+1)>=beta+180 &&
            -search(depth-4,-beta-180,-beta-179,ply+1)>=beta+180) {
          pruned++; return beta;
        }
        const extend = advanced && !quiet && ply<=4 && depth<=4 &&
          ((check && moves.length===1) || (depth===1 && i<2 && board.inCheck()));
        if (!i || quiet || extend || (witness && !choice)) score = -search(depth - 1 + Number(extend), -beta, -alpha, ply + 1);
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
          if(advanced && !nullLine){
            replies.set(previous,id);
            const pair=previous*100000+id;
            continuation.set(pair,(continuation.get(pair)??0)+depth*depth*2);
          }
          killers[ply] = id;
          history[m.from * 128 + m.to] += depth * depth;
        }
        break;
      }
    }
    if (shared && !quiet && !nullLine) publish(shared,hash,choice,depth);
    if (!quiet && !nullLine) remember(table, hash, { path:advanced ? historyKey() : undefined, fresh: board._halfMoves === 0, depth, score:best, choice,
      bound:best <= initial ? "upper" : best >= beta ? "lower" : "exact" });
    return best;
  }
  try {
    for (let depth = 1; depth <= (dual ? 14 : 8); depth++) {
      if(net.search85 && branch && depth===1){
        const ranked=[...root].sort((a,b)=>b.prior-a.prior);
        ranked[branch%ranked.length].order+=100;
      }
      root.sort((a,b) => b.order - a.order);
      scores.length=0;
      let best = -Infinity;
      for (const r of root) {
        make(r.move);
        let score;
        try {
          // Search the leading moves with a wide window. A late challenger
          // must improve on the current line before receiving a full search.
          if (advanced && r.i===singular) {
            score = -search(depth,-Infinity,Infinity,1);
          } else if (net.search75 && depth>=3 && !scores.length && Math.abs(r.previous)<2000) {
            const low = r.previous-65, high = r.previous+65;
            score = -search(depth-1,-high,-low,1);
            if (score<=low || score>=high) {
              retries++;
              score = -search(depth-1,-Infinity,Infinity,1);
            }
          } else if (depth > 1 && scores.length >= (net.hybrid80 ? 2 : 4)) {
            // A late quiet candidate must first clear a reduced probe.
            // Verify a successful probe at the full depth before promotion.
            const reduce=!!net.hybrid80 && depth>=3 && scores.length>=(net.search85 ? 4 : 6) &&
              !r.move.captured && !r.move.promotion && !board.inCheck() &&
              r.prior<(net.search85?.5:.34) && r.previous<best-70;
            score = -search(depth - (reduce ? 2 : 1), -best - 1, -best, 1);
            if(reduce && score>best)score=-search(depth-1,-best-1,-best,1);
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
        r.order = scores[i] + r.prior + (r.plan??0)*0.25;
        r.previous = scores[i];
        last[r.i] = (dual ? 1 + (net.search7910 ? 0.43 : 0.28) * r.prior : r.prior + 0.04) *
          Math.exp((r.plan??0)/135-Math.min(60, gap / (net.search7910 ? 44 : 65) + Math.max(0, gap - 50) / 15));
      });
      completed = depth;
      if(onDepth)publishLine(depth,best,root);
      if (best > mate - 100) break;
      if (advanced) {
        // Every late challenger has been tested against the leader. A
        // narrow-window failure only proves it is worse, not by how much.
        // Recheck alternatives against a stricter margin before extending.
        singular=undefined;
        if(depth>=3 && depth<=6 && Math.abs(best)<1800 &&
           scores.filter(x=>x>best-100).length===1 && root.length<=12) {
          const winner=scores.indexOf(best);
          let unique=true;
          for(const [i,r] of root.entries()) {
            if(i===winner)continue;
            make(r.move);
            try { unique=-search(depth-2,99-best,100-best,1)<best-100; }
            finally { undo(); }
            if(!unique)break;
          }
          if(unique) singular=root[winner].i;
        }
      }
      if (advanced && Number.isFinite(end)) {
        const leader=root[scores.indexOf(best)].i;
        const gap=best-scores.slice().sort((a,b)=>b-a)[1];
        stable=leader===previousBest && Math.abs(previousScore-best)<35 ? stable+1 : 0;
        previousBest=leader;
        previousScore=best;
        const fraction=net.search85 && (depth<4 || gap<65 || Math.abs(best)<60) ? 1 : stable>=2 && gap>100 ? 0.54 : stable && gap>55 ? 0.80 : 1;
        if(performance.now()-started >= (end-started)*fraction) break;
      }
    }
  } catch (error) {
    if (error !== expired) throw error;
  }
  return last ? { votes:last, depth:completed, nodes, hits, consultations, pruned, retries, tableHits } : null;
}
