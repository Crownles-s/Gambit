import { Chess } from "chess.js";
const outcomes = new Map([
  ["win", "Win"],
  ["loss", "Loss"],
  ["draw", "Draw"],
  ["cursed-win", "Cursed win"],
  ["blessed-loss", "Blessed loss"],
  ["maybe-win", "Possible win"],
  ["maybe-loss", "Possible loss"],
]);
const inverse = {
  win: "loss",
  loss: "win",
  draw: "draw",
  "cursed-win": "blessed-loss",
  "blessed-loss": "cursed-win",
  "maybe-win": "maybe-loss",
  "maybe-loss": "maybe-win",
};
export function endPosition(text) {
  let b;
  try {
    b = new Chess(text.trim());
  } catch {
    throw Error("Enter a valid endgame FEN.");
  }
  const count = b.board().flat().filter(Boolean).length;
  if (count > 7 || b.fen().split(" ")[2] !== "-")
    throw Error(
      "Use up to seven pieces including both kings, without castling rights.",
    );
  const waiting = b.turn() === "w" ? "b" : "w";
  const king = b
    .board()
    .flat()
    .find((p) => p?.type === "k" && p.color === waiting);
  if (!king || b.isAttacked(king.square, b.turn()))
    throw Error("The king that just moved cannot be in check.");
  return b;
}
export function decodeTable(board, raw) {
  if (!outcomes.has(raw?.category) || !Array.isArray(raw.moves))
    throw Error("This position has no tablebase result.");
  const legal = new Map(board.moves({ verbose: true }).map((m) => [m.lan, m]));
  const moves = [];
  for (const row of raw.moves) {
    const move = legal.get(row?.uci);
    if (!move || !outcomes.has(row.category)) continue;
    legal.delete(row.uci);
    moves.push({
      uci: move.lan,
      san: move.san,
      label: outcomes.get(inverse[row.category]),
    });
  }
  if (!moves.length || moves[0].uci !== raw.moves[0].uci)
    throw Error("No verified best move available.");
  return {
    label: outcomes.get(raw.category),
    moves,
    dtz: Number.isInteger(raw.dtz) ? Math.abs(raw.dtz) : null,
    dtm: Number.isInteger(raw.dtm) ? Math.abs(raw.dtm) : null,
  };
}
export function tableClient(request = fetch) {
  const cache = new Map();
  let retry = 0;
  return async (board, signal) => {
    const fen = board.fen();
    endPosition(fen);
    if (cache.has(fen)) return cache.get(fen);
    if (Date.now() < retry) throw Error("Rate limited. Please wait a minute.");
    let response;
    try {
      response = await request(
        "https://tablebase.lichess.ovh/standard?fen=" + encodeURIComponent(fen),
        {
          signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "error",
        },
      );
    } catch {
      throw Error(
        "Syzygy unavailable. Check your connection or try the offline endings.",
      );
    }
    if (response.status === 429) {
      retry = Date.now() + 60000;
      throw Error("Rate limited. Please wait a minute.");
    }
    if (!response.ok)
      throw Error(
        "No result available. Check the position or try again later.",
      );
    const result = decodeTable(new Chess(fen), await response.json());
    if (cache.size >= 64) cache.delete(cache.keys().next().value);
    cache.set(fen, result);
    return result;
  };
}

// Called only for opted-in, untimed local duels. Local decisions never depend on
// a remote result arriving in time.
export async function probeDuel(board, query, controller, ms = 1500) {
  const fen = board.fen();
  if (
    controller.signal.aborted ||
    board.isGameOver() ||
    fen.split(" ")[2] !== "-" ||
    board.board().flat().filter(Boolean).length > 7
  )
    return null;
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const result = await Promise.race([
      query(new Chess(fen), controller.signal),
      new Promise((resolve) =>
        controller.signal.addEventListener("abort", () => resolve(null), {
          once: true,
        }),
      ),
    ]);
    if (controller.signal.aborted || board.fen() !== fen || !result)
      return null;
    const best = result.moves[0];
    if (
      best?.label !== result.label ||
      !["Win", "Draw", "Loss", "Cursed win", "Blessed loss"].includes(
        result.label,
      )
    )
      return null;
    if (!board.moves({ verbose: true }).some((m) => m.lan === best.uci))
      return null;
    return { move: best.uci, label: result.label };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function localTable(board) {
  try {
    if(typeof globalThis.gambitProbe!=="function") return null;
    const fen=board.fen();
    if(fen.split(" ")[0].replace(/[^a-z]/gi,"").length>7) return null;
    const pos=endPosition(fen);
    if(pos.isGameOver()) return null;
    const raw=await globalThis.gambitProbe(fen);
    if(!raw) return null;
    const legal=new Map(pos.moves({verbose:true}).map(m=>[m.lan,m.san]));
    const sq=i=>"abcdefgh"[i%8]+(1+(i>>3));
    const moves=[];
    for(const n of raw.trim().split(/\s+/).map(Number)){
      const uci=sq((n>>>10)&63)+sq((n>>>4)&63)+["","q","r","b","n"][(n>>>16)&7];
      const label=["Loss","Blessed loss","Draw","Cursed win","Win"][n&15];
      if(!legal.has(uci)||!label) return null;
      moves.push({uci,san:legal.get(uci),label,dtz:n>>>20});
    }
    return {...moves[0],moves,local:true};
  } catch { return null; }
}
