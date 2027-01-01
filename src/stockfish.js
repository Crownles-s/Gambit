import { asset } from "./assets.js";

export function settings(lite) {
  const cores = navigator.hardwareConcurrency || 2;
  const threads =
    !lite &&
    globalThis.crossOriginIsolated &&
    typeof SharedArrayBuffer !== "undefined"
      ? Math.min(10, Math.max(1, cores - 1))
      : 1;
  const hash = lite ? 16 : Math.min(256, (navigator.deviceMemory || 4) * 24);
  return { threads, hash, lite };
}

// Only one UCI search can be active on this worker. Cancellation destroys its
// entire search tree, including any pthreads owned by the threaded build.
export class LocalEngine {
  constructor(lite = !!window.gambitFiles) {
    this.options = settings(lite);
    this.urls = [];
  }
  close() {
    this.worker?.terminate();
    this.urls.forEach((url) => URL.revokeObjectURL(url));
    this.urls = [];
    this.abort?.(new Error("Engine stopped"));
  }
  wait(ms, handle) {
    return new Promise((resolve, reject) => {
      const finish = (fn) => (value) => {
        clearTimeout(timer);
        this.abort = null;
        this.worker.onmessage = null;
        fn(value);
      };
      const timer = setTimeout(() => this.abort(Error("Engine timeout")), ms);
      this.abort = finish(reject);
      this.worker.onerror = (e) => {
        e.preventDefault();
        this.abort?.(Error(e.message || "Worker unavailable"));
      };
      this.worker.onmessage = ({ data }) => {
        if (typeof data === "string") handle(data, finish(resolve));
      };
    });
  }
  send(command) {
    this.worker.postMessage(command);
  }
  async init() {
    const { lite, threads, hash } = this.options;
    const stem =
      "./stockfish/stockfish-19" +
      (lite ? "-lite-single" : threads > 1 ? "" : "-single");
    let url = asset(stem + ".js");
    if (window.gambitFiles) {
      // A file-origin worker cannot always fetch a blob created by its parent.
      // Resolve the worker's single WASM fetch from the embedded bytes instead.
      const wasm = asset(stem + ".wasm").split(",")[1];
      const loader =
        'self.fetch=async()=>new Response(Uint8Array.from(atob("' +
        wasm +
        '"),c=>c.charCodeAt(0)),{headers:{"Content-Type":"application/wasm"}});\n';
      const script = Uint8Array.from(atob(url.split(",")[1]), (c) =>
        c.charCodeAt(0),
      );
      url = URL.createObjectURL(
        new Blob([loader, script], { type: "text/javascript" }),
      );
      this.urls.push(url);
    }
    this.worker = new Worker(url);
    const ready = this.wait(lite ? 12000 : 60000, (line, resolve) => {
      if (line === "uciok") {
        for (const [name, value] of Object.entries({
          Threads: threads,
          Hash: hash,
          "Skill Level": 20,
          UCI_LimitStrength: false,
        })) {
          this.send("setoption name " + name + " value " + value);
        }
        this.send("ucinewgame");
        this.send("isready");
      }
      if (line === "readyok") resolve();
    });
    this.send("uci");
    await ready;
  }
  setStrength(elo = null) {
    if (elo !== null && (!Number.isInteger(elo) || elo < 1320 || elo > 3190))
      throw Error("Outside Stockfish's Elo range");
    if ((this.limit ?? null) === elo) return;
    if (elo !== null) this.send("setoption name UCI_Elo value " + elo);
    this.send("setoption name UCI_LimitStrength value " + (elo !== null));
    this.limit = elo;
  }
  async search(
    game,
    {
      ms,
      nodes,
      depth: depthLimit,
      preferred,
      progress,
      candidates,
      fresh,
      elo = null,
    },
  ) {
    const go = searchCommand({ ms, nodes, depth: depthLimit });
    this.setStrength(elo);
    const legal = game.moves({ verbose: true }).map((m) => m.lan);
    const log = game.history({ verbose: true });
    const start = log[0]?.before || game.fen();
    const moves = log.map((m) => m.lan);
    if (fresh) this.send("ucinewgame");
    const shortlist = candidates?.filter((m) => legal.includes(m));
    const order = shortlist?.length
      ? " searchmoves " + shortlist.join(" ")
      : legal.includes(preferred)
        ? " searchmoves " +
          [preferred, ...legal.filter((m) => m !== preferred)].join(" ")
        : "";
    let depth = 0,
      count = 0,
      pv,
      score,
      variation = [],
      changes = 0;
    const result = this.wait((ms || 0) + 20000, (line, resolve) => {
      if (line.startsWith("info depth ") && line.includes(" pv ")) {
        const d = Number(line.split(" ")[2]);
        const reading = line.match(/ score (cp|mate) (-?\d+) /);
        if (reading && d >= depth && !line.includes("bound ")) {
          depth = d;
          count = Number(line.match(/ nodes (\d+)/)?.[1] || 0);
          variation = line.split(" pv ")[1].trim().split(/\s+/).slice(0, 6);
          if (pv && pv !== variation[0] && depth >= 9) changes++;
          pv = variation[0];
          score = { type: reading[1], value: Number(reading[2]) };
          progress?.(depth, count, { score, variation });
        }
      }
      if (line.startsWith("bestmove ")) {
        const move = line.split(" ")[1];
        if (!legal.includes(move))
          return this.abort(Error("Illegal engine reply"));
        resolve({
          // At limited strength Stockfish intentionally chooses a different
          // bestmove from its principal variation. Respect that decision.
          move: !elo && nodes && pv && legal.includes(pv) ? pv : move,
          depth: nodes || move === pv ? depth : 0,
          searchDepth: depth,
          nodes: count,
          score,
          changes,
          variation: (!elo && nodes && pv) || move === pv ? variation : [move],
          full: !this.options.lite,
        });
      }
    });
    this.send(
      "position fen " +
        start +
        (moves.length ? " moves " + moves.join(" ") : ""),
    );
    this.send(go + order);
    return result;
  }
}

export function searchCommand({ ms, nodes, depth }) {
  const limits = [];
  for (const [name, value] of [
    ["movetime", ms],
    ["nodes", nodes],
    ["depth", depth],
  ]) {
    if (value == null || value === 0) continue;
    if (!Number.isSafeInteger(value) || value < 1)
      throw Error("Invalid Stockfish " + name);
    limits.push(name, value);
  }
  if (!limits.length) throw Error("Missing search budget");
  return "go " + limits.join(" ");
}
