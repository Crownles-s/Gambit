import {scope} from "./record.js";
const el=id=>document.getElementById(id);
const pct=n=>n.toFixed(1)+"%";
function describe(title,r){
 return title+" · "+r.start.n+" positions · "+pct(r.start.prob)+" → "+pct(r.end.prob)+" · first choices "+r.start.hits+" → "+r.end.hits+" · "+(r.accepted?"kept":"reverted");
}
export function ledger(){
 const key=scope("vg-arena-ledger");
 let history=[];
 try{const a=JSON.parse(localStorage.getItem(key));if(Array.isArray(a)) history=a.slice(0,20)}catch{}
 function draw(){
  const root=el("coachLog");
  root.replaceChildren();
  for(const r of history){
   const row=document.createElement("li");
   const head=document.createElement("strong");
   head.textContent=r.title+" · "+r.outcome;
   row.append(head);
   for(const line of [r.forge&&describe("Forge replay",r.forge),r.tree&&describe("MCTS check",r.tree),r.note,r.example]){
    if(!line)continue;
    const detail=document.createElement("div");detail.textContent=line;row.append(detail);
   }
   root.append(row);
  }
  el("logHeading").textContent=history.length?"Coach’s ledger · "+history.length+" games":"Coach’s ledger · No games yet";
  el("trainingRecord").textContent=history.length?"Last coached game · "+history[0].outcome+" · "+history[0].note:"Play a coached match to start Jonathan’s record.";
 }
 draw();
 return record=>{
  history=[record,...history].slice(0,20);
  try{localStorage.setItem(key,JSON.stringify(history))}catch{}
  draw();
  el("gameGain").textContent=[record.forge&&describe("Forge replay",record.forge),record.tree&&describe("MCTS check",record.tree),record.note].filter(Boolean).join("\n");
 };
}
