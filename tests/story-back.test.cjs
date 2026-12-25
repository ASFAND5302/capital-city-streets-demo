// Dependency-free engine integration checks: node tests/story-back.test.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..');
const story=JSON.parse(fs.readFileSync(path.join(root,'data/chapters.json')));
let now=10000, timerId=0, heldSpeech=null;
const timers=new Map(), storage=new Map(),elements=new Map(),spoken=[];
const noop=()=>{};
class Element {
 constructor(id=''){this.id=id;this.children=[];this.dataset={};this.style={setProperty:noop};this.classList={add:noop,remove:noop,toggle:noop,contains:()=>false};this.events={};this.hidden=false;this.disabled=false;this.tagName='DIV';}
 set innerHTML(v){this.html=v;this.children=[];} get innerHTML(){return this.html||'';}
 setAttribute(){} addEventListener(k,f){this.events[k]=f;} appendChild(e){this.children.push(e);} prepend(e){e.parent=this;this.children.unshift(e);}
 querySelector(q){if(q==='.choice')return this.children.find(c=>c.className==='choice');return new Element();}
 focus(){document.activeElement=this;} remove(){if(this.parent)this.parent.children=this.parent.children.filter(e=>e!==this);} get lastChild(){return this.children.at(-1);}
}
const el=id=>{if(!elements.has(id))elements.set(id,new Element(id));return elements.get(id);};
const document={querySelector:q=>el(q.slice(1)),getElementById:el,createElement:tag=>{const e=new Element();e.tagName=tag.toUpperCase();return e;},
 querySelectorAll:q=>el('choices').children.filter(e=>e.className==='choice'&&(!q.includes(':disabled')||!e.disabled)),addEventListener:noop,
 documentElement:{},body:new Element(),activeElement:null};
el('main-menu').hidden=true;
const music=new Proxy({_lastMood:null},{get:(o,k)=>k in o?o[k]:noop,set:(o,k,v)=>(o[k]=v,true)});
const math=Object.create(Math);math.random=()=>.99;
const ctx=vm.createContext({console:{log:noop,error:noop,warn:noop},document,window:{},navigator:{userAgent:''},Math:math,
 Date:class extends Date{static now(){return now;}},
 localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
 setTimeout:(f,ms=0)=>{const id=++timerId;timers.set(id,{f,at:now+ms});return id;},clearTimeout:id=>timers.delete(id),setInterval:()=>0,clearInterval:noop,
 TTS:{speak:t=>{spoken.push(t);return heldSpeech?heldSpeech:Promise.resolve();},interrupt:t=>spoken.push(t),hardStop:noop,stop:noop},
 Music:music,SFX:{play:noop},Menu:{open:noop},Input:{onGlobal:noop},CityMode:{enter:noop}});
vm.runInContext(fs.readFileSync(path.join(root,'src/economy.js'),'utf8')+'\nglobalThis.econ=Economy;',ctx);
let source=fs.readFileSync(path.join(root,'src/game.js'),'utf8');
source=source.replace('return { boot, play, toMenu, cancelOptions,',`return { _set: value => {story=value;chars={};current={scene:null,nodeIndex:0};}, _show:showScene, _go:go, _pick:pick,
 _current:()=>current, _history:history, _render:renderChoices, _key:globalKey, _completed:completed,
 boot, play, toMenu, cancelOptions,`);
