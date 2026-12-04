from pathlib import Path
import re,json,base64,tempfile,sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
assets={p.stem:'data:image/webp;base64,'+base64.b64encode(p.read_bytes()).decode() for p in (root/'assets').glob('*.webp')}
head=(root/'index.html').read_text().split('<script type="module"')[0].replace('<link rel="stylesheet" href="style.css?v=boss-endurance-31">','<style>'+(root/'style.css').read_text()+'</style>').replace('assets/logo.webp',assets['logo'])
def module(n):return re.sub(r'^import .*?;\n','',(root/n).read_text(),flags=re.M).replace('export ','')
js='const embeddedAssets='+json.dumps(assets)+';\n'+module('engine.mjs')+'\nconst CandyScore=(()=>{'+module('candy-score.mjs')+';return CandyScore})();\nconst {Selection,LightTrail,commitChain,valid,multiplier,sweep}=(()=>{'+module('chain.mjs')+';return {Selection,LightTrail,commitChain,valid,multiplier,sweep}})();\n'+module('survival.mjs')+'\nconst {SurvivalFX}=(()=>{'+module('survival-fx.mjs')+';return {SurvivalFX}})();\n'+'\nconst LightBalance=(()=>{'+module('light-balance.mjs')+';return LightBalance})();\nconst {FeverFX,FeverMusic}=(()=>{'+module('fever-fx.mjs')+';return {FeverFX,FeverMusic}})();\n'+module('boss.mjs')+'\nconst BossFX=(()=>{'+module('boss-fx.mjs')+';return BossFX})();\n'+'\nconst {BGMController}=(()=>{'+module('bgm.mjs')+';return {BGMController}})();\n'+module('game.mjs').replace('i.src=`assets/${n}.webp`;','i.src=embeddedAssets[n];')
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--autoplay-policy=user-gesture-required'])
 for viewport,touch,label in [({'width':390,'height':844},True,'mobile'),({'width':844,'height':390},True,'landscape'),({'width':1280,'height':720},False,'pc')]:
  if len(sys.argv)>1 and label not in sys.argv[1:]:continue
  page=browser.new_page(viewport=viewport,has_touch=touch,is_mobile=touch); errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
  page.set_content(head+'</body></html>');page.evaluate('window.audioSources={};window.audioParts=[]')
  for f in (root/'assets/bgm').glob('*/*.bin'):
   b64=base64.b64encode(f.read_bytes()).decode()
   for i in range(0,len(b64),262144):page.evaluate('s=>{const b=atob(s);window.audioParts.push(Uint8Array.from(b,c=>c.charCodeAt(0)));}',b64[i:i+262144])
   page.evaluate('key=>{window.audioSources[key]=URL.createObjectURL(new Blob(window.audioParts,{type:"audio/mp4"}));window.audioParts=[]}', 'assets/bgm/'+f.parent.name+'/'+f.name)
  page.evaluate('()=>{window.originalFetch=window.fetch;window.fetch=(url,...args)=>window.originalFetch(window.audioSources[url]||url,...args)}');
  page.add_script_tag(content=js+'\nwindow.T={bgm,feverFX,bossFX,get game(){return game},tick};');page.wait_for_selector('#start:enabled');assert page.evaluate('T.bgm.tracks.title.el.paused');assert page.evaluate('T.bgm.tracks.title.el.loop&&T.bgm.tracks.battle.el.loop')
  page.locator('[data-level=demon]').click();page.wait_for_function('T.bgm.tracks.title.ready&&T.bgm.tracks.title.el.currentTime>0.1',timeout=10000);page.evaluate('T.bgm.tracks.title.el.currentTime=T.bgm.tracks.title.el.duration-.12');page.wait_for_function('T.bgm.tracks.title.el.currentTime<2',timeout=10000)
  page.click('#start');page.wait_for_function('T.bgm.tracks.battle.el.currentTime>0.2',timeout=10000);page.wait_for_function('T.bgm.tracks.title.el.paused');pos=page.evaluate('T.bgm.tracks.battle.el.currentTime');page.evaluate("""()=>{const b=T.bgm,t=b.tracks.battle;window.mixCheck={pauses:0,plays:0};t.el.addEventListener('pause',()=>mixCheck.pauses++);t.el.addEventListener('play',()=>mixCheck.plays++);const a=b.ctx.createAnalyser();a.fftSize=1024;t.gain.connect(a);window.measureBattle=()=>{const data=new Float32Array(a.fftSize);a.getFloatTimeDomainData(data);return Math.sqrt(data.reduce((s,v)=>s+v*v,0)/data.length)}}""");page.wait_for_timeout(200);before=page.evaluate('measureBattle()');page.evaluate('T.game.startFever();T.tick(performance.now())');assert page.evaluate('!T.bgm.tracks.battle.el.paused&&T.feverFX.music.bus!==null&&T.bgm.mode==="battle"');samples=[]
  for _ in range(6):
   page.wait_for_timeout(700);samples.append(page.evaluate('({pos:T.bgm.tracks.battle.el.currentTime,rms:measureBattle(),paused:T.bgm.tracks.battle.el.paused,fever:!!T.feverFX.music.bus,target:T.bgm.tracks.battle.target})'))
  assert all(not r['paused'] and r['fever'] and abs(r['target']-.52)<.001 for r in samples),samples;assert sum(r['rms']>.0001 for r in samples)>=5,samples;assert samples[-1]['pos']>pos+3,samples
  page.wait_for_function('!T.game.feverActive',timeout=12000);assert page.evaluate('!T.bgm.tracks.battle.el.paused&&T.feverFX.music.bus===null&&T.bgm.mode==="battle"');assert page.evaluate('mixCheck.pauses===0&&mixCheck.plays===0');assert page.evaluate('T.bgm.tracks.battle.el.currentTime')>samples[-1]['pos'];print(label,'8s full fever, battle RMS',round(before,5),[round(r['rms'],5) for r in samples],flush=True)
  page.click('#quit');page.locator('#confirm [data-audio=muted]').check();assert page.evaluate('T.bgm.settings.muted');page.click('#leave');page.wait_for_function('!T.bgm.tracks.title.el.paused');page.locator('#menu [data-audio=muted]').uncheck();page.locator('[data-mode=boss]').click();page.click('#start');page.wait_for_function('!T.bgm.tracks.battle.el.paused');assert page.evaluate('T.bossFX.music.bus===null');assert not errors,errors;print(label,'PASS',round(pos,3),flush=True);page.close()
 browser.close()
