import { onlineGames } from "./onlineGames.js";
import { Lichess } from "./lichess.js";
import { miniBoard } from "./boardKit.js";
import { budget } from "./parallel.js";
import { asset } from "./assets.js";
import { endingMove } from "./endings.js";
const el = (id) => document.getElementById(id);
export function lichessPanel(WorkerClass, model, lessons, save) {
  const history = onlineGames(lessons, save);
  el("lcAuto").onchange = () => {
    if (client) client.auto = el("lcAuto").checked;
  };
  const status = el("lcStatus"),
    list = el("lcList"),
    token = el("lcKey"),
    dialog = el("lichess"),
    buttons = new Map();
  let client,
    worker,
    name = "",
    seq = 0;
  function disconnect() {
    history.stop();
    el("lcAuto").checked = false;
    client?.stop();
    client = null;
    worker?.terminate();
    worker = null;
    token.value = "";
    name = "";
    buttons.clear();
    list.replaceChildren();
    el("lcForm").hidden = false;
    el("lcStop").hidden = true;
    el("lcBoard").hidden = true;
    el("lcGame").hidden = true;
    el("openLichess").textContent = "Lichess";
    status.textContent = "Offline";
  }
  function compute(pos, signal) {
    const exact = endingMove(pos.board);
    if (exact) return exact.move;
    const remembered = history.preferred(pos.board);
    if (remembered)
      return (
        pos.board.moves({ verbose: true }).find((m) => m.san.endsWith("#"))
          ?.lan || remembered
      );
    return new Promise((resolve, reject) => {
      worker ??= new WorkerClass();
      const id = ++seq;
      const finish = (move) => {
        clearTimeout(timer);
        signal.removeEventListener("abort", abort);
        worker.onmessage = worker.onerror = null;
        if (!move) {
          worker.terminate();
          worker = null;
          reject(Error("Engine interrupted"));
        } else resolve(move);
      };
      const abort = () => finish(null);
      const timer = setTimeout(abort, 10000);
      signal.addEventListener("abort", abort, { once: true });
      worker.onerror = abort;
      worker.onmessage = ({ data }) => {
        if (data.id === id) finish(data.move);
      };
      const ms = budget(
        pos.ms,
        pos.inc,
        pos.board.moves().length,
        pos.board.inCheck(),
        pos.moves.length,
      );
      worker.postMessage({
        id,
        level: "tree",
        net: model(),
        moves: pos.moves,
        url: asset("./policy.bin"),
        budget: Math.min(ms, 900),
        examples: [],
      });
    });
  }
  function remove(id) {
    buttons.get(id)?.remove();
    buttons.delete(id);
  }
  function notify(type, data) {
    if (type === "online") {
      name = data;
      el("openLichess").textContent = "Lichess ●";
      status.textContent = name + " · Opening stream…";
    }
    if (type === "connected" && !client.active)
      status.textContent = name + " · Listening for challenges";
    if (type === "retry")
      status.textContent = "Reconnecting in " + data + " seconds…";
    if (type === "error") status.textContent = data;
    if (type === "remove") remove(data);
    if (type === "invite" || type === "resume") {
      const resume = type === "resume",
        id = resume ? data : data.id;
      remove(id);
      const btn = document.createElement("button");
      btn.className = "ink";
      btn.textContent = resume
        ? "Resume " + id
        : "Accept · " +
          (data.challenger?.name || "Guest") +
          " · " +
          data.timeControl.limit / 60 +
          " + " +
          data.timeControl.increment;
      btn.disabled = !!client.active;
      btn.onclick = async () => {
        const session = client;
        if (!session || session.active || session.accepting) return;
        btn.disabled = true;
        try {
          if (resume) session.play(id);
          else await session.accept(id);
        } catch {
          if (session === client) {
            btn.disabled = false;
            status.textContent =
              "Could not accept. Check the invitation and bot:play scope.";
          }
        }
      };
      buttons.set(id, btn);
      list.append(btn);
    }
    if (type === "archive") history.archive(data);
    if (type === "game") {
      history.stop();
      remove(data);
      buttons.forEach((b) => (b.disabled = true));
      el("lcGame").href = "https://lichess.org/" + data;
      el("lcGame").hidden = false;
      status.textContent = "Joining " + data + "…";
    }
    if (type === "position") {
      const { board, side, play, moves } = data;
      el("lcBoard").hidden = false;
      miniBoard(
        el("lcBoard"),
        board,
        side === "b",
        () => {},
        null,
        board.history({ verbose: true }).at(-1),
      );
      status.textContent =
        name +
        " · " +
        (side === "w" ? "White" : "Black") +
        " · " +
        moves.length +
        " plies · " +
        (play ? "Calculating…" : "Waiting");
    }
    if (type === "played")
      status.textContent = "Jonathan played " + data + " · awaiting reply";
    if (type === "finished") {
      buttons.forEach((b) => (b.disabled = false));
      status.textContent = "Game closed · listening for challenges";
    }
  }
  el("lcForm").onsubmit = async (e) => {
    e.preventDefault();
    if (client || !token.value.trim()) return;
    const session = (client = new Lichess(token.value, compute, (...args) => {
      if (session === client) notify(...args);
    }));
    session.auto = el("lcAuto").checked;
    token.value = "";
    el("lcForm").hidden = true;
    el("lcStop").hidden = false;
    status.textContent = "Verifying BOT account…";
    try {
      await session.connect();
    } catch (err) {
      if (client !== session) return;
      disconnect();
      status.textContent = err.message.startsWith("A dedicated")
        ? err.message
        : err.status === 429
          ? "Rate limited. Wait at least one minute."
          : "Could not connect. Check your network, BOT account and bot:play token.";
    }
  };
  el("lcStop").onclick = () => {
    if (
      !client?.active ||
      confirm("Stop playing? The Lichess clock will keep running.")
    )
      disconnect();
  };
  dialog.addEventListener("close", () => {
    token.value = "";
  });
  window.addEventListener("pagehide", disconnect);
}
