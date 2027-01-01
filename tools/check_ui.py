"""Focused UI regressions. The board test controls reply timing. Analysis uses Stockfish."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright
parser=argparse.ArgumentParser()
parser.add_argument('--browser')
parser.add_argument('--server')
args=parser.parse_args()
url=Path('dist/Gambit.html').resolve().as_uri()
with sync_playwright() as pw:
 browser=pw.chromium.launch(executable_path=args.browser,args=['--disable-gpu'])
 errors=[]
 def fresh(**options):
  p=browser.new_page(reduced_motion='reduce',**options)
  p.on('pageerror',lambda err:errors.append(str(err)))
  p.set_default_timeout(60000)
  p.goto(url)
  return p
 p=fresh()
 p.click("#optionsGame")
 p.click("#prefTabs button:last-child")
 assert p.is_disabled("#openStorage")
 p.click("#preferences .close")
 p.click("#openArena")
 p.click("#advancedMode")
 for key,value in {"Time":"100","SFTime":"100","Count":"2","Depth":"3","Sims":"32"}.items():
  p.fill("#adv"+key,value)
 p.click("#arenaRun")
 p.wait_for_function("document.querySelector('#advMetrics').innerText.includes('Stockfish')")
 p.click("#arenaStop")
 assert p.evaluate("localStorage.getItem('vg-advanced')") is None
 p.click("#arena .close")
 p.evaluate('''()=>{
 const send=Worker.prototype.postMessage;
 Worker.prototype.postMessage=function(data,...rest){
 if(data.level==="gentle")window.reply=move=>this.onmessage({data:{id:data.id,move}});
 else send.call(this,data,...rest);
 };
 }''')
 p.click('#play')
 p.click('#options label:has(input[value="gentle"])')
 p.select_option('#timeControl','180+0')
 p.click('#options .cta')
 def square(s):return p.locator('#board [data-square="'+s+'"]')
 def move(a,b):
  square(a).click()
  square(b).click()
 def saved():return p.evaluate("JSON.parse(localStorage['vg-game'])")
 move("e2","e4")
 move("g1","f3")
 assert p.locator("#board .queued").count()==2
 square("e3").click(button="right")
 assert p.is_hidden("#clearQueue")
 move("b1","c3")
 p.keyboard.press("Escape")
 assert p.is_hidden("#clearQueue")
 square("g1").drag_to(square("f3"))
 assert p.is_visible("#clearQueue")
 move("f1","c4")
 assert saved()["moves"]==["e2e4"]
 t=saved()["clock"]["w"]
 p.evaluate("reply('e7e5')")
 p.wait_for_function("JSON.parse(localStorage['vg-game']).moves.length===3")
 assert saved()['moves'][-1]=='g1f3'
 assert 100<=t-saved()['clock']['w']<200
 p.evaluate("reply('b8c6')")
 p.wait_for_function("JSON.parse(localStorage['vg-game']).moves.length===5")
 assert saved()['moves'][-1]=='f1c4'
 move("e4","d5")
 move("b1","c3")
 p.evaluate("reply('g8f6')")
 p.wait_for_function("JSON.parse(localStorage['vg-game']).moves.length===6")
 assert p.is_hidden('#clearQueue') and p.inner_text('#status')=='Your move'
 print('Passed click, drag, chained replies, clock cost, right-click, Escape and illegal queue',flush=True)
 p.close()
 p=fresh()
 p.click('#importGame')
 p.fill('#pgnText','1. f3 e5 2. g4 Qh4#')
 p.click('#loadPgn')
 p.click('#branchOpen')
 p.click('#showAttacks')
 assert p.locator('#branchBoard .controlled').count()>0
 for s in ['d2','d4']:p.click('#branchBoard [data-square="'+s+'"]')
 assert 'd4' in p.inner_text('#branchPath')
 p.click('#branchEval')
 p.wait_for_function("document.querySelector('#branchStatus').textContent.includes('White’s score')")
 p.click('#branchBack')
 assert 'd4' in p.inner_text('#branchChoices')
 print('Passed variation, threat map and engine evaluation',flush=True)
 p.close()
 p=fresh(viewport=dict(width=390,height=844),is_mobile=True,has_touch=True)
 p.tap('#play');p.tap('#options .cta')
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 assert p.locator('#board').bounding_box()['width']<=390
 print('Passed phone board layout',flush=True)
 p.close()
 if args.server:
  p=browser.new_page()
  p.goto(args.server,wait_until='domcontentloaded')
  p.wait_for_function("!document.querySelector('#installNote').hidden",timeout=45000)
  p.context.set_offline(True)
  p.goto(args.server+'Gambit.html')
  p.wait_for_selector('#play')
  assert p.evaluate('!!window.gambitFiles')
  print('Passed offline app launch',flush=True)
 assert not errors,errors
 browser.close()
