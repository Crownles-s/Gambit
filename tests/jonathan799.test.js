import test from "node:test";
import assert from "node:assert/strict";
import { FastBoard } from "../src/fastBoard.js";
import { treeSearch, validNet, networkChoice, sample } from "../src/tree.js";
import { clockLimit } from "../src/parallel.js";
import { endingScore, materialCount, childTables } from "../src/endgame799.js";
import { byCategory, categoryRegression, validationPanel, compatibleCheckpoint } from "../src/learning74.js";
import { teacherPlan, heldOut } from "../src/autopilot.js";
import { fitSelfPlay } from "../src/selfPlay.js";
import base from "../models/mcts-v5.0.json" with {type:"json"};

const previous={...base,search53:true,search56:true,search57:true,search592:true,
  hybrid60:true,hybrid65:true,dual70:true,reuse71:true,cnn72:true,tactics73:true,
  learn74:true,search75:true,fusion76:true,large77:true,phase78:true,parallel79:true,search795:true};
const net={...previous,search799:true};

test("7.9.9 respects named versions, local choices and checkpoint boundaries",()=>{
  assert.ok(validNet(net));
  assert.ok(!validNet({...net,search795:undefined}));
  assert.equal(networkChoice(null,false),"hybrid80");
  assert.equal(networkChoice(null,true),"local");
  for(const name of ["search795","search799"])assert.equal(networkChoice(name,true),"hybrid80");
  assert.ok(!compatibleCheckpoint({...net,games:net.games+1},previous));
});

test("selective search restores hashes, repetition counts and en passant on interruption",()=>{
  const b=new FastBoard();
  for(const m of ["Nf3","Nf6","Ng1","Ng8","e4","a6","e5","d5"])b.move(m);
  const fen=b.fen(), hash=b.hash(), counts=new Map(b._positionCount);
  for(const opts of [{ms:0},{simulations:80}]){
    const r=treeSearch(b,net,opts);
    assert.ok(b.moves({verbose:true}).some(m=>m.lan===r.move));
    assert.equal(b.fen(),fen);
    assert.equal(b.hash(),hash);
    assert.equal(b._hash,b._computeHash());
    assert.deepEqual(b._positionCount,counts);
  }
  const repeat=new FastBoard();
  for(let i=0;i<2;i++)for(const m of ["Nf3","Nf6","Ng1","Ng8"])repeat.move(m);
  assert.equal(treeSearch(repeat,net),null);
});

test("forced escapes, checkmate and safe clock reductions",()=>{
  const b=new FastBoard("7k/8/6K1/8/8/8/8/7R b - - 0 1");
  const r=treeSearch(b,net,{simulations:6});
  assert.equal(r.move,"h8g8");
  assert.equal(r.visits,0);
  assert.deepEqual(r.example.target,[1]);
  const start=new FastBoard();
  for(const m of ["f3","e5","g4"])start.move(m);
  assert.equal(treeSearch(start,net,{simulations:4}).move,"d8h4");
  const moves=[{piece:"p",captured:"n",to:"d4",san:"exd4"},{san:"Nc3"}];
  const last={to:"d4",captured:"p"};
  assert.equal(clockLimit(1000,moves,last,false),700);
  assert.equal(clockLimit(1000,moves,last,true),1000);
  assert.equal(clockLimit(1000,moves.slice(0,1),last,true),50);
});

test("detect wrong bishop fortress only with a bare king in the right corner",()=>{
  for(const [piece,score] of [["2B5",0],["1B6",null]]){
    const b=new FastBoard("k7/P7/2K5/8/8/8/8/"+piece+" w - - 0 1");
    assert.equal(endingScore(b,materialCount(b),0),score);
  }
});

test("in-search endgame probes preserve the live board and score from child perspective",async()=>{
  const b=new FastBoard("7k/8/8/8/8/8/1r6/KR6 w - - 0 1");
  const original=b.fen();
  const r=treeSearch(b,net,{simulations:6});
  assert.ok(r.tableHits>0);
  assert.ok(["a1b2","b1b2"].includes(r.move));
  const saved=globalThis.gambitProbe;
  try{
    globalThis.gambitProbe=()=>{};
    const scores=await childTables(b,async copy=>{
      assert.equal(copy.turn(),"b");
      assert.equal(b.fen(),original);
      return {local:true,label:"Loss"};
    },500);
    assert.equal(scores.b1b2,-20000);
    assert.equal(b.fen(),original);
  }finally{
    if(saved===undefined)delete globalThis.gambitProbe;
    else globalThis.gambitProbe=saved;
  }
});

test("rotating panels guard all three skills, including quiet play",()=>{
  const rows=validationPanel(net,0);
  const before=byCategory(net,rows), after=structuredClone(before);
  assert.deepEqual(Object.values(before).map(r=>r.n),[12,12,8]);
  assert.ok(!categoryRegression(before,after));
  after.positional.loss+=0.01;
  assert.ok(categoryRegression(before,after));
});

test("autopilot prioritizes surprises and quiet losses without leaking validation",()=>{
  const b=new FastBoard(), trace=[];
  for(const played of ["e4","e5","Nf3","Nc6","Bc4","Bc5","d3","d6","O-O","Nf6","Nc3","O-O"]){
    const fen=b.fen(), moves=b.moves({verbose:true});
    const chosen=new FastBoard(fen).move(played).lan;
    const target=moves.map(m=>Number(m.lan===chosen));
    trace.push({...sample(b,moves,net),fen,position:fen.split(" ").slice(0,4).join(" "),
      moves:moves.map(m=>m.lan),target,played:moves[target.indexOf(1)].lan,
      predicted:0,reward:0,quiet:true,phase:"Opening"});
    b.move(played);
  }
  const training=trace.filter(r=>!heldOut(r.position));
  const loss=training.at(-1);
  loss.predicted=1;loss.reward=-1;
  const plan=teacherPlan(trace,null,true,true,true,true);
  assert.equal(plan[0],loss);
  for(const row of plan) row.teacher=row.target;
  const {report}=fitSelfPlay(net,trace,null,0);
  assert.equal(report.trained,training.length);
  assert.equal(report.retained,plan.filter(row=>!heldOut(row.position)).length);
  assert.equal(report.reference.groups.ending.n,8);
});
