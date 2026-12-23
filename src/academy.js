import { dailyPlan, taskKey } from "./season.js";
import { diagnosis } from "./mentor.js";
import { hint, priority, schedule } from "./mentor.js";
import { Chess } from "chess.js";
import { miniBoard, arrow } from "./boardKit.js";
import { lesson } from "./coach.js";
import { player, persist } from "./record.js";
const el = (id) => document.getElementById(id);
const drills = [
  [
    "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
    "d8h4",
    "Checkmate",
    "Move the queen along the open diagonal to give mate.",
  ],
  [
    "6k1/5ppp/8/8/8/8/8/4R1K1 w - - 0 1",
    "e1e8",
    "Back rank",
    "The pawns block the king. Check along the eighth rank.",
  ],
  [
    "3q3k/8/8/4N3/8/8/8/6K1 w - - 0 1",
    "e5f7",
    "Fork",
    "Check the king and attack the queen with the same knight.",
  ],
].map(([fen, answer, tag, text]) => ({ fen, answer, tag, text }));
export function exercise(row) {
  return {
    fen: row.played.before,
    answer: row.best.move,
    loss: row.loss,
    theme: diagnosis(row).theme,
    ...lesson(row),
  };
}
export function rememberPuzzle(row, owner) {
  if (row.loss < 3 || row.best.move === row.played.lan || row.book) return;
  const existing = owner.puzzles.find(
    (p) => taskKey(p) === taskKey({ fen: row.played.before }),
  );
  if (existing) {
    if ((existing.depth || 0) < row.best.depth) {
      Object.assign(existing, exercise(row), { depth: row.best.depth });
      persist();
    }
    return;
  }
  owner.puzzles.unshift({ ...exercise(row), depth: row.best.depth });
  owner.puzzles.length = Math.min(80, owner.puzzles.length);
  persist();
}
let assisted, recorded, daily;
function dailyStatus() {
  el("dailyNote").hidden = !daily;
  el("dailyStart").textContent = daily ? "Free practice" : "Today’s lesson";
  el("nextDrill").disabled = !!daily && !solved;
  el("nextDrill").textContent =
    daily && daily.index === exercises.length ? "Finish lesson" : "Next puzzle";
  if (daily)
    el("dailyNote").textContent =
      daily.index +
      " / " +
      daily.keys.length +
      " solved today · " +
      daily.clean +
      " unaided";
}
function record(clean) {
  if (recorded) return;
  if (daily && !clean) {
    daily.helped = true;
    persist();
  }
  recorded = true;
  const saved = player().puzzles.find(
    (t) => t.fen === task.fen && t.answer === task.answer,
  );
  if (saved) {
    schedule(saved, clean);
    persist();
  }
}
let exercises, index, board, selected, solved, revealed, task;
function draw(last) {
  miniBoard(
    el("drillBoard"),
    board,
    task.fen.split(" ")[1] === "b",
    pick,
    selected,
    last,
  );
}
function pick(square) {
  if (solved) return;
  if (board.get(square)?.color === board.turn()) {
    selected = selected === square ? null : square;
    draw();
    return;
  }
  if (!selected) return;
  const moves = board
    .moves({ square: selected, verbose: true })
    .filter((m) => m.to === square);
  if (!moves.length) {
    selected = null;
    draw();
    return;
  }
  const move = moves.find((m) => m.lan === task.answer) || moves[0];
  selected = null;
  if (move.lan !== task.answer && !move.san.endsWith("#")) {
    assisted = true;
    record(false);
    el("drillNote").textContent =
      move.san + " is legal. Try to find the engine’s choice.";
    draw();
    return;
  }
  board.move(move);
  solved = true;
  record(!assisted && !revealed);
  if (daily) {
    daily.index++;
    if (!daily.helped && !assisted && !revealed) daily.clean++;
    daily.helped = false;
    persist();
    dailyStatus();
  }
  el("drillHint").disabled = true;
  draw(move);
  el("drillNote").textContent =
    move.san +
    " · " +
    (move.lan === task.answer ? task.text : "Another checkmate.");
  const owner = player();
  const id = task.fen.split(" ").slice(0, 4).join(" ");
  owner.completed ??= [];
  if (!assisted && !revealed && !owner.completed.includes(id)) {
    owner.completed.push(id);
    owner.solved++;
    persist();
  }
  el("revealMove").disabled = true;
}
function start() {
  task = exercises[index];
  board = new Chess(task.fen);
  selected = null;
  solved = revealed = assisted = recorded = false;
  if (daily?.helped) assisted = recorded = true;
  dailyStatus();
  el("drillHint").disabled = false;
  el("drillNumber").textContent =
    index +
    1 +
    " / " +
    exercises.length +
    " · " +
    (board.turn() === "w" ? "White" : "Black") +
    " to move";
  el("drillNote").textContent =
    "Choose the best move. Select a piece, then its destination.";
  el("revealMove").disabled = false;
  el("drillTheme").textContent = task.tag;
  draw();
}
el("dailyStart").onclick = () => {
  if (daily) {
    practice();
    return;
  }
  const owner = player(),
    { plan, tasks } = dailyPlan(owner, drills);
  if (plan.index >= tasks.length) {
    el("dailyNote").hidden = false;
    el("dailyNote").textContent =
      "Lesson complete · " +
      plan.clean +
      " of " +
      tasks.length +
      " unaided. Return tomorrow for a new set.";
    return;
  }
  daily = owner.daily = plan;
  persist();
  exercises = tasks;
  index = plan.index;
  start();
};
export function practice(row, custom) {
  daily = null;
  const p = player();
  exercises = custom?.length
    ? custom
    : row
      ? [exercise(row), ...p.puzzles.filter((t) => t.fen !== row.played.before)]
      : [...priority(p.puzzles), ...drills];
  index = 0;
  start();
  el("academy").showModal();
}
el("drillHint").onclick = () => {
  assisted = true;
  record(false);
  el("drillHint").disabled = true;
  el("drillNote").textContent = hint(task);
};
el("revealMove").onclick = () => {
  record(false);
  el("drillHint").disabled = true;
  revealed = true;
  selected = null;
  draw();
  arrow(el("drillBoard"), task.answer, board.turn() === "b");
  el("drillNote").textContent = task.text;
};
el("nextDrill").onclick = () => {
  if (daily && daily.index === exercises.length) {
    const text =
      "Lesson complete · " +
      daily.clean +
      " of " +
      exercises.length +
      " unaided. Return tomorrow for a new set.";
    practice();
    el("dailyNote").hidden = false;
    el("dailyNote").textContent = text;
    return;
  }
  index = (index + 1) % exercises.length;
  start();
};
el("openAcademy").onclick = () => practice();
