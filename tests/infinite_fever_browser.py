from pathlib import Path
import re,json,base64,tempfile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
assets={p.stem:'data:image/webp;base64,'+base64.b64encode(p.read_bytes()).decode() for p in (root/'assets').glob('*.webp')}
head=(root/'index.html').read_text().split('<script type="module"')[0].replace('<link rel="stylesheet" href="style.css">','<style>'+(root/'style.css').read_text()+'</style>').replace('assets/logo.webp',assets['logo'])
def module(n):return re.sub(r'^import .*?;\n','',(root/n).read_text(),flags=re.M).replace('export ','')
js='const embeddedAssets='+json.dumps(assets)+';\n'+module('engine.mjs')+'\nconst CandyScore=(()=>{'+module('candy-score.mjs')+';return CandyScore})();\nconst {Selection,LightTrail,commitChain,valid,multiplier,sweep}=(()=>{'+module('chain.mjs')+';return {Selection,LightTrail,commitChain,valid,multiplier,sweep}})();\n'+module('survival.mjs')+'\nconst {SurvivalFX}=(()=>{'+module('survival-fx.mjs')+';return {SurvivalFX}})();\n'+'\nconst LightBalance=(()=>{'+module('light-balance.mjs')+';return LightBalance})();\nconst {FeverFX,FeverMusic}=(()=>{'+module('fever-fx.mjs')+';return {FeverFX,FeverMusic}})();\n'+module('boss.mjs')+'\nconst BossFX=(()=>{'+module('boss-fx.mjs')+';return BossFX})();\n'+module('game.mjs').replace('i.src=`assets/${n}.webp`;','i.src=embeddedAssets[n];')
js+='''\nwindow.T={get game(){return game},get cells(){return cells},get gesture(){return gesture},light,candy,survivalFX,feverFX,tick,seed(kinds){game.holes.forEach(h=>h.entity=null);game.projectiles=[];const n=game.now;game.nextSpawn=game.cfg.duration*1000;game.lastHealAt=n;kinds.forEach((kind,hole)=>{game.holes[hole].entity={id:game.nextId++,hole,kind,born:n-300,attackAt:kind==='mouse'?n+4000:Infinity,leaveAt:n+5000,endAt:n+5180,attacked:false,hitAt:null};});return kinds.map((kind,hole)=>{const p=cells[hole];return {x:p.x,y:p.y-p.width*.23}});}};'''
html=head+'<script>'+js+'</script></body></html>'
output=root/'screens';output.mkdir(exist_ok=True)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for viewport,touch,label in [({'width':390,'height':844},True,'mobile'),({'width':844,'height':390},True,'landscape'),({'width':1280,'height':720},False,'pc')]:
  page=browser.new_page(viewport=viewport,has_touch=touch,is_mobile=touch,device_scale_factor=1);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html);page.wait_for_selector('#start:enabled',timeout=12000)
  def start():
   page.locator('[data-level=demon]').click();page.click('#start');page.wait_for_timeout(40)
  def seed(kinds):return page.evaluate('(k)=>T.seed(k)',kinds)
  def gesture(pts,release=True):
   if touch:
    cd=page.context.new_cdp_session(page);cd.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[pts[0]]})
    for v in pts[1:]:cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[v]})
    if release:cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    return cd
   page.mouse.move(**pts[0]);page.mouse.down()
   for v in pts[1:]:page.mouse.move(**v)
   if release:page.mouse.up()
  # First, verify release-only normal chain and natural fever trigger.
  start();page.evaluate('T.game.feverGauge=92;T.game.hp=55;T.game.rng=()=>.5');pts=seed(['mouse','mouse','trap','heal','mouse']);handle=gesture(pts[:2],False);assert page.evaluate('T.game.score')==0
  def move(pt,cd):
   if touch:cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[pt]})
   else:page.mouse.move(**pt)
  def up(cd):
   if touch:cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
   else:page.mouse.up()
  up(handle);assert page.evaluate('T.game.feverActive');assert page.evaluate('T.game.score')==300
  page.wait_for_timeout(420);assert page.evaluate('T.game.holes.every(h=>h.entity&&["mouse","gold"].includes(h.entity.kind))')
  # Fixture stabilizes a row for exact sweep and high-density draw; the rest remains natural.
  pts=page.evaluate("""()=>{for(const p of T.cells.slice(90,100)){const e=T.game.holes[p.id].entity;e.born=T.game.now-300;e.leaveAt=T.game.now+2200;e.endAt=e.leaveAt+180;}return T.cells.slice(90,100).map(p=>({x:p.x,y:p.y-p.width*.23}));}""")
  base=page.evaluate('T.game.score');cd=gesture([pts[0]],False);assert page.evaluate('T.game.score')==base+300;move(pts[4],cd);assert page.evaluate('T.game.feverHitTotal')>=5
  current=page.evaluate('T.game.score');move(pts[4],cd);assert page.evaluate('T.game.score')==current
  page.screenshot(path=str(output/(label+'_infinite.png')));up(cd);assert page.evaluate('T.game.score')==current
  # Natural refill: wait for a new visible individual in the same hole.
  old=page.evaluate('T.game.holes[90].entity?.id');page.wait_for_function('(old)=>{const e=T.game.holes[90].entity;return e&&e.id!==old&&T.game.visibility(e)>.8}',arg=old,timeout=1500)
  before=page.evaluate('T.game.feverHitTotal');cd=gesture([pts[0]],False);assert page.evaluate('T.game.feverHitTotal')>before;up(cd)
  # Stabilize a second row independently for the milestone/held-end case.
  pts2=page.evaluate("""()=>{for(const p of T.cells.slice(80,90)){const e=T.game.holes[p.id].entity;if(e&&e.hitAt===null){e.born=T.game.now-300;e.leaveAt=T.game.now+1800;e.endAt=e.leaveAt+180;}}return T.cells.slice(80,90).map(p=>({x:p.x,y:p.y-p.width*.23}));}""")
  cd=gesture([pts2[0]],False);move(pts2[-1],cd);assert page.evaluate('T.game.feverHitTotal')>=10,(label,page.evaluate('T.game.feverHitTotal'))
  assert page.evaluate('T.candy.tracks.every(f=>f.opacity===1)');assert page.evaluate('T.feverFX.chainBanners.length===0'); assert page.evaluate('T.game.feverSessionScore===T.game.score-300')
  # Keep pointer held across end. No further score on release; new motion uses normal locks.
  page.wait_for_function('!T.game.feverActive',timeout=14000);assert page.evaluate('T.gesture&&!T.gesture.fever');assert page.evaluate('T.feverFX.music.bus===null');assert page.evaluate('T.game.lastFeverTotal')>=10;assert page.evaluate('T.game.lastFeverScore===T.game.score-300');assert page.evaluate('T.feverFX.totalBurst?.score===T.game.lastFeverScore');page.screenshot(path=str(output/(label+'_total222.png')))
  last=page.evaluate('T.game.score');assert page.evaluate('T.game.hp')==55
  # Continue the same held finger in normal mode. Seed visible mice for repeatability.
  normal=seed(['mouse','mouse']);move(normal[0],cd);move(normal[1],cd);page.wait_for_function('T.gesture.refs.size>=2',timeout=1500);assert page.evaluate('T.game.score')==last;up(cd);assert page.evaluate('T.game.score')==last+300;page.wait_for_timeout(850);assert page.evaluate('T.feverFX.totalBurst===null');assert not errors,errors
  page.evaluate('T.game.advance(60000);T.tick(performance.now())');assert page.locator('#results').is_visible();page.click('#retry');assert page.evaluate('T.game.feverHitTotal===0&&T.game.lastFeverTotal===0&&T.game.lastFeverScore===0&&T.feverFX.totalBurst===null');assert not errors,errors;print('PASS',label,flush=True);page.close()
 browser.close()
