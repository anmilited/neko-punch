import {Game,RULES} from './engine.mjs';
import {Selection,sweep,valid,multiplier} from './chain.mjs';
export const SURVIVAL=Object.freeze({hp:100,trap:1,penalty:100,flight:280,warning:230,grace:5000,healLowHp:30,healLowFactor:.5,healMinGap:2500,healMinLife:2000,postThrow:650});
// All times are milliseconds. Keep Phase 2 board size, spawn cadence, caps and special rates.
export const BALANCE=Object.freeze({
 beginner:{trap:.06,heal:.22,gold:.05,ramp:.18,delay:[6000,8000],damage:5,recovery:35,healGap:8000,invuln:700,fireGap:500},
 normal:{trap:.11,heal:.20,gold:.045,ramp:.25,delay:[5000,7000],damage:8,recovery:30,healGap:8000,invuln:600,fireGap:500},
 hard:{trap:.15,heal:.18,gold:.04,ramp:.32,delay:[4000,6000],damage:10,recovery:30,healGap:7000,invuln:500,fireGap:450},
 demon:{trap:.19,heal:.16,gold:.035,ramp:.38,delay:[3000,5000],damage:15,recovery:25,healGap:6000,invuln:400,fireGap:350}
});
export class SurvivalGame extends Game{
 constructor(level,rng){super(level,rng);this.hp=SURVIVAL.hp;this.maxHp=SURVIVAL.hp;this.projectiles=[];this.reason=null;this.lastHealAt=0;this.nextFireAt=SURVIVAL.grace;this.nextDamageAt=0;}
 progress(at=this.now){return Math.min(1,at/(this.cfg.duration*1000));}
 healDeadline(){const b=BALANCE[this.level];return this.lastHealAt+Math.max(SURVIVAL.healMinGap,b.healGap*(this.hp<=SURVIVAL.healLowHp?SURVIVAL.healLowFactor:1));}
 spawn(at,forceHeal=false){if(this.finished)return null;const p=this.progress(at),b=BALANCE[this.level],empty=this.holes.filter(h=>!h.entity);const max=Math.min(this.holes.length,this.cfg.max+Math.floor(p*2));const guaranteed=forceHeal||at>=this.healDeadline();
  // A guaranteed heal may occupy one extra physical hole, without evicting a live entity or reducing the normal cap.
  if(!empty.length||(!guaranteed&&this.holes.length-empty.length>=max))return null;
  const h=empty[Math.min(empty.length-1,Math.floor(this.rng()*empty.length))],r=this.rng(),mix=Math.min(1,at/12000);let kind=guaranteed?'heal':'mouse';
  if(!guaranteed&&at>=4500){const healChance=at-this.lastHealAt>=SURVIVAL.healMinGap?Math.min(.55,b.heal*(this.hp<=SURVIVAL.healLowHp?2:1))*mix:0;const trapChance=b.trap*(.65+p*.35)*mix;if(r<healChance)kind='heal';else if(r<healChance+trapChance)kind='trap';else if(r<healChance+trapChance+b.gold*mix)kind='gold';}
  if(kind==='heal')this.lastHealAt=at;
  const life=Math.round(this.cfg.life*(1-b.ramp*.34*p)*(kind==='heal'?1.3:kind==='trap'?1.16:kind==='gold'?1.22:1));
  const latestAttackAt=kind==='mouse'?at+b.delay[1]:Infinity;
  const attackAt=kind==='mouse'?Math.max(SURVIVAL.grace,at+Math.round(b.delay[0]+(b.delay[1]-b.delay[0])*(.4*(1-p)+.6*this.rng()))):Infinity;
  const leaveAt=kind==='mouse'?attackAt+SURVIVAL.postThrow:at+Math.max(kind==='heal'?SURVIVAL.healMinLife:0,life)-RULES.fall;
  h.entity={id:this.nextId++,hole:h.id,kind,born:at,attackAt,latestAttackAt,leaveAt,endAt:leaveAt+RULES.fall,attacked:false,hitAt:null};this.spawned++;return h.entity;
 }
 phase(e){if(e&&e.hitAt===null&&this.now<e.leaveAt&&this.now>=e.born+RULES.rise&&this.now<e.attackAt&&this.now>=e.attackAt-SURVIVAL.warning)return 'warning';return super.phase(e);}
 finish(reason){if(this.finished)return;this.finished=true;this.reason=reason;this.projectiles.length=0;this.events.push({type:'finish',reason});}
 damage(amount,type,extra={}){if(this.finished)return 0;const before=this.hp;this.hp=Math.max(0,this.hp-amount);this.events.push({type,amount:before-this.hp,hp:this.hp,...extra});if(!this.hp)this.finish('death');return before-this.hp;}
 recover(){if(this.finished)return 0;const n=Math.min(BALANCE[this.level].recovery,this.maxHp-this.hp);this.hp+=n;return n;}
 land(p){if(this.finished)return 0;if(this.now<this.nextDamageAt){this.events.push({type:'impact',...p,amount:0,hp:this.hp,blocked:true});return 0;}this.nextDamageAt=this.now+BALANCE[this.level].invuln;return this.damage(BALANCE[this.level].damage,'impact',{...p,blocked:false});}
 // Chronological processing also covers dropped frames. Never launch a retired mouse.
 advance(t){if(this.finished)return;const end=this.cfg.duration*1000,goal=Math.max(this.now,Math.min(t,end)),b=BALANCE[this.level];
  while(!this.finished){let at=Math.min(goal,this.nextSpawn);if(this.holes.some(h=>!h.entity))at=Math.min(at,this.healDeadline());for(const h of this.holes){const e=h.entity;if(!e)continue;at=Math.min(at,e.hitAt!==null?e.hitAt+RULES.hit:e.endAt);if(e.hitAt===null&&!e.attacked)at=Math.min(at,e.attackAt);}
   for(const p of this.projectiles)at=Math.min(at,p.landAt);this.now=Math.max(this.now,at);
   if(this.now>=end){this.finish('time');break;}
   for(const h of this.holes){const e=h.entity;if(!e)continue;if(this.now>=(e.hitAt===null?e.endAt:e.hitAt+RULES.hit)){h.entity=null;continue;}
    if(e.hitAt!==null||e.attacked||e.attackAt>this.now)continue;
    // If a firing slot is unavailable inside this mouse's deadline, retire without a throw.
    if(this.now>=e.leaveAt){e.attackAt=Infinity;continue;}
    if(this.now<this.nextFireAt){const next=this.nextFireAt;if(next>(e.latestAttackAt??e.leaveAt-1)){e.attackAt=Infinity;continue;}e.attackAt=next;e.leaveAt=Math.max(e.leaveAt,next+SURVIVAL.postThrow);e.endAt=e.leaveAt+RULES.fall;continue;}
    e.attacked=true;this.nextFireAt=this.now+b.fireGap;const p={id:e.id,hole:h.id,at:this.now,landAt:this.now+SURVIVAL.flight};this.projectiles.push(p);this.events.push({type:'attack',...p});
   }
   const due=this.projectiles.filter(p=>p.landAt<=this.now);this.projectiles=this.projectiles.filter(p=>p.landAt>this.now);for(const p of due){if(this.finished)break;this.land(p);}
   if(!this.finished&&this.healDeadline()<=this.now)this.spawn(this.now,true);
   if(!this.finished&&this.nextSpawn<=this.now){this.spawn(this.now);this.nextSpawn=this.now+this.cfg.spawn*(1-b.ramp*this.progress())*(.85+.30*this.rng());}
   if(this.now>=goal)break;
  }
 }
 kind(ref){return this.holes[ref.hole]?.entity?.kind||'mouse';}
 trap(ref){if(!valid(this,ref)||this.kind(ref)!=='trap')return false;this.holes[ref.hole].entity.hitAt=this.now;const before=this.score;this.score=Math.max(0,before-SURVIVAL.penalty);this.damage(SURVIVAL.trap,'trap',{...ref,lost:before-this.score});return true;}
 claim(ref,points,chain=1,allowRise=false){const e=this.holes[ref.hole]?.entity;if(this.finished||!e||e.id!==ref.id||e.hitAt!==null||(!allowRise&&!valid(this,ref))||this.kind(ref)==='trap')return null;const kind=this.kind(ref);e.hitAt=this.now;let healed=0;if(kind==='heal')healed=this.recover();else{this.score+=points;this.hits++;}return {...ref,kind,points:kind==='heal'?0:points,healed,total:this.score,chain};}
}
export class SurvivalSelection extends Selection{
 constructor(id,a,target,game){super(id,a,target);this.segment=0;if(target&&game.kind(target)==='trap'&&game.trap(target)){this.trapped=true;this.target=null;this.segment++;}}
 contact(ref,game,onLock,onReset){if(!valid(game,ref))return;if(game.kind(ref)==='trap'){if(game.trap(ref)){this.refs.clear();this.target=null;this.trapped=true;this.segment++;onReset?.(ref);}return;}if(!this.refs.has(ref.id)){this.refs.set(ref.id,{...ref,segment:this.segment});onLock(ref,this.refs.size);}}
 move(b,cells,game,onLock,onReset){this.prune(game);if(game.finished)return false;const delta=Math.hypot(b.x-this.origin.x,b.y-this.origin.y);if(!this.drag&&delta<6){for(const r of sweep(cells,game,this.last,b))if(game.kind(r)==='trap')this.contact(r,game,onLock,onReset);this.last=b;return false;}
  if(!this.drag){this.drag=true;if(!this.trapped)this.last=this.origin;if(this.target)this.contact(this.target,game,onLock,onReset);}
  if(Math.hypot(b.x-this.last.x,b.y-this.last.y)<.5)return true;for(const r of sweep(cells,game,this.last,b)){if(game.finished)break;this.contact(r,game,onLock,onReset);}this.last=b;return true;
 }
 get streak(){return this.refs.size;}
}
export function commitSurvival(game,refs){const unique=new Map();for(const r of refs)if(valid(game,r)&&game.kind(r)!=='trap'&&!unique.has(r.id))unique.set(r.id,r);const counts=new Map();for(const r of unique.values())counts.set(r.segment??0,(counts.get(r.segment??0)||0)+1);const out=[];
 const award=(r,source=r,allowRise=false)=>{const n=counts.get(source.segment??0)||1;const v=game.claim(r,Math.round(RULES.points*multiplier(n)),n,allowRise);if(v)out.push(v);return v;};
 for(const r of unique.values()){const result=award(r);if(result?.kind==='gold'){// Snapshot normal targets, including those still rising; never touch either kitten or another gold.
   const sweepRefs=game.holes.filter(h=>h.entity&&h.entity.hitAt===null&&(h.entity.kind||'mouse')==='mouse').map(h=>({hole:h.id,id:h.entity.id}));for(const other of sweepRefs)award(other,unique.get(other.id)||r,true);
 }}return out;
}
