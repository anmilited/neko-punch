import {BGMController} from './bgm.mjs?v=fever-mix-fix-2';
import {Game,LEVELS,project,pick,RULES} from './engine.mjs';
import {CandyScore} from './candy-score.mjs';
import {Selection,LightTrail,commitChain,valid} from './chain.mjs';
import {SurvivalGame,SurvivalSelection,commitSurvival,SURVIVAL,FeverStroke} from './survival.mjs?v=fever-duration-345';
import {LightBalance} from './light-balance.mjs';
import {FeverFX} from './fever-fx.mjs?v=starlight-34';
import {SurvivalFX} from './survival-fx.mjs?v=demon-rebalance-344';
import {BossGame,bossProject,PATTERN_NAMES} from './boss.mjs?v=fever-duration-345';
import {BossFX,RESULT_DURATION} from './boss-fx.mjs?v=fever-duration-345';
const bossFX=new BossFX();
let storage=null;try{storage=window.localStorage;}catch{}
const bgm=new BGMController({storage});
let mode='normal';
function layout(n){return game?.boss?bossProject(n,w,h):project(n,w,h);}
const survivalFX=new SurvivalFX();
const feverFX=new FeverFX();
const exposure=new LightBalance();
let feverIntensity=1;
const light=new LightTrail();
let gesture=null,scheduled=[],ghosts=[];
const candy=new CandyScore();
const $=id=>document.getElementById(id);
const canvas=$('field');
const ctx=canvas.getContext('2d');

const names=[
  'meadow','player','paw_left','paw_right','paw_fx','hole','hole_front','mouse','grass','fence','flowers',
  'hammer','hammer_gold','bubble','paw_coin','trap_cat','trap_angry','heal_cat','heal_happy','gold_mouse','bottle','heart_fx','acorn',
  ...Array.from({length:4},(_,i)=>['boss_'+i+'_idle','boss_'+i+'_angry']).flat()
];
const art={};
let ready=false,game=null,level='normal',cells=[],w=1,h=1,start=0,frame=0,lastHud=-1,menu=true;
let scoreScale=1,timeScale=1;

const state={
  hammers:[], bursts:[], particles:[], rings:[], texts:[], speeches:[], trails:[], flashes:[],
  cameraKick:0, heroBounce:0, heroJoy:0, heroSad:0, lastHitAt:0, scoreShown:0, hitStreak:0, result:null
};

const SPEECHES={
  hit:['にゃにゃにゃーっ！！','やったにゃー！！','ぽこにゃー！！','どぱっにゃ！！'],
  streak:['いい感じにゃ！','もっといくにゃー！！','どんどんいくにゃー！！'],
  finish:['おつかれにゃ！']
};

const PALETTE={
  pink:'#ff5aa2',pink2:'#ff8fc0',yellow:'#ffe46a',gold:'#ffc62e',white:'#fffaf3',brown:'#713c25',green:'#6fe66c'
};

for(const [id,c] of Object.entries(LEVELS)){
  const b=document.createElement('button');
  b.innerHTML=`${c.label}<small>${c.n} × ${c.n}</small>`;
  b.dataset.level=id;
  b.setAttribute('aria-pressed',String(id===level));
  b.onclick=()=>{level=id;for(const x of $('levels').children)x.setAttribute('aria-pressed',String(x===b));};
  $('levels').append(b);
}

function rand(a=1,b=0){return b+(a-b)*Math.random()}
function clamp(v,a,b){return Math.max(a,Math.min(b,v))}
function lerp(a,b,t){return a+(b-a)*t}
function easeOutBack(t){const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(t-1,3)+c1*Math.pow(t-1,2)}
function easeOutCubic(t){return 1-Math.pow(1-t,3)}
function easeOutExpo(t){return t===1?1:1-Math.pow(2,-10*t)}
function easeInBack(t){const c1=1.70158,c3=c1+1;return c3*t*t*t-c1*t*t}
function elasticUnit(t){if(t<=0) return 0;if(t>=1) return 1;const c4=(2*Math.PI)/3;return Math.pow(2,-10*t)*Math.sin((t*10-.75)*c4)+1;}
function bounceUnit(t){if(t<1/2.75) return 7.5625*t*t; if(t<2/2.75){t-=1.5/2.75; return 7.5625*t*t+.75;} if(t<2.5/2.75){t-=2.25/2.75; return 7.5625*t*t+.9375;} t-=2.625/2.75; return 7.5625*t*t+.984375;}
function pulse(v,decay=.92){return v*decay}
function outlinedText(text,x,y,size,fill,stroke='#fffaf0',line=10,align='center'){
  ctx.save();
  ctx.font=`900 ${size}px "Hiragino Maru Gothic ProN","Yu Gothic","Meiryo",sans-serif`;
  ctx.textAlign=align;ctx.textBaseline='middle';
  ctx.lineJoin='round';ctx.strokeStyle=stroke;ctx.lineWidth=line;ctx.strokeText(text,x,y);
  ctx.fillStyle=fill;ctx.fillText(text,x,y);ctx.restore();
}

