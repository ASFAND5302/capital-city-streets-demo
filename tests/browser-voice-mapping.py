"""A1: inspect full-caption TTS routing, not acoustic/listening certification."""
import asyncio,sys
from playwright.async_api import async_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8080/index.html'
SCENES='c4_marina glasses_boot livingroom jingle_door musicbox_beat crew_meet police_chase dan_clue c3_end c4_open evidence_room c4_end gala_preparation c5_open gala_quartet end_execution epilogue_harbor the_end scout ch2_drive southside_arrive harbor_meet ledger_call priest_gate c3_open c3_ambush sera_meet h5 court_ambush gate_quiet gala1'.split()
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(args=['--no-sandbox','--disable-webgl']);p=await b.new_page();errors=[];clips=[];checks=0
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('request',lambda r:clips.append(r.url) if '/audio/real/' in r.url else None)
  await p.add_init_script("localStorage.setItem('ccs-realvoices','1');localStorage.setItem('ccs-tts','1');localStorage.setItem('ccs-musvol','0');localStorage.setItem('ccs-ambvol','0')")
  await p.goto(URL);await p.wait_for_function('typeof Game!=="undefined"&&Game.story()')
  await p.evaluate('''()=>{document.getElementById('splash')?.classList.add('gone');for(const obj of [Music,BlindMusic,PremiumAudio,OGAudio,Realistic,SFX])for(const k of Object.keys(obj))if(typeof obj[k]==='function'&&!['isEnabled','setEnabled'].includes(k))obj[k]=()=>{};window.spoken=[];TTS.speak=async(text,profile)=>{window.spoken.push({text,speaker:profile?._charId,voiceFile:profile?._voiceFile});};}''')
  for sid in SCENES:
   await p.evaluate('sid=>{window.spoken=[];Game.play(sid);}',sid);await p.wait_for_function('!Game.isSpeaking()')
   result=await p.evaluate('sid=>({expected:Game.story().scenes[sid].nodes[0].lines.filter(l=>!l.condition||Economy.test(l.condition)).map(l=>({text:l.text,speaker:l.speaker})),actual:window.spoken.filter(l=>l.speaker)})',sid)
   actual=[{'text':l['text'],'speaker':l['speaker']} for l in result['actual']]
   assert actual==result['expected'],(sid,actual,result['expected']);checks+=1
   assert all(l.get('voiceFile') is None for l in result['actual']);checks+=1
  assert not clips,clips;checks+=1
  assert not errors,errors;checks+=1
  print({'checks':checks,'affected_scenes':len(SCENES),'recorded_requests':len(clips),'errors':errors,'url':URL});await b.close()
asyncio.run(main())
