"""A2 real DOM knockout, canonical reload and chapter-selection integration.
Damage/chance fixtures exercise both existing knockout paths without manual combat.
"""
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
   await p.evaluate('''()=>{document.getElementById('splash')?.classList.add('gone');for(const obj of [Music,BlindMusic,PremiumAudio,OGAudio,Realistic,SFX])for(const k of Object.keys(obj))if(typeof obj[k]==='function'&&!['isEnabled','setEnabled'].includes(k))obj[k]=()=>{};}''')
  starts=['intro','ch2_drive','c3_open','c4_open','c5_open']
  await p.goto(URL);await ready()
  for chance in [False,True]:
   for i,entry in enumerate(starts,1):
    await p.evaluate('''({entry,i,chance})=>{Economy.reset();Economy.apply({cc:700,level:i});const n=Game.story().scenes[entry].nodes[0];n.choices=[{label:'A2 test damage',goto:entry,...(chance?{chance:{fail:1,failEffects:{health:-100},failGoto:entry}}:{effects:{health:-100}})}];Game.play(entry,true);}''',{'entry':entry,'i':i,'chance':chance})
    await p.wait_for_function('!Game.isSpeaking()');await p.wait_for_timeout(500);await p.locator('#choices button').filter(has_text='A2 test damage').click()
    await p.wait_for_function('Economy.state.scene==="hospital"&&!Game.isSpeaking()')
    check(await p.evaluate('Economy.state.hospitalReturn')==entry,'saved chapter opening')
    check(await p.evaluate('Economy.state.health===100&&Economy.state.cc===200'),'economy unchanged by routing fix')
    await p.reload();await ready();await p.locator('[data-action="continue"]').click();await p.wait_for_function('Economy.state.scene==="hospital"&&!Game.isSpeaking()')
    await p.locator('#choices button').filter(has_text='Return to the opening').wait_for(state='visible');check(await p.locator('#choices button').filter(has_text='Return to the opening').count()==1,'one recovery option after full reload')
    await p.wait_for_timeout(500);await p.locator('#choices button').filter(has_text='Return to the opening').click();await p.wait_for_function('(entry)=>Economy.state.scene===entry&&!Game.isSpeaking()',arg=entry);check(await p.evaluate('Economy.state.scene')==entry,'hospital returns to same chapter')
    check(await p.evaluate('Economy.state.cc')==200,'no second hospital charge')
  await p.evaluate('Game.toMenu()');await p.locator('[data-action="chapters"]').click();await p.locator('[data-chapter="2"]').click();await p.wait_for_timeout(500);await p.locator('#reset-confirm').click();await p.wait_for_function('Economy.state.scene==="ch2_drive"&&!Game.isSpeaking()');check(await p.evaluate('Economy.state.flags.ch2_started===true'),'chapter menu seeds chapter two flag')
  check(not errors,'no uncaught browser errors '+str(errors));print({'checks':checks,'knockouts':10,'errors':errors,'url':URL});await b.close()
asyncio.run(main())
