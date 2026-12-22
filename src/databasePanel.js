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
function connect() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("gambit-training", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("profiles");
    request.onerror = request.onblocked = () =>
      reject(Error("Storage unavailable"));
    request.onsuccess = () => resolve(request.result);
  });
}
function access(db, profile) {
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

export function databasePanel() {
  const input = el("archives"),
    button = el("runDatabase"),
    status = el("databaseStatus"),
    reset = el("resetDatabase"),
    progress = el("databaseProgress");
  let job,
    db,
    loaded = false,
    profile = null,
    synced,
    storage = "on this device";
  function refresh() {
    const busy = !!job;
    input.disabled = el("selfTab").disabled = busy;
    reset.disabled = busy || !profile;
    button.disabled = !loaded || (!busy && !input.files.length);
    button.textContent = busy ? "Stop training" : "Train from games";
    el("databaseCount").textContent =
      number(profile?.games || 0) + " games studied · " + storage;
  }
  async function init() {
    try {
      db = await connect();
      profile = (await access(db)) || null;
      synced = null;
    } catch {
      storage = "session only";
    }
    loaded = true;
    refresh();
  }
  init();
  async function keep(next) {
    profile = next;
    synced = null;
    if (db) {
      storage = "saving…";
      refresh();
      try {
        await access(db, next);
        storage = "on this device";
      } catch {
        storage = "session only";
      }
    }
    refresh();
  }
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
    const files = Array.from(input.files);
    el("fileInfo").textContent = files.length
      ? (files.length === 1 ? files[0].name : files.length + " files") +
        " · " +
        size(files.reduce((n, f) => n + f.size, 0))
      : "PGN · TXT · PGN.GZ · PGN.ZST";
    progress.value = 0;
    status.textContent = files.length
      ? "Ready to study. Files stay on this device."
      : "Select files to begin.";
    reset.textContent = "Reset database training";
    refresh();
  };
  function stop(message) {
    if (!job) return;
    job.terminate();
    job = null;
    status.textContent = message || "Stopped. Latest checkpoint kept.";
    refresh();
  }
  reset.onclick = () => {
    if (reset.textContent !== "Confirm reset") {
      reset.textContent = "Confirm reset";
      return;
    }
    reset.textContent = "Reset database training";
    keep(null);
    progress.value = 0;
    status.textContent = "Database training cleared.";
  };
  button.onclick = () => {
    if (job) return stop();
    progress.value = 0;
    reset.textContent = "Reset database training";
    status.textContent = "Preparing Jonathan…";
    try {
      const session = (job = new DatabaseWorker());
      refresh();
      session.onmessage = ({ data }) => {
        if (job !== session) return;
        if (data.error) return stop(data.error);
        if (data.profile) keep(data.profile);
        const { learned, skipped, bytes, total, file, done, errors } = data;
        progress.value = done ? 1 : Math.min(0.99, bytes / Math.max(1, total));
        const counts =
          number(learned) + " learned · " + number(skipped) + " skipped";
        if (done)
          stop(
            (errors.length
              ? "Finished with errors"
              : learned
                ? "Complete"
                : "No usable games") +
              " · " +
              counts +
              (errors.length ? " · " + errors.join(" · ") : ""),
          );
        else
          status.textContent =
            file + " · " + size(bytes) + " / " + size(total) + " · " + counts;
      };
      session.onerror = () =>
        stop("Could not run the trainer. Try a current desktop browser.");
      session.postMessage({
        files: Array.from(input.files),
        url: asset("./policy.bin"),
        prior: profile,
      });
    } catch (e) {
      job?.terminate();
      job = null;
      status.textContent = e.message;
      refresh();
    }
  };
  return {
    stop,
    forWorker(worker) {
      if (synced === worker) return undefined;
      synced = worker;
      return profile;
    },
  };
}