vm.runInContext(source+'\nglobalThis.engine=Game;',ctx);
const g=ctx.engine,e=ctx.econ;g._set(story);
let checks=0;
const ok=(v,m)=>{assert.ok(v,m);checks++;};
async function settle(){for(let i=0;i<25;i++)await Promise.resolve();}
async function advance(ms){now+=ms;for(const [id,t]of [...timers])if(t.at<=now){timers.delete(id);t.f();}await settle();}
async function scene(id){g._show(id);await settle();await advance(500);}
async function choose(label){g.handleStoryPrompt('j');await settle();const n=story.scenes[g._current().scene].nodes[g._current().nodeIndex];const c=n.choices.find(c=>c.label.includes(label));assert.ok(c,label);g._pick(c);await advance(40);await advance(500);}
function reset(){heldSpeech=null;e.reset();timers.clear();el('game').hidden=false;g._set(story);}
(async()=>{
 reset();await scene('intro');
 ok(el('btn-story-back').disabled,'root HUD back disabled');
 ok(el('choices').children.at(-1).disabled,'root back choice explains unavailable');
 // Every actual scene node gets a back choice, with all-conditional nodes handled too.
 let nodes=0;
 for(const [sid,sc]of Object.entries(story.scenes))for(let i=0;i<sc.nodes.length;i++){
  g._show(sid,i);await settle();
  ok(el('choices').children.some(b=>b.dataset.label?.startsWith('Go back —')),'back offered at '+sid+':'+i);nodes++;
 }
 reset();e.apply({cc:1000});await scene('corner_store');
 await choose('buffalo');ok(e.state.cc===950 && e.state.flags.gritBuff,'purchase works');
 ok(e.state.storyHistory.length===0,'self-loop does not create useless back entry');
 await choose('Listen to the counter');ok(g._current().scene==='corner_rumor','store forward choice');
 const rumorFlags=JSON.stringify(e.state.flags);g.handleStoryPrompt('j');g.back();await settle();await advance(500);
 ok(g._current().scene==='corner_store','back returns to actual previous store');
 ok(e.state.cc===950&&e.state.flags.gritBuff&&JSON.stringify(e.state.flags)===rumorFlags,'back retains purchase and clues');
 ok(el('choices').children.some(b=>b.dataset.label.includes('Haggle')),'other store action remains explorable');
 await choose('Haggle');await choose('Guess: three');const earned=e.state.cc;
 ok(e.state.flags.storeTape,'tape clue acquired');g.handleStoryPrompt('j');g.back();await settle();await advance(500);await choose('Guess: three');
 ok(e.state.cc===earned,'back/replay cannot farm tape payout');
 // v5.6: exploration is usable in the engine, not just linked in JSON.
 reset();e.apply({cc:1000});await scene('corner_store');
 await choose('Inspect the delivery');ok(e.state.flags.storeDelivery,'store evidence discovered on entry');
 g._key('journal');ok(spoken.at(-1).includes('copied Velvet collection slip'),'new evidence in spoken journal');
 g.handleStoryPrompt('j');g.back();await settle();await advance(500);ok(g._current().scene==='corner_store'&&e.state.flags.storeDelivery,'back keeps new evidence');
 await choose('buffalo');await choose('Listen to the counter');
 ok(e.state.flags.harborHint&&e.state.flags.gritBuff,'food and conversation both retained');
 await choose('Stay in the store');ok(g._current().scene==='corner_store','rumor has explicit store return');
 await choose('Head out');ok(el('choices').children.some(b=>b.dataset.label==='Stop at the corner store'),'store remains accessible after both original tasks');
 await choose('Cut through the alley');ok(g._current().scene==='alley_walk','successful alley route no longer skips straight to court');
 await choose('Talk to the kids');ok(e.state.flags.metCourtKids,'alley kids interaction');
 await choose('Ask why the sound');ok(e.state.flags.courtMemory,'basketball childhood reflection');
 await choose('Return to the game');await choose('Listen to a full possession');
 ok(e.state.flags.courtRhythm,'optional listening moment');await choose('Approach the quiet man');
 ok(g._current().scene==='harbor_meet','exploration rejoins original main story');
 reset();await scene('southside_arrive');math.random=()=>0;await choose('Cut through the alley');math.random=()=>.99;
 ok(g._current().scene==='alley_scrape'&&e.state.health===90,'original alley ambush risk preserved');
 await choose('Take a breath');ok(g._current().scene==='alley_walk','ambush also rejoins explorable alley');
 reset();await scene('glasses_boot');await choose('Check the kitchen');ok(e.state.flags.kitchenMemory,'safehouse moment');
 await choose('Return to the safehouse');ok(g._current().scene==='glasses_boot','safehouse moment returns');
 await scene('apartment_ext');await choose('Speak to the neighbor');ok(e.state.flags.neighborSpoke,'neighbor discovery');
 await choose('Return to the building');ok(g._current().scene==='apartment_ext','neighbor returns without bypassing entry');
 await scene('livingroom');await choose('Sit in Salena');ok(e.state.flags.chairMemory,'apartment memory');await choose('Stand up');
 ok(g._current().scene==='livingroom','memory rejoins apartment search');
 await scene('fight_win');await choose('Check what the defenders');ok(e.state.flags.defenderRadio,'post-fight evidence');await choose('Return to the bedroom');
 ok(g._current().scene==='fight_win','defender detail preserves safe progression');
 await scene('crew_meet');await choose('Stay under the overpass');ok(e.state.flags.crewChecked,'crew pause');await choose('Rejoin the crew');
 ok(g._current().scene==='crew_meet','crew pause keeps original phone option');
 // v5.7: Chapter Three optional moments preserve the original route and economy.
 reset();e.apply({cc:2000});await scene('c3_open');await choose('Stop at Tess');
 ok(e.state.flags.tessBench,'workbench memory logged');await choose('Return to the route');
 ok(g._current().scene==='c3_open','workbench returns to departure');
 await scene('bonnie_damaged');await choose('Ask Bonnie and Tess');
 ok(e.state.cc===2000&&e.state.flags.bonnieChecked&&!e.state.flags.nuclear&&!e.state.flags.patched,'damage inquiry does not authorize or charge repair');
 await choose('Return to the repair');ok(el('choices').children.some(b=>b.dataset.label.includes('1,500')),'paid repair still offered when affordable');
 await choose('Authorize nuclear');ok(e.state.cc===500,'repair charges once');g.handleStoryPrompt('j');g.back();await settle();await advance(500);await choose('Authorize nuclear');
 ok(e.state.cc===500,'repair revisit cannot charge twice');
 reset();await scene('bonnie_damaged');await choose('Ask Bonnie and Tess');await choose('Return to the repair');
 ok(el('choices').children.some(b=>b.dataset.label==='Patch her with street plating'),'free repair remains available');
 reset();await scene('pier');await choose('Ask Marlow');ok(e.state.flags.marlowAccount,'Marlow account logged');await choose('Inspect the public');
 ok(e.state.flags.harborFees,'harbor billing clue collected');g._key('journal');ok(spoken.at(-1).includes('copied harbor billing reference'),'harbor evidence in spoken journal');
 g.handleStoryPrompt('j');g.back();await settle();await advance(500);ok(g._current().scene==='marlow_account'&&e.state.flags.harborFees,'back retains harbor clue');
 await choose('Return to Marlow');ok(g._current().scene==='pier','Marlow conversation returns to boarding choices');
 await scene('island_arrive');await choose('Walk the public');ok(e.state.flags.islandWorkers,'island life moment');await choose('Return to the casino entrance');
 ok(g._current().scene==='island_arrive','promenade rejoins casino path');
 await choose('Enter the casino');await choose('Listen to the room');ok(e.state.flags.casinoListened,'casino sound observation');await choose('Return to Dan');
 ok(g._current().scene==='casino','casino listening does not play the hand');await choose('Call LOW');await choose('Ask Dan what');
 ok(e.state.flags.danQuestioned,'evidence follow-up recorded');await choose('Return to the casino floor');ok(g._current().scene==='dan_clue','Dan follow-up rejoins original choices');
 await choose('Approach the woman');await choose('Ask what she meant');ok(e.state.flags.seraHistory&&!e.state.flags.seraBond,'Sera backstory does not auto-award romance');
 await choose('Ask about Salena instead');ok(e.state.flags.seraMemory,'Salena memory recorded');await choose('Stay at the bar');
 ok(g._current().scene==='sera_meet','memory returns to Sera conversation');await choose('Keep it light');
 ok(g._current().scene==='sera_island_talk'&&e.state.flags.seraMet,'island answer no longer ejects player straight to chapter end');
 await choose('Stay and return');await choose('Keep it light');await choose('Leave the bar');
 ok(g._current().scene==='c3_end','island conversation has explicit chapter-completion exit');
 reset();await scene('dan_clue');await choose('Ask Dan what');
 const follow=story.scenes.dan_followup.nodes[0].lines;
 ok(!e.state.flags.harborFees&&follow.filter(l=>l.condition?.flag==='harborFees').length===2,'harbor evidence follow-up remains conditional, not assumed');
 // v5.8: optional Chapter Four exploration must not bypass required gates.
 reset();await scene('c4_open');await choose('Ask Sam what');ok(e.state.flags.samBriefed,'Sam briefing logged');await choose('Return to the precinct');
 await choose('Pause by the precinct');ok(e.state.flags.precinctMemorial,'memorial logged');await choose('Return to Sam');
 ok(g._current().scene==='c4_open','pre-entry moments return to original approach');
 await scene('evidence_room');await choose('Examine the property');ok(e.state.flags.sealNotes&&!e.state.flags.ledger,'seal examination does not collect locked ledger');
 await choose('Return to the locked');ok(!el('choices').children.some(b=>b.dataset.label.startsWith('Enter the code')),'keypad still requires three clues');
 reset();await scene('hitmen_board');ok(!el('choices').children.some(b=>b.dataset.label.startsWith('Compare the recovered')),'crosscheck requires recovered ledger');
 e.apply({setFlags:['ledger','storeDelivery','harborFees','sealNotes'],addItem:'precinct-ledger'});await scene('hitmen_board');
 let spokenFrom=spoken.length;await choose('Compare the recovered');
 ok(e.state.flags.evidenceCompared&&e.state.flags.ledger&&!e.state.flags.deduceHit&&!e.state.flags.ledgerCipher,'evidence review preserves ledger without solving puzzles');
 ok(spoken.slice(spokenFrom).some(t=>t.includes('copied store slip'))&&spoken.slice(spokenFrom).some(t=>t.includes('harbor billing reference')),'found clues appear in conditional crosscheck dialogue');
 g._key('journal');ok(spoken.at(-1).includes('safehouse evidence review'),'new review journal name');
 g.handleStoryPrompt('j');g.back();await settle();await advance(500);ok(g._current().scene==='hitmen_board'&&e.state.flags.evidenceCompared,'back retains review discovery');
 await choose('Check the plan with Nyx');ok(e.state.flags.nyxPrepared,'Nyx preparation logged');await choose('Return to the five');
 ok(g._current().scene==='hitmen_board'&&e.state.cc===0&&e.state.health===100,'safehouse exploration has no numeric effects');
 reset();await scene('hitmen_board');e.apply({setFlag:'ledger'});await scene('hitmen_board');spokenFrom=spoken.length;await choose('Compare the recovered');
 ok(!spoken.slice(spokenFrom).some(t=>t.includes('copied store slip')||t.includes('harbor billing reference')),'unfound earlier leads are not invented');
 reset();await scene('c4_marina');await choose('Listen from the public');ok(e.state.flags.marinaObserved&&!e.state.flags.marinaPass,'dock observation does not bypass guard');await choose('Return to the guard');
 ok(!el('choices').children.some(b=>b.dataset.label==='Answer: the precinct evidence room'),'guard answer retains ledger requirement');
 e.apply({setFlag:'ledger'});await scene('c4_marina');await choose('Answer: the precinct evidence');await choose('Step aside and listen');
 ok(e.state.flags.lobbyObserved&&!e.state.flags.lobbyCard,'lobby pause does not give keycard');await choose('Return to the suite-number');
 await choose('Ask for suite 9');await choose('Pause outside suite');ok(e.state.flags.suitePaused&&!e.state.flags.coords,'threshold pause does not collect coordinates');await choose('Return to the keycard');
 await choose('Slide the lobby keycard');await choose('Review what to carry');ok(e.state.flags.coords&&e.state.flags.galaPrepared,'pre-gala review retains legitimate coordinates');
 await choose('Return to the Chapter Four');ok(g._current().scene==='c4_end','review returns to chapter-completion choices');
 // v5.9: final-chapter exploration keeps entrances, challenges and endings intact.
 reset();e.apply({cc:400});await scene('c5_open');await choose('Check in with the crew');
 ok(e.state.flags.mansionChecked&&e.state.heat===0,'mansion check-in does not choose loud approach');await choose('Return to the quiet');
 ok(el('choices').children.some(b=>b.dataset.label==='Go quiet over the garden wall')&&el('choices').children.some(b=>b.dataset.label==='Go loud — Bonnie takes the gate'),'both original entrances remain');
 await choose('Go quiet over');await choose('Wait in cover');ok(e.state.flags.gardenListened&&g._current().scene==='garden_patrol_pause','patrol observation stays in cover');await choose('Return to the crossing');
 ok(g._current().scene==='gate_quiet'&&e.state.health===100&&e.state.heat===0,'patrol pause does not cross or inflict effects');
 await choose('Cross on the six');await choose('Listen from the edge');ok(e.state.flags.quartetHeard&&!e.state.flags.toastTell&&!e.state.flags.guestCipher,'music moment does not solve ballroom puzzles');await choose('Return to the ballroom');
 await choose('Read the charity program');ok(e.state.flags.galaProgram&&!e.state.flags.guestCipher,'program note is not guest cipher solution');
 g._key('journal');ok(spoken.at(-1).includes('charity-program heading'),'new program note in spoken journal');g.handleStoryPrompt('j');g.handleStoryPrompt('j');g.back();await settle();await advance(500);
 ok(g._current().scene==='gala1'&&e.state.flags.galaProgram,'back retains program discovery');
 await choose('Take them in the waltz');await choose('Use the steam cover');
 ok(e.state.flags.serviceObserved&&!e.state.flags.studyLock&&g._current().scene==='service_alcove','service observation does not open private door');await choose('Return immediately');
 ok(g._current().scene==='gala2','service pause returns before challenge');
 await choose('Steam-vent distraction');await choose('Press: soup, roast, sweet');await choose('Blind the sightline');
 const finals=story.scenes.confront.nodes[0].choices;
 ok(g._current().scene==='confront'&&finals.length===3&&finals.every(c=>['end_execution','end_suicide','end_exile'].includes(c.goto)),'all three final choices preserved');
 await choose('EXILE');ok(g._current().scene==='end_exile','original ending reachable');await choose('Walk out');await choose('Take a quiet moment');
 ok(e.state.flags.salenaRemembered,'chapel remembrance recorded');await choose('Return to the crew');await choose('Ask the crew what');
 ok(e.state.flags.crewTomorrow&&e.state.cc===400&&e.state.health===100,'post-case moment has no economy effects');await choose('Return to the chapel-step');
 ok(!el('choices').children.some(b=>b.dataset.label==='Return to the island — to Sera'),'Sera route remains unavailable without bond');
 e.apply({setFlag:'seraBond'});await scene('epilogue_choice');await choose('Return to the island');await choose('Stay on the porch');
 ok(e.state.flags.seraQuiet&&e.state.flags.seraBond,'bonded Sera route supports optional quiet scene');await choose('Return to the porch');
 ok(g._current().scene==='epilogue_sera','quiet scene returns to original epilogue');await choose('Stay for the sunset');ok(g._current().scene==='the_end','original sunset still reaches final screen');
 // v5.10: How to Play must not alter story progress or the saved trail.
 reset();e.apply({cc:987});await scene('corner_store');await choose('Haggle');
 const savedBeforeHelp=JSON.stringify(e.state);g.toMenu();g.play('help');await settle();await advance(500);
 ok(JSON.stringify(e.state)===savedBeforeHelp,'help does not overwrite scene, history, items or money');
 g.toMenu();e.load();g.play(e.state.scene);await settle();await advance(500);
 ok(g._current().scene==='store_haggle','continue after help resumes correct story scene');
 g._key('escape');ok(g.exitArmed(),'Escape arms exit prompt');g._key('escape');ok(!g.exitArmed()&&!el('game').hidden,'second Escape cancels exit');
 g.play('deleted-scene');await settle();ok(g._current().scene==='intro','missing scene falls back safely');
 // v5.11: story cruising is optional, saveable, free and separate from city position.
 reset();e.apply({cc:1234,health:-12,heat:2});storage.set('ccs-city',JSON.stringify({x:17,y:18,riding:false,marker:{x:5,y:7}}));
 const walkingBeforeCruise=storage.get('ccs-city');await scene('ch2_drive');await choose('Cruise around');
 ok(g._current().scene==='bonnie_cruise'&&e.state.flags.cruiseStarted,'chapter departure offers in-story cruising');
 const cruiseButtons=el('choices').children;ok(cruiseButtons.length===10&&new Set(cruiseButtons.map(b=>b.dataset.hotkey)).size===10,'large cruise menu has unique choice keys including back');
 for(const [label,flag]of [['Drive through Old Chapel','cruiseChapel'],['Pass the Midtown','cruiseMidtown'],['Take the Industrial','cruiseIndustrial'],['Roll past Garden','cruiseGarden'],['Follow the Harborfront','cruiseHarbor'],['See the Upper Hills','cruiseHills'],['Circle the Southside','cruiseSouthside']]) {
  await choose(label);ok(e.state.flags[flag],'district tour discovery '+flag);
  ok(story.scenes[g._current().scene].nodes[0].choices.some(c=>c.goto==='southside_arrive'),'district has direct main-story exit');
  await choose('Choose another city area');
 }
 await choose('Drive through Old Chapel');await choose('Turn down the side street');ok(e.state.flags.cruiseChapelLane,'chapel detail stop');await choose('Choose another city area');
 await choose('Roll past Garden');await choose('Pause at the public curb');ok(e.state.flags.cruiseParkPause,'park detail stop');await choose('Choose another city area');
 const footballSpeechAt=spoken.length;await choose('Drive by the High Power');
 ok(spoken.slice(footballSpeechAt).some(t=>t.includes('Jersey Black Bears')&&t.includes('Seattle Savages')),'requested football teams announced');
 ok(spoken.slice(footballSpeechAt).includes('High Power Sports has been the best ever in Capitol City!'),'requested High Power announcement spoken');
 await choose('Listen to one play');ok(e.state.flags.cruiseFootballPlay,'football observation logged');
 g._key('journal');ok(spoken.at(-1).includes('Black Bears versus Savages'),'cruising discoveries in spoken journal');
 e.save();const savedCruise=storage.get('ccs-save');g.toMenu();e.load();g.play(e.state.scene);await settle();await advance(500);
 ok(g._current().scene==='cruise_football_play'&&e.state.flags.cruiseFootball,'continue resumes within story drive');
 g.handleStoryPrompt('j');g.back();await settle();await advance(500);ok(g._current().scene==='cruise_football','Go back restores previous cruise stop');
 await choose('Finish cruising');ok(g._current().scene==='southside_arrive','cruise continues to original Southside story');
 ok(e.state.cc===1234&&e.state.health===88&&e.state.heat===2,'cruising has no money, health or heat effects');
 ok(storage.get('ccs-city')===walkingBeforeCruise,'story drive leaves free-roam position and marker unchanged');
 ok(!e.state.flags.ledger&&!e.state.flags.seraBond&&!e.state.flags.coords,'tour does not grant later story progression');
 reset();await scene('bonnie_chat');await choose('Cruise around');ok(g._current().scene==='bonnie_cruise','Bonnie conversation also offers tour');await choose('Finish cruising');
 ok(g._current().scene==='southside_arrive','tour can be skipped immediately');
 reset();await scene('ch2_drive');await choose('Let Bonnie drive');ok(g._current().scene==='southside_arrive','original direct departure still works');
 // v5.12: optional speedboat tour and repeatable, scoped radio preferences.
 reset();e.apply({cc:876,health:-9,heat:3});storage.set('ccs-city',JSON.stringify({x:6,y:8,marker:null}));
 const boatWalkState=storage.get('ccs-city');let boosts=[];music.setSceneBoost=v=>boosts.push(v);
 await scene('speedboat');await choose('Drive the waters');ok(g._current().scene==='boat_explore'&&e.state.flags.boatExplored,'crossing offers boat exploration');
 for(const [label,flag]of [['Cruise slowly','boatMarina'],['Pass the yachts','boatYachts'],['Ask about the mayor','boatMayor']]) {
  await choose(label);ok(e.state.flags[flag],'waterfront observation '+flag);await choose('Choose another water');
 }
 await choose('Take the wheel');ok(e.state.flags.boatHelm,'supervised helm logged');await choose('Go fast');ok(e.state.flags.boatFast&&!e.state.flags.fogRun,'clear-water fast run does not solve fog puzzle');
 await choose('Return to the open-water');await choose('Stay at an easy');ok(e.state.flags.boatEasy,'easy cruise available');await choose('Choose another water');
 await choose('Chill out');ok(e.state.flags.boatRest&&e.state.health===91,'quiet stop is not a health reward');await choose('Choose another water');
 await choose('Change or turn up');await choose('upbeat drive mix');ok(e.state.boatRadio.mood==='boat_upbeat'&&e.state.boatRadio.boosted&&music._lastMood==='boat_upbeat'&&boosts.at(-1)===1.4,'radio changes actual mood and scoped boost');
 await choose('late-night city mix');ok(e.state.boatRadio.mood==='midtown'&&music._lastMood==='midtown','alternate radio track selected');
 await choose('coastal mix at normal');ok(e.state.boatRadio.mood==='sea'&&!e.state.boatRadio.boosted&&boosts.at(-1)===1,'coastal choice restores normal mix');
 await choose('upbeat drive mix');ok(e.state.boatRadio.mood==='boat_upbeat'&&boosts.at(-1)===1.4,'completed radio action is still repeatable');
 await choose('Lower the selected');ok(e.state.boatRadio.mood==='boat_upbeat'&&!e.state.boatRadio.boosted&&boosts.at(-1)===1,'lowering volume preserves chosen track');
 await choose('upbeat drive mix');e.save();g.toMenu();ok(boosts.at(-1)===1,'menu resets temporary boost');
 e.load();g.play(e.state.scene);await settle();await advance(500);ok(g._current().scene==='boat_radio'&&e.state.boatRadio.mood==='boat_upbeat'&&boosts.at(-1)===1.4,'continue restores boat radio preference');
 await choose('Finish cruising');ok(g._current().scene==='island_arrive'&&boosts.at(-1)===1&&music._lastMood==='island','landing resets mix and resumes island mood');
 ok(e.state.cc===876&&e.state.health===91&&e.state.heat===3,'boat tour has no numeric economy effects');
 ok(storage.get('ccs-city')===boatWalkState,'boat tour does not move free-roam player');
 reset();await scene('speedboat');await choose('Run the fog bank');await choose('Run starboard');ok(e.state.flags.fogRun&&g._current().scene==='island_arrive','original fog challenge still works');
 reset();await scene('speedboat');await choose('Come in quiet');ok(g._current().scene==='island_arrive','original quiet landing preserved');
 // Cross-scene cost, damage and chance outcomes replay without charging again.
 const fixture={scenes:{a:{location:'A',nodes:[{choices:[{label:'Pay and enter',goto:'b',effects:{cc:-50,health:-5,addItem:'pass'},chance:{fail:0}}]}]},b:{location:'B',nodes:[{choices:[{label:'Stay',goto:'b'}]}]}}};
 reset();g._set(fixture);e.apply({cc:200});g._show('a');await settle();await advance(500);const pay=fixture.scenes.a.nodes[0].choices[0];
 g._pick(pay);await advance(40);await advance(500);ok(e.state.cc===150&&e.state.health===95,'initial cost and damage apply');
 g.handleStoryPrompt('j');g.back();await settle();await advance(500);g._pick(pay);await advance(40);await advance(500);
 ok(e.state.cc===150&&e.state.health===95&&e.state.items.length===1,'revisit has no duplicate cost/damage/items');
 // History survives actual serialise/load, and new games clear it.
 e.save();e.reset(); // reset removes save; retain a copy first via explicit capture below
 reset();await scene('corner_store');await choose('Haggle');e.save();const saved=storage.get('ccs-save');
 e.reset();storage.set('ccs-save',saved);ok(e.load(),'save reload');g.play(e.state.scene);await settle();await advance(500);g.handleStoryPrompt('j');g.back();await settle();await advance(500);
 ok(g._current().scene==='corner_store','saved previous scene restored after continue');
 e.state.storyHistory=[{scene:'deleted',nodeIndex:0},null,{scene:'intro',nodeIndex:999}];
 ok(g._history().length===0,'invalid old history entries dropped');
 g.play('intro',true);await settle();ok(e.state.storyHistory.length===0&&Object.keys(e.state.storyActions).length===0,'fresh chapter clears trail and replay ledger');
 // Multi-node continue and backward navigation.
 const multi={scenes:{a:{location:'A',nodes:[{choices:[]},{choices:[{label:'Next',goto:'b'}]}]},b:{nodes:[{choices:[]}]}}};
 g._set(multi);g._show('a',1);await settle();e.save();g.play('a');await settle();ok(g._current().nodeIndex===1,'continue keeps node index');
 g._go('b');await settle();await advance(500);g.handleStoryPrompt('j');g.back();await settle();ok(g._current().scene==='a'&&g._current().nodeIndex===1,'back keeps node index');
 // Wrong self-loop guesses still have their original penalty on every attempt.
 reset();e.apply({cc:100});await scene('alley_dice');await choose('Call high');await choose('Call high');ok(e.state.cc===60,'wrong self-loop penalties remain active');
 // Narration that resolves after Back must not repaint old options.
 reset();await scene('corner_store');g._go('store_haggle');await settle();await advance(500);
 let resolve;heldSpeech=new Promise(r=>resolve=r);g._show('store_haggle');await settle();
 g.handleStoryPrompt('j');g.back();heldSpeech=null;resolve();await settle();await advance(500);
 ok(g._current().scene==='corner_store','back works during narration');
 ok(el('choices').children.some(b=>b.dataset.label.includes('Haggle')),'stale narration cannot replace returned scene options');
 // A queued forward transition cannot fire after the player goes back.
 reset();await scene('corner_store');await choose('Haggle');
 const choice=story.scenes.store_haggle.nodes[0].choices.find(c=>c.label==='Guess: three');
 g._pick(choice);g.handleStoryPrompt('j');g.back();await settle();await advance(1000);
 ok(g._current().scene==='corner_store','queued old transition cancelled after back');
 // Repeated back keystrokes/clicks do not jump through multiple scenes.
 reset();await scene('corner_store');g._go('store_haggle');await settle();g._go('corner_rumor');await settle();await advance(500);
 g.handleStoryPrompt('j');g.back();g.handleStoryPrompt('j');g.back();await settle();ok(g._current().scene==='store_haggle','back double-click guarded');
 // Failed risk attempts are not completed and still incur penalties.
 reset();const risk={scenes:{a:{nodes:[{choices:[{label:'Try lock',goto:'b',chance:{fail:1,failGoto:'a',failEffects:{health:-10}}}]}]},b:{nodes:[{choices:[]}]}}};
 g._set(risk);g._show('a');await settle();await advance(500);const rc=risk.scenes.a.nodes[0].choices[0];
 g._pick(rc);await settle();await advance(500);g._pick(rc);await settle();await advance(500);
 ok(e.state.health===80&&!g._completed(rc),'failed risk attempts retain penalties and stay retryable');
 // Persisted history is bounded and corrupt legacy fields are harmless.
 g._set(story);e.state.storyHistory=Array.from({length:180},()=>({scene:'intro',nodeIndex:0}));
 ok(g._history().length===150,'history retains latest 150 transitions');
 e.state.storyHistory='old-invalid-field';ok(g._history().length===0,'non-array history migrated safely');
 // New shortcut routes to story back, not repeat-options; city keeps its own keys.
 let keyHandler,globalAction,cityActive=false;
 document.addEventListener=(type,fn)=>{if(type==='keydown')keyHandler=fn;};
 ctx.CityMode.isActive=()=>cityActive;
 vm.runInContext(fs.readFileSync(path.join(root,'src/input.js'),'utf8')+'\nglobalThis.inputTest=Input;',ctx);
 ctx.inputTest.onGlobal(action=>globalAction=action);el('game').hidden=false;el('city').hidden=true;
 let prevented=false;keyHandler({key:'ArrowLeft',altKey:true,repeat:false,preventDefault:()=>prevented=true});
 ok(globalAction==='storyBack'&&prevented,'Alt+Left handled accessibly in story');
 globalAction=null;keyHandler({key:'Backspace',repeat:false,preventDefault:noop});ok(globalAction==='repeatOptions','existing Backspace repeat-options retained');
 globalAction=null;cityActive=true;keyHandler({key:'ArrowLeft',altKey:true,repeat:false,preventDefault:noop});ok(globalAction===null,'city input isolated');
 console.log(`PASS: ${checks} story-back checks across ${nodes} story nodes (${Object.keys(story.scenes).length} scenes).`);
})().catch(err=>{console.error(err);process.exitCode=1;});
