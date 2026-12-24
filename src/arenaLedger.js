import { validCoachGame } from "./autopilot.js";
import { scope } from "./record.js";
const el = (id) => document.getElementById(id);
const pct = (n) => n.toFixed(1) + "%";
function describe(title, r) {
  const reason =
    r.value?.after > r.value?.before
      ? "value error increased"
      : r.end.hits < r.start.hits
        ? "fewer first choices"
        : r.end.loss >= r.start.loss - 1e-7
          ? "loss did not improve"
          : r.end.prob <= r.start.prob
            ? "teacher probability did not improve"
            : r.accepted
              ? "lower loss and higher teacher probability"
              : "candidate not activated";
  return (
    title +
    " · " +
    r.start.n +
    " positions · " +
    pct(r.start.prob) +
    " → " +
    pct(r.end.prob) +
    " · first choices " +
    r.start.hits +
    " → " +
    r.end.hits +
    (r.value
      ? " · value error (" +
        r.value.n +
        ") " +
        r.value.before.toFixed(4) +
        " → " +
        r.value.after.toFixed(4)
      : "") +
    " · " +
    (r.accepted ? "kept" : "unchanged") +
    " · " +
    reason
  );
}
export function ledger() {
  const key = scope("vg-arena-ledger");
  let history = [];
  try {
    const a = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(a)) history = a.filter(validCoachGame).slice(0, 20);
  } catch {}
  function draw() {
    const root = el("coachLog");
    root.replaceChildren();
    for (const r of history) {
      const row = document.createElement("li");
      const head = document.createElement("strong");
      head.textContent = r.title + " · " + r.outcome;
      row.append(head);
      for (const line of [
        r.forge && describe("Forge replay", r.forge),
        r.tree && describe("MCTS held out", r.tree),
        r.note,
        r.example,
      ]) {
        if (!line) continue;
        const detail = document.createElement("div");
        detail.textContent = line;
        row.append(detail);
      }
      root.append(row);
    }
    el("logHeading").textContent = history.length
      ? "Coach’s ledger · " + history.length + " games"
      : "Coach’s ledger · No games yet";
    const checks = history.filter((r) => r.tree);
    const summary = checks.length
      ? checks.filter((r) => r.tree.accepted).length +
        " / " +
        checks.length +
        " MCTS updates kept · "
      : "No MCTS checks yet · ";
    el("trainingRecord").textContent = history.length
      ? summary +
        "Last coached game · " +
        history[0].outcome +
        " · " +
        history[0].note
      : "Play a coached match to start Jonathan’s record.";
  }
  draw();
  return (record) => {
    history = [record, ...history].slice(0, 20);
    try {
      localStorage.setItem(key, JSON.stringify(history));
    } catch {}
    draw();
    el("gameGain").textContent = [
      record.forge && describe("Forge replay", record.forge),
      record.tree && describe("MCTS held out", record.tree),
      record.note,
    ]
      .filter(Boolean)
      .join("\n");
  };
}
