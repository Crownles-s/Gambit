import {monitor} from "./study70.js";
import { describeSearch, setupStudio } from "./studio.js";
import { citadel } from "./citadel.js";
import { startCourt, portrait, prefs, quiet, syncAudio } from "./gameShell.js";
import "./tablePanel.js";
import { sharedHints, allocate } from "./coordination7910.js";
import { openingPreferences } from "./repertoire7910.js";
import { positionPhase as reviewPhase } from "./phase.js";
import { childTables } from "./endgame799.js";
import { localTable } from "./syzygy.js";
import { adorn } from "./court.js";
import {preparation} from "./preparation.js";
import { workerCount } from "./parallel.js";
import { recover, saveDuel, duelRows } from "./recovery.js";
import {lichessPanel} from "./lichessPanel.js";
import { preview, possible, consume } from "./premove.js";
import { budget as searchBudget, clockLimit, combine } from "./parallel.js";
import { player } from "./record.js";
import { vault, enableRecovery } from "./vault.js";
import { drills, repertoireButton, count } from "./drills.js";
import { treePanel } from "./treePanel.js";
import { observeStyle, styleLabel } from "./stylePlay.js";
import {
  startClock,
  remaining,
  stopClock,
  clockText,
  canMate,
} from "./clock.js";
import { probeDuel, tableClient } from "./syzygy.js";
import { endingMove } from "./endings.js";
import {
  showReport,
  learnFinished,
  forgetPending,
  importGame,
} from "./report.js";
import { variation, shouldOverride } from "./analysis.js";
import { LocalEngine } from "./stockfish.js";
import { setupKingdom } from "./kingdom.js";
import { setupArena } from "./arena.js";
import {
  options as strengthOptions,
  model as strengthModel,
  jonathanMove,
  ratingLabel,
  ratings,
} from "./strength.js";
import { setupFriends } from "./friends.js";
import { scope, archiveGame } from "./record.js";
import { Lessons, importLessons } from "./memory.js";
import { databasePanel } from "./databasePanel.js";
import EngineWorker from "./worker.js?worker&inline";
import { asset } from "./assets.js";
import "./style.css";
import "./scene.js";
import { Chess } from "chess.js";
import {
  createIcons,
  Settings, Pause, Scan, Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Play,
  X,
  ArrowRight,
  Shuffle,
  Undo2,
  ArrowUpDown,
  Download,
  Flag,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ScrollText,
  ChartNoAxesCombined,
  Upload,
} from "lucide";
import { replay } from "./engine.js";
import { identify, indexBook, openingGame } from "./openings.js";

const icons = {
  Settings, Pause, Scan, Volume2,
  VolumeX,
  Maximize,
  Minimize,
  Play,
  X,
  ArrowRight,
  Shuffle,
  Undo2,
  ArrowUpDown,
  Download,
  Flag,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ScrollText,
  ChartNoAxesCombined,
  Upload,
};
createIcons({ icons });
const el = (id) => document.getElementById(id);
const board = el("board");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const pieces = {
  p: "pawn",
  k: "king",
  q: "queen",
  r: "rook",
  n: "knight",
  b: "bishop",
};
const levels = {
  tree: "Jonathan combines Monte Carlo tree search with tactical analysis. Select 8.0 or 7.9.10 in Train → Neural self-play.",
  adaptive:
    "Jonathan adapts to your opening replies, checks and captures. Both versions check tactics independently.",
  elo: "Estimated strength. Lower levels use the learned policy. Higher levels add Stockfish assistance. Max removes the strength limit.",
  gentle:
    "Jonathan follows the neural network and takes any immediate checkmate.",
  classic:
    "Jonathan chooses a move with his network, then checks for tactical mistakes with Stockfish Lite.",
  deep: window.gambitFiles
    ? "Stockfish 19 Lite runs on your device. Longer searches usually find stronger moves."
    : "Full Stockfish 19 runs on your CPU. The first game loads about 95 MB.",
};
const colorName = (color) => (color === "w" ? "White" : "Black");
function sprite(piece) {
  const img = new Image();
  img.src = prefs.pieces==="Citadel" && player().played ? citadel(piece) : asset(
    "./pieces/" +
      (piece.color === "w" ? "light" : "dark") +
      "-" +
      pieces[piece.type] +
      ".png",
  );
  img.draggable = false;
  img.alt = "";
  return img;
}
const storage = {
  read(key) {
    try {
      return JSON.parse(localStorage.getItem("vg-" + key));
    } catch {
      return null;
    }
  },
  write(key, value) {
    try {
      localStorage.setItem("vg-" + key, JSON.stringify(value));
      return true;
    } catch {
      /* Private browsing can disable storage. */
    }
  },
};
enableRecovery();
adorn(storage);
let sound = storage.read("sound") !== false,
  audio;
function enableAudio() {
  if (sound && window.AudioContext) {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
  }
}
function chime(tone = 480) {
  if (!sound || !audio || !prefs.effects) return;
  const start=audio.currentTime;
  const motif=tone==="crown"?[294,370,440,587]:tone==="draw"?[330,294]:tone==="loss"?[294,220,196]:[tone];
  motif.forEach((freq,i)=>{
    const t=start+i*.135;
    const bell=motif.length>1||freq===750;
    const duration=bell ? .72 : freq===260 ? .25 : .15;
    for(const [n,amp] of [[1,.074],[bell?2.01:1.54,.026],[3.03,.012]]){
      const osc=audio.createOscillator(), gain=audio.createGain();
      osc.type=n===1?"triangle":"sine";
      osc.frequency.setValueAtTime(freq*n,t);
      if(!bell)osc.frequency.exponentialRampToValueAtTime(freq*n*.54,t+.09);
      gain.gain.setValueAtTime(.0001,t);
      gain.gain.linearRampToValueAtTime(amp*prefs.effects/100,t+.006);
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
      osc.connect(gain).connect(audio.destination);osc.start(t);osc.stop(t+duration+.01);
    }
  });
}
function soundLabel() {
  el("sound").innerHTML =
    '<i data-lucide="' +
    (sound ? "volume-2" : "volume-x") +
    '"></i><span>Sound ' +
    (sound ? "on" : "off") +
    "</span>";
  el("sound").setAttribute("aria-pressed", sound);
  el("sound").title = sound ? "Mute sound" : "Enable sound";
  createIcons({ icons });
}
soundLabel();
el("sound").onclick = () => {
  sound = !sound;
  syncAudio(sound);
  storage.write("sound", sound);
  soundLabel();
  enableAudio();
  chime();
};
const nativeScreen = typeof window.gambitFullscreen === "function";
const screenButton = el("full");
let borderless = false, switching = false;
screenButton.hidden = !nativeScreen && !document.fullscreenEnabled;
function screenLabel() {
  const active = nativeScreen ? borderless : Boolean(document.fullscreenElement);
  const label = active ? "Exit fullscreen" : "Enter fullscreen";
  screenButton.innerHTML = '<i data-lucide="' + (active ? "minimize" : "maximize") + '"></i>';
  screenButton.setAttribute("aria-label", label);
  screenButton.title = label + (nativeScreen ? " (F11)" : "");
  createIcons({ icons });
}
async function setScreen(want) {
  if (switching) return;
  switching = true;
  try {
    if (nativeScreen) {
      borderless = await window.gambitFullscreen(want);
      if (borderless === want) storage.write("borderless",borderless);
    } else if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
    screenLabel();
  } catch {
    screenButton.title = "Fullscreen unavailable. Click to retry.";
  } finally { switching = false; }
}
document.onfullscreenchange = screenLabel;
screenButton.onclick = () => setScreen(!borderless);
if (nativeScreen) {
  screenLabel();
  if (location.hash!=="#safe" && storage.read("borderless") !== false) setScreen(true);
  document.addEventListener("keydown", e => {
    if (e.key === "F11" || (e.key === "Escape" && borderless &&
        !document.querySelector("dialog[open]") && !playing())) {
      e.preventDefault();
      if (!e.repeat) setScreen(!borderless);
    }
  });
}

