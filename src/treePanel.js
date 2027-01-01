import { saveNetwork } from "./storage.js";
import { resumableRun } from "./autopilot.js";
import { Chess } from "chess.js";
import { LocalEngine } from "./stockfish.js";
import { historyRows, summary, teacherValue, phaseStats } from "./autopilot.js";
import { prefs } from "./gameShell.js";
import { analytics, compatibleCheckpoint } from "./learning74.js";
import { localTable } from "./syzygy.js";
import search50 from "../models/mcts-v5.0.json";
import student45 from "../models/mcts-v4.5.json";
import localMatch from "../docs/local60/results.json";
import trial from "../docs/v491/results.json";
import historic from "../docs/distill/results.json";
import { fitRating } from "./benchmark.js";
import trained from "./treeWeights.json";
import TreeWorker from "./treeWorker.js?worker&inline";
import { defaultNetwork, networkChoice, validNet, upgradePreview } from "./tree.js";
const el = (id) => document.getElementById(id);
export function treePanel(storage, review) {
  // Keep model IDs stable for existing profiles and backups.
  const search53 = { ...search50, search53: true };
  const search56 = { ...search53, search56: true };
  const search57 = { ...search56, search57: true };
  const search592 = { ...search57, search592: true };
  const hybrid60 = { ...search592, hybrid60: true };
  const hybrid65 = { ...hybrid60, hybrid65: true };
  const dual70 = { ...hybrid65, dual70: true };
  const reuse71 = { ...dual70, reuse71:true };
  const cnn72 = { ...reuse71, cnn72:true };
  const tactics73 = { ...cnn72, tactics73:true };
  const learn74 = { ...tactics73, learn74:true };
  const search75 = { ...learn74, search75:true };
  const fusion76 = { ...search75, fusion76:true };
  const large77 = { ...fusion76, large77:true };
  const phase78 = { ...large77, phase78:true };
  const parallel79 = { ...phase78, parallel79:true };
  const search795 = { ...parallel79, search795:true };
  const search799 = { ...search795, search799:true };
  const search7910 = { ...search799, search7910:true };
  const hybrid80 = { ...search7910, hybrid80:true };
  const models = { trained, student45, search50, search53, search56, search57, search592,
    hybrid60, hybrid65, dual70, reuse71, cnn72, tactics73, learn74,
    search75, fusion76, large77, phase78, parallel79, search795, search799,
    search7910, hybrid80 };
  const stored = storage.read("tree-checkpoints");
  let checkpoints = Array.isArray(stored) ? stored.map(item => ({...item,net:upgradePreview(item?.net)})).filter(item =>
    Number.isSafeInteger(item?.time) && validNet(item.net)).slice(0,3) : [];
  const snapshot = el("treeSnapshot"), recover = el("treeRecover");
  function showCheckpoints() {
    el("treeSnapshots").hidden = !checkpoints.length;
    snapshot.replaceChildren(...checkpoints.map(({time,net},i) =>
      new Option(new Date(time).toLocaleString()+" · "+net.games+" games",String(i))));
  }
  function persistNetwork(candidate, fallback, choice) {
    try {
      const prior = models.local ?? fallback;
      let next;
      if (!candidate) next = [];
      else if (prior && (candidate.learn74 || prior.learn74)) {
        next = [{time:Date.now(),net:prior}, ...checkpoints.filter(item =>
          item.net !== candidate && item.net !== prior)].slice(0,3);
      }
      if (!saveNetwork(localStorage,candidate,fallback,choice,next)) return false;
      if (next) {
        checkpoints = next;
        showCheckpoints();
      }
      return true;
    } catch {
      return false;
    }
  }
  const saved = upgradePreview(storage.read("tree"));
  if (validNet(saved)) models.local = saved;
  const oldChoice = storage.read("tree-choice");
  const selected = networkChoice(oldChoice, !!models.local);
  if (oldChoice && selected !== oldChoice)
    storage.write("tree-choice", selected);
  const picker = el("treeChoice"),
    run = el("treeTrain"),
    note = el("treeNote");
  const rounds = el("treeRounds"),
    revert = el("treeRevert"),
    progress = el("treeProgress");
  const decision = el("treeDecision");
  const last = storage.read("tree-decision");
  decision.textContent =
    typeof last === "string" ? last : "No self-play checks yet.";
  const coach = el("treeCoach");
  coach.checked = storage.read("tree-coach") === true;
  coach.onchange = () => storage.write("tree-coach", coach.checked);
  let teacher, resume, paused;
  const pause = el("treePause");
  function unpause() {
    resume?.();
    resume = paused = null;
    pause.textContent = "Pause training";
  }
  pause.onclick = () => {
    if (!job) return;
    if (paused) {
      unpause();
      job.postMessage({ pause: false });
      note.textContent = "Resuming training…";
      storage.write("tree-state", "running");
    } else {
      paused = new Promise((resolve) => {
        resume = resolve;
      });
      job.postMessage({ pause: true });
      pause.textContent = "Resume training";
      note.textContent = "Paused by you · current game held in memory";
      storage.write(
        "tree-state",
        "Paused by you · unfinished game discarded on reload",
      );
    }
  };
  let history = historyRows(storage.read("tree-history"));
  function drawHistory() {
    el("treeSummary").textContent = summary(history);
    el("treeEfficiency").textContent = analytics(history);
    const { rows, focus } = phaseStats(history);
    el("treeFocus").textContent = focus
      ? "Next training focus · " + focus
      : "Autopilot prioritizes uncertain moves until mistakes repeat.";
    el("treePhases").replaceChildren(
      ...rows.map(({ phase, n, misses }) => {
        const item = document.createElement("li");
        item.textContent =
          phase +
          " · " +
          (n ? misses + " / " + n + " disagreed" : "No samples");
        return item;
      }),
    );
    el("treeLog").replaceChildren(
      ...history.map((row) => {
        const li = document.createElement("li");
        li.textContent = row.reason;
        return li;
      }),
    );
  }
  drawHistory();
  const state = storage.read("tree-state");
  if (typeof state === "string")
    progress.textContent =
      state === "running"
        ? "Interrupted · start again from the saved model"
        : state;
  function recordDecision(report, outcome, saved = false) {
    const metrics = report.n
      ? report.trained +
        " trained · " +
        report.n +
        " held out · policy loss " +
        report.before.toFixed(5) +
        " → " +
        report.after.toFixed(5)
      : "Too few distinct positions";
    const extra = report.checked
      ? " · Stockfish loss (" +
        report.checked +
        ") " +
        report.teacherBefore.toFixed(5) +
        " → " +
        report.teacherAfter.toFixed(5)
      : "";
    const value = report.value;
    const evaluation = value
      ? " · Value error (" +
        value.n +
        ") " +
        value.before.toFixed(5) +
        " → " +
        value.after.toFixed(5)
      : "";
    const comparison = report.compared
      ? " \u00b7 " + report.compared + " candidates compared" +
        (saved ? " \u00b7 " + report.step + "\u00d7 learning rate" : "")
      : "";
    const match = report.match;
    const challenge = match
      ? ` · Challenger: ${match.wins} wins, ${match.draws} draws, ${match.losses} losses, ${match.capped} unfinished`
      : "";
    const replay = report.replayed === undefined ? "" :
      " · " + report.replayed + " lessons replayed" +
      (saved ? " · " + report.retained + " retained" : "");
    const reference = report.reference;
    const guard = reference ? " · Reference loss "+reference.before.loss.toFixed(5)+
      " → "+reference.after.loss.toFixed(5)+" · "+reference.after.hits+"/32 first choices" : "";
    const groups = reference?.groups ? Object.entries(reference.groups)
      .map(([name,row])=>" · "+name+" "+row.hits+"/"+row.n).join("") : "";
    decision.textContent = metrics + extra + evaluation + comparison + challenge + replay + guard + groups + " · " + outcome;
    const reason =
      new Date().toLocaleString() +
      " · " +
      (coach.checked ? "Autopilot" : "Self-play") +
      " · " +
      decision.textContent;
    history = historyRows([{ ...report, saved, reason }, ...history]);
    drawHistory();
    if (!storage.write("tree-history", history))
      decision.textContent += " · History unavailable";
    storage.write("tree-decision", decision.textContent);
  }
  let job,
    completed = 0,
    previous = upgradePreview(storage.read("tree-revert"));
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
  picker.value = selected;
  const current = () => models[picker.value];
  const ponder = el("treePonder");
  ponder.checked = storage.read("tree-ponder") === true;
  ponder.onchange = () => storage.write("tree-ponder",ponder.checked);
  current.ponder = () => !!current().reuse71 && ponder.checked;
  const style = el("treeStyle");
  const savedStyle = storage.read("tree-style");
  if (["balanced", "attacking", "positional"].includes(savedStyle)) style.value = savedStyle;
  style.onchange = () => storage.write("tree-style", style.value);
  current.personality = () => current().search592 ? style.value : "balanced";
  const continueRun = el("treeContinue");
  function pendingRun() {
    const record = storage.read("tree-run");
    return resumableRun(record, picker.value, current(), !!previous)
      ? record
      : null;
  }
  function discardRun() {
    storage.write("tree-run", null);
    continueRun.hidden = true;
  }
  const delta = trial.training;
  const sign = (n) => (n > 0 ? "+" + n : String(n));
  const calibrate = (score) =>
    fitRating([{ rating: trial.stockfishSettings[0], n: trial.games, score }]);
  const historicalBands = Object.entries(historic.before.levels).map(
    ([rating, score]) => ({ rating: +rating, score, n: 100 }),
  );
  const { champion, student } = localMatch.models;
  el("treeResult").textContent =
    "Local benchmark · 3.1 scored " +
    champion.points +
    "/500 and 4.5 scored " +
    student.points +
    "/500 against Stockfish Lite 1400. Each played both colors from 250 openings at 8 simulations vs 500 nodes. Search and weights both differ.";
  const earlierTrial =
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
    earlierTrial +
    " Stockfish 19 Lite at 1400 · 8 simulations vs 500 nodes per move. Estimated performance " +
    calibrate(trial.before.points) +
    " → " +
    calibrate(trial.after.points) +
    " on this scale. In the separate 40-simulation trial, 3.1 scored " +
    historic.before.points +
    "/500 across five settings (1320–2000), a fitted rating of " +
    fitRating(historicalBands) +
    ". Search budgets differ. These figures do not predict an online rating or rate your local model.";
  function stop(msg = "") {
    if (job) {
      storage.write("tree-state", msg);
      teacher?.close();
      teacher = null;
    }
    unpause();
    pause.hidden = true;
    coach.disabled = false;
    recover.disabled = false;
    el("treeRestore").disabled = false;
    job?.terminate();
    job = null;
    picker.disabled = false;
    picker.querySelector('[value="local"]').hidden = !models.local;
    picker.querySelector('[value="local"]').disabled = !models.local;
    rounds.disabled = false;
    revert.hidden = !previous;
    buttonText();
    const pending = pendingRun();
    continueRun.hidden = !pending;
    if (pending)
      continueRun.textContent =
        "Continue " +
        (pending.autopilot ? "Autopilot" : "self-play") +
        " · " +
        pending.completed +
        (pending.total ? " / " + pending.total : "") +
        " complete";
    const model = current();
    let description = "";
    el("treeStyleField").hidden = !model.search592;
    ponder.parentElement.hidden = !model.reuse71;
    recover.parentElement.hidden = !model.learn74;
    if (model.hybrid80) description = "8.0 · 1,024-unit NNUE, 128-channel CNN and learned fusion";
    else if (model.search7910) description = "7.9.10 · Coordinated search, adaptive openings and mistake review";
    else if (model.search799) description = "7.9.9 · Selective search, endgames and targeted replay";
    else if (model.search795) description = "7.9.5 · Adaptive tactical search and dual evaluation";
    else if (model.parallel79) description = "7.9 · SIMD evaluation and coordinated search workers";
    else if (model.phase78) description = "7.8 · Opening development, passed pawns and rook endings";
    else if (model.large77) description = "7.7 · GPU-trained NNUE and expanded lesson replay";
    else if (model.fusion76) description = "7.6 · Learned weighting of two position evaluations";
    else if (model.search75) description = "7.5 · Search pruning, aspiration windows and larger cache";
    else if (model.learn74) description = "7.4 · Tactical policy, adaptive lessons and validation checkpoints";
    else if (model.tactics73) description = "7.3 · General policy with a specialist trained on Lichess tactics";
    else if (model.cnn72) description = "7.2 · 96-channel spatial policy with channel attention";
    else if (model.reuse71) description = "7.1 · Search tree reuse and optional pondering";
    else if (model.dual70) description = "7.0 · 512-unit NNUE, residual CNN and independent auxiliary evaluation · " +
      (model.replay65?.length ?? 0) + " saved lessons";
    else if (model.hybrid65) description = "6.5 · 256-unit NNUE and 64-channel residual CNN · " +
      (model.replay65?.length ?? 0) + " saved lessons";
    else if (model.hybrid60) description = "6.0 NNUE evaluation and CNN move policy";
    else if (model.search592) description = "5.9.2 strategic search and challenger matches";
    else if (model.search57) description = "5.7 adaptive time and reply checks";
    else if (model.search56) description = "5.6 hybrid search and spatial value network";
    else if (model.search53) description = "5.3 hybrid search and adaptive learning";
    else if (model.search50) description = "5.0 search and fine-tuned network";
    note.textContent =
      (description ? description + " \u00b7 " : "") +
      (model.large77 ? (model.hybrid80 ? "10M" : "1M") + " Lichess training positions · " + (model.replay65?.length ?? 0) +
        " / 1,024 saved lessons · " : "") +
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
    if (!persistNetwork(previous, null))
      return stop("Restore failed · check available storage");
    models.local = previous;
    previous = null;
    select("local");
    progress.textContent = "";
    discardRun();
    stop("Restored previous session");
  };
  function restorePoint(point) {
    if (!point || !validNet(point.net)) return;
    const backup = models.local ?? current();
    if (!persistNetwork(point.net,backup)) return stop("Restore failed · model unchanged");
    previous = backup;
    models.local = point.net;
    select("local");
    discardRun();
    progress.textContent = "Checkpoint restored · training stopped";
    stop();
  }
  el("treeRestore").onclick = () => {
    if (!job && confirm("Restore this checkpoint and keep the current model for undo?"))
      restorePoint(checkpoints[Number(snapshot.value)]);
  };
  showCheckpoints();
  stop();
  run.onclick = () => start(null);
  continueRun.onclick = () => {
    const pending = pendingRun();
    if (pending && !job) start(pending);
  };
  function start(pending) {
    if (job) return stop("Stopped by you · unfinished game discarded");
    if (
      models.local &&
      picker.value !== "local" &&
      !confirm(
        "An accepted update will replace the existing local MCTS model. Back up your vault first if you want to keep it. Continue?",
      )
    )
      return;
    if (pending) {
      rounds.value = String(pending.total);
      coach.checked = pending.autopilot;
      storage.write("tree-coach", coach.checked);
    } else discardRun();
    continueRun.hidden = true;
    const total = Number(rounds.value);
    const fallback = models.local ?? current();
    let promoted = pending?.promoted ?? false;
    completed = pending?.completed ?? 0;
    progress.textContent = "";
    rounds.disabled = true;
    revert.hidden = true;
    const worker = (job = new TreeWorker());
    pause.hidden = false;
    coach.disabled = true;
    recover.disabled = true;
    el("treeRestore").disabled = true;
    storage.write("tree-state", "running");
    worker.postMessage({
      autopilot: coach.checked,
      quietTraining:
        prefs.gentleTraining !== false || prefs.power === "Battery",
    });
    let recoveryPoint;
    const startGame = () => {
      recoveryPoint = recover.checked && picker.value === "local" && current().learn74
        ? checkpoints.find(item => compatibleCheckpoint(current(),item.net)) : undefined;
      const lastRound = history.find(r => Number.isSafeInteger(r.reference?.round))?.reference.round;
      worker.postMessage({
        model: current(),
        review: coach.checked && current().search7910 ? review?.due() : undefined,
        focus: phaseStats(history).focus,
        round: lastRound === undefined ? 0 : (lastRound+1)%12,
        checkpoint: recoveryPoint?.net,
      });
    };
    run.textContent = "Stop";
    picker.disabled = el("treeReset").disabled = true;
    worker.onmessage = async ({ data }) => {
      if (paused) await paused;
      if (job !== worker) return;
      if (data.review) { review?.record(data.review); return; }
      if (data.rollback && recoveryPoint) {
        decision.textContent = "Previous checkpoint scored better on both recovery checks.";
        return restorePoint(recoveryPoint);
      }
      if (data.teach) {
        note.textContent =
          "Stockfish Lite · checking " + data.index + " / " + data.total;
        try {
          if (!teacher) {
            teacher = new LocalEngine(true);
            await teacher.init();
          }
          if (paused) await paused;
          if (job !== worker) return;
          const reply = await teacher.search(new Chess(data.teach), {
            nodes: 8000,
            fresh: true,
          });
          if (paused) await paused;
          if (job !== worker) return;
          if (reply.depth < 4 || teacherValue(reply.score) === null)
            throw Error("Shallow teacher search");
          worker.postMessage({
            reply: true,
            move: reply.move,
            score: reply.score,
          });
        } catch {
          if (job === worker)
            stop(
              "Autopilot stopped · Stockfish check failed. Model unchanged.",
            );
        }
        return;
      }
      if (data.probe) {
        const tb = await localTable({ fen: () => data.probe });
        if (job === worker) worker.postMessage({ reply: true, move: tb?.uci });
        return;
      }
      if (job !== worker) return;
      if (data.challenge) {
        note.textContent = "Checking new model · game " + data.challenge + " / 4";
        return;
      }
      if (!data.report) {
        note.textContent =
          "Playing · " + data.ply + " / 160 plies · " + data.san;
        return;
      }
      if (data.report.accepted && !validNet(data.net))
        return stop("Update invalid");
      completed++;
      if (data.report.accepted) {
        if (!persistNetwork(data.net, promoted ? undefined : fallback)) {
          recordDecision(data.report, "Save failed · model unchanged");
          return stop("Storage unavailable · training stopped");
        }
        if (!promoted) previous = fallback;
        models.local = data.net;
        promoted = true;
        select("local");
        recordDecision(data.report, "Lower loss · model saved", true);
      } else {
        recordDecision(
          data.report,
          data.report.regression
            ? "Reference check declined · model unchanged"
            : data.report.match?.losses > data.report.match?.wins
            ? "Challenger lost · model unchanged"
            : data.report.insufficient
            ? "Too few teacher checks · model unchanged"
            : data.report.teacherAfter > data.report.teacherBefore
              ? "Stockfish loss increased · model unchanged"
              : data.report.value?.after > data.report.value?.before
                ? "Value error increased · model unchanged"
                : data.report.n
                  ? "No improvement · model unchanged"
                  : "Model unchanged",
        );
      }
      progress.textContent =
        completed +
        (total ? " / " + total : "") +
        " completed · " +
        data.result;
      if (total && completed >= total) {
        discardRun();
        return stop("Training complete");
      }
      if (
        !storage.write("tree-run", {
          completed,
          total,
          promoted,
          choice: picker.value,
          games: current().games,
          coached: current().coached ?? 0,
          autopilot: coach.checked,
        })
      ) {
        discardRun();
        return stop("Series stopped · cannot save progress");
      }
      setTimeout(async () => {
        if (paused) await paused;
        if (job === worker) startGame();
      }, 750);
    };
    worker.onerror = () => {
      if (job === worker) stop("Worker unavailable");
    };
    startGame();
  }
  el("treeReset").onclick = () => {
    if (
      !confirm(
        "Delete local MCTS training and its checkpoints and switch to the default model?",
      )
    )
      return;
    if (!persistNetwork(null, null, defaultNetwork)) {
      return stop("Cannot delete local model · check storage");
    }
    discardRun();
    select(defaultNetwork);
    delete models.local;
    previous = null;
    progress.textContent = "";
    stop();
  };
  el("training").addEventListener("close", () => {
    if (job) stop("Forge closed · unfinished game discarded");
  });
  current.mayTrain = () => !job && (!models.local || picker.value === "local");
  current.promote = (candidate) => {
    if (!current.mayTrain() || !validNet(candidate)) return false;
    const fallback = current();
    if (!persistNetwork(candidate, fallback)) return false;
    previous = fallback;
    models.local = candidate;
    select("local");
    discardRun();
    stop("Arena update active");
    return true;
  };
  current.busy = () => !!job;
  return current;
}
