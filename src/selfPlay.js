import { predictTree, update, validNet } from "./tree.js";

import { partition, phases } from "./autopilot.js";
import { reinforce, replayLessons } from "./reinforce65.js";
import { byCategory, categoryRegression, measure, regressed, validationPanel } from "./learning74.js";
// Compare the policy to the search visit distribution, including soft targets.
function loss(net, rows) {
  let total = 0;
  for (const row of rows) {
    const { logits } = predictTree(net, row);
    const high = Math.max(...logits);
    const normalizer = Math.log(
      logits.reduce((s, x) => s + Math.exp(x - high), 0),
    );
    total += row.target.reduce(
      (s, p, i) => s + p * (normalizer + high - logits[i]),
      0,
    );
  }
  return total / rows.length;
}

export function compareValues(before, after, rows) {
  const scored = rows.filter((row) => Number.isFinite(row.teacherValue));
  if (!scored.length) return null;
  const mse = (net) =>
    scored.reduce(
      (sum, row) => sum + (predictTree(net, row).value - row.teacherValue) ** 2,
      0,
    ) / scored.length;
  return { n: scored.length, before: mse(before), after: mse(after) };
}

export function fitSelfPlay(net, trace, focus, round = net.games) {
  const { training, check } = partition(trace, net.hybrid65);
  if (net.hybrid65) {
    const adjusted = new Map(reinforce(net, trace).map(row => [row.position, row]));
    for (let i = 0; i < training.length; i++) training[i] = adjusted.get(training[i].position);
  }
  if (!net.search53 || !check.length) return fitCandidate(net, training, check, focus, 1);
  // Compare a conservative step and a corrective step on identical held-out
  // examples. Both must independently clear the existing teacher safeguards.
  if(net.search799) {
    for(const row of training) {
      if(!row.teacher && !row.exact) continue;
      const {value,logits}=predictTree(net,row);
      const expected=row.teacherValue??row.reward;
      const target=row.teacher ? row.teacher.indexOf(1) : row.moves.indexOf(row.played);
      const gap=Number.isFinite(expected)?Math.abs(expected-value):0;
      row.errorWeight=Math.min(2,gap+Number(logits[target]<Math.max(...logits))+
        (row.quiet && row.reward===-1 ? 0.25 : 0));
    }
  }
  const steps = net.learn74 ? [0.2,0.5,1.25] : [0.5,1.25];
  const trials = steps.map(scale => fitCandidate(net, training, check, focus, scale));
  if (net.learn74) {
    const rows = validationPanel(net, round), before = measure(net, rows);
    const baseline=net.search799 && byCategory(net,rows);
    for (const trial of trials) {
      const after = measure(trial.proposed, rows);
      trial.report.reference = { before, after, round };
      const groups=net.search799 && byCategory(trial.proposed,rows);
      if(groups) trial.report.reference.groups=groups;
      if (regressed(before, after) || (groups && categoryRegression(baseline,groups))) {
        trial.report.regression = true;
        trial.report.accepted = false;
        delete trial.net;
      }
      delete trial.proposed;
    }
  }
  const metric = r => r.after + (r.teacherAfter ?? 0) + (r.value?.after ?? 0);
  trials.sort((a, b) => Number(b.report.accepted) - Number(a.report.accepted) ||
    metric(a.report) - metric(b.report));
  const winner = trials[0];
  winner.report.compared = trials.length;
  return winner;
}

function fitCandidate(net, training, check, focus, scale) {
  const reference = check
    .filter((r) => r.teacher)
    .map((r) => ({ ...r, target: r.teacher }));
  const report = { n: check.length, trained: 0, accepted: false };
  report.taught = training.filter((r) => r.teacher).length;
  report.checked = reference.length;
  report.phases = {};
  for (const row of training) {
    if (!row.teacher || !phases.includes(row.phase)) continue;
    const counts = (report.phases[row.phase] ??= { n: 0, misses: 0 });
    counts.n++;
    if (row.target[row.teacher.indexOf(1)] < Math.max(...row.target))
      counts.misses++;
  }
  if (!check.length) return { report };
  const candidate = structuredClone(net);
  if (net.hybrid65) {
    report.replayed = replayLessons(candidate, training, scale);
    report.retained = candidate.replay65.length;
  }
  const lessons = training.slice().reverse();
  if (net.learn74) {
    // Progress from confident decisions to contested ones, finishing with
    // corrections from the phase the player struggles with most.
    const difficulty = r => 1-Math.max(...r.target)+Number(r.phase===focus && !!r.teacher)
      +(net.search799 ? r.errorWeight??0 : 0);
    lessons.sort((a,b)=>difficulty(a)-difficulty(b));
  }
  for (const row of lessons) {
    // Give extra weight to teacher corrections in the recurring weak phase.
    const focused = net.search50 && row.teacher && focus && row.phase === focus &&
      row.target[row.teacher.indexOf(1)] < Math.max(...row.target);
    const teacherGap = net.search53 && row.teacher
      ? Math.max(...row.target) - row.target[row.teacher.indexOf(1)] : 0;
    const rate = focused ? 0.00045 : net.search44 ? 0.0003 : 0.007;
    update(
      candidate,
      row.teacher
        ? {
            ...row,
            target: row.teacher,
            reward: row.teacherValue ?? row.reward,
          }
        : row,
      rate * scale * (net.search799 ? 1+0.35*(row.errorWeight??0) : 1) * (1 + teacherGap * (net.search592 && row.reward === -1 ? 1 : 0.5)),
    );
    report.trained++;
  }
  candidate.games++;
  if (net.search53) report.step = scale;
  if (!validNet(candidate)) throw Error("Invalid self-play candidate");
  report.before = loss(net, check);
  report.after = loss(candidate, check);
  report.accepted = report.after < report.before - 1e-7;
  if (reference.length) {
    report.teacherBefore = loss(net, reference);
    report.teacherAfter = loss(candidate, reference);
    report.accepted &&= report.teacherAfter <= report.teacherBefore;
    report.value = compareValues(net, candidate, reference);
    if (report.value)
      report.accepted &&= report.value.after <= report.value.before;
  }
  return { report, net: report.accepted ? candidate : undefined,
    ...(net.learn74 ? { proposed:candidate } : {}) };
}
