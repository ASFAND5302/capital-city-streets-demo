"""B8 actual fight choice, controlled risk and speech ordering (no acoustic claim)."""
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
   await p.wait_for_function('typeof Game!=="undefined"&&Game.story()')
   await p.evaluate('''()=>{document.getElementById('splash')?.classList.add('gone');for(const obj of [Music,BlindMusic,PremiumAudio,OGAudio,Realistic,SFX])for(const k of Object.keys(obj))if(typeof obj[k]==='function'&&!['isEnabled','setEnabled'].includes(k))obj[k]=()=>{};window.events=[];window.release=null;const stop=TTS.hardStop;TTS.hardStop=()=>{const f=window.release;window.release=null;if(f)f();stop();};TTS.speak=(t,profile)=>{window.events.push({text:t,profile});if(window.holdSuccess&&t.startsWith('You block the high hook'))return new Promise(r=>window.release=r);return Promise.resolve();};TTS.interrupt=()=>Promise.resolve();}''')
  async def start(health=100,random=.9):
   await p.evaluate('''({health,random})=>{Economy.reset();Economy.apply({cc:700,health:health-100});Math.random=()=>random;window.events=[];window.holdSuccess=false;Game.play('fight_r1',true);}''',{'health':health,'random':random});await p.wait_for_function('!Game.isSpeaking()');await p.wait_for_timeout(500)
  async def block():await p.locator('#choices button').filter(has_text='Block it').click()
  await p.goto(URL);await ready();await start();await p.evaluate('window.holdSuccess=true');await block();await p.wait_for_function('window.release!==null')
  check(await p.evaluate('Economy.state.scene')=='fight_r2','successful block advances to round two')
  check(await p.evaluate('Economy.state.health===100&&Economy.state.cc===700'),'success adds no damage or payout')
  check(await p.evaluate('Game.isSpeaking()'),'success report is awaited')
  check(await p.evaluate('!window.events.some(e=>e.text.startsWith("The right one drops"))'),'round-two dialogue cannot interrupt confirmation')
  check(await p.evaluate('window.events.find(e=>e.text.startsWith("You block the high hook")).profile._skipReal===true'),'confirmation uses explicit TTS fallback')
  check('You block the high hook' in await p.locator('#log-lines').inner_text(),'confirmation in feed')
  await p.keyboard.press('j');check(await p.locator('#story-prompt').is_visible(),'journal pauses success report');await p.keyboard.press('Enter');await p.wait_for_function('window.release!==null');await p.evaluate('window.release()');await p.wait_for_function('!Game.isSpeaking()')
  check(await p.evaluate('window.events.some(e=>e.text.startsWith("The right one drops"))'),'round-two dialogue follows finished report')
  await p.reload();await ready();await p.locator('[data-action="continue"]').click();await p.locator('#choices button').filter(has_text='Knee up').wait_for(state='visible')
  check(await p.evaluate('Economy.state.scene==="fight_r2"&&Economy.state.health===100'),'reload resumes earned round two')
  await start(random=.1);await block();await p.wait_for_function('Economy.state.health===85&&!Game.isSpeaking()')
  check(await p.evaluate('Economy.state.scene')=='fight_r1','failure stays round one');check(await p.evaluate('!window.events.some(e=>e.text.startsWith("You block the high hook"))'),'failure never claims success')
  check(await p.evaluate('window.events.some(e=>e.text.startsWith("You took 15 damage, health 85"))'),'failure retains B7 damage announcement')
  await p.wait_for_timeout(500);await block();await p.wait_for_function('Economy.state.health===70&&!Game.isSpeaking()');check(await p.evaluate('Economy.state.scene')=='fight_r1','failed attempt remains retryable')
  await p.evaluate('Math.random=()=>.9');await p.wait_for_timeout(500);await block();await p.wait_for_function('Economy.state.scene==="fight_r2"&&!Game.isSpeaking()');check(await p.evaluate('Economy.state.health')==70,'success after failures advances without extra loss')
  await start(health=10,random=.1);await block();await p.wait_for_function('Economy.state.scene==="hospital"&&!Game.isSpeaking()');check(await p.evaluate('Economy.state.hospitalReturn==="intro"&&Economy.state.health===100&&Economy.state.cc===200'),'lethal failure preserves chapter-one hospital recovery')
  await start();await p.locator('#choices button').filter(has_text='Slip left and counter').click();await p.wait_for_function('Economy.state.scene==="fight_r2"&&!Game.isSpeaking()');check(await p.evaluate('Economy.state.health')==100,'original counter route remains unchanged')
  check(not errors,'no uncaught errors '+str(errors));print({'checks':checks,'errors':errors,'url':URL});await b.close()
asyncio.run(main())
