import { localTable } from "./syzygy.js";
import student45 from "../models/mcts-v4.5.json";
import trial from "../docs/v491/results.json";
import historic from "../docs/distill/results.json";
import { fitRating } from "./benchmark.js";
import trained from "./treeWeights.json";
import TreeWorker from "./treeWorker.js?worker&inline";
import { validNet } from "./tree.js";
const el = (id) => document.getElementById(id);
export function treePanel(storage) {
  // Ship the incumbent and at most one tested challenger.
  const models = { trained, student45 };
  const saved = storage.read("tree");
  if (validNet(saved)) models.local = saved;
  const oldChoice = storage.read("tree-choice");
  const selected = ["search44", "distilled"].includes(oldChoice)
    ? "student45"
    : ["baseline", "residual"].includes(oldChoice)
      ? "trained"
      : oldChoice;
  if (selected !== oldChoice) storage.write("tree-choice", selected);
  const defaultName = "trained";
  const picker = el("treeChoice"),
    run = el("treeTrain"),
    note = el("treeNote");
  const rounds = el("treeRounds"),
    revert = el("treeRevert"),
    progress = el("treeProgress");
  let job,
    completed = 0,
    previous = storage.read("tree-revert");
  if (!validNet(previous)) previous = null;
  function buttonText() {
    run.textContent =
      rounds.value === "1"
        ? "Train one game"
        : rounds.value === "0"
          ? "Start continuous training"
          : "Train " + rounds.value + " games";
  }
  rounds.onchange = buttonText;
  picker.value = Object.hasOwn(models, selected)
    ? selected
    : models.local
      ? "local"
      : defaultName;
  const current = () => models[picker.value];
  const delta = trial.training;
  const sign = (n) => (n > 0 ? "+" + n : String(n));
  const calibrate = (score) =>
    fitRating([{ rating: trial.stockfishSettings[0], n: trial.games, score }]);
  const historicalBands = Object.entries(historic.before.levels).map(
    ([rating, score]) => ({ rating: +rating, score, n: 100 }),
  );
  el("treeResult").textContent =
    "3.1 → 4.9.1 trial · 500 games each · " +
    trial.before.points +
    " → " +
    trial.after.points +
    " points · " +
    sign(delta.elo) +
    " Elo (paired 95% interval " +
    delta.interval.join(" to ") +
    "). " +
    (trial.passed ? "Passed the first comparison." : "No promotion.");
  el("treeCalibration").textContent =
    "Stockfish 19 Lite at 1400 · 8 simulations vs 500 nodes per move. Estimated performance " +
    calibrate(trial.before.points) +
    " → " +
    calibrate(trial.after.points) +
    " on this scale. In the separate 40-simulation trial, 3.1 scored " +
    historic.before.points +
    "/500 across five settings (1320–2000), a fitted rating of " +
    fitRating(historicalBands) +
    ". Search budgets differ. These figures do not predict an online rating or rate your local model.";
  function stop(msg = "") {
    job?.terminate();
    job = null;
    picker.disabled = false;
    picker.querySelector('[value="local"]').hidden = !models.local;
    picker.querySelector('[value="local"]').disabled = !models.local;
    rounds.disabled = false;
    revert.hidden = !previous;
    buttonText();
    const model = current();
    note.textContent =
      (model.extra45
        ? model.extra45 + " additional Stockfish positions · "
        : "") +
      (model.distilled
        ? "1M opening games · 40k teacher positions (4k validation) · "
        : "") +
      (model.ratedGames
        ? model.ratedGames.toLocaleString("en-US") + " rated games · "
        : "") +
      (model.coached ? model.coached + " Arena training positions · " : "") +
      model.games +
      " self-play games · " +
      (msg || "Ready");
    el("treeReset").disabled = !models.local;
  }
  function select(value) {
    if (value === "local" && models.local) {
      const option = picker.querySelector('[value="local"]');
      option.hidden = option.disabled = false;
    }
    picker.value = value;
    storage.write("tree-choice", value);
  }
  picker.onchange = () => {
    progress.textContent = "";
    select(picker.value);
    stop();
  };
  revert.onclick = () => {
    if (
      job ||
      !previous ||
      !confirm("Restore the model from before your last training session?")
    )
      return;
    models.local = previous;
    storage.write("tree", previous);
    previous = null;
    storage.write("tree-revert", null);
    select("local");
    progress.textContent = "";
    stop("Restored previous session");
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
    const total = Number(rounds.value);
    const fallback = models.local ?? current();
    completed = 0;
    progress.textContent = "";
    rounds.disabled = true;
    revert.hidden = true;
    const worker = (job = new TreeWorker());
    run.textContent = "Stop";
    picker.disabled = el("treeReset").disabled = true;
    worker.onmessage = async ({ data }) => {
      if(data.probe){
        const tb=await localTable({fen:()=>data.probe});
        if(job===worker)worker.postMessage({reply:true,move:tb?.uci});
        return;
      }
      if (job !== worker) return;
      if (!data.net) {
        note.textContent =
          "Playing · " + data.ply + " / 160 plies · " + data.san;
        return;
      }
      if (!validNet(data.net)) return stop("Update invalid");
      if (completed === 0) {
        previous = fallback;
        storage.write("tree-revert", previous);
      }
      completed++;
      models.local = data.net;
      storage.write("tree", data.net);
      select("local");
      const saved =
        JSON.stringify(storage.read("tree")) === JSON.stringify(data.net);
      progress.textContent =
        completed +
        (total ? " / " + total : "") +
        " completed · " +
        data.result +
        (saved ? " · saved" : " · session only");
      if (!saved || (total && completed >= total))
        return stop(
          saved ? "Training complete" : "Storage unavailable · session paused",
        );
      setTimeout(() => {
        if (job === worker) worker.postMessage(current());
      }, 750);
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
    previous = null;
    storage.write("tree-revert", null);
    progress.textContent = "";
    try {
      localStorage.removeItem("vg-tree");
    } catch {}
    stop();
  };
  el("training").addEventListener("close", () => {
    if (job) stop("Stopped");
  });
  current.mayTrain=()=>!job&&(!models.local||picker.value==="local");
  current.promote=(candidate)=>{
    if(!current.mayTrain()||!validNet(candidate))return false;
    const fallback=current();
    storage.write("tree",candidate);
    if(JSON.stringify(storage.read("tree"))!==JSON.stringify(candidate))return false;
    previous=fallback;
    storage.write("tree-revert",previous);
    models.local=candidate;
    select("local");stop("Arena update active");
    return true;
  };
  current.busy=()=>!!job;
  return current;
}
