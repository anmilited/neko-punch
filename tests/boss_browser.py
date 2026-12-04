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
  for level in ['beginner','normal','hard','demon']:
   start(level,'boss');assert page.evaluate('T.game.cfg.duration')==180;assert page.locator('#bossTrack').is_visible();hp=page.evaluate('T.game.bossHp');tap({'x':viewport['width']/2,'y':viewport['height']*.23});assert page.evaluate('T.game.bossHp')==hp
   pts=page.evaluate('T.seed(["mouse","mouse"])');tap(pts[0]);assert page.evaluate('T.game.bossHp')==hp-10;assert page.evaluate('T.game.score')==100
   assert page.locator('#bossRail').get_attribute('data-stage')=='3';assert page.locator('#bossTrack .bossrail').count()==1
   page.evaluate('T.game.bossHp=T.game.boss.hp*2/3+5');tap(page.evaluate('T.seed(["mouse","mouse"])')[0]);assert page.locator('#bossRail').get_attribute('data-stage')=='2';assert page.evaluate('Number.parseFloat(document.querySelector("#bossGhost").style.width)>=Number.parseFloat(document.querySelector("#bossFill").style.width)');assert page.evaluate('Number.isFinite(T.bossFX.breakAt)')
   if level=='hard':page.screenshot(path=str(output/(label+'_endurance_red.png')))
   page.evaluate('T.game.bossHp=T.game.boss.hp/3+5');pts=page.evaluate('T.seed(["mouse","mouse"])');tap(pts[0]);assert page.locator('#bossRail').get_attribute('data-stage')=='1';assert page.evaluate('!T.game.berserk')
   page.evaluate('T.game.bossHp=T.game.boss.hp*.3+5');pts=page.evaluate('T.seed(["mouse","mouse"])');tap(pts[0]);assert page.evaluate('T.game.berserk');assert '247, 186, 57' in page.locator('#bossFill').evaluate('(el)=>getComputedStyle(el).backgroundImage')
   if level=='hard':page.screenshot(path=str(output/(label+'_endurance_gold.png')))
   page.evaluate('T.game.bossHp=1');tap(pts[1]);page.wait_for_selector('#results:visible');assert page.locator('#endReason').inner_text()=='BOSS CLEAR!!';assert page.evaluate('T.bossFX.music.bus===null');assert 'MAX' in page.locator('#summary').inner_text();page.click('#retry');assert page.evaluate('T.game.bossHp')==hp;page.evaluate('T.game.damage(100,"impact");T.tick(performance.now())');page.wait_for_selector('#results:visible');assert 'GAME OVER' in page.locator('#endReason').inner_text();page.click('#back')
  start('beginner','boss');page.evaluate('T.game.advance(1450);T.tick(performance.now())');assert page.evaluate('T.game.phaseName')=='obstacle';page.screenshot(path=str(output/(label+'_boss_obstacle.png')))
  page.evaluate('T.game.startFever();T.tick(performance.now());T.game.advance(T.game.now+500);T.tick(performance.now())');assert page.evaluate('T.game.phaseName')=='fever';assert page.evaluate('T.bossFX.music.bus===null');assert page.evaluate('T.feverFX.music.bus!==null');pts=page.evaluate('T.seed(["mouse","mouse","mouse"])');before=page.evaluate('T.game.score');hp=page.evaluate('T.game.bossHp');tap(pts[0]);assert page.evaluate('T.game.score')==before+300;assert page.evaluate('T.game.bossHp')==hp-3
  page.evaluate('T.game.bossHp=1');tap(pts[1]);page.wait_for_selector('#results:visible');assert page.evaluate('T.game.lastFeverScore')==600;assert page.evaluate('T.game.lastFeverTotal')==2;assert page.evaluate('T.feverFX.music.bus===null');page.click('#back')
  start('normal','normal');assert page.evaluate('T.game.cfg.duration')==60;assert not page.locator('#bossTrack').is_visible();pts=page.evaluate('T.seed(["mouse","mouse"])');tap(pts[0]);assert page.evaluate('T.game.score')==100;assert not errors,errors;print('PASS',label,flush=True);page.close()
 browser.close()
