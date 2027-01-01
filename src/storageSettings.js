import { backupPanel } from "./backups.js";
import { scope, player, persist } from "./record.js";
import { replaceEntries } from "./storage.js";
import { connect, access } from "./databasePanel.js";

function format(bytes) {
  return bytes < 1024
    ? bytes + " B"
    : bytes < 1048576
      ? (bytes / 1024).toFixed(1) + " KiB"
      : (bytes / 1048576).toFixed(2) + " MiB";
}
function size(text) {
  return new TextEncoder().encode(text || "").length;
}
function element(tag, text) {
  const item = document.createElement(tag);
  item.textContent = text;
  return item;
}
export function storagePage(page, busy) {
  page.id = "storageSettings";
  const open = element("button", "Open storage folder");
  open.id = "openStorage";
  const native = typeof window.gambitOpenStorage === "function";
  open.disabled = !native;
  const info = element(
    "p",
    native
      ? "%APPDATA%\\GambitChess"
      : "Browser data is managed by this browser. Folder access requires the Windows app.",
  );
  const list = element("div"),
    message = element("p", "");
  message.setAttribute("role", "status");
  open.onclick = async () => {
    try {
      await window.gambitOpenStorage();
      message.textContent = "Opened the Gambit folder.";
    } catch {
      message.textContent =
        "Cannot open Explorer. Enter %APPDATA%\\GambitChess in File Explorer.";
    }
  };
  page.append(open, info, list, message);
  const refreshBackups = backupPanel(page, busy);
  let generation = 0;
  return async function draw() {
    refreshBackups();
    const token = ++generation;
    list.replaceChildren();
    message.textContent =
      "Estimated data sizes. Deleting data reloads Gambit. Export anything you want to keep first.";
    function item(label, bytes, erase) {
      const line = element("div", ""),
        button = element("button", "Delete");
      button.disabled = !bytes;
      button.setAttribute("aria-label", "Delete " + label);
      line.append(
        element("span", label),
        element("small", format(bytes)),
        button,
      );
      list.append(line);
      button.onclick = async () => {
        if (busy()) {
          message.textContent =
            "Stop training and close active matches before deleting data.";
          return;
        }
        if (
          !confirm(
            "Delete " + label + "? This cannot be undone. Gambit will reload.",
          )
        )
          return;
        button.disabled = true;
        try {
          await erase();
          location.reload();
        } catch {
          message.textContent =
            "Could not remove " + label + ". Check storage access.";
          button.disabled = false;
        }
      };
    }
    try {
      const used = Object.keys(localStorage).reduce(
        (n, k) => n + 2 * (k.length + (localStorage.getItem(k)?.length || 0)),
        0,
      );
      list.append(
        element(
          "p",
          "Browser local storage · about " +
            format(used) +
            (used >= 4 * 1024 * 1024
              ? " · High usage. Export a vault before starting another series."
              : ""),
        ),
      );
      const local = (names) => names.map((key) => scope("vg-" + key));
      function group(title, keys) {
        const total = keys.reduce(
          (sum, k) => sum + size(localStorage.getItem(k)),
          0,
        );
        item(title, total, () =>
          replaceEntries(localStorage, new Map(keys.map((k) => [k, null]))),
        );
      }
      list.append(element("strong", player().name + " · this player"));
      group(
        "Arena results and paused series",
        local(["arena-ratings", "arena-ledger", "advanced", "arena-pairs"]),
      );
      group("Arena presets", local(["arena-presets"]));
      group(
        "Saved duel and recovery copies",
        local(["game", "recovery", "checkpoints"]),
      );
      group("Learned corrections", local(["lessons-v1"]));
      const owner = player();
      const positions = owner.positions;
      item(
        "Saved positions",
        positions?.length ? size(JSON.stringify(positions)) : 0,
        () => {
          owner.positions = [];
          if (!persist()) {
            owner.positions = positions;
            throw Error();
          }
        },
      );
      item(
        "Game library and reviews",
        owner.archive.length ? size(JSON.stringify(owner.archive)) : 0,
        () => {
          const previous = owner.archive;
          owner.archive = [];
          if (!persist()) {
            owner.archive = previous;
            throw Error();
          }
        },
      );
      list.append(element("strong", "Shared across players"));
      group("Training history", [
        "vg-tree-history",
        "vg-tree-decision",
        "vg-tree-state",
      ]);
      group("Local network, checkpoints and training series", [
        "vg-tree",
        "vg-tree-revert",
        "vg-tree-checkpoints",
        "vg-tree-choice",
        "vg-tree-run",
      ]);
      group("Display, audio and search settings", [
        "vg-courtOptions",
        "vg-sound",
        "vg-premoves",
        "vg-budget",
        "vg-clock",
        "vg-finish",
        "vg-borderless",
        "vg-tree-style",
        "vg-tree-ponder",
        "vg-tree-background",
        "vg-tree-coach",
      ]);
      const db = await connect();
      try {
        const forge = await access(db);
        if (generation === token)
          item(
            "Forge model, history and pending imports",
            forge ? size(JSON.stringify(forge)) : 0,
            async () => {
              const handle = await connect();
              try {
                await access(handle, null);
              } finally {
                handle.close();
              }
            },
          );
      } finally {
        db.close();
      }
    } catch {
      message.textContent = "Some storage is unavailable in this browser.";
    }
  };
}
