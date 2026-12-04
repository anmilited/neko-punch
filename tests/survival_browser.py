from pathlib import Path
import re,json,base64,tempfile
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
assets={p.stem:'data:image/webp;base64,'+base64.b64encode(p.read_bytes()).decode() for p in (root/'assets').glob('*.webp')}
head=(root/'index.html').read_text().split('<script type="module"')[0].replace('<link rel="stylesheet" href="style.css">','<style>'+(root/'style.css').read_text()+'</style>').replace('assets/logo.webp',assets['logo'])
def module(n):return re.sub(r'^import .*?;\n','',(root/n).read_text(),flags=re.M).replace('export ','')
js='const embeddedAssets='+json.dumps(assets)+';\n'+module('engine.mjs')+'\nconst CandyScore=(()=>{'+module('candy-score.mjs')+';return CandyScore})();\nconst {Selection,LightTrail,commitChain,valid,multiplier,sweep}=(()=>{'+module('chain.mjs')+';return {Selection,LightTrail,commitChain,valid,multiplier,sweep}})();\n'+module('survival.mjs')+'\nconst {SurvivalFX}=(()=>{'+module('survival-fx.mjs')+';return {SurvivalFX}})();\n'+'\nconst {FeverFX}=(()=>{'+module('fever-fx.mjs')+';return {FeverFX}})();\n'+module('game.mjs').replace('i.src=`assets/${n}.webp`;','i.src=embeddedAssets[n];')
js+='''\nwindow.T={get game(){return game},get cells(){return cells},get gesture(){return gesture},light,candy,survivalFX,tick,seed(kinds){game.holes.forEach(h=>h.entity=null);game.projectiles=[];const n=game.now;game.nextSpawn=game.cfg.duration*1000;game.lastHealAt=n;kinds.forEach((kind,hole)=>{game.holes[hole].entity={id:game.nextId++,hole,kind,born:n-300,attackAt:kind==='mouse'?n+4000:Infinity,leaveAt:n+5000,endAt:n+5180,attacked:false,hitAt:null};});return kinds.map((kind,hole)=>{const p=cells[hole];return {x:p.x,y:p.y-p.width*.23}});}};'''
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
  start();page.evaluate('T.game.hp=65');pts=seed(['mouse','mouse','trap','heal','gold','mouse','trap']);gesture(pts[:5]);page.wait_for_timeout(80)
  assert page.evaluate('T.game.hp')==89,(label,page.evaluate('T.game.hp'))
  assert page.evaluate('T.game.score')==600,(label,page.evaluate('T.game.score')) # gold and 2 released mice sweep with 1.5 multiplier?
  assert page.evaluate('T.game.holes[6].entity.hitAt===null')
  page.screenshot(path=str(output/(label+'_mixed.png')))
  # New input while existing FX active.
  pts=seed(['heal']);gesture(pts);assert page.evaluate('T.game.hp')==100
  page.wait_for_timeout(100);page.screenshot(path=str(output/(label+'_bottle.png')))
  page.wait_for_timeout(130);page.screenshot(path=str(output/(label+'_splash.png')))
  seed(['mouse']);page.evaluate('T.game.nextFireAt=T.game.now;T.game.holes[0].entity.attackAt=T.game.now+10');page.wait_for_timeout(210);page.screenshot(path=str(output/(label+'_acorn.png')));page.wait_for_timeout(200);assert page.evaluate('T.game.hp')==85
  pts=seed(['trap']);page.evaluate('T.game.hp=1');gesture(pts);assert page.locator('#results').is_visible();assert 'GAME OVER' in page.locator('#endReason').inner_text();assert page.evaluate('T.game.hp')==0
  page.click('#retry');page.evaluate('T.game.score=500');pts=seed(['mouse','mouse','trap','mouse']);cd=gesture(pts,False);page.wait_for_timeout(100);print(label,page.evaluate('({refs:[...T.gesture.refs.values()],hp:T.game.hp,score:T.game.score})'),flush=True);assert page.evaluate('T.gesture.refs.size')==1;assert page.evaluate('T.game.hp')==99;assert page.evaluate('T.game.score')==400
  if touch:
   cd.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[pts[1]]});cd.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
  else:
   page.mouse.move(**pts[1]);page.mouse.up()
  assert page.evaluate('T.game.score')==700
  assert page.evaluate('T.game.holes[0].entity.hitAt===null')
  assert not errors,errors;print('PASS' ,label,flush=True);page.close()
 browser.close()