// Each square lands on a whole number of display pixels. The piece sprites
// have a 16px source grid, so prefer integer multiples on desktop.
function sizeBoard() {
  const ratio = window.devicePixelRatio || 1;
  const target = document.body.classList.contains("focused") && innerWidth>960 && innerHeight>=480
    ? Math.min(innerHeight-176,innerWidth*.84,1104) : Math.min(innerHeight * .68,innerWidth * .55,704);
  const side = Math.floor(target * ratio / 8);
  const sprite = Math.max(16,Math.min(Math.round(side*.87/16),Math.floor(side*.96/16))*16);
  const style = document.documentElement.style;
  style.setProperty("--board-edge",8*side/ratio+"px");
  style.setProperty("--sprite-edge",sprite/ratio+"px");
  style.setProperty("--sprite-inset",Math.floor((side-sprite)/2)/ratio+"px");
}
window.addEventListener("resize",sizeBoard);
window.visualViewport?.addEventListener("resize",sizeBoard);
document.addEventListener("fullscreenchange",()=>requestAnimationFrame(sizeBoard));
new MutationObserver(sizeBoard).observe(document.body,{attributes:true,attributeFilter:["class"]});
function watchScale(){
  sizeBoard();
  matchMedia("(resolution: "+devicePixelRatio+"dppx)").addEventListener("change",watchScale,{once:true});
}
watchScale();
document
  .querySelectorAll("[data-open]")
  .forEach((btn) => (btn.onclick = () => el(btn.dataset.open).showModal()));
document
  .querySelectorAll(".close")
  .forEach((btn) => (btn.onclick = () => btn.closest("dialog").close()));
document.querySelectorAll("dialog").forEach(
  (d) =>
    (d.onclick = (e) => {
      if (e.target !== d) return;
      const rect = d.getBoundingClientRect();
      if (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      )
        d.close();
    }),
);
let game = new Chess(),
  side = "w",
  level = "deep",
  flipped = false,
  resigned = false,
  started = false;
let startPly = 0,
  practice = null;
let selected = null,
  drag = null,
  request = 0,
  failed = false,
  offline = false,
  pending = false;
let helpers = [];
let worker, engine, review, counselor;
const displayed = () => review || game;
let budget = [0, 1000, 3000, 10000, 30000, 60000].includes(
  storage.read("budget"),
)
  ? storage.read("budget")
  : 0;
let engineNote = "",
  rating = "1200";
const database = databasePanel();
const currentNet = treePanel(storage,{
  due:()=>lessons.reviewQueue().slice(0,2).map(r=>r.fen),
  record(results){
    let changed=false;
    for(const [fen,move] of results){
      const item=lessons.records.get(fen);
      if(!item?.correction)continue;
      const phase=item.phase??reviewPhase(fen+" 11");
      if(lessons.review(new Chess(fen+" 1"),move,phase))changed=true;
    }
    if(changed){saveLessons();countLessons();}
  },
});

let clock = null,
  flag = null;
const clockPick = el("timeControl");
clockPick.value = storage.read("clock") || "";
function paintClock() {
  if (!clock) return;
  for (const badge of document.querySelectorAll(".timepiece")) {
    const color = badge.dataset.color,
      ms = remaining(clock, color, game.turn());
    badge.textContent = clockText(ms);
    badge.classList.toggle("active", clock.at != null && color === game.turn());
    badge.classList.toggle("low", ms <= 10000);
  }
}
function timeout() {
  if (
    !clock ||
    done() ||
    clock.at == null ||
    remaining(clock, game.turn(), game.turn()) > 0
  )
    return false;
  stopClock(clock, game.turn());
  const other = game.turn() === "w" ? "b" : "w";
  flag = canMate(game, other) ? other : "draw";
  cancelBot();
  resetDrag();
  selected = null;
  el("promotion").close();
  render();
  showEnd();
  return true;
}
setInterval(() => {
  if (clock?.at != null && playing()) {
    paintClock();
    timeout();
  }
}, 150);
function tagClock() {
  if (clock) game.setHeader("TimeControl", clock.preset);
  if (flag) game.setHeader("Termination", "time forfeit");
}

