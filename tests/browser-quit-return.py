"""A6 real Chromium pointer, keyboard and emulated-touch Quit return flow."""
import asyncio,sys
from playwright.async_api import async_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8080/index.html'
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(args=['--no-sandbox','--disable-webgl']);p=await b.new_page(has_touch=True);checks=0;errors=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  def check(v,m):
   nonlocal checks
   assert v,m;checks+=1
  await p.add_init_script("localStorage.setItem('ccs-tts','0');localStorage.setItem('ccs-realvoices','0');localStorage.setItem('ccs-musvol','0');localStorage.setItem('ccs-ambvol','0')")
  await p.goto(URL);await p.wait_for_function('typeof Game!=="undefined"&&Game.story()');await p.wait_for_timeout(100)
  await p.evaluate('''()=>{document.getElementById('splash')?.classList.add('gone');window.messages=[];TTS.interrupt=t=>{window.messages.push(t);return Promise.resolve();};TTS.sayNav=TTS.interrupt;}''')
  async def raw():return await p.evaluate('localStorage.getItem("ccs-save")')
  for saved in [False,True]:
   await p.evaluate('''saved=>{Economy.reset();if(saved){Economy.apply({cc:1234,health:-30,setFlag:'a6_test',addItem:'case-files'});Economy.state.scene='corner_store';Economy.save();}Menu.open();}''',saved);await p.wait_for_timeout(100);before=await raw()
   for method in ['pointer','Enter','Space','Escape']:
    await p.locator('[data-action="quit"]').click();check(await p.locator('#quit-back').is_visible(),'Quit has visible return control')
    check(await p.locator('#quit-back').evaluate('(e)=>e===document.activeElement'),'Quit focuses return control')
    check(await p.evaluate('window.messages.at(-1).includes("Back to main menu")'),'Quit narration describes return path')
    check(await raw()==before,'Quit opening preserves save')
    if method=='pointer':await p.locator('#quit-back').click()
    else:await p.keyboard.press(' ' if method=='Space' else method)
    check(await p.locator('#quit-panel').is_hidden() and await p.locator('#menu-list-wrap').is_visible(),'return method restores main menu '+method)
    check(await raw()==before,'return preserves save '+method)
    selector='#menu-continue' if saved else '[data-action="start"]';check(await p.locator(selector).evaluate('(e)=>e===document.activeElement'),'return restores safe main-menu focus')
   for size in [{'width':390,'height':844},{'width':844,'height':390}]:
    await p.set_viewport_size(size);await p.locator('[data-action="quit"]').tap();await p.wait_for_timeout(200)
    check(await p.locator('#quit-back').evaluate('(e)=>{let r=e.getBoundingClientRect();return r.width>=44&&r.height>=44}'),'minimum touch target size')
    await p.locator('#quit-back').scroll_into_view_if_needed();check(await p.locator('#quit-back').evaluate('(e)=>{let r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}'),'return button reachable in mobile orientation')
    await p.locator('#quit-back').tap();check(await p.locator('#menu-list-wrap').is_visible(),'one tap on return button reopens menu')
    check(await raw()==before,'touch return preserves save')
  check(not errors,'no uncaught errors '+str(errors));print({'checks':checks,'errors':errors,'url':URL});await b.close()
asyncio.run(main())
