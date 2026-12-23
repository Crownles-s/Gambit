import { Chess } from "chess.js";
import { LocalEngine } from "./stockfish.js";
import { scope } from "./record.js";
import { position } from "./memory.js";

export function recordFor(full, state, pos) {
  const result =
    state.winner === "white"
      ? "1-0"
      : state.winner === "black"
        ? "0-1"
        : [
              "draw",
              "stalemate",
              "timeout",
              "outoftime",
              "insufficientMaterialClaim",
            ].includes(state.status)
          ? "1/2-1/2"
          : "*";
  const board = pos.board;
  const white = full.white.name || full.white.id,
    black = full.black.name || full.black.id;
  const date = new Date().toISOString().slice(0, 10);
  for (const [key, value] of Object.entries({
    Event: "Lichess casual",
    Site: "https://lichess.org/" + full.id,
    Date: date.replaceAll("-", "."),
    White: white,
    Black: black,
    Result: result,
  }))
    board.setHeader(key, value);
  return {
    id: full.id,
    date,
    white,
    black,
    result,
    side: pos.side,
    pgn: board.pgn(),
    moves: pos.moves,
  };
}

export function onlineGames(lessons, save) {
  const el = (id) => document.getElementById(id),
    key = scope("vg-lichess-history"),
    list = el("lcHistory"),
    note = el("lcLearnStatus");
  let rows = [],
    engine;
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (Array.isArray(data))
      rows = data
        .filter(
          (r) => typeof r?.pgn === "string" && /^[a-zA-Z0-9]{8}$/.test(r.id),
        )
        .slice(0, 40);
  } catch {}
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify(rows));
      el("lcStorage").textContent = "";
    } catch {
      el("lcStorage").textContent =
        "History is available for this session only.";
    }
  }
  function render() {
    list.replaceChildren();
    el("lcCount").textContent = "Match history · " + rows.length;
    el("lcClear").hidden = !rows.length;
    for (const row of rows) {
      const item = document.createElement("div"),
        label = document.createElement("span"),
        review = document.createElement("button"),
        link = document.createElement("a");
      label.textContent =
        row.date + " · " + row.white + " – " + row.black + " · " + row.result;
      review.className = "ink";
      review.textContent = "Analyze";
      review.onclick = () => {
        el("lichess").close();
        el("importGame").click();
        el("pgnText").value = row.pgn;
        el("loadPgn").click();
      };
      link.textContent = "Lichess ↗";
      link.href = "https://lichess.org/" + row.id;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      item.append(label, review, link);
      list.append(item);
    }
  }
  function stop() {
    if (engine) {
      engine.close();
      engine = null;
      note.textContent = "Review stopped. Saved lessons kept.";
    }
  }
  async function archive(row) {
    if (rows.some((r) => r.id === row.id)) return;
    stop();
    rows = [row, ...rows].slice(0, 40);
    persist();
    render();
    if (!el("lcLearn").checked || row.result === "*" || !row.moves.length)
      return;
    const session = (engine = new LocalEngine(true));
    let added = 0,
      reviewed = 0;
    try {
      note.textContent = "Stockfish is reviewing Jonathan’s moves…";
      await session.init();
      const board = new Chess();
      for (const move of row.moves) board.move(move);
      while (engine === session && reviewed < 12) {
        const played = board.undo();
        if (!played) break;
        if (played.color !== row.side) continue;
        const answer = await session.search(board, { nodes: 12000 });
        if (engine !== session) return;
        reviewed++;
        if (
          answer.depth >= 8 &&
          answer.move !== played.lan &&
          lessons.learn(board, answer)
        ) {
          added++;
          save();
        }
        note.textContent =
          "Reviewed " + reviewed + " · " + added + " new suggestions";
      }
      if (engine === session)
        note.textContent =
          "Review complete · " +
          reviewed +
          " checked · " +
          added +
          " suggestions learned";
    } catch {
      if (engine === session)
        note.textContent = "Stockfish unavailable. Match kept in history.";
    } finally {
      if (engine === session) {
        session.close();
        engine = null;
      }
    }
  }
  el("lcLearn").onchange = () => {
    if (!el("lcLearn").checked) stop();
  };
  el("lcClear").onclick = () => {
    if (confirm("Clear local Lichess history? Learned moves will stay.")) {
      stop();
      rows = [];
      persist();
      render();
    }
  };
  render();
  return {
    archive,
    stop,
    preferred(board) {
      const rec = lessons.records.get(position(board));
      if (!rec || rec.depth < 8 || board.isThreefoldRepetition()) return null;
      return lessons.lookup(board);
    },
  };
}
