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
 _current:()=>current, _history:history, _render:renderChoices, _key:globalKey, _completed:completed, _ko:knockedOut, _recovery:recoveryEntry,
 boot, play, toMenu, cancelOptions,`);
vm.runInContext(source+'\nglobalThis.engine=Game;',ctx);
const g=ctx.engine,e=ctx.econ;g._set(story);
let checks=0;
const ok=(v,m)=>{assert.ok(v,m);checks++;};
async function settle(){for(let i=0;i<25;i++)await Promise.resolve();}
async function advance(ms){now+=ms;for(const [id,t]of [...timers])if(t.at<=now){timers.delete(id);t.f();}await settle();}
async function scene(id){g._show(id);await settle();await advance(500);}
async function choose(label){const n=story.scenes[g._current().scene].nodes[g._current().nodeIndex];const c=n.choices.find(c=>c.label.includes(label));assert.ok(c,label);g._pick(c);await advance(40);await advance(500);}
function reset(){heldSpeech=null;e.reset();timers.clear();el('game').hidden=false;g._set(story);}
(async()=>{
 const starts=['intro','ch2_drive','c3_open','c4_open','c5_open'];
 for(let i=0;i<5;i++){
  reset();e.apply({cc:700,level:i+1});await scene(starts[i]);e.apply({health:-100});g._ko();await settle();await advance(500);
  ok(g._current().scene==='hospital','knockout opens hospital chapter '+(i+1));
  ok(e.state.hospitalReturn===starts[i],'captures chapter opening '+(i+1));
  ok(e.state.health===100 && e.state.cc===200,'existing recovery economics preserved');
  e.load();ok(e.state.hospitalReturn===starts[i],'hospital return survives save/load');
  await scene('hospital');await choose('Return to the opening');ok(g._current().scene===starts[i],'returns to same chapter '+(i+1));
  ok(e.state.cc===200,'return does not charge again');
 }
 reset();e.state.hospitalReturn='https://example.com';e.save();e.load();ok(e.state.hospitalReturn===null,'invalid return normalized');
 e.state.storyHistory=[{scene:'c4_marina',nodeIndex:0}];ok(g._recovery()==='c4_open','legacy hospital prefers last chapter trail');
 e.state.storyHistory=[];e.apply({level:5});ok(g._recovery()==='c5_open','legacy hospital falls back to progression');
 e.reset();ok(e.state.hospitalReturn===null,'new case clears recovery receipt');
 e.state.flags.ch2_started=true;ok(g._recovery()==='ch2_drive','old chapter two flag fallback');
 const menu=fs.readFileSync(path.join(root,'src/mainmenu.js'),'utf8');ok(/cc: 3500, level: 2, flags: \['hasDrive', 'ch2_started'\]/.test(menu),'chapter select seeds chapter two flag');
 console.log('PASS: '+checks+' chapter recovery/save/migration checks.');
})().catch(e=>{console.error(e);process.exitCode=1;});
