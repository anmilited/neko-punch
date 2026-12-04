// Render-only exposure controller. Estimate luminous coverage, not framebuffer pixels.
const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
export class LightBalance {
 constructor(){this.reset();}
 reset(){this.gain=1;this.last=null;this.load=0;}
 update(t,w,h,state,fx,trail){
  const area=Math.max(1,w*h),s=Math.min(w,h);let load=0;
  const add=(list,duration,weight,extent)=>{for(const f of list){if(!f.fever)continue;const q=(t-f.at)/(duration||f.life||f.duration);if(q<0||q>=1)continue;load+=weight*Math.min(2,extent(f,q)**2/area)*(1-q);}};
  add(state.flashes,420,2.3,(f,q)=>f.size*(.82+.8*q));
  add(state.trails,0,.9,(f,q)=>f.size*(1+.55*q));
  add(state.rings,0,.18,(f,q)=>f.size*(.35+1.75*q));
  for(const f of fx.bursts){const q=(t-f.at)/(f.life||850);if(q>=0&&q<1)load+=4.5*Math.min(3,(s*f.power*(.15+.75*q))**2/area)*(1-q);}
  for(const p of fx.shapes||[]){const q=(t-p.at)/p.life;if(q>=0&&q<1)load+=.9*(p.size0+(p.size1-p.size0)*q)**2*4/area*(1-q)*(1+.14*p.after);}
  for(const p of state.particles){if(!p.fever)continue;const q=(t-p.at)/p.life;if(q>=0&&q<1)load+=.75*p.size*p.size/area*(1-q);}
  for(const p of trail.sparks){if(!p.fever)continue;const q=(t-p.t)/p.life;if(q>=0&&q<1)load+=2*p.size*p.size/area*(1-q);}
  for(const a of [trail.active,...trail.releases]){if(!a||!(a.intensity>1))continue;const q=a.life?clamp((t-a.t)/a.life):clamp((t-a.lastAt)/800);load+=.65*(1-q);}
  this.load=load;const target=clamp(3.1/Math.max(load, .001),.025,1),dt=this.last===null?16:clamp(t-this.last,0,120);this.last=t;
  // Fast attack to avoid clipping; slower recovery prevents flicker. No fixed reduction at low density.
  const k=1-Math.exp(-dt/(target<this.gain?24:160));this.gain+=(target-this.gain)*k;
  if(load===0&&this.gain>.999)this.gain=1;
  return this.gain;
 }
 get color(){return .38+.62*Math.sqrt(this.gain);}
 get particle(){return .72+.28*Math.sqrt(this.gain);}
}
