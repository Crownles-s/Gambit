import {validShelf} from "./study70.js";
import { startBackups, registerRestore } from "./backups.js";
import { validPresets } from "./advanced.js";
import { replaceEntries } from "./storage.js";
import { connect, access } from "./databasePanel.js";
import { decodeProfile, encodeProfile } from "./forge.js";
import { player, profiles } from "./record.js";
import { Chess } from "chess.js";
import { historyRows, validCoachGame } from "./autopilot.js";
import { validNet, previewChoices } from "./tree.js";

const court = "gambit-court-v1";
const allowed = (k) =>
  k === court ||
  /^vg-(sound|premoves|budget|tree|tree-revert|tree-choice|tree-style|tree-history|tree-decision|tree-coach|tree-background|tree-ponder|tree-checkpoints|clock|(?:game|lessons-v1|pending-reviews|arena-presets|arena-ledger)(?:-[1-9]\d*)?)$/.test(
    k,
  );
const keys = () => Object.keys(localStorage).filter(allowed);
function local() {
  const entries = Object.fromEntries(
    keys().map((k) => [k, JSON.parse(localStorage.getItem(k))]),
  );
  entries[court] = {
    active: profiles().indexOf(player()),
    players: profiles(),
  };
  return entries;
}
function check(ok) {
  if (!ok) throw Error("Invalid or incompatible Gambit backup.");
}
function verifyProfile(p) {
  if (!p) return;
  if (!p.games) {
    check(p.games === 0 && Array.isArray(p.rows) && !p.rows.length);
    return;
  }
  check(Array.isArray(p.rows));
  p.rows = decodeProfile(encodeProfile(p)).rows;
}
function ints(...vs) {
  check(vs.every((n) => Number.isSafeInteger(n) && n >= 0));
}
function legal(fen, answer) {
  const board = new Chess(fen);
  board.move(answer);
}
export function validate(data) {
  check(data?.format === "gambit-3" && data.local?.[court]);
  const { players, active } = data.local[court];
  ints(active);
  check(Array.isArray(players) && players[active]);
  for (const p of players) {
    check(
      typeof p.name === "string" &&
        Array.isArray(p.archive) &&
        Array.isArray(p.puzzles) &&
        ["oak", "night", "grove", "ruby", "tide", "heath"].includes(p.theme),
    );
    if(p.positions!=null)check(validShelf(p.positions));
    ints(p.wins, p.played, p.solved, p.stage ?? 0);
    for (const game of p.archive)
      check(
        typeof game?.pgn === "string" &&
          ["Win", "Loss", "Draw"].includes(game.outcome),
      );
    for (const g of p.archive)
      if (g.review != null) {
        const { phases, missed } = g.review;
        check(phases && typeof phases === "object" && Array.isArray(missed));
        for (const [name, r] of Object.entries(phases)) {
          check(
            ["Opening", "Middle", "Ending"].includes(name) &&
              Number.isFinite(r.loss) &&
              r.loss >= 0,
          );
          ints(r.count);
        }
        for (const r of missed)
          check(typeof r.fen === "string" && typeof r.theme === "string");
      }
    if (p.daily != null) {
      const { day, keys, index, clean, helped } = p.daily;
      ints(index, clean);
      check(
        typeof day === "string" &&
          Array.isArray(keys) &&
          keys.length <= 5 &&
          keys.every((k) => typeof k === "string") &&
          clean <= index &&
          index <= keys.length &&
          typeof helped === "boolean",
      );
    }
    for (const q of p.puzzles) {
      legal(q.fen, q.answer);
      ints(q.level ?? 0, q.attempts ?? 0, q.clean ?? 0);
      check(
        (q.level ?? 0) <= 5 &&
          (q.clean ?? 0) <= (q.attempts ?? 0) &&
          Number.isFinite(q.due ?? 0),
      );
    }
    for (const line of p.repertoire || []) {
      const b = new Chess();
      b.loadPgn(line.pgn);
      check(b.history().length && ["w", "b"].includes(line.side));
      ints(line.box, line.due);
    }
    if (p.style) {
      ints(p.style.games, p.style.moves, p.style.captures, p.style.checks);
      check(
        Array.isArray(p.style.lines) &&
          p.style.lines.every(
            (r) => typeof r?.key === "string" && Number.isInteger(r.n),
          ),
      );
    }
  }
  for (const [k, v] of Object.entries(data.local)) {
    check(allowed(k));
    if (k.startsWith("vg-arena-presets")) check(validPresets(v));
    if (k.startsWith("vg-arena-ledger"))
      check(Array.isArray(v) && v.length <= 20 && v.every(validCoachGame));
    if (k === "vg-tree-history")
      check(Array.isArray(v) && historyRows(v).length === v.length);
    if (k === "vg-tree-checkpoints")
      check(
        Array.isArray(v) &&
          v.length <= 3 &&
          v.every(
            (item) => Number.isSafeInteger(item?.time) && validNet(item.net),
          ),
      );
    if (
      k === "vg-tree-background" ||
      k === "vg-tree-coach" ||
      k === "vg-tree-ponder"
    )
      check(typeof v === "boolean");
    if (k === "vg-tree-decision")
      check(typeof v === "string" && v.length < 1000);
    if (k === "vg-premoves") check(typeof v === "boolean");
    if (k === "vg-tree-style")
      check(["balanced", "attacking", "positional"].includes(v));
    if (k === "vg-tree-choice")
      check(
        [
          "local",
          "search44",
          "student45",
          "search50",
          "search53",
          "search56",
          "search57",
          "search592",
          "hybrid60",
          "hybrid65",
          "dual70",
          "reuse71",
          "cnn72",
          "tactics73",
          "learn74",
          "search75",
          "fusion76",
          "large77",
          "phase78",
          "parallel79",
          "search795",
          "search799",
          "search7910",
          "hybrid80", "search85",
          ...previewChoices,
          "distilled",
          "residual",
          "trained",
          "baseline",
        ].includes(v),
      );
    if (k === "vg-tree" || (k === "vg-tree-revert" && v !== null))
      check(validNet(v));
    if (k.startsWith("vg-game")) {
      check(
        ["w", "b"].includes(v.side) &&
          Array.isArray(v.moves) &&
          ["elo", "classic", "deep", "gentle", "adaptive", "tree"].includes(
            v.level,
          ),
      );
      const board = new Chess(v.startFen);
      for (const m of v.moves) board.move(m);
      if (v.clock) ints(v.clock.w, v.clock.b, v.clock.inc);
    }
    if (k.startsWith("vg-lessons")) {
      check(Array.isArray(v) && v.length <= 2048);
      for (const r of v) legal(r.fen + " 1", r.move);
    }
    if (k.startsWith("vg-pending"))
      check(Array.isArray(v) && v.every((j) => Array.isArray(j.moves)));
  }
  const f = data.forge;
  check(f === null || (f && Array.isArray(f.history)));
  if (f) {
    verifyProfile(f);
    verifyProfile(f.previous);
    for (const rec of [...f.history, ...(f.pending ? [f.pending] : [])]) {
      check(
        Array.isArray(rec.files) &&
          rec.files.length &&
          rec.files.every((t) => typeof t?.name === "string") &&
          (!rec.points ||
            (Array.isArray(rec.points) &&
              rec.points.every((p) => Array.isArray(p)))),
      );
    }
  }
  return data;
}
const el = (id) => document.getElementById(id);
export function vault(busy) {
  const note = el("vaultNote"),
    pick = el("vaultFile");
  let locked = false;
  async function run(action) {
    if (locked || busy()) {
      note.textContent = "Finish the move or pause training first.";
      return;
    }
    locked = true;
    note.textContent = "Reading the vault…";
    let db;
    try {
      db = await connect();
      await action(db);
    } catch (err) {
      note.textContent =
        err.message ||
        "Storage unavailable. Try a browser with site storage enabled.";
    } finally {
      db?.close();
      locked = false;
    }
  }
  el("vaultSave").onclick = () =>
    run(async (db) => {
      const data = {
        format: "gambit-3",
        created: Date.now(),
        local: local(),
        forge: (await access(db)) ?? null,
      };
      const blob = new Blob(
        [
          JSON.stringify(data, (_, x) =>
            x instanceof Float32Array ? Array.from(x) : x,
          ),
        ],
        { type: "application/json" },
      );
      const a = document.createElement("a");
      a.download =
        "Gambit-vault-" + new Date().toISOString().slice(0, 10) + ".json";
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      note.textContent =
        "Saved " + profiles().length + " player(s) and shared training data.";
    });
  el("vaultLoad").onclick = () => pick.click();
  pick.onchange = () =>
    run(async (db) => {
      const file = pick.files[0];
      pick.value = "";
      if (!file || file.size > 160 * 1024 * 1024)
        throw Error("Choose a Gambit vault under 160 MB.");
      const data = validate(JSON.parse(await file.text()));
      await restore(db, data, note);
    });
}
export function enableRecovery() {
  startBackups(local);
  registerRestore((db, data, note) => restore(db, validate(data), note));
}
async function restore(db, data, note) {
  if (
    !confirm(
      "Replace all local players and shared training with " +
        data.local[court].players.length +
        " player(s) from this backup? This will reload Gambit.",
    )
  ) {
    note.textContent = "Restore cancelled.";
    return;
  }
  // Recovery points belong to the previous profile numbers. Include
  // them in rollback until IndexedDB has committed the Forge model.
  const updates = new Map();
  for (const key of Object.keys(localStorage)) {
    if (
      allowed(key) ||
      key === "vg-tree-state" ||
      key === "vg-tree-run" ||
      /^vg-(recovery|checkpoints|arena-pairs|arena-ratings|advanced)(-\d+)?$/.test(
        key,
      )
    )
      updates.set(key, null);
  }
  for (const [key, value] of Object.entries(data.local))
    updates.set(key, JSON.stringify(value));
  updates.set(court + "-backup", null);
  const undo = replaceEntries(localStorage, updates);
  try {
    await access(db, data.forge);
  } catch {
    undo();
    throw Error("Restore failed. Previous data retained. Check storage space.");
  }
  try {
    localStorage.setItem(court + "-backup", JSON.stringify(data.local[court]));
  } catch {}
  location.reload();
}
