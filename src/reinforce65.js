import { FastBoard } from "./fastBoard.js";
import { heldOut } from "./autopilot.js";
import { predictTree, sample, update } from "./tree.js";

// Move probability mass only between moves the search considered viable.
// The remaining game outcome has less influence far from the result.
export function reinforce(net, trace) {
  return trace.map((row, i) => {
    if (row.exact || row.teacher || !Number.isFinite(row.reward)) return row;
    const move = row.moves.indexOf(row.played);
    if (move < 0) return row;
    const { value } = predictTree(net, row);
    const advantage = (row.reward - value) * 0.97 ** (trace.length - 1 - i);
    const factor = Math.exp(0.45 * advantage);
    const total = 1 + row.target[move] * (factor - 1);
    return { ...row, target:row.target.map((p,j) => p * (j === move ? factor : 1) / total) };
  });
}

// Store compact verified examples with the candidate so promotion, rollback,
// export and deletion are atomic with its learned corrections.
export function replayLessons(candidate, rows, scale) {
  const used = new Set(rows.map(row => row.position));
  const queue = new Map();
  let replayed = 0;
  for (const entry of candidate.replay65 ?? []) {
    const key = entry.fen.split(" ").slice(0,4).join(" ");
    if (heldOut(key) || used.has(key) || queue.has(key)) continue;
    if (candidate.large77 && replayed>=24) {
      // Validate the tail's legal moves when they enter the active window.
      queue.set(key, entry);
      continue;
    }
    let game;
    try { game = new FastBoard(entry.fen); } catch { continue; }
    const moves = game.moves({ verbose:true });
    if (!moves.some(m => m.lan === entry.move)) continue;
    const selected = replayed < (candidate.large77 ? 24 : 8);
    if (selected) {
      update(candidate, {
        ...sample(game, moves, candidate),
        target:moves.map(m => Number(m.lan === entry.move)),
        reward:entry.value,
      }, scale * 0.00018);
      replayed++;
    }
    queue.set(key, { ...entry, priority:entry.priority * (selected ? 0.75 : 1) });
  }
  for (const row of rows) {
    if ((!row.teacher && !row.exact) || heldOut(row.position)) continue;
    const index = row.teacher ? row.teacher.indexOf(1) : row.moves.indexOf(row.played);
    if (index < 0) continue;
    queue.set(row.position, {
      fen:row.fen, move:row.moves[index], value:row.teacherValue ?? row.reward,
      priority:candidate.search799 ?
        1+(1-row.target[index])*0.6+Number(row.reward===-1)*0.4+(row.errorWeight??0)*0.5 :
        1 + (1 - row.target[index]) + Number(row.reward === -1),
    });
  }
  candidate.replay65 = [...queue.values()].sort((a,b) => b.priority-a.priority)
    .slice(0,candidate.large77 ? 1024 : 64);
  return replayed;
}
