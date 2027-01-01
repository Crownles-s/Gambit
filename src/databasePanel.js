import { Chess } from "chess.js";
import { LocalEngine } from "./stockfish.js";
import { runTrial } from "./trial.js";
import DatabaseWorker from "./databaseWorker.js?worker&inline";
import { asset } from "./assets.js";

const el = (id) => document.getElementById(id);
const number = (n) => n.toLocaleString();
function size(n) {
  const unit = Math.min(
    4,
    Math.floor(Math.log(Math.max(1, n)) / Math.log(1024)),
  );
  return (
    (n / 1024 ** unit).toFixed(unit ? 1 : 0) +
    " " +
    ["B", "KiB", "MiB", "GiB", "TiB"][unit]
  );
}
export function connect() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("gambit-training", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("profiles");
    request.onerror = request.onblocked = () =>
      reject(Error("Storage unavailable"));
    request.onsuccess = () => resolve(request.result);
  });
}
export function access(db, profile) {
  return new Promise((resolve, reject) => {
    const read = profile === undefined;
    const tx = db.transaction("profiles", read ? "readonly" : "readwrite");
    const store = tx.objectStore("profiles"),
      key = "GSP2-v1";
    const req = read
      ? store.get(key)
      : profile
        ? store.put(profile, key)
        : store.delete(key);
    tx.oncomplete = () => resolve(req.result);
    tx.onabort = () => reject(tx.error);
  });
}

import { encodeProfile, decodeProfile, sameFiles } from "./forge.js";

const pct = (x) => (100 * x).toFixed(1) + "%";
const summary = (r) =>
  number(r.learned) + " learned · " + number(r.skipped) + " skipped";
const title = (r) =>
  r.files[0].name + (r.files.length > 1 ? " + " + (r.files.length - 1) : "");
const empty = () => ({ games: 0, rows: [] });
function plot(r) {
  const n = r?.learned || 0,
    points = r?.points || [];
  el("forgeUnit").textContent = r?.arena ? "Moves" : "Games";
  el("forgeRate").textContent = r?.arena ? "Moves/s" : "Games/s";
  el("forgeGames").textContent = number(n);
  el("forgeHits").textContent = n ? pct(r.hits / n) : "—";
  el("forgeLoss").textContent = n ? (r.loss / n).toFixed(2) : "—";
  el("forgeSpeed").textContent =
    n && r.ms ? ((1000 * n) / r.ms).toFixed(1) : "—";
  el("forgePlot").hidden = !points.length;
  const cap = Math.max(1, Math.ceil(Math.max(...points.map((p) => p[2]))));
  el("lossScale").textContent = "Loss · 0–" + cap;
  for (const [id, col, max] of [
    ["hitsPlot", 1, 1],
    ["lossPlot", 2, cap],
  ]) {
    const dots = points.map((p) => [
      (360 * p[0]) / n,
      61 - (58 * p[col]) / max,
    ]);
    if (dots.length === 1) dots.unshift([0, dots[0][1]]);
    el(id).setAttribute("points", dots.map((p) => p.join(",")).join(" "));
  }
  el("databaseProgress").value = r?.finished
    ? 1
    : r
      ? Math.min(0.99, r.bytes / Math.max(1, r.total))
      : 0;
}

