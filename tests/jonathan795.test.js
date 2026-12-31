import test from "node:test";
import assert from "node:assert/strict";
import { FastBoard } from "../src/fastBoard.js";
import { Accumulator } from "../src/neural60.js";
import { vectorUpdates } from "../src/simd79.js";
import { secondShare, phaseAdjustment } from "../src/evaluation78.js";
import { SearchTable } from "../src/search65.js";
import { compatibleCheckpoint } from "../src/learning74.js";
import { networkChoice, validNet, treeSearch } from "../src/tree.js";
import weights from "../models/value77.json" with {type:"json"};
import base from "../models/mcts-v5.0.json" with {type:"json"};

const legacy = {...base,search53:true,search56:true,search57:true,search592:true,
  hybrid60:true,hybrid65:true,dual70:true,reuse71:true,cnn72:true,tactics73:true,learn74:true};
const versions = ["search75","fusion76","large77","phase78","parallel79","search795"];
const latest = {...legacy,...Object.fromEntries(versions.map(id=>[id,true]))};

test("7.9.5 is selected only without a named or local network",()=>{
  assert.equal(networkChoice(null,false),"search795");
  assert.equal(networkChoice(null,true),"local");
  for(const key of ["learn74",...versions]) assert.equal(networkChoice(key,true),key);
  assert.ok(validNet(latest));
  assert.ok(!validNet({...latest,large77:undefined}));
  assert.ok(!compatibleCheckpoint({...latest,games:latest.games+1},legacy));
  assert.ok(compatibleCheckpoint({...latest,games:latest.games+1},latest));
});

test("7.5 table collisions retain the deeper result and reject other evaluators",()=>{
  const t=new SearchTable();
  t.version=75;
  t.put(2n,{depth:5,bound:"exact"});
  t.put(32770n,{depth:1});
  t.put(65538n,{depth:2});
  assert.equal(t.get(2n).depth,5);
  assert.equal(t.get(32770n),undefined);
  assert.equal(t.get(65538n).depth,2);
  t.version=77;
  assert.equal(t.get(2n),undefined);
});

test("7.6 and 7.7 gates preserve both opinions at extreme scores",()=>{
  for(const large of [true,false]) {
    const start=secondShare(0,0,0,large);
    const other=secondShare(1000,-500,1200,large);
    assert.ok(start>=.15 && other<=.85 && start!==other);
  }
  assert.deepEqual(weights.samples,{train:1000000,validation:10000,test:10000});
  assert.equal(weights.embedding.length,512*768);
});

test("7.8 runner bonus respects promotion paths, defenders and perspective",()=>{
  const score=fen=>phaseAdjustment(new FastBoard(fen+" - - 0 1"));
  assert.ok(score("k7/8/7P/8/8/8/8/K7 w")>0);
  assert.ok(score("k7/8/7P/8/8/8/8/K7 b")<0);
  assert.equal(score("7k/8/7P/8/8/8/8/K7 w"),0);
  assert.equal(score("k7/7r/7P/8/8/8/8/K7 w"),0);
  assert.equal(phaseAdjustment(new FastBoard()),0);
});

test("SIMD and scalar agree exactly across captures, en passant, castle and promotion",()=>{
  const update=vectorUpdates(weights.embedding);
  assert.equal(typeof update,"function");
  for(const [fen,line] of [
    [undefined,["e4","a6","e5","d5","exd6","cxd6","Nf3","Nf6","Be2","e6","O-O"]],
    ["1r5k/P7/8/8/8/8/8/K7 w - - 0 1",["axb8=N"]]
  ]) {
    const b=new FastBoard(fen), simd=new Accumulator(b,weights,update);
    for(const m of line) {
      b.move(m);
      simd.push(b._history.at(-1).move);
      const scalar=new Accumulator(b,weights);
      assert.deepEqual(simd.stack[simd.ply],scalar.stack[0]);
      assert.equal(simd.evaluate(b,30),scalar.evaluate(b,30));
    }
    for(const m of line) { b.undo(); simd.pop(); }
    assert.deepEqual(simd.stack[0],new Accumulator(b,weights).stack[0]);
  }
});

test("search versions restore board state, respect draws and take a forced mate",()=>{
  const board=new FastBoard(), original=board.fen(), counts=new Map(board._positionCount);
  let net=legacy;
  for(const version of versions) {
    net={...net,[version]:true};
    assert.ok(validNet(net));
    const r=treeSearch(board,net,{simulations:8,branch:net.parallel79?1:0});
    assert.ok(r.tacticalNodes>0);
    assert.ok(board.moves({verbose:true}).some(m=>m.lan===r.move));
    assert.equal(board.fen(),original);
    assert.deepEqual(board._positionCount,counts);
  }
  for(const move of ["f3","e5","g4"]) board.move(move);
  assert.equal(treeSearch(board,latest,{simulations:8}).move,"d8h4");
  const drawn=new FastBoard("8/8/8/6k1/4R3/8/8/K7 w - - 100 87");
  assert.equal(treeSearch(drawn,latest),null);
});
