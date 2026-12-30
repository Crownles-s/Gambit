import checks from "../models/check74.json" with {type:"json"};
import { FastBoard } from "./fastBoard.js";
import { sample, predictTree } from "./tree.js";
import { heldOut } from "./autopilot.js";

// Rotating, fixed reference positions from the excluded teacher split.
// Never pass these positions into replay or gradient updates.
export function validationPanel(net, round) {
  const start = (round % 12)*32;
  return checks.slice(start,start+32).map(([fen,move,cp]) => {
    if (!heldOut(fen.split(" ").slice(0,4).join(" "))) throw Error("Training overlap");
    const b = new FastBoard(fen), moves = b.moves({ verbose:true });
    const target = moves.findIndex(m => m.lan === move);
    if (target < 0) throw Error("Invalid validation target");
    return { input:sample(b,moves,net), target, value:Math.tanh(cp/400) };
  });
}

export function measure(net, rows) {
  let loss=0, mse=0, hits=0;
  for (const row of rows) {
    const {logits,value} = predictTree(net,row.input);
    const high = Math.max(...logits);
    loss += high-logits[row.target]+Math.log(logits.reduce((s,x)=>s+Math.exp(x-high),0));
    hits += Number(logits[row.target]===high);
    mse += (value-row.value)**2;
  }
  return { n:rows.length, hits, loss:loss/rows.length, mse:mse/rows.length };
}

export function regressed(before, after) {
  return !Number.isFinite(after.loss+after.mse) ||
    after.loss > before.loss+0.0001 || after.mse > before.mse+0.00001;
}

export function compatibleCheckpoint(current, previous) {
  return !!previous?.learn74 && !!current.learn74 && previous.games < current.games &&
    ["search75","fusion76","large77","phase78","parallel79","search795"]
      .every(key => current[key] === previous[key]);
}

// Require the older checkpoint to win on both independent panels. This
// opt-in recovery is stricter than declining an unproven new candidate.
export function preferCheckpoint(current, previous, round) {
  if (!compatibleCheckpoint(current,previous)) return false;
  return [round+1, round+2].every(i => {
    const rows = validationPanel(current,i);
    const a = measure(current,rows), b = measure(previous,rows);
    return b.loss + 0.001 < a.loss && b.mse < a.mse && b.hits >= a.hits;
  });
}

export function analytics(history) {
  const rows = history.filter(r => r.reference && r.reference.before?.n===32 &&
    Number.isInteger(r.reference.before.hits) &&
    Number.isFinite(r.reference.after?.loss) && Number.isFinite(r.reference.before.loss));
  if (!rows.length) return "";
  const saved = rows.filter(r => r.saved);
  const gain = saved.reduce((sum,r)=>sum+r.reference.before.loss-r.reference.after.loss,0);
  const trained = saved.reduce((sum,r)=>sum+r.trained,0);
  const hits = rows.reduce((sum,r)=>sum+r.reference.before.hits,0);
  return "7.4 and later · "+rows.length+" checks · "+(100*hits/(32*rows.length)).toFixed(1)+
    "% first choices matched before training · "+saved.length+" saved"+
    (trained ? " · "+(100*gain/trained).toFixed(5)+" policy loss reduction per 100 training positions" : "");
}
