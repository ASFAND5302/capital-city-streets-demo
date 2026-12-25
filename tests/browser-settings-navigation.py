"""A5: actual native range keyboard behavior, settings order and persistence."""
import asyncio,sys
from playwright.async_api import async_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8080/index.html'
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(args=['--no-sandbox','--disable-webgl']);p=await b.new_page();errors=[];checks=0
  p.on('pageerror',lambda e:errors.append(str(e)))
  def check(v,m):
   nonlocal checks
   assert v,m;checks+=1
  await p.add_init_script("if(!localStorage.getItem('a5-initialized')){localStorage.setItem('ccs-tts','0');localStorage.setItem('ccs-realvoices','0');localStorage.setItem('ccs-musvol','0');localStorage.setItem('ccs-ambvol','0');localStorage.setItem('a5-initialized','1')}")
  async def ready():
   await p.wait_for_function('typeof Game!=="undefined"&&Game.story()');await p.evaluate('''()=>{document.getElementById('splash')?.classList.add('gone');window.announcements=[];TTS.interrupt=t=>{window.announcements.push(t);return Promise.resolve();};TTS.sayNav=TTS.interrupt;}''')
  async def snap():return await p.evaluate('JSON.stringify([...document.querySelectorAll("#settings-panel input,#settings-panel button")].map(e=>[e.id,e.value,e.getAttribute("aria-pressed")]))')
  async def store():return await p.evaluate('JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith("ccs-"))))')
  async def active():return await p.evaluate('document.activeElement.id||document.activeElement.dataset.action')
  await p.goto(URL);await ready();await p.locator('[data-action="settings"]').click()
  check(await p.evaluate('window.announcements.some(t=>t.includes("Up and Down move")&&t.includes("Left and Right adjust"))'),'instructions sent to speech')
  controls=await p.locator('#settings-panel button,#settings-panel input').evaluate_all('(els)=>els.filter(e=>e.offsetParent!==null).map(e=>e.id||e.dataset.action)')
  before=await snap();saved=await store()
  for i in range(len(controls)):
   await p.keyboard.press('ArrowDown');check(await active()==controls[(i+1)%len(controls)],'Down reaches each control including sliders')
  check(await snap()==before and await store()==saved,'complete Down traversal changes no setting or saved preference')
  for i in range(len(controls)):
   await p.keyboard.press('ArrowUp');check(await active()==controls[-i-1],'Up traverses reverse order including sliders')
  check(await snap()==before and await store()==saved,'complete Up traversal changes no setting or saved preference')
  sliders=await p.locator('#settings-panel input[type="range"]').evaluate_all('(els)=>els.map(e=>({id:e.id,min:+e.min,max:+e.max,step:+e.step}))')
  check(len(sliders)==7,'all seven configured sliders covered')
  expected={}
  for sl in sliders:
   loc=p.locator('#'+sl['id']);await loc.focus();await p.keyboard.press('Home');check(float(await loc.input_value())==sl['min'],'Home sets minimum '+sl['id'])
   await p.keyboard.press('ArrowLeft');check(float(await loc.input_value())==sl['min'],'Left clamps minimum')
   await p.keyboard.press('ArrowRight');check(float(await loc.input_value())==sl['min']+sl['step'],'Right increases one configured step')
   check(await active()==sl['id'],'Left/Right keep focus on slider')
   check(await p.locator('#'+sl['id']+'-val').inner_text()==f"{sl['min']+sl['step']}%",'displayed value follows native input')
   await p.keyboard.press('End');check(float(await loc.input_value())==sl['max'],'End sets maximum')
   await p.keyboard.press('ArrowRight');check(float(await loc.input_value())==sl['max'],'Right clamps maximum')
   await p.keyboard.press('ArrowLeft');check(float(await loc.input_value())==sl['max']-sl['step'],'Left decreases one step')
   expected[sl['id']]=sl['max']-sl['step'];old=await loc.input_value();await p.keyboard.press('ArrowDown');check(await active()!=sl['id'] and await loc.input_value()==old,'Down leaves adjusted slider without changing value')
   await p.keyboard.press('ArrowUp');check(await active()==sl['id'] and await loc.input_value()==old,'Up returns to slider unchanged')
  await p.locator('#set-rate').focus();await p.keyboard.press('Tab');check(await active()=='set-mus','Tab keeps native order');await p.keyboard.press('Shift+Tab');check(await active()=='set-rate','Shift Tab keeps native reverse order')
  await p.reload();await ready();await p.locator('[data-action="settings"]').click()
  for id,value in expected.items():check(float(await p.locator('#'+id).input_value())==value,'slider change persists after reload '+id)
  await p.keyboard.press('Escape');check(await p.locator('#settings-panel').is_hidden(),'Escape returns to main menu')
  check(not errors,'no uncaught errors '+str(errors));print({'checks':checks,'controls':len(controls),'sliders':len(sliders),'errors':errors,'url':URL});await b.close()
asyncio.run(main())
