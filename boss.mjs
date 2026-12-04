import {SurvivalGame,BALANCE,SURVIVAL} from './survival.mjs';
import {RULES,project} from './engine.mjs';
// Boss-only tuning; never mutate LEVELS or BALANCE. HP calibrated with tests/boss-sim.mjs.
export const BOSS=Object.freeze({
 beginner:{name:'暴君デブにゃん王',art:0,hp:1400,feverDamage:.10,normal:15000,warning:1000,obstacle:3000,chance:3500,patterns:['x','line'],density:.56,healFactor:1,berserkFactor:1},
 normal:{name:'ぐーたらデブ猫',art:1,hp:5500,feverDamage:.08,normal:15000,warning:1000,obstacle:3500,chance:4000,patterns:['wave','bonus'],density:.38,healFactor:1,berserkFactor:.92},
 hard:{name:'いじわるデブ猫',art:2,hp:12500,feverDamage:.05,normal:14500,warning:1000,obstacle:4000,chance:4000,patterns:['checker','rotate','surround'],density:.45,healFactor:1,berserkFactor:.9},
 demon:{name:'魔王デブ猫',art:3,hp:30000,feverDamage:.03,normal:11500,warning:1000,obstacle:5000,chance:3500,patterns:['compound','surround','rotate','checker','x'],density:.49,healFactor:1,berserkFactor:.75}
});
export const PATTERN_NAMES={x:'X字陣形',line:'整列陣形',wave:'ウェーブ陣形',rotate:'回転陣形',surround:'包囲陣形',checker:'市松陣形',bonus:'ボーナス陣形',compound:'複合陣形'};
export function bossProject(n,w,h){return project(n,w,h*.76).map(p=>({...p,y:h*.49+(p.y-h*.76*.285)*.86,height:p.height*.86}));}
export function formation(n,pattern,density=.45){
 const all=Array.from({length:n*n},(_,id)=>({id,r:Math.floor(id/n),c:id%n})),mid=(n-1)/2;
 const edge=all.filter(p=>p.r===0||p.c===0||p.r===n-1||p.c===n-1).sort((a,b)=>Math.atan2(a.r-mid,a.c-mid)-Math.atan2(b.r-mid,b.c-mid));
 const traps=new Set(),order=[];const put=(p,kind,step)=>{if(!p||order.some(x=>x.hole===p.id))return;order.push({hole:p.id,kind,step});if(kind==='trap')traps.add(p.id);};
 const max=Math.min(n*n-2,Math.max(1,Math.floor(n*n*density))),trap=(p,step)=>put(p,traps.size<max?'trap':'mouse',step);
 if(pattern==='x'){
  for(let k=0;k<Math.ceil(n/2);k++)for(const [r,c] of [[k,k],[k,n-1-k],[n-1-k,k],[n-1-k,n-1-k]])trap(all[r*n+c],k);
 }else if(pattern==='line'){
  for(const p of all.filter(p=>p.r===Math.floor(mid)&&p.c!==0))trap(p,p.c);
 }else if(pattern==='wave'){
  for(const p of all)if((p.r+p.c)%3===0)trap(p,p.c);else if((p.r+p.c)%3===1)put(p,'mouse',p.c);
 }else if(pattern==='rotate'){
  edge.forEach((p,i)=>i%3===0?trap(p,Math.floor(i/3)):put(p,'mouse',Math.floor(i/3)));
 }else if(pattern==='surround'){
  edge.forEach((p,i)=>{if(p.r===0&&Math.abs(p.c-mid)<=.5)return;if(p.r===n-1&&Math.abs(p.c-mid)<=.5)return;trap(p,Math.floor(i/3));});
 }else if(pattern==='checker'){
  for(const p of all)if((p.r+p.c)%2===0)trap(p,p.r);else put(p,'mouse',p.r);
 }else if(pattern==='compound'){
  for(const p of all)if(p.r===p.c||p.r+p.c===n-1)trap(p,Math.min(p.r,n-1-p.r));
  edge.forEach((p,i)=>{if(i%2===0)trap(p,Math.ceil(n/2)+Math.floor(i/5));});
 }else if(pattern==='bonus'){
  // Centre pad then radiating toe-like clusters, all mice.
  for(const p of all.sort((a,b)=>Math.hypot(a.r-mid,a.c-mid)-Math.hypot(b.r-mid,b.c-mid)))put(p,'mouse',Math.floor(Math.hypot(p.r-mid,p.c-mid)));
 }
 if(pattern!=='bonus')for(const p of all)if(!traps.has(p.id))put(p,'mouse',Math.floor(p.c/2));
 return order.sort((a,b)=>a.step-b.step);
}
export function bossDamage(points){return Math.max(1,Math.round(10*points/RULES.points));}
// A single continuous HP value, split into three display layers. Snap only near integer boundaries.
export function bossGauge(hp,max){const r=Math.max(0,Math.min(1,hp/max)),raw=r*3,nearest=Math.round(raw),v=nearest>0&&Math.abs(raw-nearest)<1e-10?nearest:raw,n=Math.ceil(v);return {stage:n,fill:n?Math.max(0,Math.min(1,v-n+1)):0,ratio:r};}
export class BossGame extends SurvivalGame{
 constructor(level,rng){super(level,rng);this.cfg={...this.cfg,duration:180};this.boss=BOSS[level];this.bossHp=this.boss.hp;this.berserk=false;this.phaseName='normal';this.pattern=null;this.cycle=0;this.phaseAt=this.boss.normal;this.jobs=[];this.maxChain=0;this.phaseSince=0;this.phaseTimes={normal:0,warning:0,obstacle:0,chance:0,fever:0};}
 healDeadline(){return this.lastHealAt+(super.healDeadline()-this.lastHealAt)*this.boss.healFactor;}
 setPhase(name,delay){this.phaseTimes[this.phaseName]+=this.now-this.phaseSince;this.phaseName=name;this.phaseSince=this.now;this.phaseAt=this.now+delay;this.events.push({type:'bossPhase',phase:name,pattern:this.pattern,at:this.now});}
 retire(e){if(!e||e.hitAt!==null||e.retiring)return;e.retiring=true;e.attackAt=Infinity;e.leaveAt=this.now;e.endAt=this.now+RULES.fall;}
 clearFormation(){this.jobs=[];for(const h of this.holes)if(h.entity?.formation&&h.entity.kind==='trap')this.retire(h.entity);}
 plan(pattern,duration){const list=formation(this.cfg.n,pattern,this.boss.density),last=Math.max(1,...list.map(x=>x.step));this.jobs=list.map(j=>({...j,at:this.now+Math.round(j.step*Math.min(230,(duration-650)/last)),until:this.now+duration-300}));}
 nextPhase(){const b=this.boss;if(this.phaseName==='normal'){this.pattern=b.patterns[this.cycle++%b.patterns.length];this.setPhase('warning',b.warning);return;}
  if(this.phaseName==='warning'){this.setPhase('obstacle',b.obstacle);this.plan(this.pattern,b.obstacle);return;}
  if(this.phaseName==='obstacle'){this.clearFormation();this.pattern='bonus';this.setPhase('chance',b.chance);this.plan('bonus',b.chance);return;}
  this.jobs=[];this.pattern=null;this.setPhase('normal',b.normal*(this.berserk?b.berserkFactor:1));
 }
 place(j){const h=this.holes[j.hole];if(h.entity){if(j.kind==='trap'&&h.entity.kind==='mouse'&&!h.entity.retiring&&h.entity.hitAt===null)this.retire(h.entity);return false;}
  // Always reserve at least one hole for guaranteed healing. No all-trap board.
  if(this.holes.filter(h=>!h.entity).length<=1)return false;
  if(j.kind==='trap'&&this.holes.filter(h=>h.entity?.kind==='trap'&&!h.entity.retiring&&h.entity.hitAt===null).length>=Math.max(1,Math.floor(this.holes.length*this.boss.density)))return false;
  const at=this.now,b=BALANCE[this.level],trap=j.kind==='trap',attackAt=trap?Infinity:Math.max(SURVIVAL.grace,at+b.delay[0]+Math.round(this.rng()*(b.delay[1]-b.delay[0]))),leaveAt=trap?this.phaseAt:attackAt+SURVIVAL.postThrow;
  h.entity={id:this.nextId++,hole:h.id,kind:j.kind,born:at,attackAt,latestAttackAt:trap?Infinity:Math.max(SURVIVAL.grace,at+b.delay[1]),leaveAt,endAt:leaveAt+RULES.fall,attacked:false,hitAt:null,formation:true};this.spawned++;return true;
 }
 runJobs(){const pending=[];for(const j of this.jobs){if(j.at>this.now){pending.push(j);continue;}if(this.now>=j.until)continue;if(!this.place(j)){j.at=this.now+100;pending.push(j);}}this.jobs=pending;}
 advance(t){if(this.finished)return;const goal=Math.max(this.now,Math.min(t,this.cfg.duration*1000));while(!this.finished){const boundary=Math.min(goal,this.phaseAt,...this.jobs.map(j=>j.at),this.feverActive?this.feverUntil:Infinity);super.advance(boundary);if(this.finished)break;if(!this.feverActive&&this.now>=this.phaseAt)this.nextPhase();if(!this.feverActive)this.runJobs();if(this.now>=goal)break;}}
 startFever(){if(this.finished||this.feverActive)return;this.clearFormation();super.startFever();this.pattern=null;this.setPhase('fever',Infinity);}
 endFever(){if(!this.feverUntil)return;super.endFever();this.pattern=null;this.setPhase('normal',this.boss.normal);}
 claim(ref,points,chain=1,allowRise=false){const result=super.claim(ref,points,chain,allowRise);if(!result||result.points<=0)return result;this.maxChain=Math.max(this.maxChain,chain,this.feverHitTotal);const before=this.bossHp,damage=Math.min(before,bossDamage(result.points)*(result.fever?this.boss.feverDamage:1));this.bossHp=Math.max(0,before-damage);this.events.push({type:'bossHit',damage,hp:this.bossHp,hole:ref.hole,id:ref.id});const from=bossGauge(before,this.boss.hp).stage,to=bossGauge(this.bossHp,this.boss.hp).stage;if(to>0&&to<from)this.events.push({type:'bossStageBreak',from,to,at:this.now});if(!this.berserk&&this.bossHp>0&&this.bossHp<=this.boss.hp*.3){this.berserk=true;this.events.push({type:'bossBerserk',at:this.now});}if(this.bossHp===0)this.finish('victory');return result;}
 finish(reason){if(this.finished)return;this.phaseTimes[this.phaseName]+=this.now-this.phaseSince;this.jobs=[];this.phaseAt=Infinity;super.finish(reason);}
}
