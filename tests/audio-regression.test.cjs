const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..'),noop=()=>{};let now=0,id=0,checks=0,utterance;
const timers=new Map();
const context=vm.createContext({console:{log:noop,warn:noop,error:noop},navigator:{userAgent:''},
 localStorage:{getItem:()=>null,setItem:noop},document:{addEventListener:noop,removeEventListener:noop},
 CustomEvent:class {},SpeechSynthesisUtterance:class{constructor(t){this.text=t;}},
 setTimeout:(f,delay=0)=>{const key=++id;timers.set(key,{f,at:now+delay});return key;},clearTimeout:key=>timers.delete(key),
 setInterval:()=>0,clearInterval:noop});
context.window={speechSynthesis:{getVoices:()=>[],resume:noop,cancel:noop,speak:u=>utterance=u},dispatchEvent:noop};
context.window.SpeechSynthesisUtterance=context.SpeechSynthesisUtterance;
vm.runInContext(fs.readFileSync(path.join(root,'src/tts.js'),'utf8')+'\nglobalThis.tts=TTS;',context);
function ok(v,m){assert.ok(v,m);checks++;}
async function advance(ms){now+=ms;for(const[k,t]of [...timers])if(t.at<=now){timers.delete(k);t.f();}await Promise.resolve();await Promise.resolve();}
(async()=>{
 let done=false;context.tts.speak('Queued story line',{_skipReal:true}).then(()=>done=true);context.tts.hardStop();await advance(0);ok(done,'cancel during settle delay releases story');
 done=false;context.tts.speak('Active story line',{_skipReal:true}).then(()=>done=true);await advance(100);ok(!!utterance,'utterance starts');context.tts.hardStop();await advance(0);ok(done,'cancel without browser end/error callback releases story');
 let first=false,second=false;context.tts.speak('Old line',{_skipReal:true}).then(()=>first=true);await advance(100);const old=utterance;
 context.tts.speak('Replacement line',{_skipReal:true}).then(()=>second=true);await advance(100);const replacement=utterance;
 ok(first&&!second,'replacement settles only superseded line');old.onerror?.({error:'canceled'});await advance(0);
 ok(timers.size>0,'late old cancellation does not clear new watchdog');replacement.onend?.();await advance(0);ok(second,'replacement line completes');
 done=false;context.tts.speak('No browser callback',{_skipReal:true}).then(()=>done=true);await advance(100);await advance(41000);ok(done,'watchdog still releases stalled speech');
 done=false;context.tts.speak('Toggle narration off',{_skipReal:true}).then(()=>done=true);context.tts.setEnabled(false);await advance(0);ok(done,'voice-off releases pending line');
 context.tts.setEnabled(true);context.tts.speak('Busy status check',{_skipReal:true});ok(context.tts.isBusy(),'queued narration reports busy');await advance(100);ok(context.tts.isBusy(),'active narration reports busy');context.tts.hardStop();ok(!context.tts.isBusy(),'cancelled narration releases busy status');
 // Load actual music + premium modules to test their stop relationship.
 const c=vm.createContext({console:{log:noop,warn:noop,error:noop},localStorage:{getItem:()=>null,setItem:noop},
 navigator:{userAgent:''},window:{},document:{addEventListener:noop},setTimeout:noop,clearTimeout:noop,setInterval:noop,clearInterval:noop});
 vm.runInContext(fs.readFileSync(path.join(root,'src/music.js'),'utf8')+'\n'+fs.readFileSync(path.join(root,'src/premium_audio.js'),'utf8')+`
 globalThis.stopCalls=0;const originalStop=Music.stop;Music.stop=(...args)=>{if(++globalThis.stopCalls>3)throw new Error('recursive stop');return originalStop(...args);};Music.stop(true);`,c,{timeout:1000});
 ok(c.stopCalls===1,'Music.stop does not recurse through PremiumAudio.stop');
 // Zero is an intentional mute, not a missing setting.
 for(const [file,vars]of [['music.js',['volM','ambV']],['ogaudio.js',['musVol','sfxVol']],['realistic.js',['vol']]]) {
  let src=fs.readFileSync(path.join(root,'src',file),'utf8');const at=src.lastIndexOf('  return {');
  src=src.slice(0,at)+'  globalThis.savedVolumes = ['+vars.join(',')+'];\n'+src.slice(at);
  const vctx=vm.createContext({console:{log:noop,warn:noop,error:noop},navigator:{userAgent:''},localStorage:{getItem:()=> '0'},window:{},document:{addEventListener:noop},setTimeout:noop,clearTimeout:noop,setInterval:noop,clearInterval:noop});
  vm.runInContext(src,vctx);ok(vctx.savedVolumes.every(v=>v===0),'zero volume retained in '+file);
 }
 // A pending fade/crossfade must never pause or replace a newer track.
 timers.clear();now=0;let pauses=0;
 const fakeEl={paused:true,src:'',load:noop,play(){this.paused=false;return Promise.resolve();},pause(){this.paused=true;pauses++;}},param={value:1,cancelScheduledValues:noop,setTargetAtTime:noop,setValueAtTime:noop};
 const octx=vm.createContext({console:{log:noop,warn:noop,error:noop},navigator:{userAgent:''},localStorage:{getItem:()=>null,setItem:noop},window:{},document:{addEventListener:noop},setTimeout:context.setTimeout,clearTimeout:context.clearTimeout,setInterval:noop,clearInterval:noop});
 let osrc=fs.readFileSync(path.join(root,'src/ogaudio.js'),'utf8');const at=osrc.lastIndexOf('  return {');
 osrc=osrc.slice(0,at)+'  globalThis.setup=(a,e,g)=>{ctx=a;musicEl=e;musicGain=g;};globalThis.trackIds=Object.keys(TRACKS);\n'+osrc.slice(at);
 vm.runInContext(osrc+'\nglobalThis.oga=OGAudio;',octx);octx.setup({state:'running',currentTime:0},fakeEl,{gain:param});
 const [one,two]=octx.trackIds;octx.oga.playTrack(one,{crossfade:false});octx.oga.stopMusic(true);octx.oga.playTrack(two,{crossfade:false});await advance(600);
 ok(pauses===0&&!fakeEl.paused,'old fade cannot stop new music');
 octx.oga.playTrack(one,{force:true});octx.oga.stopMusic(false);const stoppedSrc=fakeEl.src;await advance(500);ok(fakeEl.src===stoppedSrc&&fakeEl.paused,'stopped pending crossfade cannot restart music');
 // v5.12: boat radio has distinct files, temporary gain and preserved duck/mute.
 let lastLevel=0;param.setTargetAtTime=v=>lastLevel=v;param.setValueAtTime=v=>lastLevel=v;
 octx.oga.setMusicVol(0.5);octx.oga.playMood('sea');await advance(400);const coastal=fakeEl.src;
 octx.oga.playMood('boat_upbeat');await advance(400);const upbeat=fakeEl.src;
 octx.oga.playMood('midtown');await advance(400);const cityMix=fakeEl.src;
 ok(new Set([coastal,upbeat,cityMix]).size===3,'three boat presets select three different recorded files');
 octx.oga.setSceneBoost(1.4);ok(Math.abs(lastLevel-0.5*1.4*0.38)<1e-8,'boat boost reaches recorded music gain');
 octx.oga.duck(true);ok(Math.abs(lastLevel-0.5*1.4*0.38*0.32)<1e-8,'speech ducks boosted music');
 octx.oga.setSceneBoost(1);ok(Math.abs(lastLevel-0.5*0.38*0.32)<1e-8,'leaving boat restores normal level while ducked');
 octx.oga.setMusicVol(0);ok(lastLevel===0,'muting during narration immediately silences ducked music');
 octx.oga.duck(false);octx.oga.setMusicVol(0);octx.oga.setSceneBoost(1.4);ok(lastLevel===0,'boat boost cannot override a muted master');
 let genericLevel=0,writes=0;
 const gctx=vm.createContext({console:{log:noop},navigator:{userAgent:''},localStorage:{getItem:()=>null,setItem:()=>writes++},window:{},document:{addEventListener:noop},setTimeout:noop,clearTimeout:noop,setInterval:noop,clearInterval:noop});
 let gsrc=fs.readFileSync(path.join(root,'src/music.js'),'utf8');const gi=gsrc.lastIndexOf('  return {');
 gsrc=gsrc.slice(0,gi)+'  globalThis.setupBoost=(a,g)=>{ctx=a;duckG=g;};\n'+gsrc.slice(gi);
 vm.runInContext(gsrc+'\nglobalThis.mix=Music;',gctx);gctx.setupBoost({currentTime:0},{gain:{cancelScheduledValues:noop,setTargetAtTime:v=>genericLevel=v}});
 gctx.mix.setSceneBoost(1.4);ok(genericLevel===1.4,'generative music receives boat gain');gctx.mix.duck(true);ok(Math.abs(genericLevel-1.4*0.32)<1e-8,'generative boost keeps narration ducking');
 gctx.mix.setSceneBoost(1);ok(genericLevel===0.32&&writes===0,'temporary mix resets without rewriting master settings');
 console.log(`PASS: ${checks} audio cancellation/stop regression checks.`);
})().catch(e=>{console.error(e);process.exitCode=1;});
