import search44 from "../models/mcts-v4.4.json";
import distilled from "../models/mcts-v3.4.json";
import trained from "./treeWeights.json";
import baseline from "../models/mcts-v3.0.json";
import results from "../docs/distill/results.json";
import residual from "../models/mcts-v3.2.json";
import TreeWorker from "./treeWorker.js?worker&inline";
import { validNet } from "./tree.js";
const el = (id) => document.getElementById(id);
export function treePanel(storage) {
  const models = { trained, baseline, residual, distilled, search44 };
  const saved = storage.read("tree");
  if (validNet(saved)) models.local = saved;
  const selected = storage.read("tree-choice");
  const defaultName = results.change.promoted ? "distilled" : "trained";
  const picker = el("treeChoice"),
    run = el("treeTrain"),
    note = el("treeNote");
  let job;
  picker.value = Object.hasOwn(models, selected)
    ? selected
    : models.local
      ? "local"
      : defaultName;
  const current = () => models[picker.value];
  const delta = results.change.elo;
  el("treeResult").textContent =
    "3.1 → 3.4 · 500 games each across five Stockfish settings (final trial) · " +
    results.before.points +
    " → " +
    results.challenger.points +
    " points · " +
    (delta > 0 ? "+" : "") +
    Math.round(delta) +
    " estimated Elo. Paired 95% interval " +
    results.change.interval.map((v) => Math.round(v)).join(" to ") +
    ". Default · " +
    (results.change.promoted ? "3.4" : "3.1") +
    ".";
  function stop(msg = "") {
    job?.terminate();
    job = null;
    picker.disabled = false;
    picker.querySelector('[value="local"]').disabled = !models.local;
    run.textContent = "Train one game";
    const model = current();
    note.textContent =
      (model.distilled
        ? "1M opening games · 40k teacher positions (4k validation) · "
        : "") +
      (model.ratedGames
        ? model.ratedGames.toLocaleString("en-US") + " rated games · "
        : "") +
      model.games +
      " self-play games · " +
      (msg || "Ready");
    el("treeReset").disabled = !models.local;
  }
  function select(value) {
    picker.value = value;
    storage.write("tree-choice", value);
  }
  picker.onchange = () => {
    select(picker.value);
    stop();
  };
  stop();
  run.onclick = () => {
    if (job) return stop("Stopped · unfinished game discarded");
    if (
      models.local &&
      picker.value !== "local" &&
      !confirm(
        "Completing this game will replace the existing local MCTS model. Back up your vault first if you want to keep it. Continue?",
      )
    )
      return;
    const worker = (job = new TreeWorker());
    run.textContent = "Stop";
    picker.disabled = el("treeReset").disabled = true;
    worker.onmessage = ({ data }) => {
      if (job !== worker) return;
      if (!data.net) {
        note.textContent =
          "Playing · " + data.ply + " / 160 plies · " + data.san;
        return;
      }
      if (!validNet(data.net)) return stop("Update invalid");
      models.local = data.net;
      storage.write("tree", data.net);
      select("local");
      stop(
        data.result +
          (JSON.stringify(storage.read("tree")) === JSON.stringify(data.net)
            ? " · saved"
            : " · session only"),
      );
    };
    worker.onerror = () => stop("Worker unavailable");
    worker.postMessage(current());
  };
  el("treeReset").onclick = () => {
    if (
      !confirm(
        "Delete your local MCTS training and switch to the default model?",
      )
    )
      return;
    select(defaultName);
    delete models.local;
    try {
      localStorage.removeItem("vg-tree");
    } catch {}
    stop();
  };
  el("training").addEventListener("close", () => {
    if (job) stop("Stopped");
  });
  return current;
}
