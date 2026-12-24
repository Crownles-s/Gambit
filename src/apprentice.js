// Small per-game candidates. The live players never see a candidate while it is being fitted.
import {teacherValue} from "./autopilot.js";
import {compareValues} from "./selfPlay.js";
import {FastBoard} from "./fastBoard.js";
import {sample,update,predictTree,validNet} from "./tree.js";

export function evaluate(logits,index){
 if(index<0 || index>=logits.length || !logits.every(Number.isFinite))throw Error("Invalid teacher example");
 const high=Math.max(...logits);
 const loss=high-logits[index]+Math.log(logits.reduce((n,v)=>n+Math.exp(v-high),0));
 return {loss,hit:Number(logits.indexOf(high)===index),prob:Math.exp(-loss)};
}
function average(values){
 const n=values.length;
 return {n,loss:values.reduce((s,v)=>s+v.loss,0)/n,
  hits:values.reduce((s,v)=>s+v.hit,0),prob:100*values.reduce((s,v)=>s+v.prob,0)/n};
}
export function improved(a,b){
 return a.n===b.n && a.n>0 && b.hits>=a.hits && b.loss<a.loss-1e-7 && b.prob>a.prob;
}
export function assessment(before,after){
 const start=average(before), end=average(after);
 return {start,end,accepted:improved(start,end)};
}
export async function studyGame(rows,policy,network,active){
 const examples=[],seen=new Set();
 for(const r of rows){
  const key=r.fen.split(" ").slice(0,4).join(" ");
  if(seen.has(key))continue;
  seen.add(key);
  const b=new FastBoard(r.fen),moves=b.moves({verbose:true});
  const index=moves.findIndex(m=>m.lan===r.target);
  if(index<0||moves.length<2)continue;
  examples.push({b,moves,index,r});
 }
 if(!examples.length)return {};
 const yieldUI=async()=>{await new Promise(resolve=>setTimeout(resolve,0));return active()};
 const result={};
 if(policy){
  const original=policy.snapshot();
  const scores=async()=>{
   const values=[];
   for(const {b,moves,index} of examples){
    if(values.length%6===0&&!(await yieldUI()))return null;
    values.push(evaluate(policy(b,moves),index));
   }
   return values;
  };
  const before=await scores();
  if(!before)return null;
  try{
   let count=0;
   for(const {b,moves,r} of examples){
    if(count++%6===0&&!(await yieldUI()))return null;
    policy(b,moves,r.target);
   }
   const after=await scores();
   if(!after)return null;
   result.forge=assessment(before,after);
   if(result.forge.accepted)result.weights=policy.snapshot();
  }finally{policy.reset(original)}
 }
 if(network&&examples.length>=10){
  const copy=structuredClone(network);
  const data=examples.map(({b,moves,index,r})=>{
   const reward=teacherValue(r.score);
   return {...sample(b,moves,network),index,target:moves.map((_,k)=>+(k===index)),reward,teacherValue:reward};
  });
  const check=data.filter((_,i)=>i%5===4);
  const score=net=>check.map(ex=>evaluate(predictTree(net,ex).logits,ex.index));
  const before=score(network);
  for(const [i,ex] of data.entries())if(i%5!==4)update(copy,ex,.00035);
  result.tree=assessment(before,score(copy));
  const value=compareValues(network,copy,check);
  if(value){
   result.tree.value=value;
   result.tree.accepted &&= value.after<=value.before;
  }
  result.tree.accepted &&=validNet(copy);
  if(result.tree.accepted){
   copy.coached=(network.coached||0)+data.length-check.length;
   result.network=copy;
  }
 }
 return result;
}
