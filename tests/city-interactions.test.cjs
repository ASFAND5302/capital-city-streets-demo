// Actual city + Economy modules. Only DOM/audio/timers are simulated.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..'),city=JSON.parse(fs.readFileSync(path.join(root,'data/city.json')));
const noop=()=>{},store=new Map(),speech=[],elements=new Map(),timers=[];let keyHandler,checks=0,context;
const el=id=>{if(!elements.has(id))elements.set(id,{hidden:true,textContent:'',style:{},attributes:{},classList:{add:noop,remove:noop},setAttribute(k,v){this.attributes[k]=v;},focus(){context.document.activeElement=this;this.onfocus?.();}});return elements.get(id);};
context=vm.createContext({console:{log:noop,warn:noop,error:noop},document:{querySelector:el,getElementById:id=>el('#'+id),addEventListener:(name,fn)=>{if(name==='keydown')keyHandler=fn;}},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},TTS:{interrupt:t=>speech.push(t),sayNav:t=>speech.push(t),stop:noop,replay:noop},SFX:{play:noop,stopEngine:noop},Music:{play:noop,arrive:noop,setAmb:noop},City3D:{setMarker:noop,setPlayer:noop,pause:noop},Audio3D:{updateListener:noop,stop:noop},Menu:{open:noop},setTimeout:fn=>timers.push(fn),clearTimeout:noop,setInterval:()=>1,clearInterval:noop});
vm.runInContext(fs.readFileSync(path.join(root,'src/economy.js'),'utf8'),context);
let source=fs.readFileSync(path.join(root,'src/city.js'),'utf8');
source=source.replace('return { enter, exit, isActive: () => active };',`return {interact,selectLocation,closeLocation,locationAction,maybeEncounter,exit,
 set:(data,poi)=>{city=data;pos={x:poi.x,y:poi.y};active=true;locationMenu=null;gotoActive=false;citySession++;history=[{...pos}];lastDistrict=districtAt(pos.x,pos.y);moveCount=100;lastEncMove=0;},
 get:()=>({pos,locationMenu,gotoActive,active})};`);
