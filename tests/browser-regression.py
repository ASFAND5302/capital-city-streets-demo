"""UI/engine smoke checks with muted narration, not a subjective audio playtest.
Run local server: python -m http.server 8080 --bind 0.0.0.0
Then: python tests/browser-regression.py [http://127.0.0.1:8080/index.html]
Requires: pip install playwright; python -m playwright install --with-deps chromium
"""
import asyncio,sys,time
from playwright.async_api import async_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8080/index.html'
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(args=['--no-sandbox','--disable-dev-shm-usage','--disable-webgl'])
  p=await b.new_page();errors=[];failed=[];checks=0
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('response',lambda r:failed.append(r.url) if r.status>=400 else None)
  def check(v,message):
   nonlocal checks
   assert v,message;checks+=1
  await p.add_init_script("localStorage.setItem('ccs-tts','0');localStorage.setItem('ccs-realvoices','0');localStorage.setItem('ccs-musvol','0');localStorage.setItem('ccs-ambvol','0');")
  await p.goto(URL,wait_until='domcontentloaded')
  await p.wait_for_function('typeof Game!=="undefined" && Game.story()')
  await p.evaluate('document.getElementById("splash")?.classList.add("gone");TTS.setEnabled(false);RealVoices.setEnabled(false)')
  start=time.monotonic();await p.evaluate('Music.stop(true);PremiumAudio.stop()');check(time.monotonic()-start<3,'audio stop returns promptly')
  check(await p.locator('#set-mus').input_value()=='0','zero music volume restored in UI')
  # Preserve real DOM/input/engine; suppress music generation during exhaustive scene sweep.
  await p.evaluate('''for(const obj of [Music,BlindMusic,PremiumAudio,OGAudio,Realistic,SFX])for(const key of Object.keys(obj))if(typeof obj[key]==='function'&&!['isEnabled','setEnabled'].includes(key))obj[key]=()=>{};''')
  async def show(sid):
   await p.evaluate('(sid)=>Game.play(sid)',sid)
   await p.wait_for_function('!Game.isSpeaking() && document.querySelectorAll("#choices .choice").length>0')
  async def choose(label):
   await p.wait_for_timeout(470)
   choice=p.locator('#choices button').filter(has_text=label).first
   await choice.click(force=True)
   await p.wait_for_timeout(60)
   await p.wait_for_function('!Game.isSpeaking()')
  await p.evaluate('Economy.reset();Economy.apply({cc:1000})');await show('corner_store')
  await choose('Haggle over the shoebox');before=await p.evaluate('JSON.stringify(Economy.state)')
  await p.evaluate('Game.toMenu();Game.play("help")');await p.wait_for_function('!Game.isSpeaking()')
  check(await p.evaluate('JSON.stringify(Economy.state)')==before,'help leaves full save state and history untouched')
  await p.evaluate('Game.toMenu();Economy.load();Game.play(Economy.state.scene)');await p.wait_for_function('!Game.isSpeaking()')
  check(await p.evaluate('Economy.state.scene')=='store_haggle','continue resumes story after help')
  await p.keyboard.press('Escape');await p.keyboard.press('Escape');check(await p.locator('#game').is_visible(),'Escape again keeps playing')
  await p.keyboard.press('Escape');await p.keyboard.press('Enter');check(await p.locator('#game').is_hidden(),'Enter confirms menu exit')
  await p.evaluate('localStorage.setItem("ccs-save",JSON.stringify({scene:"missing-scene",flags:null,items:null,health:-9,cc:"oops",storyHistory:"bad"}));Economy.load();Game.play(Economy.state.scene)')
  await p.wait_for_function('!Game.isSpeaking()')
  check(await p.evaluate('Economy.state.scene')=='intro','unknown saved scene recovers to start')
  check(await p.evaluate('Economy.state.health===0&&Economy.state.cc===0&&Array.isArray(Economy.state.items)'),'corrupt save fields normalized')
  scenes=await p.evaluate('Object.keys(Game.story().scenes)')
  for sid in scenes:
   await show(sid);check(await p.locator('#choices .choice').count()>0,'scene renders: '+sid)
  # v5.11: the story-menu tour works without entering or moving free roam.
  await p.evaluate('Economy.reset();Economy.apply({cc:1234});localStorage.setItem("ccs-city",JSON.stringify({x:3,y:8,riding:false,marker:{x:4,y:9}}))');await show('ch2_drive')
  walk_before=await p.evaluate('localStorage.getItem("ccs-city")')
  await choose('Cruise around and check out');check(await p.evaluate('Economy.state.scene')=='bonnie_cruise','story tour opens from Chapter Two')
  check(await p.locator('#choices .choice').count()==10,'tour menu renders all district, stadium, continue and back options')
  await choose('Drive by the High Power');check('Jersey Black Bears' in await p.locator('#log-lines').inner_text(),'stadium announcement names teams')
  check('High Power Sports has been the best ever in Capitol City!' in await p.locator('#log-lines').inner_text(),'requested sports slogan reaches dialogue log')
  await choose('Listen to one play');check(await p.evaluate('Economy.state.flags.cruiseFootballPlay===true'),'football detail visited')
  await p.keyboard.press('Alt+ArrowLeft');await p.wait_for_function('!Game.isSpeaking()');check(await p.evaluate('Economy.state.scene')=='cruise_football','keyboard back returns from detail stop')
  await choose('Finish cruising');check(await p.evaluate('Economy.state.scene')=='southside_arrive','tour rejoins original story')
  check(await p.evaluate('Economy.state.cc===1234&&Economy.state.health===100&&Economy.state.heat===0'),'browser tour leaves economy unchanged')
  check(await p.evaluate('localStorage.getItem("ccs-city")')==walk_before,'browser tour preserves walking position and marker')
  # v5.12: boat route/menu preferences work independently of the city map.
  await p.evaluate('Economy.reset();Economy.apply({cc:1234})');await show('speedboat');await choose('Drive the waters')
  check(await p.evaluate('Economy.state.scene')=='boat_explore','boat exploration opens from crossing')
  await choose('Pass the yachts');check(await p.evaluate('Economy.state.flags.boatYachts===true'),'yacht observation logged');await choose('Choose another water')
  await choose('Take the wheel');await choose('Go fast');check(await p.evaluate('Economy.state.flags.boatFast===true&&!Economy.state.flags.fogRun'),'fast run does not solve fog puzzle');await choose('Choose another water')
  await choose('Change or turn up');await choose('upbeat drive mix');check(await p.evaluate('Economy.state.boatRadio.mood==="boat_upbeat"&&Economy.state.boatRadio.boosted'),'upbeat preference applied');await choose('late-night city mix')
  check(await p.evaluate('Economy.state.boatRadio.mood==="midtown"'),'alternate boat preset applied');await choose('Lower the selected')
  check(await p.evaluate('!Economy.state.boatRadio.boosted&&Economy.state.boatRadio.mood==="midtown"'),'lowering preserves selected mix')
  check(await p.evaluate('localStorage.getItem("ccs-musvol")==="0"'),'boat preference leaves muted master setting untouched')
  await choose('Finish cruising');check(await p.evaluate('Economy.state.scene')=='island_arrive','boat route rejoins original island story')
  check(await p.evaluate('Economy.state.cc===1234&&Economy.state.health===100&&Economy.state.heat===0'),'boat route has no numeric economy effects')
  # Original story path from a new game through all five chapters, with puzzle clues.
  await p.evaluate('Economy.reset();Math.random=()=>0.99');await show('intro')
  route=['Put on the Smart Glasses',"Head to Salena's apartment",'Pick the front door lock','Search the writing desk','Keep the note','Search the bookshelf','Take the music box','Examine the bedroom door','Start the jingle','Touch the rosary','Touch the badge','Turn the music box crank','Take the right one','Slip left and counter','Knee up, elbow down','Close the distance','Open the wall safe','Pocket the drive','Melt into the night','Begin Chapter Two','Let Bonnie drive','Walk to the basketball court','Approach the quiet man',"Deal. Let's plan",'Count the heartbeats','Three heartbeats','Smart entry','Duck under','Sidestep and drop','Take the bag','Answer the phone','Drive to Old Chapel','Ask the priest for a fighting loan','Buy The Hurricane','Buy the Iron Chef armor','Open the gate','Begin Chapter Three','Take the coast road','Floor it through','Smoke the alley','Patch her with street plating',"Follow Sam's voice",'Thread the car wash','Pay him the truth','Come in quiet','Enter the casino','Call LOW','Stay professional','Begin Chapter Four','Go in through','Search Marrs','Feint high','Search Cole','Side-step at the last breath',"Check Ruiz's holster",'Close and pin','Enter the code','The order the five','Hunt the Dancer','Strike on the missing','Rush in the silence','Clap once','Take the dry-leaf','Refuse the hand','Move on the whistle','Answer: the precinct evidence','Ask for suite 9','Slide the lobby keycard','Begin Chapter Five','Go quiet over','Cross on the six','Take them in the waltz','Steam-vent distraction','Press: soup, roast, sweet',"Blind the sightline",'EXILE','Walk out to the crew','Stand on Chapel Row']
  for label in route:await choose(label)
  check(await p.evaluate('Economy.state.scene')=='the_end','full five-chapter path reaches ending')
  for label,dest in [('EXECUTION','end_execution'),('FORCED SUICIDE','end_suicide'),('EXILE','end_exile')]:
   await show('confront');await choose(label);check(await p.evaluate('Economy.state.scene')==dest,'ending choice '+dest)
  await p.evaluate('Game.toMenu();CityMode.enter()');await p.wait_for_function('CityMode.isActive()')
  for index in range(22):
   await p.keyboard.press('g')
   for _ in range(index//9):await p.keyboard.press(']')
   await p.keyboard.press(str(index%9+1))
   state=await p.evaluate('JSON.parse(localStorage.getItem("ccs-city"))');poi=await p.evaluate('(i)=>fetch("data/city.json").then(r=>r.json()).then(d=>d.pois[i])',index)
   check(state['marker']['x']==poi['x'] and state['marker']['y']==poi['y'],'city destination '+str(index+1))
  await p.keyboard.press('g');pos=await p.evaluate('localStorage.getItem("ccs-city")');await p.keyboard.press('ArrowUp');check(await p.evaluate('localStorage.getItem("ccs-city")')==pos,'picker blocks movement');await p.keyboard.press('Escape');check(await p.evaluate('CityMode.isActive()'),'picker Escape stays in city')
  # Step 2: follow the rendered cardinal cues, including Bonnie's route turns.
  await p.evaluate('CityMode.exit();Economy.state.world=null;localStorage.setItem("ccs-city",JSON.stringify({x:0,y:0,riding:true}));CityMode.enter()');await p.wait_for_function('CityMode.isActive()')
  await p.keyboard.press('?');check('North is Up' in await p.locator('#city-caption').inner_text(),'city keyboard help available')
  await p.keyboard.press('ArrowUp');check('Cannot go north' in await p.locator('#city-caption').inner_text(),'collision announces blocked compass direction')
  await p.keyboard.press('l');check('Roads continue' in await p.locator('#city-caption').inner_text(),'look describes available roads')
  await p.keyboard.press('g');await p.keyboard.press('1');await p.keyboard.press('y')
  check('Beacon on' in await p.locator('#city-caption').inner_text(),'walking beacon toggles on for selected destination')
  target=await p.evaluate('fetch("data/city.json").then(r=>r.json()).then(d=>d.pois[0])')
  import re
  for step in range(40):
   state=await p.evaluate('JSON.parse(localStorage.getItem("ccs-city"))')
   if state['x']==target['x'] and state['y']==target['y']:break
   before=abs(state['x']-target['x'])+abs(state['y']-target['y'])
   await p.keyboard.press('n');cue=await p.locator('#city-caption').inner_text();match=re.search(r'Next: (north|south|east|west) for (\d+) block',cue)
   check(bool(match),'route cue supplies a usable cardinal leg')
   await p.keyboard.press({'north':'ArrowUp','south':'ArrowDown','east':'ArrowRight','west':'ArrowLeft'}[match.group(1)])
   state=await p.evaluate('JSON.parse(localStorage.getItem("ccs-city"))');check(abs(state['x']-target['x'])+abs(state['y']-target['y'])<before,'following caption route makes progress while riding')
  check(state['x']==target['x'] and state['y']==target['y'] and state['marker'] is None,'guided ride arrives and clears marker')
  await p.keyboard.press('l');check('press Enter' in await p.locator('#city-caption').inner_text(),'arrival look exposes interaction')
  # Step 3: every real location menu is inspectable and has a safe no-cost exit.
  places=await p.evaluate('fetch("data/city.json").then(r=>r.json()).then(d=>d.pois)')
  async def visit(place):
   await p.evaluate('(p)=>{CityMode.exit();Economy.state.world=null;localStorage.setItem("ccs-city",JSON.stringify({x:p.x,y:p.y,riding:false}));return CityMode.enter()}',place)
   await p.wait_for_function('CityMode.isActive()');await p.keyboard.press('Enter')
   await p.wait_for_selector('#city-interaction:not([hidden])')
  for place in places:
   before=await p.evaluate('JSON.stringify({...Economy.state,world:null})');await visit(place)
   check(await p.locator('#city-interaction-title').inner_text()==place['name'],'location title '+place['id'])
   check(place['describe'] in await p.locator('#city-interaction-description').inner_text(),'location description '+place['id'])
   check(await p.evaluate('JSON.stringify({...Economy.state,world:null})')==before,'opening has no effect '+place['id'])
   await p.keyboard.press('1');check(await p.evaluate('JSON.stringify({...Economy.state,world:null})')==before,'inspect has no effect '+place['id'])
   saved=await p.evaluate('localStorage.getItem("ccs-city")');await p.keyboard.press('ArrowLeft');await p.keyboard.press('g')
   check(await p.evaluate('localStorage.getItem("ccs-city")')==saved,'modal blocks movement and go-to '+place['id'])
   await p.keyboard.press('Tab');check(await p.locator('#city-action-use').evaluate('(e)=>e===document.activeElement'),'Tab selects action '+place['id'])
   await p.keyboard.press('Escape');check(await p.locator('#city-interaction').is_hidden() and await p.evaluate('CityMode.isActive()'),'safe local Escape '+place['id'])
   check(await p.locator('#city-stage').evaluate('(e)=>e===document.activeElement'),'leave restores street focus '+place['id'])
  diner=next(x for x in places if x['id']=='diner_blue_note')
  await p.evaluate('Economy.reset();Economy.apply({cc:40,health:-50})');await visit(diner)
  await p.keyboard.press('ArrowDown');await p.keyboard.press('Enter')
  check(await p.evaluate('Economy.state.cc===0&&Economy.state.health===65&&Economy.state.flags.focusBuff'),'explicit exact-price meal transaction')
  before=await p.evaluate('JSON.stringify(Economy.state)');await p.evaluate('document.dispatchEvent(new KeyboardEvent("keydown",{key:"2",repeat:true,bubbles:true}))')
  check(await p.evaluate('JSON.stringify(Economy.state)')==before,'held action key cannot rebuy')
  await p.locator('#city-action-use').click(force=True);check('No money has been taken' in await p.locator('#city-interaction-result').inner_text(),'unavailable pointer action explains missing funds')
  check(await p.evaluate('JSON.stringify(Economy.state)')==before,'failed purchase has no effect')
  await p.locator('#city-action-leave').click();check(await p.locator('#city-interaction').is_hidden(),'pointer leave works')
  safehouse=next(x for x in places if x['id']=='safehouse');await visit(safehouse);await p.locator('#city-action-use').click()
  check(await p.evaluate('Economy.state.health===100&&JSON.parse(localStorage.getItem("ccs-save")).health===100'),'free healing autosaves')
  check(await p.locator('#city-action-use').get_attribute('aria-disabled')=='true','full-health rest has explained unavailable state')
  await p.keyboard.press('0')
  cache=next(x for x in places if x['id']=='greenhouse_bench');await visit(cache);await p.keyboard.press('2');money=await p.evaluate('Economy.state.cc');await p.keyboard.press('2')
  check(await p.evaluate('Economy.state.cc')==money,'repeated cache cannot pay twice')
  check('chain is complete' not in await p.locator('#city-interaction-result').inner_text(),'out-of-order bench does not claim completion');await p.keyboard.press('Escape')
  await p.evaluate('async()=>{if(document.fullscreenElement)await document.exitFullscreen();document.documentElement.requestFullscreen=()=>Promise.resolve()}')
  await p.set_viewport_size({'width':390,'height':844});await visit(diner)
  check(await p.locator('#city-interaction').evaluate('(e)=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}'),'mobile location panel fits viewport')
  await p.locator('#city-action-inspect').click();check('Focus plate' in await p.locator('#city-interaction-result').inner_text(),'mobile inspect button is reachable')
  await p.locator('#city-action-leave').click();check(await p.locator('#city-interaction').is_hidden(),'mobile leave button is reachable')
  await p.set_viewport_size({'width':1280,'height':720})
  await p.evaluate('CityMode.exit()');await p.wait_for_timeout(300)
  check(not errors,'uncaught browser errors: '+str(errors))
  # Ignore optional upstream media downloads only if reported separately; do not hide failures.
  print({'checks':checks,'scenes_rendered':len(scenes),'full_story_choices':len(route),'uncaught_errors':errors,'http_failures':sorted(set(failed)),'url':URL},flush=True)
  await b.close()
asyncio.run(main())
