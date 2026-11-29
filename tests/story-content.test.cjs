// Run: node tests/story-content.test.cjs
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..'),read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const story=read('data/chapters.json'),s=story.scenes,chars=read('data/characters.json').characters;
let checks=0;const ok=(v,m)=>{assert.ok(v,m);checks++;};
const links=new Map();
for(const [sid,sc]of Object.entries(s)){
 const out=[];
 for(const node of sc.nodes){
  for(const line of node.lines||[])ok(!!chars[line.speaker],`speaker at ${sid}`);
  const targets=[node.autoGoto];for(const c of node.choices||[])targets.push(c.goto,c.chance?.failGoto);
  for(const target of targets.filter(Boolean)){
   if(target.startsWith('@')){ok(['@city','@menu','@title'].includes(target),`special destination ${target}`);continue;}
   const [dest,raw]=target.split(':'),index=raw===undefined?0:Number(raw);
   ok(Number.isInteger(index)&&!!s[dest]?.nodes[index],`destination ${sid} -> ${target}`);out.push(dest);
  }
 }
 links.set(sid,out);
}
const reachable=new Set([story.start]),queue=[story.start];
for(let i=0;i<queue.length;i++)for(const id of links.get(queue[i])||[])if(!reachable.has(id)){reachable.add(id);queue.push(id);}
const ch4=['sam_precinct_brief','precinct_memorial','evidence_seals','safehouse_crosscheck','nyx_preparation','marina_workers','hotel_lobby_pause','suite_threshold','gala_preparation'];
const ch3=['tess_workbench','bonnie_damage_check','marlow_account','pier_fee_board','island_promenade','casino_listen','dan_followup','sera_history','sera_salena','sera_island_talk'];
const ch5=['mansion_checkin','garden_patrol_pause','gala_quartet','gala_program','service_alcove','chapel_remembrance','crew_tomorrow','sera_shared_quiet'];
const cruise=['bonnie_cruise','cruise_chapel','cruise_chapel_lane','cruise_midtown','cruise_industrial','cruise_garden','cruise_park_pause','cruise_harbor','cruise_hills','cruise_southside','cruise_football','cruise_football_play'];
const boat=['boat_explore','boat_marina','boat_yachts','boat_mayor','boat_open_water','boat_fast','boat_easy','boat_chill','boat_radio'];
const additions=[...ch3,...ch4,...ch5,...cruise,...boat];
for(const id of additions){
 ok(reachable.has(id),`new scene reachable: ${id}`);ok(s[id].chapter===(cruise.includes(id)?2:ch5.includes(id)?5:ch4.includes(id)?4:3),`chapter assignment: ${id}`);
 ok(!s[id].art||fs.existsSync(path.join(root,s[id].art)),`existing art: ${id}`);
 const visited=new Set([id]),todo=[id];let returns=false;
 for(let i=0;i<todo.length;i++)for(const dest of links.get(todo[i])||[]){if(!additions.includes(dest))returns=true;else if(!visited.has(dest)){visited.add(dest);todo.push(dest);}}
 ok(returns,`return to original story: ${id}`);
 for(const n of s[id].nodes)for(const c of n.choices||[])for(const key of ['cc','health','heat','level'])ok(c.effects?.[key]===undefined,`no new economy effect ${id}/${key}`);
}
// Confirm that a route through Chapter Three exists without visiting new moments.
const plain=new Set(['c3_open']),todo=['c3_open'];
for(let i=0;i<todo.length;i++)for(const dest of links.get(todo[i])||[]){if(!additions.includes(dest)&&!plain.has(dest)){plain.add(dest);todo.push(dest);}}
ok(plain.has('c3_end'),'new exploration does not gate Chapter Three completion');
ok(plain.has('c4_end'),'new exploration does not gate Chapter Four completion');
ok(plain.has('the_end'),'new exploration does not gate Chapter Five completion');
for(const id of ['end_execution','end_suicide','end_exile'])ok(plain.has(id),'original ending remains reachable: '+id);
ok(s.epilogue_choice.nodes[0].choices.find(c=>c.goto==='epilogue_sera')?.condition?.flag==='seraBond','Sera ending still requires bond');
ok(s.ch2_drive.nodes[0].choices.some(c=>c.goto==='southside_arrive'),'original direct Southside departure preserved');
for(const id of cruise) {
 const node=s[id].nodes[0];
 ok(node.choices.some(c=>c.goto==='southside_arrive'),'every cruise scene can continue to Southside: '+id);
 ok(node.choices.every(c=>!c.chance),'cruising introduces no random penalties: '+id);
}
ok(s.cruise_football.nodes[0].lines.some(l=>l.text==='High Power Sports has been the best ever in Capitol City!'),'exact requested sports line retained');
for(const id of boat) {
 ok(s[id].boatCruise===true,'boat radio scope declared: '+id);
 ok(s[id].nodes[0].choices.some(c=>c.goto==='island_arrive'),'direct landing available: '+id);
 ok(s[id].nodes[0].choices.every(c=>!c.chance),'optional boat moments introduce no random damage: '+id);
}
ok(s.speedboat.nodes[0].choices.some(c=>c.goto==='fog_dodge'),'original fog challenge retained');
ok(s.speedboat.nodes[0].choices.some(c=>c.goto==='island_arrive'),'original quiet crossing retained');
console.log(`PASS: ${checks} content checks; ${Object.keys(s).length} scenes validated, all 48 tracked exploration/cruising additions reachable with exits.`);
