import { teacherStats } from "./insights.js";
import { heldOut } from "./autopilot.js";
import { positionPhase } from "./phase.js";
import { FastBoard as Chess } from "./fastBoard.js";
import { fitSelfPlay } from "./selfPlay.js";
import { treeSearch, predictTree } from "./tree.js";
import { teacherPlan, applyTeacher } from "./autopilot.js";

import { preferCheckpoint } from "./learning74.js";
let foreground = false,
  paused,
  resume,
  answer,
  autopilot,
  quietTraining = true;
export const trainingMessage = async ({ data: net }) => {
  if (typeof net.foreground === "boolean") {
    foreground = net.foreground;
    return;
  }
  if (typeof net.pause === "boolean") {
    if (net.pause && !paused)
      paused = new Promise((resolve) => {
        resume = resolve;
      });
    if (!net.pause) {
      resume?.();
      paused = resume = null;
    }
    return;
  }
  if (typeof net.quietTraining === "boolean") {
    quietTraining = net.quietTraining;
    autopilot = net.autopilot;
    return;
  }
  if (net.reply) {
    answer?.(net);
    answer = undefined;
    return;
  }
  const { model, focus } = net;
  const board = new Chess(),
    trace = [];
  while (!board.isGameOver() && trace.length < 160) {
    await new Promise((resolve) =>
      setTimeout(resolve, foreground ? 200 : quietTraining ? 30 : 0),
    );
    if (paused) await paused;
    let { move, example, counts, mate } = treeSearch(board, model, {
      simulations: 16,
      explore: trace.length < 32,
    });
    const fen = board.fen();
    let solved = !!mate;
    if (fen.split(" ")[0].replace(/[^a-z]/gi, "").length <= 7) {
      const { move: best } = await new Promise((resolve) => {
        answer = resolve;
        self.postMessage({ probe: fen });
      });
      if (best && counts.some(([lan]) => lan === best)) {
        move = best;
        solved = true;
        example.target = counts.map(([lan]) => Number(lan === move));
      }
    }
    const side = board.turn(),
      defense = board.inCheck();
    const chosen = board.move(move);
    if (model.search799) {
      example.quiet =
        !chosen.captured && !chosen.promotion && !/[+#]/.test(chosen.san);
      example.defense = defense;
      example.predicted = predictTree(model, example).value;
    }
    trace.push({
      ...example,
      fen,
      phase: positionPhase(fen),
      moves: counts.map(([move]) => move),
      played: move,
      exact:
        solved ||
        (!model.hybrid65 &&
          fen.split(" ")[0].replace(/[^a-z]/gi, "").length <= 7),
      position: fen.split(" ").slice(0, 4).join(" "),
      side,
    });
    self.postMessage({ ply: trace.length, san: move });
  }
  const winner = board.isCheckmate()
    ? board.turn() === "w"
      ? "b"
      : "w"
    : null;
  for (const row of trace) {
    row.reward = winner
      ? row.side === winner
        ? 1
        : -1
      : board.isDraw()
        ? 0
        : null;
  }
  const checks = [];
  if (autopilot) {
    if(model.search85) for(let i=0;i+2<trace.length;i++){
      const row=trace[i];
      row.drop85=row.predicted-trace[i+2].predicted;
    }
    const plan = teacherPlan(
      trace,
      focus,
      model.search592,
      model.hybrid65,
      model.learn74,
      model.search799,model.search85,
    );
    for (const [i, row] of plan.entries()) {
      if (paused) await paused;
      const { move, score, played } = await new Promise((resolve) => {
        answer = resolve;
        self.postMessage({
          teach: row.fen,
          candidate: heldOut(row.position) ? row.played : null,
          index: i + 1,
          total: plan.length,
        });
      });
      applyTeacher(row, move, score);
      if (played && heldOut(row.position)) {
        const best = new Chess(row.fen).move(move);
        checks.push({
          best: score,
          played,
          tactical:
            !!best.captured || !!best.promotion || /[+#]/.test(best.san),
        });
      }
    }
  }
  // Keep stored answers outside the search and validation split.
  if (autopilot && model.search7910 && net.review?.length) {
    const review = [];
    for (const fen of net.review.slice(0, 2)) {
      if (paused) await paused;
      let position;
      try {
        position = new Chess(fen + " 1");
      } catch {
        continue;
      }
      if (position.isGameOver()) continue;
      const choice = treeSearch(position, model, { simulations: 16, ms: 100 });
      if (choice?.move && (choice.depth || choice.mate))
        review.push([fen, choice.move]);
    }
    self.postMessage({ review });
  }
  const start = performance.now();
  const result = fitSelfPlay(model, trace, focus, net.round);
  result.report.fitMs = performance.now() - start;
  result.report.quality = teacherStats(checks);
  if (net.checkpoint && preferCheckpoint(model, net.checkpoint, net.round)) {
    self.postMessage({ rollback: true });
    return;
  }
  if (autopilot && (!result.report.checked || !result.report.taught)) {
    result.report.accepted = false;
    result.report.insufficient = true;
    delete result.net;
  }
  self.postMessage({
    ...result,
    result: winner
      ? winner === "w"
        ? "White wins"
        : "Black wins"
      : board.isDraw()
        ? "Draw"
        : "Move cap · policy update only",
  });
};
