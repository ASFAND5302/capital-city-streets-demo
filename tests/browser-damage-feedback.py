"""B7 actual engine/DOM with controllable damage-speech completion; no listening claim."""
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
   await p.evaluate('''()=>{document.getElementById('splash')?.classList.add('gone');for(const obj of [Music,BlindMusic,PremiumAudio,OGAudio,Realistic,SFX])for(const k of Object.keys(obj))if(typeof obj[k]==='function'&&!['isEnabled','setEnabled'].includes(k))obj[k]=()=>{};window.events=[];window.release=null;const original=TTS.hardStop;TTS.hardStop=()=>{const f=window.release;window.release=null;if(f)f();original();};TTS.speak=(t,profile)=>{window.events.push({text:t,profile});if(t.startsWith('You took '))return new Promise(r=>window.release=r);return Promise.resolve();};TTS.interrupt=t=>Promise.resolve();}''')
  async def damage(health,chance):
   await p.evaluate('''({health,chance})=>{Economy.reset();Economy.apply({cc:700,health:health-100});window.events=[];document.getElementById('log-lines').innerHTML='';const d=Game.story();d.scenes.test_damage={chapter:4,location:'Source',nodes:[{lines:[],choices:[{label:'Damage fixture',goto:'test_target',...(chance?{chance:{fail:1,failGoto:'test_target',failEffects:{health:-20}}}:{effects:{health:-20}})}]}]};d.scenes.test_target={chapter:4,location:'Target',nodes:[{lines:[{speaker:'glasses',text:'Following destination dialogue.'}],choices:[{label:'Stay',goto:'test_target'}]}]};Game.play('test_damage',true);}''',{'health':health,'chance':chance})
   await p.wait_for_function('!Game.isSpeaking()');await p.wait_for_timeout(500);await p.locator('#choices button').filter(has_text='Damage fixture').click();await p.wait_for_function('window.release!==null')
  await p.goto(URL);await ready()
  for chance in [False,True]:
   await damage(54,chance);await p.wait_for_timeout(150)
   events=await p.evaluate('window.events.filter(e=>e.text.startsWith("You took "))')
   check(events[0]['text']=='You took 20 damage, health 34 of 100. Warning: low health.','actual loss, remaining health and warning')
   check(events[0]['profile']['_skipReal'] is True,'damage line explicitly uses TTS, not guessed recording')
   check(await p.evaluate('!window.events.some(e=>e.text==="Following destination dialogue.")'),'following story waits for damage speech')
   check(await p.evaluate('Game.isSpeaking()&&Economy.state.health===34'),'report participates in normal narration with correct state')
   check('You took 20 damage' in await p.locator('#log-lines').inner_text(),'report retained in narration feed')
   await p.keyboard.press('j');await p.wait_for_timeout(100);check(await p.locator('#story-prompt').is_visible(),'journal can pause the damage report')
   await p.keyboard.press('Enter');await p.wait_for_function('window.release!==null');check(await p.evaluate('Economy.state.health')==34,'resuming report does not apply damage twice')
   await p.evaluate('window.release()');await p.wait_for_function('!Game.isSpeaking()');check(await p.evaluate('window.events.some(e=>e.text==="Following destination dialogue.")'),'dialogue starts after report finishes')
   check((await p.locator('#log-lines').inner_text()).count('You took 20 damage')==1,'report resume does not duplicate feed entry')
  await damage(5,False);check(await p.evaluate('window.events.find(e=>e.text.startsWith("You took ")).text.startsWith("You took 5 damage, health 0 of 100.")'),'lethal damage reports clamped loss and zero health')
  saved=await p.evaluate('JSON.parse(localStorage.getItem("ccs-save"))');check(saved['scene']=='hospital' and saved['hospitalReturn']=='c4_open' and saved['health']==100 and saved['cc']==200,'hospital recovery saved before lengthy report')
  await p.reload();await ready();await p.locator('[data-action="continue"]').click();await p.locator('#choices button').filter(has_text='Return to the opening').wait_for(state='visible');check(await p.evaluate('Economy.state.health===100&&Economy.state.cc===200'),'reload during report does not leave zero-health save or repeat fee')
  await damage(100,False);await p.evaluate('Game.toMenu()');await p.wait_for_timeout(150);check(await p.locator('#game').is_hidden(),'menu exit during report remains final')
  check(await p.evaluate('!window.events.some(e=>e.text==="Following destination dialogue.")'),'stale report completion cannot restart dialogue after exit')
  check(not errors,'no uncaught errors '+str(errors));print({'checks':checks,'errors':errors,'url':URL});await b.close()
asyncio.run(main())
