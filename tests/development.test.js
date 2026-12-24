import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { Lessons } from "../src/memory.js";
import { workerCount } from "../src/parallel.js";
import { duelRows, recover, saveDuel } from "../src/recovery.js";

test("search limits respect cores, short clocks and battery mode on each start", () => {
  for (const workers of ["1", "3", "2", "Auto", "1"]) {
    const count = workerCount("tree", 850, 12, { workers });
    assert.equal(count, Number(workers) || 3);
    assert.equal(workerCount("tree", 350, 12, { workers }), 1);
    assert.equal(workerCount("tree", 850, 2, { workers }), 1);
    assert.equal(
      workerCount("tree", 850, 12, { workers, power: "Battery" }),
      1,
    );
  }
});

test("three distinct checkpoints survive clock writes and broken primary and mirror", () => {
  const map = new Map(),
    scope = (key) => key + "-2";
  const storage = {
    read: (key) => map.get(key),
    write: (key, value) => {
      map.set(key, structuredClone(value));
      return true;
    },
  };
  const moves = [],
    row = { level: "tree", side: "w", moves };
  for (const move of ["e2e4", "e7e5", "g1f3", "b8c6", "f1c4"]) {
    moves.push(move);
    for (let i = 0; i < 4; i++) assert.ok(saveDuel(storage, scope, row));
  }
  assert.deepEqual(
    duelRows(storage, scope).map((r) => r.moves.length),
    [5, 5, 4, 3, 2],
  );
  map.delete("game-2");
  map.get("recovery-2").moves = ["e2e5"];
  const result = recover(duelRows(storage, scope), { tree: true });
  assert.ok(result.backup);
  assert.equal(result.game.history().length, 4);
  assert.equal(
    recover(
      duelRows(storage, (key) => key),
      { tree: true },
    ),
    null,
  );
  storage.write = () => false;
  assert.equal(saveDuel(storage, scope, row), false);
});

test("recurring legal corrections survive reload and outrank recent ordinary lessons", () => {
  const memory = new Lessons(),
    game = new Chess();
  const lesson = { move: "e2e4", depth: 12, nodes: 2000, correction: true };
  memory.learn(game, lesson);
  memory.learn(game, { ...lesson, depth: 8 });
  game.move("e4");
  memory.learn(game, { ...lesson, move: "e7e5", correction: false });
  const restored = new Lessons(JSON.parse(JSON.stringify(memory.list())));
  assert.equal(restored.recurring(), 1);
  assert.equal(restored.curriculum(1)[0].move, "e2e4");
  assert.equal(restored.curriculum(1)[0].depth, 12);
});

import { fitSelfPlay } from "../src/selfPlay.js";
import { newNet } from "../src/tree.js";

test("self-play keeps held-out rows separate and rejects a worse candidate", () => {
  const net = newNet(() => 0.5);
  const original = structuredClone(net);
  const rows = Array.from({ length: 5 }, (_, i) => ({
    position: String(i),
    target: [1, 0],
    reward: null,
    x: Array(16).fill(0),
    features: [Array(15).fill(1), Array(15).fill(0)],
  }));
  const accepted = fitSelfPlay(net, [...rows, rows[4]]);
  assert.equal(accepted.report.trained, 4);
  assert.equal(accepted.report.n, 1);
  assert.equal(accepted.net.games, 1);
  rows[4].target = [0, 1];
  const rejected = fitSelfPlay(net, rows);
  assert.equal(rejected.net, undefined);
  assert.ok(rejected.report.after > rejected.report.before);
  assert.equal(fitSelfPlay(net, rows.slice(1)).report.n, 0);
  assert.deepEqual(net, original);
});
import { combine } from "../src/parallel.js";
import { treeSearch } from "../src/tree.js";
import {
  teacherPlan,
  applyTeacher,
  historyRows,
  summary,
} from "../src/autopilot.js";
import { importLessons } from "../src/memory.js";

test("a proven mate reply overrides high visit counts and worker votes", () => {
  const board = new Chess();
  board.move("f3");
  board.move("e5");
  const result = treeSearch(
    board,
    newNet(() => 0.5),
    {
      simulations: 30,
      policy: (_, moves) => moves.map((m) => (m.lan === "g2g4" ? 99 : 0)),
    },
  );
  assert.ok(result.refuted.includes("g2g4"));
  assert.notEqual(result.move, "g2g4");
  assert.equal(
    result.example.target[result.counts.findIndex(([move]) => move === "g2g4")],
    0,
  );
  assert.notEqual(
    combine([result, { counts: [["g2g4", 900]], visits: 900 }]).move,
    "g2g4",
  );
});

