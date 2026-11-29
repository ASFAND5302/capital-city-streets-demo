"""Real Chromium media graph checks; local server required. Not a listening test."""
import asyncio
from playwright.async_api import async_playwright
async def main():
 async with async_playwright() as pw:
  b=await pw.chromium.launch(args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
  p=await b.new_page();await p.goto('http://127.0.0.1:8080/docs/')
  # Isolate the actual mixer from the story's other audio engines.
  await p.set_content('<base href="http://127.0.0.1:8080/"><button>Test audio</button>');await p.click('button')
  await p.evaluate('''window.targets=[];const original=AudioParam.prototype.setTargetAtTime;AudioParam.prototype.setTargetAtTime=function(v,...args){targets.push(v);return original.call(this,v,...args)};void 0''')
  await p.add_script_tag(url='http://127.0.0.1:8080/src/ogaudio.js')
  await p.evaluate("OGAudio.playAmbient('city');OGAudio.setSFXVol(0)")
  assert await p.evaluate('targets.at(-1)===0'),'live ambient mute gain'
  await p.evaluate('OGAudio.setSFXVol(.4);OGAudio.duck(true)')
  assert await p.evaluate('Math.abs(targets.at(-1)-.036)<1e-8'),'live ducked ambience'
  await p.evaluate("OGAudio.duck(false);OGAudio.stopAmbient(true);OGAudio.playAmbient('rain')")
  await p.wait_for_timeout(900)
  assert await p.evaluate("[...document.querySelectorAll('audio')].some(e=>!e.paused)"),'replacement survives stale fade in real media element'
  await p.evaluate("OGAudio.stopAmbient(true);OGAudio.playAmbient('rain')")
  await p.wait_for_timeout(900)
  assert await p.evaluate("[...document.querySelectorAll('audio')].some(e=>!e.paused)"),'same ambience restarts during fade'
  await p.evaluate('OGAudio.stopAmbient(false)');await b.close()
  print('PASS: 4 real-browser audio graph/media checks (not subjective listening).')
asyncio.run(main())