const lessons = new Lessons(storage.read(scope("lessons-v1")));
let saved = true;
lichessPanel(EngineWorker, currentNet, lessons, () => { saveLessons(); countLessons(); });
function saveLessons() {
  try {
    localStorage.setItem(
      scope("vg-lessons-v1"),
      JSON.stringify(lessons.list()),
    );
    saved = true;
  } catch {
    saved = false;
  }
}
if (window.gambitFiles)
  el("gpl").onclick = (event) => {
    event.preventDefault();
    const url = URL.createObjectURL(
      new Blob([el("licenses").textContent], { type: "text/plain" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "Gambit-licenses.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
const history = () => game.history({ verbose: true }).map((m) => m.lan);
const done = () => !!flag || resigned || game.isGameOver();
const playing = () => !el("match").hidden && !el("rest").open;
const ourTurn = () => !review && playing() && !done() && game.turn() === side;
function save(moves=history()) {
  const snapshot = {
    checkpoint:Date.now(), startFen:game.getHeaders().FEN,
    moves,
    clock,
    flag,
    side,
    level,
    rating,
    flipped,
    resigned,
    startPly,
  };
  el("saveWarning").hidden = saveDuel(storage, scope, snapshot);
}
setInterval(()=>{if(playing() && clock?.at!=null && !done())save()},5000);
window.addEventListener("pagehide",()=>{if(playing()&&started)save()});
const restored = recover(duelRows(storage, scope),levels);
if(restored){
    const {previous}=restored;
    game = restored.game;
    startPly = previous.startPly || 0;
    side = previous.side;
    level = previous.level;
    if (ratings.map(String).includes(previous.rating)) rating = previous.rating;
    flipped = Boolean(previous.flipped);
    resigned = Boolean(previous.resigned);
    clock = previous.clock || null;
    flag = previous.flag || null;
    started = true;
    if(restored.backup || previous.clock)save();
    if(restored.backup) el("lastDuel").insertAdjacentHTML("afterend",'<small role="status">Duel recovered from backup.</small>');
}
function landingLabel() {
  el("lastDuel").hidden = !(started && done() && game.history().length);
  el("play").querySelector("span").textContent =
    started && !done() ? "Resume game" : "Begin the duel";
  el("navplay").textContent = playing()
    ? "New duel"
    : started && !done()
      ? "Resume"
      : "Play";
}
landingLabel();

let book = null,
  rows = [],
  current = null,
  bookError = false;
function refreshOpening(log=displayed().history({verbose:true})) {
  current = book && !displayed().getHeaders().FEN ? identify(displayed(), book, log) : null;
  const label = el("title"),
    subtitle = document.createElement("small");
  subtitle.textContent = current
    ? current.matches[0].eco +
      " · " +
      (current.ply === log.length
        ? "Opening"
        : "Last opening")
    : "Opening";
  label.replaceChildren(
    subtitle,
    current
      ? current.matches[0].name
      : bookError
        ? "Retry opening lookup"
        : book
          ? "Explore openings"
          : "Loading openings…",
  );
}
function normalize(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
const prepare=preparation(()=>({rows,book}),setup);
el("preparation").addEventListener("close",()=>{if(el("book").open)listOpenings()});
function listOpenings() {
  count();
  const words = normalize(el("search").value).split(" ");
  const found = words[0] ? rows.filter((row) => words.every((w) => row.text.includes(w))) : rows;
  el("count").textContent = bookError
    ? "Catalogue unavailable. Close and reopen to retry."
    : !book
      ? "Loading…"
      : found.length.toLocaleString("en-US") + " matching lines";
  const results = el("results");
  const next=el("bookMore");
  results.replaceChildren();
  let offset = 0;
  function more() {
    for (const { eco, name, pgn } of found.slice(offset, offset + 40)) {
      const item = document.createElement("article"),
        heading = document.createElement("strong"),
        line = document.createElement("p");
      heading.textContent = eco + " · " + name;
      line.textContent = pgn;
      const launch = document.createElement("button");
      launch.className = "practice";
      launch.textContent = "Play from here →";
      launch.setAttribute("aria-label", "Play from " + name);
      launch.onclick = () => {
        el("book").close();
        setup({ ...openingGame(pgn), name, eco });
      };
      item.append(heading, line, launch, repertoireButton({ eco, name, pgn }));
      const study=document.createElement("button");
      study.className="ink";study.textContent="Prepare";study.onclick=()=>prepare(pgn);
      item.append(study);
      results.append(item);
    }
    offset += 40;
    next.hidden=offset>=found.length;
  }
  next.onclick=()=>{
    const i=results.childElementCount;
    more();
    results.children[i]?.querySelector("button")?.focus();
  };
  more();
  results.scrollTop = 0;
  results.onscroll = () => {
    if (
      offset < found.length &&
      results.scrollHeight - results.scrollTop - results.clientHeight < 180
    )
      more();
  };
}
async function loadBook() {
  try {
    const response = await fetch(asset("./openings.json"));
    const data = await response.json();
    book = indexBook(data);
    rows = data.map(([, eco, name, pgn]) => ({
      eco,
      name,
      pgn,
      text: normalize(eco + " " + name + " " + pgn),
    }));
    bookError = false;
  } catch {
    bookError = true;
  }
  refreshOpening();
  if (el("book").open) listOpenings();
}
loadBook();
function openLibrary(query = "") {
  if (bookError) loadBook();
  el("search").value = query;
  listOpenings();
  el("book").showModal();
  el("search").focus();
}
let searchFrame;
el("search").oninput = ()=>{
 cancelAnimationFrame(searchFrame);
 searchFrame=requestAnimationFrame(()=>{if(el("book").open)listOpenings()});
};
el("repSide").onchange = listOpenings;
el("deck").addEventListener("close", listOpenings);
el("studyDone").onclick = () => el("drills").close();
drills();
el("browse").onclick = () => openLibrary();
el("opening").onclick = () =>
  openLibrary(current?.matches[0].name.split(":")[0] || "");

function conclusion() {
  if (flag)
    return flag === "draw"
      ? ["Draw", "Time expired · insufficient mating material."]
      : [flag === side ? "You win!" : "Jonathan wins", "Time expired."];
  if (resigned) return ["You resigned", "Jonathan wins by resignation."];
  if (game.isCheckmate())
    return [game.turn() === side ? "Jonathan wins" : "You win!", "Checkmate"];
  if (game.isStalemate()) return ["Draw", "Stalemate"];
  if (game.isInsufficientMaterial()) return ["Draw", "Insufficient material"];
  if (game.isThreefoldRepetition()) return ["Draw", "Threefold repetition"];
  if (game.isDrawByFiftyMoves()) return ["Draw", "Fifty-move rule"];
}
function pieceBar(id, color, log) {
  const you = color === side;
  const label = document.createElement("small");
  label.textContent = you
    ? colorName(color)
    : level === "elo"
      ? ratingLabel(rating)
      : level[0].toUpperCase() + level.slice(1);
  const taken = document.createElement("div");
  taken.className = "taken";
  for (const m of log)
    if (m.captured && m.color === color)
      taken.append(
        sprite({ type: m.captured, color: color === "b" ? "w" : "b" }),
      );
  const active = color===game.turn() && !done() && !review;
  el(id).classList.toggle("onTurn",active);
  el(id).replaceChildren(
    portrait(you,active,game.inCheck(),level) || sprite({ type: you ? "k" : "n", color }),
    you ? "You" : "Jonathan",
    label,
    taken,
  );
  if (clock) {
    const badge = document.createElement("span");
    badge.className = "timepiece";
    badge.dataset.color = color;
    badge.setAttribute("aria-label", colorName(color) + " clock");
    el(id).append(badge);
    paintClock();
  }
}
const queue = [];
const preEnabled = el("premoves");
preEnabled.checked = storage.read("premoves") !== false;
const planning = () =>
  preEnabled.checked &&
  playing() &&
  !review &&
  !failed &&
  !done() &&
  game.turn() !== side;
function clearQueue() {
  resetDrag();
  select(null);
  if (queue.length) {
    queue.length = 0;
    render();
  }
}
el("clearQueue").onclick = clearQueue;
preEnabled.onchange = () => {
  storage.write("premoves", preEnabled.checked);
  clearQueue();
};
board.oncontextmenu = (e) => {
  e.preventDefault();
  clearQueue();
};
document.addEventListener("keydown", (e) => {
  if(e.key==="Backspace" && queue.length && playing() && !document.querySelector("dialog[open]") &&
    !e.target.closest("input,textarea,select,[contenteditable]")){
    e.preventDefault();
    queue.pop();
    selected=null;
    render();
    return;
  }
  if (
    e.key === "Escape" &&
    playing() &&
    !document.querySelector("dialog[open]")
  )
    clearQueue();
});
function render(move) {
  currentNet.foreground(playing() && !done());
  clearHint();
  const position = displayed();
  const future = queue.length ? preview(game, queue) : null;
  const cancel = el("clearQueue");
  cancel.hidden = !future;
  cancel.textContent =
    queue.map((m) => m.from + "–" + m.to + (m.promotion || "")).join(" · ") +
    "  ×";
  const log = position.history({ verbose: true }),
    last = log.at(-1);
  const focused = board.contains(document.activeElement)?document.activeElement.dataset.square:null;
  board.replaceChildren();
  for (let i = 0; i < 64; i++) {
    const row = Math.floor(i / 8),
      col = i % 8;
    const square =
      "abcdefgh"[flipped ? 7 - col : col] + (flipped ? 1 + row : 8 - row);
    const piece = future ? future.get(square) : position.get(square);
    const cell = document.createElement("button");
    cell.className = "cell";
    cell.dataset.square = square;
    if (future && queue.some((m) => m.to === square || m.from === square))
      cell.classList.add("queued");
    const queuedIndex=future?queue.findIndex(m=>m.to===square):-1;
    if(queuedIndex>=0){
      const marker=document.createElement("span");
      marker.className="premoveNumber";
      marker.textContent=String(queuedIndex+1);
      cell.append(marker);
    }
    cell.tabIndex = square === (focused || (flipped ? "e7" : "e2")) ? 0 : -1;
    cell.classList.toggle("dark", Boolean((row + col) % 2));
    cell.classList.toggle("last", last?.to === square || last?.from === square);
    cell.setAttribute(
      "aria-label",
      square +
        (piece
          ? " " + colorName(piece.color) + " " + pieces[piece.type]
          : " empty"),
    );
    if (piece) {
      cell.dataset.own = String(side === piece.color);
      cell.append(sprite(piece));
      if (
        piece.type === "k" &&
        piece.color === position.turn() &&
        position.inCheck()
      )
        cell.classList.add("check");
    }
    if (!col) cell.insertAdjacentHTML("beforeend", "<b>" + square[1] + "</b>");
    if (row === 7)
      cell.insertAdjacentHTML(
        "beforeend",
        '<b class="file">' + square[0] + "</b>",
      );
    board.append(cell);
  }
  if (focused) squareCell(focused)?.focus({ preventScroll: true });
  if (move && !quiet()) {
    if(position.inCheck() && prefs.flourish){
      board.querySelector(".check")?.animate(
        [{boxShadow:"inset 0 0 0 4px #ffc87b"},{boxShadow:"inset 0 0 0 1px transparent"}],
        {duration:320});
    }
    if(move.captured){
      const victim=sprite({type:move.captured,color:position.turn()});
      victim.className="takenGhost";
      squareCell(move.isEnPassant()?move.to[0]+move.from[1]:move.to).append(victim);
      const fade=victim.animate([{opacity:1},{opacity:0,transform:"scale(.88)"}],{duration:135,fill:"forwards"});
      fade.onfinish=()=>victim.remove();
    }
    travel(move.from, move.to);
    if(move.promotion && prefs.flourish && !quiet()) squareCell(move.to).animate([{boxShadow:"inset 0 0 0 6px #ffe5a0"},{boxShadow:"inset 0 0 0 0 transparent"}],{duration:520});
    if (move.isKingsideCastle()) travel("h" + move.to[1], "f" + move.to[1]);
    if (move.isQueensideCastle()) travel("a" + move.to[1], "d" + move.to[1]);
  }
  pieceBar("above", flipped ? "w" : "b", log);
  pieceBar("below", flipped ? "b" : "w", log);
  const end = conclusion();
  el("pauseDuel").disabled=!!end;
  el("status").textContent =
    end?.[0] ??
    (failed
      ? "Move interrupted"
      : ourTurn()
        ? "Your move"
        : "Jonathan is thinking…");
  el("message").textContent =
    end?.[1] ??
    (failed
      ? "Try the bot again."
      : game.inCheck()
        ? "Check"
        : offline
          ? "Model unavailable · using search"
          : (!prefs.hideEval && engineNote) || colorName(game.turn()) + " to move");
  if (failed && !end) {
    const retry = document.createElement("button");
    retry.textContent = "Retry";
    retry.onclick = () => {
      failed = false;
      render();
      respond();
    };
    el("message").replaceChildren(retry);
  }
  const full = review ? game.history({ verbose: true }) : log;
  const locked = !done() && game.turn() !== side;
  el("live").hidden = !review;
  el("analyze").hidden = !!review;
  el("analyze").disabled = locked || full.length <= startPly;
  el("hint").disabled = locked || position.isGameOver() || (!review && done());
  if (review) {
    el("status").textContent = "In review";
    el("message").textContent =
      (last
        ? "After " +
          last.before.split(" ")[5] +
          (last.color === "w" ? ". " : "… ") +
          last.san
        : "Starting position") +
      " · " +
      colorName(position.turn()) +
      " to move";
  }
  for (const id of ["first", "prev"]) el(id).disabled = locked || !log.length;
  for (const id of ["next", "latest"]) el(id).disabled = !review;
  const moves = el("moves");
  moves.replaceChildren();
  for (let i = 0; i < full.length;) {
    const line = document.createElement("div");
    const num = document.createElement("span");
    const black=full[i].color==="b";
    num.textContent = full[i].before.split(" ")[5]+(black?"…":".");
    line.append(num);
    const next=Math.min(full.length,i+(black?1:2));
    for (let j = i; j < next; j++) {
      const button = document.createElement("button");
      button.textContent = full[j].san;
      button.disabled = locked;
      button.setAttribute("aria-current", String(j + 1 === log.length));
      button.onclick = () => visit(j + 1);
      line.append(button);
    }
    moves.append(line);
    i=next;
  }
  if (!full.length) moves.textContent = "No moves yet";
  const active = moves.querySelector('[aria-current="true"]');
  moves.scrollTop = active
    ? active.getBoundingClientRect().top -
      moves.getBoundingClientRect().top -
      moves.clientHeight / 2
    : 0;
  el("undo").disabled =
    !!clock ||
    !!review ||
    resigned ||
    full.length <= startPly + ((full[startPly]?.color??game.turn())===side ? 0 : 1);
  el("export").disabled = !full.length && !resigned && !flag;
  el("resign").disabled = !!review || Boolean(end);
  refreshOpening(log);
  save(full.map(move=>move.lan));
}
const squareCell = (s) => board.querySelector('[data-square="' + s + '"]');
function travel(from, to) {
  const start = squareCell(from),
    dest = squareCell(to),
    img = dest.querySelector("img:not(.takenGhost)");
  if (!img) return;
  dest.style.zIndex = 3;
  const dx = start.offsetLeft - dest.offsetLeft,
    dy = start.offsetTop - dest.offsetTop;
  const motion = img.animate(
    [
      { transform: "translate(" + dx + "px," + dy + "px)" },
      { transform: "translate(" + dx*.4 + "px," + (dy*.4-img.clientHeight*.025) + "px) scale(1.018)", offset:.6 },
      { transform: "translate(0,0)" },
    ],
    { duration: Math.min(245,135+Math.hypot(dx,dy)*.29)*100/prefs.speed, easing: "cubic-bezier(.24,.62,.29,1)" },
  );
  motion.onfinish = () => (dest.style.zIndex = "");
}
function select(square) {
  board
    .querySelectorAll(".chosen,.target")
    .forEach((cell) => cell.classList.remove("chosen", "target", "capture"));
  selected = square;
  if (!square) return;
  squareCell(square).classList.add("chosen");
  if (planning()) {
    const map = preview(game, queue);
    for (const cell of board.querySelectorAll(".cell"))
      if (possible(map, square, cell.dataset.square, side))
        cell.classList.add("target");
    return;
  }
  for (const move of game.moves({ square, verbose: true })) {
    const cell = squareCell(move.to);
    cell.classList.add("target");
    if (move.captured) cell.classList.add("capture");
  }
}
function showEnd() {
  const result = conclusion();
  if (!result) return;
  el("confirm").close();
  const dialog = el("over");
  dialog.querySelector("h2").textContent = result[0];
  dialog.querySelector("p").textContent = result[1];
  el("endReview").hidden = game.history().length <= startPly;
  const won=result[0]==="You win!";
  dialog.classList.toggle("crowned",won);
  dialog.dataset.outcome=won?"win":result[0]==="Draw"?"draw":"loss";
  el("jonEnd").textContent=prefs.dialogue?(won?"Jonathan — Well played. I yield the field.":result[0]==="Draw"?"Jonathan — An even field. Shall we try again?":"Jonathan — Shall we study the turning point?"):"";
  dialog.showModal();
  chime(won?"crown":result[0]==="Draw"?"draw":"loss");
  if(won&&prefs.flourish&&!quiet()){
    for(let i=0;i<18;i++){
      const star=document.createElement("span");
      star.className="laurel"; star.textContent=i%2?"✦":"✧";star.setAttribute("aria-hidden","true");
      star.style.left=(4+i*5.3)+"%";dialog.append(star);
      const fall=star.animate([{opacity:0},{opacity:1,offset:.16},{opacity:0,transform:"translateY(180px) rotate(135deg)"}],{duration:1250,delay:(7*i%17)*34});
      fall.onfinish=()=>star.remove();
    }
  }
  worker?.terminate();worker=null;
  engine?.close();
  engine = null;
  el("learning").textContent = "";

  tagClock();
  player().style = observeStyle(player().style, game, side, startPly);
  const winColor =
    flag ||
    (resigned ? (side === "w" ? "b" : "w") : game.turn() === "w" ? "b" : "w");
  const archivedAt=archiveGame(game, {
    mode: level === "elo" ? "Jonathan " + ratingLabel(rating) : level,
    side,
    versusBot: true,
    opening: current?.matches?.[0]?.name || "",
    result:
      flag === "draw" || (!flag && !resigned && !game.isCheckmate())
        ? "1/2-1/2"
        : winColor === "w"
          ? "1-0"
          : "0-1",
  });
  learnFinished(remember, game, side, startPly, current?.ply || 0, archivedAt);
}
function commit(move, animate = true) {
  selected = null;
  if (done() || timeout()) return;
  if (!stopClock(clock, game.turn(), true)) {
    clock.at = Date.now();
    timeout();
    return;
  }
  resetDrag();
  const played = game.move(move);
  if (clock && !done()) clock.at = Date.now();
  if (done()) queue.length = 0;
  if (played.color !== side && queue.length) {
    const reply = consume(game, queue);
    if (reply) {
      if (clock) clock.at = Date.now() - 100;
      return commit(reply, false);
    }
    engineNote = "Premove cancelled · choose another move";
  }
  render(animate ? played : null);
  chime(game.inCheck() ? 750 : played.promotion ? 840 : played.captured ? 260 : played.isKingsideCastle() || played.isQueensideCastle() ? 580 : 490);
  if (done()) {
    showEnd();
    return;
  }
  respond();
}
const probeTable = tableClient();
let onlineEndings = false, duelProbe;
let watchdog;
function cancelBot() {
  clearTimeout(watchdog);
  el("thinking").hidden=true;
  duelProbe?.abort();
  duelProbe = null;
  queue.length = 0;
  resetDrag();
  review = null;
  clearHint();
  request++;
  pending = false;
  failed = false;
  for (const h of helpers) h.terminate();
  helpers = [];
  worker?.terminate();
  worker = null;
  engine?.close();
  engine = null;
  engineNote = "";
}
async function respond(retry=false) {
  if (!playing() || ourTurn() || done() || pending) return;
  pending = true;
  const id = ++request,
    start = performance.now();
  function fail() {
    if (id !== request) return;
    cancelBot();
    failed = true;
    render();
  }
  const tb=level!=="elo" && level!=="gentle" && await localTable(game);
  if(id!==request)return;
  if(tb){pending=false;engineNote="Offline Syzygy · "+tb.label;commit(tb.uci);return}
  const exact = level !== "elo" && level !== "gentle" && endingMove(game);
  if (exact) {
    engineNote =
      "Tablebase · " +
      (exact.winner
        ? exact.plies +
          (exact.pawn ? " plies to pawn advance" : " plies to mate")
        : "draw");
    setTimeout(() => {
      if (id === request) {
        pending = false;
        commit(exact.move);
      }
    }, 250);
    return;
  }
  if (onlineEndings && !clock && ["tree","adaptive","deep"].includes(level)) {
    const controller = duelProbe = new AbortController();
    const result = await probeDuel(game,probeTable,controller);
    if (id !== request) return;
    duelProbe = null;
    if (result) {
      pending = false;
      engineNote = "Syzygy · " + result.label;
      commit(result.move);
      return;
    }
  }
  const preferred = lessons.lookup(game);
  if (level === "elo") {
    try {
      el("message").textContent = "Jonathan · " + ratingLabel(rating);
      const policy = await strengthModel(database.rows());
      if (id !== request) return;
      if (!engine && !(Number(rating) < 1320)) {
        engine = new LocalEngine(rating !== "max" || !!window.gambitFiles);
        try {
          await engine.init();
        } catch (e) {
          if (id !== request) return;
          if (engine.options.lite) throw e;
          engine.close();
          engine = new LocalEngine(true);
          await engine.init();
        }
      }
      if (id !== request) return;
      const move = await jonathanMove(game, policy, preferred, rating, engine);
      if (id !== request) return;
      setTimeout(
        () => {
          if (id !== request) return;
          pending = false;
          engineNote = "Jonathan · " + ratingLabel(rating);
          commit(move);
        },
        Math.max(0, 550 - (performance.now() - start)),
      );
    } catch (e) {
      if (id === request) fail();
    }
    return;
  }
  if (level === "deep") {
    for (const lite of window.gambitFiles || engine?.options.lite
      ? [true]
      : [false, true]) {
      try {
        if (!engine) {
          engine = new LocalEngine(lite);
          el("message").textContent = lite
            ? "Loading Stockfish Lite…"
            : "Loading Stockfish 19…";
          await engine.init();
        }
        if (id !== request) return;
        const name = lite
          ? "Stockfish Lite"
          : "Stockfish · " +
            engine.options.threads +
            " CPU thread" +
            (engine.options.threads > 1 ? "s" : "");
        let result = await engine.search(game, {
          ms: clock
            ? Math.max(
                50,
                Math.min(
                  budget || 3000,
                  Math.floor(
                    remaining(clock, game.turn(), game.turn()) / 28 +
                      clock.inc * 0.55,
                  ),
                ),
              )
            : budget || 3000,
          preferred,
          progress(depth) {
            if (id === request)
              el("message").textContent = name + " · depth " + depth;
          },
        });
        if (id !== request) return;
        if (
          !clock &&
          budget === 0 &&
          result.changes >= 2 &&
          result.score?.type !== "mate"
        ) {
          el("message").textContent = "Checking a close decision…";
          const extra = await engine.search(game, {
            ms: 7000,
            preferred: result.move,
            progress(depth) {
              if (id === request)
                el("message").textContent = name + " · deeper search " + depth;
            },
          });
          if (id !== request) return;
          result = extra;
        }
        if (lessons.learn(game, result)) saveLessons();
        engineNote = name + (result.depth ? " · depth " + result.depth : "");
        pending = false;
        offline = false;
        commit(result.move);
        return;
      } catch (err) {
        if (id !== request) return;
        console.warn("Local engine", err.message);
        engine?.close();
        engine = null;
      }
    }
    engineNote = "Stockfish unavailable · local policy";
    el("message").textContent = engineNote;
  }
  try {
    worker ??= new EngineWorker();
    worker.onerror = (event) => {
      console.error(event.message);
      fail();
    };
    const selectedNet = level==="tree" || level==="adaptive" ? currentNet() : undefined;
    const childScores = selectedNet?.search799 && !clock ? await childTables(game,localTable) : undefined;
    if(id!==request) return;
    const available = clock ? remaining(clock, game.turn(), game.turn()) : null;
    const playedMoves = game.history({verbose:true});
    const legalMoves = game.moves({verbose:!!(selectedNet?.search7910 || (selectedNet?.search799 && clock))});
    const normalLimit = searchBudget(
      available,
      clock?.inc || 0,
      legalMoves.length,
      game.inCheck(),
      playedMoves.length,
    );
    const custom=prefs.think || (prefs.power==="Performance"?Math.round(normalLimit*1.5):prefs.power==="Battery"?Math.min(600,normalLimit):normalLimit);
    let limit = selectedNet && !clock ? custom : selectedNet?.search799 && clock
      ? clockLimit(normalLimit,legalMoves,playedMoves.at(-1),game.inCheck())
      : normalLimit;
    if(selectedNet?.search85 && clock){
      const spare=Math.max(10,available-100);
      const sharp=game.inCheck()||legalMoves.filter(m=>m.captured||m.promotion).length>=3;
      limit=Math.max(10,Math.floor(Math.min(spare,limit*(sharp && available>5000?1.15:available<1800?.67:1))));
    }
    const cap = retry ? 1 : workerCount(level, limit, navigator.hardwareConcurrency, prefs);
    const threads = selectedNet?.search7910 ? allocate(cap,legalMoves,game.inCheck()) : cap;
    const preferences = selectedNet?.search7910 && !game.getHeaders().FEN ?
      openingPreferences(rows, player().archive, playedMoves.map(m=>m.san), legalMoves, game.turn(),selectedNet.search85) : undefined;
    const searchStarted=performance.now();
    const results = [];
    let primaryFinished = false, doneSearch = false,
      timer;
    const finishSearch = () => {
      if (doneSearch || id !== request || !results.length) return;
      doneSearch = true;
      clearTimeout(timer);
      if (!primaryFinished) {
        worker?.terminate();
        worker = null;
      }
      for (const h of helpers) h.terminate();
      helpers = [];
      receive({ data: combine(results) });
    };
    const receive = async ({ data }) => {
      if (data.id !== id || request !== id) return;
      clearTimeout(watchdog);
      if (data.error || !data.move) {
        console.error(data.error);
        fail();
        return;
      }
      if(payload.net)el("searchMonitor").textContent=monitor(data,performance.now()-searchStarted);
      if (level === "tree" || payload.net?.dual70)
        engineNote =
          "MCTS · " +
          data.visits +
          " simulations · " +
          (data.reused ? data.reused + " reused · " : "") +
          (data.simd ? "SIMD · " : "") +
          (data.depth ? "search depth " + data.depth + " · " : "") +
          (data.consultations ? data.consultations + " dual evaluations · " : "") +
          (data.workers || 1) +
          (data.workers > 1 ? " workers" : " worker") +
          (data.gpu ? " · WebGPU" : "");
      if (level === "classic" || (level === "adaptive" && !payload.net?.dual70)) {
        try {
          if (!engine) {
            engine = new LocalEngine(true);
            await engine.init();
          }
          if (id !== request) return;
          const best = await engine.search(game, {
            nodes: 18000,
            preferred: data.move,
          });
          if (id !== request) return;
          remember(game, best);
          if (best.move !== data.move) {
            const candidate = await engine.search(game, {
              nodes: 12000,
              candidates: [data.move],
            });
            if (id !== request) return;
            if (shouldOverride(best.score, candidate.score))
              data.move = best.move;
          }
          engineNote =
            level === "adaptive"
              ? "Adaptive · tactics checked"
              : "Neural policy · tactics checked";
        } catch {
          if (id !== request) return;
          engine?.close();
          engine = null;
          engineNote = "Tactical check unavailable · neural policy";
        }
      }
      if (data.mateIn === 2) engineNote = "MCTS \u00b7 forced mate in two";
      const correction = level === "tree" && !payload.net?.dual70 && !data.mate && lessons.correction(game, data.refuted);
      if (correction) {
        data.move = correction;
        engineNote = "MCTS · recalled a Stockfish correction";
      }
      setTimeout(
        () => {
          if (id !== request) return;
          pending = false;
          if(selectedNet) live.textContent=(live.textContent==="Searching…"?"":live.textContent+" · ")+"Played "+data.move+" · "+data.visits+" simulations";
          offline = data.offline;
          if(payload.net?.search7910 && data.depth && lessons.review(game,data.move,reviewPhase(game.fen()))){
            saveLessons();
            countLessons();
          }
          commit(data.move);
        },
        Math.max(
          0,
          Math.min(550, (available ?? 10000) * 0.08) -
            (performance.now() - start),
        ),
      );
    };
    const payload = {
      ort: !window.gambitFiles && location.protocol !== "file:" ? asset("./ort/") : undefined,
      ponder: level === "tree" && !clock && prefs.power !== "Battery" &&
        !document.hidden && currentNet.ponder(),
      live: !!selectedNet,
      simulations:prefs.simulations,
      cache:prefs.power==="Battery"?512:prefs.cache,
      gpu: !retry && prefs.gpu !== false && prefs.power !== 'Battery',
      budget: limit,
      id,
      level,
      startFen:game.getHeaders().FEN,
      moves: playedMoves.map(m=>m.lan),
      net: selectedNet,
      preferences,
      hints:selectedNet?.search7910 ? sharedHints(threads) : undefined,
      childScores,
      style: level === "adaptive" ? player().style : undefined,
      personality: currentNet.personality(),
      preferred,
      corrected: lessons.records.get(
        game.fen().split(" ").slice(0, 5).join(" "),
      )?.correction,
      profile: database.forWorker(worker),
      examples: selectedNet?.search7910 ? lessons.scheduledExamples() : lessons.curriculum(),
      url: asset("./policy.bin"),
    };
    const collect = ({ data }) => {
      if (id !== request || data.id !== id || doneSearch) return;
      if (data.error || !data.counts) {
        if (!results.length) receive({ data });
        else finishSearch();
        return;
      }
      results.push(data);
      if (results.length >= threads) finishSearch();
      else timer ??= setTimeout(finishSearch, 120);
    };
    const live=el("liveLine");
    el("thinking").hidden=!selectedNet;
    live.textContent=retry?"Retrying on CPU…":"Searching…";
    worker.onmessage = event => {
      if(id!==request || event.data.id!==id || doneSearch)return;
      if(event.data.info){
        live.textContent=describeSearch(game.fen(),event.data.info);
        return;
      }
      if(threads===1)return receive(event);
      if (event.data.id === id) primaryFinished = true;
      collect(event);
    };
    watchdog=setTimeout(()=>{
      if(id!==request || doneSearch || !pending)return;
      if(results.length)return finishSearch();
      if(retry)return fail();
      cancelBot();
      respond(true);
    },limit+10000);
    worker.postMessage(payload);
    for (let i = 1; i < threads; i++) {
      try {
        const h = new EngineWorker();
        helpers.push(h);
        h.onmessage = (e) => {
          if (e.data.counts) collect(e);
        };
        h.onerror = () => {};
        h.postMessage({
          ...payload,
          branch: i,
          profile: database.forWorker(h),
        });
      } catch {
        break;
      }
    }
  } catch {
    fail();
  }
}
function activate(square, animate = true) {
  if (planning()) {
    const map = preview(game, queue);
    if (
      selected &&
      possible(map, selected, square, side) &&
      queue.length < 10
    ) {
      const piece = map.get(selected).type;
      queue.push({
        from: selected,
        to: square,
        piece,
        promotion: piece === "p" && "18".includes(square[1]) ? "q" : undefined,
      });
      selected = null;
      chime(360);
      render();
    } else if (map.get(square)?.color === side && selected !== square)
      select(square);
    else clearQueue();
    return;
  }
  if (!ourTurn()) return;
  if (selected && squareCell(square).classList.contains("target")) {
    const from = selected;
    if (game.get(from).type === "p" && "18".includes(square[1])) {
      const options = el("promotions");
      options.replaceChildren();
      for (const type of "qrbn") {
        const option = document.createElement("button");
        option.append(sprite({ color: side, type }));
        option.setAttribute("aria-label", pieces[type]);
        option.onclick = () => {
          el("promotion").close();
          commit({ from, to: square, promotion: type });
        };
        options.append(option);
      }
      el("promotion").showModal();
      return;
    }
    commit({ from, to: square }, animate);
  } else
    select(
      game.get(square)?.color === side && selected !== square ? square : null,
    );
}
board.onpointerdown = (e) => {
  if ((!ourTurn() && !planning()) || e.button !== 0 || !e.isPrimary) return;
  const cell = e.target.closest(".cell");
  if (!cell) return;
  const square = cell.dataset.square;
  board.setPointerCapture(e.pointerId);
  drag = {
    id: e.pointerId,
    cell,
    square,
    x: e.clientX,
    y: e.clientY,
    active: false,
    img: cell.querySelector("img"),
  };
};
board.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId || drag.cell.dataset.own !== "true")
    return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (!drag.active && Math.hypot(dx, dy) < 6) return;
  if (!drag.active) {
    select(drag.square);
    drag.active = true;
  }
  drag.cell.style.zIndex = 5;
  drag.img.style.transform = "translate(" + dx + "px," + dy + "px) scale(1.1)";
};
function resetDrag() {
  if (drag?.img) drag.img.style.transform = "";
  if (drag) drag.cell.style.zIndex = "";
  drag = null;
}
board.onpointercancel = resetDrag;
board.onpointerup = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const target = document
    .elementFromPoint(e.clientX, e.clientY)
    ?.closest(".cell")?.dataset.square;
  const { active, square } = drag;
  resetDrag();
  if (target && (!active || target !== square)) activate(target, !active);
};
board.onclick = (e) => {
  if (e.detail === 0 && e.target.closest(".cell"))
    activate(e.target.closest(".cell").dataset.square);
};
board.onkeydown = (e) => {
  if (e.key === "Escape") {
    select(null);
    return;
  }
  const offset = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 }[
    e.key
  ];
  if (!offset) return;
  e.preventDefault();
  const index = [...board.children].indexOf(e.target);
  const next = board.children[index + offset];
  if (
    !next ||
    (Math.abs(offset) === 1 &&
      Math.floor(index / 8) !== Math.floor((index + offset) / 8))
  )
    return;
  board.querySelector('[tabindex="0"]').tabIndex = -1;
  next.tabIndex = 0;
  next.focus();
};
function showBoard() {
  enableAudio();
  el("landing").hidden = true;
  el("match").hidden = false;
  started = true;
  if (clock && !done()) clock.at = Date.now();
  landingLabel();
  render();
  if (!timeout()) respond();
}
function setup(entry = null) {
  practice = entry?.game ? entry : null;
  el("chooseSide").hidden = !!practice?.side;
  el("practiceName").hidden = !practice;
  el("practiceName").textContent = practice
    ? practice.custom ? practice.name : practice.eco +
      " · " +
      practice.name +
      " — You play " +
      colorName(practice.side) +
      "." +
      (practice.mate ? " This line ends in mate. Play the final move." : "")
    : "";
  el("options").querySelector(".cta").textContent = practice
    ? practice.custom?"Begin the duel":"Auto-play opening"
    : "Begin the duel";
  el("replace").hidden = !(started && !done() && game.history().length > 0);

  el("duelTable").checked = false;
  el("options").elements.level.value = level;
  el("budget").value = String(budget);
  el("duelRating").value = rating;
  updateOptions();
  el("setup").showModal();
}
strengthOptions(el("duelRating"), rating);
function updateOptions() {
  const selectedLevel = el("options").elements.level.value;
  el("levelinfo").textContent =
    levels[selectedLevel] +
    (selectedLevel === "adaptive" ? " " + styleLabel(player().style) : "");
  const pic=portrait(false,true,false,selectedLevel)||sprite({type:"n",color:"b"});
  el("rivalPortrait").replaceChildren(pic);
  el("rivalMode").textContent=el("options").querySelector('input[name="level"]:checked').parentNode.textContent.trim();
  el("rivalNote").textContent=el("levelinfo").textContent;
  el("duelRecord").textContent=player().played?player().wins+" wins in "+player().played+" duels":"Your first duel";
  el("duelTableField").hidden = !!clockPick.value || !["tree","adaptive","deep"].includes(selectedLevel);
  el("timeHelp").hidden = !clockPick.value;
  el("deepBudget").hidden = selectedLevel !== "deep";
  el("ratingField").hidden = selectedLevel !== "elo";
}
el("options").onchange = updateOptions;
el("options").onsubmit = (e) => {
  e.preventDefault();
  const data = new FormData(e.target);
  cancelBot();
  el("setup").close();
  el("searchMonitor").textContent="";
  game = practice?.game ?? new Chess();
  startPly = practice?.startPly ?? 0;
  side = practice?.side ?? data.get("side");
  if (side === "random") side = Math.random() < 0.5 ? "w" : "b";
  level = data.get("level");
  onlineEndings = !el("duelTableField").hidden && el("duelTable").checked;
  flag = null;
  clock = startClock(clockPick.value);
  storage.write("clock", clockPick.value);
  rating = el("duelRating").value;
  budget = Number(data.get("budget"));
  storage.write("budget", budget);
  flipped = side === "b";
  resigned = false;
  offline = false;
  selected = null;
  showBoard();
  chime(630);
};
el("home").onclick = () => {
  if (playing() && clock && !done()) {
    if (timeout()) return;
    stopClock(clock, game.turn());
    save();
  }
  cancelBot();
  resetDrag();
  selected = null;
  el("landing").hidden = false;
  el("match").hidden = true;
  currentNet.foreground(false);
  landingLabel();
};
el("play").onclick = () => (started && !done() ? showBoard() : setup());
el("navplay").onclick = () => (playing() ? setup() : el("play").click());
el("lastDuel").onclick = () => showBoard();
el("new").onclick = setup;
el("reverseDuel").onclick = () => {
  const opposite=side==="w"?"b":"w";
  const copy=replay(history().slice(0,startPly),Chess,game.getHeaders().FEN);
  el("over").close();
  setup({game:copy,side:opposite,startPly,custom:true,name:"Same opening · You play "+colorName(opposite)});
};
el("again").onclick = () => {
  el("over").close();
  setup();
};
el("flip").onclick = () => {
  flipped = !flipped;
  selected = null;
  render();
};
el("undo").onclick = () => {
  cancelBot();
  selected = null;
  game.undo();
  if (game.turn() !== side) game.undo();
  render();
  chime(340);
};
el("resign").onclick = () => el("confirm").showModal();
el("giveup").onclick = () => {
  el("confirm").close();
  if (done()) return;
  cancelBot();
  if (timeout()) return;
  stopClock(clock, game.turn());
  resigned = true;
  selected = null;
  render();
  showEnd();
};
el("export").onclick = () => {
  tagClock();
  const whiteWon = resigned ? side === "b" : game.turn() === "b";
  const result = !done()
    ? "*"
    : flag
      ? flag === "draw"
        ? "1/2-1/2"
        : flag === "w"
          ? "1-0"
          : "0-1"
      : resigned || game.isCheckmate()
        ? whiteWon
          ? "1-0"
          : "0-1"
        : "1/2-1/2";
  game.setHeader("White", side === "w" ? "Player" : "Jonathan");
  game.setHeader("Black", side === "b" ? "Player" : "Jonathan");
  game.setHeader("Event", "Gambit");
  game.setHeader("Result", result);
  game.removeHeader("ECO");
  game.removeHeader("Opening");
  const match = book && identify(game, book);
  if (match) {
    game.setHeader("ECO", match.matches[0].eco);
    game.setHeader("Opening", match.matches[0].name);
  }
  const url = URL.createObjectURL(
    new Blob([game.pgn()], { type: "application/x-chess-pgn" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "gambit.pgn";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

let trainer;
function countLessons() {
  el("memoryCount").textContent =
    lessons.records.size +
    " / 2,048 positions · " + lessons.recurring() + " repeated corrections · " + lessons.costly() + " mate or 300+ cp errors · " +
    (saved ? "on this device" : "session only") +
    (lessons.progress() ? " · Review matches · "+lessons.progress() : "");
  el("forget").disabled = el("backup").disabled =
    !!trainer || !lessons.records.size;
  el("restore").disabled = !!trainer;
  el("databaseTab").disabled = !!trainer;
  el("trainArena").disabled = !!trainer || pending;
}
function stopTraining(message) {
  trainer?.close();
  trainer = null;
  el("startTrain").textContent = "Start self-play";
  el("origin").disabled = el("rounds").disabled = false;
  el("trainStatus").textContent = message;
  countLessons();
}
el("train").onclick = () => {
  clearHint();
  const active = started && (!!review || !done());
  el("origin").querySelector('[value="current"]').textContent = review
    ? "Reviewed position"
    : "Current game";
  el("origin").querySelector('[value="current"]').disabled = !active;
  el("origin").value = active ? "current" : rows.length ? "random" : "initial";
  el("trainingLine").textContent = "";
  el("progress").value = 0;
  el("forget").textContent = "Clear learned moves";
  el("startTrain").disabled = pending;
  el("trainStatus").textContent = pending
    ? "Reopen Train after Jonathan moves."
    : "Up to 100 half-moves. Close to stop.";
  countLessons();
  el("rounds").onchange = () => {
    if (!pending)
      el("trainStatus").textContent =
        el("rounds").value === "1"
          ? "Up to 100 half-moves. Close to stop."
          : "New opening after each game. Uses your CPU until complete or closed.";
  };
  el("rounds").onchange();
  el("training").showModal();
};
el("training").onclose = () => {
  database.stop();
  stopTraining("Stopped");
};
el("forget").onclick = () => {
  if (el("forget").textContent !== "Confirm clear") {
    el("forget").textContent = "Confirm clear";
    return;
  }
  forgetPending();
  lessons.records.clear();
  saveLessons();
  el("forget").textContent = "Clear learned moves";
  countLessons();
};
el("startTrain").onclick = async () => {
  if (trainer) return stopTraining("Self-play stopped. Learned moves kept.");
  const origin = el("origin").value;
  const rounds = Number(el("rounds").value);
  const row =
    origin === "random" && rows.length
      ? rows[Math.floor(Math.random() * rows.length)]
      : null;
  let sample = row
    ? openingGame(row.pgn).game
    : origin === "current"
      ? replay(displayed().history(),Chess,displayed().getHeaders().FEN)
      : new Chess();
  const session = (trainer = new LocalEngine(true));
  el("forget").textContent = "Clear learned moves";
  el("startTrain").textContent = "Stop self-play";
  el("origin").disabled = el("rounds").disabled = true;
  el("progress").value = 0;
  el("trainingLine").textContent =
    row?.name ||
    (origin === "current"
      ? review
        ? "Reviewed position"
        : "Current game"
      : "Starting position");
  el("trainStatus").textContent = "Preparing Stockfish Lite…";
  countLessons();
  try {
    await session.init();
    let learned = 0;
    const pool = rows.slice();
    for (
      let round = 1;
      trainer === session && (!rounds || round <= rounds);
      round++
    ) {
      const counter = "Game " + round + (rounds ? " of " + rounds : "");
      if (round > 1) {
        if (!pool.length) pool.push(...rows);
        const opening = pool.splice(
          Math.floor(Math.random() * pool.length),
          1,
        )[0];
        sample = opening ? openingGame(opening.pgn).game : new Chess();
        el("trainingLine").textContent = opening?.name || "Starting position";
        el("progress").value = 0;
      }
      for (let i = 1; i <= 100 && !sample.isGameOver(); i++) {
        if (trainer !== session) return;
        const tb=await localTable(sample);
        if(trainer!==session)return;
        const result = tb?{move:tb.uci,depth:99,nodes:0,full:true}:await session.search(sample, {
          nodes: 8000,
          preferred: lessons.lookup(sample),
        });
        if (trainer !== session) return;
        if (lessons.learn(sample, result)) {
          learned++;
          saveLessons();
          countLessons();
        }
        const played = sample.move(result.move);
        el("progress").value = i;
        el("trainStatus").textContent =
          counter +
          " · " +
          i +
          "/100 · " +
          colorName(played.color) +
          " played " +
          played.san +
          " · " +
          learned +
          " learned";
      }
      if (trainer === session && (!rounds || round < rounds))
        await new Promise((resolve) => setTimeout(resolve, 350));
    }
    if (trainer === session)
      stopTraining(
        (rounds > 1
          ? rounds + " games complete"
          : sample.isCheckmate()
            ? "Checkmate"
            : sample.isDraw()
              ? "Draw"
              : "Session complete") +
          " · " +
          learned +
          " new or improved moves",
      );
  } catch (error) {
    if (trainer === session)
      stopTraining("Training interrupted. " + error.message);
  }
};

// Review uses a separate board, preserving the actual game and PGN.
function visit(ply) {
  if (pending) return;
  const moves = history();
  if (ply < 0 || ply > moves.length) return;
  review = ply === moves.length ? null : replay(moves.slice(0, ply),Chess,game.getHeaders().FEN);
  resetDrag();
  selected = null;
  render();
}
el("first").onclick = () => visit(0);
el("prev").onclick = () => visit(displayed().history().length - 1);
el("next").onclick = () => visit(displayed().history().length + 1);
el("latest").onclick = el("live").onclick = () => visit(history().length);

function clearHint() {
  counselor?.close();
  counselor = null;
  board.querySelector(".route")?.remove();
  el("advice").hidden = true;
  el("hint").disabled =
    pending || displayed().isGameOver() || (!review && done());
}
function drawRoute(move) {
  const xy = (square) => {
    const col = "abcdefgh".indexOf(square[0]),
      row = 8 - Number(square[1]);
    return [flipped ? 7 - col : col, flipped ? 7 - row : row].map(
      (i) => 10 * i + 5,
    );
  };
  const [x, y] = xy(move.slice(0, 2)),
    [toX, toY] = xy(move.slice(2, 4));
  const angle = (Math.atan2(toY - y, toX - x) * 180) / Math.PI;
  const distance = Math.hypot(toX - x, toY - y);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 80 80");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("route");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute(
    "transform",
    "translate(" + x + " " + y + ") rotate(" + angle + ")",
  );
  path.setAttribute(
    "d",
    "M2 -0.84 H" +
      (distance - 4) +
      " V-2.7 L" +
      distance +
      " 0 l-4 2.7 V0.84 H2 Z",
  );
  path.setAttribute("fill", "#215850");
  path.setAttribute("opacity", "0.9");
  svg.append(path);
  board.append(svg);
}
function showLine(move, line, prefix) {
  const detail = el("advice");
  const title = document.createElement("strong");
  title.textContent = prefix + " ";
  detail.replaceChildren(title, line.join("  "));
  detail.hidden = false;
  drawRoute(move);
}
function remember(board, result) {
  if (lessons.learn(board, result)) {
    const row=lessons.records.get(board.fen().split(" ").slice(0,5).join(" "));
    if(row?.correction && !row.phase)row.phase=reviewPhase(board.fen());
    saveLessons();
    return true;
  }
  return false;
}
el("hint").onclick = async () => {
  if (pending) return;
  clearHint();
  const pos = displayed();
  const exact = endingMove(pos);
  if (exact) {
    showLine(
      exact.move,
      [exact.san],
      "Tablebase · " +
        (exact.winner
          ? exact.plies +
            (exact.pawn ? " plies to pawn advance" : " plies to mate")
          : "draw"),
    );
    return;
  }
  const session = (counselor = new LocalEngine(true));
  el("hint").disabled = true;
  el("advice").hidden = false;
  el("advice").textContent = "Considering the position…";
  try {
    await session.init();
    if (counselor !== session) return;
    const result = await session.search(pos, {
      ms: 750,
      preferred: lessons.lookup(pos),
    });
    if (counselor !== session) return;
    remember(pos, result);
    showLine(result.move, variation(pos, result.variation).slice(0, 4), "Try");
  } catch {
    if (counselor === session)
      el("advice").textContent = "Could not load Stockfish Lite. Try again.";
  } finally {
    if (counselor === session) {
      session.close();
      counselor = null;
      el("hint").disabled = false;
    }
  }
};
el("endReview").onclick = el("analyze").onclick = () => {
  if (pending) return;
  el("over").close();
  clearHint();
  el("hint").disabled = done();
  showReport(
    game,
    side,
    startPly,
    (i, before, played, row) => {
      visit(i);
      showLine(
        before.move,
        before.line.slice(0, 4),
        played.san + " · " + row.verdict + " · Best",
      );
    },
    remember,
    current?.ply || 0,
  );
};

el("backup").onclick = () => {
  const data = JSON.stringify({
    format: "gambit-lessons-v1",
    examples: lessons.list(),
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([data], { type: "application/json" }),
  );
  link.download = "Jonathan-lessons.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
};
el("restore").onclick = () => el("lessonFile").click();
el("lessonFile").onchange = async (event) => {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file || trainer) return;
  el("restore").disabled =
    el("startTrain").disabled =
    el("forget").disabled =
      true;
  el("trainStatus").textContent = "Checking moves…";
  try {
    if (file.size > 1024 * 1024) throw Error("File too large");
    const checked = await importLessons(JSON.parse(await file.text()), Chess);
    if (!el("training").open || trainer) return;
    let count = 0;
    for (const entry of checked.list()) if (lessons.accept(entry)) count++;
    saveLessons();
    el("trainStatus").textContent = count + " new or improved moves restored.";
  } catch {
    el("trainStatus").textContent =
      "Invalid backup. Your learned moves are unchanged.";
  } finally {
    countLessons();
    el("startTrain").disabled = pending || !!trainer;
  }
};

el("pgnFile").onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 150000) {
    el("pgnError").textContent = "Choose one game under 150 KB.";
    return;
  }
  el("pgnText").value = await file.text();
  el("pgnError").textContent = "";
};
el("loadPgn").onclick = () => {
  try {
    importGame(el("pgnText").value, (g) =>
      book ? identify(g, book)?.ply || 0 : 0,
    );
    el("pgnError").textContent = "";
  } catch (error) {
    el("pgnError").textContent =
      "Check the game. " + error.message.slice(0, 110);
  }
};
el("credits").onclick = async () => {
  const a = document.createElement("a");
  a.download = "Gambit-licenses.txt";
  a.href = window.gambitFiles
    ? URL.createObjectURL(
        new Blob([el("licenses").textContent], { type: "text/plain" }),
      )
    : asset("./notices.txt");
  a.click();
  if (window.gambitFiles) setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
learnFinished(remember);

const reviewSaved = (text) =>
  importGame(text, (board) => (book ? identify(board, book)?.ply || 0 : 0));
vault(() => pending || !!trainer || database.active() || currentNet.busy());
setupStudio({storage,currentNet,sprite,reviewSaved,EngineWorker,asset,prefs,
  playPosition(board){
    setup({game:board,startPly:0,custom:true,name:"Study position · "+colorName(board.turn())+" to move"});
    el("options").elements.level.value="tree";
    el("options").elements.side.value=board.turn();
    updateOptions();
  }
});
setupFriends(reviewSaved);
setupArena({
  EngineWorker, currentNet,
  database,
  lessons,
  remember,
  reviewSaved,
  available: () => !pending && !trainer && !database.active() && !currentNet.busy(),
  saved: () => saved,
});
setupKingdom((challenge) => {
  setup();
  el("options").elements.level.value = challenge;
  updateOptions();
}, reviewSaved);

if (
  import.meta.env.PROD &&
  location.protocol !== "file:" &&
  "serviceWorker" in navigator
) {
  navigator.serviceWorker
    .register("./offline.js")
    .then(() => navigator.serviceWorker.ready)
    .then(() => {
      el("installNote").hidden = false;
    })
    .catch(() => {
      /* The portable file still works without service workers. */
    });
}

function focusTraining(id) {
  const target=el(id);
  target.scrollIntoView({block:"center",behavior:reduced.matches?"instant":"smooth"});
}
el("toTree").onclick=()=>{
  el("treePanel").open=true;
  focusTraining("treeChoice");
};
el("toForge").onclick=()=>{el("databaseTab").click();focusTraining("archives")};
el("toCheck").onclick=()=>{el("databaseTab").click();focusTraining("benchmark")};

// Navigate the title menu without interfering with dialogs or board shortcuts.
document.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey ||
      el("landing").hidden || document.querySelector("dialog[open]")) return;
  const items = [...document.querySelectorAll(".invitation button")].filter(b => b.offsetWidth && !b.disabled);
  const i = items.indexOf(document.activeElement);
  if (i < 0 && document.activeElement !== document.body) return;
  const step = {ArrowDown:2,ArrowUp:-2,ArrowLeft:-1,ArrowRight:1}[event.key];
  if (!step || !items.length) return;
  event.preventDefault();
  let next = i + step;
  if (i < 0) next = 0;
  else if (i === 0 && step === 2) next = 1;
  else if (i === 1 && step === -2) next = 0;
  items[(next + items.length) % items.length].focus();
});

startCourt({storage, sound, storageBusy:()=>pending||!!trainer||database.active()||currentNet.busy()||el("arena").open, refresh:()=>{ if(playing())render() },pause:()=>{
  if(!playing()||done()||timeout())return;
  if(clock)stopClock(clock,game.turn());
  cancelBot();selected=null;save();render();
  el("rest").showModal();
},resume:()=>{if(!el("match").hidden)showBoard()}});
