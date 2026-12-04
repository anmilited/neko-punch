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
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
 for viewport,touch,label in [({'width':390,'height':844},True,'mobile'),({'width':844,'height':390},True,'landscape'),({'width':1280,'height':720},False,'pc')]:
  page=browser.new_page(viewport=viewport,has_touch=touch,is_mobile=touch,device_scale_factor=1);errors=[];page.on('pageerror',lambda e:errors.append(str(e)));page.set_content(html);page.wait_for_selector('#start:enabled',timeout=15000)
  page.locator('[data-mode=boss]').click();page.locator('[data-level=demon]').click();page.click('#start');page.evaluate('cancelAnimationFrame(frame)')
  # Fixed RNG only for the test; locate an actual generated heal using the real projected hitbox.
  result=page.evaluate("""()=>{for(let seed=1;seed<2;seed++){game=new BossGame('demon',()=>0);cells=layout(game.cfg.n);game.advance(3200);start=performance.now()-game.now;const hs=game.holes.filter(h=>h.entity?.kind==='heal');for(const h of hs){if(h.id>=30)continue;const p=cells[h.id];for(let dy=.25;dy<.85;dy+=.05){const x=Math.round(p.x),y=Math.round(p.y-p.width*dy);if([-1,0,1].every(dx=>[-1,0,1].every(dy=>pick(cells,x+dx,y+dy,game)?.id===h.entity.id&&!sweep(cells,game,{x:x+dx,y:y+dy},{x:x+dx,y:y+dy}).some(r=>game.kind(r)==='trap')))){game.hp=30;render(performance.now());const rect=canvas.getBoundingClientRect();window.originalAdvance=game.advance;game.advance=function(t){return window.originalAdvance.call(this,Math.min(t,3200));};return {x:rect.left+x*rect.width/w,y:rect.top+y,id:h.entity.id,count:hs.length,hole:h.id}}}}}return null}""")
  assert result and result['count']==20,result
  if touch:page.touchscreen.tap(result['x'],result['y'])
  else:page.mouse.click(result['x'],result['y'])
  page.evaluate('game.advance=window.originalAdvance;start=performance.now()-game.now')
  assert page.evaluate('game.hp')==55,(label,result,page.evaluate('game.hp'),errors)
  assert page.evaluate('game.score')==0
  # Test same-frame impacts with real game event dispatch and HUD; blocked impact must not renew HP flash.
  impact=page.evaluate("""()=>{const at=game.now;game.land({id:900001,hole:0,at:at-280,landAt:at});syncEvents(game.drain());const pulse=survivalFX.hpPulse;const before=survivalFX.bursts.length;game.land({id:900002,hole:0,at:at-280,landAt:at});syncEvents(game.drain());refreshHud();render(performance.now());return {hp:game.hp,hud:$('hpValue').textContent,unchangedPulse:pulse===survivalFX.hpPulse,impact:survivalFX.bursts.length>before,until:game.nextDamageAt-at};}""")
  assert impact=={'hp':47.5,'hud':'47.5 / 100','unchangedPulse':True,'impact':True,'until':500},(label,impact)
  assert page.evaluate('game.holes.filter(h=>h.entity?.recoveryHeal&&h.entity.hitAt===null).length')==19
  page.evaluate('game.startFever();tick(performance.now());game.advance(game.feverUntil);game.advance(game.phaseAt);start=performance.now()-game.now;tick(performance.now())')
  assert page.evaluate('game.holes.filter(h=>h.entity?.kind==="heal").length') in [2,3]
  assert page.evaluate('game.formationHistory[0]==="recovery" && game.formationHistory[1]!=="recovery"')
  assert not errors,errors;print('PASS',label,'late rear heal and blocked impact',result,impact,flush=True);page.close()
 browser.close()
