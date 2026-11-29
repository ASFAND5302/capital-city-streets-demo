// Run: node tests/city-foundation.test.cjs (no dependencies).
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const root = path.join(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/city.json')));
const source = fs.readFileSync(path.join(root, 'src/city.js'), 'utf8');
const store = new Map(), speech = [];
const noop = () => {};
let keyHandler, clock=0, timerId=0, speechBusy=false; const intervals=new Map();
const element = { style: {}, classList: { add: noop, remove: noop }, setAttribute: noop };
const context = vm.createContext({
  console: { log: noop, warn: noop, error: noop },
  document: { addEventListener: (event, fn) => { if (event === "keydown") keyHandler = fn; }, querySelector: () => element },
  localStorage: { getItem: key => store.get(key) ?? null, setItem: (key, val) => store.set(key, val) },
  TTS: { isBusy:()=>speechBusy, interrupt: text => speech.push(text), sayNav: text => speech.push(text) },
  SFX: { play: noop }, Music: { play: noop, arrive: noop, setAmb: noop },
  Economy: { state: { cc: 500, health: 100, maxHealth: 100 } },
  City3D: { setPlayer: noop, setMarker: noop }, Audio3D: { updateListener: noop },
  Date: {now:()=>clock}, setInterval:fn=>{intervals.set(++timerId,fn);return timerId;},
  setTimeout: noop, clearTimeout: noop, clearInterval:id=>intervals.delete(id)
});
// Only the test harness exposes internals; the browser build stays private.
vm.runInContext(source.replace('return { enter, exit, isActive: () => active };', `
  return { routeTo, markerStatus, lookAround, navigate, toggleBeacon, stopBeacon, validateCity, loadCity, loadState, move, stepBack, districtAt, openGoto, activate: () => { active = true; },
    set: (c, p, ride = false, target = null) => {
      city = c; pos = {...p}; riding = ride; marker = target;
      lastDistrict = districtAt(p.x, p.y); history = [{...p}];
      lastPoiId = null; moveCount = 0; active = false;
    },
    get: () => ({pos, marker, riding, history, gotoActive}) };
`) + '\nglobalThis.testCity = CityMode;', context);
const api = context.testCity;
let checks = 0;
const check = (value, message) => { assert.ok(value, message); checks++; };
const copy = () => JSON.parse(JSON.stringify(data));
// From every intersection to every landmark, follow only cardinal route cues.
let routes=0, moves=0;
for (const riding of [false,true]) for(let y=0;y<data.gridSize;y++) for(let x=0;x<data.gridSize;x++) for(const target of data.pois) {
 api.set(data,{x,y},riding,{x:target.x,y:target.y});
 const distance=Math.abs(x-target.x)+Math.abs(y-target.y);
 const legs=api.routeTo(target.x,target.y);
 check(legs.reduce((n,l)=>n+l.steps,0)===distance,'route has shortest block count');
 let limit=distance+1;
 while(api.get().pos.x!==target.x||api.get().pos.y!==target.y){
  const next=api.routeTo(target.x,target.y)[0];
  assert.ok(next&&Math.abs(next.dx)+Math.abs(next.dy)===1,'each instruction is cardinal');
  api.move(next.dx,next.dy);moves++;
  assert.ok(--limit>=0,'route makes progress without looping');
 }
 check(api.get().pos.x===target.x&&api.get().pos.y===target.y,'production movement reaches guided destination');routes++;
}
api.set(data,{x:0,y:0},false,{x:3,y:2});api.navigate();
check(speech.at(-1).includes('south for 2 blocks')&&speech.at(-1).includes('then east for 3 blocks'),'N gives both legs, not a diagonal');
api.set(data,{x:0,y:0},false,{x:1,y:0});api.navigate();check(speech.at(-1).includes('1 block away')&&!speech.at(-1).includes('1 blocks'),'singular block grammar');
api.set(data,data.start,false,{...data.start});api.navigate();check(speech.at(-1).includes('Press Enter'),'at-destination cue explains interaction');
api.lookAround();check(speech.at(-1).includes('here; press Enter')&&speech.at(-1).includes('Roads continue'),'L explains current landmark and roads');
for(const [p,dx,dy,dir] of [[{x:0,y:0},-1,0,'west'],[{x:0,y:0},0,-1,'north'],[{x:19,y:19},1,0,'east'],[{x:19,y:19},0,1,'south']]){
 api.set(data,p);api.move(dx,dy);check(speech.at(-1).includes('Cannot go '+dir)&&speech.at(-1).includes('You remain at')&&speech.at(-1).includes('Roads continue'),'collision gives blocked direction, location and exits');
}
function key(k){keyHandler({key:k,repeat:false,preventDefault:noop});}
api.set(data,{x:0,y:0},false,{x:3,y:3});api.activate();key('?');check(speech.at(-1).includes('North is Up')&&speech.at(-1).includes('blocks, not key presses'),'keyboard help documents absolute directions and ride distances');
api.toggleBeacon();check(intervals.size===1,'one beacon timer');const tick=()=>[...intervals.values()].forEach(fn=>fn());
clock=20000;let count=speech.length;tick();check(speech.length===count,'stationary beacon does not repeat');
api.move(1,0);count=speech.length;tick();check(speech.length===count,'beacon does not interrupt recent movement cue');
clock+=20000;api.openGoto();count=speech.length;clock+=20000;tick();check(speech.length===count,'beacon never interrupts destination picker');key('Escape');
clock+=20000;speechBusy=true;count=speech.length;tick();check(speech.length===count,'beacon waits for active narration to finish');speechBusy=false;tick();check(speech.at(-1).startsWith('Beacon.'),'beacon gives updated cardinal route after quiet pause');count=speech.length;clock+=20000;tick();check(speech.length===count,'unchanged reminder not repeated');
api.stopBeacon();check(intervals.size===0,'beacon timer cleaned up');
api.set(data,data.start,false,{...data.start});api.activate();api.toggleBeacon();check(intervals.size===0,'at-destination beacon does not create a zero-distance loop');
console.log(`PASS: ${checks} accessible-navigation checks; ${routes} walking/riding routes, ${moves} production moves to all 22 landmarks from all 400 intersections.`);
