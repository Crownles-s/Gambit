// node --max-old-space-size=4096 tools/positions80.js
// Stream the pinned archive while fetch80 runs. Row layout is shared by train80.py.
import { createReadStream, readFileSync, existsSync, writeFileSync, openSync, writeSync, closeSync, renameSync } from "node:fs";
import { Readable } from "node:stream";
import { createZstdDecompress, constants, zstdDecompressSync } from "node:zlib";
import { createHash } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";

const audit=process.argv.includes("--audit");
const dir="data/j80", counts=[10000000,50000,20000,30000], total=counts.reduce((a,b)=>a+b);
const records=new Int16Array(8192*40), cells=[], seen=new Set(), sample=[];
const out=audit?null:openSync(dir+"/records.tmp","w"), hash=createHash("sha256");
let n=0, used=0, cross=0, depthSum=0, chunk=0;
const values=[100,320,335,510,940,0], symbols="pnbrqk";
function flush(){
  if(!used)return;
  const data=Buffer.from(records.buffer,0,used*80);
  hash.update(data);
  if(!audit && writeSync(out,data)!==data.length)throw Error("short write");
  used=0;records.fill(0);
}
function code(text,flip){
  return (text.charCodeAt(0)-97+8*(text.charCodeAt(1)-49))^flip;
}
function add(fen,pv,depth){
  const [placement,color,rights]=fen.split(" "), white=color==="w", flip=white?0:56;
  let idx=0,balance=0,kings=0;
  cells.length=0;
  for(const c of placement){
    if(c==="/")continue;
    if(c<="8"){idx+=Number(c);continue;}
    const p=symbols.indexOf(c.toLowerCase()), own=(c===c.toUpperCase())===white;
    if(p<0 || p===0 && (idx<8||idx>=56))return;
    if(p===5)kings|=own?1:2;
    cells.push((p+(own?0:6))*64+(idx^(56-flip)));
    idx++;
    balance+=(own?1:-1)*values[p];
  }
  if(idx!==64 || cells.length>32 || cells.length<4 || kings!==3)return;
  cells.sort((a,b)=>a-b);
  // Canonicalize the horizontal mirror using the moving king's file.
  const mirror=cells.find(x=>x>=320 && x<384)&4;
  if(mirror){
    for(let j=0;j<cells.length;j++)cells[j]^=7;
    cells.sort((a,b)=>a-b);
  }
  const key=String.fromCharCode(...cells);
  if(seen.has(key))return;
  seen.add(key);
  if(!pv)return;
  const move=pv.line.slice(0,4);
  if(!/^[a-h][1-8][a-h][1-8]$/.test(move))return;
  const from=code(move,flip), to=code(move.slice(2),flip);
  if(mirror)for(let j=0;j<cells.length;j++)cells[j]^=7;
  if(!cells.some(x=>x<384 && x%64===from))return;
  // UCI_Chess960 castling targets the rook. Convert only orthodox castling.
  const dest=from===4 && cells.includes(324) && (to===0 || to===7) && cells.includes(192+to)
    ? (to===0?2:6) : to;
  if(cells.some(x=>x<384 && x%64===dest))return;
  const score=(white?1:-1)*pv.cp;
  let flags=0;
  for(let i=0;i<4;i++)if(rights.includes((white?"KQkq":"kqKQ")[i]))flags|=1<<i;
  // Interleave splits across the archive. Every 1010 rows contain 1000
  // training, 5 fusion, 2 validation and 3 final test positions.
  const slot=n%1010, split=slot<1000?0:slot<1005?1:slot<1007?2:3;
  if(audit && n>=total){sample.push([fen,score,n++]);return;}
  records.set([cells.length,balance,score,flags,from,dest,split,depth,...cells],used*40);
  if(!audit && (split===1 || split===3))sample.push([fen,score,n]);
  cross+=balance*score; depthSum+=depth;
  n++;used++;
  if(used===8192)flush();
  if(n%500000===0)console.log(n,"positions at chunk",chunk);
}
const original=JSON.parse(zstdDecompressSync(readFileSync("docs/distill/samples.zst")));
for(let i=0;i<8;i++)for(const line of original["teacher-"+i+".jsonl"].trim().split("\n"))add(JSON.parse(line).fen);
for(const [,fen] of JSON.parse(readFileSync("tests/lichess7910.json")))add(fen);
async function* chunks(){
  for(let i=0;i<500;i++){
    const legacy="data/j795/"+i+".zst";
    const file=i<22 && existsSync(legacy)?legacy:dir+"/"+i+".zst";
    for(let tries=0;!existsSync(file);tries++){
      if(tries>=300)throw Error("Missing "+file);
      await delay(1000);
    }
    chunk=i;
    yield* createReadStream(file,{highWaterMark:524288});
  }
}
const stream=Readable.from(chunks()).pipe(createZstdDecompress({chunkSize:524288,finishFlush:constants.ZSTD_e_flush}));
let partial="";
outer:for await(const data of stream){
  const lines=(partial+data.toString()).split("\n");
  partial=lines.pop();
  for(const line of lines){
    if(!line)continue;
    const row=JSON.parse(line);
    const best=row.evals.reduce((a,b)=>a.depth>=b.depth?a:b);
    const pv=best.pvs[0];
    if(best.depth<15 || !Number.isInteger(pv.cp) || Math.abs(pv.cp)>1600)continue;
    add(row.fen,pv,best.depth);
    if(n===total+(audit?20000:0))break outer;
  }
}
stream.destroy();
flush();
if(audit){
  const info=JSON.parse(readFileSync(dir+"/manifest.json"));
  if(hash.digest("hex")!==info.sha256 || sample.length!==20000)throw Error("Archive mismatch");
  writeFileSync(dir+"/audit.json",JSON.stringify(sample));
  console.log("Additional unseen rows",sample.length);
  process.exit(0);
}
closeSync(out);
if(n!==total||cross<=0)throw Error("Position count or perspective");
renameSync(dir+"/records.tmp",dir+"/records.i16");
writeFileSync(dir+"/sample.json",JSON.stringify(sample));
const info={counts,meanDepth:depthSum/n,sha256:hash.digest("hex")};
writeFileSync(dir+"/manifest.json",JSON.stringify(info));
console.log(info);
