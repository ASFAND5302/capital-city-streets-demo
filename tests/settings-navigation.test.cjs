// Execute the production menu key listener against focused button/range doubles.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('src/mainmenu.js','utf8'),start=src.indexOf("    document.addEventListener('keydown', e => {"),end=src.indexOf('    // Settings controls',start);
assert.ok(start>=0&&end>start);let handler,checks=0;const ok=(v,m)=>{assert.ok(v,m);checks++;};
const c={pendingReset:null,launching:false,layer:()=>({hidden:false}),visiblePanel:()=>({id:'settings-panel'}),focusables:()=>els,document:{activeElement:null,addEventListener:(k,f)=>handler=f},doAction:()=>{}};
const els=Array.from({length:16},(_,i)=>({id:i,type:[2,3,4,7,8,11,13].includes(i)?'range':'button',value:100,focus(){c.document.activeElement=this;}}));
vm.runInNewContext(src.slice(start,end),c);
for(let i=0;i<els.length;i++)for(const key of ['ArrowUp','ArrowDown','w','s']){
 c.document.activeElement=els[i];let prevented=false;handler({key,preventDefault:()=>prevented=true});
 const target=(i+(['ArrowDown','s'].includes(key)?1:-1)+els.length)%els.length;
 ok(c.document.activeElement===els[target],key+' moves from control '+i);ok(prevented,key+' suppresses native range mutation');ok(els.every(e=>e.value===100),'focus navigation never changes values');
}
for(const el of els.filter(e=>e.type==='range'))for(const key of ['ArrowLeft','ArrowRight','Home','End','Tab']){
 c.document.activeElement=el;let prevented=false;handler({key,preventDefault:()=>prevented=true});ok(!prevented&&c.document.activeElement===el,'native adjustment/tab preserved '+key);
}
console.log('PASS: '+checks+' settings keyboard navigation checks.');
