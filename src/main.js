import EngineWorker from "./worker.js?worker&inline";
import { asset } from "./assets.js";
import "./style.css";
import "./scene.js";
import { Chess } from "chess.js";
import {
  createIcons,
  Volume2,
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
} from "lucide";
import { replay } from "./engine.js";
import { identify, indexBook, openingGame } from "./openings.js";

const icons = {
  Volume2,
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
  gentle:
    "Jonathan follows the neural network and takes any immediate checkmate.",
  classic: "Jonathan checks your possible replies before moving.",
  deep: "Jonathan looks up to three half-moves ahead and takes a little longer.",
};
const colorName = (color) => (color === "w" ? "White" : "Black");
function sprite(piece) {
  const img = new Image();
  img.src = asset(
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
    } catch {
      /* Private browsing can disable storage. */
    }
  },
};
let sound = storage.read("sound") !== false,
  audio;
function enableAudio() {
  if (sound && window.AudioContext) {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume();
  }
}
function chime(tone = 480) {
  if (!sound || !audio) return;
  const osc = audio.createOscillator(),
    gain = audio.createGain(),
    t = audio.currentTime;
  osc.type = "triangle";
  osc.frequency.setValueAtTime(tone, t);
  osc.frequency.exponentialRampToValueAtTime(tone * 0.6, t + 0.11);
  gain.gain.setValueAtTime(0.095, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + 0.16);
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
  storage.write("sound", sound);
  soundLabel();
  enableAudio();
  chime();
};
el("full").hidden = !document.fullscreenEnabled;
el("full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen();
document.onfullscreenchange = () => {
  const active = Boolean(document.fullscreenElement);
  el("full").innerHTML =
    '<i data-lucide="' + (active ? "minimize" : "maximize") + '"></i>';
  el("full").setAttribute(
    "aria-label",
    active ? "Exit fullscreen" : "Enter fullscreen",
  );
  createIcons({ icons });
};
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
  level = "classic",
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
let worker;
const history = () => game.history({ verbose: true }).map((m) => m.lan);
const done = () => resigned || game.isGameOver();
const playing = () => !el("match").hidden;
const ourTurn = () => playing() && !done() && game.turn() === side;
function save() {
  storage.write("game", {
    moves: history(),
    side,
    level,
    flipped,
    resigned,
    startPly,
  });
}
const previous = storage.read("game");
if (
  previous &&
  ["w", "b"].includes(previous.side) &&
  Object.hasOwn(levels, previous.level) &&
  Array.isArray(previous.moves)
) {
  try {
    game = replay(previous.moves);
    startPly = previous.startPly || 0;
    side = previous.side;
    level = previous.level;
    flipped = Boolean(previous.flipped);
    resigned = Boolean(previous.resigned);
    started = true;
  } catch {
    game = new Chess();
  }
}
function landingLabel() {
  el("play").querySelector("span").textContent =
    started && !done() ? "Resume game" : "Play now";
  el("navplay").textContent = playing()
    ? "New game"
    : started && !done()
      ? "Resume"
      : "Play";
}
landingLabel();

let book = null,
  rows = [],
  current = null,
  bookError = false;
function refreshOpening() {
  current = book ? identify(game, book) : null;
  const label = el("title"),
    subtitle = document.createElement("small");
  subtitle.textContent = current
    ? current.matches[0].eco +
      " · " +
      (current.ply === game.history().length ? "Opening" : "Last opening")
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
function listOpenings() {
  const words = normalize(el("search").value).split(" ");
  const found = rows.filter((row) => words.every((w) => row.text.includes(w)));
  el("count").textContent = bookError
    ? "Catalogue unavailable. Close and reopen to retry."
    : !book
      ? "Loading…"
      : found.length.toLocaleString("en-US") + " matching lines";
  const results = el("results");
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
      item.append(heading, line, launch);
      results.append(item);
    }
    offset += 40;
  }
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
el("search").oninput = listOpenings;
el("browse").onclick = () => openLibrary();
el("opening").onclick = () =>
  openLibrary(current?.matches[0].name.split(":")[0] || "");

function conclusion() {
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
    : level[0].toUpperCase() + level.slice(1);
  const taken = document.createElement("div");
  taken.className = "taken";
  for (const m of log)
    if (m.captured && m.color === color)
      taken.append(
        sprite({ type: m.captured, color: color === "b" ? "w" : "b" }),
      );
  el(id).replaceChildren(
    sprite({ type: you ? "k" : "n", color }),
    you ? "You" : "Jonathan",
    label,
    taken,
  );
}
function render(move) {
  const log = game.history({ verbose: true }),
    last = log.at(-1);
  const focused = document.activeElement?.dataset.square;
  board.replaceChildren();
  for (let i = 0; i < 64; i++) {
    const row = Math.floor(i / 8),
      col = i % 8;
    const square =
      "abcdefgh"[flipped ? 7 - col : col] + (flipped ? 1 + row : 8 - row);
    const piece = game.get(square);
    const cell = document.createElement("button");
    cell.className = "cell";
    cell.dataset.square = square;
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
      if (piece.type === "k" && piece.color === game.turn() && game.inCheck())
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
  if (move && !reduced.matches) {
    travel(move.from, move.to);
    if (move.isKingsideCastle()) travel("h" + move.to[1], "f" + move.to[1]);
    if (move.isQueensideCastle()) travel("a" + move.to[1], "d" + move.to[1]);
  }
  pieceBar("above", flipped ? "w" : "b", log);
  pieceBar("below", flipped ? "b" : "w", log);
  const end = conclusion();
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
          : colorName(game.turn()) + " to move");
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
  const moves = el("moves");
  moves.replaceChildren();
  for (let i = 0; i < log.length; i += 2) {
    const line = document.createElement("div");
    for (const s of [i / 2 + 1 + ".", log[i].san, log[i + 1]?.san || ""]) {
      const span = document.createElement("span");
      span.textContent = s;
      line.append(span);
    }
    moves.append(line);
  }
  if (!log.length) moves.textContent = "No moves yet";
  moves.scrollTop = moves.scrollHeight;
  el("undo").disabled =
    resigned || log.length <= (startPly || (side === "w" ? 0 : 1));
  el("export").disabled = !log.length && !resigned;
  el("resign").disabled = Boolean(end);
  refreshOpening();
  save();
}
const squareCell = (s) => board.querySelector('[data-square="' + s + '"]');
function travel(from, to) {
  const start = squareCell(from),
    dest = squareCell(to),
    img = dest.querySelector("img");
  if (!img) return;
  dest.style.zIndex = 3;
  const dx = start.offsetLeft - dest.offsetLeft,
    dy = start.offsetTop - dest.offsetTop;
  const motion = img.animate(
    [
      { transform: "translate(" + dx + "px," + dy + "px)" },
      { transform: "translate(0,0)" },
    ],
    { duration: 290, easing: "cubic-bezier(.23,.8,.25,1)" },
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
  dialog.showModal();
}
function commit(move, animate = true) {
  selected = null;
  const played = game.move(move);
  render(animate ? played : null);
  chime(played.captured ? 260 : game.inCheck() ? 750 : 490);
  if (done()) {
    showEnd();
    return;
  }
  respond();
}
function cancelBot() {
  request++;
  pending = false;
  failed = false;
  worker?.terminate();
  worker = null;
}
function respond() {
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
  try {
    worker ??= new EngineWorker();
    worker.onerror = (event) => {
      console.error(event.message);
      fail();
    };
    worker.onmessage = ({ data }) => {
      if (data.id !== id || request !== id) return;
      if (data.error || !data.move) {
        console.error(data.error);
        fail();
        return;
      }
      setTimeout(
        () => {
          if (id !== request) return;
          pending = false;
          offline = data.offline;
          commit(data.move);
        },
        Math.max(0, 550 - (performance.now() - start)),
      );
    };
    worker.postMessage({
      id,
      level,
      moves: history(),
      url: asset("./policy.bin"),
    });
  } catch {
    fail();
  }
}
function activate(square, animate = true) {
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
  if (!ourTurn() || e.button !== 0 || !e.isPrimary) return;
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
  landingLabel();
  render();
  respond();
}
function setup(entry = null) {
  practice = entry?.game ? entry : null;
  el("chooseSide").hidden = !!practice;
  el("practiceName").hidden = !practice;
  el("practiceName").textContent = practice
    ? practice.eco +
      " · " +
      practice.name +
      " — You play " +
      colorName(practice.side) +
      "." +
      (practice.mate ? " This line ends in mate. Play the final move." : "")
    : "";
  el("options").querySelector(".cta").textContent = practice
    ? "Auto-play opening"
    : "Start game";
  el("replace").hidden = !(started && !done() && game.history().length > 0);

  el("options").elements.level.value = level;
  el("levelinfo").textContent = levels[level];
  el("setup").showModal();
}
el("options").onchange = () =>
  (el("levelinfo").textContent = levels[el("options").elements.level.value]);
el("options").onsubmit = (e) => {
  e.preventDefault();
  const data = new FormData(e.target);
  cancelBot();
  el("setup").close();
  game = practice?.game ?? new Chess();
  startPly = practice?.startPly ?? 0;
  side = practice?.side ?? data.get("side");
  if (side === "random") side = Math.random() < 0.5 ? "w" : "b";
  level = data.get("level");
  flipped = side === "b";
  resigned = false;
  offline = false;
  selected = null;
  showBoard();
  chime(630);
};
el("home").onclick = () => {
  cancelBot();
  resetDrag();
  selected = null;
  el("landing").hidden = false;
  el("match").hidden = true;
  landingLabel();
};
el("play").onclick = () => (started && !done() ? showBoard() : setup());
el("navplay").onclick = () => (playing() ? setup() : el("play").click());
el("new").onclick = setup;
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
  resigned = true;
  selected = null;
  render();
  showEnd();
};
el("export").onclick = () => {
  const whiteWon = resigned ? side === "b" : game.turn() === "b";
  const result = !done()
    ? "*"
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
  if (current) {
    game.setHeader("ECO", current.matches[0].eco);
    game.setHeader("Opening", current.matches[0].name);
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
