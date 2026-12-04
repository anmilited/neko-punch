import {SurvivalGame,BALANCE,SURVIVAL} from './survival.mjs?v=demon-rebalance-344';
import {RULES,project} from './engine.mjs';
// Boss-only tuning; never mutate LEVELS or BALANCE. HP calibrated with tests/boss-sim.mjs.
export const BOSS=Object.freeze({
 beginner:{name:'暴君デブにゃん王',art:0,hp:1400,feverDamage:.10,durationMs:6000,gaugeGainMultiplier:.70,warning:1000,obstacle:3000,chance:3500,step:230,refill:750,maxObstacles:1,first:'x',weights:{x:4,stripe:3,surround:2,wave:3,paw:4},density:.56,healFactor:1,berserkFactor:1},
 normal:{name:'ぐーたらデブ猫',art:1,hp:5500,feverDamage:.08,durationMs:5000,gaugeGainMultiplier:.60,warning:1000,obstacle:3500,chance:4000,step:230,refill:700,maxObstacles:1,pressure:{defenseRatio:.40,berserkBonus:.10,berserkMaxObstacles:1},first:'wave',weights:{wave:5,paw:5,rotate:3,x:2,stripe:2},density:.38,healFactor:1,berserkFactor:.92},
 hard:{name:'いじわるデブ猫',art:2,hp:12500,feverDamage:.05,durationMs:4000,gaugeGainMultiplier:.50,warning:1000,obstacle:4000,chance:4000,step:230,refill:650,maxObstacles:2,pressure:{defenseRatio:.60,berserkBonus:.10,berserkMaxObstacles:3},first:'checker',weights:{checker:4,rotate:4,stripe:4,surround:2,spiral:3,paw:3},density:.45,healFactor:1,berserkFactor:.9},
 demon:{name:'魔王デブ猫',art:3,hp:30000,feverDamage:.03,durationMs:3000,gaugeGainMultiplier:.40,warning:1000,obstacle:5000,chance:3500,step:230,refill:550,maxObstacles:5,pressure:{defenseRatio:.80,berserkBonus:.10,berserkMaxObstacles:10},first:'spiral',weights:{x:3,wave:2,checker:4,rotate:3,surround:4,paw:3,stripe:4,spiral:5},density:.49,healFactor:1,berserkFactor:.75,throwIntervalMultiplier:1.15,acornDefense:Object.freeze({damageMultiplier:.5,minInvulnMs:500}),recoveryFormation:Object.freeze({base:.15,step:.05,hardBonus:.15,cap:.45,directions:Object.freeze([['top',1],['bottom',1],['left',1],['right',1]])}),formationHeal:Object.freeze({min:2,max:3,weights:[1,1]})}
});
export const PATTERN_NAMES={x:'クロス陣形',wave:'ウェーブ陣形',checker:'市松陣形',rotate:'回転陣形',surround:'包囲陣形',paw:'肉球陣形',stripe:'ストライプ陣形',spiral:'スパイラル陣形',recovery:'回復特化X字陣形'};
export const isObstacle=pattern=>['x','checker','surround','stripe'].includes(pattern);
// Category targets refer to long-run formation counts, not a raw roll that is
// subsequently suppressed by the consecutive-defense guard. A run of defenses
// followed by one chance has expected length sum(q^i)+1, i=1..cap.
export function pressureSettings(boss,berserk=false){
 const p=boss.pressure;if(!p)return null;const target=Math.max(0,Math.min(.99,p.defenseRatio+(berserk?p.berserkBonus:0)));
 const cap=Math.max(berserk?p.berserkMaxObstacles:boss.maxObstacles,Math.ceil(target/(1-target)-1e-9));
 let lo=0,hi=1;for(let i=0;i<40;i++){const q=(lo+hi)/2;let sum=0,power=1;for(let j=0;j<cap;j++){power*=q;sum+=power;}if(sum<target/(1-target))lo=q;else hi=q;}
 return {target,cap,probability:target===0?0:target>=cap/(cap+1)?1:(lo+hi)/2};
}
function weightedPattern(choices,unit){let roll=unit*choices.reduce((sum,[,weight])=>sum+weight,0);return (choices.find(([,weight])=>(roll-=weight)<0)||choices.at(-1))[0];}