class JuiceDirector{
  emitHammer(x,y,depth,gold=false,intensity=feverIntensity){
    state.hammers.push({x,y,depth,gold,at:now(),rot:rand(.28,-.28),size:lerp(100,170,depth)*intensity,rebound:rand(12,-12)});
  }
  emitSpeech(text,type='hit'){
    state.speeches.push({text,type,at:now(),wiggle:rand(Math.PI*2),x:0,y:0});
  }
  emitHit(pos,points,total=game.score,chain=1,intensity=1,fever=false){
    const t=now();
    const depth=pos.depth??.5;
    const base=lerp(60,150,depth)*intensity;
    const delta=t-state.lastHitAt;
    state.hitStreak = delta<360 ? state.hitStreak+1 : 1;
    state.lastHitAt=t;
    state.heroBounce=Math.min(1,state.heroBounce+.8);
    state.heroJoy=Math.min(1,state.heroJoy+.45);
    state.cameraKick=Math.min(intensity,state.cameraKick+.35+depth*.3);
    scoreScale=Math.min(1.55,scoreScale+.22);
    // Flash sprites
    for(let i=0;i<Math.ceil(3*intensity);i++) state.flashes.push({fever:intensity>1,at:t+12*i,x:pos.x+rand(18,-18),y:pos.y+rand(18,-18),size:base*(1+i*.2),rot:rand(Math.PI),color:i%2?'warm':'pink'});
    // Rings
    for(let i=0;i<(fever?2:Math.ceil(4*intensity));i++) state.rings.push({fever:intensity>1,at:t+18*i,x:pos.x,y:pos.y,size:base*(.35+i*.22),w:6+i*1.5,color:i%2?PALETTE.yellow:PALETTE.white,duration:380+80*i});
    // Independent score effect tracks; HUD remains authoritative.
    if(!fever) candy.emit({at:t,x:pos.x,y:pos.y,depth,points,total,chain,streak:state.hitStreak,w,h,intensity,fever});
    // particles
    for(let i=0;i<Math.round((26+depth*18+Math.random()*12)*(1+(intensity-1)*2.5))&&state.particles.length<2600;i++){
      const a=rand(Math.PI*2), sp=rand(9,2.5)*(1+depth*.6);
      state.particles.push({fever,at:t,x:pos.x,y:pos.y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp-rand(2),g:.11,life:rand(820,420),size:rand(13,6)*(1+depth*.65),shape:i%5===0?'coin':i%2?'star':'dot',color:i%3===0?'gold':i%3===1?'white':'pink'});
    }
    // residual paws and streaks
    for(let i=0;i<Math.ceil(4*intensity);i++) state.trails.push({fever,at:t+10*i,x:pos.x+rand(20,-20),y:pos.y+rand(20,-20),size:base*(.8+i*.18),rot:rand(Math.PI),life:520+90*i});
    if(intensity>1){feverFX.hit(pos.x,pos.y,w,h,t,chain);for(const [key,cap] of [["flashes",110],["rings",180],["trails",140],["hammers",60]])if(state[key].length>cap)state[key].splice(0,state[key].length-cap);if(candy.tracks.length>80)candy.tracks.splice(0,candy.tracks.length-80);}
    // speech occasionally / streaks
    if(Math.random()<.2) this.emitSpeech(pickSpeech('hit'));
    if(game.hits>0 && game.hits%10===0) this.emitSpeech(pickSpeech('streak'),'streak');
    sfx.hit(.9+depth*.3+Math.min(.45,(chain-1)*.035));
  }
  emitAttack(pos){
    const t=now();
    for(let i=0;i<9;i++) state.particles.push({at:t,x:pos.x,y:pos.y-10,vx:rand(3,-3),vy:rand(-5,-1),g:.08,life:rand(500,260),size:rand(10,5),shape:'star',color:'pink'});
  }
  emitFinish(){
    if(!game?.boss){
    const t=now();
    for(let i=0;i<80;i++) state.particles.push({at:t,x:w*(.15+.7*Math.random()),y:h*(.16+.48*Math.random()),vx:rand(6,-6),vy:rand(-7,1),g:.08,life:rand(1200,700),size:rand(18,8),shape:i%4===0?'coin':'star',color:i%2?'gold':'pink'});
    state.texts.push({at:t,text:game?.reason==='victory'?'BOSS CLEAR!!':game?.reason==='death'?'GAME OVER':'TIME UP!',x:w*.5,y:h*.32,size:Math.min(w*.11,120),fill:'#fff4be',stroke:'#ff4f96',duration:1000,kind:'banner'});
    this.emitSpeech(pickSpeech('finish'),'streak');
    sfx.finish();
      return;
    }
    if(state.result)return;
    const t=now(), victory=game.reason==='victory';
    state.result={at:t,reason:game.reason,revealAt:t+RESULT_DURATION,shown:false};
    cancelGesture();scheduled=[];ghosts=[];survivalFX.flights=[];feverFX.totalBurst=null;
    if(victory){
      for(let i=0;i<96;i++) state.particles.push({at:t,x:w*(.18+.64*Math.random()),y:h*(.12+.36*Math.random()),vx:rand(6,-6),vy:rand(-7,1),g:.08,life:rand(1280,760),size:rand(19,8),shape:i%5===0?'coin':'star',color:i%2?'gold':'pink'});
      state.heroJoy=Math.max(state.heroJoy,1.6); state.heroSad=0; state.cameraKick=Math.max(state.cameraKick,.8);
      this.emitSpeech('かったにゃー！！','streak');
      sfx.finish();
    }else{
      for(let i=0;i<52;i++) state.particles.push({at:t,x:w*(.28+.44*Math.random()),y:h*(.18+.28*Math.random()),vx:rand(3.5,-3.5),vy:rand(-2.5,1.5),g:.09,life:rand(1050,620),size:rand(14,6),shape:i%3===0?'star':'dot',color:i%2?'white':'pink'});
      state.heroSad=Math.max(state.heroSad,1.4); state.heroJoy=0; state.cameraKick=Math.max(state.cameraKick,.3);
      this.emitSpeech('しょんぼりにゃ…','streak');
      sfx.tone({type:'triangle',freq:440,dur:.16,gain:.045,slide:330});
      sfx.tone({type:'sine',freq:349,dur:.22,gain:.04,when:.1,slide:220});
    }
  }
}
const director=new JuiceDirector();

class Sfx{
  constructor(){this.ctx=null;this.voices=0;}
  ensure(){if(!this.ctx){const A=window.AudioContext||window.webkitAudioContext;if(!A) return null;this.ctx=new A();}if(this.ctx.state==='suspended') this.ctx.resume().catch(()=>{});return this.ctx;}
  tone({type='triangle',freq=440,dur=.08,gain=.07,attack=.001,detune=0,when=0,slide=null,filterFreq=2400}={}){
    const ac=this.ensure(); if(!ac||this.voices>=40) return;this.voices++;
    const t=ac.currentTime+when;
    const osc=ac.createOscillator(), g=ac.createGain(), biq=ac.createBiquadFilter();
    osc.type=type; osc.frequency.setValueAtTime(freq,t); osc.detune.setValueAtTime(detune,t);
    if(slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40,slide),t+dur);
    biq.type='lowpass'; biq.frequency.setValueAtTime(filterFreq,t);
    g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(gain,t+attack); g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
    osc.connect(biq); biq.connect(g); g.connect(bgm.seBus||ac.destination); osc.start(t); osc.stop(t+dur+.02);osc.onended=()=>{this.voices=Math.max(0,this.voices-1);osc.disconnect();biq.disconnect();g.disconnect();};
  }
  hit(power=1){this.tone({type:'triangle',freq:310*power,dur:.08,gain:.045*power,slide:160*power});this.tone({type:'sine',freq:690*power,dur:.05,gain:.025*power,when:.008,slide:420});}
  finish(){this.tone({type:'triangle',freq:392,dur:.14,gain:.05,slide:330});this.tone({type:'triangle',freq:523,dur:.18,gain:.05,when:.09,slide:466});this.tone({type:'triangle',freq:659,dur:.24,gain:.06,when:.18,slide:587});}
}
const sfx=new Sfx();

