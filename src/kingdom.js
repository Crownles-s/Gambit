import { progressPanel } from "./progressPanel.js";
import { observatory } from "./study.js";
import { styleLabel } from "./stylePlay.js";
import {
  player,
  profiles,
  createPlayer,
  switchPlayer,
  persist,
} from "./record.js";
import { practice } from "./academy.js";
const el = (id) => document.getElementById(id);
const levels = ["gentle", "classic", "deep"];
const titles = ["Page", "Squire", "Knight", "Champion"];
const uniforms = [
  ["oak", "Walnut", 0],
  ["grove", "Sherwood", 20],
  ["night", "Moonstone", 60],
  ["ruby", "Crimson", 120],
  ["tide", "Fjord", 0],
  ["heath", "Heather", 0],
];
function element(tag, text, cls) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
function stats() {
  observatory(player());
  progressPanel();
  const p = player(),
    xp = p.played * 5 + p.wins * 15 + p.solved * 10;
  const rank = xp < 20 ? 0 : xp < 60 ? 1 : xp < 120 ? 2 : 3;
  const stage = p.stage || 0;
  el("rankName").textContent = titles[rank] + " · " + xp + " XP";
  el("rankNext").textContent =
    rank === 3
      ? "All boards unlocked"
      : uniforms[rank + 1][2] - xp + " XP to " + titles[rank + 1];
  el("rankMeter").value = xp;
  el("rankMeter").max = rank === 3 ? xp : uniforms[rank + 1][2];
  for (const [id, v] of [
    ["courtPlayed", p.played],
    ["courtWins", p.wins],
    ["courtSolved", p.solved],
  ])
    el(id).textContent = v;
  el("challenge").textContent =
    stage === 3
      ? "Crown won · Play Deep"
      : "Stage " + (stage + 1) + " · " + levels[stage];
  el("palette").replaceChildren(
    ...uniforms.map(([id, label, threshold]) => {
      const button = element("button", label);
      button.dataset.swatch = id;
      button.disabled = xp < threshold;
      button.setAttribute("aria-pressed", String(id === p.theme));
      if (button.disabled) button.append(element("small", threshold + " XP"));
      button.onclick = () => {
        p.theme = id;
        document.body.dataset.theme = id;
        persist();
        stats();
      };
      return button;
    }),
  );
  const games = p.archive
    .filter((g) => g.versusBot)
    .slice(0, 15)
    .reverse();
  el("recent").replaceChildren(
    ...games.map((g) => {
      const bar = element("span", g.outcome[0]);
      bar.dataset.outcome = g.outcome;
      bar.title = g.mode + " · " + g.outcome;
      return bar;
    }),
  );
  if (!games.length)
    el("recent").textContent = "Finish your first duel to start the chart.";
}
export function setupKingdom(launch, review) {
  document.body.dataset.theme = player().theme;
  const modal = el("kingdom");
  el("courtWindow").onchange = el("courtSide").onchange = progressPanel;
  const refresh = () => {
    if (modal.open) {
      stats();
    }
  };
  el("academy").addEventListener("close", refresh);
  window.addEventListener("gambit-reviewed", refresh);
  function showArchive() {
    const query = el("archiveSearch").value.toLowerCase().trim();
    const games = player().archive.filter((g) =>
      [g.mode, g.outcome, g.opening, g.result, g.pgn]
        .join(" ")
        .toLowerCase()
        .includes(query),
    );
    el("archiveList").replaceChildren(
      ...games.map((g) => {
        const line = element("div", "", "archiveRow");
        const label = element(
          "div",
          g.mode + " · " + (g.mode === "Local" ? g.result : g.outcome),
        );
        label.append(
          element(
            "small",
            new Date(g.time).toLocaleDateString() +
              " · " +
              (g.opening || g.plies + " plies"),
          ),
        );
        const study = element("button", "Review"),
          save = element("button", "PGN");
        study.disabled = !g.plies || g.plies > 600;
        study.onclick = () => {
          modal.close();
          review(g.pgn);
        };
        save.onclick = () => {
          const a = element("a", "");
          a.href = URL.createObjectURL(
            new Blob([g.pgn], { type: "application/x-chess-pgn" }),
          );
          a.download = "Gambit-" + g.time + ".pgn";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 20000);
        };
        line.append(label, study, save);
        return line;
      }),
    );
    if (!games.length) el("archiveList").textContent = "No matching games yet.";
  }
  el("archiveSearch").oninput = showArchive;
  function showStyle() {
    el("styleFacts").textContent = styleLabel(player().style);
    el("styleClear").disabled = !player().style?.moves;
  }
  el("styleClear").onclick = () => {
    if (
      !confirm(
        "Forget the active player’s move tendencies? Your archive and lessons will stay.",
      )
    )
      return;
    delete player().style;
    persist();
    showStyle();
  };
  el("openKingdom").onclick = () => {
    showStyle();
    el("profileList").replaceChildren(
      ...profiles().map((p, i) => new Option(p.name, i, false, p === player())),
    );
    el("profileNote").textContent = "";
    el("archiveSearch").value = "";
    stats();
    showArchive();
    modal.showModal();
  };
  el("profileList").onchange = (e) => {
    switchPlayer(Number(e.target.value));
    location.reload();
  };
  el("newProfile").onsubmit = (e) => {
    e.preventDefault();
    if (createPlayer(el("profileName").value)) {
      location.reload();
      return;
    }
    el("profileNote").textContent = "Choose another name.";
  };
  el("challenge").onclick = () => {
    modal.close();
    launch(levels[player().stage || 0] || "deep");
  };
  el("trainPuzzle").onclick = () => {
    modal.close();
    practice();
  };
}
