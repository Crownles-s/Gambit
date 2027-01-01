import {reserve85} from "./search85.js";
import { positionalNet, hybrid, value70 } from "#historical-evaluators";
import model80 from "../models/hybrid80.json" with {type:"json"};
import { spatial80 } from "./hybrid80.js";
import { fastOutput } from "./speed7910.js";
import { hybridVotes, replyReserve, screenReplies } from "./hybrid.js";
import { encodeValue, valueLogit } from "./value56.js";
import { evaluations } from "./evaluationCache.js";
import advanced from "../models/hybrid65.json" with { type: "json" };
import value77 from "../models/value77.json" with { type: "json" };
import { vectorUpdates } from "./simd79.js";
import { auxiliary } from "./auxiliary70.js";
import { inherit } from "./reuse71.js";
import { blendPolicy } from "./policy72.js";
import { encodeMoves, endpoints, patch65, tower, jointPolicy, newTape, outcomes } from "./neural65.js";
import { refine } from "./search65.js";
import { Accumulator, convolution, moveSquares, patches } from "./neural60.js";
import { tacticalVotes, spatial, guide, quiet, gain, exchange, phasePriors } from "./distilled.js";
// Shared board trunk, scalar value head and position-dependent move weights.
// All features and rewards are relative to the player about to move.
const H = 16,
  F = 16,
  M = 15,
  pieces = "pnbrqk",
  prices = [1, 3, 3, 5, 9, 0];
function dot(a, b) {
  let total = 0;
  for (let i = 0; i < a.length; i++) total += a[i] * b[i];
  return total;
}
const vector = (n, f) => Array.from({ length: n }, (_, i) => f(i));
export const defaultNetwork = "hybrid80";
const scratch = newTape();
const generations = ["dual70", "reuse71", "cnn72", "tactics73", "learn74",
  "search75", "fusion76", "large77", "phase78", "parallel79", "search795", "search799",
  "search7910", "hybrid80"];
function valueState(board, net) {
  const weights = net.hybrid80 ? model80 : net.large77 ? value77 : net.dual70 ? value70 : net.hybrid65 ? advanced : hybrid;
  const state = new Accumulator(board, weights, net.parallel79 ? vectorUpdates(weights.embedding) : null);
  if (net.search7910) state.output=fastOutput(weights);
  return state;
}

// Accept stored choices from the six local development milestones.
// Retain learned weights and replay history when loading those profiles.
export const previewChoices = ["speed7910","team7911","book7912","position7913","memory7914","search7915"];
export function upgradePreview(net) {
  if (!net?.search799 || !net.speed7910) return net;
  const upgraded = { ...net, search7910:true };
  for (const id of previewChoices) delete upgraded[id];
  return upgraded;
}

export function networkChoice(saved, hasLocal) {
  if (previewChoices.includes(saved)) return "search7910";
  if (saved === "search85") return saved;
  if (saved === "search7910" || saved === defaultNetwork) return saved;
  if ((!saved || saved === "local") && hasLocal) return "local";
  return defaultNetwork;
}

// Both releases build on the same trained policy. Upgrade older personal
// heads without discarding the player's gradients or replay history.
export function currentModel(head) {
  if (!validNet(head)) return null;
  const flags = ["search50","search53","search56","search57","search592","hybrid60","hybrid65",...generations.slice(0,-1)];
  return {...head, ...Object.fromEntries(flags.map(key=>[key,true]))};
}

