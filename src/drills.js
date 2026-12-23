import { localTable } from "./syzygy.js";
import { endPosition, tableClient } from "./syzygy.js";
import examples from "../docs/distill/tactics.json" with { type: "json" };
import { Chess } from "chess.js";
import { player, persist } from "./record.js";
import { miniBoard, arrow } from "./boardKit.js";
import { endingMove } from "./endings.js";
const el = (id) => document.getElementById(id);
const day = 86400000;
export function schedule(item, clean, now = Date.now()) {
  item.box = clean ? Math.min(6, item.box + 1) : 0;
  item.due =
    now +
    [600000, day, 3 * day, 7 * day, 14 * day, 30 * day, 60 * day][item.box];
}
const deck = () => (player().repertoire ??= []);
export function repertoireButton(entry, sideId = "repSide") {
  const btn = document.createElement("button");
  btn.className = "ink";
  function label() {
    const item = deck().find(
      (r) => r.pgn === entry.pgn && r.side === el(sideId).value,
    );
    btn.textContent = item
      ? "✓ Saved as " + (item.side === "w" ? "White" : "Black")
      : "+ Save line";
    btn.disabled = !!item;
  }
  btn.onclick = () => {
    const side = el(sideId).value;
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
  const lookup = tableClient();
  let query, answer;
  function clearTable() {
    query?.abort();
    query = null;
    answer = null;
    el("tbChoices").replaceChildren();
    el("tbOnline").textContent = "";
  }
  dialog.addEventListener("close", clearTable);
  function showEnd() {
    clearTable();
    draw();
    const r = endingMove(board);
    finished = board.isGameOver();
    el("repHint").disabled = !r;
    el("tbQuery").disabled = finished;
    el("tbUndo").disabled = board.history().length === 0;
    const side = board.turn() === "w" ? "White" : "Black";
    note.textContent = finished
      ? board.isCheckmate()
        ? "Checkmate"
        : "Draw"
      : side +
        " to move · " +
        (r
          ? r.winner
            ? (r.winner === "w" ? "White" : "Black") +
              (r.pawn ? " wins · next pawn move in " : " mates in ") +
              r.plies +
              " plies"
            : "Draw with best play"
          : "Move a piece or check Syzygy for the best line.");
    el("tbFen").value = board.fen();
  }
  function step(uci) {
    last = board.move(uci);
    selected = null;
    showEnd();
  }
  el("tbUndo").onclick = () => {
    board.undo();
    selected = null;
    last = board.history({ verbose: true }).at(-1);
    showEnd();
  };
  el("tbQuery").onclick = async () => {
    if (el("tbFen").value.trim() !== board.fen()) {
      note.textContent = "Choose Load FEN before checking a new position.";
      return;
    }
    clearTable();
    const controller = (query = new AbortController());
    const timeout = setTimeout(() => controller.abort(), 12000);
    const status = el("tbOnline");
    status.textContent = "Checking Syzygy…";
    el("tbQuery").disabled = true;
    try {
      let result=await localTable(board);
      if(query!==controller)return;
      if(!result && el("tbNetwork").checked)result=await lookup(board,controller.signal);
      if(!result)throw Error("No local result. Check the installed files or allow online lookup.");
      if (query !== controller) return;
      answer = result.moves[0].uci;
      const details = [
        (board.turn() === "w" ? "White" : "Black") + " · " + result.label,
      ];
      if (result.dtz) details.push("DTZ " + result.dtz + " plies");
      if (result.dtm) details.push("Mate in " + result.dtm + " plies");
      status.textContent =
        (result.local?"Offline · ":"Lichess · ")+details.join(" · ") +
        (result.dtz
          ? " · DTZ measures the distance to a pawn move, capture or mate."
          : "");
      for (const m of result.moves) {
        const btn = document.createElement("button");
        btn.className = "ink";
        btn.textContent = m.san + " · " + m.label;
        btn.onclick = () => step(m.uci);
        el("tbChoices").append(btn);
      }
      el("repHint").disabled = false;
      arrow(root, answer, false);
    } catch (error) {
      if (query === controller)
        status.textContent = controller.signal.aborted
          ? "Lookup timed out. Try again."
          : error.message;
    } finally {
      clearTimeout(timeout);
      if (query === controller) el("tbQuery").disabled = false;
    }
  };
  el("tbSample").onclick = () => load("8/8/5k2/8/8/2R5/2P3r1/2K5 w - - 0 1");
  el("repHint").onclick = () => {
    if (finished) return;
    if (item) {
      clean = false;
      arrow(root, line[index].lan, item.side === "b");
      note.textContent = "Play " + line[index].san;
    } else {
      const best = answer || endingMove(board)?.move;
      if (best) step(best);
    }
  };
  function load(fen) {
    try {
      const b = endPosition(fen);
      board = b;
      item = selected = last = null;
      showEnd();
    } catch (error) {
      note.textContent = error.message;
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