function pickSpeech(group){const arr=SPEECHES[group]||SPEECHES.hit; return arr[(Math.random()*arr.length)|0];}
function now(){return performance.now()}

function resize(){
  cancelGesture();light.reset();
  const r=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio||1);
  w=r.width;h=r.height;canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.setTransform(d,0,0,d,0,0);
  cells=layout(game?.cfg.n||LEVELS[level].n);
  if(ready)render(now());
}
new ResizeObserver(resize).observe(canvas);

function load(n){return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>{art[n]=i;resolve()};i.onerror=()=>reject(Error(n));i.src=`assets/${n}.webp`;});}
Promise.all(names.map(load)).then(()=>{ready=true;resize();$('start').disabled=false;$('start').textContent='フィーバーを狙うにゃ！';loop(now());}).catch(e=>{$('error').textContent='素材の読み込みに失敗しました: '+e.message;$('start').textContent='再読み込みしてください';});

function image(n,x,y,ww,hh){ctx.drawImage(art[n],x,y,ww,hh)}

function background(){
  const im=art.meadow,split=h*.25,blend=h*.07;
  const bw=w,bh=split+blend,scale=Math.max(bw/im.width,bh/im.height),sw=bw/scale,sh=bh/scale;
  ctx.drawImage(im,(im.width-sw)/2,Math.max(0,(im.height-sh)*.60),sw,sh,0,0,bw,bh);
  ctx.save();ctx.beginPath();ctx.rect(0,split,w,h-split);ctx.clip();const tex=art.grass;let y=split;
  while(y<h){const depth=(y-split)/(h-split),tw=Math.max(90,Math.min(340,w*.37))*(.55+depth*.65),th=tw*.29;for(let x=-tw/2;x<w;x+=tw)ctx.drawImage(tex,x,y,tw+.6,th+.6);y+=th;}
  const shade=ctx.createLinearGradient(0,split,0,h);shade.addColorStop(0,'#b1ca4a66');shade.addColorStop(.24,'#b9ce5940');shade.addColorStop(1,'#805b192c');ctx.fillStyle=shade;ctx.fillRect(0,split,w,h-split);ctx.restore();
  const g=ctx.createLinearGradient(0,split,0,split+blend);g.addColorStop(0,'#a6b34b');g.addColorStop(1,'#a6b34b00');ctx.fillStyle=g;ctx.fillRect(0,split,w,blend);
  for(let i=0;i<5;i++){
    const t=i/4,yy=split+(h*.65-split)*t,fw=Math.min(w*.12,h*.15)*(.48+t*.66),fh=fw*.58,xx=w/2-Math.min(w*.49,h*.72)*(.65+.35*t);
    image('fence',xx-fw*.8,yy-fh*.7,fw,fh);ctx.save();ctx.translate(w-xx,yy);ctx.scale(-1,1);image('fence',-fw*.8,-fh*.7,fw,fh);ctx.restore();
    if(i%2===0){image('flowers',xx-fw*.52,yy,fw*.65,fw*.43);image('flowers',w-xx-fw*.13,yy,fw*.65,fw*.43);}
  }
}

function entityPose(e,p){
  const phase=game.phase(e), local=game.now-e.born; let pop=game.visibility(e), sy=1, sx=1, rot=0, lift=0, wob=0;
  if(local<280 && e.hitAt===null && phase!=='fall'){
    const t=clamp(local/280,0,1); const elastic=elasticUnit(t); pop=clamp(pop*(.9+.1*elastic),0,1.08); sx=1.15-.18*elastic+.12*Math.sin(t*Math.PI*3); sy=.75+.35*elastic+.14*Math.sin(t*Math.PI*2.7+1.2); lift=-p.width*.11*bounceUnit(clamp((local-85)/195,0,1)); rot=Math.sin(t*Math.PI*2.4)*.08;
  } else if(phase==='idle' || phase==='warning' || phase==='attacked'){
    const breathe=Math.sin((game.now*0.005)+(e.id*.73)); sx=1+.03*breathe; sy=1-.02*breathe; lift=-p.width*.01*Math.sin(game.now*0.008+e.id);
    if(phase==='warning'){sx+=.05; sy-=.08; wob=Math.sin(game.now*.045+e.id)*2.8; rot=Math.sin(game.now*.04+e.id)*.08;}
    if(phase==='attacked'){sx+=.1; sy-=.1; rot=Math.sin(game.now*.06+e.id)*.12;}
  } else if(phase==='fall'){
    const t=clamp((game.now-e.leaveAt)/(e.endAt-e.leaveAt),0,1); pop=1-easeInBack(t); sx=1+.12*t; sy=1-.28*t; lift=p.width*.06*t; rot=Math.sin(t*Math.PI)*.08;
  } else if(phase==='hit'){
    const t=clamp((game.now-e.hitAt)/220,0,1); sx=1.22-.28*t; sy=.68+.3*t; lift=-p.width*.08*Math.sin(t*Math.PI); rot=Math.sin(t*Math.PI*4)*.12*(1-t);
  }
  return {phase,pop:Math.max(0,pop),sx,sy,rot,lift,wob};
}

function drawCell(p,e){
  const x=p.x,y=p.y,ww=p.width,hh=p.height;
  image('hole',x-ww/2,y-hh/2,ww,hh);
  if(e&&game&&!(e.hitAt!==null&&(ghosts.some(g=>g.id===e.id)||e.kind==='heal'||e.kind==='trap'))){
    const pose=entityPose(e,p), mw=ww*.80,mh=mw*.95, base=y+hh*.12, visible=pose.pop;
    const drawY=base-mh*visible+pose.lift;
    ctx.save(); ctx.beginPath(); ctx.rect(x-ww*.58,base-mh*1.35-10,ww*1.16,mh*1.35+10); ctx.clip();
    if(gesture?.refs.has(e.id)){const bounce=1+.075*Math.sin(game.now*.026+e.id);pose.sx*=bounce;pose.sy/=bounce;}
    ctx.translate(x+pose.wob*.2, drawY+mh*.54); ctx.rotate(pose.rot); ctx.scale(pose.sx, pose.sy); ctx.translate(-x, -(drawY+mh*.54));
    if(pose.phase==='hit'){ctx.globalAlpha=.92; ctx.shadowColor='#fff7bf'; ctx.shadowBlur=18;}
    const kind=e.kind||'mouse',sprite=kind==='trap'?(e.hitAt!==null?'trap_angry':'trap_cat'):kind==='heal'?(e.hitAt!==null?'heal_happy':'heal_cat'):kind==='gold'?'gold_mouse':'mouse';
    if(kind==='gold'){ctx.shadowColor='#ffdf42';ctx.shadowBlur=20+7*Math.sin(game.now*.018);}
    image(sprite,x-mw/2,drawY,mw,mh);
    if(kind==='mouse'&&pose.phase==='warning'){const q=clamp((game.now-(e.attackAt-SURVIVAL.warning))/SURVIVAL.warning,0,1),sz=mw*.43;survivalFX.sprite(ctx,art.acorn,x+mw*(.29+.12*q),drawY+mh*(.40-.23*q),sz,-.7-q*.7,1+.16*q,1-.09*q);}
    if(kind==='heal'&&e.hitAt===null){const sz=mw*.48;survivalFX.sprite(ctx,art.bottle,x,drawY+mh*.09,sz,Math.sin(game.now*.009+e.id)*.12); }
    ctx.restore();
    if(pose.phase==='warning' || pose.phase==='attacked'){
      ctx.save(); ctx.globalAlpha=.55+.15*Math.sin(game.now*.025+e.id); ctx.fillStyle='#ffe1f0';
      ctx.beginPath(); ctx.ellipse(x,drawY+mh*.14,mw*.4,mw*.12,0,0,Math.PI*2); ctx.fill(); ctx.restore();
    }
  }
  image('hole_front',x-ww/2,y-hh/2,ww,hh);
}

