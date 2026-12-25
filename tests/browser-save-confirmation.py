"""A3 real DOM reset confirmation and safe initial focus."""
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
  await p.add_init_script("localStorage.setItem('ccs-tts','0');localStorage.setItem('ccs-realvoices','0');localStorage.setItem('ccs-musvol','0');localStorage.setItem('ccs-ambvol','0')")
  async def ready():
   await p.wait_for_function('typeof Game!=="undefined"&&Game.story()');await p.wait_for_timeout(100)
   await p.evaluate('''()=>{document.getElementById('splash')?.classList.add('gone');for(const obj of [Music,BlindMusic,PremiumAudio,OGAudio,Realistic,SFX])for(const k of Object.keys(obj))if(typeof obj[k]==='function'&&!['isEnabled','setEnabled'].includes(k))obj[k]=()=>{};window.messages=[];TTS.interrupt=t=>window.messages.push(t);}''')
  async def raw():return await p.evaluate('localStorage.getItem("ccs-save")')
  async def seed():await p.evaluate('''()=>{Economy.reset();Economy.apply({cc:1234,health:-30,setFlag:'a3_test',addItem:'case-files'});Economy.state.scene='corner_store';Economy.save();Menu.open();}''');await p.wait_for_timeout(100)
  await p.goto(URL);await ready();await seed();before=await raw();await p.reload();await ready()
  check(await p.locator('#menu-continue').evaluate('(e)=>e===document.activeElement'),'saved refresh focuses Continue')
  await p.keyboard.press('Enter');await p.wait_for_function('!document.getElementById("game").hidden&&Economy.state.scene==="corner_store"&&!Game.isSpeaking()')
  check(await p.evaluate('Economy.state.cc===1234&&Economy.state.flags.a3_test'),'one Enter resumes instead of resets')
  await p.evaluate('Game.toMenu()');await p.wait_for_timeout(100);before=await raw();await p.locator('[data-action="start"]').click()
  check(await p.locator('#reset-confirm-panel').is_visible(),'new game requests confirmation')
  check(await p.locator('#reset-cancel').evaluate('(e)=>e===document.activeElement'),'Cancel is safe default')
  check(await raw()==before,'opening confirmation preserves save')
  check(await p.evaluate('window.messages.some(t=>t.includes("replaces your current shared save"))'),'warning sent to narration')
  await p.evaluate('document.querySelector("[data-action=continue]").click()');await p.wait_for_timeout(700)
  check(await p.locator('#reset-confirm-panel').is_visible() and await raw()==before,'hidden Continue cannot launch behind modal')
  await p.keyboard.press('Tab');check(await p.locator('#reset-confirm').evaluate('(e)=>e===document.activeElement'),'Tab reaches Confirm')
  await p.keyboard.press('Tab');check(await p.locator('#reset-cancel').evaluate('(e)=>e===document.activeElement'),'Tab wraps inside modal')
  await p.keyboard.press('Shift+Tab');check(await p.locator('#reset-confirm').evaluate('(e)=>e===document.activeElement'),'Shift Tab stays inside modal')
  await p.keyboard.press('Escape');check(await raw()==before and await p.locator('[data-action="start"]').evaluate('(e)=>e===document.activeElement'),'Escape cancels and restores origin')
  await p.locator('[data-action="start"]').click();await p.keyboard.press('Enter');check(await raw()==before and await p.locator('#reset-confirm-panel').is_hidden(),'default Enter cancels safely')
  for n in range(1,6):
   await p.locator('[data-action="chapters"]').click();await p.locator(f'[data-chapter="{n}"]').click();check(await raw()==before,'chapter offer preserves save')
   await p.locator('#reset-cancel').click();check(await raw()==before and await p.locator(f'[data-chapter="{n}"]').evaluate('(e)=>e===document.activeElement'),'chapter cancel restores origin without reset')
   await p.locator('#chapters-panel [data-action="back-main"]').click()
  for n,entry in enumerate(['intro','ch2_drive','c3_open','c4_open','c5_open'],1):
   await seed();await p.locator('[data-action="chapters"]').click();await p.locator(f'[data-chapter="{n}"]').click();await p.wait_for_timeout(500);await p.locator('#reset-confirm').click()
   await p.wait_for_function('(s)=>Economy.state.scene===s&&!Game.isSpeaking()&&!document.getElementById("game").hidden',arg=entry)
   check(await p.evaluate('!Economy.state.flags.a3_test'),'confirmed chapter replaces old state')
   check(await p.evaluate('Economy.state.scene')==entry,'confirmed correct chapter')
   await p.evaluate('Game.toMenu()')
  await seed();await p.locator('[data-action="start"]').click();await p.wait_for_timeout(500);await p.locator('#reset-confirm').click();await p.evaluate('document.getElementById("reset-confirm").click()');await p.wait_for_function('Economy.state.scene==="intro"&&!Game.isSpeaking()&&!document.getElementById("game").hidden')
  check(await p.evaluate('!Economy.state.flags.a3_test&&Economy.state.cc===0'),'confirmed new case starts once')
  await p.evaluate('Game.toMenu();Economy.reset();Menu.open()');await p.wait_for_timeout(100);check(await p.locator('[data-action="start"]').evaluate('(e)=>e===document.activeElement'),'no save focuses Start')
  await p.locator('[data-action="start"]').click();check(await p.locator('#reset-confirm-panel').is_visible(),'no-save new case still requires deliberate confirmation')
  await p.evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",repeat:true,bubbles:true}))');check(await p.locator('#reset-confirm-panel').is_visible(),'held Enter ignored')
  await p.evaluate('async()=>{if(document.fullscreenElement)await document.exitFullscreen();document.documentElement.requestFullscreen=()=>Promise.resolve()}');await p.set_viewport_size({'width':390,'height':844});await p.locator('#reset-cancel').click();check(await p.locator('#reset-confirm-panel').is_hidden(),'mobile-size cancel reachable')
  check(not errors,'no uncaught browser errors '+str(errors));print({'checks':checks,'errors':errors,'url':URL});await b.close()
asyncio.run(main())
