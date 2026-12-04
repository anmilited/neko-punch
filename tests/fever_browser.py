from pathlib import Path
import re,json,base64,tempfile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
assets={p.stem:'data:image/webp;base64,'+base64.b64encode(p.read_bytes()).decode() for p in (root/'assets').glob('*.webp')}
head=(root/'index.html').read_text().split('<script type="module"')[0].replace('<link rel="stylesheet" href="style.css">','<style>'+(root/'style.css').read_text()+'</style>').replace('assets/logo.webp',assets['logo'])
def module(n):return re.sub(r'^import .*?;\n','',(root/n).read_text(),flags=re.M).replace('export ','')
js='const embeddedAssets='+json.dumps(assets)+';\n'+module('engine.mjs')+'\nconst CandyScore=(()=>{'+module('candy-score.mjs')+';return CandyScore})();\nconst {Selection,LightTrail,commitChain,valid,multiplier,sweep}=(()=>{'+module('chain.mjs')+';return {Selection,LightTrail,commitChain,valid,multiplier,sweep}})();\n'+module('survival.mjs')+'\nconst {SurvivalFX}=(()=>{'+module('survival-fx.mjs')+';return {SurvivalFX}})();\n'+'\nconst {FeverFX}=(()=>{'+module('fever-fx.mjs')+';return {FeverFX}})();\n'+module('game.mjs').replace('i.src=`assets/${n}.webp`;','i.src=embeddedAssets[n];')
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
  start();page.evaluate('T.game.feverGauge=92;T.game.hp=55;T.game.rng=()=>.5');pts=seed(['mouse','mouse','trap','heal','mouse']);gesture(pts[:2]);assert page.evaluate('T.game.feverActive'),label;assert page.evaluate('T.game.score')==300;assert page.evaluate('T.game.hp')==55;page.wait_for_timeout(430);assert page.evaluate('T.game.holes.every(h=>h.entity&&["mouse","gold"].includes(h.entity.kind))');assert page.evaluate('T.feverFX.active')
  pt=page.evaluate('(()=>{const p=T.cells[99];return {x:p.x,y:p.y-p.width*.23}})()');old=page.evaluate('T.game.holes[99].entity.id');score=page.evaluate('T.game.score');gesture([pt]);assert page.evaluate('T.game.score')==score+300,(label,score,page.evaluate('T.game.score'));page.wait_for_function('(old)=>T.game.holes[99].entity&&T.game.holes[99].entity.id!==old',arg=old,timeout=1500);page.wait_for_timeout(160)
  # Actual multi-target drag through a live row, with the glow and queued effects still running.
  pts=page.evaluate('''()=>{for(const p of T.cells.slice(90,95)){const e=T.game.holes[p.id].entity;if(e){e.born=T.game.now-300;e.leaveAt=T.game.now+2500;e.endAt=e.leaveAt+180;}}return T.cells.slice(90,95).map(p=>({x:p.x,y:p.y-p.width*.23}));}''');score=page.evaluate('T.game.score');gesture([pts[0],pts[-1]]);assert page.evaluate('T.game.score')>=score+900,(label,score,page.evaluate('T.game.score'));page.screenshot(path=str(output/(label+'_burst.png')))
  page.wait_for_function('!T.game.feverActive',timeout=14000);assert not page.evaluate('T.game.feverActive');assert not page.evaluate('T.feverFX.active');assert page.evaluate('T.game.hp')==55;assert page.evaluate('T.feverFX.music.bus===null');page.evaluate('T.game.advance(60000);T.tick(performance.now())');assert page.locator('#results').is_visible();page.click('#retry');assert page.evaluate('T.game.feverGauge')==0;assert not page.evaluate('T.game.feverActive');assert not errors,errors;print('PASS',label,flush=True);page.close()
 browser.close()
