export const LEVELS = Object.freeze({
  beginner:{label:'びぎにゃー',n:3, duration:60,spawn:650,life:1550,max:3},
  normal:{label:'ふつう',n:5,duration:60,spawn:440,life:1380,max:5},
  hard:{label:'むずかしい',n:7,duration:60,spawn:300,life:1160,max:8},
  demon:{label:'魔王',n:10,duration:60,spawn:180,life:980,max:12}
});
export const RULES=Object.freeze({points:100,rise:150,fall:180,hit:180,attackRatio:.69});
export class Game {
  constructor(level='normal',rng=Math.random){this.cfg=LEVELS[level];if(!this.cfg)throw Error('unknown level');this.level=level;this.rng=rng;this.holes=Array.from({length:this.cfg.n**2},(_,id)=>({id,entity:null}));this.nextId=1;this.score=0;this.hits=0;this.spawned=0;this.now=0;this.nextSpawn=0;this.finished=false;this.events=[];}
  get remaining(){return Math.max(0,this.cfg.duration*1000-this.now);}
  spawn(at){const empty=this.holes.filter(h=>!h.entity);if(!empty.length||this.holes.filter(h=>h.entity).length>=this.cfg.max)return null;const h=empty[Math.min(empty.length-1,Math.floor(this.rng()*empty.length))];h.entity={id:this.nextId++,hole:h.id,born:at,attackAt:at+this.cfg.life*RULES.attackRatio,leaveAt:at+this.cfg.life-RULES.fall,endAt:at+this.cfg.life,attacked:false,hitAt:null};this.spawned++;return h.entity;}
  advance(t){if(this.finished)return;const goal=Math.max(this.now,Math.min(t,this.cfg.duration*1000));while(this.nextSpawn<=goal&&this.nextSpawn<this.cfg.duration*1000){this.expire(this.nextSpawn);this.spawn(this.nextSpawn);this.nextSpawn+=this.cfg.spawn*(.85+.30*this.rng());}this.expire(goal);this.now=goal;if(this.remaining===0){this.finished=true;this.events.push({type:'finish'});}}
  expire(t){for(const h of this.holes){const e=h.entity;if(!e)continue;if(e.hitAt===null&&!e.attacked&&t>=e.attackAt){e.attacked=true;this.events.push({type:'attack',id:e.id,hole:h.id});}if(t>=(e.hitAt===null?e.endAt:e.hitAt+RULES.hit))h.entity=null;}}
  phase(e){if(!e)return 'empty';if(e.hitAt!==null)return 'hit';if(this.now>=e.leaveAt)return 'fall';if(this.now<e.born+RULES.rise)return 'rise';if(this.now>=e.attackAt)return 'attacked';if(this.now>=e.attackAt-150)return 'warning';return 'idle';}
  visibility(e){const p=this.phase(e);if(p==='empty')return 0;if(p==='rise')return Math.max(0,Math.min(1,(this.now-e.born)/RULES.rise));if(p==='fall')return Math.max(0,(e.endAt-this.now)/RULES.fall);if(p==='hit')return Math.max(0,1-(this.now-e.hitAt)/RULES.hit);return 1;}
  hit(hole,id){const e=this.holes[hole]?.entity;if(this.finished||!e||e.id!==id||e.hitAt!==null||this.visibility(e)<=.08)return false;e.hitAt=this.now;this.score+=RULES.points;this.hits++;this.events.push({type:'hit',id,hole});return true;}
  drain(){return this.events.splice(0);}
}
// Identical projected cells are used for drawing and picking. No hidden larger hitboxes.
export function project(n,w,h){const a=[];const top=h*.285,bottom=h*.72;const near=Math.min(w*.96,h*1.43),far=near*.65;for(let r=0;r<n;r++){const t=r/(n-1),p=(Math.exp(t*1.12)-1)/(Math.exp(1.12)-1);const span=far+(near-far)*p;const step=span/n;const y=top+(bottom-top)*p;const height=Math.min(step*.55,(bottom-top)/(n-1)*.65);for(let c=0;c<n;c++){a.push({id:r*n+c,x:w/2+(c-(n-1)/2)*step,y,step,width:step*.96,height,depth:p});}}return a;}
export function pick(cells,x,y,game){for(let i=cells.length-1;i>=0;i--){const p=cells[i],e=game.holes[p.id].entity;if(!e||e.hitAt!==null)continue;const v=game.visibility(e),mw=p.width*.78,mh=mw*.95,base=p.y+p.height*.12;if(v<=.08)continue;const top=base-mh*v; // projected visible sprite and hole surface
if(x>=p.x-mw*.56&&x<=p.x+mw*.56&&y>=top&&y<=base+p.height*.25)return {hole:p.id,id:e.id};}return null;}