function heroOrigin(){
  const pw=game?.boss?Math.min(w*.40,h*.25):Math.min(w*.54,h*.36), ph=pw*art.player.height/art.player.width, base=h+ph*.07; return {pw,ph,base};
}

function player(t){
  const {pw,ph,base}=heroOrigin();
  const breathe=Math.sin(t*.0034)*.5+.5, joy=state.heroJoy, bounce=state.heroBounce, sad=state.heroSad;
  const bodyY=-6*breathe-10*bounce-6*joy+8*sad, bodySx=1+.02*Math.sin(t*.0042)+.04*joy-.04*sad, bodySy=1-.02*Math.sin(t*.0042)+.06*bounce-.03*sad;
  const tilt=Math.sin(t*.0041)*.018 + joy*.04 - sad*.08;
  const aw=pw*.31,ah=aw*art.paw_left.height/art.paw_left.width;
  const armLift=-4*breathe-8*joy+12*sad;
  const origin=(s)=>({x:w/2+(s?1:-1)*pw*(.42-.04*sad),y:base-ph*.23+armLift+(s?1:-1)*Math.sin(t*.0036+(s?1:0))*2+sad*8});
  for(let s=0;s<2;s++){
    const a=origin(s); ctx.save(); ctx.translate(a.x,a.y); ctx.rotate((s?1:-1)*(.03*Math.sin(t*.005+s)-sad*.14)); image(s?'paw_right':'paw_left',-aw/2,-ah*.75,aw,ah); ctx.restore();
  }
  ctx.save(); ctx.translate(w/2,base-ph/2+bodyY); ctx.rotate(tilt); ctx.scale(bodySx,bodySy); image('player',-pw/2,-ph/2,pw,ph); ctx.restore();
}

function drawHeroMood(t){
  const {pw,ph,base}=heroOrigin();
  if(state.heroSad>.06){
    const sx=w/2+pw*.09, sy=base-ph*.64; ctx.save(); ctx.globalAlpha=Math.min(.95,state.heroSad); ctx.fillStyle='#9cc5ff';
    for(let i=0;i<3;i++){const dx=(i-1)*pw*.065,fall=(t*.0025+i*.17)%1;ctx.beginPath();ctx.ellipse(sx+dx,sy+fall*ph*.12,Math.max(4,pw*.02),Math.max(6,pw*.03),0,0,Math.PI*2);ctx.fill();}
    ctx.restore();
  }
  if(state.heroJoy>.08){
    const sx=w/2-pw*.06, sy=base-ph*.78; ctx.save(); ctx.globalAlpha=Math.min(.8,state.heroJoy*.7); ctx.fillStyle='#ffe46a';
    for(let i=0;i<3;i++){const a=t*.003+i*2.1,x=sx+Math.cos(a)*pw*.08,y=sy+Math.sin(a)*ph*.04;ctx.beginPath();ctx.moveTo(x,y-7);ctx.lineTo(x+3,y-2);ctx.lineTo(x+8,y);ctx.lineTo(x+3,y+2);ctx.lineTo(x,y+7);ctx.lineTo(x-3,y+2);ctx.lineTo(x-8,y);ctx.lineTo(x-3,y-2);ctx.closePath();ctx.fill();}
    ctx.restore();
  }
}

function drawHammer(hm,t){
  const age=t-hm.at, total=190; if(age<0||age>total) return false; const u=age/total;
  let x=hm.x,y=hm.y, rot=hm.rot, scale=1, alpha=1;
  const entryX=hm.x+Math.sin(hm.rot)*80, entryY=hm.y-150-hm.depth*70;
  if(u<.45){const p=easeOutCubic(u/.45); x=lerp(entryX,hm.x,p); y=lerp(entryY,hm.y-30,p); rot=lerp(hm.rot-.65,hm.rot*.5,p); scale=.78+.22*p;}
  else if(u<.7){const p=(u-.45)/.25; x=lerp(hm.x,hm.x+hm.rebound*.3,p); y=lerp(hm.y-30,hm.y+5,p); rot=lerp(hm.rot*.5,hm.rot+.1,p); scale=1.08-.1*Math.sin(p*Math.PI);}
  else {const p=easeOutExpo((u-.7)/.3); x=lerp(hm.x+hm.rebound*.3,hm.x+hm.rebound,p); y=lerp(hm.y+5,hm.y-34,p); rot=lerp(hm.rot+.1,hm.rot-.2,p); scale=1-.2*p; alpha=1-p*.9;}
  const img=art[hm.gold?'hammer_gold':'hammer']; const size=hm.size*(1+(u>.45&&u<.7?.06:0));
  ctx.save(); ctx.globalAlpha=alpha; ctx.translate(x,y); ctx.rotate(rot); ctx.scale(scale,scale); ctx.shadowColor=hm.gold?'#ffcc29':'#ff7cb7'; ctx.shadowBlur=18; ctx.drawImage(img,-size*.5,-size*.78,size,size); ctx.restore();
  return true;
}

