const get=id=>document.getElementById(id);
async function manage(action="status",path=""){
  if(!globalThis.gambitTables) return;
  get("tableManager").hidden=false;
  const status=get("tableState");
  try{
    const r=await globalThis.gambitTables(action,path);
    if(r.error){status.textContent=r.error;return}
    if(action==="folder") localStorage.setItem("gambitTB",r.folder);
    status.textContent=(r.status||"3–4 pieces installed")+(r.folder?" · "+r.folder:"");
    get("tbInstall").disabled=r.running;
    get("tbStop").disabled=!r.running;
    clearTimeout(manage.timer);
    if(r.running) manage.timer=setTimeout(()=>manage(),1200);
  }catch{status.textContent="Could not access local tables."}
}
window.addEventListener("load",()=>{
  const input=get("tbPath");
  input.value=localStorage.getItem("gambitTB")||"";
  get("tbApply").onclick=()=>manage("folder",input.value);
  get("tbInstall").onclick=()=>manage("download");
  get("tbStop").onclick=()=>manage("stop");
  manage(input.value?"folder":"status",input.value);
});
