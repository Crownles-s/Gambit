"""Run from the repository root after npm run build with Playwright Chromium installed."""
from playwright.sync_api import sync_playwright
from pathlib import Path
import os
with sync_playwright() as runner:
 b=runner.chromium.launch(executable_path=os.getenv('GAMBIT_CHROMIUM'),args=['--disable-gpu'])
 p=b.new_page(reduced_motion='reduce')
 p.set_default_timeout(60000)
 p.on("pageerror",lambda e:print(str(e)[:170],flush=True))
 p.on("dialog",lambda d:d.accept())
 p.goto(Path("dist/Gambit.html").resolve().as_uri())
 p.evaluate(r"""()=>{
 const native=window.fetch;window.calls=[];
 window.fetch=async (url,opts)=>{
 if(!String(url).startsWith('https://lichess.org/api/'))return native(url,opts);
 const path=new URL(url).pathname;calls.push(path);
 const stream=o=>new Response(new ReadableStream({start(c){if(o.type==='gameFull')window.gameStream=c;c.enqueue(new TextEncoder().encode(JSON.stringify(o)+'\n'))}}));
 const id='Abcd1234',variant={key:'standard'};
 if(path==='/api/account')return Response.json({id:'jonathan',title:'BOT'});
 if(path==='/api/stream/event')return stream({type:'challenge',challenge:{id,variant,rated:false,timeControl:{type:'clock',limit:180,increment:2},challenger:{id:'guest',name:'Guest'}}});
 if(path.includes('/stream/'))return stream({id,white:{id:'jonathan'},black:{id:'guest'},clock:{initial:180000},rated:false,variant,initialFen:'startpos',type:'gameFull',state:{status:'started',moves:'',wtime:180000,winc:2000}});
 return Response.json({ok:true})}
 }""")
 try:
  p.click('#openLichess')
  assert not p.is_checked('#lcAuto')
  p.check('#lcAuto')
  p.fill('#lcKey','lip_mock_only_test')
  p.click('#lcForm button')
  p.wait_for_function('calls.some(x=>x.includes("/move/"))')
  assert p.evaluate('calls.filter(x=>x.includes("/move/")).length')==1
  p.evaluate(r'''()=>gameStream.enqueue(new TextEncoder().encode(JSON.stringify({type:"gameState",moves:calls.find(x=>x.includes("/move/")).split("/").pop(),status:"resign",winner:"white"})+'\n'))''')
  p.wait_for_function('document.querySelector("#lcLearnStatus").textContent.includes("Review complete")')
  print(p.locator('#lcLearnStatus').text_content(),flush=True)
  p.click('#lcStop')
  assert not p.is_checked('#lcAuto')
  assert p.locator('#lcHistory button').count()==1
  p.click('#lcCount')
  p.click('#lcHistory button')
  p.wait_for_selector('#report[open]')
  p.evaluate('document.querySelector("#report").close()')
  p.evaluate('''()=>{localStorage.setItem("vg-game","{");localStorage.setItem("vg-recovery",JSON.stringify({side:"b",moves:["e2e4"],level:"tree"}))}''')
  p.reload()
  p.wait_for_function('document.querySelector("#play span").textContent.includes("Resume")')
  assert p.locator('#lcHistory button').count()==1
  assert not p.evaluate('JSON.stringify(localStorage).includes("lip_mock_only_test") || !!document.querySelector("#lcKey").value')
 finally:
  print(p.evaluate('window.calls'),p.locator('#lcStatus').text_content(),flush=True)
 b.close()