test("independent teacher loss vetoes self-play improvement without fitting the held-out move", () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({
    position: String(i),
    target: [1, 0],
    moves: ["a", "b"],
    x: Array(16).fill(0),
    features: [Array(15).fill(1), Array(15).fill(0)],
  }));
  const plan = teacherPlan([...rows, rows[3]]);
  assert.equal(plan.length, 6);
  for (const row of plan)
    applyTeacher(row, Number(row.position) % 5 === 4 ? "b" : "a");
  const { net, report } = fitSelfPlay(
    newNet(() => 0.5),
    rows,
  );
  assert.equal(report.taught, 4);
  assert.equal(report.checked, 2);
  assert.ok(
    report.after < report.before && report.teacherAfter > report.teacherBefore,
  );
  assert.equal(net, undefined);
  assert.throws(() => applyTeacher(rows[0], "illegal"));
  const history = historyRows([
    null,
    {},
    ...Array(60).fill({ ...report, reason: "test", saved: false }),
  ]);
  assert.equal(history.length, 50);
  assert.match(summary(history), /200 taught \/ 100 checked/);
});

test("mate and large centipawn corrections survive backup and prioritize costly positions", async () => {
  const m = new Lessons(),
    b = new Chess();
  const base = { depth: 8, nodes: 8000, full: false, correction: true };
  for (const [move, lossCp, mateError] of [
    ["e2e4", 0, true],
    ["e7e5", 420, false],
    ["g1f3", 90, false],
  ]) {
    m.learn(b, { ...base, move, lossCp, mateError });
    b.move(move);
  }
  const restored = await importLessons(
    { format: "gambit-lessons-v1", examples: m.list() },
    Chess,
  );
  assert.equal(restored.costly(), 2);
  assert.deepEqual(
    restored.curriculum(2).map((x) => x.move),
    ["e7e5", "e2e4"],
  );
});

import { networkChoice } from "../src/tree.js";
test("The current network is the default without overriding local training or saved choices", () => {
  assert.equal(networkChoice(null, false), "student45");
  assert.equal(networkChoice("local", false), "student45");
  assert.equal(networkChoice(null, true), "local");
  assert.equal(networkChoice("local", true), "local");
  for (const id of ["trained", "baseline", "residual"])
    assert.equal(networkChoice(id, true), "trained");
  for (const id of ["student45", "search44", "distilled"])
    assert.equal(networkChoice(id, true), "student45");
});

import { saveNetwork, replaceEntries } from "../src/storage.js";
import { teacherValue, validCoachGame } from "../src/autopilot.js";

test("Stockfish scores train the value head and held-out value regressions block activation", () => {
  assert.equal(teacherValue({ type: "cp", value: -400 }), Math.tanh(-1));
  assert.equal(teacherValue({ type: "mate", value: 2 }), 1);
  assert.equal(teacherValue({ type: "mate", value: -3 }), -1);
  assert.equal(teacherValue({ type: "cp", value: NaN }), null);
  const rows = Array.from({ length: 5 }, (_, i) => ({
    position: String(i),
    moves: ["a", "b"],
    x: Array(16).fill(0),
    features: [Array(15).fill(1), Array(15).fill(0)],
    target: [1, 0],
    reward: null,
  }));
  for (const row of rows) applyTeacher(row, "a", { type: "cp", value: 200 });
  const original = newNet(() => 0.5);
  const result = fitSelfPlay(original, rows);
  assert.ok(result.report.value.after < result.report.value.before);
  assert.ok(result.net.value[0] > 0);
  applyTeacher(rows[4], "a", { type: "cp", value: -200 });
  const rejected = fitSelfPlay(original, rows);
  assert.ok(rejected.report.teacherAfter < rejected.report.teacherBefore);
  assert.ok(rejected.report.value.after > rejected.report.value.before);
  assert.equal(rejected.net, undefined);
  assert.equal(original.value[0], 0);
});

