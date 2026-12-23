import { recordFor } from "./onlineGames.js";
import { Chess } from "chess.js";
const validId = (id) => typeof id === "string" && /^[a-zA-Z0-9]{8}$/.test(id);
export function eligible(c) {
  return (
    validId(c?.id) &&
    c.rated === false &&
    c.variant?.key === "standard" &&
    c.timeControl?.type === "clock" &&
    c.timeControl.limit >= 60
  );
}
export async function* events(body) {
  const reader = body.getReader(),
    decoder = new TextDecoder();
  let pending = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      pending += decoder.decode(value, { stream: !done });
      const lines = pending.split("\n");
      pending = done ? "" : lines.pop();
      if (pending.length > 1000000) throw Error("Oversized event");
      for (const line of lines) if (line.trim()) yield JSON.parse(line);
      if (done) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export function turn(full, state, account) {
  if (
    full?.variant?.key !== "standard" ||
    full.rated !== false ||
    !full.clock ||
    (full.initialFen && full.initialFen !== "startpos") ||
    state?.status !== "started"
  )
    return null;
  const side =
    full.white?.id === account ? "w" : full.black?.id === account ? "b" : null;
  if (!side || typeof state.moves !== "string") return null;
  const board = new Chess(),
    moves = state.moves.trim() ? state.moves.trim().split(/\s+/) : [];
  for (const lan of moves) board.move(lan);
  return {
    board,
    moves,
    side,
    play: board.turn() === side && !board.isGameOver(),
    ms: state[side + "time"],
    inc: state[side + "inc"],
  };
}
export class Lichess {
  #token;
  constructor(token, compute, notify, request = fetch) {
    this.#token = token.trim();
    this.compute = compute;
    this.notify = notify;
    this.request = request;
    this.session = new AbortController();
    this.invites = new Map();
    this.active = null;
    this.blocked = 0;
  }
  stop() {
    this.session.abort();
    clearTimeout(this.active?.timer);
    this.active?.ctrl.abort();
    this.active = null;
    this.#token = "";
    this.invites.clear();
  }
  async api(path, method = "GET", signal = this.session.signal) {
    if (signal.aborted || !this.#token) throw Error("Disconnected");
    if (this.blocked > Date.now()) throw Error("Rate limited");
    const res = await this.request("https://lichess.org/api/" + path, {
      method,
      signal,
      headers: { Authorization: "Bearer " + this.#token },
      credentials: "omit",
      redirect: "error",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    if (res.status === 429)
      this.blocked =
        Date.now() +
        Math.max(60, Number(res.headers.get("Retry-After")) || 60) * 1000;
    if (!res.ok)
      throw Object.assign(Error("Lichess HTTP " + res.status), {
        status: res.status,
      });
    return res;
  }
  async connect() {
    const account = await (await this.api("account")).json();
    if (account.title !== "BOT" || !account.id)
      throw Error("A dedicated Lichess BOT account is required.");
    this.id = account.id;
    this.notify("online", account.username || account.id);
    return this.stream("stream/event", this.session.signal, (e) =>
      this.event(e),
    );
  }
  async stream(path, signal, receive) {
    let delay = 1500;
    while (!signal.aborted) {
      try {
        const response = await this.api(path, "GET", signal);
        this.notify("connected", path);
        for await (const event of events(response.body)) {
          if (signal.aborted) return;
          delay = 1500;
          await receive(event);
        }
      } catch (err) {
        if (signal.aborted) return;
        if ([401, 403, 404].includes(err.status)) throw err;
      }
      if (signal.aborted) return;
      const ms = Math.max(delay, this.blocked - Date.now());
      this.notify("retry", Math.ceil(ms / 1000));
      await new Promise((resolve) => {
        const done = () => {
          clearTimeout(timer);
          signal.removeEventListener("abort", done);
          resolve();
        };
        const timer = setTimeout(done, ms);
        signal.addEventListener("abort", done, { once: true });
      });
      delay = Math.min(30000, delay * 2);
    }
  }
  event(e) {
    const c = e.challenge,
      g = e.game;
    if (e.type === "challenge" && eligible(c) && c.challenger?.id !== this.id) {
      if (this.invites.has(c.id)) return;
      this.invites.set(c.id, c);
      this.notify("invite", c);
      if (
        this.auto &&
        !this.active &&
        !this.accepting &&
        !this.session.signal.aborted
      ) {
        this.accept(c.id).catch(() => {
          if (!this.session.signal.aborted)
            this.notify("error", "Could not accept this challenge.");
        });
      }
    }
    if (e.type === "challengeCanceled" || e.type === "challengeDeclined") {
      this.invites.delete(c?.id);
      this.notify("remove", c?.id);
    }
    if (e.type === "gameStart" && validId(g?.id) && !this.active) {
      if (
        this.accepting &&
        (this.accepting === g.id || this.accepting === g.challengeId)
      )
        this.play(g.id);
      else if (g.variant?.key === "standard" && !g.rated)
        this.notify("resume", g.id);
    }
    if (e.type === "gameFinish") {
      this.notify("remove", g?.id);
      const game = this.active;
      if (game && game.id === g?.id && !game.ending) {
        game.ending = true;
        // The account stream can finish before the game stream's final move.
        game.timer = setTimeout(() => {
          if (this.active === game) {
            this.finish(game);
            this.notify(
              "error",
              "Final position unavailable. Check the game on Lichess.",
            );
          }
        }, 12000);
      }
    }
  }
  async accept(id) {
    if (!this.invites.has(id) || this.active || this.accepting)
      throw Error("Challenge unavailable");
    this.accepting = id;
    try {
      await this.api("challenge/" + id + "/accept", "POST");
      this.invites.delete(id);
      this.notify("remove", id);
      if (!this.session.signal.aborted && !this.active && this.accepting === id)
        this.play(id);
    } finally {
      this.accepting = null;
    }
  }
  finish(game) {
    if (!game || game !== this.active) return;
    clearTimeout(game.timer);
    game.ctrl.abort();
    this.active = null;
    this.notify("finished", game.id);
  }
  play(id) {
    if (this.active || !validId(id) || this.session.signal.aborted) return;
    const game = (this.active = {
      id,
      ctrl: new AbortController(),
      sent: null,
    });
    this.notify("game", id);
    this.stream("bot/game/stream/" + id, game.ctrl.signal, (e) =>
      this.update(game, e),
    ).catch(() => {
      this.finish(game);
      this.notify(
        "error",
        "Game stream unavailable. Check bot:play permissions.",
      );
    });
  }
  async update(game, event) {
    if (this.active !== game) return;
    if (event.type === "gameFull") game.full = event;
    const state =
      event.type === "gameFull"
        ? event.state
        : event.type === "gameState"
          ? event
          : null;
    if (!state) return;
    if (!game.full || game.full.id !== game.id) return this.finish(game);
    if (state.status !== "started") {
      const final = turn(game.full, { ...state, status: "started" }, this.id);
      if (final && state.status && state.status !== "created") {
        this.notify("position", { ...final, play: false });
        this.notify("archive", recordFor(game.full, state, final));
      }
      return this.finish(game);
    }
    if (game.ending) return;
    const pos = turn(game.full, state, this.id);
    if (!pos) return this.finish(game);
    this.notify("position", pos);
    if (!pos.play || game.sent === state.moves) return;
    const move = await this.compute(pos, game.ctrl.signal);
    if (this.active !== game || game.ending || game.ctrl.signal.aborted) return;
    if (!pos.board.moves({ verbose: true }).some((m) => m.lan === move))
      throw Error("Illegal engine move");
    await this.api(
      "bot/game/" + game.id + "/move/" + move,
      "POST",
      game.ctrl.signal,
    );
    game.sent = state.moves;
    this.notify("played", move);
  }
}
