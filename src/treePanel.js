import { saveNetwork } from "./storage.js";
import { resumableRun } from "./autopilot.js";
import { Chess } from "chess.js";
import { LocalEngine } from "./stockfish.js";
import { historyRows, summary, teacherValue, phaseStats } from "./autopilot.js";
import { prefs } from "./gameShell.js";
import {
  analytics,
  compatibleCheckpoint,
  validationPanel,
  measure,
  byCategory,
  categoryRegression,
  regressed,
} from "./learning74.js";
import { localTable } from "./syzygy.js";
import search50 from "../models/mcts-v5.0.json";
import TreeWorker from "./worker.js?worker&inline";
import {
  defaultNetwork,
  networkChoice,
  validNet,
  currentModel,
  upgradePreview,
} from "./tree.js";
const el = (id) => document.getElementById(id);
export function treePanel(storage, review) {
  const search7910 = currentModel(search50);
  const models = { search85:{...search7910, hybrid80:true, search85:true}, hybrid80: { ...search7910, hybrid80: true } };
  function migrate(net) {
    const head = currentModel(upgradePreview(net));
    return head ? { ...search7910, ...head } : null;
  }
  const stored = storage.read("tree-checkpoints");
  let checkpoints = Array.isArray(stored)
    ? stored
        .map((item) => ({ ...item, net: migrate(item?.net) }))
        .filter(
          (item) => Number.isSafeInteger(item?.time) && validNet(item.net),
        )
        .slice(0, 3)
    : [];
  const snapshot = el("treeSnapshot"),
    recover = el("treeRecover");
  function showCheckpoints() {
    el("treeSnapshots").hidden = !checkpoints.length;
    snapshot.replaceChildren(
      ...checkpoints.map(
        ({ time, net }, i) =>
          new Option(
            (net.label ? net.label + " · " : "") +
              new Date(time).toLocaleString() +
              " · " +
              net.games +
              " games",
            String(i),
          ),
      ),
    );
  }
  function persistNetwork(candidate, fallback, choice) {
    try {
      const prior = models.local ?? fallback;
      let next;
      if (!candidate) next = [];
      else if (prior && (candidate.learn74 || prior.learn74)) {
        next = [
          { time: Date.now(), net: prior },
          ...checkpoints.filter(
            (item) => item.net !== candidate && item.net !== prior,
          ),
        ].slice(0, 3);
      }
      if (!saveNetwork(localStorage, candidate, fallback, choice, next))
        return false;
      if (next) {
        checkpoints = next;
        showCheckpoints();
      }
      return true;
    } catch {
      return false;
    }
  }
  const active = migrate(storage.read("tree"));
  const saved =
    active ?? checkpoints[0]?.net ?? migrate(storage.read("tree-revert"));
  const recovered = !active && !!saved;
  if (recovered) storage.write("tree", saved);
  if (validNet(saved)) models.local = saved;
  const oldChoice = storage.read("tree-choice");
  const choice=networkChoice(oldChoice,!!models.local);
  const selected=choice==="search7910"?defaultNetwork:choice;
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
  const background = el("treeBackground");
  background.checked = storage.read("tree-background") === true;
  background.onchange = () =>
    storage.write("tree-background", background.checked);
  let foreground = false;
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
      ? " \u00b7 " +
        report.compared +
        " candidates compared" +
        (saved ? " \u00b7 " + report.step + "\u00d7 learning rate" : "")
      : "";
    const replay =
      report.replayed === undefined
        ? ""
        : " · " +
          report.replayed +
          " lessons replayed" +
          (saved ? " · " + report.retained + " retained" : "");
    const reference = report.reference;
    const guard = reference
      ? " · Reference loss " +
        reference.before.loss.toFixed(5) +
        " → " +
        reference.after.loss.toFixed(5) +
        " · " +
        reference.after.hits +
        "/" +
        reference.after.n +
        " first choices"
      : "";
    const groups = reference?.groups
      ? Object.entries(reference.groups)
          .map(([name, row]) => " · " + name + " " + row.hits + "/" + row.n)
          .join("")
      : "";
    decision.textContent =
      metrics +
      extra +
      evaluation +
      comparison +
      replay +
      guard +
      groups +
      " · " +
      outcome;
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
    previous = migrate(storage.read("tree-revert"));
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
  ponder.onchange = () => storage.write("tree-ponder", ponder.checked);
  current.ponder = () => !!current().reuse71 && ponder.checked;
  const style = el("treeStyle");
  const savedStyle = storage.read("tree-style");
  if (["balanced", "attacking", "positional"].includes(savedStyle))
    style.value = savedStyle;
  style.onchange = () => storage.write("tree-style", style.value);
  current.personality = () => (current().search592 ? style.value : "balanced");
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
    el("modelManager").disabled = false;
    job?.terminate();
    job = null;
    el("train").removeAttribute("data-running");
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
    el("modelStatus").textContent = "";
    el("modelName").value = model.label || "";
    el("modelCompare").disabled = !checkpoints.length;
    picker.querySelector('[value="local"]').textContent =
      models.local?.label || "My local training";
    let description = "";
    el("treeStyleField").hidden = !model.search592;
    ponder.parentElement.hidden = !model.reuse71;
    recover.parentElement.hidden = !model.learn74;
    if (model.search85) description="8.5 · Adaptive search, batched CNN and targeted training";
    else if (model.hybrid80)
      description = "8.0 · 1,024-unit NNUE, 128-channel CNN and learned fusion";
    else if (model.search7910)
      description =
        "7.9.10 · Coordinated search, adaptive openings and mistake review";
    note.textContent =
      (description ? description + " \u00b7 " : "") +
      (model.large77
        ? (model.hybrid80 ? "10M" : "1M") +
          " Lichess training positions · " +
          (model.replay65?.length ?? 0) +
          " / 1,024 saved lessons · "
        : "") +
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
    if (!persistNetwork(point.net, backup))
      return stop("Restore failed · model unchanged");
    previous = backup;
    models.local = point.net;
    select("local");
    discardRun();
    progress.textContent = "Checkpoint restored · training stopped";
    stop();
  }
  el("treeRestore").onclick = () => {
    if (
      !job &&
      confirm("Restore this checkpoint and keep the current model for undo?")
    )
      restorePoint(checkpoints[Number(snapshot.value)]);
  };
  showCheckpoints();
  stop(recovered ? "Recovered from the latest valid checkpoint" : "");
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
    window.dispatchEvent(new Event("gambit-before-training"));
    const fallback = models.local ?? current();
    let promoted = pending?.promoted ?? false;
    completed = pending?.completed ?? 0;
    progress.textContent = "";
    rounds.disabled = true;
    revert.hidden = true;
    const worker = (job = new TreeWorker());
    el("train").setAttribute("data-running", "");
    el("modelManager").disabled = true;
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
    worker.postMessage({ foreground });
    let recoveryPoint;
    const startGame = () => {
      recoveryPoint =
        recover.checked && picker.value === "local" && current().learn74
          ? checkpoints.find((item) =>
              compatibleCheckpoint(current(), item.net),
            )
          : undefined;
      const lastRound = history.find((r) =>
        Number.isSafeInteger(r.reference?.round),
      )?.reference.round;
      worker.postMessage({
        model: current(),
        review:
          coach.checked && current().search7910 ? review?.due() : undefined,
        focus: phaseStats(history).focus,
        round: lastRound === undefined ? 0 : (lastRound + 1) % 24,
        checkpoint: recoveryPoint?.net,
      });
    };
    run.textContent = "Stop";
    picker.disabled = el("treeReset").disabled = true;
    worker.onmessage = async ({ data }) => {
      if (paused) await paused;
      if (job !== worker) return;
      if (data.review) {
        review?.record(data.review);
        return;
      }
      if (data.rollback && recoveryPoint) {
        decision.textContent =
          "Previous checkpoint scored better on both recovery checks.";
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
          let played;
          if (data.candidate) {
            if (data.candidate === reply.move) played = reply.score;
            else {
              const forced = await teacher.search(new Chess(data.teach), {
                nodes: 8000,
                fresh: true,
                candidates: [data.candidate],
              });
              if (job !== worker) return;
              if (forced.move === data.candidate && forced.depth >= 4)
                played = forced.score;
            }
          }
          worker.postMessage({
            reply: true,
            played,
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
    if (job && !background.checked)
      stop("Forge closed · unfinished game discarded");
  });
  current.mayTrain = () => !job && (!models.local || picker.value === "local");
  current.promote = (candidate) => {
    if (!current.mayTrain() || !validNet(candidate)) return false;
    const fallback = current();
    const rows = validationPanel(fallback, (fallback.coached ?? 0) % 24);
    if (
      regressed(measure(fallback, rows), measure(candidate, rows)) ||
      categoryRegression(
        byCategory(fallback, rows),
        byCategory(candidate, rows),
      )
    ) {
      decision.textContent =
        "Arena update declined · reference performance fell";
      storage.write("tree-decision", decision.textContent);
      return false;
    }
    if (!persistNetwork(candidate, fallback)) return false;
    previous = fallback;
    models.local = candidate;
    select("local");
    discardRun();
    stop("Arena update active");
    return true;
  };
  current.foreground = (active) => {
    if (foreground === active) return;
    foreground = active;
    job?.postMessage({ foreground });
  };
  current.version = (key) => models[key];
  const status = el("modelStatus");
  el("modelRename").onclick = () => {
    const label = el("modelName").value.trim();
    if (job || !label || picker.value !== "local") {
      status.textContent = "Select a local model and enter a name.";
      return;
    }
    const named = { ...current(), label };
    if (!saveNetwork(localStorage, named, undefined))
      return (status.textContent = "Save failed");
    models.local = named;
    stop();
    status.textContent = "Name saved";
  };
  el("modelExport").onclick = () => {
    const link = document.createElement("a");
    link.download =
      "Jonathan-" + (current().search85?"8.5":current().hybrid80 ? "8.0" : "7.9.10") + ".json";
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(current())], { type: "application/json" }),
    );
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  };
  el("modelImport").onchange = async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file || job) return;
    try {
      if (file.size > 1000000) throw Error();
      const net = JSON.parse(await file.text());
      if (
        job ||
        !validNet(net) ||
        !net.search7910 ||
        (net.hybrid80 !== undefined && net.hybrid80 !== true)
      )
        throw Error();
      if (
        models.local &&
        !confirm("Replace your local model and keep the previous one for undo?")
      )
        return;
      for (const row of net.replay65 ?? []) new Chess(row.fen).move(row.move);
      restorePoint({ net });
      status.textContent =
        models.local === net ? "Imported local model" : "Unable to save model";
    } catch {
      status.textContent = "Choose a compatible Jonathan model export.";
    }
  };
  el("modelCompare").onclick = () => {
    const other = checkpoints[Number(snapshot.value)]?.net;
    if (!other || job) return;
    const score = (net) => measure(net, validationPanel(net, 0));
    const a = score(current()),
      b = score(other);
    status.textContent =
      "First choices on 96 reference positions · selected " +
      a.hits +
      " · checkpoint " +
      b.hits +
      " · policy loss (lower is better) " +
      a.loss.toFixed(3) +
      " / " +
      b.loss.toFixed(3);
  };
  current.busy = () => !!job;
  return current;
}
