import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import { FastBoard } from "../src/fastBoard.js";
import { Accumulator } from "../src/neural60.js";
import { fastOutput, quietMoves } from "../src/speed7910.js";
import { treeSearch, validNet, networkChoice, previewChoices, upgradePreview } from "../src/tree.js";
import { compatibleCheckpoint } from "../src/learning74.js";
import { sharedHints, publish, suggestion, allocate } from "../src/coordination7910.js";
import { openingPreferences } from "../src/repertoire7910.js";
import { pressure } from "../src/position7910.js";
import { Lessons, importLessons } from "../src/memory.js";
import { previous, latest } from "../tools/versions7910.js";
import weights from "../models/value77.json" with {type:"json"};
import puzzles from "./lichess7910.json" with {type:"json"};

test("preview choices and trained profiles migrate to 7.9.10 without changing weights",()=>{
  const saved={...previous,games:previous.games+5};
  for(const key of previewChoices){
    saved[key]=true;
    assert.equal(networkChoice(key,true),"search7910");
    assert.deepEqual(upgradePreview(saved),{...latest,games:saved.games});
    assert.ok(saved[key]);
  }
  assert.equal(upgradePreview(previous),previous);
});

test("7.9.10 selections preserve saved choices, legal moves and repetition history",()=>{
  const b=new FastBoard(), net=latest;
  assert.equal(networkChoice(null,false),"search7910");
  assert.equal(networkChoice("search799",true),"search799");
  assert.equal(networkChoice(null,true),"local");
  assert.ok(validNet(net));
  assert.ok(!compatibleCheckpoint({...net,games:net.games+1},previous));
  for(let i=0;i<6;i++){
    const fen=b.fen(),counts=new Map(b._positionCount);
    const result=treeSearch(b,net,{simulations:6,hints:sharedHints(2),branch:1});
    assert.ok(result.tacticalNodes>0);
    assert.equal(b.fen(),fen);
    assert.equal(b._hash,b._computeHash());
    assert.deepEqual(b._positionCount,counts);
    b.move(result.move);
  }
  assert.ok(!validNet({...latest,search799:undefined}));
});

test("pooled quiescence moves agree with chess.js including EP, underpromotions and captures",()=>{
  const pool=[];
  for(const fen of [undefined,"1r5k/P7/8/8/8/8/7p/K7 w - - 0 1",
    "7k/8/8/3pP3/8/8/8/K7 w - d6 0 1","r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1"]){
    const b=new FastBoard(fen);
    const key=m=>[b.algebraicMove(m),m.piece,m.captured,m.flags].join("/");
    for(let ply=0;ply<60;ply++){
      const expected=b._moves({legal:false}).filter(m=>!(m.flags&96)).map(key).sort();
      const moves=quietMoves(b,pool,1);
      quietMoves(new FastBoard(),pool,2);
      assert.deepEqual(moves.map(key).sort(),expected);
      const legal=b._moves();
      if(!legal.length)break;
      b.move({raw:legal[(ply*17+5)%legal.length]});
    }
  }
});

test("WebAssembly gives identical outputs to scalar evaluation after captures and castling",()=>{
  const b=new FastBoard(),a=new Accumulator(b,weights);
  a.output=fastOutput(weights);
  assert.equal(typeof a.output,"function");
  for(const m of ["e4","d5","exd5","Qxd5","Nc3","Qa5","Nf3","Nf6","Be2","e6","O-O"]){
    b.move(m);
    a.push(b._history.at(-1).move);
    assert.equal(a.evaluate(b,28),new Accumulator(b,weights).evaluate(b,28));
  }
});

test("shared hints reject collisions, torn reads and shallower replacements",()=>{
  assert.equal(sharedHints(1),undefined);
  const table=sharedHints(3),hash=0xffffffff00000001n;
  publish(table,hash,4567,5);
  publish(table,hash,1234,3);
  assert.equal(suggestion(table,hash),4567);
  assert.equal(suggestion(table,hash^0x100000000n),undefined);
  Atomics.add(table,4,1);
  assert.equal(suggestion(table,hash),undefined);
  assert.equal(allocate(3,[{}],true),1);
  assert.equal(allocate(3,[{},{},{}],false),2);
  assert.equal(allocate(3,[{},{},{}],true),3);
});

test("opening priors use only the correct opponent side and legal continuations",()=>{
  const rows=[{pgn:"1. e4 e5 2. Nf3"},{pgn:"1. e4 c5"}], b=new Chess();
  b.move("e4");
  const game={pgn:"1. e4 c5 2. Nf3",outcome:"Win",versusBot:true,side:"w"};
  const scores=archive=>openingPreferences(rows,archive,["e4"],b.moves({verbose:true}),"b");
  assert.ok(scores([]).c7c5>0);
  assert.ok(scores([game]).c7c5<scores([]).c7c5);
  assert.ok(scores([{...game,outcome:"Loss"}]).c7c5>scores([]).c7c5);
  assert.deepEqual(scores([{...game,side:"b"}]),scores([]));
});

test("positional pressure is side-relative and bounded",()=>{
  const fen="6k1/5ppp/8/3N4/2P5/8/5PPP/6K1 ";
  const white=pressure(new FastBoard(fen+"w - - 0 1"),10);
  assert.ok(white>0 && white<=85);
  assert.equal(white,-pressure(new FastBoard(fen+"b - - 0 1"),10));
});

test("review schedule survives export and schedules missed lessons sooner",async()=>{
  const lessons=new Lessons([]), b=new Chess();
  lessons.learn(b,{move:"e2e4",depth:8,nodes:100,full:true,correction:true});
  assert.ok(lessons.review(b,"d2d4","Opening",0));
  assert.equal(lessons.reviewQueue(500).length,0);
  assert.equal(lessons.scheduledExamples(500).length,0);
  assert.equal(lessons.scheduledExamples(3600000).length,1);
  assert.ok(lessons.review(b,"e2e4","Opening",3600000));
  const restored=await importLessons({format:"gambit-lessons-v1",examples:lessons.list()},Chess);
  assert.equal(restored.progress(),"Opening 1/2");
  assert.equal(restored.reviewQueue(7200000).length,0);
});

test("held-out Lichess fixtures have unique legal first moves",()=>{
  assert.equal(new Set(puzzles.map(r=>r[1])).size,24);
  for(const [,fen,move] of puzzles)assert.ok(new Chess(fen).move(move));
});
