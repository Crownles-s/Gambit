import { Chess } from "chess.js";
import { miniBoard } from "./boardKit.js";
const el = (id) => document.getElementById(id);
export function welcome(storage) {
  const invite = el("firstLesson");
  invite.hidden = !!storage.read("visited") || !!storage.read("game");
  const steps = [
    ["e2e4", "e7e5", "Take the centre. Select the pawn on e2, then e4."],
    ["g1f3", "b8c6", "Attack the e5 pawn. Move the knight from g1 to f3."],
    [
      "f1b5",
      null,
      "Put pressure on the defender. Move the bishop from f1 to b5.",
    ],
  ];
  let board, step, selected, last;
  function draw() {
    miniBoard(el("lessonBoard"), board, false, pick, selected, last);
    el("lessonCount").textContent =
      step === 3 ? "Opening complete" : "Move " + (step + 1) + " of 3";
    el("lessonInstruction").textContent =
      steps[step]?.[2] ??
      "You played the Ruy López. Your knight and bishop are out, and the path is clear for kingside castling.";
    el("lessonFinish").hidden = step !== 3;
  }
  function pick(square) {
    if (step === 3) return;
    if (board.get(square)?.color === "w") {
      selected = selected === square ? null : square;
      draw();
      return;
    }
    const [target, reply] = steps[step];
    if (selected + square !== target) {
      el("lessonInstruction").textContent = "Try again. " + steps[step][2];
      return;
    }
    last = board.move(target);
    if (reply) last = board.move(reply);
    step++;
    selected = null;
    draw();
  }
  function begin() {
    board = new Chess();
    step = 0;
    selected = last = null;
    draw();
    el("lessonDialog").showModal();
  }
  function seen() {
    invite.hidden = true;
    storage.write("visited", true);
  }
  invite.onclick = el("guideLesson").onclick = begin;
  el("lessonDialog").onclose = seen;
  el("lessonFinish").onclick = () => el("lessonDialog").close();
  el("play").addEventListener("click", seen);
}
export function adorn(storage) {
  const choice = el("pieceFinish");
  const set = () => (document.body.dataset.finish = choice.value);
  choice.value = storage.read("finish") || "walnut";
  set();
  choice.onchange = () => {
    set();
    storage.write("finish", choice.value);
  };
  welcome(storage);
  for (const dialog of document.querySelectorAll("dialog")) {
    const title = dialog.querySelector("h2,h3");
    if (
      title &&
      !dialog.hasAttribute("aria-label") &&
      !dialog.hasAttribute("aria-labelledby")
    ) {
      title.id ||= dialog.id + "Heading";
      dialog.setAttribute("aria-labelledby", title.id);
    }
  }
}
