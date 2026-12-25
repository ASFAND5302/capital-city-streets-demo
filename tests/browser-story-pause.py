"""A4 controllable speech completion in real DOM; no acoustic certification."""
import asyncio,sys
from playwright.async_api import async_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8080/index.html'
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(args=['--no-sandbox','--disable-webgl']);p=await b.new_page();checks=0;errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  def check(v,m):
   nonlocal checks
   assert v,m;checks+=1
  await p.add_init_script("localStorage.setItem('ccs-tts','0');localStorage.setItem('ccs-realvoices','0');localStorage.setItem('ccs-musvol','0');localStorage.setItem('ccs-ambvol','0')")
  await p.goto(URL);await p.wait_for_function('typeof Game!=="undefined"&&Game.story()')
  await p.evaluate('''()=>{document.getElementById('splash')?.classList.add('gone');for(const obj of [Music,BlindMusic,PremiumAudio,OGAudio,Realistic,SFX])for(const k of Object.keys(obj))if(typeof obj[k]==='function'&&!['isEnabled','setEnabled'].includes(k))obj[k]=()=>{};
  window.lines=[];window.prompts=[];window.release=null;window.hold=true;const original=TTS.hardStop;TTS.hardStop=()=>{const f=window.release;window.release=null;if(f)f();original();};TTS.speak=(t,p)=>{if(p?._charId){window.lines.push(t);if(window.hold)return new Promise(r=>window.release=r);}return Promise.resolve();};TTS.interrupt=t=>{window.prompts.push(t);return Promise.resolve();};Economy.reset();Game.play('intro',true);}''')
  await p.wait_for_function('window.lines.length===1');first=await p.evaluate('window.lines[0]');before=await p.evaluate('JSON.stringify(Economy.state)');logcount=await p.locator('#log-lines li').count()
  await p.keyboard.press('Escape');await p.wait_for_timeout(200)
  check(await p.locator('#story-prompt').is_visible(),'exit dialog visible mid-line');check(await p.evaluate('window.lines.length')==1,'cancelled speech cannot advance to next line')
  check('Press Enter to return' in await p.locator('#story-prompt-text').inner_text(),'exit instructions complete and visible')
  await p.wait_for_timeout(7300);check(await p.evaluate('Game.exitArmed()'),'exit waits indefinitely rather than timing out')
  check(await p.evaluate('window.lines.length')==1,'story stays paused beyond old timeout')
  await p.keyboard.press('1');await p.keyboard.press('Alt+ArrowLeft');check(await p.evaluate('JSON.stringify(Economy.state)')==before,'choice and back keys cannot change state behind prompt')
  await p.evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",repeat:true,bubbles:true}))');check(await p.locator('#story-prompt').is_visible(),'held Enter cannot exit')
  await p.keyboard.press('Escape');await p.wait_for_function('window.lines.length===2');check(await p.evaluate('window.lines[1]')==first,'Escape resumes interrupted line in full')
  check(await p.locator('#log-lines li').count()==logcount,'resuming line does not duplicate feed entry')
  await p.keyboard.press('j');await p.wait_for_timeout(100);check(await p.locator('#story-prompt-title').inner_text()=='Case journal','J opens modal journal')
  check(await p.evaluate('window.lines.length')==2,'journal stops old runner')
  check(await p.evaluate('window.prompts.at(-1).includes("Case journal")'),'journal routed to speech')
  await p.keyboard.press('Tab');check(await p.locator('#story-prompt-resume').evaluate('(e)=>e===document.activeElement'),'journal focus contained')
  await p.keyboard.press('Enter');await p.wait_for_function('window.lines.length===3');check(await p.evaluate('window.lines[2]')==first,'journal Enter resumes same line instead of skipping')
  await p.keyboard.press('Escape');await p.locator('#story-prompt-resume').click();await p.wait_for_function('window.lines.length===4');check(await p.locator('#story-prompt').is_hidden(),'pointer Keep playing resumes')
  await p.keyboard.press('Escape');await p.keyboard.press('Enter');check(await p.locator('#game').is_hidden(),'deliberate exit Enter returns to menu');count=await p.evaluate('window.lines.length');await p.wait_for_timeout(100);check(await p.evaluate('window.lines.length')==count,'no stale story after exit')
  await p.evaluate('window.hold=false;Game.play("corner_store")');await p.wait_for_function('!Game.isSpeaking()');await p.wait_for_timeout(500);before=await p.evaluate('JSON.stringify(Economy.state)');choicecount=await p.locator('#choices button').count()
  await p.keyboard.press('j');await p.evaluate('document.querySelector("#choices button").click()');check(await p.evaluate('JSON.stringify(Economy.state)')==before,'hidden choice pointer blocked during journal')
  await p.keyboard.press('j');check(await p.locator('#choices button').count()==choicecount,'journal at choices restores choice set')
  check(await p.evaluate('JSON.stringify(Economy.state)')==before,'opening and closing journal preserves state')
  await p.keyboard.press('Escape');await p.keyboard.press('Tab');check(await p.locator('#story-prompt-resume').evaluate('(e)=>e===document.activeElement'),'exit Tab reaches Keep playing');await p.keyboard.press('Enter');check(await p.locator('#game').is_visible() and await p.locator('#story-prompt').is_hidden(),'Enter on Keep playing resumes safely')
  await p.keyboard.press('j');await p.evaluate('async()=>{if(document.fullscreenElement)await document.exitFullscreen();document.documentElement.requestFullscreen=()=>Promise.resolve()}');await p.set_viewport_size({'width':390,'height':844});await p.locator('#story-prompt-resume').click();check(await p.locator('#story-prompt').is_hidden(),'mobile-size journal resume reachable')
  await p.evaluate('window.hold=true;window.lines=[];Game.play("intro",true)');await p.wait_for_function('window.lines.length===1');await p.evaluate('window.release()');await p.wait_for_function('window.lines.length===2');second=await p.evaluate('window.lines[1]')
  await p.keyboard.press('j');await p.wait_for_timeout(100);check(await p.evaluate('window.lines.length')==2,'journal pauses second line without restarting first')
  await p.keyboard.press('Escape');await p.wait_for_function('window.lines.length===3');check(await p.evaluate('window.lines[2]')==second,'resume cursor restores second line, not node start')
  await p.evaluate('Game.toMenu()');check(await p.locator('#story-prompt').is_hidden(),'leaving scene clears pending prompt state')
  check(not errors,'no uncaught errors '+str(errors));print({'checks':checks,'errors':errors,'url':URL});await b.close()
asyncio.run(main())