function drawBursts(t){
  ctx.save(); ctx.globalCompositeOperation='screen';
  state.flashes=state.flashes.filter(f=>{const age=t-f.at;if(age<0)return true;if(age>420)return false; const q=age/420,s=f.size*(.82+q*.8); ctx.save(); ctx.globalAlpha=(1-q)*.96*(f.fever?exposure.gain:1); ctx.translate(f.x,f.y); ctx.rotate(f.rot+q*.6); ctx.shadowColor=f.color==='warm'?'#ffd161':'#ff72ac'; ctx.shadowBlur=f.fever?0:28; image('paw_fx',-s/2,-s/2,s,s); ctx.restore(); return true;});
  ctx.restore();
  state.trails=state.trails.filter(f=>{const age=t-f.at;if(age<0)return true;if(age>f.life)return false; const q=age/f.life,s=f.size*(1+q*.55); ctx.save(); ctx.globalAlpha=(1-q)*.55*(f.fever?exposure.gain:1); ctx.translate(f.x,f.y); ctx.rotate(f.rot+q*.25); ctx.drawImage(art.paw_fx,-s/2,-s/2,s,s); ctx.restore(); return true;});
  state.rings=state.rings.filter(r=>{const age=t-r.at;if(age<0)return true;if(age>r.duration)return false; const q=age/r.duration; ctx.save(); ctx.globalAlpha=(1-q)*.9*(r.fever?exposure.color:1); ctx.strokeStyle=r.fever&&r.color===PALETTE.white&&exposure.gain<.7?PALETTE.pink2:r.color; ctx.lineWidth=Math.max(1,r.w*(1-q)); ctx.shadowColor=r.color; ctx.shadowBlur=r.fever?0:16; ctx.beginPath(); ctx.ellipse(r.x,r.y,r.size*(.35+q*1.75),r.size*(.22+q*1.15),0,0,Math.PI*2); ctx.stroke(); ctx.restore(); return true;});
  state.particles=state.particles.filter(p=>{const age=t-p.at;if(age<0||age>p.life)return false; const q=age/p.life; const x=p.x+p.vx*age*.06, y=p.y+p.vy*age*.06 + p.g*age*.08*age*.02; const size=p.size*(1-q*.8); ctx.save(); ctx.globalAlpha=(1-q)*.98*(p.fever?exposure.particle:1); ctx.translate(x,y); ctx.rotate(q*4+p.vx*.06);
    if(p.shape==='coin'){const s=size*1.2; ctx.drawImage(art.paw_coin,-s/2,-s/2,s,s);} else if(p.shape==='star'){ctx.fillStyle=p.color==='gold'?'#ffd94d':p.color==='white'?'#fffdf7':'#ff91c8'; drawStar(0,0,size*.6,size*1.05,5,true);} else {ctx.fillStyle=p.color==='gold'?'#ffd54c':p.color==='white'?'#ffffff':'#ff91c8'; ctx.beginPath(); ctx.arc(0,0,size*.32,0,Math.PI*2); ctx.fill();}
  ctx.restore(); return true;});
  state.texts=state.texts.filter(txt=>{const age=t-txt.at;if(age<0)return true;if(age>txt.duration)return false; const q=age/txt.duration, pop=q<.25?easeOutBack(q/.25):1, drop=txt.kind==='mega'?0:36*q; ctx.save(); ctx.globalAlpha=q<.84?1:1-(q-.84)/.16; ctx.translate(txt.x, txt.y-drop); if(txt.kind==='mega'){ctx.rotate(Math.sin(q*12+txt.x)*.06*(1-q)); ctx.scale(1.1+.6*Math.sin(Math.min(1,q/.18)*Math.PI)*.55,1.1+.18*(1-q));}
    else if(txt.kind==='banner'){ctx.scale(.9+.18*pop,.9+.18*pop);}
    else ctx.rotate(Math.sin(q*8+txt.x)*.05*(1-q));
    const fill=txt.fill, stroke=txt.stroke, size=txt.size*(txt.kind==='gain'?(1+.55*Math.sin(Math.min(1,q/.12)*Math.PI)):(.86+.18*pop));
    outlinedText(txt.text,0,0,size,fill,stroke,Math.max(4,size*.12)); ctx.restore(); return true;});
  state.speeches=state.speeches.filter(sp=>{const age=t-sp.at;if(age<0||age>1100)return false; const q=age/1100, appear=q<.22?easeOutBack(q/.22):1, float=q*.35; const {pw,ph,base}=heroOrigin();
    const bx=w/2+pw*.12, by=base-ph*.88-float*42;
    const bw=Math.min(w*.32,320), bh=bw*art.bubble.height/art.bubble.width;
    ctx.save(); ctx.globalAlpha=q<.84?1:1-(q-.84)/.16; ctx.translate(bx,by); ctx.rotate(Math.sin(q*12+sp.wiggle)*.05*(1-q)); ctx.scale(appear*(1+.04*Math.sin(q*14)), appear*(1-.02*Math.cos(q*11))); ctx.drawImage(art.bubble,-bw/2,-bh/2,bw,bh); outlinedText(sp.text,0,-8,Math.min(34,bw*.12), '#ff68b2','#ffffff',8); ctx.restore(); return true;});
}

function drawStar(x,y,inner,outer,points,fill=false){
  ctx.beginPath();
  for(let i=0;i<points*2;i++){const a=-Math.PI/2 + i*Math.PI/points, r=i%2===0?outer:inner; const px=x+Math.cos(a)*r, py=y+Math.sin(a)*r; if(i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);} ctx.closePath(); if(fill) ctx.fill(); else ctx.stroke();
}

function applyCamera(t){
  if(!state.cameraKick) return; const k=state.cameraKick*10; ctx.translate(Math.sin(t*.11)*k, Math.cos(t*.14)*k*.7);
}

function render(t){
  if(!ready) return;
  exposure.update(t,w,h,state,feverFX,light);feverFX.lightGain=exposure.gain;feverFX.colorGain=exposure.color;light.lightGain=exposure.gain;
  ctx.clearRect(0,0,w,h);
  ctx.save();
  if(game?.boss&&!game.finished&&t-bossFX.alertAt<260)ctx.translate(Math.sin(t*.11)*4*(1-(t-bossFX.alertAt)/260),Math.cos(t*.14)*3*(1-(t-bossFX.alertAt)/260));
  background();
  feverFX.background(ctx,t,w,h,cells,Math.max(0,(game?.feverUntil??0)-(game?.now??0)));
  bossFX.draw(ctx,t,w,h,game,cells,art,candy,exposure);
  for(const p of cells) drawCell(p,game?.holes[p.id]?.entity);
  drawGhosts(t);
  player(t);
  if(state.result)drawHeroMood(t);
  light.draw(ctx,t,gesture?.refs,cells,art);
  if(light.active&&gesture?.refs.size){const n=gesture.refs.size,im=candy.sprite(n+' CHAIN',2).c,ww=Math.min(w*.48,120+n*8),hh=ww*im.height/im.width,p=light.active.last;ctx.save();ctx.globalAlpha=.94;ctx.drawImage(im,clamp(p.x-ww/2,0,w-ww),Math.max(70,p.y-hh-40),ww,hh);ctx.restore();}
  applyCamera(t);
  state.hammers=state.hammers.filter(h=>drawHammer(h,t));
  drawBursts(t);
  survivalFX.draw(ctx,t,w,h,art,()=>{sfx.tone({type:'triangle',freq:880,dur:.19,gain:.052,slide:1500});sfx.tone({type:'sine',freq:1320,dur:.27,gain:.042,when:.03,slide:1980});});
  feverFX.draw(ctx,t,w,h,art,candy);
  candy.draw(ctx,t);
  ctx.restore();
  if(game?.boss){if(game.finished)bossFX.drawResult(ctx,t,w,h,art);else bossFX.drawAlert(ctx,t,w,h);}
}

