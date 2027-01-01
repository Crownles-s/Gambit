import extended from "../models/check67.json" with {type:"json"};
import checks from "../models/check74.json" with {type:"json"};
import { FastBoard } from "./fastBoard.js";
import { sample, predictTree } from "./tree.js";
import { positionPhase } from "./phase.js";
import { heldOut } from "./autopilot.js";

export function category(board, move, fen) {
  if (positionPhase(fen)==="Ending") return "ending";
  return board.inCheck() || move.captured || move.promotion || /[+#]/.test(move.san)
    ? "tactical" : "positional";
}

let groups;
function balancedPanel(round) {
  if (!groups) {
    groups={tactical:[],positional:[],ending:[]};
    for (const row of checks) {
      const [fen,lan]=row, board=new FastBoard(fen);
      const move=board.moves({verbose:true}).find(m=>m.lan===lan);
      groups[category(board,move,fen)].push(row);
    }
  }
  return Object.entries(groups).flatMap(([name,rows])=>{
    const n=name==="ending"?8:12;
    return Array.from({length:n},(_,i)=>rows[(round*n+i)%rows.length]);
  });
}

// Rotating, fixed reference positions from the excluded teacher split.
// Never pass these positions into replay or gradient updates.
export function validationPanel(net, round) {
  const start = (round % 12)*32;
  const selected=net.search799 ? balancedPanel(round) : checks.slice(start,start+32);
  if(net.search7910) selected.push(...extended.slice((round%24)*64,(round%24+1)*64));
  return selected.map(([fen,move,cp]) => {
    if (!heldOut(fen.split(" ").slice(0,4).join(" "))) throw Error("Training overlap");
    const b = new FastBoard(fen), moves = b.moves({ verbose:true });
    const target = moves.findIndex(m => m.lan === move);
    if (target < 0) throw Error("Invalid validation target");
    return { category:category(b,moves[target],fen), input:sample(b,moves,net), target, value:Math.tanh(cp/400) };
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

export function byCategory(net,rows) {
  return Object.fromEntries(["tactical","positional","ending"].map(key=>
    [key,measure(net,rows.filter(r=>r.category===key))]));
}

export function categoryRegression(before,after) {
  return Object.keys(before).some(key=>regressed(before[key],after[key]) ||
    after[key].hits<before[key].hits);
}

export function regressed(before, after) {
  return !Number.isFinite(after.loss+after.mse) ||
    after.loss > before.loss+0.0001 || after.mse > before.mse+0.00001;
}

export function compatibleCheckpoint(current, previous) {
  return !!previous?.learn74 && !!current.learn74 && previous.games < current.games &&
    ["search75","fusion76","large77","phase78","parallel79","search795","search799",
     "search7910","hybrid80","search85"]
      .every(key => current[key] === previous[key]);
}

// Require the older checkpoint to win on both independent panels. This
// opt-in recovery is stricter than declining an unproven new candidate.
export function preferCheckpoint(current, previous, round) {
  if (!compatibleCheckpoint(current,previous)) return false;
  return [round+1, round+2].every(i => {
    const rows = validationPanel(current,i);
    const a = measure(current,rows), b = measure(previous,rows);
    if(current.search799 && categoryRegression(byCategory(current,rows),byCategory(previous,rows))) return false;
    return b.loss + 0.001 < a.loss && b.mse < a.mse && b.hits >= a.hits;
  });
}

export function analytics(history) {
  const rows = history.filter(r => r.reference && [32,96].includes(r.reference.before?.n) &&
    Number.isInteger(r.reference.before.hits) &&
    Number.isFinite(r.reference.after?.loss) && Number.isFinite(r.reference.before.loss));
  if (!rows.length) return "";
  const saved = rows.filter(r => r.saved);
  const gain = saved.reduce((sum,r)=>sum+r.reference.before.loss-r.reference.after.loss,0);
  const trained = saved.reduce((sum,r)=>sum+r.trained,0);
  const hits = rows.reduce((sum,r)=>sum+r.reference.before.hits,0);
  return "Reference positions · "+rows.length+" checks · "+(100*hits/(rows.reduce((n,r)=>n+r.reference.before.n,0))).toFixed(1)+
    "% first choices matched before training · "+saved.length+" saved"+
    (trained ? " · "+(100*gain/trained).toFixed(5)+" policy loss reduction per 100 training positions" : "");
}