export function bossProject(n,w,h){return project(n,w,h*.76).map(p=>({...p,y:h*.49+(p.y-h*.76*.285)*.86,height:p.height*.86}));}
// Clockwise perimeter walk, reused for every inward layer of the spiral.
function perimeter(n,k=0){const end=n-1-k,ids=[];if(k>end)return ids;if(k===end)return [k*n+k];for(let c=k;c<=end;c++)ids.push(k*n+c);for(let r=k+1;r<=end;r++)ids.push(r*n+end);for(let c=end-1;c>=k;c--)ids.push(end*n+c);for(let r=end-1;r>k;r--)ids.push(r*n+k);return ids;}
export const isHardDefense=pattern=>pattern==='checker'||pattern==='stripe';
export function recoveryProbability(cfg,last,drought){return last==='recovery'?0:Math.min(cfg.cap,cfg.base+cfg.step*drought+(isHardDefense(last)?cfg.hardBonus:0));}
export function recoveryRegion(n,hole){const r=Math.floor(hole/n),c=hole%n;if(r===c||r+c===n-1)return null;return r<c?(r+c<n-1?'top':'right'):(r+c<n-1?'left':'bottom');}
export function formation(n,pattern,density=.45,direction=null){
 if(pattern==='recovery')return formation(n,'x',density).map(j=>recoveryRegion(n,j.hole)===direction&&direction!==null?{...j,kind:'heal',step:0}:j);
 const all=Array.from({length:n*n},(_,id)=>({id,r:Math.floor(id/n),c:id%n})),mid=(n-1)/2,edge=perimeter(n).map(id=>all[id]);
 const seen=new Set(),order=[];let traps=0;const put=(p,kind,step)=>{if(!p||seen.has(p.id))return;seen.add(p.id);order.push({hole:p.id,kind,step});if(kind==='trap')traps++;};
 const max=Math.min(n*n-2,Math.max(1,Math.floor(n*n*density))),trap=(p,step)=>put(p,traps<max?'trap':'mouse',step);
 if(pattern==='x'){
  for(let k=0;k<Math.ceil(n/2);k++)for(const [r,c] of [[k,k],[k,n-1-k],[n-1-k,k],[n-1-k,n-1-k]])trap(all[r*n+c],k);
 }else if(pattern==='stripe'){
  for(const p of all)if(p.r%2===1&&p.c!==0)trap(p,p.r);else put(p,'mouse',p.r);
 }else if(pattern==='wave'){
  for(const p of all)put(p,'mouse',p.c+Math.round((Math.sin(p.r/(n-1)*Math.PI*2)+1)*1.5));
 }else if(pattern==='rotate'){
  edge.forEach((p,i)=>put(p,'mouse',Math.floor(i/Math.max(1,Math.floor(n/3)))));
 }else if(pattern==='surround'){
  edge.forEach((p,i)=>{if((p.r===0||p.r===n-1)&&Math.abs(p.c-mid)<=.5)return;trap(p,Math.floor(i/3));});
 }else if(pattern==='checker'){
  for(const p of all)if((p.r+p.c)%2===0)trap(p,p.r);else put(p,'mouse',p.r);
 }else if(pattern==='spiral'){
  const ids=Array.from({length:Math.ceil(n/2)},(_,k)=>perimeter(n,k)).flat();ids.forEach((id,i)=>put(all[id],'mouse',Math.floor(i/Math.max(1,Math.floor(n*n/18)))));
 }else if(pattern==='paw'){
  // Pad plus four toe ovals. Small grids use a simplified paw silhouette.
  for(const p of all){const x=(p.c-mid)/mid,y=(p.r-mid)/mid;
   const pad=(x/.82)**2+((y-.42)/.65)**2<=1;
   const toe=[[-.78,-.27],[-.3,-.72],[.3,-.72],[.78,-.27]].some(([a,b])=>((x-a)/.29)**2+((y-b)/.36)**2<=1);
   if(n===3?!(p.r===1&&p.c!==1):pad||toe)put(p,'mouse',pad?0:1+Math.floor(p.c/2));}
 }else throw Error('Unknown boss formation: '+pattern);
 if(isObstacle(pattern))for(const p of all)put(p,'mouse',Math.floor(p.c/2));
 return order.sort((a,b)=>a.step-b.step);
}
export function bossDamage(points){return Math.max(1,Math.round(10*points/RULES.points));}
// A single continuous HP value, split into three display layers. Snap only near integer boundaries.
export function bossGauge(hp,max){const r=Math.max(0,Math.min(1,hp/max)),raw=r*3,nearest=Math.round(raw),v=nearest>0&&Math.abs(raw-nearest)<1e-10?nearest:raw,n=Math.ceil(v);return {stage:n,fill:n?Math.max(0,Math.min(1,v-n+1)):0,ratio:r};}
export class BossGame extends SurvivalGame{
 constructor(level,rng){super(level,rng);this.cfg={...this.cfg,duration:180};this.boss=BOSS[level];this.bossHp=this.boss.hp;this.berserk=false;this.phaseName='warning';this.pattern=null;this.cycle=0;this.phaseAt=0;this.jobs=[];this.maxChain=0;this.phaseSince=0;this.phaseTimes={normal:0,warning:0,obstacle:0,chance:0,fever:0};this.obstacleRun=0;this.formationCount=0;this.patternCounts={};this.goldPending=false;this.formationHistory=[];this.recoveryDrought=0;this.recoveryDirection=null;this.recoveryDeployedFor=-1;this.beginWarning();}
 get throwIntervalMs(){return super.throwIntervalMs*(this.boss.throwIntervalMultiplier??1);}
 get acornDamage(){return super.acornDamage*(this.boss.acornDefense?.damageMultiplier??1);}
 get acornInvulnMs(){return Math.max(super.acornInvulnMs,this.boss.acornDefense?.minInvulnMs??0);}
 get feverDurationMs(){return this.boss.durationMs;}
 get feverGaugeGainMultiplier(){return this.boss.gaugeGainMultiplier;}
 healDeadline(){if(this.boss.formationHeal)return Infinity;return this.lastHealAt+(super.healDeadline()-this.lastHealAt)*this.boss.healFactor;}
 setPhase(name,delay){this.phaseTimes[this.phaseName]+=this.now-this.phaseSince;this.phaseName=name;this.phaseSince=this.now;this.phaseAt=this.now+delay;this.events.push({type:'bossPhase',phase:name,pattern:this.pattern,at:this.now,...(this.pattern==='recovery'?{recoveryDirection:this.recoveryDirection}:{})});}
 retire(e){if(!e||e.hitAt!==null||e.retiring)return;e.retiring=true;e.attackAt=Infinity;e.leaveAt=this.now;e.endAt=this.now+RULES.fall;}
 clearFormation(){this.jobs=[];for(const h of this.holes)if((h.entity?.formation&&h.entity.kind==='trap')||h.entity?.recoveryHeal)this.retire(h.entity);}
 beginWarning(){const b=this.boss,cfg=b.recoveryFormation,prev=cfg?this.formationHistory.at(-1):this.pattern,pressure=pressureSettings(b,this.berserk);
  this.recoveryDirection=null;
  if(cfg){const last=this.formationHistory.at(-1),prob=recoveryProbability(cfg,last,this.recoveryDrought);
   if(this.rng()<prob){this.pattern='recovery';this.recoveryDirection=weightedPattern(cfg.directions,this.rng());
    // Reserve the entire chosen region during the existing 1-second warning. Retire naturally;
    // already launched projectiles remain authoritative and no occupied entity is overwritten.
    for(const h of this.holes)if(recoveryRegion(this.cfg.n,h.id)===this.recoveryDirection)this.retire(h.entity);
    this.cycle++;this.setPhase('warning',b.warning);return;
   }
  }
  if(!pressure){ // Beginner already exceeds the requested ratio; preserve its exact legacy draw.
   let choices=Object.entries(b.weights).filter(([p])=>p!==prev&&(!isObstacle(p)||this.obstacleRun<b.maxObstacles));
   if(!choices.length)choices=Object.entries(b.weights).filter(([p])=>!isObstacle(p));
   const unit=this.rng();this.pattern=this.cycle===0?b.first:weightedPattern(choices,unit);
  }else{
   const entries=Object.entries(b.weights).filter(([p])=>!cfg||!isHardDefense(this.formationHistory.at(-1))||!isHardDefense(p)),defense=entries.filter(([p])=>isObstacle(p)),chance=entries.filter(([p])=>!isObstacle(p));
   const q=this.obstacleRun>=pressure.cap?0:pressure.probability,unit=this.rng(),defend=unit<q;
   const category=defend?defense:chance,eligible=category.filter(([p])=>p!==prev);
   // One RNG draw selects both category and its conditional weighted pattern.
   this.pattern=weightedPattern(eligible.length?eligible:category,defend?unit/q:(unit-q)/(1-q));
  }this.cycle++;
  this.setPhase('warning',b.warning);
 }
 plan(pattern,duration){const list=formation(this.cfg.n,pattern,this.boss.density,this.recoveryDirection).filter(j=>j.kind!=='heal'),last=Math.max(1,...list.map(x=>x.step));this.jobs=list.map(j=>({...j,at:this.now+Math.round(j.step*Math.min(this.boss.step,(duration-650)/last)),until:this.now+duration-300}));}
 nextPhase(){const b=this.boss;if(this.phaseName==='warning'){const obstacle=isObstacle(this.pattern),duration=obstacle?b.obstacle:b.chance;if(this.pattern!=='recovery')this.obstacleRun=obstacle?this.obstacleRun+1:0;this.formationCount++;if(b.recoveryFormation){this.formationHistory.push(this.pattern);this.recoveryDrought=this.pattern==='recovery'?0:this.recoveryDrought+1;}this.patternCounts[this.pattern]=(this.patternCounts[this.pattern]||0)+1;this.setPhase(obstacle?'obstacle':'chance',duration);this.plan(this.pattern,duration);if(this.pattern==='recovery')this.spawnRecoveryRegion();else if(b.formationHeal)this.spawnFormationHeals();return;}
  this.clearFormation();this.beginWarning();
 }
 // A recovery region is a single deployment, not an auto-heal or repeating spawn.
 spawnRecoveryRegion(){if(this.finished||this.feverActive||this.pattern!=='recovery'||this.phaseName!=='chance'||!this.boss.recoveryFormation||this.recoveryDeployedFor===this.formationCount)return;
  this.recoveryDeployedFor=this.formationCount;
  // The entire region was reserved in warning; no new jobs target these holes.
  // At the deployment boundary, discard any residual old occupant, never overwrite a live recovery ID.
  for(const h of this.holes)if(recoveryRegion(this.cfg.n,h.id)===this.recoveryDirection){h.entity=null;this.placeFormationHeal(h,true);}
 }

