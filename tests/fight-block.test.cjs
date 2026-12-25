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
 const block=story.scenes.fight_r1.nodes[0].choices.find(c=>c.label==='Block it');
 ok(block.goto==='fight_r2','success advances to round two');ok(block.chance.fail===0.5&&block.chance.failEffects.health===-15&&block.chance.failGoto==='fight_r1','failure odds, loss and retry unchanged');
 reset();math.random=()=>.9;e.apply({cc:700});await scene('fight_r1');spoken.length=0;g._pick(block);g._pick(block);await advance(40);await advance(500);
 ok(g._current().scene==='fight_r2','actual success reaches round two');ok(e.state.health===100&&e.state.cc===700,'successful block has no invented damage or reward');
 ok(spoken.filter(t=>t===block.successText).length===1,'success confirmation spoken once');ok(spoken.indexOf(block.successText)<spoken.indexOf(story.scenes.fight_r2.nodes[0].lines[0].text),'confirmation precedes second round dialogue');
 e.save();e.load();g.play(e.state.scene);await settle();await advance(500);ok(g._current().scene==='fight_r2'&&e.state.health===100,'reload preserves earned round two');
 reset();math.random=()=>.1;e.apply({cc:700});await scene('fight_r1');spoken.length=0;g._pick(block);await advance(40);await advance(500);
 ok(g._current().scene==='fight_r1'&&e.state.health===85,'failure retries first round with 15 damage');ok(!spoken.includes(block.successText),'failure never announces success');ok(spoken.some(t=>t.startsWith('You took 15 damage, health 85')),'B7 failed block feedback retained');
 g._pick(block);await advance(40);await advance(500);ok(e.state.health===70&&!g._completed(block),'failed block remains retryable');
 math.random=()=>.9;g._pick(block);await advance(40);await advance(500);ok(g._current().scene==='fight_r2'&&e.state.health===70,'success after failure advances without extra loss');
 reset();math.random=()=>.1;e.apply({health:-90,cc:700});await scene('fight_r1');g._pick(block);await advance(40);await advance(500);ok(g._current().scene==='hospital'&&e.state.hospitalReturn==='intro'&&e.state.cc===200,'lethal failed block still recovers in correct chapter');
 console.log('PASS: '+checks+' successful/failed first-round block checks.');
})().catch(e=>{console.error(e);process.exitCode=1;});
