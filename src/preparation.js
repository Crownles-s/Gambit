import { Chess } from "chess.js";
import { miniBoard } from "./boardKit.js";
import { player } from "./record.js";
import { identify } from "./openings.js";
import { repertoireButton } from "./drills.js";

const branch = () => ({ count: 0, next: new Map(), games: 0, points: 0 });
export function lineTree(lines, personal = false) {
  const root = branch();
  for (const row of lines) {
    if (personal && !row.versusBot) continue;
    const tokens = row.pgn
      .replace(/^\[.*$/gm, "")
      .trim()
      .split(/\s+/);
    let node = root;
    for (const move of tokens) {
      if (/^\d+\.+$/.test(move)) continue;
      if (!move || ["1-0", "0-1", "1/2-1/2", "*"].includes(move)) break;
      if (!node.next.has(move)) node.next.set(move, branch());
      node = node.next.get(move);
      node.count++;
      if (personal) {
        node.games++;
        node.points +=
          row.outcome === "Win" ? 1 : row.outcome === "Draw" ? 0.5 : 0;
      }
    }
  }
  return root;
}
export function continuations(book, archive, history) {
  for (const san of history) {
    book = book?.next.get(san);
    archive = archive?.next.get(san);
  }
  const choices = new Set([
    ...(book?.next.keys() || []),
    ...(archive?.next.keys() || []),
  ]);
  return Array.from(choices, (san) => ({
    san,
    count: book?.next.get(san)?.count || 0,
    games: archive?.next.get(san)?.games || 0,
    points: archive?.next.get(san)?.points || 0,
  })).sort(
    (a, b) =>
      b.count - a.count || b.games - a.games || a.san.localeCompare(b.san),
  );
}
export function notation(history) {
  return history.map((m, i) => (i % 2 ? "" : i / 2 + 1 + ". ") + m).join(" ");
}
const el = (id) => document.getElementById(id);
export function preparation(getBook, launch) {
  const dialog = el("preparation"),
    side = el("prepSide"),
    boardEl = el("prepBoard"),
    notice = el("prepNotice");
  let root, archive, game, selected;
  function move(m) {
    game.move(m);
    selected = null;
    draw();
  }
  function pick(square) {
    if (game.isGameOver()) return;
    if (game.get(square)?.color === game.turn()) {
      selected = selected === square ? null : square;
      draw();
      return;
    }
    if (!selected) return;
    const moves = game
      .moves({ verbose: true, square: selected })
      .filter((m) => m.to === square);
    selected = null;
    const promotion =
      moves.length > 1
        ? prompt("Promote to q, r, b or n", "q")?.toLowerCase()
        : null;
    const choice =
      moves.length > 1
        ? moves.find((m) => m.promotion === promotion)
        : moves[0];
    if (choice) move(choice);
    else draw();
  }
  function draw() {
    const { book } = getBook(),
      history = game.history(),
      pgn = notation(history),
      over = game.isGameOver();
    const named = book && identify(game, book),
      match = named?.matches[0];
    const name = match?.name || "Custom line",
      eco = match?.eco || "Study";
    const entry = {
      name: named?.ply === history.length ? name : name + " · preparation",
      eco,
      pgn,
    };
    miniBoard(
      boardEl,
      game,
      side.value === "b",
      pick,
      selected,
      game.history({ verbose: true }).at(-1),
    );
    el("prepName").textContent = match
      ? (named.ply === history.length ? "" : "Last known · ") +
        eco +
        " · " +
        name
      : "Build a line";
    el("prepMoves").textContent =
      pgn || "Start with a move on the board or choose a continuation.";
    el("prepUndo").disabled = el("prepReset").disabled = !history.length;
    el("prepPlay").disabled = over || !history.length;
    el("prepPlay").onclick = () => {
      dialog.close();
      el("book").close();
      launch({
        game,
        side: game.turn(),
        startPly: history.length,
        name: entry.name,
        eco,
      });
    };
    const save = el("prepSave");
    save.replaceChildren();
    if (history.length > (side.value === "w" ? 0 : 1))
      save.append(repertoireButton(entry, "prepSide"));
    const options = el("prepOptions");
    options.replaceChildren();
    const legal = new Set(game.moves());
    if (!over)
      for (const r of continuations(root, archive, history)) {
        if (!legal.has(r.san)) continue;
        const btn = document.createElement("button");
        btn.className = "ink";
        btn.textContent =
          r.san +
          " · " +
          (r.count
            ? r.count + " line" + (r.count === 1 ? "" : "s")
            : "Archive") +
          (r.games ? " · " + r.points + "/" + r.games + " pts" : "");
        btn.onclick = () => move(r.san);
        options.append(btn);
      }
    notice.textContent = over
      ? game.isCheckmate()
        ? "Checkmate"
        : "Draw"
      : (game.turn() === "w" ? "White" : "Black") +
        " to move" +
        (options.childElementCount ? "" : " · Continue on the board.");
  }
  function reset() {
    game = new Chess();
    selected = null;
    draw();
  }
  function open(line) {
    const { rows } = getBook();
    if (!rows?.length) {
      el("count").textContent =
        "Wait for the opening book to load, then try again.";
      return;
    }
    root ??= lineTree(rows);
    archive = lineTree(player().archive, true);
    side.value = el("repSide").value;
    game = new Chess();
    if (line) game.loadPgn(line);
    selected = null;
    draw();
    dialog.showModal();
  }
  el("prepOpen").onclick = () => open();
  el("prepReset").onclick = reset;
  el("prepUndo").onclick = () => {
    game.undo();
    selected = null;
    draw();
  };
  side.onchange = () => {
    selected = null;
    draw();
  };
  return open;
}