function refreshHud(){
  const active=!!game?.feverActive,fg=active?Math.max(0,(game.feverUntil-game.now)/(game.feverUntil-game.feverStarted)*100):(game?.feverGauge??0);$('feverFill').style.width=fg+'%';$('feverValue').textContent=active?(Math.ceil((game.feverUntil-game.now)/10)/100).toFixed(2)+'s / ×3':Math.floor(fg)+'%';$('feverTrack').classList.toggle('active',active);$('feverFill').style.filter=now()-feverFX.chargeAt<330?'brightness(1.8)':'';$('feverChain').hidden=!active;$('feverChain').textContent=(game?.feverHitTotal??0)+' CHAIN!!';$('hint').textContent=active?'FEVER!! なぞって即パンチ！':'タップ／なぞって離す！';
  const boss=game?.boss;$('bossTrack').hidden=!boss;if(boss){$('bossName').textContent=boss.name;const gauge=bossFX.gauge(now(),game.bossHp,boss.hp),rail=$('bossRail');$('bossHp').textContent='×'+gauge.stage+'  '+Math.ceil(game.bossHp).toLocaleString()+' / '+boss.hp.toLocaleString();rail.dataset.stage=gauge.stage;rail.setAttribute('aria-valuemax',String(boss.hp));rail.setAttribute('aria-valuenow',String(Math.ceil(game.bossHp)));rail.style.setProperty('--hit-glow',String(Math.max(0,1-(now()-bossFX.hitAt)/240)));rail.style.setProperty('--break-glow',String(Math.max(0,1-(now()-bossFX.breakAt)/620)));$('bossFill').style.width=(gauge.fill*100)+'%';$('bossGhost').style.width=(gauge.ghost*100)+'%';$('bossTrack').classList.toggle('rage',game.berserk);$('bossStatus').textContent=game.feverActive?'FEVER!!':game.phaseName==='warning'?'予兆：'+PATTERN_NAMES[game.pattern]:game.phaseName==='obstacle'?PATTERN_NAMES[game.pattern]:game.phaseName==='chance'?PATTERN_NAMES[game.pattern]+(game.pattern==='recovery'?' / 回復チャンス！':' / 攻撃チャンス！'):'ネズミを叩いて討伐！';}
  const hp=game?.hp??100;const bar=$('hpFill');bar.style.width=hp+'%';$('hpValue').textContent=hp+' / 100';$('hpTrack').classList.toggle('low',hp<=30);const fx=survivalFX.hpPulse;bar.style.filter=fx&&now()-fx.at<500?`brightness(${1+1.5*(1-(now()-fx.at)/500)}) drop-shadow(0 0 7px ${fx.type==='heal'?'#93ff85':'#ff4e74'})`:'';
  const scoreText=(game?.score??0).toLocaleString();
  $('score').textContent=scoreText;
  $('score').style.transform=`scale(${scoreScale})`;
  $('score').style.filter=`drop-shadow(0 0 ${12*scoreScale}px rgba(255,120,180,.65))`;
  $('time').style.transform=`scale(${timeScale})`;
}

function syncEvents(events){
  for(const ev of events){const p=cells[ev.hole],t=now();
    if(game?.boss)bossFX.event(ev,t,game,sfx);
    if(ev.type==='attack'&&p){director.emitAttack({x:p.x,y:p.y-p.width*.2});survivalFX.launch(p,t,ev.id,Math.max(1,ev.landAt-game.now));sfx.tone({type:'sine',freq:540,dur:.13,gain:.035,slide:280});}
    else if(ev.type==='impact'){survivalFX.land(ev.id,t,w,h,!game?.boss?.acornDefense||ev.amount>0);state.cameraKick=1.7;state.heroBounce=1;state.heroJoy=0;sfx.tone({type:'sawtooth',freq:160,dur:.23,gain:.075,slide:49,filterFreq:850});}
    else if(ev.type==='trap'&&p){survivalFX.trap(p,t,w,h);state.cameraKick=1.45;state.heroBounce=1;state.hitStreak=0;light.scatter(p.x,p.y,t,42,2.5);sfx.tone({type:'sawtooth',freq:510,dur:.25,gain:.055,slide:125,filterFreq:3000});director.emitSpeech('シャーッ！！');}
    else if(ev.type==='feverCharge')feverFX.charge(t);
    else if(ev.type==='feverStart'){feverIntensity=feverFX.reduced?1.25:1.75;light.intensity=feverIntensity;for(const f of survivalFX.flights)feverFX.neutralize(f,t,w,h);survivalFX.flights=[];feverFX.start(t,sfx.ensure(),bgm.feverBus||bgm.master);state.heroBounce=1;state.heroJoy=1;director.emitSpeech('フィーバーにゃーー！！');gesture?.prune(game);light.locks=light.locks.filter(f=>gesture?.refs.has(f.id));}
    else if(ev.type==='feverMilestone'){feverFX.milestone(t,ev.count);state.heroBounce=1;state.heroJoy=1;sfx.tone({type:'triangle',freq:880,dur:.16,gain:.045,slide:1320});}
    else if(ev.type==='feverEnd'){feverIntensity=1;light.intensity=1;feverFX.end(t,ev.count,ev.score);}
    else if(ev.type==='finish'){feverFX.end(t);director.emitFinish();}
  }
}
function tick(t){
  if(game){if(!game.finished)game.advance(t-start);gesture?.prune(game);syncEvents(game.drain());syncGestureMode(t);if(light.active)light.active.count=gesture?.fever?Math.min(30,game.feverHitTotal):(gesture?.refs.size??0);
    const sec=Math.ceil(game.remaining/1000);if(lastHud!==sec){$('time').textContent=sec;$('time').parentElement.classList.toggle('urgent',sec<=10);lastHud=sec;timeScale=Math.min(1.18,timeScale+.08);}
    if(game.finished&&$('results').hidden){const revealAt=state.result?.revealAt??t;if(t>=revealAt){cancelGesture();$('confirm').hidden=true;$('hud').hidden=true;$('hint').hidden=true;$('finalScore').textContent=game.score.toLocaleString();$('endReason').textContent=game.reason==='victory'?'BOSS CLEAR!!':game.reason==='death'?'HP 0 / GAME OVER':'TIME UP!';$('summary').textContent=`${game.cfg.label} / ${game.hits} 匹パンチ！ / HP ${game.hp}${game.feverCount?` / LAST FEVER +${game.lastFeverScore.toLocaleString()} / ${game.lastFeverTotal} CHAIN!!`:""}`;if(game.boss)$('summary').textContent+=` / ${game.boss.name} ${game.reason==='victory'?'討伐成功':'討伐失敗'} / ${(game.now/1000).toFixed(1)}秒 / MAX ${game.maxChain} CHAIN / FEVER ${game.feverCount}回 / 陣形 ${game.formationCount}回`;$('results').hidden=false;if(state.result)state.result.shown=true;}else{$('confirm').hidden=true;$('hint').hidden=true;}}
  }
  bgm.setMode(menu?'title':game?.finished?'result':'battle');bgm.update();feverFX.update(!!game?.feverActive,t);feverIntensity=feverFX.strength;light.intensity=feverIntensity;
  playScheduled(t);if(game)state.scoreShown+=(game.score-state.scoreShown)*.24;scoreScale=lerp(scoreScale,1,.18);timeScale=lerp(timeScale,1,.2);state.cameraKick*=.88;state.heroBounce*=.88;state.heroJoy*=.95;state.heroSad*=.95;if(state.result&&!state.result.shown){if(state.result.reason==='victory')state.heroJoy=Math.max(.8,state.heroJoy);else state.heroSad=Math.max(.9,state.heroSad);}refreshHud();
}

