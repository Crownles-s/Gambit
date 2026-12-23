import { Chess } from "chess.js";
import { miniBoard } from "./boardKit.js";
import { LocalEngine } from "./stockfish.js";
import { evaluatePosition, variation } from "./analysis.js";
const el = (id) => document.getElementById(id);
export function progress(games) {
  const rows = games
    .filter((g) => g.versusBot)
    .slice(0, 50)
    .reverse();
  const points = (g) =>
    g.outcome === "Win" ? 1 : g.outcome === "Draw" ? 0.5 : 0;
  const groups = new Map();
  const curve = rows.map((g, i) => {
    if (g.opening) {
      const name = g.opening.split(":")[0],
        v = groups.get(name) || { name, games: 0, score: 0 };
      v.games++;
      v.score += points(g);
      groups.set(name, v);
    }
    const sample = rows.slice(Math.max(0, i - 9), i + 1);
    return Math.round(
      (100 * sample.reduce((n, r) => n + points(r), 0)) / sample.length,
    );
  });
  const openings = [...groups.values()]
    .filter((v) => v.games >= 3)
    .sort((a, b) => a.score / a.games - b.score / b.games);
  return { curve, openings };
}
export function observatory(p) {
  const { curve, openings } = progress(p.archive);
  const root = el("formChart");
  root.replaceChildren();
  if (!curve.length) return;
  const title = document.createElement("p");
  title.textContent =
    "Rolling score · " +
    curve.at(-1) +
    "% over the last " +
    Math.min(10, curve.length) +
    " duels";
  root.append(title);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 320 76");
  svg.setAttribute("aria-label", "Score by duel, oldest first");
  curve.forEach((y, i) => {
    const bar = document.createElementNS(svg.namespaceURI, "rect");
    const w = 320 / curve.length;
    for (const [k, v] of Object.entries({
      x: i * w + 1,
      width: Math.min(18, w - 2),
      y: 72 - y * 0.68,
      height: 2 + y * 0.68,
      rx: 2,
      fill: y < 50 ? "#cf806a" : "#efc67b",
    }))
      bar.setAttribute(k, v);
    svg.append(bar);
  });
  root.append(svg);
  for (const v of openings.slice(0, 3)) {
    const line = document.createElement("p");
    line.textContent = v.name + " · " + v.score + "/" + v.games + " points";
    root.append(line);
  }
  const tip = document.createElement("p");
  const weak = openings[0];
  tip.textContent =
    weak && weak.score / weak.games < 0.5
      ? "Rehearse " +
        weak.name +
        " in Openings. Review the first move where your line diverged."
      : p.puzzles.length
        ? "Retry a saved mistake in Practice puzzles. Name the opponent’s threat before moving."
        : openings.length
          ? "Try a stronger opponent and compare your next ten results."
          : "Play an opening three times to see its score here.";
  root.append(tip);
}
export function branchTree(fen) {
  const root = { fen, children: new Map(), line: [] };
  function add(parent, lan) {
    const b = new Chess(parent.fen),
      move = b.move(lan);
    if (!parent.children.has(move.lan))
      parent.children.set(move.lan, {
        parent,
        move,
        fen: b.fen(),
        line: parent.line.concat(move.san),
        children: new Map(),
      });
    return parent.children.get(move.lan);
  }
  return { root, add };
}
export function explore(row, flip) {
  const dialog = el("variationStudy"),
    { root, add } = branchTree(row.played.before);
  for (const line of [
    [row.played.lan],
    row.best.variation || [row.best.move],
  ]) {
    let n = root;
    for (const m of line) {
      try {
        n = add(n, m);
      } catch {
        break;
      }
    }
  }
  let node = root,
    selected = null,
    engine;
  const cancel = () => {
    engine?.close();
    engine = null;
  };
  function draw() {
    const b = new Chess(node.fen),
      board = el("branchBoard");
    miniBoard(board, b, flip, pick, selected, node.move);
    if (el("showAttacks").checked) {
      const enemy = b.turn() === "w" ? "b" : "w";
      for (const tile of board.children) {
        const sq = tile.dataset.square;
        if (b.isAttacked(sq, enemy))
          tile.classList.add(
            b.get(sq)?.color === b.turn() ? "endangered" : "controlled",
          );
      }
    }
    el("branchPath").textContent =
      node.line.join("  ") ||
      "Before " + row.played.san + " · choose a line or move a piece";
    el("branchStatus").textContent =
      node.analysis ||
      (b.isCheckmate()
        ? "Checkmate"
        : b.isDraw()
          ? "Draw"
          : (b.turn() === "w" ? "White" : "Black") + " to move");
    el("branchBack").disabled = !node.parent;
    el("branchEval").disabled = b.isGameOver() || !!engine;
    const choices = el("branchChoices");
    choices.replaceChildren();
    for (const child of node.children.values()) {
      const btn = document.createElement("button");
      btn.className = "ink";
      btn.textContent =
        child.move.san +
        (node === root
          ? child.move.lan === row.best.move
            ? " · best"
            : child.move.lan === row.played.lan
              ? " · played"
              : ""
          : "") +
        (child.score ? " " + child.score : "");
      btn.onclick = () => go(child);
      choices.append(btn);
    }
  }
  function go(next) {
    cancel();
    selected = null;
    node = next;
    draw();
  }
  function pick(s) {
    const b = new Chess(node.fen);
    if (b.get(s)?.color === b.turn()) {
      selected = s === selected ? null : s;
      draw();
      return;
    }
    if (!selected) return;
    const moves = b
      .moves({ square: selected, verbose: true })
      .filter((m) => m.to === s);
    const choice = moves.length > 1 ? promptChoice() : null;
    const m =
      moves.length > 1 ? moves.find((m) => m.promotion === choice) : moves[0];
    if (m) go(add(node, m.lan));
    else {
      selected = null;
      draw();
    }
  }
  const promptChoice = () =>
    prompt("Promote to q, r, b or n", "q")?.toLowerCase();
  el("branchBack").onclick = () => go(node.parent);
  el("branchStart").onclick = () => go(root);
  el("showAttacks").onchange = draw;
  el("branchEval").onclick = async () => {
    const b = new Chess(node.fen),
      job = (engine = new LocalEngine(true));
    el("branchEval").disabled = true;
    el("branchStatus").textContent = "Stockfish is checking…";
    try {
      await job.init();
      if (engine !== job) return;
      const r = await job.search(b, { nodes: 12000 });
      if (engine !== job) return;
      node.score = evaluatePosition(b, r).label;
      node.analysis =
        "White’s score " +
        node.score +
        " · " +
        variation(b, r.variation).join(" ");
      add(node, r.move);
    } catch {
      if (job === engine) node.analysis = "Evaluation interrupted. Try again.";
    } finally {
      if (engine === job) {
        cancel();
        draw();
      }
    }
  };
  dialog.onclose = cancel;
  draw();
  dialog.showModal();
}
