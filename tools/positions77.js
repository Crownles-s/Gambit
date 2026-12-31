// Use consecutive 8 MiB ranges from the CC0 Lichess evaluation archive.
// Discard incomplete final records. Keep the training files out of the application.
import { createZstdDecompress, constants as z, zstdDecompressSync } from "node:zlib";
import { createReadStream, readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { createInterface } from "node:readline";

const dir = "data/j795", train = 1000000, total = train+20000;
// Optional first run only. Preserve existing local inputs. Reject partial
// slices and different archive sizes instead of mixing monthly snapshots.
if (process.argv.includes("--fetch")) {
  mkdirSync(dir,{recursive:true});
  const size = 8*1024*1024;
  for (let i=0;i<22;i++) {
    const path = dir+"/"+i+".zst";
    if (existsSync(path)) continue;
    const range = i*size+"-"+((i+1)*size-1);
    const response = await fetch("https://database.lichess.org/lichess_db_eval.jsonl.zst", {
      headers:{Range:"bytes="+range,"Accept-Encoding":"identity"},
    });
    if (response.status!==206 || response.headers.get("content-range")!=="bytes "+range+"/22553228074")
      throw Error("Expected the original Lichess snapshot, range "+range);
    const bytes=Buffer.from(await response.arrayBuffer());
    if (bytes.length!==size) throw Error("Truncated training input");
    writeFileSync(path,bytes,{flag:"wx"});
  }
}
const records = new Int16Array(total*36);
const pieces = "pnbrqk", prices = [100,320,335,510,940,0];
const seen = new Set(), sample = [], counts = [0,0,0];
let n=0, materialCross=0, sumDepth=0;
function add(fen, cp, depth) {
  const [board,side,castle] = fen.split(" ");
  const white = side==="w", cells=[];
  let balance=0, index=0, kings=0;
  for (const ch of board) {
    if (ch==="/") continue;
    if (ch>="1" && ch<="8") { index+=Number(ch); continue; }
    const type=pieces.indexOf(ch.toLowerCase()), own=(ch===ch.toUpperCase())===white;
    if (type<0 || (type===0 && (index<8 || index>=56))) return;
    if (type===5) kings |= own?1:2;
    cells.push(64*(type+(own?0:6))+(index^(white?56:0)));
    balance += prices[type]*(own?1:-1);
    index++;
  }
  if (index!==64 || kings!==3 || cells.length>32 || cells.length<4) return;
  // Group mirrors, color reversals and castling variants to prevent leakage.
  cells.sort((a,b)=>a-b);
  const key=String.fromCharCode(...cells);
  if (seen.has(key)) return;
  const mirror=String.fromCharCode(...cells.map(i=>i^7).sort((a,b)=>a-b));
  if (seen.has(mirror)) return;
  seen.add(key);
  if (cp===undefined) return;
  // Lichess uses White's perspective. Jonathan uses the moving side.
  const score = white ? cp : -cp;
  materialCross += balance*score;
  sumDepth+=depth;
  const rights=[...(white?"KQkq":"kqKQ")].reduce((m,c,i)=>m+(castle.includes(c)?1<<i:0),0);
  records.set([cells.length,balance,score,rights,...cells],36*n);
  if(n<train && n%25===0) sample.push([fen,score]);
  if(n<train) counts[cells.length>=28 ? 0 : cells.length<=12 ? 2 : 1]++;
  n++;
}
const original = JSON.parse(zstdDecompressSync(readFileSync("docs/distill/samples.zst")));
for(let i=0;i<8;i++) for(const line of original["teacher-"+i+".jsonl"].trim().split("\n"))
  add(JSON.parse(line).fen);
async function* chunks() {
  for (let i=0;i<22;i++) yield* createReadStream(dir+"/"+i+".zst");
}
const stream = Readable.from(chunks()).pipe(createZstdDecompress({finishFlush:z.ZSTD_e_flush}));
for await (const line of createInterface({input:stream})) {
  if (!line.endsWith("}")) continue;
  const row=JSON.parse(line);
  const best=row.evals.reduce((a,b)=>a.depth>=b.depth?a:b);
  const cp=best.pvs[0].cp;
  if (best.depth<15 || !Number.isInteger(cp) || Math.abs(cp)>1600) continue;
  add(row.fen,cp,best.depth);
  if (n===total) break;
}
stream.destroy();
if (n!==total || materialCross<=0) throw Error("Insufficient or misoriented labels: "+n);
const data=Buffer.from(records.buffer);
console.log({n,counts,meanDepth:sumDepth/n,sha256:createHash("sha256").update(data).digest("hex")});
writeFileSync(dir+"/positions.i16",data);
writeFileSync(dir+"/fusion.json",JSON.stringify(sample));
