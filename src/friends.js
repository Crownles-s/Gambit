import { Chess } from "chess.js";
import { miniBoard } from "./boardKit.js";
import { archiveGame, scope } from "./record.js";
const el = (id) => document.getElementById(id);
export function setupFriends(review) {
  const dialog = el("friends"),
    note = el("friendNote"),
    slot = scope("gambit-seat");
  let game = new Chess(),
    side = "w",
    flip = false,
    selected,
    room = null,
    local = false,
    result = null,
    timer,
    busy = false,
    last;
  let seat;
  try {
    seat = JSON.parse(sessionStorage.getItem(slot));
  } catch {}
  function store(value) {
    seat = value;
    try {
      if (value) sessionStorage.setItem(slot, JSON.stringify(value));
      else sessionStorage.removeItem(slot);
    } catch {}
  }
  function render() {
    const active = local || !!room;
    el("friendLobby").hidden = active;
    el("friendTable").hidden = !active;
    el("joinPrevious").hidden = !seat;
    el("roomCode").textContent = local
      ? "Pass and play"
      : room
        ? "Room " +
          room.code +
          " · You play " +
          (side === "w" ? "White" : "Black")
        : "";
    if (!active) return;
    el("friendReview").hidden = !result || !last;
    el("friendResign").hidden = !!result || (!local && !room.ready);
    el("friendLeave").textContent = result ? "Another game" : "Leave table";
    note.textContent = result
      ? result === "1-0"
        ? "White wins"
        : result === "0-1"
          ? "Black wins"
          : "Draw"
      : room && !room.ready
        ? "Share the room code with a friend. Waiting for Black…"
        : (game.turn() === "w" ? "White" : "Black") +
          " to move" +
          (game.inCheck() ? " · Check" : "");
    el("friendMoves").textContent = game.history().slice(-8).join("  ");
    miniBoard(el("friendBoard"), game, flip, pick, selected, last);
  }
  function finish(score) {
    if (result) return;
    result = score;
    if (room) store(null);
    if (last)
      archiveGame(game, { mode: local ? "Local" : "Online", side, result });
  }
  function schedule() {
    clearTimeout(timer);
    if (dialog.open && room && !result)
      timer = setTimeout(() => request("poll"), 1400);
  }
  async function request(action, move) {
    if (busy) return;
    clearTimeout(timer);
    busy = true;
    const payload = {
      action,
      ...(action === "create"
        ? {}
        : action === "join"
          ? { code: el("joinCode").value.trim().toUpperCase() }
          : seat),
      move,
      ply: game.history().length,
    };
    try {
      const response = await fetch("/api/room", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.headers.get("content-type")?.includes("application/json"))
        throw Error(
          "Online rooms need the Gambit server. Use pass and play here.",
        );
      const data = await response.json();
      if (data.error) {
        if (/expired|Seat unavailable/.test(data.error)) {
          store(null);
          room = null;
          render();
        }
        throw Error(data.error);
      }
      const initial = !room || room.code !== data.code;
      const changed =
        initial ||
        data.moves.length !== game.history().length ||
        room.ready !== data.ready ||
        data.result !== result;
      if (initial) {
        game = new Chess();
        side = data.side;
        flip = side === "b";
        last = selected = result = null;
        store({ key: data.key, code: data.code });
      }
      room = data;
      if (changed) {
        for (const m of data.moves.slice(game.history().length))
          last = game.move(m);
        selected = null;
        if (data.result) finish(data.result);
        render();
      }
    } catch (e) {
      note.textContent = e.message;
    } finally {
      busy = false;
      schedule();
    }
  }
  function pick(sq) {
    if (result || (!local && (busy || !room.ready || game.turn() !== side)))
      return;
    if (game.get(sq)?.color === game.turn()) {
      selected = selected === sq ? null : sq;
      render();
      return;
    }
    if (!selected) return;
    const legal = game
      .moves({ verbose: true, square: selected })
      .find(
        (m) =>
          m.to === sq &&
          (!m.promotion || m.promotion === el("friendPromotion").value),
      );
    selected = null;
    if (!legal) {
      render();
      return;
    }
    if (local) {
      last = game.move(legal);
      if (game.isGameOver())
        finish(
          game.isCheckmate()
            ? game.turn() === "b"
              ? "1-0"
              : "0-1"
            : "1/2-1/2",
        );
      render();
    } else request("move", legal.lan);
  }
  el("openFriends").onclick = () => {
    dialog.showModal();
    render();
    schedule();
  };
  dialog.addEventListener("close", () => clearTimeout(timer));
  el("passPlay").onclick = () => {
    if (busy) return;
    local = true;
    game = new Chess();
    last = selected = result = null;
    flip = false;
    side = "w";
    render();
  };
  el("newRoom").onclick = () => request("create");
  el("joinRoom").onclick = () => request("join");
  el("joinPrevious").onclick = () => request("poll");
  el("friendFlip").onclick = () => {
    flip = !flip;
    render();
  };
  el("friendResign").onclick = () => {
    if (local) {
      finish(game.turn() === "w" ? "0-1" : "1-0");
      render();
    } else request("resign");
  };
  el("friendLeave").onclick = () => {
    if (busy) return;
    if (
      !result &&
      (!local || last) &&
      !confirm("Leave this game? Unfinished games are not archived.")
    )
      return;
    clearTimeout(timer);
    room = null;
    local = false;
    note.textContent = "";
    render();
  };
  el("friendReview").onclick = () => {
    dialog.close();
    review(game.pgn());
  };
  if (location.protocol === "file:") {
    el("networkLobby").hidden = true;
    el("friendOffline").hidden = false;
  }
}