export function newNet(rng = Math.random) {
  const row = (n) => vector(n, () => 0.18 * (rng() - 0.5));
  return {
    trunk: vector(H, () => row(F)),
    value: row(H + 1),
    policy: vector(M, () => row(H + 1)),
    games: 0,
  };
}
export function validNet(n) {
  const row = (a, k) =>
    Array.isArray(a) &&
    a.length === k &&
    a.every((x) => Number.isFinite(x) && Math.abs(x) <= 10);
  return (
    !!n && (n.search85===undefined || (n.search85===true && n.hybrid80===true)) && (n.label===undefined || typeof n.label==="string" && n.label.length<=40) &&
    generations.every((key,i) => !i || n[key] === undefined ||
      (n[key] === true && n[generations[i-1]] === true)) &&
    (n.dual70 === undefined || (n.dual70 === true && n.hybrid65 === true &&
      n.hybrid60 === true && n.search592 === true && n.search56 === true)) &&
    Number.isSafeInteger(n.games) &&
    n.games >= 0 &&
    (n.replay65 === undefined || (Array.isArray(n.replay65) && n.replay65.length <= (n.large77 ? 1024 : 64) &&
      n.replay65.every(r => typeof r?.fen === "string" && r.fen.length <= 120 &&
        typeof r.move === "string" && /^[a-h][1-8][a-h][1-8][nbrq]?$/.test(r.move) &&
        (r.value === null || (Number.isFinite(r.value) && Math.abs(r.value) <= 1)) &&
        Number.isFinite(r.priority) && r.priority >= 0 && r.priority <= 3))) &&
    Array.isArray(n.trunk) &&
    n.trunk.length === H &&
    n.trunk.every((a) => row(a, F)) &&
    (n.blocks === undefined ||
      (Array.isArray(n.blocks) &&
        n.blocks.length === 3 &&
        n.blocks.every(
          (block) =>
            Array.isArray(block) &&
            block.length === H &&
            block.every((r) => row(r, H)),
        ))) &&
    row(n.value, H + 1) &&
    Array.isArray(n.policy) &&
    n.policy.length === M &&
    n.policy.every((a) => row(a, H + 1))
  );
}
export function sample(board, moves, net, accumulator, depth = 0) {
  const side = board.turn(),
    x = Array(F).fill(0);
  x[0] = 1;
  x[1] = +board.inCheck();
  x[2] = moves.length / 40;
  for (const p of board.board().flat())
    if (p) {
      const i = pieces.indexOf(p.type),
        us = p.color === side;
      x[3 + i + (us ? 0 : 5)] += i === 5 ? 0 : i === 0 ? 0.125 : 0.5;
      x[13] += ((us ? 1 : -1) * prices[i]) / 10;
      if (i === 0)
        x[14] +=
          ((us ? 1 : -1) *
            (us === (side === "w") ? p.square[1] - 2 : 7 - p.square[1])) /
          16;
      if (i === 5)
        x[15] += ((us ? 1 : -1) * Math.abs(p.square.charCodeAt(0) - 100.5)) / 4;
    }
  const features = moves.map((m) => {
    const rank = side === "w" ? +m.to[1] : 9 - m.to[1],
      file = m.to.charCodeAt(0) - 96;
    return [
      ...vector(6, (i) => +(m.piece === pieces[i])),
      +!!m.captured,
      m.captured ? prices[pieces.indexOf(m.captured)] / 5 : 0,
      +!!m.promotion,
      +(m.promotion === "q"),
      +m.san.includes("+"),
      +m.san.startsWith("O"),
      rank / 8,
      1 - (Math.abs(file - 4.5) + Math.abs(rank - 4.5)) / 7,
      +board.isAttacked(m.to, side === "w" ? "b" : "w"),
    ];
  });
  if (net?.hybrid65) {
    const state = accumulator ?? valueState(board,net);
    const positional = state.evaluate(board, moves.length);
    // Deeper nodes use the incremental value branch and compact policy.
    if (depth > 1 || (net.hybrid80 && depth && !(net.search85 && evaluations.entries.get(board.hash())?.batch85))) return { x, features, positional };
    const encoded = encodeMoves(moves, side);
    const active = encodeValue(board).active;
    if (net.hybrid80) {
      // The wide CNN evaluates the root. Descendants use incremental NNUE
      // and the online policy so that tactical search keeps its time budget.
      const batch=net.search85 && evaluations.entries.get(board.hash())?.batch85;
      const {maps,wdl}=batch ? batch(positional) :
        evaluations.read(board.hash(),"hybrid80",()=>spatial80(model80,active,positional));
      const cnn=encoded.map(([from,to,promotion])=>maps[from]+maps[64+to]+
        (promotion===4?1.5:promotion?-0.5:0));
      return {x,features,positional,cnn,wdl};
    }
    const maps = tower(advanced, patch65(active), endpoints(encoded), scratch);
    const logits = jointPolicy(advanced, maps, encoded);
    const cnn = net.cnn72 && (!depth || board._history.at(-1)?.move.captured ||
      board._history.at(-1)?.move.promotion)
      ? blendPolicy(board.hash(), active, encoded, moves, logits, net.tactics73) : logits;
    return { x, features, positional, cnn };
  }
  if (net?.hybrid60) {
    const state = accumulator ?? new Accumulator(board, hybrid);
    const scores = evaluations.read(board.hash(), "cnn60",
      () => convolution(hybrid, patches(encodeValue(board).active)));
    const cnn = moves.map(move => {
      const [from, to] = moveSquares(move, side);
      return scores[from] + scores[to];
    });
    return { x, features, cnn, positional: state.evaluate(board, moves.length) };
  }
  if (net?.search56) {
    const compute = () => valueLogit(positionalNet, encodeValue(board));
    const positional = net.search592
      ? evaluations.read(board.hash(), "value", compute) : compute();
    return { x, features, positional };
  }
  return { x, features };
}
function forward(net, { x, features, positional, cnn, wdl }) {
  let h = net.trunk.map((row) => Math.tanh(dot(row, x)));
  for (const block of net.blocks ?? [])
    h = block.map((row, i) => h[i] + 0.5 * Math.tanh(dot(row, h)));
  const hidden = [1, ...h];
  const weights = net.policy.map((row) => dot(row, hidden));
  const onlineShare = !Number.isFinite(positional) ? 1 : net.hybrid60 ? 0.25 : net.search56 ? 0.45 : 1;
  const policyShare = net.hybrid60 && cnn ? (net.hybrid80 ? 0.25 : 0.55) : 1;
  const online = dot(net.value, hidden);
  const value = Math.tanh(onlineShare === 1 ? online : onlineShare * online + (1 - onlineShare) * positional);
  return {
    hidden,
    logits: features.map((row, i) => policyShare === 1 ? dot(row, weights) :
      policyShare * dot(row, weights) + (1 - policyShare) * cnn[i]),
    onlineShare,
    policyShare,
    value,
    wdl: wdl ?? (net.hybrid65 ? outcomes(advanced, value) : undefined),
  };
}
function softmax(arr) {
  const max = Math.max(...arr),
    weights = arr.map((v) => Math.exp(v - max)),
    s = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / s);
}
export function update(net, example, rate = 0.015) {
  const { hidden, logits, value, onlineShare, policyShare } = forward(net, example);
  const prob = softmax(logits);
  const grad = vector(M, () => 0);
  for (let i = 0; i < prob.length; i++) {
    const diff = (example.target[i] - prob[i]) * policyShare;
    for (let j = 0; j < M; j++) grad[j] += diff * example.features[i][j];
  }
  const back = Array(H + 1).fill(0);
  function apply(row, g, inputs, head) {
    for (let j = 0; j < row.length; j++) {
      if (head) back[j] += row[j] * g;
      row[j] = Math.max(-10, Math.min(10, row[j] + rate * g * inputs[j]));
    }
  }
  apply(
    net.value,
    example.reward == null ? 0 : onlineShare * (example.reward - value) * (1 - value * value),
    hidden,
    true,
  );
  net.policy.forEach((row, i) => apply(row, grad[i], hidden, true));
  // Online tuning of residual models updates only the two heads.
  if (net.blocks) return;
  net.trunk.forEach((row, i) =>
    apply(row, back[i + 1] * (1 - hidden[i + 1] ** 2), example.x, false),
  );
}
function forcingBonus(move) {
  if (move.san.endsWith("#")) return 40;
  const delta = gain(move) - prices[pieces.indexOf(move.piece)];
  return (
    (move.san.endsWith("+") ? 0.24 : 0) +
    (move.promotion ? 0.8 : 0) +
    Math.min(1.2, Math.max(0, delta) * 0.24)
  );
}
// Only claim a win after every legal defense has a mating reply.
// Use normal moves for the first two plies so repetition and draws count.
function checkingMateInTwo(board, edges, deadline) {
  let remaining = 512;
  const checks = edges.filter(e => e.move.san.endsWith("+"))
    .sort((a, b) => b.prior - a.prior);
  for (const edge of checks) {
    if (performance.now() >= deadline) break;
    board.move(edge.move);
    try {
      if (board.isDraw()) continue;
      const replies = board.moves({ verbose: true });
      if (replies.length && replies.every(reply => {
        if (performance.now() >= deadline || remaining <= 0) return false;
        board.move(reply);
        try {
          if (board.isDraw()) return false;
          for (const finish of board._moves()) {
            if (--remaining < 0 || performance.now() >= deadline) return false;
            board._makeMove(finish);
            try {
              if (board.isCheckmate()) return true;
            } finally {
              board._undoMove();
            }
          }
          return false;
        } finally {
          board.undo();
        }
      })) return edge;
    } finally {
      board.undo();
    }
    if (remaining <= 0) break;
  }
}

