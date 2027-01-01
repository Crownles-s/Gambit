import { connect, access } from "./databasePanel.js";
import { scope } from "./record.js";

const slots = {
  upgrade: "Before upgrade",
  training: "Before training",
  daily: "Daily",
  manual: "Manual",
};
const key = (id) => "vault-" + id;
const el = (id) => document.getElementById(id);
function diagnostics() {
  try {
    const data = JSON.parse(localStorage.getItem("vg-diagnostics"));
    if (Array.isArray(data))
      return data.filter((v) => typeof v === "string").slice(-12);
  } catch {}
  return [];
}
function log(reason) {
  try {
    localStorage.setItem(
      "vg-diagnostics",
      JSON.stringify([
        ...diagnostics().slice(-11),
        new Date().toISOString() + " " + reason,
      ]),
    );
  } catch {}
}
async function snapshot(db, id, value) {
  if (!Object.hasOwn(slots, id)) throw Error("Unknown backup");
  return new Promise((resolve, reject) => {
    const tx = db.transaction(
        "profiles",
        value === undefined ? "readonly" : "readwrite",
      ),
      store = tx.objectStore("profiles");
    const request =
      value === undefined
        ? store.get(key(id))
        : value === null
          ? store.delete(key(id))
          : store.put(value, key(id));
    tx.oncomplete = () => resolve(request.result);
    tx.onabort = () => reject(tx.error);
  });
}
let capture;
export function startBackups(local) {
  window.addEventListener("error", () => log("Application error"));
  window.addEventListener("unhandledrejection", () =>
    log("Unhandled operation"),
  );
  capture = async (id) => {
    const created = Date.now(),
      entries = structuredClone(local());
    const db = await connect();
    try {
      const forge = (await access(db)) ?? null;
      await snapshot(db, id, {
        format: "gambit-3",
        created,
        local: entries,
        forge,
      });
      localStorage.setItem(key(id), String(created));
    } finally {
      db.close();
    }
  };
  const failed = () =>
    log("Backup failed. Check storage space and saved data.");
  window.addEventListener("gambit-before-training", () =>
    capture("training").catch(failed),
  );
  try {
    const version = el("edition").textContent.split(" · ")[1];
    const previous = localStorage.getItem("vg-lastVersion");
    const mark = () => localStorage.setItem("vg-lastVersion", version);
    const daily = () => {
      if (
        Date.now() - Number(localStorage.getItem(key("daily")) || 0) >=
        86400000
      )
        capture("daily").catch(failed);
    };
    if (
      previous !== version &&
      (previous ||
        localStorage.getItem("gambit-court-v1") ||
        localStorage.getItem("vg-tree"))
    ) {
      capture("upgrade").then(mark).catch(failed);
    } else {
      mark();
      setTimeout(daily, 3000);
    }
    setInterval(daily, 3600000);
    const notice = el("recoveryNotice");
    const arena =
      localStorage.getItem(scope("vg-advanced")) ||
      localStorage.getItem(scope("vg-arena-pairs"));
    if (arena || localStorage.getItem("vg-tree-state") === '"running"') {
      notice.hidden = false;
      notice.textContent = arena
        ? "Resume Arena ›"
        : "Review interrupted training ›";
      notice.onclick = () => {
        notice.hidden = true;
        el(arena ? "openArena" : "train").click();
        if (!arena) el("toTree").click();
      };
    }
  } catch {
    failed();
  }
}
export function backupPanel(page, busy) {
  const box = document.createElement("section");
  box.id = "backupPanel";
  box.innerHTML = `<strong>Recovery</strong><p>Each slot holds one vault for all players. Clearing individual items leaves these copies intact.</p>
    <select aria-label="Backup slot"></select><button>Back up now</button><button>Restore</button><button>Delete backup</button>
    <p role="status"></p><details><summary>Local diagnostics</summary><pre></pre><button>Clear diagnostics</button></details>`;
  page.append(box);
  const picker = box.querySelector("select"),
    status = box.querySelector("[role=status]");
  const [save, restore, remove, clear] = box.querySelectorAll("button");
  function draw() {
    const id = picker.value;
    picker.replaceChildren(
      ...Object.entries(slots).map(([k, name]) => {
        let date;
        try {
          date = Number(localStorage.getItem(key(k)));
        } catch {}
        return new Option(
          name + (date ? " · " + new Date(date).toLocaleString() : ""),
          k,
        );
      }),
    );
    picker.value = id || "manual";
    box.querySelector("pre").textContent =
      diagnostics().join("\n") || "No recent errors.";
  }
  clear.onclick = () => {
    try {
      localStorage.removeItem("vg-diagnostics");
      draw();
    } catch {
      status.textContent = "Storage unavailable.";
    }
  };
  async function run(action) {
    if (busy()) {
      status.textContent = "Finish the move or pause training first.";
      return;
    }
    const id = picker.value;
    save.disabled = restore.disabled = remove.disabled = true;
    let db;
    try {
      if (action === "save") {
        await capture("manual");
        picker.value = "manual";
        status.textContent = "Manual backup saved.";
      } else {
        db = await connect();
        if (action === "delete") {
          if (!confirm("Delete this backup for all players?")) return;
          await snapshot(db, id, null);
          localStorage.removeItem(key(id));
          status.textContent = "Backup deleted.";
        } else {
          const data = await snapshot(db, id);
          if (!data) {
            status.textContent = "No backup in this slot.";
            return;
          }
          if (busy()) throw Error();
          await restoreBackup(db, data, status);
        }
      }
    } catch (e) {
      log("Recovery operation failed");
      status.textContent =
        e?.message || "Recovery failed. Check storage space.";
    } finally {
      db?.close();
      save.disabled = restore.disabled = remove.disabled = false;
      draw();
    }
  }
  save.onclick = () => run("save");
  restore.onclick = () => run("restore");
  remove.onclick = () => run("delete");
  return draw;
}
let restoreBackup;
export function registerRestore(handler) {
  restoreBackup = handler;
}
