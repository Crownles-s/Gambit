import {
  advancedControls,
  startAdvanced,
  clearAdvanced,
  resumeAdvanced,
  historyView,
} from "./arenaDesk.js";
import { sideAt, paired as isPaired } from "./advanced.js";
import { positionPhase } from "./phase.js";
import { scope } from "./record.js";
import { localTable } from "./syzygy.js";
import { studyGame } from "./apprentice.js";
import { ledger } from "./arenaLedger.js";
import fixtures from "../docs/v491/fixtures.json";
import { describe, estimate } from "./benchmark.js";
import { treeSearch } from "./tree.js";
import { endingMove } from "./endings.js";
import { observe, recordPoint } from "./forge.js";
import { Chess } from "chess.js";
import { LocalEngine } from "./stockfish.js";
import { miniBoard } from "./boardKit.js";
import { asset } from "./assets.js";
import { shouldOverride } from "./analysis.js";
import {
  options,
  ratingLabel,
  ratings,
  model,
  jonathanMove,
  rivalMove,
} from "./strength.js";

const el = (id) => document.getElementById(id);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const lines = [
  "e4 e5 Nf3 Nc6",
  "d4 d5 c4 e6",
  "e4 c5 Nf3 d6",
  "c4 e5 Nc3 Nf6",
  "e4 c6 d4 d5",
  "d4 Nf6 c4 g6",
  "e4 e6 d4 d5",
  "Nf3 d5 g3 Nf6",
  "e4 d5 exd5 Qxd5",
  "d4 d5 Nf3 Nf6",
  "e4 c5 Nf3 Nc6",
  "d4 Nf6 c4 e6",
];
const controls = [
  "arenaJ",
  "arenaSF",
  "arenaGames",
  "arenaStart",
  "arenaSide",
  "arenaLearn",
];
export function setupArena({
  EngineWorker,
  database,
  lessons,
  remember,
  reviewSaved,
  available,
  saved,
  currentNet,
}) {
  const dialog = el("arena"),
    run = el("arenaRun"),
    status = el("arenaStatus"),
    advice = el("arenaAdvice"),
    stop = el("arenaStop");
  const recordGame = ledger();
  options(el("arenaJ"), 1200, true, true);
  el("arenaJ").add(new Option("MCTS", "tree"));
  options(el("arenaSF"), 800, false);
  let custom = false,
    quickLearning = true,
    advancedLearning = false;
  const desk = advancedControls(currentNet);
  desk.sync(currentNet());
  function mode(next) {
    if (session) return;
    if (custom) advancedLearning = el("arenaLearn").checked;
    else quickLearning = el("arenaLearn").checked;
    custom = next;
    el("basicFields").hidden = custom;
    el("advancedFields").hidden = el("advRules").hidden = !custom;
    el("advLive").hidden = true;
    el("basicMode").setAttribute("aria-pressed", String(!custom));
    el("advancedMode").setAttribute("aria-pressed", String(custom));
    el("arenaLearn").checked = custom ? advancedLearning : quickLearning;
    el("estimate").textContent = "";
    desk.sync();
    buttons();
  }
  el("advancedMode").onclick = () => mode(true);
  el("basicMode").onclick = () => mode(false);
  const testing = () => !custom && el("arenaGames").value.startsWith("test");
  let savedSettings;
  function configure() {
    if (custom) {
      el("arenaLearn").disabled = !!session;
      return;
    }
    const test = testing();
    for (const opt of el("arenaSF").options)
      opt.disabled = test && !(Number(opt.value) >= 1320);
    if (test && !savedSettings) {
      savedSettings = ["arenaSF", "arenaSpeed", "arenaStart"].map(
        (id) => el(id).value,
      );
      savedSettings.push(el("arenaLearn").checked);
    } else if (!test && savedSettings) {
      [
        el("arenaSF").value,
        el("arenaSpeed").value,
        el("arenaStart").value,
        el("arenaLearn").checked,
      ] = savedSettings;
      savedSettings = null;
    }
    if (test) {
      if (!(Number(el("arenaSF").value) >= 1320)) el("arenaSF").value = "1320";
      el("arenaLearn").checked = false;
      el("arenaSpeed").value = "0";
      el("arenaStart").value = "varied";
    }
    el("arenaLearn").disabled = el("arenaStart").disabled = test || !!session;
  }
  el("arenaGames").onchange = () => {
    configure();
    el("estimate").textContent = testing()
      ? "Color-reversed pairs · fixed weights · native Stockfish levels only. The final interval excludes unfinished pairs."
      : "";
    if (!log.length) resetBoard(0);
  };
  let session,
    board = new Chess(),
    side = "w",
    flip = false,
    last,
    log = [],
    archive = [],
    paired = false;
  const name = (color) => (color === side ? "Jonathan" : "Stockfish");
  let gameJ, gameSF;
  function seat(id, color) {
    const node = el(id),
      jon = color === side;
    const img = document.createElement("img");
    img.src = asset(
      "./pieces/" +
        (color === "w" ? "light" : "dark") +
        "-" +
        (jon ? "knight" : "rook") +
        ".png",
    );
    img.alt = color === "w" ? "White" : "Black";
    const level = document.createElement("small");
    level.textContent = ratingLabel(jon ? gameJ : gameSF, jon);
    if (jon && session?.advanced)
      level.textContent = el("advVersion").selectedOptions[0].textContent;
    node.replaceChildren(img, name(color), level);
    node.classList.toggle(
      "active",
      !board.isGameOver() && board.turn() === color,
    );
  }
  function render() {
    seat("arenaNorth", flip ? "w" : "b");
    seat("arenaSouth", flip ? "b" : "w");
    const root = el("arenaBoard");
    miniBoard(root, board, flip, () => {}, null, last);
    root.inert = true;
    if (last && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const img = root.querySelector('[data-square="' + last.to + '"] img');
      const dx =
        (last.from.charCodeAt(0) - last.to.charCodeAt(0)) * (flip ? -1 : 1);
      const dy = (last.to[1] - last.from[1]) * (flip ? -1 : 1);
      img?.animate(
        [
          {
            transform:
              "translate(" +
              (dx * 100) / 0.86 +
              "%," +
              (dy * 100) / 0.86 +
              "%)",
          },
          { transform: "none" },
        ],
        {
          duration: Math.min(
            210,
            Number(el(custom ? "advSpeed" : "arenaSpeed").value) * 0.75,
          ),
          easing: "ease-out",
        },
      );
    }
    el("arenaLast").textContent = last
      ? (last.color === "w"
          ? Math.ceil(log.length / 2) + ". "
          : log.length / 2 + "… ") + last.san
      : "Starting position";
    const strip = el("arenaMoves");
    strip.textContent = log
      .map((m, i) => (i % 2 === 0 ? i / 2 + 1 + ". " : "") + m)
      .join("  ");
    strip.scrollTop = strip.scrollHeight;
    el("arenaReview").disabled = !!session || !log.length;
  }
  function buttons() {
    dialog.querySelector(".arenaPanel").classList.toggle("running", !!session);
    for (const id of [...controls, "basicMode", "advancedMode"])
      el(id).disabled = !!session;
    el("advancedFields").hidden = !custom || !!session;
    for (const input of el("advancedFields").querySelectorAll("input,select"))
      input.disabled = !!session;
    configure();
    run.textContent = session
      ? session.paused
        ? "Resume"
        : "Pause"
      : "Start match";
    stop.disabled = !session;
    el("arenaDownload").disabled =
      !!session || (!archive.length && !log.length);
    el("arenaReview").disabled = !!session || !log.length;
  }
  function show(s) {
    el("arenaWins").textContent = s.wins;
    el("arenaDraws").textContent = s.draws;
    el("arenaLosses").textContent = s.losses;
    el("arenaStats").textContent = s.learn
      ? s.taught +
        " moves studied · " +
        s.corrections +
        " corrections" +
        (s.update ? "" : " · lessons only") +
        (!saved() ? " · session only" : "")
      : "Watch only · no training";
  }
  function resetBoard(n) {
    const a = session?.advanced;
    gameJ = a ? "tree" : el("arenaJ").value;
    gameSF = a ? String(a.c.Elo) : el("arenaSF").value;
    board = new Chess();
    log = [];
    last = null;
    paired = false;
    side = el("arenaSide").value;
    if (n % 2) side = side === "w" ? "b" : "w";
    if (a) {
      side = sideAt(a.c, n);
      session.opening = "Starting position";
      if (a.c.Opening !== "standard") {
        const [eco, name, moves] = fixtures[a.order[n]];
        session.opening = eco + " · " + name;
        for (const san of moves
          .replace(/\d+\.\s*/g, "")
          .trim()
          .split(/\s+/)) {
          last = board.move(san);
          log.push(last.san);
        }
      }
      board.setHeader("Opening", session.opening);
      board.setHeader("JonathanVersion", a.c.Version);
      if (isPaired(a.c))
        board.setHeader("BenchmarkPair", String(1 + Math.floor(n / 2)));
    } else if (el("arenaStart").value === "varied") {
      if (session?.test && n % 2 === 0)
        session.line = fixtures[n / 2][2].replace(/\d+\.\s*/g, "").trim();
      for (const san of (
        session?.line || lines[Math.floor(n / 2) % lines.length]
      ).split(" ")) {
        last = board.move(san);
        log.push(last.san);
      }
    }
    board.setHeader("White", name("w"));
    board.setHeader("Black", name("b"));
    board.setHeader(
      "Event",
      "Gambit Arena " +
        ratingLabel(gameJ) +
        " vs " +
        ratingLabel(gameSF, false),
    );
    board.setHeader("Round", String(n + 1));
    board.setHeader("Result", "*");
    render();
  }
  function halt(message) {
    const s = session;
    session = null;
    s?.advanced?.close();
    s?.engine?.close();
    s?.coach?.close();
    status.textContent = message;
    buttons();
  }
  async function active(s) {
    while (session === s && s.paused) await wait(70);
    return session === s;
  }
  async function teach(s, choice) {
    const best = await s.coach.search(board, { nodes: 16000 });
    if (!(await active(s))) return;
    const legal = board.moves({ verbose: true });
    let correction = false,
      lossCp = 0,
      mateError = false;
    if (best.move !== choice) {
      const actual = await s.coach.search(board, {
        nodes: 11000,
        candidates: [choice],
      });
      if (!(await active(s))) return;
      correction = shouldOverride(best.score, actual.score);
      if (correction) {
        mateError = best.score.type === "mate" || actual.score.type === "mate";
        if (!mateError)
          lossCp = Math.max(0, best.score.value - actual.score.value);
      }
    }
    const target = legal.find((m) => m.lan === best.move);
    if (!target || best.depth < 4) return;
    if (s.update) {
      const logits = s.policy(board, legal);
      observe(s.metrics, logits, legal.indexOf(target));
      s.metrics.learned++;
      recordPoint(s.metrics);
    }
    s.examples.push({ fen: board.fen(), target: best.move, score: best.score });
    const retained = remember(board, {
      ...best,
      correction,
      lossCp,
      mateError,
      replaces: correction ? choice : undefined,
    });
    s.taught++;
    if (correction && retained) s.corrections++;
    const san = legal.find((m) => m.lan === choice).san;
    advice.textContent = correction
      ? "Jonathan chose " + san + " · Coach prefers " + target.san
      : best.move === choice
        ? "Coach agrees with " + san
        : "Played " + san + " · Coach line " + target.san;
    if (correction && retained) {
      s.example =
        board.moveNumber() +
        ". " +
        san +
        " → " +
        target.san +
        " · depth " +
        best.depth;
      el("lastLesson").textContent = "Saved correction · " + s.example;
    }
    show(s);
  }
  // Only fixed, paired Stockfish runs can resume. A partial pair is replayed.
  const runKey = scope("vg-arena-pairs");
  const netID = (net) =>
    JSON.stringify([
      net.search85?"8.5":!!net.hybrid80,
      net.games,
      net.coached,
      net.trunk,
      net.value,
      net.policy,
      net.blocks,
    ]);
  function forgetRun() {
    try {
      localStorage.removeItem(runKey);
    } catch {}
  }
  function interrupted() {
    try {
      const saved = JSON.parse(localStorage.getItem(runKey));
      const size = { test: 20, test100: 100, test500: 500 }[saved?.series];
      if (
        !size ||
        !Number.isInteger(saved.next) ||
        saved.next < 2 ||
        saved.next >= size ||
        saved.next % 2 ||
        saved.archive.length !== saved.next ||
        ![saved.wins, saved.draws, saved.losses, saved.unfinished].every(
          (n) => Number.isInteger(n) && n >= 0,
        ) ||
        saved.wins + saved.losses + saved.draws + saved.unfinished !==
          saved.next ||
        !saved.archive.every((g) => typeof g === "string") ||
        saved.next !== 2 * (saved.sample.length + saved.skipped) ||
        saved.model !== netID(currentNet()) ||
        !Number.isInteger(saved.skipped) ||
        saved.skipped < 0 ||
        !saved.sample.every((x) => Number.isFinite(x) && x >= 0 && x <= 1)
      )
        return;
      for (const [id, value] of Object.entries({
        arenaJ: saved.j,
        arenaSF: saved.initial,
        arenaSide: saved.color,
        arenaGames: saved.series,
      }))
        if (![...el(id).options].some((opt) => opt.value === value)) return;
      return saved;
    } catch {}
  }
  async function play(resume) {
    let advanced;
    if (custom) {
      try {
        advanced = startAdvanced({
          resume,
          size: fixtures.length,
          currentNet,
          EngineWorker,
          learn: el("arenaLearn").checked,
        });
      } catch (error) {
        status.textContent = error.message;
        return;
      }
      el("advLive").hidden = false;
    }
    const s = (session = {
      advanced,
      test: testing(),
      sample: [],
      skipped: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      unfinished: 0,
      taught: 0,
      corrections: 0,
      learn: !testing() && el("arenaLearn").checked,
      paused: false,
    });
    if (advanced) {
      for (const { point } of advanced.games)
        s[
          point == null
            ? "unfinished"
            : point === 1
              ? "wins"
              : point === 0
                ? "losses"
                : "draws"
        ]++;
    } else if (resume)
      for (const k of [
        "sample",
        "skipped",
        "wins",
        "draws",
        "losses",
        "unfinished",
      ])
        s[k] = resume[k];
    const j = advanced ? "tree" : el("arenaJ").value,
      initial = advanced ? String(advanced.c.Elo) : el("arenaSF").value,
      series = advanced ? "custom" : el("arenaGames").value,
      ladder = ratings.map(String).slice(ratings.map(String).indexOf(initial)),
      count = advanced
        ? advanced.c.Count
        : s.test
          ? series === "test"
            ? 20
            : series === "test500"
              ? 500
              : 100
          : series === "ladder"
            ? ladder.length
            : Number(series);
    if (s.test)
      el("estimate").textContent = describe(
        s.sample,
        Number(initial),
        false,
        s.skipped,
      );
    else if (!advanced) el("estimate").textContent = "";
    if (s.learn) window.dispatchEvent(new Event("gambit-before-training"));
    s.update = s.learn && database.canLearn();
    s.treeLearn =
      s.learn &&
      j === "tree" &&
      currentNet.mayTrain() &&
      (!advanced || advanced.net === currentNet());
    s.reused = 0;
    s.fixedNet = advanced?.net ?? currentNet();
    el("lastLesson").textContent = "";
    el("gameGain").textContent = s.learn
      ? "Waiting for a finished game…"
      : "Learning off · weights fixed";
    archive = resume?.archive || [];
    flip = advanced
      ? sideAt(advanced.c, 0) === "b"
      : el("arenaSide").value === "b";
    const first = advanced?.games.length ?? resume?.next ?? 0;
    resetBoard(first);
    let elapsed = 0;
    let openingLength = log.length;
    if (advanced) {
      const partial = resume?.partial;
      if (
        Array.isArray(partial?.moves) &&
        partial.moves.length + log.length <= 200
      ) {
        try {
          for (const san of partial.moves) {
            if (
              typeof san !== "string" ||
              san.length > 12 ||
              board.isGameOver()
            )
              throw Error();
            last = board.move(san, { strict: true });
            log.push(last.san);
          }
          if (Number.isFinite(partial.ms) && partial.ms >= 0)
            elapsed = partial.ms;
          advanced.resumeReadings(resume.phaseReadings);
        } catch {
          resetBoard(first);
        }
      }
      advanced.save(archive, { moves: log.slice(openingLength), ms: elapsed });
    }
    show(s);
    buttons();
    dialog.scrollTop = 0;
    status.textContent = "Preparing the board…";
    advice.textContent =
      s.learn && !s.update
        ? "Forge unavailable · position lessons only"
        : advanced
          ? s.learn
            ? "Learning active · " +
              (s.treeLearn
                ? "network updates enabled"
                : "Forge and position lessons only")
            : "Weights fixed · 200-ply cap"
          : "Jonathan alternates colors between games.";
    try {
      if (!advanced || s.learn) s.policy = await model(database.rows());
      if (session !== s) return;
      const full =
        (initial === "max" || series === "ladder" || j === "max") &&
        !window.gambitFiles;
      s.engine = new LocalEngine(!full);
      try {
        await s.engine.init();
      } catch (error) {
        if (!full || session !== s) throw error;
        s.engine.close();
        s.engine = new LocalEngine(true);
        await s.engine.init();
      }
      if (session !== s) return;
      if (s.learn) {
        s.coach = new LocalEngine(true);
        await s.coach.init();
      }
      if (!(await active(s))) return;
      for (let n = first; !count || n < count; n++) {
        const sf = series === "ladder" ? ladder[n] : initial;
        if (!advanced) el("arenaSF").value = sf;
        if (n !== first) {
          resetBoard(n);
          openingLength = log.length;
          elapsed = 0;
        }
        if (s.test || advanced) s.engine.send("ucinewgame");
        const started = performance.now() - elapsed;
        s.pausedMs = 0;
        s.metrics = {
          arena: true,
          files: [
            {
              name:
                "Arena · " + ratingLabel(j) + " vs " + ratingLabel(sf, false),
            },
          ],
          learned: 0,
          skipped: 0,
          points: [],
          hits: 0,
          loss: 0,
        };
        s.examples = [];
        s.example = "";
        const oldCorrections = s.corrections,
          oldReused = s.reused;
        const before = s.taught;
        const title = "Game " + (n + 1) + (count ? " / " + count : "") + " · ";
        while (!board.isGameOver() && log.length < 200) {
          if (!(await active(s))) return;
          status.textContent = title + name(board.turn()) + " thinking";
          const mine = board.turn() === side;
          const useLessons =
            mine && !s.test && (!advanced || s.learn) && j === "tree";
          const tb = useLessons ? await localTable(board) : null;
          if (session !== s) return;
          const net =
            mine && j === "tree"
              ? s.test || (advanced && !s.treeLearn)
                ? s.fixedNet
                : currentNet()
              : null;
          const search = () =>
            endingMove(board) ||
            treeSearch(board, net, {
              policy: s.policy,
              simulations: 90,
              ms: 400,
            });
          const advancedMove =
            advanced && !tb
              ? await advanced.move(
                  board,
                  mine,
                  s.engine,
                  net,
                  s.learn && mine && !s.profileSent
                    ? { rows: s.policy.snapshot() }
                    : undefined,
                )
              : null;
          if (advancedMove && mine) s.profileSent = true;
          if (session !== s) return;
          const verified = !advanced && !tb && net?.search50 ? search() : null;
          const correction =
            useLessons &&
            !tb &&
            !verified?.mate &&
            lessons.correction(board, verified?.refuted);
          const move = tb
            ? tb.uci
            : correction
              ? correction
              : advancedMove
                ? advancedMove
                : mine && j === "tree"
                  ? (verified || search()).move
                  : mine
                    ? await jonathanMove(
                        board,
                        s.policy,
                        s.test ? null : lessons.lookup(board),
                        j,
                        s.engine,
                      )
                    : await rivalMove(board, s.engine, sf);
          if (!(await active(s))) return;
          if (correction && move === correction) {
            s.reused++;
            el("lastLesson").textContent =
              "Recalled a saved correction · " +
              move +
              " · " +
              s.reused +
              " reused this series";
          }
          if (mine && s.learn) {
            status.textContent = title + "Checking Jonathan’s move";
            await teach(s, move);
            if (!(await active(s))) return;
          }
          last = board.move(move);
          log.push(last.san);
          if (advanced && (log.length - openingLength) % 12 === 0)
            advanced.save(archive, {
              moves: log.slice(openingLength),
              ms: performance.now() - started - s.pausedMs,
            });
          render();
          status.textContent = title + name(last.color) + " played " + last.san;
          await wait(Number(el(custom ? "advSpeed" : "arenaSpeed").value));
        }
        if (!(await active(s))) return;
        const mate = board.isCheckmate(),
          draw = board.isDraw();
        const score = mate
          ? board.turn() === "w"
            ? "0-1"
            : "1-0"
          : draw
            ? "1/2-1/2"
            : "*";
        const victor = mate
          ? board.turn() === side
            ? "Stockfish"
            : "Jonathan"
          : null;
        if (victor === "Jonathan") s.wins++;
        else if (victor) s.losses++;
        else if (draw) s.draws++;
        else s.unfinished++;
        if (s.test) {
          const point = draw
            ? 0.5
            : mate
              ? Number(victor === "Jonathan")
              : null;
          if (n % 2 === 0) s.first = point;
          else if (s.first == null || point == null) s.skipped++;
          else s.sample.push((point + s.first) / 2);
          el("estimate").textContent = describe(
            s.sample,
            Number(initial),
            n + 1 === count,
            s.skipped,
          );
          board.setHeader("BenchmarkPair", String(Math.floor(n / 2) + 1));
        }
        board.setHeader("Result", score);
        archive.push(board.pgn());
        if (advanced) {
          advanced.finish(
            {
              point: draw ? 0.5 : mate ? Number(victor === "Jonathan") : null,
              side,
              phase: positionPhase(board.fen()),
              opening: s.opening,
              duration: performance.now() - started - s.pausedMs,
            },
            archive,
          );
          s.profileSent = false;
        }
        if (s.test && n % 2) {
          const { sample, skipped, wins, draws, losses, unfinished } = s;
          try {
            if (n + 1 < count) {
              localStorage.setItem(
                runKey,
                JSON.stringify({
                  initial,
                  j,
                  series,
                  color: el("arenaSide").value,
                  sample,
                  skipped,
                  wins,
                  draws,
                  losses,
                  unfinished,
                  next: n + 1,
                  archive,
                  model: netID(s.fixedNet),
                }),
              );
            } else {
              forgetRun();
              const result = estimate(sample, Number(initial));
              if (result && j === "tree") {
                const key = scope("vg-arena-ratings");
                const history = JSON.parse(localStorage.getItem(key) || "[]");
                const row = {
                  ...result,
                  time: Date.now(),
                  opponent: initial,
                  version: s.fixedNet.search85?"8.5":s.fixedNet.hybrid80 ? "8.0" : "7.9.10",
                };
                localStorage.setItem(
                  key,
                  JSON.stringify([row, ...history].slice(0, 30)),
                );
              }
            }
          } catch {
            advice.textContent =
              "Storage unavailable · Arena progress is in memory only.";
          }
        }
        paired = true;
        show(s);
        const outcome = victor
          ? victor + " wins"
          : draw
            ? "Draw"
            : "Unfinished · move limit";
        status.textContent = title + outcome;
        if (s.learn && s.taught > before) {
          status.textContent = title + "Checking what Jonathan learned…";
          const result = await studyGame(
            s.examples,
            s.update ? s.policy : null,
            s.treeLearn ? currentNet() : null,
            () => active(s),
          );
          if (!result || !(await active(s))) return;
          let message = [];
          if (result.weights) {
            const durable = await database.saveArena(result.weights, {
              ...s.metrics,
              result: outcome,
              ms: performance.now() - started,
              finished: Date.now(),
            });
            if (session !== s) return;
            s.policy.reset(result.weights);
            message.push(
              durable ? "Forge saved" : "Forge active for this session",
            );
          } else if (result.forge) message.push("Forge unchanged");
          else message.push("Forge unavailable");
          if (s.treeLearn) {
            if (result.network) {
              result.tree.accepted = currentNet.promote(result.network);
              message.push(
                result.tree.accepted
                  ? "Local MCTS activated"
                  : "Update declined or save unavailable",
              );
            } else
              message.push(
                result.tree ? "MCTS unchanged" : "MCTS needs 10 positions",
              );
          } else if (j === "tree")
            message.push("Select My local training to continue that model");
          const note =
            s.taught -
            before +
            " studied · " +
            (s.corrections - oldCorrections) +
            " corrections · " +
            (s.reused - oldReused) +
            " reused · " +
            message.join(" · ");
          recordGame({
            title: ratingLabel(j) + " vs " + ratingLabel(sf, false),
            outcome,
            note,
            example: s.example,
            tree: result.tree,
            forge: result.forge,
          });
          advice.textContent = message.join(" · ");
          status.textContent = title + outcome;
        }
        if (count && n + 1 === count) {
          historyView();
          halt(
            title +
              outcome +
              (s.unfinished ? " · " + s.unfinished + " unfinished" : ""),
          );
          return;
        }
        await wait(
          Math.max(
            300,
            Number(el(custom ? "advSpeed" : "arenaSpeed").value) * 2,
          ),
        );
        if (!(await active(s))) return;
      }
    } catch (e) {
      if (session === s) halt("Stopped · " + e.message);
    }
  }
  run.onclick = () => {
    if (session) {
      if (session.paused)
        session.pausedMs += performance.now() - session.pausedAt;
      else session.pausedAt = performance.now();
      session.paused = !session.paused;
      status.textContent = session.paused
        ? "Paused · " + log.length + " half-moves"
        : "Resuming…";
      buttons();
      return;
    }
    if (!available()) {
      status.textContent = "Finish or pause the other training session first.";
      return;
    }
    if (!custom) forgetRun();
    play();
  };
  stop.onclick = () => {
    if (session?.advanced) clearAdvanced();
    else forgetRun();
    halt("Stopped · completed games and saved lessons kept.");
  };
  dialog.addEventListener("close", () => {
    if (session) {
      if (!session.advanced) forgetRun();
      halt("Stopped · saved lessons kept.");
    }
  });
  el("arenaFlip").onclick = () => {
    flip = !flip;
    render();
  };
  for (const id of ["arenaJ", "arenaSF", "arenaSide", "arenaStart"])
    el(id).onchange = () => {
      if (!session && !log.length) resetBoard(0);
    };
  el("arenaReview").onclick = () => {
    if (session || !log.length) return;
    dialog.close();
    reviewSaved(board.pgn());
  };
  el("arenaDownload").onclick = () => {
    const text = [
      ...archive,
      ...(!paired && log.length ? [board.pgn()] : []),
    ].join("\n\n");
    const a = document.createElement("a");
    a.download = "Gambit-Arena.pgn";
    a.href = URL.createObjectURL(
      new Blob([text], { type: "application/x-chess-pgn" }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
  };
  let quickStart = false;
  el("quickCoach").onclick = () => {
    if (!available()) {
      el("trainingRecord").textContent =
        "Finish the active training job before starting Arena.";
      return;
    }
    mode(false);
    el("arenaGames").value = "5";
    configure();
    el("arenaJ").value = "tree";
    el("arenaSF").value = "1400";
    el("arenaSpeed").value = "90";
    el("arenaStart").value = "varied";
    el("arenaLearn").checked = true;
    quickStart = true;
    el("trainArena").click();
    quickStart = false;
    if (dialog.open && !session) run.click();
  };
  el("trainArena").onclick = el("openArena").onclick = () => {
    if (el("training").open) {
      if (!available()) {
        el("databaseStatus").textContent =
          "Pause database training or stop the benchmark first.";
        return;
      }
      el("training").close();
    }
    if (!log.length) resetBoard(0);
    buttons();
    dialog.showModal();
    dialog.scrollTop = 0;
    historyView();
    desk.sync();
    if (quickStart) return;
    const restart = resumeAdvanced(fixtures.length, currentNet);
    if (restart && !session && available()) {
      mode(true);
      desk.load(restart.config);
      play(restart);
      return;
    }
    const resume = interrupted();
    if (resume && !session && available()) {
      mode(false);
      el("arenaGames").value = resume.series;
      el("arenaJ").value = resume.j;
      el("arenaSide").value = resume.color;
      el("arenaSF").value = resume.initial;
      configure();
      play(resume);
    }
  };
}
