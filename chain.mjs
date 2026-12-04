// Phase 1.2: logical selection and independent optical timeline.
export const MULTIPLIERS=[[10,5],[6,3],[4,2],[2,1.5],[1,1]];
export const multiplier=n=>MULTIPLIERS.find(([min])=>n>=min)?.[1]??1;
export const valid=(game,ref)=>{const e=game?.holes[ref.hole]?.entity;return !!(e&&!e.retiring&&!game.finished&&e.id===ref.id&&e.hitAt===null&&game.visibility(e)>.08);};
export function sweep(cells,game,a,b){
 const hits=[];for(const p of cells){const e=game.holes[p.id].entity;if(!e||!valid(game,{hole:p.id,id:e.id}))continue;
 const mw=p.width*.78,base=p.y+p.height*.12,slack=Math.min(4,p.width*.055),bounds=[[p.x-mw*.56-slack,p.x+mw*.56+slack],[base-mw*.95*game.visibility(e)-slack,base+p.height*.25+slack]];
 let lo=0,hi=1;for(let i=0;i<2;i++){const k=i?'y':'x',d=b[k]-a[k],v=a[k],[l,r]=bounds[i];if(Math.abs(d)<1e-8){if(v<l||v>r){lo=2;break;}}else{const t1=(l-v)/d,t2=(r-v)/d;lo=Math.max(lo,Math.min(t1,t2));hi=Math.min(hi,Math.max(t1,t2));}}
 if(lo<=hi)hits.push({hole:p.id,id:e.id,t:lo});}
 return hits.sort((a,b)=>a.t-b.t||b.hole-a.hole);
}
export function commitChain(game,refs,base){
 const unique=new Map();for(const r of refs)if(valid(game,r)&&!unique.has(r.id))unique.set(r.id,r);
 const count=unique.size,points=Math.round(base*multiplier(count)),out=[];
 for(const r of unique.values())if(game.hit(r.hole,r.id)){game.score+=points-base;out.push({hole:r.hole,id:r.id,points,total:game.score,chain:count});}
 return out;
}
export class Selection{
 constructor(id,a,target){this.pointer=id;this.origin=a;this.last=a;this.target=target;this.drag=false;this.refs=new Map();this.points=[a];}
 prune(game){for(const [id,r] of this.refs)if(!valid(game,r))this.refs.delete(id);}
 move(b,cells,game,onLock){this.prune(game);if(!this.drag&&Math.hypot(b.x-this.origin.x,b.y-this.origin.y)<6)return false;
 if(!this.drag){this.drag=true;this.last=this.origin;if(this.target&&valid(game,this.target)){this.refs.set(this.target.id,this.target);onLock(this.target,this.refs.size);}}
 if(Math.hypot(b.x-this.last.x,b.y-this.last.y)<.5)return true;
 for(const r of sweep(cells,game,this.last,b))if(!this.refs.has(r.id)){this.refs.set(r.id,r);onLock(r,this.refs.size);}
 this.last=b;return true;}
 finish(game){this.prune(game);return [...this.refs.values()];}
}
const limit=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const fade=x=>{x=limit(x);return x*x*(3-2*x)};
const colors=['#ff55b9','#b77aff','#41eaff','#ffcf56'];
export class LightTrail{
 constructor(random=Math.random){this.intensity=1;this.random=random;this.active=null;this.releases=[];this.sparks=[];this.pool=[];this.locks=[];this.banners=[];this.halos=[];this.atlas=null;}
 reset(){this.intensity=1;this.active=null;this.releases.length=0;this.sparks.length=0;this.locks.length=0;this.banners.length=0;this.halos.length=0;this.pool.length=0;}
 start(p,t){this.active={points:[{...p,t}],last:p,lastAt:t,at:t,count:0,velocity:0,phase:this.random()*6,emitAt:t,intensity:this.intensity};}
 mark(p,t,count,id){this.locks.push({x:p.x,y:p.y-p.width*.24,size:Math.max(24,p.width*.72),t,count,id});this.scatter(p.x,p.y-p.width*.24,t,12+Math.min(18,count*2),2+count*.1);}
 scatter(x,y,t,n,power){for(let i=0;i<n*(1+(this.intensity-1)*1.5)&&this.sparks.length<1800;i++){const a=this.random()*Math.PI*2,s=(.06+this.random()*.22)*power,o=this.pool.pop()||{};Object.assign(o,{fever:this.intensity>1,x,y,t,life:280+this.random()*440,vx:Math.cos(a)*s,vy:Math.sin(a)*s,size:6+this.random()*12,kind:i%7===0?2:i%3===0?1:0,color:(i+Math.floor(t/70))%4});this.sparks.push(o);}}
 move(p,t,count){const a=this.active;if(!a)return;const last=a.points.at(-1),d=Math.hypot(p.x-last.x,p.y-last.y),dt=Math.max(8,t-a.lastAt);a.velocity=.65*a.velocity+.35*Math.min(4,d/dt);a.count=count;a.last=p;a.intensity=this.intensity;
 if(d>1.2){a.lastAt=t;const n=Math.min(90,Math.ceil(d/6)),from=Math.max(last.t,t-90);for(let i=1;i<=n;i++){const q=i/n,x=last.x+(p.x-last.x)*q,y=last.y+(p.y-last.y)*q;a.points.push({x,y,t:from+(t-from)*q});if(i%3===0)this.scatter(x,y,t,2+Math.min(4,Math.floor(count/2)),1+a.velocity*.22);}}
 if(a.points.length>320)a.points.splice(0,a.points.length-320);}
 cancel(){this.active=null;this.locks.length=0;}
 release(t,count,w,h,sprite){const a=this.active;this.active=null;this.locks.length=0;if(!a)return;const points=a.points.slice(),lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));const total=lengths.at(-1);const visual=this.flow(a,t);this.releases.push({...a,points,lengths,total,visual,t,count,life:(650+Math.min(180,count*12))*(1+((a.intensity??1)-1)*.45),pulse:Math.min(280,100+count*12)});
 for(let i=0;i<points.length;i+=Math.max(1,Math.ceil(points.length/44)))this.scatter(points[i].x,points[i].y,t+Math.min(220,(lengths[i]/(total||1))*220),3+Math.min(4,count),1.4+count*.12);
 if(count>1){this.banners.push({t,w,h,count,sprite});this.halos.push({t,x:w*.5,y:h*.46,size:Math.min(w,h)*(.55+Math.min(1,count*.07)),count});}}
 textures(){if(this.atlas)return this.atlas;this.atlas=colors.map(color=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'#fff');r.addColorStop(.10,'#fff');r.addColorStop(.24,color);r.addColorStop(.53,color+'55');r.addColorStop(1,color+'00');g.fillStyle=r;g.fillRect(0,0,128,128);return c;});return this.atlas;}
 glow(ctx,x,y,s,color,alpha=1){ctx.globalAlpha=limit(alpha);ctx.drawImage(this.textures()[color%4],x-s/2,y-s/2,s,s);}
 flare(ctx,x,y,s,color,alpha){this.glow(ctx,x,y,s*2.5,color,alpha*.8);ctx.save();ctx.translate(x,y);ctx.globalAlpha=limit(alpha);ctx.fillStyle='#fffde9';ctx.beginPath();ctx.moveTo(0,-s);ctx.quadraticCurveTo(s*.09,-s*.09,s*.72,0);ctx.quadraticCurveTo(s*.09,s*.09,0,s);ctx.quadraticCurveTo(-s*.09,s*.09,-s*.72,0);ctx.quadraticCurveTo(-s*.09,-s*.09,0,-s);ctx.fill();ctx.restore();}
 // Render-only history: time-decaying, distance-resampled spline. Input selection stays untouched.
 flow(a,t){
  const age=Math.max(0,t-a.lastAt),speed=a.velocity*Math.exp(-age/150),window=390+Math.min(420,speed*170),budget=130+Math.min(520,speed*210)+Math.min(130,a.count*12);
  if(age>=window)return [];
  const raw=[{...a.last,t:a.lastAt}],src=a.points;let length=0;
  for(let i=src.length-1;i>=0;i--){const p=src[i],b=raw.at(-1),d=Math.hypot(p.x-b.x,p.y-b.y);if(d<.5)continue;
   const k=Math.min(1,(budget-length)/d,limit((b.t-(t-window))/Math.max(1,b.t-p.t)));if(k<=0)break;
   raw.push({x:b.x+(p.x-b.x)*k,y:b.y+(p.y-b.y)*k,t:b.t+(p.t-b.t)*k});length+=d*k;if(k<1||length>=budget)break;
  }
  raw.reverse();if(raw.length<2)return [];
  // Local Hermite interpolation avoids sharp joins; tangents are limited at reversals.
  const out=[],cat=(a,b,c,d,u)=>.5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u*u*u);
  for(let i=0;i<raw.length-1;i++){const p=raw[Math.max(0,i-1)],b=raw[i],c=raw[i+1],d=raw[Math.min(raw.length-1,i+2)],n=Math.max(1,Math.ceil(Math.hypot(c.x-b.x,c.y-b.y)/7));
   for(let j=0;j<n;j++){const u=j/n,x=cat(p.x,b.x,c.x,d.x,u),y=cat(p.y,b.y,c.y,d.y,u),pad=3+Math.hypot(c.x-b.x,c.y-b.y)*.18;out.push({x:limit(x,Math.min(b.x,c.x)-pad,Math.max(b.x,c.x)+pad),y:limit(y,Math.min(b.y,c.y)-pad,Math.max(b.y,c.y)+pad),t:b.t+(c.t-b.t)*u});}}
  out.push({...raw.at(-1)});let dist=0;for(let i=0;i<out.length;i++){if(i)dist+=Math.hypot(out[i].x-out[i-1].x,out[i].y-out[i-1].y);out[i].d=dist;}
  const total=dist||1;
  return out.map((p,i)=>{const u=p.d/total,prev=out[Math.max(0,i-1)],next=out[Math.min(out.length-1,i+1)],dx=next.x-prev.x,dy=next.y-prev.y,n=Math.hypot(dx,dy)||1;
   const life=fade(1-(t-p.t)/window),wave=Math.sin(p.d*.033-t*.012+a.phase)*Math.sin(Math.PI*u)*Math.min(5,1.3+speed*1.6)*life;
   return {x:p.x-dy/n*wave,y:p.y+dx/n*wave,u,alpha:life*fade(u*2.4),width:(11+Math.min(24,a.count*2.1)+Math.min(10,speed*3))*(a.intensity??1)*Math.pow(u,.64)*Math.sqrt(life)*(.91+.09*Math.sin(p.d*.045-t*.014+a.phase)),d:p.d};});
 }
 // One continuous variable-width silhouette per layer. Gradient strips have shared edges, not round segment caps.
 strip(ctx,pts,scale,opacity,phase,white=false){
  const edge=(p,i,sign)=>{const b=pts[Math.max(0,i-1)],c=pts[Math.min(pts.length-1,i+1)];let dx=c.x-b.x,dy=c.y-b.y,n=Math.hypot(dx,dy);if(n<.01){dx=c.x-p.x;dy=c.y-p.y;n=Math.hypot(dx,dy)||1;}return [p.x-sign*dy/n*p.width*scale,p.y+sign*dx/n*p.width*scale];};
  const left=pts.map((p,i)=>edge(p,i,1)),right=pts.map((p,i)=>edge(p,i,-1));
  const rgb=(p)=>{const k=p.d*.009-phase,h=((k%4)+4)%4,i=Math.floor(h),u=h-i;const a=[255,85,185],b=[183,122,255],c=[65,234,255],d=[255,207,86],cs=[a,b,c,d],v=cs[i].map((x,j)=>Math.round(x+(cs[(i+1)%4][j]-x)*u));return `rgba(${white?'255,250,255':v.join(',')},${limit(p.alpha*opacity)})`;};
  for(let i=0;i<pts.length-1;){let j=Math.min(pts.length-1,i+5);while(j>i+1&&Math.hypot(pts[j].x-pts[i].x,pts[j].y-pts[i].y)<(pts[j].d-pts[i].d)*.55)j--;
   const a=pts[i],b=pts[j];if(Math.hypot(b.x-a.x,b.y-a.y)<.01){i=j;continue;}const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y);g.addColorStop(0,rgb(a));g.addColorStop(1,rgb(b));ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(...left[i]);for(let k=i+1;k<=j;k++)ctx.lineTo(...left[k]);for(let k=j;k>=i;k--)ctx.lineTo(...right[k]);ctx.closePath();ctx.fill();i=j;
  }
 }
 ribbon(ctx,a,t,released=false){const q=released?limit((t-a.t)/a.life):0,alpha=1-fade(q),phase=t*.003+a.phase,gain=(a.intensity??1)>1?(this.lightGain??1):1;
  let pts=released?a.visual:this.flow(a,t);if(released&&pts.length){const head=pts.at(-1),pull=.72*fade(q);pts=pts.map(p=>({...p,x:p.x+(head.x-p.x)*pull*(1-p.u),y:p.y+(head.y-p.y)*pull*(1-p.u),width:p.width*(1-.7*fade(q)),alpha:p.alpha*alpha}));}
  ctx.save();ctx.globalAlpha=1;
  if(pts.length>1){ctx.globalCompositeOperation='screen';this.strip(ctx,pts,2.8+q*2,.10*gain,phase);this.strip(ctx,pts,1.8+q,.16*gain,phase+.15);ctx.globalCompositeOperation='source-over';this.strip(ctx,pts,1,.57,phase);ctx.globalCompositeOperation='screen';this.strip(ctx,pts,.48,.30*(.6+.4*gain),phase+.5);this.strip(ctx,pts,.17,.91*(.35+.65*gain),phase,true);if((a.intensity??1)>1.3){ctx.save();ctx.globalCompositeOperation='screen';ctx.lineCap='round';ctx.lineJoin='round';for(let j=0;j<2;j++){ctx.beginPath();for(let i=0;i<pts.length;i+=3){const p=pts[i],n=pts[Math.min(pts.length-1,i+1)],v=pts[Math.max(0,i-1)],dx=n.x-v.x,dy=n.y-v.y,len=Math.hypot(dx,dy)||1,off=Math.sin(i*1.7+t*.018+j*3)*p.width*.72;const x=p.x-dy/len*off,y=p.y+dx/len*off;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}ctx.globalAlpha=.32*alpha;ctx.strokeStyle=j?'#72f7ff':'#ffe980';ctx.lineWidth=4;ctx.stroke();ctx.globalAlpha=.68*alpha*(.45+.55*gain);ctx.strokeStyle='#fffdf1';ctx.lineWidth=1;ctx.stroke();}ctx.restore();}}
  const width=(13+Math.min(30,a.count*2.2)+Math.min(8,a.velocity*2))*(a.intensity??1);
  ctx.globalCompositeOperation='screen';
  if(released&&t-a.t<a.pulse){const raw=a.points,d=a.total*limit((t-a.t)/a.pulse);let i=1;while(i<a.lengths.length-1&&a.lengths[i]<d)i++;const p=raw[i-1]||raw[0],b=raw[i]||p,k=limit((d-(a.lengths[i-1]||0))/Math.max(1,(a.lengths[i]||0)-(a.lengths[i-1]||0)));this.flare(ctx,p.x+(b.x-p.x)*k,p.y+(b.y-p.y)*k,width*1.65,3,alpha*(.38+.62*gain));}
  if(!released){const p=a.last;this.flare(ctx,p.x,p.y,width*1.25,Math.floor(phase)%4,.82*(.38+.62*gain));this.flare(ctx,p.x,p.y,width*.43,3,.5+.5*gain);}ctx.restore();
 }
 draw(ctx,t,refs,cells,art){const a=this.active;if(a){a.count=refs?.size??a.count;a.intensity=this.intensity;}if(a&&t-a.emitAt>38){a.emitAt=t;this.scatter(a.last.x,a.last.y,t,3+Math.min(8,a.count),1+a.count*.08);}
 ctx.save();ctx.globalCompositeOperation='screen';this.releases=this.releases.filter(r=>t-r.t<r.life);for(const r of this.releases)this.ribbon(ctx,r,t,true);if(a)this.ribbon(ctx,a,t);
 this.halos=this.halos.filter(f=>t-f.t<540);for(const f of this.halos){const q=limit((t-f.t)/540);this.glow(ctx,f.x,f.y,f.size*(.6+q*1.6),3,(1-q)*.45);for(let i=0;i<3;i++){ctx.globalAlpha=(1-q)*.44;ctx.strokeStyle=colors[i];ctx.lineWidth=6*(1-q)+1;ctx.beginPath();ctx.ellipse(f.x,f.y,f.size*(.15+q*(.55+i*.12)),f.size*(.10+q*(.4+i*.08)),0,0,Math.PI*2);ctx.stroke();}}
 let n=0;for(const p of this.sparks){const q=(t-p.t)/p.life;if(q>=1){if(this.pool.length<1800)this.pool.push(p);continue;}this.sparks[n++]=p;if(q<0)continue;const x=p.x+p.vx*(t-p.t),y=p.y+p.vy*(t-p.t)+q*q*16,s=p.size*(1-q*.65),alpha=fade(q/.12)*(1-q)*(p.fever?(.48+.52*Math.sqrt(this.lightGain??1)):1);if(p.kind===2){ctx.globalAlpha=alpha;ctx.drawImage(art.paw_fx,x-s,y-s,s*2,s*2);}else if(p.kind===1)this.flare(ctx,x,y,s,p.color,alpha);else this.glow(ctx,x,y,s*2.5,p.color,alpha);}this.sparks.length=n;
 this.locks=this.locks.filter(f=>t-f.t<480&&refs?.has(f.id));for(const f of this.locks){const q=limit((t-f.t)/480);this.flare(ctx,f.x,f.y,f.size*(.65+q),f.count%4,(1-q)*.85);for(let j=0;j<3;j++){ctx.globalAlpha=(1-q)*.75;ctx.strokeStyle=colors[(f.count+j)%4];ctx.lineWidth=4*(1-q)+1;ctx.beginPath();ctx.ellipse(f.x,f.y,f.size*(.25+q*(.9+j*.25)),f.size*(.18+q*(.65+j*.2)),0,0,Math.PI*2);ctx.stroke();}}
 for(const ref of refs?.values()||[]){const p=cells[ref.hole],s=Math.max(30,p.width*.84)*(1+.09*Math.sin(t*.016+ref.id));this.glow(ctx,p.x,p.y-p.width*.36,s*2,2,.65);ctx.globalAlpha=.92;ctx.drawImage(art.paw_fx,p.x-s/2,p.y-p.width*.36-s/2,s,s);}ctx.restore();
 this.banners=this.banners.filter(f=>t-f.t<650);for(const f of this.banners){const q=limit((t-f.t)/650),a=fade(q/.12)*(1-fade((q-.35)/.65)),s=Math.min(f.w*.82,f.h*.76)*(0.55+Math.sin(Math.min(1,q/.28)*Math.PI/2)*.65+q*.26);ctx.save();ctx.translate(f.w*.5,f.h*.39-q*55);ctx.rotate(-.10+q*.12);ctx.globalAlpha=a;const im=f.sprite.c,hh=s*im.height/im.width;ctx.drawImage(im,-s/2,-hh/2,s,hh);ctx.restore();}
 }
}
