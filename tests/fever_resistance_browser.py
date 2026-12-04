from pathlib import Path
import re,json,base64,tempfile,sys
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
assets={p.stem:'data:image/webp;base64,'+base64.b64encode(p.read_bytes()).decode() for p in (root/'assets').glob('*.webp')}
head=(root/'index.html').read_text().split('<script type="module"')[0].replace('<link rel="stylesheet" href="style.css?v=boss-endurance-31">','<style>'+(root/'style.css').read_text()+'</style>').replace('assets/logo.webp',assets['logo'])
def module(n):return re.sub(r'^import .*?;\n','',(root/n).read_text(),flags=re.M).replace('export ','')
js='const embeddedAssets='+json.dumps(assets)+';\n'+module('engine.mjs')+'\nconst CandyScore=(()=>{'+module('candy-score.mjs')+';return CandyScore})();\nconst {Selection,LightTrail,commitChain,valid,multiplier,sweep}=(()=>{'+module('chain.mjs')+';return {Selection,LightTrail,commitChain,valid,multiplier,sweep}})();\n'+module('survival.mjs')+'\nconst {SurvivalFX}=(()=>{'+module('survival-fx.mjs')+';return {SurvivalFX}})();\n'+'\nconst LightBalance=(()=>{'+module('light-balance.mjs')+';return LightBalance})();\nconst {FeverFX,FeverMusic}=(()=>{'+module('fever-fx.mjs')+';return {FeverFX,FeverMusic}})();\n'+module('boss.mjs')+'\nconst {BossFX,RESULT_DURATION}=(()=>{'+module('boss-fx.mjs')+';return {BossFX,RESULT_DURATION}})();\n'+'\nconst {BGMController}=(()=>{'+module('bgm.mjs')+';return {BGMController}})();\n'+module('game.mjs').replace('i.src=`assets/${n}.webp`;','i.src=embeddedAssets[n];')
js+='''\nwindow.T={get game(){return game},get cells(){return cells},get gesture(){return gesture},light,candy,survivalFX,feverFX,bossFX,tick,seed(kinds){game.holes.forEach(h=>h.entity=null);game.projectiles=[];const n=game.now;game.nextSpawn=game.cfg.duration*1000;game.lastHealAt=n;if(game.boss){game.phaseAt=Infinity;game.jobs=[];}kinds.forEach((kind,hole)=>{game.holes[hole].entity={id:game.nextId++,hole,kind,born:n-300,attackAt:kind==='mouse'?n+4000:Infinity,leaveAt:n+5000,endAt:n+5180,attacked:false,hitAt:null};});return kinds.map((kind,hole)=>{const p=cells[hole];return {x:p.x,y:p.y-p.width*.23}});}};'''
html=head+'<script>'+js+'</script></body></html>'
output=root/'screens';output.mkdir(exist_ok=True)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for viewport,touch,label in [({'width':390,'height':844},True,'mobile'),({'width':844,'height':390},True,'landscape'),({'width':1280,'height':720},False,'pc')]:
  if len(sys.argv)>1 and label not in sys.argv[1:]:continue
  page=browser.new_page(viewport=viewport,has_touch=touch,is_mobile=touch,device_scale_factor=1);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html);page.wait_for_selector('#start:enabled',timeout=15000)
  def tap(pt):
   if touch:page.touchscreen.tap(pt['x'],pt['y'])
   else:page.mouse.click(pt['x'],pt['y'])
  def start(level,mode):
   page.locator('[data-mode='+mode+']').click();page.locator('[data-level='+level+']').click();page.click('#start');page.wait_for_timeout(50)
  for mode,level,duration,mul in [('boss','beginner',5100,.7),('boss','normal',4250,.6),('boss','hard',3400,.5),('boss','demon',2550,.4),('normal','demon',6800,1)]:
   start(level,mode);page.evaluate('cancelAnimationFrame(frame)');assert page.evaluate('T.game.cfg.duration')==(180 if mode=='boss' else 60)
   page.evaluate('T.game.charge(2);refreshHud()');assert abs(page.evaluate('T.game.feverGauge')-8*mul)<1e-8
   page.evaluate('T.game.startFever();T.tick(performance.now())');assert page.evaluate('T.game.feverUntil-T.game.feverStarted')==duration
   assert page.evaluate('T.feverFX.music.bus!==null&&bgm.mode==="battle"')
   page.evaluate('()=>{game.advance(game.feverStarted+(game.feverUntil-game.feverStarted)/2);refreshHud();start=performance.now()-game.now}')
   assert abs(page.locator('#feverFill').evaluate('e=>parseFloat(e.style.width)')-50)<.01
   pts=page.evaluate('T.seed(["mouse","mouse"])');before=page.evaluate('T.game.score');tap(pts[0]);assert page.evaluate('T.game.score')==before+300
   page.evaluate('()=>{game.advance(game.feverUntil);start=performance.now()-game.now;tick(performance.now())}')
   assert page.evaluate('!T.game.feverActive&&T.feverFX.music.bus===null&&bgm.mode==="battle"');assert page.evaluate('T.game.lastFeverScore')==300
   assert page.locator('#feverFill').evaluate('e=>parseFloat(e.style.width)')==0
   if mode=='boss':assert page.evaluate('T.game.phaseName')=='warning'
   pts=page.evaluate('T.seed(["mouse","mouse"])');tap(pts[1]);assert page.evaluate('T.game.score')==before+400
   page.click('#quit');page.click('#leave');assert page.evaluate('T.game===null')
  assert not errors,errors;print('PASS',label,flush=True);page.close()
 browser.close()
