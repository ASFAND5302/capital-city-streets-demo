// Actual mixer implementation with deterministic media/AudioParam test doubles.
const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');
let checks=0;const ok=(v,m)=>{assert.ok(v,m);checks++;},noop=()=>{};
function harness(fallback=false){
 const timers=[],levels={music:0,ambient:0};
 const el=()=>({paused:true,src:'',volume:1,load:noop,play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;}});
 const music=el(),ambient=el();const gain=k=>({gain:{cancelScheduledValues:noop,setTargetAtTime:v=>levels[k]=v,setValueAtTime:v=>levels[k]=v}});
 const c=vm.createContext({navigator:{userAgent:''},localStorage:{getItem:()=>null,setItem:noop},console:{log:noop},window:{},document:{addEventListener:noop},setTimeout:f=>timers.push(f),clearTimeout:noop,setInterval:noop,clearInterval:noop});
 let s=fs.readFileSync(__dirname+'/../src/ogaudio.js','utf8');let i=s.lastIndexOf('  return {');s=s.slice(0,i)+`  globalThis.setup=(a,m,b,mg,bg)=>{ctx=a;musicEl=m;ambientEl=b;musicGain=mg;ambientGain=bg;};\n`+s.slice(i);
 vm.runInContext(s+'\nglobalThis.api=OGAudio;',c);c.setup({state:'running',currentTime:0},music,ambient,fallback?null:gain('music'),fallback?null:gain('ambient'));
 return {api:c.api,levels,music,ambient,flush:()=>{for(const f of timers.splice(0))f();}};
}
for(const fallback of [false,true]){
 const h=harness(fallback),a=h.api,level=()=>fallback?h.ambient.volume:h.levels.ambient;
 a.playAmbient('city');a.setSFXVol(0);ok(level()===0,'ambience mute takes effect immediately, fallback='+fallback);
 a.setSFXVol(.6);a.duck(true);a.setSFXVol(.4);ok(Math.abs(level()-.18*.4*.5)<1e-9,'ambient slider preserves speech ducking');
 const before=level();a.setMusicVol(.1);ok(level()===before,'music slider never changes ambience');
 a.duck(false);a.setMusicVol(0);a.playTrack(a.MOOD_TO_TRACK.sea,{crossfade:false});ok((fallback?h.music.volume:h.levels.music)===0,'new music respects mute without Web Audio');
 a.playAmbient('rain');a.stopAmbient(true);a.playAmbient('city');h.flush();ok(!h.ambient.paused,'old ambient fade cannot stop replacement');
 a.stopAmbient(true);a.playAmbient('city');h.flush();ok(!h.ambient.paused,'same ambient resumes during pending fade');
 h.ambient.pause();a.playAmbient('city');ok(!h.ambient.paused,'paused ambience can restart');
}
console.log(`PASS: ${checks} mixer/ambient regression checks.`);
