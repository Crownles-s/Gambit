"""Smoke test the packaged game screens without external services."""
from playwright.sync_api import sync_playwright
import os
from pathlib import Path
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("GAMBIT_CHROMIUM"),args=["--disable-gpu"])
 p=b.new_page(viewport=dict(width=1366,height=768))
 p.set_default_timeout(6000)
 errors=[]
 p.on("pageerror",lambda e:(print(e,flush=True),errors.append(e)))
 p.goto(Path("dist/Gambit.html").resolve().as_uri(),timeout=60000)
 def check(name):
  p.wait_for_timeout(300)
  if os.getenv('CAPTURE'):p.screenshot(path='/tmp/'+name+'.png')
  print(name,p.evaluate("()=>[document.querySelector('dialog[open]')?.id,innerWidth,document.documentElement.scrollWidth]"),flush=True)
  assert not errors
 p.wait_for_selector('#intro',state='hidden')
 check('start')
 for src,dialog in [('train','training'),('browse','book'),('openArena','arena'),('openAcademy','academy'),('optionsGame','preferences')]:
  p.click('#'+src)
  p.wait_for_selector('#'+dialog+'[open]')
  check(dialog)
  p.click('#'+dialog+' .close')
 p.click('#play')
 check('setup')
 p.select_option('#timeControl','300+3')
 p.click('#setup .cta')
 check('board')
 p.keyboard.press('f')
 check('focus')
 p.keyboard.press('p')
 p.wait_for_selector('#rest[open]')
 t=p.inner_text('#below .timepiece')
 p.wait_for_timeout(1150)
 assert p.inner_text('#below .timepiece')==t
 p.click('#restOptions')
 p.click('#prefTabs button:nth-child(2)')
 p.select_option('#pref-palette','Fjord')
 p.click('#preferences .close')
 p.click('#resumeDuel')
 p.click('#exitFocus')
 check('resume')
 p.click('#home')
 p.set_viewport_size(dict(width=390,height=844))
 p.click('#optionsGame')
 check('mobile')
 p.click('#preferences .close')
 p.click('#play')
 check('mobileBoard')
 assert p.evaluate('innerWidth>=document.documentElement.scrollWidth')
 b.close()
