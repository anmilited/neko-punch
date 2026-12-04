// Original procedural candy typography; no bundled font or network dependency.
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t)};
const palettes=[['#fff5bf','#ffb5df','#ff508b','#c62c76','#731b56'],['#fffbd0','#ffdf69','#ff8a25','#d34a29','#81331d'],['#fff9e5','#c5a8ff','#a262ff','#7443ca','#4c267c'],['#f9ffe3','#b4ffdd','#30d8c2','#179a9a','#155b74']];
export function candyPose(age,duration,elastic=1){
 const u=clamp(age/duration), a=smooth(u/.18), fade=1-smooth((u-.30)/.70);
 const scale=u<.20?mix(.22,1.27+.12*elastic,smooth(u/.20)):u<.43?mix(1.27+.12*elastic,1.04,smooth((u-.20)/.23)):mix(1.04,1.92+.18*elastic,smooth((u-.43)/.57));
 return {alpha:a*fade,scale,travel:.18*u+.82*u*u,stretch:1+.15*Math.sin(u*Math.PI*5)*Math.exp(-4*u)};
}
export class CandyScore {
 constructor(random=Math.random){this.random=random;this.tracks=[];this.cache=new Map();this.last=null;this.seq=0;}
 reset(){this.tracks.length=0;this.last=null;this.seq=0;}
 sprite(text,palette){
  const key=palette+':'+text;if(this.cache.has(key)){const v=this.cache.get(key);this.cache.delete(key);this.cache.set(key,v);return v;}
  const c=document.createElement('canvas'),g=c.getContext('2d'),font='1000 108px "Arial Black","Noto Sans Black", "Noto Sans", sans-serif';g.font=font;
  const width=Math.ceil(g.measureText(text).width)+94;c.width=width;c.height=205;g.font=font;g.textAlign='center';g.textBaseline='middle';g.lineJoin='round';g.lineCap='round';const x=width/2,y=94,p=palettes[palette];
  const stroke=(color,line,dy=0)=>{g.strokeStyle=color;g.lineWidth=line;g.strokeText(text,x,y+dy)};
  stroke('#572747',35,10);stroke(p[4],32,7);stroke(p[3],27,4);stroke('#fff3df',24);stroke(p[3],17);stroke('#fff4c8',11);stroke(p[2],7);
  const grad=g.createLinearGradient(0,43,0,150);grad.addColorStop(0,'#fffefa');grad.addColorStop(.22,p[0]);grad.addColorStop(.43,p[1]);grad.addColorStop(.52,p[2]);grad.addColorStop(.77,p[3]);grad.addColorStop(1,p[1]);g.fillStyle=grad;g.strokeStyle=grad;g.lineWidth=5;g.strokeText(text,x,y);g.fillText(text,x,y);
  // Gloss clipped to the actual glyphs, not a rectangular highlight.
  g.globalCompositeOperation='source-atop';const shine=g.createLinearGradient(0,48,0,110);shine.addColorStop(0,'#ffffff00');shine.addColorStop(.25,'#ffffff99');shine.addColorStop(.48,'#fff8dc55');shine.addColorStop(.60,'#ffffff00');g.fillStyle=shine;g.fillRect(0,45,width,70);g.globalCompositeOperation='source-over';
  const mask=document.createElement('canvas');mask.width=width;mask.height=205;const m=mask.getContext('2d');m.font=font;m.textAlign='center';m.textBaseline='middle';m.lineJoin='round';m.strokeStyle=p[0];m.lineWidth=21;m.strokeText(text,x,y);m.fillStyle='#fff8df';m.fillText(text,x,y);
  const v={c,mask,ratio:width/108};this.cache.set(key,v);if(this.cache.size>48)this.cache.delete(this.cache.keys().next().value);return v;
 }
 emit({at,x,y,depth=.5,points,total,streak=1,chain=1,w,h,intensity=1,fever=false}){
  const r=this.random,previous=this.last,near=previous&&at-previous.at<240&&Math.hypot(x-previous.x,y-previous.y)<w*.22;
  const strength=clamp(Math.log2(Math.max(1,points/100))*.24+Math.max(0,chain-1)*.09+Math.max(0,streak-1)*.025,0,1.3);
  const side=near?-previous.side:(x<w*.5?1:-1),angle=side*(.10+r()*.12),palette=(Math.floor(this.seq++/2)+Math.floor(depth*3)+Math.floor(strength*2))%palettes.length;
  this.last={at,x,y,side};
  for(const kind of ['gain','total']){
   const big=kind==='total',text=big?Number(total).toLocaleString('en-US'):'+'+Number(points).toLocaleString('en-US'),p=(palette+(big?1:0))%palettes.length;
   const sprite=this.sprite(text,p),size=Math.min((big?mix(62,100,depth):mix(44,72,depth))*(1+strength*.32)*(.93+r()*.18)*intensity,w*(big?.72:.54)*intensity/sprite.ratio);
   const xx=big?w*.5+side*w*(.035+r()*.035):clamp(x+side*size*.14,size*sprite.ratio*.30,w-size*sprite.ratio*.30),yy=big?h*.19:y-size*.18;
   const duration=360+r()*55,life=duration+230+r()*55,dx=side*size*(.5+r()*.38),dy=-size*(.85+r()*.5),elastic=.8+r()*.5;
   const sparks=Array.from({length:Math.round((big?13:9)+strength*14)},(_,i)=>({a:i*2.39996+r()*.48,reach:.9+r()*.95,s:.035+r()*.06,phase:r()*.22}));
   this.tracks.push({at:at+(big?26:0),x:xx,y:yy,size,angle:big?-angle*.72:angle,duration,life,dx,dy,elastic,palette:p,sprite,sparks,strength,opacity:fever?.5:1});
  }
 }
 draw(ctx,t){
  let n=0;for(const f of this.tracks){const age=t-f.at;if(age>=f.life)continue;this.tracks[n++]=f;if(age<0)continue;
   const p=palettes[f.palette],pose=candyPose(age,f.duration,f.elastic),s=f.size,sw=f.sprite.c.width/108*s,sh=205/108*s;
   const x=f.x+f.dx*pose.travel,y=f.y+f.dy*pose.travel,angle=f.angle*(1-1.7*clamp(age/f.duration));
   // Independent light tail continues after the actual number disappears.
   const u=clamp((age-120)/(f.life-120)),light=smooth(age/85)*(1-smooth(u));
   ctx.save();ctx.globalCompositeOperation='screen';ctx.translate(x,y);ctx.rotate(angle);
   if(light>0){ctx.globalAlpha=light*.40;const grow=pose.scale+u*.9;ctx.drawImage(f.sprite.mask,-sw*grow/2,-sh*grow/2,sw*grow,sh*grow);ctx.globalAlpha=light*.18;ctx.drawImage(f.sprite.mask,-sw*(grow+.24)/2,-sh*(grow+.24)/2,sw*(grow+.24),sh*(grow+.24));}
   const q=clamp((age-155)/(f.life-155));if(age>155){for(let j=0;j<3;j++){ctx.globalAlpha=(1-smooth(q))*(.55-j*.12)*smooth(q/.15);ctx.strokeStyle=j===1?p[1]:p[0];ctx.lineWidth=Math.max(1,s*.055*(1-q));ctx.beginPath();ctx.ellipse(0,0,s*(.35+q*(1.3+j*.25)),s*(.23+q*(.85+j*.16)),0,0,Math.PI*2);ctx.stroke();}}
   for(const z of f.sparks){const v=clamp((age-35-z.phase*100)/(f.life-35-z.phase*100));if(v<=0||v>=1)continue;const rad=s*(.28+z.reach*v*1.6),px=Math.cos(z.a)*rad,py=Math.sin(z.a)*rad,rr=s*z.s*(1+.7*Math.sin(v*Math.PI));ctx.globalAlpha=smooth(v/.1)*(1-smooth(v))*.95;ctx.fillStyle=p[0];ctx.beginPath();ctx.moveTo(px,py-rr*1.7);ctx.quadraticCurveTo(px+rr*.18,py-rr*.18,px+rr,py);ctx.quadraticCurveTo(px+rr*.18,py+rr*.18,px,py+rr*1.7);ctx.quadraticCurveTo(px-rr*.18,py+rr*.18,px-rr,py);ctx.quadraticCurveTo(px-rr*.18,py-rr*.18,px,py-rr*1.7);ctx.fill();}
   ctx.restore();
   if(pose.alpha>0){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(pose.scale*pose.stretch,pose.scale/pose.stretch);ctx.globalAlpha=pose.alpha*.52;ctx.globalCompositeOperation='screen';ctx.drawImage(f.sprite.mask,-sw*.58,-sh*.58,sw*1.16,sh*1.16);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=pose.alpha*(f.opacity??1);ctx.drawImage(f.sprite.c,-sw/2,-sh/2,sw,sh);ctx.restore();}
  }this.tracks.length=n;
 }
}
