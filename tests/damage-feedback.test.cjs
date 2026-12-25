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
 function fixture(chance,delta){
  const d=JSON.parse(JSON.stringify(story));
  d.scenes.test_damage={chapter:4,location:'Test source',nodes:[{lines:[],choices:[{label:'Damage fixture',goto:'test_target',...(chance?{chance:{fail:1,failGoto:'test_target',failEffects:{health:delta}}}:{effects:{health:delta}})}]}]};
  d.scenes.test_target={chapter:4,location:'Test destination',nodes:[{lines:[{speaker:'glasses',text:'Destination line.'}],choices:[{label:'Wait',goto:'test_target'}]}]};return d;
 }
 for(const chance of [false,true])for(const [health,delta,remaining,damage,warning] of [[100,-20,80,20,false],[55,-20,35,20,false],[54,-20,34,20,true],[5,-20,0,5,true],[80,20,100,0,false],[80,0,80,0,false]]){
  reset();const d=fixture(chance,delta);g._set(d);e.apply({cc:700,health:health-100});await scene('test_damage');spoken.length=0;
  g._pick(d.scenes.test_damage.nodes[0].choices[0]);await advance(40);await advance(500);
  const reports=spoken.filter(t=>t.startsWith('You took '));ok(reports.length===(damage?1:0),'only actual damage emits one report');
  if(damage){ok(reports[0].startsWith('You took '+damage+' damage, health '+remaining+' of 100.'),'exact actual loss and remaining health');ok(reports[0].includes('Warning: low health.')===warning,'strict below-35 warning');}
  if(remaining===0){ok(g._current().scene==='hospital'&&e.state.health===100,'KO recovery preserved');ok(e.state.hospitalReturn==='c4_open'&&e.state.cc===200,'KO chapter and fee preserved');}
  else{ok(e.state.health===remaining&&g._current().scene==='test_target','destination and effects preserved');if(damage)ok(spoken.indexOf(reports[0])<spoken.indexOf('Destination line.'),'report precedes next story line');}
 }
 reset();const d=fixture(false,-20);g._set(d);await scene('test_damage');g._pick(d.scenes.test_damage.nodes[0].choices[0]);await advance(40);await advance(500);g.back();await settle();await advance(500);spoken.length=0;g._pick(d.scenes.test_damage.nodes[0].choices[0]);await advance(40);await advance(500);ok(e.state.health===80,'receipt prevents replay damage');ok(!spoken.some(t=>t.startsWith('You took ')),'receipt replay does not claim nonexistent damage');
 console.log('PASS: '+checks+' actual damage/health warning and recovery checks.');
})().catch(e=>{console.error(e);process.exitCode=1;});
