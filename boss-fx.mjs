import {FeverMusic} from './fever-fx.mjs';
import {formation,PATTERN_NAMES} from './boss.mjs';
const clamp=x=>Math.max(0,Math.min(1,x));
class BossMusic extends FeverMusic{
 constructor(){super();this.beat=60/132;}
 update(){if(!this.bus||!this.ctx)return;const c=this.ctx;if(this.next<c.currentTime-.1)this.next=c.currentTime;while(this.next<c.currentTime+.12){const i=this.step++,t=this.next,root=[55,51.913,43.654,49][Math.floor(i/8)%4],mel=[0,7,12,15,12,7,3,7][i%8];if(i%2===0)this.note(92,t,.18,.40,'sine',36);this.note(root*2,t,.17,.18,'triangle');this.note(root*8*2**(mel/12),t,.13,.105,'triangle');if(i%2)this.note(4400,t,.025,.028,'square',1800);if(i%4===2)this.note(root*6,t,.19,.08,'sawtooth');this.next+=this.beat/2;}}
}
export class BossFX{
 constructor(){this.music=new BossMusic();this.reset();}
 reset(){this.music.stop();this.hitAt=-Infinity;this.slamAt=-Infinity;this.berserkAt=-Infinity;this.victoryAt=-Infinity;this.warnAt=-Infinity;this.preview=[];this.bursts=[];}
 update(game,ac){const play=game?.boss&&!game.finished&&!game.feverActive;if(play&&!this.music.bus&&ac)this.music.start(ac);else if(!play&&this.music.bus)this.music.stop();this.music.update();}
 event(ev,t,game,sfx){if(ev.type==='bossHit'){this.hitAt=t;return;}if(ev.type==='bossBerserk'){this.berserkAt=t;this.bursts.push({at:t,power:1.35});sfx.tone({type:'sawtooth',freq:130,dur:.45,gain:.055,slide:240});return;}
  if(ev.type==='bossPhase'){if(ev.phase==='warning'){this.warnAt=t;this.preview=formation(game.cfg.n,ev.pattern,game.boss.density).filter(p=>p.kind==='trap');sfx.tone({type:'triangle',freq:340,dur:.24,gain:.05,slide:740});sfx.tone({type:'sine',freq:580,dur:.28,gain:.04,when:.18,slide:1050});}else{this.preview=[];if(ev.phase==='obstacle'){this.slamAt=t;this.bursts.push({at:t,power:1});sfx.tone({type:'sawtooth',freq:125,dur:.22,gain:.06,slide:48});}if(ev.phase==='chance')sfx.tone({type:'triangle',freq:650,dur:.24,gain:.05,slide:1300});}}
  if(ev.type==='finish'&&ev.reason==='victory'){this.victoryAt=t;this.bursts.push({at:t,power:1.8});for(let i=0;i<4;i++)sfx.tone({freq:[523,659,784,1047][i],dur:.28,gain:.055,when:i*.075});}
 }
 draw(ctx,t,w,h,game,cells,art,candy){if(!game?.boss)return;const warn=game.phaseName==='warning',rage=game.berserk,active=game.feverActive,hit=Math.exp(-Math.max(0,t-this.hitAt)/100),slam=clamp((t-this.slamAt)/420),slamMotion=Math.sin(slam*Math.PI)*Math.exp(-slam*1.8),defeat=game.reason==='victory'?clamp((t-this.victoryAt)/750):0;
  const im=art['boss_'+game.boss.art+'_'+(rage||warn||slam<1?'angry':'idle')];if(!im)return;
  const compact=h<480,top=compact?5:Math.min(128,h*.20),edge=Math.min(...cells.map(p=>p.y-p.width*.80)),bottom=Math.max(top+24,edge-5),hh=Math.max(24,Math.min(bottom-top,h*.33,w*.78*im.height/im.width)),ww=hh*im.width/im.height,cx=w*.5,cy=bottom-hh/2;
  ctx.save();ctx.globalAlpha=1-defeat*.85;ctx.translate(cx+Math.sin(t*.08)*hit*4,cy+slamMotion*hh*.12-defeat*hh*.25);ctx.scale(1+.014*Math.sin(t*.003)+hit*.035+slamMotion*.10,1-.014*Math.sin(t*.003)-hit*.045-slamMotion*.08);const col=rage?'#d947fc':warn?'#ff9650':'#ffc64d';const g=ctx.createRadialGradient(0,0,hh*.13,0,0,ww*.65);g.addColorStop(0,col+'88');g.addColorStop(1,col+'00');ctx.fillStyle=g;ctx.globalAlpha=(active?.16:warn?.75:rage?.53:.26)*(1-defeat);ctx.fillRect(-ww*.65,-ww*.65,ww*1.3,ww*1.3);ctx.globalAlpha=1-defeat*.85;ctx.drawImage(im,-ww/2,-hh/2,ww,hh);ctx.restore();
  // Attack preview follows the actual board coordinates; non-interactive light only.
  if(warn&&!active){ctx.save();for(const j of this.preview){const p=cells[j.hole];if(!p)continue;ctx.globalAlpha=.34+.18*Math.sin((t-this.warnAt)*.009+j.step*.5);ctx.strokeStyle='#ff487b';ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(p.x,p.y,p.width*.49,p.height*.55,0,0,Math.PI*2);ctx.stroke();}ctx.restore();}
  this.bursts=this.bursts.filter(b=>t-b.at<780);for(const b of this.bursts){const q=clamp((t-b.at)/780),s=Math.min(w,h)*b.power;ctx.save();ctx.globalCompositeOperation='source-over';for(let i=0;i<4;i++){ctx.globalAlpha=(1-q)*.48;ctx.strokeStyle=['#ffd363','#ff7fc6','#a88cff','#64d8ff'][i];ctx.lineWidth=2+4*(1-q);ctx.beginPath();ctx.ellipse(cx,cy+hh*.38,s*(.12+q*(.5+i*.11)),s*(.05+q*(.25+i*.07)),0,0,Math.PI*2);ctx.stroke();}ctx.globalAlpha=(1-q)*.46;const r=s*(.16+q*.40);ctx.drawImage(art.paw_fx,cx-r/2,cy+hh*.38-r/2,r,r);ctx.restore();}
  // A compact in-canvas telegraph never captures input. HP itself is DOM HUD.
  if(warn||game.phaseName==='chance'||rage&&!active){const label=warn?'予兆：'+PATTERN_NAMES[game.pattern]:game.phaseName==='chance'?'攻撃チャンス！！':'BERSERK!!';ctx.save();ctx.font=`900 ${compact?13:18}px sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.strokeStyle='#51213e';ctx.lineWidth=5;ctx.lineJoin='round';ctx.strokeText(label,cx,bottom-4);ctx.fillStyle=warn?'#fff0a6':'#ffb7ef';ctx.fillText(label,cx,bottom-4);ctx.restore();}
 }
}
