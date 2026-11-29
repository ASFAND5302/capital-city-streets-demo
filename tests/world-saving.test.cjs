// Real Economy and city persistence across freshly-created VM sessions.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..'),city=JSON.parse(fs.readFileSync(path.join(root,'data/city.json'))),store=new Map(),noop=()=>{};
let checks=0,failRead=false,failSave=false,failMirror=false;
const ok=(v,m)=>{assert.ok(v,m);checks++;};
function session(){
 const elements=new Map(),el=id=>{if(!elements.has(id))elements.set(id,{style:{},classList:{add:noop,remove:noop},setAttribute:noop,focus:noop});return elements.get(id);};
 const c=vm.createContext({console:{log:noop,warn:noop,error:noop},document:{querySelector:el,addEventListener:noop},localStorage:{getItem:k=>{if(failRead)throw Error('denied');return store.get(k)??null;},setItem:(k,v)=>{if((failSave&&k==='ccs-save')||(failMirror&&k!=='ccs-save'))throw Error('quota');store.set(k,v);},removeItem:k=>store.delete(k)},TTS:{interrupt:noop,sayNav:noop},SFX:{play:noop},Music:{play:noop,arrive:noop,setAmb:noop},City3D:{setMarker:noop,setPlayer:noop},Audio3D:{updateListener:noop},setTimeout:noop,clearTimeout:noop,setInterval:()=>1,clearInterval:noop});
 vm.runInContext(fs.readFileSync(path.join(root,'src/economy.js'),'utf8'),c);
 let source=fs.readFileSync(path.join(root,'src/city.js'),'utf8').replace('return { enter, exit, isActive: () => active };',`return {loadState,saveState,move,interact,selectLocation,locationAction,
 set:(p)=>{city=globalThis.data;pos={...p};lastDistrict=districtAt(p.x,p.y);history=[{...p}];},
 get:()=>({pos,marker,riding,visited:[...visited],starterGranted,restoreNotice,saveHealthy}),
 starter:()=>{if(!starterGranted){if(Economy.state.cc===0)Economy.apply({cc:city.starterCC||500});starterGranted=true;}return saveState();}};`);
 c.data=city;vm.runInContext(source+'\nglobalThis.e=Economy;globalThis.city=CityMode;',c);c.city.set(city.start);return c;
}
const old={cc:980,health:42,flags:{cache_payphone_rusty:true,bounty_mug:true,bounty_mug_paid:true,gritBuff:true},items:['case-files'],scene:'corner_store',storyNodeIndex:0,storyHistory:[{scene:'southside_arrive',nodeIndex:0}],storyActions:{existing:true},boatRadio:{mood:'midtown',boosted:true}};
store.set('ccs-save',JSON.stringify(old));store.set('ccs-city',JSON.stringify({x:13,y:12,riding:true,marker:{x:14,y:18}}));store.set('ccs-city-starter','1');
let c=session();ok(c.e.ensureLoaded()&&c.e.state.cc===980,'direct free-roam hydration reads saved shared credits');c.city.loadState();
ok(c.city.get().pos.x===13&&c.city.get().riding&&c.city.get().marker.y===18,'legacy position, ride and marker migrated');ok(c.city.get().starterGranted,'legacy starter receipt migrated');ok(c.city.get().restoreNotice.includes('upgraded'),'migration is explained');
c.city.saveState();let saved=JSON.parse(store.get('ccs-save'));
ok(saved.saveVersion===2&&saved.world.version===1&&saved.world.visited.includes('payphone_rusty'),'canonical version and current landmark visit saved');
for(const field of ['cc','health','flags','items','scene','storyHistory','storyActions','boatRadio'])ok(JSON.stringify(saved[field])===JSON.stringify(old[field]),'shared/story progress preserved: '+field);
c.city.interact();c.city.selectLocation(1);ok(c.e.state.cc===980,'migrated cache receipt prevents reward farming');
c.city.move(0,-1);const moved=c.city.get().pos;store.set('ccs-city','{"x":0,"y":0}');
c=session();c.e.ensureLoaded();c.city.loadState();ok(c.city.get().pos.x===moved.x&&c.city.get().pos.y===moved.y,'canonical cursor beats stale compatibility mirror');ok(c.e.state.flags.bounty_mug_paid&&c.e.state.flags.gritBuff&&c.e.state.items.includes('case-files'),'flags/items survive a fresh JS session');
// Collect an untouched cache, persist its receipt and cursor together, then reload.
c.city.set(city.pois.find(p=>p.id==='greenhouse_bench'));c.city.interact();c.city.selectLocation(1);saved=JSON.parse(store.get('ccs-save'));
ok(saved.cc===1280&&saved.flags.cache_greenhouse_bench&&saved.world.x===13&&saved.world.y===8,'cache payout, receipt and location committed in one snapshot');
c=session();c.e.ensureLoaded();c.city.loadState();c.city.interact();c.city.selectLocation(1);ok(c.e.state.cc===1280&&c.city.get().visited.includes('greenhouse_bench'),'fresh-session cache cannot pay twice and visit survives');
// Damaged subfields do not discard valid credits, flags or current story.
saved=JSON.parse(store.get('ccs-save'));saved.world={version:1,x:-1,y:200,riding:'true',marker:{x:2.5,y:2},visited:['safehouse','safehouse','unknown',null],starterGranted:true};store.set('ccs-save',JSON.stringify(saved));
c=session();c.e.ensureLoaded();c.city.loadState();ok(c.city.get().pos.x===city.start.x&&c.city.get().marker===null&&!c.city.get().riding,'invalid world fields use safe coordinate/marker/ride defaults');ok(c.city.get().visited.length===1&&c.city.get().visited[0]==='safehouse','visited ids normalized and restricted to this map');ok(c.e.state.cc===1280&&c.e.state.flags.cache_greenhouse_bench&&c.e.state.scene==='corner_store','damaged city subfields retain valid shared progress');
ok(c.city.get().restoreNotice.includes('invalid'),'recovery announced');
// Unsupported snapshot format falls back to valid legacy cursor, not a crash.
saved.world={version:999,x:7,y:7};store.set('ccs-save',JSON.stringify(saved));store.set('ccs-city','{"x":1,"y":2}');c=session();c.e.ensureLoaded();c.city.loadState();ok(c.city.get().pos.x===1&&c.e.loadNotice.includes('not recognized'),'unknown snapshot version has explained fallback');
// Even a corrupt legacy cursor cannot lose an already-issued starter receipt.
store.set('ccs-save',JSON.stringify({cc:0,flags:{cache_payphone_rusty:true}}));store.set('ccs-city','{bad');store.set('ccs-city-starter','1');c=session();c.e.ensureLoaded();c.city.loadState();c.city.starter();ok(c.e.state.cc===0&&c.city.get().starterGranted,'damaged legacy cursor cannot regrant an issued starter stake');
// A failed canonical write must not advance the independent mirror.
c.city.saveState();const before=store.get('ccs-save'),mirror=store.get('ccs-city');failSave=true;c.city.move(1,0);
ok(!c.city.get().saveHealthy&&store.get('ccs-save')===before&&store.get('ccs-city')===mirror,'quota failure leaves both last durable snapshots untouched');const sessionX=c.city.get().pos.x;c.city.loadState();ok(c.city.get().pos.x===sessionX,'failed-write progress remains playable in current session');failSave=false;c.city.saveState();ok(c.city.get().saveHealthy&&JSON.parse(store.get('ccs-save')).world.x===sessionX,'later successful save persists session progress');
failMirror=true;c.city.move(1,0);const durableX=c.city.get().pos.x;ok(c.city.get().saveHealthy,'canonical save remains successful if only mirror write fails');failMirror=false;c=session();c.e.ensureLoaded();c.city.loadState();ok(c.city.get().pos.x===durableX,'mirror failure cannot roll back canonical progress on reload');
// A fresh shared case explicitly clears both old cursor/starter keys and world.
c.e.reset();ok(c.e.state.world===null&&!store.has('ccs-city')&&!store.has('ccs-city-starter'),'new-case reset clears legacy world and starter data');c.city.loadState();c.city.starter();ok(c.e.state.cc===500&&c.e.state.world.starterGranted,'fresh zero-credit city entry grants stake once');c.e.apply({cc:-500});c.city.saveState();c=session();c.e.ensureLoaded();c.city.loadState();c.city.starter();ok(c.e.state.cc===0,'reload/re-entry after spending stake does not grant it again');
c.e.reset();c.e.apply({cc:900});c.city.loadState();c.city.starter();c.e.apply({cc:-900});c.city.saveState();c=session();c.e.ensureLoaded();c.city.loadState();c.city.starter();ok(c.e.state.cc===0,'first entry while solvent does not reserve a future re-entry payout');
// ensureLoaded never rolls back intentional in-session effects or an explicit reset.
c.e.apply({cc:123});c.e.ensureLoaded();ok(c.e.state.cc===123,'hydration does not reload over in-session effects');c.e.reset();c.e.ensureLoaded();ok(c.e.state.cc===0&&c.e.state.world===null,'hydration does not undo explicit reset');
for(const bad of ['{bad','null','[]']){store.set('ccs-save',bad);c=session();ok(!c.e.ensureLoaded()&&!!c.e.loadNotice,'invalid shared save has clear fallback: '+bad);}
store.clear();store.set('ccs-city','null');c=session();c.e.ensureLoaded();c.city.loadState();ok(c.city.get().pos.x===city.start.x,'null legacy city save uses safe spawn');
failRead=true;c=session();ok(!c.e.ensureLoaded()&&!!c.e.loadNotice,'denied reads do not crash shared-state loader');c.city.loadState();ok(c.city.get().pos.x===city.start.x&&!!c.city.get().restoreNotice,'denied city read has safe explained fallback');failRead=false;
console.log(`PASS: ${checks} unified world-save/migration/fresh-session regression checks.`);
