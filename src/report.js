import { prefs } from "./gameShell.js";
import { localTable } from "./syzygy.js";
import {compareLines} from "./seasonPanel.js";
import { digest } from "./progress.js";
import { persist as saveProfile } from "./record.js";
import { diagnosis, turningPoints, phase } from "./mentor.js";
import { explore } from "./study.js";
import { lesson, phases } from "./coach.js";
import { arrow } from "./boardKit.js";
import { player, scope } from "./record.js";
import { practice, rememberPuzzle, exercise } from "./academy.js";
import { crest } from "./heraldry.js";
import { Chess } from "chess.js";
import { LocalEngine } from "./stockfish.js";
import { summarize, quality } from "./analysis.js";
import { marks, judge, parseGame } from "./judge.js";
import { asset } from "./assets.js";

const el = (id) => document.getElementById(id);
const report = el("report");
const make = (tag, text = "") => {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
};
const pieces = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};
let current,
  selected = 0,
  flipped = false,
  alternative = false,
  study,
  background;
const cache = new Map();
function persist(queue) {
  try {
    localStorage.setItem(scope("vg-pending-reviews"), JSON.stringify(queue));
  } catch {}
}
let queue = [];
try {
  queue = JSON.parse(localStorage.getItem(scope("vg-pending-reviews"))) || [];
  if (!Array.isArray(queue)) queue = [];
} catch {}
function jobFor(game, start, side, book, deep = false, imported = false) {
  const moves = game.history({ verbose: true });
  const key = JSON.stringify([
    moves[0]?.before,
    moves.map((m) => m.lan),
    start,
    side,
    deep,
    imported,
    imported ? game.getHeaders() : null,
  ]);
  if (!cache.has(key)) {
    if (cache.size >= 5) cache.delete(cache.keys().next().value);
    cache.set(key, {
      key,
      side,
      book,
      start,
      moves,
      rows: [],
      deep,
      corrections: 0,
      owner: player(),
      headers: game.getHeaders(),
    });
  }
  return cache.get(key);
}
function turns() {
  if (!current) return;
  const color = el("turnSide").value;
  const points = turningPoints(current.rows, color);
  el("turnCount").textContent = "Turning points · " + points.length;
  const root = el("turnList");
  root.replaceChildren();
  el("turnTrain").disabled = !points.length;
  if (!points.length)
    root.textContent = current.done
      ? "No missed chances above the review threshold."
      : "No major swings found yet.";
  for (const { row, index } of points.slice(0, 3)) {
    const button = make("button"),
      m = row.played;
    const { theme, advice } = diagnosis(row);
    button.append(
      make(
        "strong",
        m.before.split(" ")[5] +
          (row.color === "w" ? ". " : "… ") +
          m.san +
          " · " +
          theme +
          " · " +
          phase(row),
      ),
      make("span", advice),
    );
    button.onclick = () => {
      pick(index);
      if (matchMedia("(max-width:900px)").matches)
        el("reviewBoard").scrollIntoView({ block: "nearest" });
    };
    root.append(button);
  }
  el("turnTrain").onclick = () =>
    practice(
      null,
      points.map((p) => exercise(p.row)),
    );
}
el("turnSide").onchange = turns;
function notify(j) {
  const message =
    j.error ||
    (j.name || "Loading Stockfish…") +
      " · " +
      j.rows.length +
      " / " +
      (j.moves.length - j.start) +
      (j.done ? " moves reviewed" : " moves") +
      (j.auto ? " · " + j.corrections + " corrections" : "");
  if (current === j) {
    turns();
    el("reviewProgress").value = j.rows.length;
    el("reviewStatus").textContent = message;
  }
  if (background === j) el("learning").textContent = message;
}
async function run(j, remember) {
  if (j.task) return j.task;
  if (j.done) return;
  j.error = null;
  j.task = (async () => {
    try {
      for (const lite of window.gambitFiles ? [true] : [false, true]) {
        j.engine = new LocalEngine(lite);
        if (!lite)
          j.engine.options.threads = Math.min(3, j.engine.options.threads);
        try {
          await j.engine.init();
          break;
        } catch (error) {
          j.engine.close();
          if (lite || j.cancelled) throw error;
        }
      }
      j.name = j.engine.options.lite ? "Stockfish 19 Lite" : "Stockfish 19";
      notify(j);
      const board = new Chess(j.moves[0].before);
      for (let i = 0; i < j.moves.length; i++) {
        const move = j.moves[i];
        if (j.cancelled) return;
        if (i >= j.start + j.rows.length) {
          const row = await judge(
            j.engine,
            board,
            move,
            i < j.book,
            j.deep ? 140000 : 36000,
          );
          if (j.cancelled) return;
          if (
            j.auto &&
            move.color !== j.side &&
            row.loss >= 1 &&
            row.best.move !== move.lan
          ) {
            if (
              remember(board, {
                ...row.best,
                correction: true,
                replaces: move.lan,
              })
            )
              j.corrections++;
          } else if (!j.imported && !j.auto) remember(board, row.best);
          if (!j.imported && row.color === j.side) rememberPuzzle(row, j.owner);
          j.rows.push(row);
          if (current === j) add(row, j.rows.length - 1);
          notify(j);
        }
        board.move(move);
      }
      j.done = true;
    } catch (e) {
      if (!j.cancelled)
        j.error = "Review interrupted. Reopen to retry. " + e.message;
    } finally {
      j.engine?.close();
      j.task = null;
      notify(j);
    }
  })();
  return j.task;
}
let draining = false;
export async function learnFinished(
  remember,
  game,
  side,
  start,
  book,
  archivedAt,
) {
  if (game && game.history().length > start) {
    queue.push({ startFen:game.getHeaders().FEN, moves: game.history(), side, start, book, archivedAt });
    persist(queue);
  }
  if (draining) return;
  draining = true;
  try {
    while (queue.length) {
      const item = queue[0];
      let copy;
      try {
        copy=new Chess(item.startFen);
        for (const m of item.moves) copy.move(m);
      } catch {
        queue.shift();
        persist(queue);
        continue;
      }
      const j = (background = jobFor(copy, item.start, item.side, item.book));
      if (!j.auto || j.done) {
        j.rows = [];
        j.done = false;
        j.corrections = 0;
      }
      j.auto = true;
      j.cancelled = false;
      notify(j);
      await run(j, remember);
      if (!j.done) break;
      const archived = j.owner.archive.find(
        (g) =>
          g.versusBot &&
          item.archivedAt != null &&
          g.time === item.archivedAt &&
          g.side === item.side,
      );
      if (archived) {
        archived.review = digest(j.rows, item.side);
        saveProfile();
        window.dispatchEvent(new Event("gambit-reviewed"));
      }
      queue.shift();
      persist(queue);
    }
  } finally {
    draining = false;
  }
}
export function forgetPending() {
  queue = [];
  persist(queue);
  if (background?.task) {
    background.cancelled = true;
    background.engine?.close();
  }
  cache.clear();
}
function badge(verdict) {
  return crest(verdict, ...marks[verdict]);
}
function stats(id, name, side) {
  const { count, band, loss, errors, total } = summarize(current.rows, side);
  el(id).replaceChildren(
    make("b", name + " · " + (side === "w" ? "White" : "Black")),
    make("strong", band ? "Est. Elo " + band : count + " / 8 out of book"),
    make(
      "small",
      total
        ? Math.max(0,100-loss).toFixed(1)+"% accuracy · Avg. loss " + loss.toFixed(1) + " · " + errors + " major"
        : "Awaiting moves",
    ),
  );
}
function add(row, index) {
  const { played: m, verdict, after, line } = row;
  const number = m.before.split(" ")[5] + (m.color === "w" ? "." : "…");
  const button = make("button");
  button.className = "reportRow";
  button.dataset.verdict = verdict;
  const tag = make("span", verdict);
  tag.prepend(badge(verdict));
  button.append(
    make("span", number),
    make("span", m.san),
    tag,
    make("span", line[0] || "—"),
    make("span", after.label),
  );
  button.onclick = () => pick(index);
  el("scores").append(button);
  const bar = make("button");
  const delta = 50 * Math.tanh(after.value / 350);
  bar.style.setProperty("--gap", Math.abs(delta) + "%");
  bar.className = delta >= 0 ? "white" : "black";
  bar.title = number + m.san + " · " + after.label;
  bar.setAttribute("aria-label", bar.title);
  bar.onclick = button.onclick;
  bar.onkeydown=e=>{
    const next=({ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:current.rows.length-1})[e.key];
    if(next===undefined)return;
    const target=el("graph").children[next];
    if(!target)return;
    e.preventDefault();target.focus();pick(next);
  };
  el("graph").append(bar);
  const white = current.side === "w";
  stats(
    "youStats",
    current.imported
      ? current.headers.White?.replace(/^\?$/, "White") || "White"
      : "You",
    white ? "w" : "b",
  );
  stats(
    "botStats",
    current.imported
      ? current.headers.Black?.replace(/^\?$/, "Black") || "Black"
      : "Jonathan",
    white ? "b" : "w",
  );
  el("phaseScores").textContent =
    (current.imported ? "Both sides" : "Your moves") +
    " · " +
    phases(current.rows, current.imported ? null : current.side);
  if (index === 0) pick(0);
  else el("rvNext").disabled = selected >= index;
}
function pick(index, best = false) {
  const row = current?.rows[index];
  if (!row) return;
  for(const [i,bar] of Array.from(el("graph").children).entries())
    bar.setAttribute("aria-current",String(i===index));
  selected = index;
  alternative = best;
  const m = row.played,
    board = new Chess(m.before),
    move = board.move(best ? row.best.move : m.lan);
  drawBoard(board, move, best ? "Best" : row.verdict);
  const info = lesson(row);
  const reaction=({Brilliant:"What a sacrifice!",Great:"A fine find.",Blunder:"Look again at the reply.",Miss:"One chance slipped by."})[row.verdict];
  el("jonReview").hidden=!(prefs.reactions && reaction);
  el("jonReview").textContent=reaction?"Jonathan — "+reaction:"";
  const route = best ? row.best.variation?.[1] : info.reply;
  if (route && el("replyArrow").checked)
    arrow(el("reviewBoard"), route, flipped);
  const punishment=!best && row.loss>=3 && row.actual.variation?.length>1
    ? " After "+m.san+", "+row.alternative.slice(1,5).join(" ")+" · "+row.loss.toFixed(1)+" points of winning chances lost." : "";
  el("coachText").textContent = info.tag + " · " + info.text + punishment;
  localTable(new Chess(m.before)).then(tb=>{
    if(tb && current?.rows[selected]===row)
      el("coachText").textContent=info.tag+" · "+info.text+" · Offline Syzygy recommends "+tb.san+" ("+tb.label+")";
  });
  el("alternativeLine").textContent = row.alternative.length
    ? (row.actual.move === row.best.move
        ? "Alternative   "
        : "Played line   ") + row.alternative.join("  ")
    : "";
  el("retryMove").disabled = false;
  el("sideBySide").disabled = row.best.move===m.lan&&!row.alternative.length;
  el("sideBySide").onclick=()=>compareLines(row,flipped);
  el("branchOpen").disabled = false;
  el("branchOpen").onclick = () => explore(row, flipped);
  if (!current.imported && m.color === current.side && row.loss >= 3) {
    const repeat = current.owner.puzzles.filter(
      (p) => p.tag === info.tag && p.fen !== m.before,
    ).length;
    el("coachText").textContent += repeat
      ? " You have " +
        repeat +
        " similar saved positions. Retry this theme in Practice puzzles."
      : " Retry this move before revealing the best line.";
  }
  const value = best ? row.best : row.after;
  el("meter").style.height = quality(value.value) + "%";
  el("verdict").replaceChildren(
    badge(best ? "Best" : row.verdict),
    move.san + " · " + (best ? "Best" : row.verdict) + "   /   " + value.label,
  );
  el("line").textContent =
    "Best line   " + row.line.join("  ") + "  ·  depth " + row.best.depth;
  el("compare").textContent = best
    ? "Show played " + m.san
    : "Show best " + row.line[0];
  el("compare").disabled = m.lan === row.best.move;
  el("rvPrev").disabled = !index;
  el("rvNext").disabled = index === current.rows.length - 1;
  el("rvIndex").textContent =
    index + 1 + " / " + (current.moves.length - current.start);
  const table = el("scores");
  table.querySelector("[aria-current]")?.removeAttribute("aria-current");
  const item = table.children[index];
  item.setAttribute("aria-current", "true");
  table.scrollTop +=
    item.getBoundingClientRect().top -
    table.getBoundingClientRect().top -
    table.clientHeight / 2;
}
function drawBoard(board, move, verdict) {
  el("meter").parentNode.style.transform = flipped ? "rotate(180deg)" : "none";
  const pos = el("reviewBoard");
  pos.replaceChildren();
  for (let i = 0; i < 64; i++) {
    const k = flipped ? 63 - i : i;
    const sq = "abcdefgh"[k % 8] + (8 - Math.floor(k / 8)),
      piece = board.get(sq);
    const tile = make("div");
    tile.className =
      "cell" +
      (((k % 8) + Math.floor(k / 8)) % 2 ? " dark" : "") +
      (sq === move.from || sq === move.to ? " last" : "");
    if (piece) {
      const img = make("img");
      img.src = asset(
        "./pieces/" +
          (piece.color === "w" ? "light" : "dark") +
          "-" +
          pieces[piece.type] +
          ".png",
      );
      img.alt = sq + " " + pieces[piece.type];
      tile.append(img);
    }
    if (i % 8 === 0) tile.append(make("b", sq[1]));
    if (i >= 56) {
      const letter = make("b", sq[0]);
      letter.className = "file";
      tile.append(letter);
    }
    if (sq === move.to) tile.append(badge(verdict));
    pos.append(tile);
  }
}
el("retryMove").onclick = () => {
  const row = current?.rows[selected];
  if (row) practice(row);
};
el("replyArrow").onchange = () => pick(selected, alternative);
el("rvPrev").onclick = () => pick(selected - 1);
el("rvNext").onclick = () => pick(selected + 1);
el("rvFlip").onclick = () => {
  flipped = !flipped;
  pick(selected, alternative);
};
el("compare").onclick = () => pick(selected, !alternative);
el("study").onclick = () => {
  const row = current.rows[selected];
  if (!row) return;
  const ply = current.start + selected;
  report.close();
  study(ply, { ...row.best, line: row.line }, row.played, row);
};
report.onkeydown = (e) => {
  if (
    e.target.tagName !== "SELECT" &&
    ["ArrowLeft", "ArrowRight"].includes(e.key)
  ) {
    e.preventDefault();
    pick(selected + (e.key === "ArrowLeft" ? -1 : 1));
  }
};
function dismiss() {
  if (current && !current.auto && current.task) {
    current.cancelled = true;
    current.engine.close();
    cache.delete(current.key);
  }
  current = null;
}
report.addEventListener("close", () => {
  if (!report.open) dismiss();
});
export function showReport(
  game,
  side,
  start,
  callback,
  remember,
  book = 0,
  deep = false,
) {
  dismiss();
  const j = (current = jobFor(game, start, side || "w", book, deep, !side));
  j.imported = !side;
  el("turnSide").value = side || "";
  el("turning").open = false;
  study = callback;
  flipped = side === "b";
  selected = 0;
  alternative = false;
  el("retryMove").disabled = true;
  el("sideBySide").disabled = true;
  el("branchOpen").disabled = true;
  el("study").hidden = !callback;
  el("deepen").disabled = deep;
  el("deepen").onclick = () =>
    showReport(game, side, start, callback, remember, book, true);
  for (const id of [
    "phaseScores",
    "alternativeLine",
    "coachText",
    "scores",
    "graph",
    "reviewBoard",
    "verdict",
    "line",
    "youStats",
    "botStats",
    "rvIndex",
  ])
    el(id).replaceChildren();
  for (const id of ["compare", "study", "rvNext", "rvPrev"])
    el(id).disabled = false;
  el("reviewProgress").max = j.moves.length - start;
  if (!report.open) report.showModal();
  report.scrollTop = 0;
  if (!j.rows.length) {
    drawBoard(new Chess(j.moves[start].before), {}, null);
    el("meter").style.height = "50%";
    el("line").textContent = "Analyzing the opening position…";
    el("compare").disabled =
      el("rvNext").disabled =
      el("rvPrev").disabled =
        true;
  }
  j.rows.forEach(add);
  notify(j);
  run(j, remember);
}
export function importGame(text, bookPly) {
  const game = parseGame(text);
  el("importer").close();
  showReport(game, null, 0, null, null, bookPly(game));
}
for (const name of Object.keys(marks)) {
  const tag = make("span", name);
  tag.prepend(badge(name));
  el("legend").append(tag);
}
