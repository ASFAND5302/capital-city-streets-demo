// Real Economy + city NPC code, simulated DOM/audio, durable storage across VM reloads.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..'),data=JSON.parse(fs.readFileSync(path.join(root,'data/city.json'))),store=new Map(),noop=()=>{};
let checks=0,failSave=false;const ok=(v,m)=>{assert.ok(v,m);checks++;};
function boot(){
 let handler,c;const elements=new Map(),speech=[];
 class Element{constructor(){this.style={};this.hidden=false;this.textContent='';this.children=[];this.attrs={};this.classList={add:noop,remove:noop};}set innerHTML(v){this.children=[];}setAttribute(k,v){this.attrs[k]=v;}appendChild(v){this.children.push(v);}focus(){c.document.activeElement=this;this.onfocus?.();}}
 const el=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
 c=vm.createContext({console:{log:noop,warn:noop,error:noop},document:{querySelector:el,createElement:()=>new Element(),addEventListener:(e,fn)=>{if(e==='keydown')handler=fn;}},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>{if(failSave&&k==='ccs-save')throw Error('quota');store.set(k,v);},removeItem:k=>store.delete(k)},TTS:{interrupt:t=>speech.push(t),sayNav:t=>speech.push(t)},SFX:{play:noop},Music:{play:noop,arrive:noop,setAmb:noop},City3D:{setMarker:noop,setPlayer:noop},Audio3D:{updateListener:noop},setTimeout:noop,clearTimeout:noop,setInterval:()=>1,clearInterval:noop});
 vm.runInContext(fs.readFileSync(path.join(root,'src/economy.js'),'utf8'),c);
 let s=fs.readFileSync(path.join(root,'src/city.js'),'utf8').replace('return { enter, exit, isActive: () => active };',`return {validateCity,loadState,saveState,interact,selectLocation,chooseTopic,
 set:(d,p)=>{city=d;pos={x:p.x,y:p.y};active=true;locationMenu=null;gotoActive=false;lastDistrict=districtAt(pos.x,pos.y);},
 get:()=>({pos,locationMenu,conversations,gotoActive})};`);
 vm.runInContext(s+'\nglobalThis.api=CityMode;globalThis.e=Economy;',c);
 return {api:c.api,e:c.e,el,speech,key:(key,repeat=false,shiftKey=false)=>handler({key,repeat,shiftKey,preventDefault:noop}),c};
}
const places=data.pois.filter(p=>p.npc);ok(places.length===3&&places.every(p=>p.x<=7&&p.y<=6),'first district only: three Old Chapel NPCs');
function shared(e){const {world,...s}=e.state;return JSON.stringify(s);}
for(const p of places){
 store.clear();let h=boot();h.api.validateCity(data);h.e.reset();h.e.apply({cc:725,health:-50});h.api.set(data,p);h.api.loadState();h.api.set(data,p);h.api.saveState();h.api.interact();
 const before=shared(h.e);ok(!h.api.get().conversations[p.npc.id],'inspecting/arriving does not fabricate a meeting');h.key('3');
 ok(h.api.get().locationMenu.conversation&&h.el('#city-location-actions').hidden,'talk opens sub-menu without replacing service');
 ok(h.el('#city-interaction-result').textContent===p.npc.greeting,'first meeting greeting');ok(shared(h.e)===before,'meeting gives no reward/health/clue');
 const pos=JSON.stringify(h.api.get().pos);h.key('ArrowLeft');h.key('g');ok(JSON.stringify(h.api.get().pos)===pos&&!h.api.get().gotoActive,'conversation modal blocks travel/destination keys');
 h.key('Tab');ok(h.c.document.activeElement===h.el('#city-conversation-topics').children[1],'Tab focuses second topic');h.key('Tab',false,true);ok(h.c.document.activeElement===h.el('#city-conversation-topics').children[0],'Shift Tab restores first topic');
 const held=store.get('ccs-save');h.key('1',true);ok(store.get('ccs-save')===held,'held topic key cannot mark/read repeatedly');
 p.npc.topics.forEach((t,i)=>{
  const topicBefore=shared(h.e);
  h.key(String(i+1));ok(h.el('#city-interaction-result').textContent===t.text,'default topic response '+p.npc.id+'/'+t.id);
  h.key(String(i+1));ok(h.el('#city-interaction-result').textContent===t.repeatText,'same-branch repeat response '+p.npc.id+'/'+t.id);
  ok(shared(h.e)===topicBefore,'topic does not mutate shared economy/story '+t.id);
  for(const v of t.variants||[]){
   if(v.condition.flag)h.e.apply({setFlag:v.condition.flag});if(v.condition.item)h.e.apply({addItem:v.condition.item});const advanced=shared(h.e);
   h.key(String(i+1));ok(h.el('#city-interaction-result').textContent===v.text,'new progress selects fresh conditional response '+v.id);
   h.key(String(i+1));ok(h.el('#city-interaction-result').textContent===v.repeatText,'conditional repeat response '+v.id);
   ok(shared(h.e)===advanced,'conditional topic cannot award evidence or rewards '+v.id);
  }
  // Progress was intentionally changed above; no comparison with the original state afterwards.
 });
 const persisted=JSON.parse(store.get('ccs-save'));ok(persisted.world.conversations[p.npc.id].met&&persisted.world.conversations[p.npc.id].heard.length>=3,'meeting and heard branches persisted');
 const unchanged=shared(h.e);h.api.selectLocation(1);ok(shared(h.e)===unchanged,'hidden service action cannot activate during a conversation');
 h.key('Escape');ok(!h.api.get().locationMenu.conversation&&h.c.document.activeElement===h.el('#city-action-talk'),'first Escape returns to focused Talk button');h.key('Escape');ok(!h.api.get().locationMenu,'second Escape returns to street');
 h=boot();h.e.ensureLoaded();h.api.set(data,p);h.api.loadState();h.api.interact();h.key('3');ok(h.el('#city-interaction-result').textContent===p.npc.repeatGreeting,'repeat greeting survives fresh JavaScript session');
 h.key('1');ok(h.el('#city-interaction-result').textContent===p.npc.topics[0].repeatText,'heard topic survives fresh JavaScript session');
 // Unknown receipt IDs/branches are discarded, without touching valid progress.
 const s=JSON.parse(store.get('ccs-save'));s.world.conversations.unknown={met:true,heard:['bad']};s.world.conversations[p.npc.id].heard.push('bad:key',null);store.set('ccs-save',JSON.stringify(s));
 h=boot();h.e.ensureLoaded();h.api.set(data,p);h.api.loadState();ok(!h.api.get().conversations.unknown&&!h.api.get().conversations[p.npc.id].heard.includes('bad:key'),'saved contact memory normalized to loaded content');
 h.e.reset();h.api.loadState();ok(Object.keys(h.api.get().conversations).length===0,'new shared case resets conversation memory');
}
// Optional locked topics explain why they cannot be used; they do not record a read.
store.clear();let h=boot(),custom=JSON.parse(JSON.stringify(data)),p=custom.pois.find(p=>p.npc);p.npc.topics[0].condition={flag:'notYet'};p.npc.topics[0].unavailable='Finish the relevant case step first.';
h.api.set(custom,p);h.api.interact();h.key('3');const before=store.get('ccs-save');h.key('1');ok(h.el('#city-interaction-result').textContent===p.npc.topics[0].unavailable&&store.get('ccs-save')===before,'unavailable topic is explained with no receipt or effects');
failSave=true;h.key('2');ok(h.speech.at(-1).includes('session-only'),'conversation warns if memory cannot save');failSave=false;
for(const damage of [c=>c.pois.find(p=>p.npc).npc.topics=[],c=>c.pois.find(p=>p.npc).npc.id='__proto__',c=>{let t=c.pois.find(p=>p.npc).npc.topics;t.push(t[0]);},c=>{let t=c.pois.find(p=>p.npc).npc.topics[1];t.variants[0].id='default';}]){const copy=JSON.parse(JSON.stringify(data));damage(copy);assert.throws(()=>h.api.validateCity(copy));checks++;}
const legacy=JSON.parse(JSON.stringify(data));legacy.pois.forEach(p=>delete p.npc);h.api.validateCity(legacy);ok(true,'legacy map overrides without NPC data remain valid');
console.log(`PASS: ${checks} reusable NPC/dialogue/conditional-memory checks across ${places.length} Old Chapel contacts.`);
