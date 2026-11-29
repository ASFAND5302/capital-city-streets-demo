const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
let saved=null,blocked=false,checks=0;const noop=()=>{};
const ctx=vm.createContext({localStorage:{getItem:()=>{if(blocked)throw Error('denied');return saved;},setItem:(_,v)=>{if(blocked)throw Error('quota');saved=v;},removeItem:()=>{if(blocked)throw Error('denied');saved=null;}}});
vm.runInContext(fs.readFileSync(path.join(__dirname,'../src/economy.js'),'utf8')+'\nglobalThis.e=Economy;',ctx);const e=ctx.e;
function ok(v,m){assert.ok(v,m);checks++;}
for(const value of ['null','[]','"text"','{bad']){saved=value;ok(e.load()===false,'reject invalid save '+value);}
saved=JSON.stringify({scene:'corner_store',cc:'bad',health:-10,maxHealth:0,items:null,flags:null,storyHistory:'bad',storyActions:[],storyNodeIndex:-4});
ok(e.load(),'recover malformed object');ok(e.state.cc===0&&e.state.health===0&&e.state.maxHealth===1,'numeric state normalized');ok(Array.isArray(e.state.items)&&Array.isArray(e.state.storyHistory),'collections normalized');ok(e.state.flags&&e.state.storyNodeIndex===0&&!Array.isArray(e.state.storyActions),'flags and story fields normalized');
saved=JSON.stringify({scene:'corner_store',cc:123,health:44,maxHealth:100,flags:{storeTape:true},items:['x','x',2],storyHistory:[{scene:'intro',nodeIndex:0}],storyActions:{a:true}});ok(e.load(),'valid save loaded');ok(e.state.cc===123&&e.state.health===44&&e.state.flags.storeTape&&e.state.items.length===1,'valid progress retained');
e.apply({health:-1000});ok(e.state.health===0,'health cannot become negative');e.apply({health:1000});ok(e.state.health===100,'health cannot exceed maximum');
saved=JSON.stringify({boatRadio:{mood:'unknown-track',boosted:'yes'}});ok(e.load()&&e.state.boatRadio.mood==='sea'&&!e.state.boatRadio.boosted,'invalid boat preference safely normalized');
saved=JSON.stringify({boatRadio:{mood:'boat_upbeat',boosted:true}});ok(e.load()&&e.state.boatRadio.mood==='boat_upbeat'&&e.state.boatRadio.boosted,'valid boat preference survives loading');
blocked=true;ok(e.save()===false,'quota failure does not crash game');ok(e.hasSave()===false,'denied storage handled');e.reset();ok(e.state.health===100,'reset still works if storage denied');
console.log(`PASS: ${checks} economy/save regression checks.`);
