// Lichess CC0 evaluation archive. Resume from validated chunks, including
// the original 7.7 download. Never concatenate different monthly exports.
import { existsSync, mkdirSync, statSync, writeFileSync, renameSync } from "node:fs";
const dir="data/j80", size=8388608, count=Number(process.argv[2]??108);
if(!Number.isInteger(count)||count<1||count>500)throw Error("Invalid chunk count");
mkdirSync(dir,{recursive:true});
let next=0;
async function download(){
  while(next<count){
    const i=next++, path=dir+"/"+i+".zst";
    const prior="data/j795/"+i+".zst";
    if(existsSync(path)||i<22&&existsSync(prior)){
      if(statSync(existsSync(path)?path:prior).size!==size)throw Error("Bad chunk "+i);
      continue;
    }
    const range=i*size+"-"+((i+1)*size-1);
    for(let attempt=0;;attempt++){
      try{
        const res=await fetch("https://database.lichess.org/lichess_db_eval.jsonl.zst",{
          headers:{Range:"bytes="+range,"Accept-Encoding":"identity"},
          signal:AbortSignal.timeout(90000)
        });
        if(res.status!==206||res.headers.get("content-range")!=="bytes "+range+"/22553228074"||
           res.headers.get("etag")!=='"6b0fc34a-54046f32a"')throw Error("Wrong snapshot or range "+i+" status "+res.status);
        const bytes=Buffer.from(await res.arrayBuffer());
        if(bytes.length!==size)throw Error("Incomplete chunk "+i);
        writeFileSync(path+".part",bytes);
        renameSync(path+".part",path);
        if(i%10===0)console.log("Fetched chunk",i);
        break;
      }catch(e){
        if(attempt===4)throw e;
        console.warn(i,e.message,e.cause?.message??"");
        await new Promise(resolve=>setTimeout(resolve,2000*(attempt+1)));
      }
    }
  }
}
await Promise.all([download(),download(),download()]);
