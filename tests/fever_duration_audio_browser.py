from pathlib import Path
import re,json,base64,tempfile,sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
assets={p.stem:'data:image/webp;base64,'+base64.b64encode(p.read_bytes()).decode() for p in (root/'assets').glob('*.webp')}
head=(root/'index.html').read_text().split('<script type="module"')[0].replace('<link rel="stylesheet" href="style.css?v=boss-endurance-31">','<style>'+(root/'style.css').read_text()+'</style>').replace('assets/logo.webp',assets['logo'])
def module(n):return re.sub(r'^import .*?;\n','',(root/n).read_text(),flags=re.M).replace('export ','')
js='const embeddedAssets='+json.dumps(assets)+';\n'+module('engine.mjs')+'\nconst CandyScore=(()=>{'+module('candy-score.mjs')+';return CandyScore})();\nconst {Selection,LightTrail,commitChain,valid,multiplier,sweep}=(()=>{'+module('chain.mjs')+';return {Selection,LightTrail,commitChain,valid,multiplier,sweep}})();\n'+module('survival.mjs')+'\nconst {SurvivalFX}=(()=>{'+module('survival-fx.mjs')+';return {SurvivalFX}})();\n'+'\nconst LightBalance=(()=>{'+module('light-balance.mjs')+';return LightBalance})();\nconst {FeverFX,FeverMusic}=(()=>{'+module('fever-fx.mjs')+';return {FeverFX,FeverMusic}})();\n'+module('boss.mjs')+'\nconst {BossFX,RESULT_DURATION}=(()=>{'+module('boss-fx.mjs')+';return {BossFX,RESULT_DURATION}})();\n'+'\nconst {BGMController}=(()=>{'+module('bgm.mjs')+';return {BGMController}})();\n'+module('game.mjs').replace('i.src=`assets/${n}.webp`;','i.src=embeddedAssets[n];')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--autoplay-policy=user-gesture-required'])
 page=browser.new_page(viewport={'width':1280,'height':720});errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
 page.set_content(head+'</body></html>');page.evaluate('window.audioSources={};window.audioParts=[]')
 for f in (root/'assets/bgm').glob('*/*.bin'):
  b64=base64.b64encode(f.read_bytes()).decode()
  for i in range(0,len(b64),262144):page.evaluate('s=>{const b=atob(s);window.audioParts.push(Uint8Array.from(b,c=>c.charCodeAt(0)));}',b64[i:i+262144])
  page.evaluate('key=>{window.audioSources[key]=URL.createObjectURL(new Blob(window.audioParts,{type:"audio/mp4"}));window.audioParts=[]}', 'assets/bgm/'+f.parent.name+'/'+f.name)
 page.evaluate('()=>{window.originalFetch=window.fetch;window.fetch=(url,...args)=>window.originalFetch(window.audioSources[url]||url,...args)}');page.add_script_tag(content=js+'\nwindow.T={get game(){return game},bgm,feverFX,light,tick};');page.wait_for_selector('#start:enabled')
 for mode,ms in [('normal',6800),('boss',2550)]:
  page.locator(f'[data-mode={mode}]').click();page.locator('[data-level=demon]').click();page.click('#start')
  page.wait_for_function('T.bgm.tracks.battle.ready&&!T.bgm.tracks.battle.el.paused&&T.bgm.tracks.battle.el.currentTime>.1',timeout=15000)
  page.evaluate('''()=>{const t=T.bgm.tracks.battle;window.check={pause:0,play:0};t.el.addEventListener('pause',()=>check.pause++);t.el.addEventListener('play',()=>check.play++);const a=T.bgm.ctx.createAnalyser();a.fftSize=1024;t.gain.connect(a);window.rms=()=>{const d=new Float32Array(a.fftSize);a.getFloatTimeDomainData(d);return Math.sqrt(d.reduce((s,v)=>s+v*v,0)/d.length)};const g=T.game;g.startFever();T.tick(performance.now());window.feverWall=performance.now();window.feverDeadline=g.feverUntil;window.initialAudio=t.el.currentTime;}''')
  assert page.evaluate('T.feverFX.active&&T.feverFX.music.bus!==null&&T.bgm.mode==="battle"')
  assert page.evaluate('T.game.feverUntil-T.game.feverStarted')==ms
  page.wait_for_timeout(ms//2);assert page.evaluate('T.game.feverActive&&T.feverFX.active&&!T.bgm.tracks.battle.el.paused');sample=page.evaluate('rms()')
  page.wait_for_function('!T.game.feverActive',timeout=ms+5000)
  state=page.evaluate('''()=>({elapsed:performance.now()-feverWall,delta:T.game.now-feverDeadline,active:T.feverFX.active,bus:T.feverFX.music.bus===null,score:T.game.lastFeverScore,mode:T.bgm.mode,playing:!T.bgm.tracks.battle.el.paused,position:T.bgm.tracks.battle.el.currentTime-initialAudio,width:parseFloat(document.querySelector('#feverFill').style.width),text:document.querySelector('#feverValue').textContent,total:!!T.feverFX.totalBurst,pause:check.pause,play:check.play,strength:T.feverFX.strength})''')
  assert ms-200<=state['elapsed']<=ms+600,state
  assert state['delta']<600 and not state['active'] and state['bus'] and state['mode']=='battle' and state['playing'] and state['position']>ms/1000-.3 and state['width']==0 and state['text']=='0%' and state['total'] and state['pause']==state['play']==0 and state['strength']==1,state
  assert sample>.0001,sample
  print('PASS',mode,ms,state,'RMS',sample,flush=True)
  page.click('#quit');page.click('#leave');page.wait_for_selector('#menu:visible')
 assert not errors,errors
 browser.close()