export function treeSearch(
  board,
  net,
  {
    neural,
    childScores,
    hints, preferences, onDepth,
    branch = 0,
    simulations = 100,
    ms = Infinity,
    policy,
    style,
    explore = false,
    session,
    line,
    identity,
    rng = Math.random,
  } = {},
) {
  const root = { n: 0, sum: 0 },
    end = performance.now() + ms;
  const enhanced = net.search44 === true;
  const accumulator = net.hybrid60 ? valueState(board,net) : null;
  let consultations = 0;
  const table = new Map();
  let hits = 0,
    predictions = 0;
  function visit(node, depth) {
    node.n++;
    if (!net.search56) {
      if (board.isCheckmate()) return -1;
      if (board.isDraw()) return 0;
    } else if (node.terminal !== undefined) return node.terminal;
    if (!node.children) {
      // Account for the fifty-move rule when reusing evaluations.
      const key = enhanced
        ? board.hash() + ":" + board._halfMoves
        : board.hash();
      const entry = net.search56 && depth < 2 ? null : table.get(key);
      // A node has one fixed history. Never cache a repetition across paths.
      const moves = entry ? null : board.moves({ verbose: true });
      if (net.search56) {
        if (!entry && !moves.length) return (node.terminal = board.inCheck() ? -1 : 0);
        if (board.isDrawByFiftyMoves() || board.isThreefoldRepetition() ||
            board.isInsufficientMaterial()) return (node.terminal = 0);
      }
      if (entry) {
        hits++;
        node.children = entry.edges.map((e) => ({ ...e, n: 0, sum: 0 }));
        node.mate = node.children.find((c) => c.move.san.endsWith("#"));
        if (enhanced) node.initial = entry.value;
        return entry.value;
      }
      const input = sample(board, moves, net, accumulator, depth);
      const out = forward(net, input);
      if (out.wdl) out.value = 0.8 * out.value + 0.2 * (out.wdl[0] - out.wdl[2]);
      const base = policy && depth === 0 ? policy(board, moves) : null;
      if (style && depth % 2) {
        const key = board.fen().split(" ").slice(0, 4).join(" ");
        for (const r of style.lines)
          if (r.key === key) {
            const i = moves.findIndex((m) => m.lan === r.move);
            if (i >= 0) out.logits[i] += Math.min(3, Math.log1p(r.n) * 1.5);
          }
      }
      let pred = null;
      if (net.distilled && (!depth || (depth === 1 && predictions < 5))) {
        predictions++;
        const compute = () => !depth && neural ? neural : spatial(board);
        pred = net.search592 ? evaluations.read(board.hash(), "spatial", compute) : compute();
      }
      const bonus =
        pred && (!depth || enhanced) ? guide(board, moves, pred, net.search50) : null;
      const positional = net.search50 && depth <= 1 ? phasePriors(board, moves) : null;
      if (enhanced && depth > 1) {
        const material = Math.tanh((input.x[13] * 10) / 4);
        out.value = 0.78 * out.value + 0.22 * material;
      }
      const probs = softmax(
        out.logits.map(
          (v, i) =>
            (base ? net.hybrid80 ? v * 0.88 + base[i] * 0.30 : v * 0.45 + base[i] * 0.85 : v) +
            (bonus?.[i] || 0) * (depth ? 0.55 : 1) +
            (enhanced ? forcingBonus(moves[i]) : 0) +
            (positional?.[i] ?? 0) +
            (!depth && net.search7910 ? preferences?.[moves[i].lan] ?? 0 : 0) +
            (!depth && branch && !net.parallel79 ? 0.14 * Math.sin((i + 1) * branch * 9) : 0),
        ),
      );
      // Helpers probe different runners-up while the primary keeps its full
      // distribution. No candidate is removed from any worker's legal set.
      if (net.parallel79 && !depth && branch && probs.length>1) {
        const order = probs.map((_,i)=>i).sort((a,b)=>probs[b]-probs[a]);
        const focus = order[Math.min(branch,order.length-1)];
        for (let i=0; i<probs.length; i++)
          probs[i] = probs[i]*0.75 + (i===focus ? 0.25 : 0);
      }
      if (net.distilled && depth === 1) {
        const reply = net.search50 ? exchange(board, end) : quiet(board);
        node.swing = gain(node.move) - reply;
        out.value =
          0.45 * out.value +
          0.25 * (pred?.value ?? out.value) +
          0.3 * Math.tanh((input.x[13] * 10 + reply) / 3);
      }
      if (net.dual70 && depth <= 1 && !board.inCheck() && Math.abs(out.value) < 0.9) {
        consultations++;
        out.value = 0.55 * out.value + 0.45 * Math.tanh(auxiliary(board) / 1050);
      }
      if (enhanced) node.initial = out.value;
      if (!depth) root.input = input;
      node.children = moves.map((move, i) => ({
        move,
        n: 0,
        sum: 0,
        prior:
          explore && !depth
            ? 0.75 * probs[i] + (0.25 * rng() * 2) / moves.length
            : probs[i],
      }));
      node.mate = node.children.find((c) => c.move.san.endsWith("#"));
      const value = node.mate ? 1 : out.value;
      if (depth >= 2 && table.size < 2048)
        table.set(key, { edges: node.children.map((c) => ({ ...c })), value });
      return value;
    }
    const u = 1.55 * Math.sqrt(node.n);
    // Use first-play urgency relative to the parent evaluation.
    const fpu = enhanced ? Math.max(-1, node.initial - 0.12) : 0;
    const score = (c) => (c.n ? c.sum / c.n : fpu) + (u * c.prior) / (1 + c.n);
    let next = node.mate;
    if (!next) {
      let best = -Infinity;
      for (const edge of node.children) {
        if (net.search50 && edge.mate) continue;
        const s = score(edge);
        if (s > best) {
          best = s;
          next = edge;
        }
      }
      if (!next) return -1;
    }
    board.move(next.move);
    accumulator?.push(board._history.at(-1).move);
    let v;
    try {
      v = -visit(next, depth + 1);
    } finally {
      accumulator?.pop();
      board.undo();
    }
    if (net.distilled && !depth && next.swing < -0.5 && v < 1)
      v = Math.max(-1, v - 0.24 * Math.min(4, -next.swing));
    next.sum += v;
    return v;
  }
  visit(root, 0);
  if (!root.children) return null;
  const keep = net.reuse71 && session && line && !explore && (!branch || net.search85);
  const reused = keep ? inherit(root, session.follow(line, identity)) : 0;
  if (keep) session.capture(root, line, identity);
  if (net.search50 && !root.mate) {
    const win = checkingMateInTwo(board, root.children,
      Math.min(end, performance.now() + ms * 0.15));
    if (win) {
      const target = root.children.map(e => Number(e === win));
      return {
        move: win.move.lan, mate: win.move.lan, mateIn: 2,
        visits: 0, hits, refuted: [],
        counts: root.children.map(e => [e.move.lan, 0]),
        ranking: root.children.map((e, i) => [e.move.lan, target[i]]),
        example: { ...root.input, target },
      };
    }
  }
  const contested = net.search795 && (board.inCheck() ||
    root.children.some(e=>e.move.promotion) ||
    root.children.filter(e=>e.move.captured || e.move.san.endsWith("+")).length>=4);
  const forced = net.search799 && root.children.length===1;
  const reserve = net.search85 && Number.isFinite(ms) ? reserve85(ms,root.children,board.inCheck(),branch) :
    net.hybrid80 && Number.isFinite(ms) ? ms*(contested ? 0.92 : 0.88) :
    net.search799 && Number.isFinite(ms) ? ms*(contested ? 0.90 : 0.83) :
    net.dual70 && Number.isFinite(ms) ? ms * (contested ? 0.72 : 0.62) :
    net.hybrid65 && Number.isFinite(ms) ? ms * 0.45 :
    net.search57 ? replyReserve(ms, root.children.length) :
    net.search53 && Number.isFinite(ms) ? ms * 0.22 : 0;
  const searchEnd = end - reserve;
  for (let i = 0; !forced && i < simulations && (!i || performance.now() < searchEnd); i++) {
    if (enhanced && root.mate && i > 0) break;
    visit(root, 0);
  }
  const edges = root.children;
  const tacticalEnd = net.search57 ? end - reserve * (net.search799 ? 0.95 : 0.6) : end;
  const weights =
    net.safety && !explore ? tacticalVotes(board, edges, tacticalEnd, enhanced, net.search50) : null;
  const original = weights ?? edges.map(e => e.n);
  if (net.search57 && !root.mate && !forced) screenReplies(board, edges, original, net.search799 ? tacticalEnd : end);
  const analysis = net.hybrid65 && !root.mate && !forced
    ? refine(board, edges, original, accumulator, end,
      net.search7910 ? Math.min(240000, 1500 + (contested ? 135 : 110)*simulations) :
      net.search799 ? Math.min(180000, 1100 + (contested ? 110 : 90)*simulations) :
      net.search795 ? Math.min(64000, 900 + (contested ? 85 : 65)*simulations) :
      net.dual70 ? Math.min(48000, 700 + 52 * simulations) : Math.min(8000, 480 + 24 * simulations),
      net.dual70,net,childScores,{hints,branch,preferences,onDepth:onDepth && (info=>onDepth({...info,visits:root.n-1-reused}))}) : null;
  const verified = analysis?.votes ?? (net.search53 && !root.mate && !forced
    ? hybridVotes(board, edges, original, end, net.search56, {
        progressive: net.search57, strategic: net.search592, accumulator,
      }) : null);
  const votes = verified ?? original;
  // A visited child with mate gives the opponent an immediate win.
  // Keep raw visit counts for diagnostics, but never train on that blunder.
  const refuted = edges.filter(e=>e.mate).map(e=>e.move.lan);
  const viable = edges.some(e=>!e.mate);
  const allowed = e => root.mate ? e===root.mate : !viable || !e.mate;
  const eligible = edges.filter(allowed);
  let best = eligible[0], high = -Infinity;
  edges.forEach((edge,i)=>{
    if(allowed(edge) && votes[i]>high){best=edge;high=votes[i];}
  });
  const visits = eligible.reduce((sum,e)=>sum+e.n,0);
  const target = edges.map(e=>!allowed(e)?0:visits?e.n/visits:1/eligible.length);
  if (verified) {
    const total = verified.reduce((sum, v, i) => sum + (allowed(edges[i]) ? v : 0), 0);
    for (let i = 0; i < target.length; i++) target[i] = allowed(edges[i]) ? verified[i] / total : 0;
  }
  let draw = rng();
  const played = explore
    ? edges.find((c, i) => target[i]>0 && (draw -= target[i]) <= 0) || best
    : best;
  return {
    move: played.move.lan,
    refuted,
    mate: root.mate?.move.lan,
    visits: root.n - 1 - reused,
    reused,
    hits: hits + (analysis?.hits ?? 0),
    depth: analysis?.depth,
    tableHits: analysis?.tableHits ?? 0,
    tacticalNodes: analysis?.nodes ?? 0,
    pruned: analysis?.pruned ?? 0,
    retries: analysis?.retries ?? 0,
    simd: !!accumulator?.vectorUpdate,
    consultations: consultations + (analysis?.consultations ?? 0),
    ranking: (verified || weights) ? edges.map((c, i) => [c.move.lan, votes[i]]) : undefined,
    counts: edges.map((c) => [c.move.lan, c.n]),
    example: { ...root.input, target },
  };
}

export { forward as predictTree };
