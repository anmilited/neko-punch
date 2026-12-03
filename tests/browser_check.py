from playwright.sync_api import sync_playwright
from pathlib import Path
import sys
html=Path(sys.argv[1]).read_text(encoding='utf-8')
with sync_playwright() as p:
 b=p.chromium.launch();errors=[]
 for viewport, touch in [({'width':390,'height':844},True),({'width':844,'height':390},True),({'width':1280,'height':720},False),({'width':720,'height':1280},False)]:
  pg=b.new_page(viewport=viewport,device_scale_factor=1,has_touch=touch,is_mobile=touch);pg.on('pageerror',lambda e: errors.append(str(e)));pg.set_content(html);pg.wait_for_selector('#start:enabled')
  for lv in ['beginner','normal','hard','demon']:
   pg.locator(f'[data-level={lv}]').click();pg.click('#start');pg.wait_for_timeout(220)
   pos=pg.evaluate('''() => {const p=cells.find(p=>game.holes[p.id].entity&&game.visibility(game.holes[p.id].entity)>.25);return p?{x:p.x,y:p.y-p.width*.14}:null}''');assert pos,(lv,viewport)
   if touch: pg.touchscreen.tap(pos['x'],pos['y'])
   else: pg.mouse.click(pos['x'],pos['y'])
   assert pg.locator('#score').inner_text()=='100',(lv,viewport,pg.locator('#score').inner_text())
   pg.evaluate('tick(start+60000)');assert pg.locator('#results').is_visible();assert pg.locator('#finalScore').inner_text()=='100';pg.click('#back');assert pg.locator('#menu').is_visible()
  print('PASS',viewport,'touch' if touch else 'mouse','4 difficulties: actual input, score, timer, result')
  pg.close()
 assert not errors,errors
 b.close()