function loop(t){ tick(t); render(t); frame=requestAnimationFrame(loop); }

function begin(){
  if(!ready) return;
  bgm.unlock(sfx.ensure());
  bgm.setMode('battle',{restart:true});
  cancelGesture();light.reset();survivalFX.reset();feverFX.reset();bossFX.reset();exposure.reset();feverIntensity=1;scheduled=[];ghosts=[];
  candy.reset();
  game=mode==='boss'?new BossGame(level):new SurvivalGame(level);
  start=now();
  game.advance(0);
  lastHud=-1; menu=false;
  cells=layout(game.cfg.n);
  Object.assign(state,{hammers:[], bursts:[], particles:[], rings:[], texts:[], speeches:[], trails:[], flashes:[], cameraKick:0, heroBounce:0, heroJoy:0, heroSad:0, lastHitAt:0, scoreShown:0, hitStreak:0, result:null});
  $('menu').hidden=true; $('results').hidden=true; $('confirm').hidden=true; $('hud').hidden=false; $('hint').hidden=false;
  $('score').textContent='0'; $('time').textContent=game.cfg.duration; $('hud').dataset.phase=game.boss?'boss':'chain';refreshHud();
}

function back(){
  cancelGesture();light.reset();survivalFX.reset();feverFX.reset();bossFX.reset();exposure.reset();feverIntensity=1;scheduled=[];ghosts=[];
  candy.reset();
  game=null; menu=true;bgm.setMode('title');
  Object.assign(state,{hammers:[], bursts:[], particles:[], rings:[], texts:[], speeches:[], trails:[], flashes:[], cameraKick:0, heroBounce:0, heroJoy:0, heroSad:0, lastHitAt:0, scoreShown:0, hitStreak:0, result:null});
  $('results').hidden=true; $('confirm').hidden=true; $('hud').hidden=true; $('hint').hidden=true; $('menu').hidden=false; cells=project(LEVELS[level].n,w,h);
}

function punchAt(x,y,target){
 const p=target?cells[target.hole]:{x,y,depth:.5};if(!target){director.emitHammer(x,y,p.depth,false);return;}
 if(game.kind(target)==='trap'){game.trap(target);syncEvents(game.drain());return;}
 queueHits(commitSurvival(game,[target]),now());$('score').textContent=game.score.toLocaleString();
}

// Normal hits commit on release; fever hits commit on contact. Visuals never mutate the game.
function cancelGesture(){const g=gesture;gesture=null;light.cancel();if(g&&canvas.hasPointerCapture?.(g.pointer))canvas.releasePointerCapture(g.pointer);}
function point(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*w/r.width,y:(e.clientY-r.top)*h/r.height};}
function enabled(){return game&&!game.finished&&!menu&&$('confirm').hidden;}
function syncGestureMode(t){if(!gesture||!game||game.finished||!!gesture.fever===game.feverActive)return;
 const old=gesture,p=old.last;light.release(t,0,w,h,null);
 if(game.feverActive){gesture=new FeverStroke(old.pointer,p);light.start(p,t);}
 else{gesture=new SurvivalSelection(old.pointer,p,null,game);gesture.drag=true;gesture.awaitMove=true;light.start(p,t);}
}
function feverHits(hits,t){if(!hits.length)return;queueHits(hits,t,true);syncEvents(game.drain());refreshHud();}
function onPointerDown(e){if(!enabled()||gesture||(e.pointerType==='mouse'&&e.button!==0))return;e.preventDefault();const t=now();tick(t);if(!enabled())return;const p=point(e),target=pick(cells,p.x,p.y,game);
 if(game.feverActive){gesture=new FeverStroke(e.pointerId,p);light.start(p,t);feverHits(gesture.contact(game,target),t);}
 else{gesture=new SurvivalSelection(e.pointerId,p,target,game);syncEvents(game.drain());}
 if(game.finished){cancelGesture();tick(now());return;}canvas.setPointerCapture?.(e.pointerId);}
