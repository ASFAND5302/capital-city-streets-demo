"""Optional quest walkthrough in actual DOM, with fresh page reloads."""
import asyncio,sys,json
from playwright.async_api import async_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8080/index.html'
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']);p=await b.new_page();errors=[];checks=0
  p.on('pageerror',lambda e:errors.append(str(e)))
  def check(v,m):
   nonlocal checks
   assert v,m;checks+=1
  await p.add_init_script("localStorage.setItem('ccs-tts','0');localStorage.setItem('ccs-realvoices','0')")
  async def ready():
   await p.wait_for_function('typeof Game!=="undefined"&&Game.story()&&typeof Menu!=="undefined"')
   await p.evaluate('''document.getElementById('splash')?.classList.add('gone');TTS.setEnabled(false);RealVoices.setEnabled(false);for(const obj of [Music,BlindMusic,PremiumAudio,OGAudio,Realistic,SFX])for(const key of Object.keys(obj))if(typeof obj[key]==='function'&&!['isEnabled','setEnabled'].includes(key))obj[key]=()=>{}''')
  async def state():return await p.evaluate('JSON.parse(JSON.stringify(Economy.state))')
  await p.goto(URL);await ready();d=await p.evaluate('fetch("data/city.json").then(r=>r.json())');q=d['quests'][0];places={v['id']:v for v in d['pois']}
  async def visit(id):
   await p.evaluate('''p=>{if(CityMode.isActive())CityMode.exit();Economy.state.world={version:1,visited:[],conversations:{},...Economy.state.world,x:p.x,y:p.y,riding:false,marker:null,starterGranted:true};Economy.save();return CityMode.enter()}''',places[id]);await p.keyboard.press('Enter');await p.keyboard.press('4')
  async def reload():
   await p.reload();await ready();await p.locator('[data-action="explore"]').click();await p.wait_for_function('CityMode.isActive()')
  await p.evaluate('Economy.reset();Economy.apply({cc:700,health:-20})');await visit(q['giver'])
  check(await p.locator('#city-quests').is_visible(),'giver opens quest panel');await p.keyboard.press('Escape');check(not (await state())['quests'],'opening and declining never accepts');await p.keyboard.press('4')
  await p.evaluate('window.oldQuestButton=document.querySelector("#city-quest-list button")');await p.keyboard.press('2');check(not (await state())['quests'],'tracking does not accept');await p.keyboard.press('1');check((await state())['quests'][q['id']]['status']=='active','accepts explicitly')
  before=await state();await p.evaluate('document.getElementById("city-action-use").click()');check((await state())==before,'hidden service blocked behind quest panel');await p.evaluate('window.oldQuestButton.click()');check((await state())==before,'stale pre-render pointer blocked')
  await p.keyboard.press('ArrowLeft');await p.keyboard.press('g');check((await state())==before,'quest modal blocks world commands');await p.keyboard.press('Tab');check(await p.locator('#city-quest-list button').nth(1).evaluate('(e)=>e===document.activeElement'),'Tab reaches track');await p.keyboard.press('Shift+Tab');check(await p.locator('#city-quest-list button').nth(0).evaluate('(e)=>e===document.activeElement'),'Shift Tab reaches action')
  await reload();check((await state())['quests'][q['id']]['done']==[],'accept persists reload');await visit(q['objectives'][1]['poi']);await p.keyboard.press('1');check((await state())['quests'][q['id']]['done']==[],'out of order check rejected')
  for i,o in enumerate(q['objectives']):
   await visit(o['poi']);await p.locator('#city-quest-list button').nth(0).click();check(len((await state())['quests'][q['id']]['done'])==i+1,'explicit objective');await p.evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"1",repeat:true,bubbles:true}))');check((await state())['cc']==700,'no early payout');await reload();check(len((await state())['quests'][q['id']]['done'])==i+1,'objective survives reload')
  await visit(q['giver']);await p.locator('#city-quest-list button').nth(0).click();s=await state();check(s['cc']==820 and s['quests'][q['id']]['rewardPaid'],'single reward and receipt');await p.locator('#city-quest-list button').nth(0).click(force=True);check((await state())['cc']==820,'repeat pointer cannot pay');await reload();await visit(q['giver']);await p.keyboard.press('1');check((await state())['cc']==820,'reload cannot repay')
  await p.evaluate('async()=>{if(document.fullscreenElement)await document.exitFullscreen();document.documentElement.requestFullscreen=()=>Promise.resolve()}');await p.set_viewport_size({'width':390,'height':844});check(await p.locator('#city-quests').evaluate('(e)=>{let r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}'),'mobile panel fits')
  await p.keyboard.press('Escape');check(await p.locator('#city-action-quest').evaluate('(e)=>e===document.activeElement'),'close restores quest button focus');check(not errors,'no browser errors '+str(errors));print({'checks':checks,'url':URL,'errors':errors});await b.close()
asyncio.run(main())
