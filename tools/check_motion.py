import os
from playwright.sync_api import sync_playwright
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("GAMBIT_CHROMIUM"),args=["--disable-gpu"])
 p=b.new_page(reduced_motion="no-preference",viewport={"width":1280,"height":820})
 errors=[]
 p.on('pageerror',lambda err:errors.append(str(err)))
 p.set_default_timeout(75000)
 p.goto(Path('dist/Gambit.html').resolve().as_uri())
 p.evaluate('''()=>{
 window.fx=[];
 const original=Element.prototype.animate;
 Element.prototype.animate=function(...args){fx.push(this.className||this.tagName);return original.apply(this,args)};
 const send=Worker.prototype.postMessage;
 Worker.prototype.postMessage=function(data,...rest){
 if(data.level==="gentle")window.reply=move=>this.onmessage({data:{id:data.id,move}});
 else send.call(this,data,...rest);
 };
 }''')
 p.click('#play')
 p.click('#options label:has(input[value="gentle"])')
 p.click('#options .cta')
 for turn,(white,black) in enumerate([("e2e4","e7e5"),("f1c4","b8c6"),("d1h5","g8f6"),("h5f7",None)]):
  for sq in (white[:2],white[2:]):p.click('#board [data-square="'+sq+'"]')
  if black:
   p.wait_for_function('typeof window.reply==="function"')
   p.evaluate("m=>{let f=window.reply; delete window.reply; f(m)}",black)
   p.wait_for_function('n=>JSON.parse(localStorage["vg-game"]).moves.length===n',arg=2*turn+2)
 p.wait_for_selector('#over.crowned')
 fx=p.evaluate("fx")
 print(fx, errors)
 assert fx.count('laurel')==18 and 'takenGhost' in fx and not errors
 b.close()