function lockEffect(ref,count){const p=cells[ref.hole];light.mark(p,now(),count,ref.id);sfx.tone({type:'sine',freq:460*Math.pow(2,Math.min(count-1,14)/12),dur:.085,gain:.042,slide:680*Math.pow(2,Math.min(count-1,14)/12)});}
function moveGesture(p,t){if(!gesture||game.finished)return;if(gesture.fever){const hits=gesture.move(game,cells,p);light.move(p,t,Math.min(30,game.feverHitTotal));feverHits(hits,t);return;}if(gesture.awaitMove){if(Math.hypot(p.x-gesture.last.x,p.y-gesture.last.y)<.5)return;gesture.awaitMove=false;}const was=gesture.drag;if(gesture.move(p,cells,game,lockEffect,()=>{light.locks.length=0;})){if(!was)light.start(gesture.origin,t);light.move(p,t,gesture.refs.size);}syncEvents(game.drain());if(game.finished){cancelGesture();tick(t);}}
function onPointerMove(e){if(!enabled()||gesture?.pointer!==e.pointerId)return;e.preventDefault();const t=now();tick(t);if(!gesture||!enabled())return;const samples=e.getCoalescedEvents?.()||[];for(const sample of samples)moveGesture(point(sample),t);moveGesture(point(e),t);}
function drawGhosts(t){ghosts=ghosts.filter(g=>t<g.at+210);for(const g of ghosts){const p=cells[g.hole],e=game?.holes[g.hole]?.entity;if(!p||(e&&e.id!==g.id))continue;const q=clamp((t-g.at)/210,0,1),mw=p.width*.78,mh=mw*.95;ctx.save();ctx.globalAlpha=1-q;ctx.translate(p.x,p.y-p.width*.33);ctx.rotate(Math.sin(q*11)*.15);ctx.scale(1+.25*Math.sin(q*Math.PI),1-.42*Math.sin(q*Math.PI));image(g.kind==='gold'?'gold_mouse':'mouse',-mw/2,-mh/2,mw,mh);ctx.restore();}}
function playScheduled(t){while(scheduled.length&&scheduled[0].at<=t){const f=scheduled.shift(),p=cells[f.hole];if(!p||!game)continue;
 if(f.kind==='heal'){survivalFX.heal(p,t,w,h,f.healed);state.heroJoy=1;state.heroBounce=.7;director.emitSpeech('回復にゃー！');continue;}
 const intensity=f.fever?(feverFX.reduced?1.25:1.75):1;director.emitHammer(p.x,p.y-p.width*.25,p.depth,f.kind==='gold'||f.golden||f.fever,intensity);director.emitHit({x:p.x,y:p.y-p.width*.2,depth:p.depth},f.points,f.total,f.chain,intensity,f.fever);
 if(f.kind==='gold'){survivalFX.gold(p,t,w,h);sfx.tone({type:'triangle',freq:660,dur:.3,gain:.07,slide:1350});director.emitSpeech('お宝にゃー！！');}
 }}
function queueHits(hits,t,immediate=false){const count=hits.length,step=immediate?0:hits.some(r=>r.fever)?Math.min(35,Math.max(5,Math.floor(420/Math.max(1,count-1)))):Math.min(55,Math.max(24,Math.floor(420/Math.max(1,count-1))));let golden=false;for(const [i,r] of hits.entries()){if(r.kind==='gold')golden=true;const at=t+i*step;scheduled.push({...r,at,golden});if(r.kind!=='heal')ghosts.push({at,hole:r.hole,id:r.id,kind:r.kind});}scheduled.sort((a,b)=>a.at-b.at);playScheduled(t);}
function releaseChain(g,t){const refs=g.finish(game),hits=commitSurvival(game,refs,{chainRelease:true}),count=hits.length;queueHits(hits,t);light.release(t,count,w,h,count>1?candy.sprite(count+' CHAIN!!',1):null);syncEvents(game.drain());$('score').textContent=game.score.toLocaleString();}
function onPointerUp(e){if(gesture?.pointer!==e.pointerId)return;e.preventDefault();const t=now();tick(t);if(!gesture||!enabled()){cancelGesture();return;}if(gesture.fever||gesture.awaitMove){const g=gesture;gesture=null;light.release(t,0,w,h,null);if(canvas.hasPointerCapture?.(g.pointer))canvas.releasePointerCapture(g.pointer);return;}const p=point(e);moveGesture(p,t);const g=gesture;if(!g||!enabled()){cancelGesture();return;}gesture=null;if(g.drag)releaseChain(g,t);else{light.cancel();if(!g.trapped)punchAt(p.x,p.y,g.target&&valid(game,g.target)?g.target:null);}if(canvas.hasPointerCapture?.(e.pointerId))canvas.releasePointerCapture(e.pointerId);}
function onCancel(e){if(gesture?.pointer===e.pointerId)cancelGesture();}
canvas.addEventListener('pointerdown',onPointerDown,{passive:false});canvas.addEventListener('pointermove',onPointerMove,{passive:false});canvas.addEventListener('pointerup',onPointerUp,{passive:false});canvas.addEventListener('pointercancel',onCancel);canvas.addEventListener('lostpointercapture',onCancel);window.addEventListener('blur',cancelGesture);document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelGesture();});

for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;for(const v of document.querySelectorAll('[data-mode]'))v.setAttribute('aria-pressed',String(v===b));};
$('reduceFever').onchange=()=>{feverFX.reduced=$('reduceFever').checked;};
$('start').onclick=begin;
$('retry').onclick=begin;
$('back').onclick=back;
$('quit').onclick=()=>{if(!enabled())return;cancelGesture();$('confirm').hidden=false;};
$('continue').onclick=()=>{$('confirm').hidden=true;};
$('leave').onclick=back;
// No Firebase reads or writes in Phase 1.1. The portal adapter is reserved for Phase 5.



// Gesture unlock supports mobile autoplay restrictions; retry on later trusted input.
const unlockAudio=()=>bgm.unlock(sfx.ensure());
document.addEventListener('pointerdown',unlockAudio,{capture:true});
document.addEventListener('pointerup',unlockAudio,{capture:true});
document.addEventListener('touchend',unlockAudio,{capture:true,passive:true});
document.addEventListener('keydown',unlockAudio,{capture:true});
document.addEventListener('visibilitychange',()=>bgm.setHidden(document.hidden));
for(const group of document.querySelectorAll('.audioOptions')){
 const bg=group.querySelector('[data-audio=bgm]'),se=group.querySelector('[data-audio=se]'),mute=group.querySelector('[data-audio=muted]');
 const sync=()=>{for(const g of document.querySelectorAll('.audioOptions')){g.querySelector('[data-audio=bgm]').value=bgm.settings.bgm*100;g.querySelector('[data-audio=se]').value=bgm.settings.se*100;g.querySelector('[data-audio=muted]').checked=bgm.settings.muted;}};
 bg.oninput=()=>{bgm.setSettings({bgm:+bg.value/100});sync();};se.oninput=()=>{bgm.setSettings({se:+se.value/100});sync();};mute.onchange=()=>{bgm.setSettings({muted:mute.checked});sync();};sync();
}