vm.runInContext(source+'\nglobalThis.api=CityMode;globalThis.e=Economy;',context);
const {api,e}=context,check=(v,m)=>{assert.ok(v,m);checks++;},poi=id=>city.pois.find(p=>p.id===id);
function key(k,repeat=false,shiftKey=false){keyHandler({key:k,repeat,shiftKey,preventDefault:noop});}
function open(id){api.set(city,poi(id));api.interact();}
function state(){return JSON.stringify(e.state);}
for(const p of city.pois){
 e.reset();e.apply({cc:1000,health:-50});api.set(city,p);const before=state();api.interact();
 check(!el('#city-interaction').hidden&&el('#city-interaction-title').textContent===p.name,'menu opens: '+p.id);
 check(state()===before,'opening does not change economy: '+p.id);
 check(el('#city-interaction-description').textContent.includes(p.describe)&&!!p.describe,'useful description: '+p.id);
 check(p.action&&p.action.type&&el('#city-action-use').textContent.length>10,'clear location action: '+p.id);
 key('1');check(state()===before,'inspect cannot pay or collect: '+p.id);
 const pos=JSON.stringify(api.get().pos);key('ArrowLeft');key('g');check(JSON.stringify(api.get().pos)===pos&&!api.get().gotoActive,'menu isolates movement and go-to: '+p.id);
 key('Escape');check(api.get().active&&!api.get().locationMenu&&el('#city-interaction').hidden,'Escape leaves to street, not main menu: '+p.id);
 check(state()===before&&context.document.activeElement===el('#city-stage'),'safe no-cost leave and restored focus: '+p.id);
}
for(const id of ['safehouse','st_verity_church']){
 e.reset();e.apply({health:-60});open(id);key('2');check(e.state.health===100,'explicit free heal: '+id);
 e.apply({health:-10});e.load();check(e.state.health===100,'healing persisted to save: '+id);
 const before=state();key('2');check(state()===before&&!api.locationAction(poi(id)).available,'full-health rest explains unavailability: '+id);key('0');
}
for(const id of ['diner_blue_note','corner_store']){
 const p=poi(id),a=p.action;e.reset();e.apply({cc:a.cost-1,health:-50});open(id);let before=state();key('2');check(state()===before&&speech.at(-1).includes('No money has been taken'),'insufficient funds explained: '+id);
 e.apply({cc:1});key('2');check(e.state.cc===0&&e.state.health===50+a.health&&e.state.flags[a.flag],'exact-price transaction and benefit: '+id);
 before=state();key('2',true);check(state()===before,'held action key cannot repeat purchase: '+id);key('0');
 e.reset();e.apply({cc:1000});open(id);key('2');check(e.state.cc===1000-a.cost&&e.state.flags[a.flag],'first full-health purchase explicitly buys benefit: '+id);
 before=state();key('2');check(state()===before&&el('#city-action-use').attributes['aria-disabled']==='true','no useless full-health repeat purchase: '+id);
 e.apply({health:-5});key('2');check(e.state.health===100&&e.state.cc===1000-2*a.cost,'damaged repeat meal heals and costs once: '+id);key('Escape');
}
for(const p of city.pois.filter(p=>p.action.type==='cache')){
 e.reset();open(p.id);key('2');const first=state();check(e.state.cc===p.action.fx.cc&&e.state.flags['cache_'+p.id],'cache paid once: '+p.id);
 key('2');key('Escape');open(p.id);key('2');check(state()===first&&speech.at(-1).includes('No new reward'),'repeat/re-entry cannot farm cache: '+p.id);key('0');
}
e.reset();open('greenhouse_bench');key('2');key('2');check(!speech.at(-1).includes('chain is complete'),'out-of-order bench does not claim chain completion');key('0');
e.reset();open('precinct_9');let before=state();key('2');check(state()===before&&speech.at(-1).includes('No unpaid sightings'),'bounty board explains empty payout');
e.apply({setFlags:['bounty_mug','bounty_arson','bounty_pick']});key('2');check(e.state.cc===750,'all unpaid bounties paid');before=state();key('2');key('0');open('precinct_9');key('2');check(state()===before,'bounties cannot be farmed after re-entry');key('0');
for(const id of city.pois.filter(p=>p.action.type==='talk').map(p=>p.id)){
 e.reset();open(id);before=state();key('2');check(state()===before&&el('#city-interaction-result').textContent.length>15,'listening has useful response without effects: '+id);key('0');
}
open('safehouse');key('Tab');check(context.document.activeElement===el('#city-action-use'),'Tab moves within menu');key('Tab',false,true);check(context.document.activeElement===el('#city-action-inspect'),'Shift Tab moves back');key('ArrowUp');check(context.document.activeElement===el('#city-action-leave'),'Up wraps to exit');key('Enter');check(!api.get().locationMenu,'focused Enter leaves');
open('safehouse');el('#city-action-leave').focus();key('Enter');check(!api.get().locationMenu,'pointer/programmatic focus and Enter use the same selection');
open('safehouse');api.exit();check(!api.get().active&&!api.get().locationMenu&&el('#city-interaction').hidden,'city exit cleans modal state');
api.set(city,{x:0,y:0});api.interact();check(!api.get().locationMenu&&speech.at(-1).includes('Press L'),'empty intersection offers navigation instead of dead button');
// Encounter scheduled before opening a location cannot award or interrupt inside it.
e.reset();context.Math=Object.create(Math);context.Math.random=()=>0;api.set(city,poi('safehouse'));api.maybeEncounter();api.interact();before=state();const spoken=speech.length;timers.splice(0).forEach(fn=>fn());check(state()===before&&speech.length===spoken,'pending encounter cannot interrupt location menu');
// Editor/older maps without a supported service still have inspect and leave.
for(const action of [undefined,{type:'future-service'},{type:'buff',cost:-1}]){
 const old=JSON.parse(JSON.stringify(city));old.pois[0].action=action;api.set(old,old.pois[0]);api.interact();before=state();key('2');check(state()===before&&!api.locationAction(old.pois[0]).available,'unsupported or invalid service cannot change progress');key('0');check(!api.get().locationMenu,'unsupported service still has safe leave');
}
console.log(`PASS: ${checks} location interaction checks across all ${city.pois.length} landmarks.`);
