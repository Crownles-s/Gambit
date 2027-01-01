import test from "node:test";
import assert from "node:assert/strict";
import { FastBoard } from "../src/fastBoard.js";
import { Accumulator } from "../src/neural60.js";
import { vectorUpdates } from "../src/simd79.js";
import { fastOutput } from "../src/speed7910.js";
import { spatial80, valid80, fuse80 } from "../src/hybrid80.js";
import { sample, treeSearch, predictTree, validNet, networkChoice } from "../src/tree.js";
import { compatibleCheckpoint } from "../src/learning74.js";
import { freePawnPush } from "../src/search65.js";
import { hybrid80, latest } from "../tools/versions7910.js";
import model from "../models/hybrid80.json" with {type:"json"};
import gate from "../models/fusion80.json" with {type:"json"};

test("8.0 assets match the trained sizes, split counts and PyTorch outputs",()=>{
  assert.ok(valid80(model));
  assert.ok(!valid80({...model,head:[1]}));
  assert.equal(gate.dataset,model.dataset);
  assert.deepEqual(model.samples,{train:10000000,fusion:50000,validation:20000,test:30000});
  const [active,context,value,expected,probs]=model.fixture;
  const row=new Int32Array(model.width);
  for(const piece of active)
    for(let i=0;i<model.width;i++)row[i]+=model.embedding[piece*model.width+i];
  const v=fastOutput(model)(row,0,context.reduce((s,x,i)=>s+x*model.context[i],0));
  assert.ok(Math.abs(v-value)<1e-4);
  const {maps,wdl}=spatial80(model,active,v);
  assert.ok(maps.every((x,i)=>Math.abs(x-expected[i])<0.0001));
  assert.ok(wdl.every((x,i)=>Math.abs(x-probs[i])<0.0001));
});

test("fusion responds to phase and disagreement and stays within its bounds",()=>{
  const score=(n,c)=>fuse80(gate,40,310,-100,n,c,true);
  assert.notEqual(score(30,false),score(8,false));
  assert.notEqual(score(24,true),score(24,false));
  assert.ok(Math.abs(fuse80(gate,4000,-3800,2900,12,true,false)+3800)<=320);
  assert.equal(fuse80(gate,10,10,10,30,false,true),10);
});

test("1024-wide SIMD matches a fresh scalar network across special moves and undo",()=>{
  for(const [fen,line] of [
    [undefined,["e4","a6","e5","d5","exd6","cxd6","Nf3","Nf6","Be2","e6","O-O"]],
    ["1r5k/P7/8/8/8/8/8/K7 w - - 0 1",["axb8=N"]]
  ]){
    const board=new FastBoard(fen),acc=new Accumulator(board,model,vectorUpdates(model.embedding));
    assert.ok(acc.vectorUpdate);
    acc.output=fastOutput(model);
    function compare(){
      const scalar=new Accumulator(board,model);
      assert.deepEqual(acc.stack[acc.ply],scalar.stack[0]);
      assert.equal(acc.evaluate(board,0),scalar.evaluate(board,0));
    }
    compare();
    for(const m of line){
      board.move(m);
      acc.push(board._history.at(-1).move);
      compare();
    }
    while(acc.ply){board.undo();acc.pop();compare();}
  }
});

test("8.0 preserves saved choices and keeps local and previous checkpoints distinct",()=>{
  assert.equal(networkChoice("hybrid80",true),"hybrid80");
  assert.equal(networkChoice("search7910",false),"search7910");
  assert.equal(networkChoice(null,true),"local");
  assert.ok(validNet(hybrid80));
  assert.ok(!validNet({...hybrid80,search7910:undefined}));
  assert.ok(!compatibleCheckpoint({...hybrid80,games:latest.games+1},latest));
  const b=new FastBoard();
  const input=sample(b,b.moves({verbose:true}),hybrid80);
  assert.equal(input.cnn.length,20);
  assert.ok(Math.abs(input.wdl.reduce((a,x)=>a+x,0)-1)<1e-6);
  assert.deepEqual(predictTree(hybrid80,input).wdl,input.wdl);
});

test("both 7.9.10 and 8.0 finish multiple iterations, preserve history and respect draws",()=>{
  for(const net of [latest,hybrid80]){
    const b=new FastBoard(),fen=b.fen(),counts=new Map(b._positionCount);
    assert.ok(freePawnPush(b));
    const result=treeSearch(b,net,{simulations:32});
    assert.ok(result.depth>=2);
    assert.ok(b.moves({verbose:true}).some(m=>m.lan===result.move));
    assert.equal(b.fen(),fen);
    assert.equal(b._hash,b._computeHash());
    assert.deepEqual(b._positionCount,counts);
    for(const move of ["f3","e5","g4"])b.move(move);
    assert.equal(treeSearch(b,net,{simulations:4}).move,"d8h4");
    const draw=new FastBoard("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 100 60");
    assert.equal(treeSearch(draw,net),null);
  }
});