export function databasePanel() {
  let teacher, trial;
  const teacherChoice = el("teacher");
  el("benchmark").onclick = async () => {
    if (trial) {
      trial.abort();
      return;
    }
    trial = new AbortController();
    render();
    try {
      await runTrial(
        profile.rows,
        trial.signal,
        (t) => (el("trialStatus").textContent = t),
      );
    } catch (e) {
      el("trialStatus").textContent = e.message;
    } finally {
      trial = null;
      render();
    }
  };
  const input = el("archives"),
    button = el("runDatabase"),
    status = el("databaseStatus"),
    reset = el("resetDatabase"),
    undo = el("undoModel"),
    finish = el("finishRun"),
    importer = el("modelInput");
  let db,
    loaded = false,
    storage = "on this device",
    job,
    synced,
    pausing = false,
    profile = empty(),
    pending,
    previous,
    history = [],
    revision = 0;
  const files = () => Array.from(input.files);
  function render() {
    const busy = !!job,
      locked = busy || !loaded;
    const selected = files(),
      match = pending && sameFiles(selected, pending.files);
    teacherChoice.disabled = !!pending || locked || !!trial;
    if (pending) teacherChoice.value = String(pending.nodes || 0);
    el("benchmark").disabled = locked || !!pending;
    el("benchmark").textContent = trial
      ? "Stop check"
      : "Check Forge policy";
    input.disabled = locked || !!trial;
    el("selfTab").disabled = busy || !!trial;
    for (const id of [
      "importModel",
      "undoModel",
      "resetDatabase",
      "exportModel",
    ])
      el(id).disabled = locked || !!pending || !!trial;
    undo.disabled ||= !previous;
    reset.disabled ||= !profile.games;
    el("exportModel").disabled ||= !profile.games;
    button.textContent = busy
      ? pausing
        ? "Saving…"
        : "Pause training"
      : pending
        ? "Resume training"
        : "Train from games";
    button.disabled =
      !!trial ||
      pausing ||
      !loaded ||
      (!busy && (pending ? !match : !selected.length));
    finish.hidden = busy || !pending;
    el("fileInfo").textContent = selected.length
      ? (selected.length === 1
          ? selected[0].name
          : selected.length + " files") +
        " · " +
        size(selected.reduce((n, f) => n + f.size, 0))
      : "PGN · TXT · PGN.GZ · PGN.ZST";
    el("databaseCount").textContent =
      number(profile.games) + " games studied · " + storage;
    const r = pending || history[0];
    plot(r);
    el("forgeState").textContent = busy
      ? "Training"
      : pending
        ? "Paused"
        : r
          ? "Last run"
          : "Ready";
    if (pending && !busy)
      status.textContent =
        "Paused · " +
        summary(pending) +
        (match
          ? ""
          : " · Select the original files in order, starting with " +
            title(pending) +
            ".");
    el("runList").replaceChildren(
      ...history.map((r) => {
        const li = document.createElement("li");
        const label = document.createElement("strong");
        label.textContent =
          title(r) + " · " + new Date(r.finished).toLocaleDateString();
        li.append(
          label,
          summary(r) +
            (r.learned
              ? " · " +
                pct(r.hits / r.learned) +
                " · loss " +
                (r.loss / r.learned).toFixed(2)
              : "") +
            " · " +
            r.result,
        );
        return li;
      }),
    );
    if (!history.length)
      el("runList").textContent = "Completed runs will appear here.";
  }
  async function keep() {
    synced = null;
    const version = ++revision;
    if (!db) {
      render();
      return;
    }
    storage = "saving…";
    render();
    try {
      await access(db, { ...profile, pending, history, previous });
      if (version === revision) storage = "on this device";
    } catch {
      if (version === revision) storage = "session only";
    }
    if (version === revision) render();
  }
  (async () => {
    try {
      db = await connect();
      const value = await access(db);
      if (value) {
        profile = { games: value.games, rows: value.rows };
        pending = value.pending;
        previous = value.previous;
        history = value.history || [];
        synced = null;
      }
    } catch {
      storage = "session only";
    }
    loaded = true;
    render();
  })();
  function mode(database) {
    el("selfTab").setAttribute("aria-pressed", String(!database));
    el("databaseTab").setAttribute("aria-pressed", String(database));
    el("databasePanel").hidden = !database;
    el("selfPanel").hidden = database;
    el("training").scrollTop = 0;
  }
  el("selfTab").onclick = () => mode(false);
  el("databaseTab").onclick = () => mode(true);
  input.onchange = () => {
    reset.textContent = "Reset database training";
    status.textContent = files().length
      ? "Ready to study. Files stay on this device."
      : "Select files to begin.";
    render();
  };
  function stop() {
    trial?.abort();
    if (!job || pausing) return;
    pausing = true;
    job.postMessage({ pause: true });
    render();
  }
  function end() {
    teacher?.close();
    teacher = null;
    job?.terminate();
    job = null;
    pausing = false;
  }
  function complete(result) {
    const r = pending;
    history = [
      {
        ...r,
        result: (r.nodes ? "Stockfish · " : "Played · ") + result,
        finished: Date.now(),
      },
      ...history,
    ].slice(0, 20);
    pending = null;
    status.textContent =
      result +
      " · " +
      summary(r) +
      (r.errors.length ? " · " + r.errors.join(" · ") : "");
    keep();
  }
  finish.onclick = () => complete("Ended early");
  function start() {
    if (job) return stop();
    if (
      !loaded ||
      !files().length ||
      (pending && !sameFiles(files(), pending.files))
    )
      return;
    reset.textContent = "Reset database training";
    if (!pending) {
      previous = profile;
      pending = {
        nodes: Number(teacherChoice.value),
        files: files().map(({ name, size, lastModified }) => ({
          name,
          size,
          lastModified,
        })),
        total: files().reduce((n, f) => n + f.size, 0),
        index: 0,
        ordinal: 0,
        bytes: 0,
        ms: 0,
        learned: 0,
        skipped: 0,
        hits: 0,
        loss: 0,
        points: [],
        errors: [],
        base: profile.games,
      };
    }
    status.textContent = pending.ordinal
      ? "Finding the saved game…"
      : "Preparing Jonathan…";
    try {
      window.dispatchEvent(new Event("gambit-before-training"));
      const session = (job = new DatabaseWorker());
      render();
      const fail = (message) => {
        end();
        keep();
        status.textContent = message;
      };
      session.onerror = () => {
        if (job === session)
          fail("Trainer stopped. Resume from the saved game.");
      };
      session.onmessage = async ({ data }) => {
        if (session !== job) return;
        if (data.fen) {
          try {
            if (!teacher) {
              teacher = new LocalEngine(true);
              await teacher.init();
            }
            if (job !== session) return;
            const result = await teacher.search(new Chess(data.fen), {
              nodes: pending.nodes,
            });
            if (job === session) session.postMessage({ reply: result.move });
          } catch (e) {
            if (job === session)
              fail("Stockfish stopped. Resume to retry. " + e.message);
          }
          return;
        }
        if (data.error) return fail(data.error);
        pending = data.run;
        profile = { games: pending.base + pending.learned, rows: data.rows };
        if (data.state !== "running") end();
        if (data.state === "complete") {
          complete(
            pending.errors.length
              ? "Finished with errors"
              : pending.learned
                ? "Complete"
                : "No usable games",
          );
          return;
        }
        status.textContent =
          pending.files[pending.index].name +
          " · " +
          size(pending.bytes) +
          " / " +
          size(pending.total) +
          " · " +
          summary(pending);
        keep();
      };
      session.postMessage({
        files: files(),
        url: asset("./policy.bin"),
        prior: profile.rows,
        run: pending,
      });
    } catch (e) {
      end();
      render();
      status.textContent = e.message;
    }
  }
  button.onclick = start;
  function replace(next, message) {
    previous = profile;
    profile = next;
    reset.textContent = "Reset database training";
    status.textContent = message;
    keep();
  }
  undo.onclick = () =>
    replace(previous, "Restored the previous database weights.");
  reset.onclick = () => {
    if (reset.textContent !== "Confirm reset") {
      reset.textContent = "Confirm reset";
      return;
    }
    previous = null;
    profile = empty();
    history = [];
    reset.textContent = "Reset database training";
    status.textContent = "Database weights and history cleared.";
    keep();
  };
  el("exportModel").onclick = () => {
    const a = document.createElement("a");
    a.download = "Jonathan-Forge.json";
    a.href = URL.createObjectURL(
      new Blob([encodeProfile(profile)], { type: "application/json" }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  el("importModel").onclick = () => importer.click();
  importer.onchange = async () => {
    const file = importer.files[0];
    importer.value = "";
    if (!file || pending) return;
    const before = revision;
    try {
      if (file.size > 20 * 1024 * 1024) throw Error();
      const model = decodeProfile(await file.text());
      if (before === revision && !pending)
        replace(
          model,
          "Imported " +
            number(model.games) +
            " games of training. Restore previous model to undo.",
        );
    } catch {
      status.textContent =
        "Invalid Forge model. Your current weights are unchanged.";
    }
  };
  return {
    stop,
    active: () => !!job || !!trial,
    rows: () => profile.rows,
    canLearn: () => loaded && !pending && !job && !trial,
    async saveArena(rows, record) {
      if (!loaded || pending || job || trial) return false;
      previous = profile;
      profile = { games: profile.games + 1, rows };
      history = [record, ...history].slice(0, 20);
      await keep();
      return storage === "on this device";
    },
    forWorker(worker) {
      if (synced === worker) return undefined;
      synced = worker;
      return profile;
    },
  };
}
