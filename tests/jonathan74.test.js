import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { FastBoard } from "../src/fastBoard.js";
import { SearchSession } from "../src/reuse71.js";
import { networks, policyMaps } from "../src/policy72.js";
import { policyBatch, batchInputs, prefetchPolicy } from "../src/onnx72.js";
import { treeSearch, sample, validNet, networkChoice } from "../src/tree.js";
import { analytics, measure, validationPanel, regressed, preferCheckpoint } from "../src/learning74.js";
import { fitSelfPlay } from "../src/selfPlay.js";
import { teacherPlan, heldOut } from "../src/autopilot.js";
import { saveNetwork } from "../src/storage.js";
import base from "../models/mcts-v5.0.json" with {type:"json"};
import bank from "../models/check74.json" with {type:"json"};

const v71 = {...base,search53:true,search56:true,search57:true,search592:true,
  hybrid60:true,hybrid65:true,dual70:true,reuse71:true};
const v74 = {...v71,cnn72:true,tactics73:true,learn74:true};

test("new versions survive save selection and require their preceding components", () => {
  for (const id of ["reuse71","cnn72","tactics73","learn74"]) assert.equal(networkChoice(id,true),"hybrid80");
  assert.ok(validNet(v74));
  assert.ok(!validNet({...v71,learn74:true}));
  assert.ok(!validNet({...v74,dual70:undefined}));
});

test("7.1 retains visited descendants only on the same played line and model", () => {
  const board = new FastBoard(), session = new SearchSession();
  const options = {session,line:[],identity:"original",simulations:96};
  treeSearch(board,v71,options);
  const best = edges => edges.reduce((a,b) => a.n > b.n ? a : b);
  const move = best(session.root.children);
  const reply = best(move.children);
  const line = [move.move.lan, reply.move.lan];
  assert.ok(reply.n>1);
  assert.equal(session.follow(line,"different"),undefined);
  assert.equal(session.follow(["a1a8"],"original"),undefined);
  for (const m of line) board.move(m);
  const fen = board.fen();
  const r = treeSearch(board,v71,{...options,line,simulations:8});
  assert.ok(r.reused>0);
  assert.ok(r.visits<=8);
  assert.equal(board.fen(),fen);
  assert.ok(board.moves({verbose:true}).some(m=>m.lan===r.move));
  assert.equal(session.follow([],"original"),undefined);
  session.reset();
  assert.equal(session.root,undefined);
});

test("96-channel policies match ONNX inference and batch preparation restores state",async () => {
  for (const model of Object.values(networks)) {
    const [active,expected] = model.fixture;
    const scores = policyMaps(model,active);
    assert.ok(scores.every((s,i)=>Math.abs(s-expected[i])<0.00002));
    assert.ok(readFileSync("public/ort/policy"+model.version+".onnx").includes("policy"));
  }
  const board = new FastBoard();
  board.move("e4"); board.move("d5");
  const fen = board.fen(), hash = board.hash(), history = new Map(board._positionCount);
  const rows = policyBatch(board);
  assert.ok(rows.length>1 && rows.length<=5);
  assert.equal(batchInputs(rows).length,rows.length*768);
  assert.equal(await prefetchPolicy(board,null,true,5),false);
  const moves = board.moves({verbose:true});
  const a = sample(board,moves,{...v71,cnn72:true}), b = sample(board,moves,v74);
  assert.ok(b.cnn.every(Number.isFinite));
  assert.notDeepEqual(a.cnn,b.cnn);
  assert.equal(board.fen(),fen);
  assert.equal(board.hash(),hash);
  assert.deepEqual(board._positionCount,history);
});

test("7.4 uses rotating held-out references and a separate teacher quota", () => {
  assert.equal(new Set(bank.map(([fen])=>fen.split(" ").slice(0,4).join(" "))).size,384);
  assert.ok(bank.every(([fen])=>heldOut(fen.split(" ").slice(0,4).join(" "))));
  const check = validationPanel(v74,0);
  const before = measure(v74,check);
  assert.equal(before.n,32);
  assert.ok(!regressed(before,before));
  assert.ok(regressed(before,{...before,loss:before.loss+.01}));
  assert.ok(!preferCheckpoint(v74,v74,1));
  const trace = bank.slice(0,12).map(([fen])=>({position:fen.split(" ").slice(0,4).join(" "),
    moves:["a","b"],target:[0.5,0.5]}));
  assert.equal(teacherPlan(trace,null,false,true,true).length,8);
  assert.equal(teacherPlan(trace,null,false,true).length,4);
});

test("7.4 compares three updates without modifying the active model", () => {
  const board = new FastBoard(), trace = [];
  const original = structuredClone(v74);
  for (const san of ["e4","e5","Nf3","Nc6","Bb5","a6","Ba4","Nf6","O-O","Be7","Re1","b5","Bb3","d6"]) {
    const moves = board.moves({verbose:true}), fen=board.fen();
    const input = sample(board,moves,v74);
    const played=board.move(san).lan;
    trace.push({...input,fen,played,position:fen.split(" ").slice(0,4).join(" "),
      moves:moves.map(m=>m.lan),target:moves.map(m=>Number(m.lan===played)),reward:null});
  }
  const result = fitSelfPlay(v74,trace,null,2);
  assert.equal(result.report.compared,3);
  assert.equal(result.report.reference.round,2);
  assert.ok(Number.isFinite(result.report.reference.after.loss));
  assert.ok(analytics([{...result.report,saved:result.report.accepted}]).includes("first choices"));
  assert.equal(result.proposed,undefined);
  assert.deepEqual(v74,original);
});

test("checkpoint updates roll back with a failed active-model write", () => {
  const map = new Map([["vg-tree","old"],["vg-tree-checkpoints","[]"]]);
  const store = {getItem:k=>map.get(k)??null,removeItem:k=>map.delete(k),
    setItem(k,v){if(k==="vg-tree") throw Error("quota");map.set(k,v);}};
  const old = new Map(map);
  assert.equal(saveNetwork(store,v74,v71,"local",[{time:1,net:v71}]),false);
  assert.deepEqual(map,old);
});
