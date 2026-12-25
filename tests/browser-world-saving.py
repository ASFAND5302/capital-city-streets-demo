"""Fresh-page persistence checks in real Chromium. Local test server required."""
import asyncio,sys,json
from playwright.async_api import async_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8080/index.html'
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage','--disable-webgl']);p=await b.new_page();checks=0;errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  def check(v,m):
   nonlocal checks
   assert v,m;checks+=1
  await p.add_init_script("localStorage.setItem('ccs-tts','0');localStorage.setItem('ccs-realvoices','0');localStorage.setItem('ccs-musvol','0');localStorage.setItem('ccs-ambvol','0')")
  await p.goto('http://127.0.0.1:8080/docs/')
  await p.evaluate('''()=>{localStorage.setItem('ccs-save',JSON.stringify({scene:'corner_store',cc:901,health:55,flags:{cache_payphone_rusty:true,bounty_mug:true,bounty_mug_paid:true,gritBuff:true},items:['case-files'],boatRadio:{mood:'midtown',boosted:true}}));localStorage.setItem('ccs-city',JSON.stringify({x:13,y:12,riding:true,marker:{x:14,y:18}}));localStorage.setItem('ccs-city-starter','1')}''')
  async def ready():
   await p.wait_for_function('typeof Game!=="undefined"&&Game.story()&&typeof Menu!=="undefined"');await p.wait_for_timeout(100)
   await p.evaluate('document.getElementById("splash")?.classList.add("gone");TTS.setEnabled(false);RealVoices.setEnabled(false)')
   await p.evaluate('''for(const obj of [Music,BlindMusic,PremiumAudio,OGAudio,Realistic,SFX])for(const key of Object.keys(obj))if(typeof obj[key]==='function'&&!['isEnabled','setEnabled'].includes(key))obj[key]=()=>{}''')
  async def explore():
   await p.locator('[data-action="explore"]').click();await p.wait_for_function('CityMode.isActive()')
  async def snap():return await p.evaluate('JSON.parse(localStorage.getItem("ccs-save"))')
  await p.goto(URL);await ready();check(await p.evaluate('Economy.state.cc===901&&Economy.state.flags.gritBuff'),'boot hydrates shared progress before direct city entry')
  await explore();s=await snap();check(s['cc']==901 and s['health']==55 and s['scene']=='corner_store','direct Explore preserves shared/story progress')
  check(s['world']['x']==13 and s['world']['y']==12 and s['world']['riding'] and s['world']['marker']['y']==18,'legacy cursor, riding and marker migrated')
  check(s['saveVersion']==2 and s['world']['visited']==['payphone_rusty'],'arrival visit and schema versions persisted')
  check('upgraded' in await p.locator('#city-caption').inner_text(),'migration is explained in city entry')
  await p.keyboard.press('Enter');await p.keyboard.press('2');check((await snap())['cc']==901,'legacy cache receipt prevents replay payout');await p.keyboard.press('Escape')
  await p.keyboard.press('b');await p.keyboard.press('g');await p.keyboard.press(']');await p.keyboard.press(']');await p.keyboard.press('3')
  # Reach the greenhouse bench without teleporting; N routes remain usable.
  import re
  for _ in range(40):
   s=await snap();w=s['world']
   if w['x']==13 and w['y']==8:break
   await p.keyboard.press('n');cue=await p.locator('#city-caption').inner_text();m=re.search(r'Next: (north|south|east|west)',cue);assert m,cue
   await p.keyboard.press({'north':'ArrowUp','south':'ArrowDown','east':'ArrowRight','west':'ArrowLeft'}[m[1]])
  s=await snap();check(s['world']['x']==13 and s['world']['y']==8,'movement and marker arrival persisted')
  await p.keyboard.press('Enter');await p.keyboard.press('2');s=await snap();check(s['cc']==1201 and s['flags']['cache_greenhouse_bench'] and 'greenhouse_bench' in s['world']['visited'],'cache reward, receipt and visit share one save')
  # Leave a stale independent cursor and refresh while the modal is open.
  await p.evaluate('localStorage.setItem("ccs-city",JSON.stringify({x:0,y:0,riding:true}))');await p.reload();await ready();await explore();s=await snap()
  check(s['world']['x']==13 and s['world']['y']==8 and not s['world']['riding'],'canonical world beats stale legacy cursor after real reload')
  check(s['cc']==1201 and s['health']==55 and s['flags']['bounty_mug_paid'] and 'case-files' in s['items'],'real reload retains money, health, bounty receipts and inventory')
  check(await p.locator('#city-interaction').is_hidden(),'modal does not reopen on load')
  await p.keyboard.press('j');check('Visited 2 of 22' in await p.locator('#city-caption').inner_text(),'discovery count survives reload')
  await p.keyboard.press('Enter');await p.keyboard.press('2');check((await snap())['cc']==1201,'cache cannot pay again after full reload');await p.keyboard.press('Escape')
  await p.keyboard.press('Escape');await p.locator('[data-action="continue"]').click();await p.wait_for_function('!Game.isSpeaking()&&Economy.state.scene==="corner_store"')
  check((await snap())['flags']['cache_greenhouse_bench'],'Continue resumes story without losing world rewards')
  # Fresh shared case reset clears city receipts/cursor as explicitly advertised.
  await p.evaluate('Game.toMenu()');await p.locator('[data-action="start"]').click();await p.wait_for_timeout(500);await p.locator('#reset-confirm').click();await p.wait_for_function('!Game.isSpeaking()&&Economy.state.scene==="intro"')
  check(await p.evaluate('Economy.state.world===null&&!localStorage.getItem("ccs-city")&&!localStorage.getItem("ccs-city-starter")'),'new case clears old city state and starter receipt')
  # Create a city-only profile, whose Continue should return to the city.
  await p.evaluate('Game.toMenu();Economy.reset();Menu.open()');await explore();s=await snap();check(s['cc']==500 and s['world']['starterGranted'],'fresh city stake is saved')
  await p.evaluate('Economy.apply({cc:-500});Economy.save()');await p.keyboard.press('Escape');await p.reload();await ready()
  check('city exploration' in await p.locator('#menu-continue .msub').inner_text(),'Continue describes a city-only save')
  await p.locator('[data-action="continue"]').click();await p.wait_for_function('CityMode.isActive()');check((await snap())['cc']==0,'city-only Continue resumes without regranting spent stake')
  # Simulate a quota failure only on the authoritative save, then recover.
  await p.evaluate('''window.blockSave=true;window.originalSet=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(window.blockSave&&k==='ccs-save')throw new DOMException('quota','QuotaExceededError');return originalSet.call(this,k,v)};void 0''')
  await p.keyboard.press('ArrowRight');check('Saving unavailable' in await p.locator('#city-save-status').inner_text(),'failed persistence has visible status')
  check('session-only' in await p.locator('#city-caption').inner_text(),'failed movement save warns through narration caption')
  await p.evaluate('window.blockSave=false');await p.keyboard.press('ArrowLeft');check('autosaved' in await p.locator('#city-save-status').inner_text(),'successful write clears failure status')
  check(not errors,'no uncaught errors: '+str(errors));print({'checks':checks,'errors':errors,'url':URL},flush=True);await b.close()
asyncio.run(main())
