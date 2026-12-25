const fs=require('fs'),vm=require('vm'),assert=require('assert/strict');let checks=0;const ok=(x,m)=>{assert.ok(x,m);checks++;};
const source=fs.readFileSync('src/realvoices.js','utf8');
function boot(src=source){const c=vm.createContext({localStorage:{getItem:()=>null},navigator:{userAgent:''}});vm.runInContext(src+'\nglobalThis.rv=RealVoices;',c);return c.rv;}
const rv=boot(),data=JSON.parse(fs.readFileSync('data/chapters.json'));
for(const [id,scene]of Object.entries(data.scenes))for(const node of scene.nodes||[])for(const l of node.lines||[]){ok(Object.hasOwn(l,'voiceFile')&&l.voiceFile===null,'unaudited line explicitly uses TTS '+id);ok(rv.findRealFile(l.text,l.speaker,l.voiceFile)===null,'no false recording '+id);}
for(const word of ['precinct','for Salena','two hundred liars','chapter four','my court'])ok(rv.findRealFile(word,'glasses')===null,'keywords cannot select clips');
const fixture=source.replace('Object.freeze({});',`Object.freeze({'audio/real/narrator_ch4.mp3':{text:'Audited complete caption.',speaker:'narrator'}});`),f=boot(fixture),file='audio/real/narrator_ch4.mp3';
ok(f.findRealFile('Audited complete caption.','narrator',file)===file,'explicit verified exact caption accepted');
ok(f.findRealFile('Audited complete caption. Extra words.','narrator',file)===null,'partial caption denied');ok(f.findRealFile('Audited complete caption.','glasses',file)===null,'wrong speaker denied');ok(f.findRealFile('Audited complete caption.','narrator')===null,'missing explicit reference denied');ok(f.findRealFile('Audited complete caption.','narrator','https://example.com/a.mp3')===null,'arbitrary path denied');
const legacy=JSON.parse(JSON.stringify(data));for(const s of Object.values(legacy.scenes))for(const n of s.nodes||[])for(const l of n.lines||[])delete l.voiceFile;
const cp=require('child_process');const old=JSON.parse(cp.execSync('git show HEAD:data/chapters.json'));ok(JSON.stringify(legacy)===JSON.stringify(old),'all dialogue and gameplay data unchanged');
const solo=fs.readFileSync('standalone.html','utf8');for(const name of ['realvoices','tts','game']){const marker='/* === src/'+name+'.js === */\n';const start=solo.indexOf(marker)+marker.length;ok(solo.slice(start,solo.indexOf('</script>',start)).trim()===fs.readFileSync('src/'+name+'.js','utf8').trim(),'standalone parity '+name);}
console.log('PASS: '+checks+' explicit recording mapping and caption-safety checks.');