 placeFormationHeal(h,recoveryHeal=false){const b=BALANCE[this.level],at=this.now,life=Math.max(SURVIVAL.healMinLife,Math.round(this.cfg.life*(1-b.ramp*.34*this.progress(at))*1.3));
  h.entity={id:this.nextId++,hole:h.id,kind:'heal',born:at,attackAt:Infinity,latestAttackAt:Infinity,leaveAt:recoveryHeal?this.phaseAt:at+life-RULES.fall,endAt:recoveryHeal?this.phaseAt+RULES.fall:at+life,attacked:false,hitAt:null,...(recoveryHeal?{recoveryHeal:true}:{})};this.spawned++;this.lastHealAt=at;
 }
 // Demon only: one quota per deployed formation, never a refill or HP-dependent rescue.
 spawnFormationHeals(){const cfg=this.boss.formationHeal;if(!cfg||this.finished||this.feverActive)return;
  const counts=Array.from({length:cfg.max-cfg.min+1},(_,i)=>[cfg.min+i,cfg.weights[i]]),count=weightedPattern(counts,this.rng());
  const traps=new Set(this.jobs.filter(j=>j.kind==='trap').map(j=>j.hole));
  for(let i=0;i<count;i++){const empty=this.holes.filter(h=>!h.entity),preferred=empty.filter(h=>!traps.has(h.id)),pool=preferred.length?preferred:empty;if(!pool.length)break;
   const h=pool[Math.min(pool.length-1,Math.floor(this.rng()*pool.length))];this.placeFormationHeal(h);
  }
 }
 // Keep the original special-entity cadence and healing guarantee, but ordinary mice/traps
 // are exclusively created by coordinate jobs. Pending gold replaces a future mouse slot.
 spawn(at,forceHeal=false){if(this.finished||this.feverActive)return null;if(!this.boss.formationHeal&&(forceHeal||at>=this.healDeadline()))return super.spawn(at,true);if(forceHeal)return null;
  const b=BALANCE[this.level],mix=Math.min(1,at/12000),p=this.progress(at);if(at<4500)return null;const roll=this.rng(),heal=at-this.lastHealAt>=SURVIVAL.healMinGap?Math.min(.55,b.heal*(this.hp<=SURVIVAL.healLowHp?2:1))*mix:0,trap=b.trap*(.65+p*.35)*mix;
  if(roll<heal&&!this.boss.formationHeal)return super.spawn(at,true);if(roll>=heal+trap&&roll<heal+trap+b.gold*mix)this.goldPending=true;return null;
 }
 place(j){if(this.pattern==='recovery'&&this.boss.recoveryFormation&&recoveryRegion(this.cfg.n,j.hole)===this.recoveryDirection)return false;const h=this.holes[j.hole];if(h.entity){if(j.kind==='trap'&&h.entity.kind==='mouse'&&!h.entity.retiring&&h.entity.hitAt===null)this.retire(h.entity);return false;}
  // Always reserve at least one hole for guaranteed healing. No all-trap board.
  if(this.holes.filter(h=>!h.entity).length<=(this.boss.formationHeal?.max??1))return false;
  if(j.kind==='trap'&&this.holes.filter(h=>h.entity?.kind==='trap'&&!h.entity.retiring&&h.entity.hitAt===null).length>=Math.max(1,Math.floor(this.holes.length*this.boss.density)))return false;
  const at=this.now,b=BALANCE[this.level],trap=j.kind==='trap',gold=!trap&&this.goldPending&&!this.holes.some(h=>h.entity?.kind==='gold'&&h.entity.hitAt===null&&!h.entity.retiring),kind=gold?'gold':j.kind;
  if(gold)this.goldPending=false;const attackAt=trap||gold?Infinity:Math.max(SURVIVAL.grace,at+b.delay[0]+Math.round(this.rng()*(b.delay[1]-b.delay[0]))),leaveAt=trap?this.phaseAt:gold?at+Math.round(this.cfg.life*(1-b.ramp*.34*this.progress())*1.22)-RULES.fall:attackAt+SURVIVAL.postThrow;
  h.entity={id:this.nextId++,hole:h.id,kind,born:at,attackAt,latestAttackAt:trap||gold?Infinity:Math.max(SURVIVAL.grace,at+b.delay[1]),leaveAt,endAt:leaveAt+RULES.fall,attacked:false,hitAt:null,formation:true};this.spawned++;return true;
 }
 runJobs(){const pending=[];for(const j of this.jobs){if(j.at>this.now){pending.push(j);continue;}if(this.now>=j.until)continue;if(!this.place(j)){j.at=this.now+100;pending.push(j);}else if(j.kind==='mouse'){j.at=this.now+this.boss.refill;pending.push(j);}}this.jobs=pending;}
 advance(t){if(this.finished)return;const goal=Math.max(this.now,Math.min(t,this.cfg.duration*1000));while(!this.finished){const boundary=Math.min(goal,this.phaseAt,...this.jobs.map(j=>j.at),this.feverActive?this.feverUntil:Infinity);super.advance(boundary);if(this.finished)break;if(!this.feverActive&&this.now>=this.phaseAt)this.nextPhase();if(!this.feverActive)this.runJobs();if(this.now>=goal)break;}}
 startFever(){if(this.finished||this.feverActive)return;this.clearFormation();this.goldPending=false;super.startFever();this.setPhase('fever',Infinity);}
 endFever(){if(!this.feverUntil)return;super.endFever();this.beginWarning();}
 claim(ref,points,chain=1,allowRise=false){const result=super.claim(ref,points,chain,allowRise);if(!result||result.points<=0)return result;this.maxChain=Math.max(this.maxChain,chain,this.feverHitTotal);const before=this.bossHp,damage=Math.min(before,bossDamage(result.points)*(result.fever?this.boss.feverDamage:1));this.bossHp=Math.max(0,before-damage);this.events.push({type:'bossHit',damage,hp:this.bossHp,hole:ref.hole,id:ref.id});const from=bossGauge(before,this.boss.hp).stage,to=bossGauge(this.bossHp,this.boss.hp).stage;if(to>0&&to<from)this.events.push({type:'bossStageBreak',from,to,at:this.now});if(!this.berserk&&this.bossHp>0&&this.bossHp<=this.boss.hp*.3){this.berserk=true;this.events.push({type:'bossBerserk',at:this.now});}if(this.bossHp===0)this.finish('victory');return result;}
 finish(reason){if(this.finished)return;this.phaseTimes[this.phaseName]+=this.now-this.phaseSince;this.jobs=[];this.goldPending=false;this.phaseAt=Infinity;this.formationHistory=[];this.recoveryDrought=0;this.recoveryDirection=null;this.recoveryDeployedFor=-1;for(const h of this.holes)if(h.entity?.recoveryHeal)h.entity=null;super.finish(reason);}
}
