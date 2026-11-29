"""Real DOM conversation input and full-page reload checks; narration muted."""
import asyncio,sys
from playwright.async_api import async_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8080/index.html'
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']);p=await b.new_page();errors=[];checks=0
  p.on('pageerror',lambda e:errors.append(str(e)))
  def check(v,m):
   nonlocal checks
   assert v,m;checks+=1
  await p.add_init_script("localStorage.setItem('ccs-tts','0');localStorage.setItem('ccs-realvoices','0');localStorage.setItem('ccs-musvol','0');localStorage.setItem('ccs-ambvol','0')")
  async def ready():
   await p.wait_for_function('typeof Game!=="undefined"&&Game.story()&&typeof Menu!=="undefined"');await p.wait_for_timeout(100)
   await p.evaluate('document.getElementById("splash")?.classList.add("gone");TTS.setEnabled(false);RealVoices.setEnabled(false)')
   await p.evaluate('''for(const obj of [Music,BlindMusic,PremiumAudio,OGAudio,Realistic,SFX])for(const key of Object.keys(obj))if(typeof obj[key]==='function'&&!['isEnabled','setEnabled'].includes(key))obj[key]=()=>{}''')
  async def shared():return await p.evaluate('JSON.stringify({...Economy.state,world:null})')
  async def text():return await p.locator('#city-interaction-result').inner_text()
  await p.goto(URL);await ready();await p.evaluate('Economy.reset();Economy.apply({cc:725,health:-50});Economy.state.scene="corner_store"')
  places=await p.evaluate('fetch("data/city.json").then(r=>r.json()).then(d=>d.pois.filter(p=>p.npc))')
  for place in places:
   await p.evaluate('''p=>{if(CityMode.isActive())CityMode.exit();Economy.state.world={version:1,visited:[],conversations:{},...Economy.state.world,x:p.x,y:p.y,riding:false,marker:null,starterGranted:true};Economy.save();return CityMode.enter()}''',place)
   await p.keyboard.press('Enter');check(await p.locator('#city-action-talk').is_visible(),'Talk is visible at '+place['id'])
   before=await shared();await p.keyboard.press('3');check(await text()==place['npc']['greeting'],'first greeting '+place['id'])
   check(await p.locator('#city-location-actions').is_hidden(),'service buttons hidden during conversation')
   await p.keyboard.press('ArrowLeft');await p.keyboard.press('g');check(await shared()==before,'dialogue cannot move or change shared state')
   await p.keyboard.press('Tab');check(await p.locator('#city-conversation-topics button').nth(1).evaluate('(e)=>e===document.activeElement'),'Tab follows actual topics')
   await p.keyboard.press('Shift+Tab');check(await p.locator('#city-conversation-topics button').nth(0).evaluate('(e)=>e===document.activeElement'),'Shift Tab returns to first topic')
   for index,topic in enumerate(place['npc']['topics']):
    before=await shared();await p.keyboard.press(str(index+1));check(await text()==topic['text'],'default response '+topic['id'])
    await p.keyboard.press(str(index+1));check(await text()==topic['repeatText'],'repeat response '+topic['id'])
    check(await shared()==before,'topic cannot award money, health or clues')
    for variant in topic.get('variants',[]):
     await p.evaluate('''v=>{if(v.condition.flag)Economy.apply({setFlag:v.condition.flag});if(v.condition.item)Economy.apply({addItem:v.condition.item});}''',variant)
     before=await shared();await p.locator('#city-conversation-topics button').nth(index).click();check(await text()==variant['text'],'story-aware response '+variant['id'])
     await p.locator('#city-conversation-topics button').nth(index).click();check(await text()==variant['repeatText'],'branch repeat '+variant['id'])
     check(await shared()==before,'conditional dialogue changes no shared state')
   before=await shared();await p.evaluate('document.getElementById("city-action-use").click()');check(await shared()==before,'hidden location service cannot fire while talking')
   await p.keyboard.press('Escape');check(await p.locator('#city-action-talk').evaluate('(e)=>e===document.activeElement'),'Escape returns focus to Talk')
   await p.locator('#city-action-leave').focus();await p.keyboard.press('Enter');check(await p.locator('#city-interaction').is_hidden(),'focused leave returns to street')
  check(await p.evaluate('Object.keys(JSON.parse(localStorage.getItem("ccs-save")).world.conversations).length')==3,'all three contacts remembered together')
  last=places[-1];await p.reload();await ready();await p.locator('[data-action="explore"]').click();await p.wait_for_function('CityMode.isActive()');await p.keyboard.press('Enter');await p.keyboard.press('3')
  check(await text()==last['npc']['repeatGreeting'],'repeat greeting survives actual page reload')
  await p.keyboard.press('1');check(await text()==last['npc']['topics'][0]['repeatText'],'heard-topic response survives actual page reload')
  before=await shared();await p.evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"2",repeat:true,bubbles:true}))');check(await shared()==before,'held topic key has no shared effects')
  await p.evaluate('''window.blockSave=true;window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(window.blockSave&&k==='ccs-save')throw new DOMException('quota','QuotaExceededError');return originalSet.call(this,k,v)};void 0''')
  await p.keyboard.press('1');check('session-only' in await p.locator('#city-caption').inner_text(),'conversation memory save failure is explained')
  await p.evaluate('window.blockSave=false');await p.keyboard.press('1');check('autosaved' in await p.locator('#city-save-status').inner_text(),'conversation memory save recovers')
  await p.evaluate('async()=>{if(document.fullscreenElement)await document.exitFullscreen();document.documentElement.requestFullscreen=()=>Promise.resolve()}');await p.set_viewport_size({'width':390,'height':844})
  check(await p.locator('#city-interaction').evaluate('(e)=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}'),'mobile-size conversation panel fits')
  await p.locator('#city-conversation-back').click();check(await p.locator('#city-action-talk').is_visible(),'mobile Back returns to location services')
  await p.locator('#city-action-leave').click();check(await p.locator('#city-interaction').is_hidden(),'mobile Leave exits to street')
  check(not errors,'uncaught errors '+str(errors));print({'checks':checks,'contacts':len(places),'errors':errors,'url':URL},flush=True);await b.close()
asyncio.run(main())
