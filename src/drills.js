import examples from "../docs/distill/tactics.json" with { type: "json" };
import { Chess } from "chess.js";
import { player, persist } from "./record.js";
import { miniBoard, arrow } from "./boardKit.js";
import { endingMove, probe } from "./endings.js";
const el = (id) => document.getElementById(id);
const day = 86400000;
export function schedule(item, clean, now = Date.now()) {
  item.box = clean ? Math.min(6, item.box + 1) : 0;
  item.due =
    now +
    [600000, day, 3 * day, 7 * day, 14 * day, 30 * day, 60 * day][item.box];
}
const deck = () => (player().repertoire ??= []);
export function repertoireButton(entry) {
  const btn = document.createElement("button");
  btn.className = "ink";
  function label() {
    const item = deck().find(
      (r) => r.pgn === entry.pgn && r.side === el("repSide").value,
    );
    btn.textContent = item
      ? "✓ Saved as " + (item.side === "w" ? "White" : "Black")
      : "+ Save line";
    btn.disabled = !!item;
  }
  btn.onclick = () => {
    const side = el("repSide").value;
    const b = new Chess();
    b.loadPgn(entry.pgn);
    if (!b.history({ verbose: true }).some((m) => m.color === side)) {
      el("count").textContent = "This line has no move for that side.";
      return;
    }
    deck().push({ ...entry, side, due: 0, box: 0 });
    if (!persist())
      el("count").textContent = "Session only · could not save this line.";
    label();
    count();
  };
  label();
  return btn;
}
export function count() {
  const n = deck().filter((r) => r.due <= Date.now()).length;
  el("repOpen").textContent = "Repertoire · " + n + " due";
}
export function drills() {
  const dialog = el("drills"),
    note = el("drillFeedback"),
    root = el("repBoard");
  let board, item, line, index, clean, selected, last, finished;
  let puzzles,
    number = 0;
  function puzzle() {
    puzzles ??= examples.filter((r) =>
      new Chess(r.fen).move(r.move).san.endsWith("#"),
    );
    const example = puzzles[number % puzzles.length];
    board = new Chess(example.fen);
    item = { mate: true, side: board.turn() };
    line = [{ lan: example.move }];
    index = 0;
    last = selected = null;
    finished = false;
    clean = true;
    el("repTitle").textContent =
      "Mate in one · " +
      ((number % puzzles.length) + 1) +
      " / " +
      puzzles.length;
    el("tbTools").hidden = true;
    el("mateNext").hidden = false;
    el("repHint").disabled = false;
    el("repHint").textContent = "Show move";
    note.textContent =
      (item.side === "w" ? "White" : "Black") + " to move · Find checkmate";
    draw();
  }
  el("mateOpen").onclick = () => {
    puzzle();
    dialog.showModal();
  };
  el("mateNext").onclick = () => {
    number++;
    puzzle();
  };
  dialog.addEventListener("close", () => {
    el("mateNext").hidden = true;
  });
  function draw() {
    miniBoard(
      root,
      board,
      item ? item.side === "b" : false,
      pick,
      selected,
      last,
    );
  }
  function list() {
    count();
    const items = deck()
      .slice()
      .sort((a, b) => a.due - b.due);
    el("deckList").replaceChildren();
    for (const entry of items) {
      const row = document.createElement("div"),
        study = document.createElement("button"),
        remove = document.createElement("button");
      row.className = "deckRow";
      study.textContent =
        entry.eco +
        " · " +
        entry.name +
        " · " +
        (entry.side === "w" ? "White" : "Black");
      const small = document.createElement("small");
      small.textContent =
        entry.due <= Date.now()
          ? "Due now"
          : "Next " + new Date(entry.due).toLocaleString();
      study.append(small);
      study.onclick = () => begin(entry);
      remove.textContent = "Remove";
      remove.onclick = () => {
        deck().splice(deck().indexOf(entry), 1);
        persist();
        list();
      };
      row.append(study, remove);
      el("deckList").append(row);
    }
    if (!items.length)
      el("deckList").textContent =
        "Choose a color and save a line in the Book of Openings.";
    el("repNext").disabled = !items.length || items[0].due > Date.now();
    el("repNext").onclick = () => begin(items[0]);
  }
  el("repOpen").onclick = () => {
    list();
    el("deck").showModal();
  };
  function advance() {
    while (index < line.length && board.turn() !== item.side)
      last = board.move(line[index++]);
    draw();
    if (index === line.length) {
      finished = true;
      if (item.due <= Date.now() || !clean) schedule(item, clean);
      note.textContent =
        (clean ? "Flawless line" : "Line complete") +
        " · Next review " +
        new Date(item.due).toLocaleString();
      if (!persist()) note.textContent += " · session only";
      el("repHint").disabled = true;
      list();
    } else
      note.textContent =
        (board.turn() === "w" ? "White" : "Black") +
        " to play · ply " +
        (index + 1) +
        " of " +
        line.length;
  }
  function begin(entry) {
    if (!entry) return;
    item = entry;
    finished = false;
    clean = true;
    index = 0;
    last = selected = null;
    board = new Chess();
    board.loadPgn(item.pgn);
    line = board.history({ verbose: true });
    board.reset();
    el("repTitle").textContent = item.eco + " · " + item.name;
    el("repHint").disabled = false;
    el("repHint").textContent = "Show move";
    el("tbTools").hidden = true;
    advance();
    dialog.showModal();
  }
  function pick(s) {
    if (finished) return;
    if (board.get(s)?.color === board.turn()) {
      selected = s;
      draw();
      return;
    }
    if (!selected) return;
    const moves = board
      .moves({ verbose: true, square: selected })
      .filter((m) => m.to === s);
    selected = null;
    if (!moves.length) {
      draw();
      return;
    }
    if (item?.mate) {
      const m = moves.find((m) => m.san.endsWith("#"));
      if (!m) {
        clean = false;
        note.textContent = "The king can escape. Try again.";
        draw();
        return;
      }
      last = board.move(m);
      finished = true;
      el("repHint").disabled = true;
      note.textContent = (clean ? "Solved · " : "Checkmate · ") + last.san;
      draw();
      return;
    }
    if (item) {
      const m = moves.find((m) => m.lan === line[index].lan);
      if (!m) {
        clean = false;
        note.textContent = "A different variation. Try the saved line.";
        draw();
        return;
      }
      last = board.move(m);
      index++;
      advance();
    } else {
      const piece =
        moves.length > 1
          ? prompt("Promote to q, r, b or n", "q")?.toLowerCase()
          : null;
      last = board.move(
        moves.find((m) => m.promotion === piece) ??
          moves.find((m) => m.promotion === "q") ??
          moves[0],
      );
      showEnd();
    }
  }
  function showEnd() {
    draw();
    const r = endingMove(board);
    finished = !r;
    el("repHint").disabled = finished;
    note.textContent = r
      ? (board.turn() === "w" ? "White" : "Black") +
        " to move · " +
        (r.winner
          ? (r.winner === "w" ? "White" : "Black") +
            (r.pawn ? " wins · next pawn move in " : " mates in ") +
            r.plies +
            " plies"
          : "Draw with best play")
      : board.isCheckmate()
        ? "Checkmate"
        : "Draw";
    el("tbFen").value = board.fen();
  }
  el("repHint").onclick = () => {
    if (finished) return;
    if (item) {
      clean = false;
      arrow(root, line[index].lan, item.side === "b");
      note.textContent = "Play " + line[index].san;
    } else {
      last = board.move(endingMove(board).move);
      selected = null;
      showEnd();
    }
  };
  function load(fen) {
    try {
      const b = new Chess(fen);
      if (!probe(b)) throw Error();
      board = b;
      item = selected = last = null;
      showEnd();
    } catch {
      note.textContent =
        "Use two kings with a pawn, rook, queen or opposite-square bishop pair. Remove castling rights.";
    }
  }
  el("tbLoad").onclick = () => load(el("tbFen").value);
  el("tbQueen").onclick = () => load("7k/8/4K3/8/1Q6/8/8/8 w - - 0 1");
  el("tbPair").onclick = () => load("k7/8/4K3/8/2BB4/8/8/8 w - - 0 1");
  el("tbPawn").onclick = () => load("4k3/8/4K3/4P3/8/8/8/8 w - - 0 1");
  el("tbRook").onclick = () => load("7k/8/4K3/8/1R6/8/8/8 w - - 0 1");
  el("tbOpen").onclick = () => {
    el("repTitle").textContent = "The endgame study";
    el("repHint").textContent = "Play best move";
    el("tbTools").hidden = false;
    el("tbQueen").click();
    dialog.showModal();
  };
  count();
}
