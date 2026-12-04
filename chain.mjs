// Phase 1.2: logical selection and independent optical timeline.
export const MULTIPLIERS=[[10,5],[6,3],[4,2],[2,1.5],[1,1]];
export const multiplier=n=>MULTIPLIERS.find(([min])=>n>=min)?.[1]??1;
export const valid=(game,ref)=>{const e=game?.holes[ref.hole]?.entity;return !!(e&&!game.finished&&e.id===ref.id&&e.hitAt===null&&game.visibility(e)>.08);};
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
 constructor(random=Math.random){this.random=random;this.active=null;this.releases=[];this.sparks=[];this.pool=[];this.locks=[];this.banners=[];this.halos=[];this.atlas=null;}
 reset(){this.active=null;this.releases.length=0;this.sparks.length=0;this.locks.length=0;this.banners.length=0;this.halos.length=0;this.pool.length=0;}
 start(p,t){this.active={points:[{...p,t}],last:p,at:t,count:0,velocity:0,phase:this.random()*6,emitAt:t};}
 mark(p,t,count,id){this.locks.push({x:p.x,y:p.y-p.width*.24,size:Math.max(24,p.width*.72),t,count,id});this.scatter(p.x,p.y-p.width*.24,t,12+Math.min(18,count*2),2+count*.1);}
 scatter(x,y,t,n,power){for(let i=0;i<n&&this.sparks.length<1800;i++){const a=this.random()*Math.PI*2,s=(.06+this.random()*.22)*power,o=this.pool.pop()||{};Object.assign(o,{x,y,t,life:280+this.random()*440,vx:Math.cos(a)*s,vy:Math.sin(a)*s,size:6+this.random()*12,kind:i%7===0?2:i%3===0?1:0,color:(i+Math.floor(t/70))%4});this.sparks.push(o);}}
 move(p,t,count){const a=this.active;if(!a)return;const last=a.points.at(-1),d=Math.hypot(p.x-last.x,p.y-last.y);a.velocity=.65*a.velocity+.35*d/Math.max(8,t-last.t);a.count=count;a.last=p;
 if(d>2){const n=Math.min(90,Math.ceil(d/7));for(let i=1;i<=n;i++){const q=i/n;a.points.push({x:last.x+(p.x-last.x)*q,y:last.y+(p.y-last.y)*q,t});if(i%3===0)this.scatter(last.x+(p.x-last.x)*q,last.y+(p.y-last.y)*q,t,2+Math.min(4,Math.floor(count/2)),1+a.velocity*.22);}}
 if(a.points.length>320)a.points.splice(0,a.points.length-320);}
 cancel(){this.active=null;this.locks.length=0;}
 release(t,count,w,h,sprite){const a=this.active;this.active=null;this.locks.length=0;if(!a)return;const points=a.points.slice(),lengths=[0];for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+Math.hypot(points[i].x-points[i-1].x,points[i].y-points[i-1].y));const total=lengths.at(-1);this.releases.push({...a,points,lengths,total,t,count,life:650+Math.min(180,count*12),pulse:Math.min(280,100+count*12)});
 for(let i=0;i<points.length;i+=Math.max(1,Math.ceil(points.length/44)))this.scatter(points[i].x,points[i].y,t+Math.min(220,(lengths[i]/(total||1))*220),3+Math.min(4,count),1.4+count*.12);
 if(count>1){this.banners.push({t,w,h,count,sprite});this.halos.push({t,x:w*.5,y:h*.46,size:Math.min(w,h)*(.55+Math.min(1,count*.07)),count});}}
 textures(){if(this.atlas)return this.atlas;this.atlas=colors.map(color=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,'#fff');r.addColorStop(.10,'#fff');r.addColorStop(.24,color);r.addColorStop(.53,color+'55');r.addColorStop(1,color+'00');g.fillStyle=r;g.fillRect(0,0,128,128);return c;});return this.atlas;}
 glow(ctx,x,y,s,color,alpha=1){ctx.globalAlpha=limit(alpha);ctx.drawImage(this.textures()[color%4],x-s/2,y-s/2,s,s);}
 flare(ctx,x,y,s,color,alpha){this.glow(ctx,x,y,s*2.5,color,alpha*.8);ctx.save();ctx.translate(x,y);ctx.globalAlpha=limit(alpha);ctx.fillStyle='#fffde9';ctx.beginPath();ctx.moveTo(0,-s);ctx.quadraticCurveTo(s*.09,-s*.09,s*.72,0);ctx.quadraticCurveTo(s*.09,s*.09,0,s);ctx.quadraticCurveTo(-s*.09,s*.09,-s*.72,0);ctx.quadraticCurveTo(-s*.09,-s*.09,0,-s);ctx.fill();ctx.restore();}
 ribbon(ctx,a,t,released=false){const pts=a.points;if(!pts.length)return;const q=released?limit((t-a.t)/a.life):0,alpha=released?1-fade(q):1,width=(13+Math.min(34,a.count*3.2)+Math.min(8,a.velocity*2))*(1+q*1.8),phase=t*.007+a.phase;
 for(let i=1;i<pts.length;i+=8){const end=Math.min(pts.length-1,i+7),p=pts[i-1],b=pts[end],tail=released?alpha:Math.max(.12,1-(t-b.t)/1250),c=colors[(Math.floor(i/9+phase)%4+4)%4],v=width*(.82+.18*Math.sin(i*.3+phase));ctx.lineCap='round';ctx.lineJoin='round';for(const [mul,opacity,col] of [[4.3,.065,c],[2.5,.16,c],[1.38,.88,c],[.68,.82,'#ffe8fc'],[.24,.96,'#fff']]){ctx.globalCompositeOperation=mul>2?'screen':'source-over';ctx.globalAlpha=tail*opacity;ctx.strokeStyle=col;ctx.lineWidth=v*mul;ctx.beginPath();ctx.moveTo(p.x,p.y);for(let j=i;j<=end;j++)ctx.lineTo(pts[j].x,pts[j].y);ctx.stroke();}ctx.globalCompositeOperation='screen';this.glow(ctx,b.x,b.y,v*3,(i+Math.floor(phase))%4,tail*.22);}
 if(released&&t-a.t<a.pulse){const d=a.total*limit((t-a.t)/a.pulse);let i=1;while(i<a.lengths.length-1&&a.lengths[i]<d)i++;const p=pts[i-1]||pts[0],b=pts[i]||p,k=limit((d-(a.lengths[i-1]||0))/Math.max(1,(a.lengths[i]||0)-(a.lengths[i-1]||0)));this.flare(ctx,p.x+(b.x-p.x)*k,p.y+(b.y-p.y)*k,width*2.4,3,1);}
 if(!released){const p=a.last;this.flare(ctx,p.x,p.y,width*1.8,Math.floor(phase)%4,.9);this.flare(ctx,p.x,p.y,width*.8,3,1);}}
 draw(ctx,t,refs,cells,art){const a=this.active;if(a&&t-a.emitAt>38){a.emitAt=t;this.scatter(a.last.x,a.last.y,t,3+Math.min(8,a.count),1+a.count*.08);}
 ctx.save();ctx.globalCompositeOperation='screen';this.releases=this.releases.filter(r=>t-r.t<r.life);for(const r of this.releases)this.ribbon(ctx,r,t,true);if(a)this.ribbon(ctx,a,t);
 this.halos=this.halos.filter(f=>t-f.t<540);for(const f of this.halos){const q=limit((t-f.t)/540);this.glow(ctx,f.x,f.y,f.size*(.6+q*1.6),3,(1-q)*.45);for(let i=0;i<3;i++){ctx.globalAlpha=(1-q)*.44;ctx.strokeStyle=colors[i];ctx.lineWidth=6*(1-q)+1;ctx.beginPath();ctx.ellipse(f.x,f.y,f.size*(.15+q*(.55+i*.12)),f.size*(.10+q*(.4+i*.08)),0,0,Math.PI*2);ctx.stroke();}}
 let n=0;for(const p of this.sparks){const q=(t-p.t)/p.life;if(q>=1){if(this.pool.length<1800)this.pool.push(p);continue;}this.sparks[n++]=p;if(q<0)continue;const x=p.x+p.vx*(t-p.t),y=p.y+p.vy*(t-p.t)+q*q*16,s=p.size*(1-q*.65),alpha=fade(q/.12)*(1-q);if(p.kind===2){ctx.globalAlpha=alpha;ctx.drawImage(art.paw_fx,x-s,y-s,s*2,s*2);}else if(p.kind===1)this.flare(ctx,x,y,s,p.color,alpha);else this.glow(ctx,x,y,s*2.5,p.color,alpha);}this.sparks.length=n;
 this.locks=this.locks.filter(f=>t-f.t<480&&refs?.has(f.id));for(const f of this.locks){const q=limit((t-f.t)/480);this.flare(ctx,f.x,f.y,f.size*(.65+q),f.count%4,(1-q)*.85);for(let j=0;j<3;j++){ctx.globalAlpha=(1-q)*.75;ctx.strokeStyle=colors[(f.count+j)%4];ctx.lineWidth=4*(1-q)+1;ctx.beginPath();ctx.ellipse(f.x,f.y,f.size*(.25+q*(.9+j*.25)),f.size*(.18+q*(.65+j*.2)),0,0,Math.PI*2);ctx.stroke();}}
 for(const ref of refs?.values()||[]){const p=cells[ref.hole],s=Math.max(30,p.width*.84)*(1+.09*Math.sin(t*.016+ref.id));this.glow(ctx,p.x,p.y-p.width*.36,s*2,2,.65);ctx.globalAlpha=.92;ctx.drawImage(art.paw_fx,p.x-s/2,p.y-p.width*.36-s/2,s,s);}ctx.restore();
 this.banners=this.banners.filter(f=>t-f.t<650);for(const f of this.banners){const q=limit((t-f.t)/650),a=fade(q/.12)*(1-fade((q-.35)/.65)),s=Math.min(f.w*.82,f.h*.76)*(0.55+Math.sin(Math.min(1,q/.28)*Math.PI/2)*.65+q*.26);ctx.save();ctx.translate(f.w*.5,f.h*.39-q*55);ctx.rotate(-.10+q*.12);ctx.globalAlpha=a;const im=f.sprite.c,hh=s*im.height/im.width;ctx.drawImage(im,-s/2,-hh/2,s,hh);ctx.restore();}
 }
}