function fakeStorage() {
  const raw = new Map([
    ["vg-tree", "active"],
    ["vg-tree-revert", "older"],
    ["vg-tree-choice", '"trained"'],
    ["vg-game", "{broken"],
  ]);
  return {
    raw,
    getItem: (k) => raw.get(k) ?? null,
    removeItem: (k) => raw.delete(k),
    setItem(k, v) {
      if (this.block === k) {
        this.block = null;
        throw Error("quota");
      }
      raw.set(k, v);
    },
  };
}
test("failed activation keeps both active and rollback models plus original selection", () => {
  for (const key of ["vg-tree", "vg-tree-revert", "vg-tree-choice"]) {
    const store = fakeStorage(),
      prior = new Map(store.raw);
    store.block = key;
    assert.equal(saveNetwork(store, { games: 4 }, { games: 3 }), false);
    assert.deepEqual(store.raw, prior);
  }
  const store = fakeStorage();
  assert.ok(saveNetwork(store, { games: 4 }, { games: 3 }));
  assert.ok(saveNetwork(store, { games: 5 }));
  assert.deepEqual(JSON.parse(store.getItem("vg-tree-revert")), { games: 3 });
  assert.equal(store.getItem("vg-tree-choice"), '"local"');
});
test("restoring a vault can roll back unreadable JSON and new keys without touching other data", () => {
  const store = fakeStorage(),
    prior = new Map(store.raw);
  const undo = replaceEntries(
    store,
    new Map([
      ["vg-game", "{}"],
      ["vg-recovery", "{}"],
      ["vg-tree", null],
    ]),
  );
  assert.equal(store.getItem("vg-game"), "{}");
  undo();
  assert.deepEqual(store.raw, prior);
  assert.equal(
    validCoachGame({
      title: "test",
      outcome: "Draw",
      note: "",
      tree: { accepted: true },
    }),
    false,
  );
});

import { phaseStats } from "../src/autopilot.js";
test("training focus responds to repeated disagreements without changing withheld checks", () => {
  const history = [{ phases: { Ending: { n: 2, misses: 1 } } }];
  assert.equal(phaseStats(history).focus, undefined);
  history.push({
    phases: { Ending: { n: 3, misses: 2 }, Opening: { n: 1, misses: 1 } },
  });
  const { rows, focus } = phaseStats(history);
  assert.equal(focus, "Ending");
  assert.deepEqual(rows[2], { phase: "Ending", n: 5, misses: 3 });
  const trace = Array.from({ length: 15 }, (_, i) => ({
    phase: i > 10 ? "Ending" : "Opening",
    position: String(i),
    moves: ["a", "b"],
    target: i > 10 ? [1, 0] : [0.5, 0.5],
  }));
  const ordinary = teacherPlan(trace),
    focused = teacherPlan(trace, focus);
  assert.equal(focused.length, 7);
  assert.equal(
    focused.filter((row) => row.phase === "Ending" && +row.position % 5 !== 4)
      .length,
    2,
  );
  assert.deepEqual(focused.slice(4), ordinary.slice(4));
});

import { resumableRun } from "../src/autopilot.js";
test("series recovery rejects stale models, partial or finished runs, and lost rollback points", () => {
  const run = {
    total: 5,
    completed: 3,
    choice: "local",
    games: 45,
    coached: 0,
    promoted: true,
    autopilot: true,
  };
  assert(resumableRun(run, "local", { games: 45 }, true));
  assert(resumableRun({ ...run, total: 0 }, "local", { games: 45 }, true));
  assert(!resumableRun(run, "local", { games: 45 }, false));
  assert(!resumableRun(run, "local", { games: 46 }, true));
  assert(!resumableRun(run, "local", { games: 45, coached: 1 }, true));
  for (const completed of [0, -1, 2.5, 5, 6])
    assert(!resumableRun({ ...run, completed }, "local", { games: 45 }, true));
});

test("saved corrections respect refutations and mate in one for either side", () => {
  const board = new Chess();
  const memory = new Lessons();
  const teach = move => memory.learn(board, { move, depth: 10, nodes: 1000, correction: true });
  teach("e2e4");
  assert.equal(memory.correction(board), "e2e4");
  assert.equal(memory.correction(board, ["e2e4"]), null);
  board.move("f3");
  board.move("e5");
  teach("g2g4");
  const fen = board.fen();
  assert.equal(memory.correction(board), null);
  assert.equal(board.fen(), fen);
  assert.deepEqual(board.history(), ["f3", "e5"]);
  board.move("g4");
  teach("a7a6");
  assert.equal(memory.correction(board), null);
});

test("web, desktop updater and package metadata share a version", () => {
  const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const { version } = JSON.parse(read("package.json"));
  const lock = JSON.parse(read("package-lock.json"));
  assert.equal(lock.version, version);
  assert.equal(lock.packages[""].version, version);
  assert.ok(read("index.html").includes("Gambit \u00b7 " + version + "<"));
  assert.ok(read("desktop/update.go").includes('var version = "' + version + '"'));
  assert.ok(read("pyproject.toml").includes('version = "' + version + '"'));
});
