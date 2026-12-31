// One person: turns height, weight, build and face into a skin, and into a stretch map that carries everything inside along.
// No drawing here. The skin and its shape changes come from content/person.json (MakeHuman, CC0), laid over the body scan our bones came from.
import {inflate as raw} from './unzip.js';
const i16=async(s,ch=1)=>{const b=await raw(s),n=b.length/2,m=n/ch,o=new Int16Array(n);for(let k=0;k<ch;k++){let v=0;for(let i=0;i<m;i++){const at=k*m+i;v=(v+b[at]+(b[n+at]<<8))&65535;o[i*ch+k]=v<<16>>16}}return o};
// one after another, not all at once, and no in-between lists: phones have little memory to spare
const map=(T,a,f)=>{const o=new T(a.length);for(let i=0;i<a.length;i++)o[i]=f?f(a[i]):a[i];return o},each=async(l,f)=>{const o=[];for(let i=0;i<l.length;i++){o.push(await f(l[i],i));if(i%12===11)await new Promise(r=>setTimeout(r))}return o};
const u16=async(s,ch)=>new Uint16Array((await i16(s,ch)).buffer);
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),MU=['min','average','max'];
const three=x=>[x<.5?1-2*x:0,x<.5?2*x:2-2*x,x<.5?0:2*x-1]; // past 1 it carries on in a straight line

// ---- how big each organ is for this height and weight (kg and metres). Measured with MRI in 262 adults: Muller and others, PLoS ONE 2011;6(7):e22732, table 2.
// Skeleton: grows with height to the power 2.4 (Heymsfield and others 2007) and is about a tenth lighter in women of the same height (ICRP 89 reference man and woman)
export const ORGAN={brain:(W,H)=>.79*W**.041*H**.86,heart:(W,H)=>.024*W**.42*H**1.42,liver:(W,H)=>.088*W**.54*H**1.04,kidney:(W,H)=>.012*W**.72*H**.19,spleen:(W,H)=>.003*W**.73*H**2.19,bone:(W,H,o={})=>10.5*(H/1.76)**2.4*(o.sex==='f'?.893:1)*(1+.16*(o.frame||0))};
ORGAN.skull=ORGAN.brain;
// blood in the body, litres: Nadler and others 1962
export const bloodVolume=(W,H,sex)=>sex==='f'?.3561*H**3+.03308*W+.1833:.3669*H**3+.03219*W+.6041;
export const bmi=(W,H)=>W/H/H;
// skin area, square metres: Mosteller 1987
export const skinArea=(W,H)=>Math.sqrt(H*100*W/3600);

export class Person{
 async load(o){this.o=o;const N=this.nv=o.nv,st=o.step,big=async s=>map(Float32Array,await i16(s,3),x=>x*st),few=async a=>a?{i:await u16(a[1],1),d:await i16(a[2],3)}:null;this.nb=o.nb;
  const[base,std,keep,quads,lash]=[await big(o.base),await big(o.std),await big(o.keep),await u16(o.quads,4),await u16(o.lashq,4)];for(let i=1;i<std.length;i+=3)std[i]+=.8;Object.assign(this,{base,std,keep,quads,lash});
  this.whole=new Map();await each(o.whole,async(a,k)=>{this.whole.set(o.names[k],await few(a));o.whole[k]=null});this.tall=await each(o.tall,s=>i16(s,3));this.tallRow=new Map(o.tallNames.map((n,i)=>[n,o.tallMix[i]]));
  this.slide={};await each(Object.entries(o.slide),async([k,v])=>{this.slide[k]=await each(v,few)});
  const spots=async a=>({t:await u16(a[1],1),uv:await raw(a[2]),d:a[3]?await i16(a[3],2):null});[this.scalpAt,this.beardAt,this.browAt]=await each([o.scalp,o.beard,o.brow],spots);[this.blink,this.grin]=await each([o.blink,o.grin],few);this.lashAt=await u16(o.lashes[1],6);
  this.marks={};await each(Object.entries(o.marks),async([k,s])=>{this.marks[k]=await raw(s)});
  const m=o.map,M=this.map={...m};M.told=map(Int32Array,await u16(m.told,1));(await raw(m.toldHi)).forEach((x,i)=>M.told[i]|=x<<16);M.free=map(Int32Array,await u16(m.free,1));(await raw(m.freeHi)).forEach((x,i)=>M.free[i]|=x<<16);M.near=await u16(m.near,m.kn);M.w=map(Float32Array,await i16(m.w,m.kn),x=>x/8192);const tag=await raw(m.tag),sh=await raw(m.share);
  const[X,Y,Z]=m.dim,n=X*Y*Z;M.n=n;this.u=new Float32Array(n*3);this.q=new Float32Array(n);M.tag=tag;M.share=map(Float32Array,sh,x=>x/255);M.sx=Y*Z;M.sy=Z;
  // the points just outside, filled from their neighbours so that nothing near the skin reads a zero
  const used=new Uint8Array(n);M.told.forEach(i=>used[i]=1);M.free.forEach(i=>used[i]=1);M.rim=[];for(let pass=0;pass<2;pass++){const now=[];for(let x=0;x<X;x++)for(let y=0;y<Y;y++)for(let z=0;z<Z;z++){const i=x*M.sx+y*Z+z;if(used[i])continue;const l=[];if(x&&used[i-M.sx])l.push(i-M.sx);if(x<X-1&&used[i+M.sx])l.push(i+M.sx);if(y&&used[i-Z])l.push(i-Z);if(y<Y-1&&used[i+Z])l.push(i+Z);if(z&&used[i-1])l.push(i-1);if(z<Z-1&&used[i+1])l.push(i+1);if(l.length)now.push([i,l])}for(const[i]of now)used[i]=1;M.rim.push(...now)}
  this.foot=[];for(let i=0;i<this.nb;i++)if(std[i*3+1]<.05)this.foot.push(i);this.zero=this.at(std);
  this.skin=new Float32Array(std);this.inner=new Float32Array(N*3);
  this.ref=o.ref;this.W0=o.size[1];this.H0=o.size[0];return this}
 at(v){let y=9,z=0;for(const i of this.foot){y=Math.min(y,v[i*3+1]);z+=v[i*3+2]}return[y,z/this.foot.length]}
 add(v,t,k){if(!t||Math.abs(k)<1e-5)return;const{i,d}=t,n=i.length;k*=this.o.step;for(let a=0;a<n;a++){const j=i[a]*3;v[j]+=k*d[a*3];v[j+1]+=k*d[a*3+1];v[j+2]+=k*d[a*3+2]}}
 // skin of a person in the model's own terms: g sex (1 male), a age, m muscle, w weight, h height, all 0 to 1; race three shares; s sliders -1 to 1
 build(p,out){const v=out;v.set(this.base);const{race,h,cup=.5}=p,tm=three(p.m),tf=three(p.w),mix=new Float64Array(this.tall.length);
  for(const[gn,gw]of[['female',1-p.g],['male',p.g]])for(const[an,aw]of[['young',1-p.a],['old',p.a]]){const k0=gw*aw;if(k0<1e-5)continue;['african','asian','caucasian'].forEach((r,i)=>this.add(v,this.whole.get(`${r}-${gn}-${an}`),k0*race[i]));
   for(let i=0;i<3;i++)for(let j=0;j<3;j++){const k=k0*tm[i]*tf[j];if(Math.abs(k)<1e-5)continue;const n=`${gn}-${an}-${MU[i]}muscle-${MU[j]}weight`;this.add(v,this.whole.get('universal-'+n),k);const e=h<.5?1-2*h:2*h-1,row=this.tallRow.get(`${n}-${h<.5?'min':'max'}height`);for(let q=0;q<mix.length;q++)mix[q]+=k*e*row[q];if(gn==='female'&&cup!==.5)this.add(v,this.whole.get(`${n}-${cup<.5?'min':'max'}cup-averagefirmness`),k*Math.abs(2*cup-1))}}
  const n=v.length,st=this.o.step;for(let q=0;q<mix.length;q++){const k=mix[q]*st,t=this.tall[q];if(Math.abs(mix[q])>1e-5)for(let i=0;i<n;i++)v[i]+=k*t[i]}
  for(const k in p.s)this.add(v,this.slide[k]?.[p.s[k]>0?0:1],Math.abs(p.s[k]));this.add(v,this.grin,p.grin??.3);for(let i=0;i<n;i++)v[i]+=this.keep[i];return v}
 litres(v){const q=this.quads,n=q.length;let s=0;for(let i=0;i<n;i+=4){const a=q[i]*3,b=q[i+1]*3,c=q[i+2]*3,d=q[i+3]*3,ax=v[a],ay=v[a+1],az=v[a+2],cx=v[c],cy=v[c+1],cz=v[c+2],bx=v[b]-v[d],by=v[b+1]-v[d+1],bz=v[b+2]-v[d+2];s+=bx*(cy*az-cz*ay)+by*(cz*ax-cx*az)+bz*(cx*ay-cy*ax)}return s/6*1000}
 head(v){if(!this.cap){this.cap=[];for(let i=0;i<this.nb;i++)if(this.marks.scalp[i]>150)this.cap.push(i);this.cap0=1;this.cap0=this.head(this.std)}const lo=[9,9,9],hi=[-9,-9,-9];for(const i of this.cap)for(let k=0;k<3;k++){const x=v[i*3+k];if(x<lo[k])lo[k]=x;if(x>hi[k])hi[k]=x}return Math.cbrt((hi[0]-lo[0])*(hi[1]-lo[1])*(hi[2]-lo[2]))/this.cap0}
 height(v){let a=9,b=-9;for(let i=1;i<this.nb*3;i+=3){if(v[i]<a)a=v[i];if(v[i]>b)b=v[i]}return b-a}
 // ---- from what people say about themselves (cm, kg, years) to the model: find the shape that really has this height and this weight. 1 litre of person weighs very nearly 1 kg
 fit(me,free=false){const s={...me.s},fat=['belly','thigh','calf','arm','hips','seat','neck','cheeks'],extra=me.sex==='f'?{belly:.62,thigh:.42,calf:.42,arm:.72,hips:.34,seat:.5,neck:.42,cheeks:.32}:{belly:.74,thigh:.34,calf:.36,arm:.66,hips:.10,seat:.35,neck:.5,cheeks:.34},p={g:me.sex==='f'?0:1,a:clamp((me.age-25)/65),m:clamp(me.muscle),race:me.face,cup:me.cup??.5,h:this.lastH??.5,w:this.lastW??.5,s};if(me.frame)s.frame=me.frame;
  const H=me.height/100,v=this.skin,own={...s},set=w=>{const e=Math.max(0,w-1);p.w=Math.min(w,2);for(const k of fat)s[k]=(own[k]||0)+e*extra[k]*1.0};let kg=0,tall=0;
  const want=Math.cbrt(ORGAN.brain(me.weight,H)/ORGAN.brain(this.W0,this.H0)),h0=s.head||0;s.head=h0+(this.lastHead||0); // heads differ far less than bodies do
  for(let r=0;r<5;r++){ // height, then weight, and round again: each nudges the other a little
   if(free&&this.lastAll!==undefined&&!r)p.wAll=this.lastAll;set(p.wAll??p.w);let a=p.h,fa;for(let k=0;k<5;k++){this.build(p,v);fa=this.height(v)-H;if(Math.abs(fa)<4e-4)break;p.h=clamp(p.h-fa/(p.h>.5||fa<0&&p.h===.5?1.45:.75),-.12,1.05)}
   let w=p.wAll??p.w,f=this.litres(v)-me.weight,lo=0,hi=4.2,w1=w,f1=f;if(r&&(free||Math.abs(f)<.12)&&Math.abs(fa)<8e-4&&Math.abs(want*(1+.09*h0)-this.head(v))<.006)break;for(let k=0;k<9&&!free&&Math.abs(f)>.08;k++){if(f>0)hi=w;else lo=w;let g=k&&Math.abs(f1-f)>1e-6?w-f*(w1-w)/(f1-f):w-f/60;if(!(g>lo&&g<hi))g=(lo+hi)/2;w1=w;f1=f;w=g;set(w);p.wAll=w;this.build(p,v);f=this.litres(v)-me.weight}p.wAll=w;const big=this.head(v);if(r<3){s.head=clamp(s.head+(want*(1+.09*h0)-big)/.11,-2.2,2.2)}}
  this.lastAll=p.wAll??p.w;this.lastHead=s.head-h0;own.head=s.head;this.lastH=p.h;this.lastW=clamp(p.wAll??p.w,0,1);this.p=p;kg=this.litres(v);tall=this.height(v);
  // the same person without most of the fat: this is what the inside follows
  const w=p.wAll??p.w,wr=this.ref.w,si={...own};for(const k of fat)if(si[k]>0)si[k]*=.12;const lean={...p,w:w<wr?w:wr+(Math.min(w,2)-wr)*.2,cup:0,s:si};this.build(lean,this.inner);this.lean=lean;
  const[y,z]=this.at(v),dy=this.zero[0]-y,dz=this.zero[1]-z;for(const a of[v,this.inner])for(let i=0;i<a.length;i+=3){a[i+1]+=dy;a[i+2]+=dz}
  return this.got={kg,tall,ok:Math.abs(kg-me.weight)<.6&&Math.abs(tall-H)<.004}}
 // ---- the stretch map. At the skin it is told where to go. Inside it settles as smoothly as it can, while bone and organs are asked to grow by exactly as much as people of this size show.
 // In formulas: laplace(u) = grad(q), where q is the extra growth asked for at each point. Making room this way moves the neighbours aside without squeezing them
 settle(me,rounds=6,sweeps=14){const M=this.map,{told,free,near,w,kn,tag,share,sx,sy}=M,u=this.u,q=this.q,A=this.inner,B=this.std,ih=1/M.h;
  for(let a=0;a<told.length;a++){let x=0,y=0,z=0;for(let k=a*kn,e=k+kn;k<e;k++){const j=near[k]*3,f=w[k];x+=f*(A[j]-B[j]);y+=f*(A[j+1]-B[j+1]);z+=f*(A[j+2]-B[j+2])}const i=told[a]*3;u[i]=x;u[i+1]=y;u[i+2]=z}
  const W=me.weight,H=me.height/100,T=[0];for(const k of M.kinds){const f=ORGAN[k];T.push(f?Math.log(f(W,H,me)/f(this.W0,this.H0,{})):k==='eye'?0:NaN)}this.want=T;
  const om=1.72,h=M.h,nf=free.length;for(let r=0;r<rounds;r++){
   for(let a=0;a<nf;a++){const n=free[a],t=T[tag[n]];if(!tag[n]||t!==t)continue;const J=this.grow(n);q[n]+=.8*(share[n]*(t-Math.log(Math.max(.05,J))));if(q[n]>1.6)q[n]=1.6;else if(q[n]<-1.6)q[n]=-1.6}
   for(let s=0;s<sweeps;s++){const back=s&1;for(let b=0;b<nf;b++){const n=free[back?nf-1-b:b],i=n*3,x1=(n+sx)*3,x0=(n-sx)*3,y1=(n+sy)*3,y0=(n-sy)*3,g=h*.5;
     u[i]+=om*((u[x1]+u[x0]+u[y1]+u[y0]+u[i+3]+u[i-3]-g*(q[n+sx]-q[n-sx]))/6-u[i]);u[i+1]+=om*((u[x1+1]+u[x0+1]+u[y1+1]+u[y0+1]+u[i+4]+u[i-2]-g*(q[n+sy]-q[n-sy]))/6-u[i+1]);u[i+2]+=om*((u[x1+2]+u[x0+2]+u[y1+2]+u[y0+2]+u[i+5]+u[i-1]-g*(q[n+1]-q[n-1]))/6-u[i+2])}}}
  for(const[i,l]of M.rim){let x=0,y=0,z=0;for(const j of l){x+=u[j*3];y+=u[j*3+1];z+=u[j*3+2]}const k=1/l.length;u[i*3]=x*k;u[i*3+1]=y*k;u[i*3+2]=z*k}}
 // how much bigger the space round a grid point has become
 grow(n){const{sx,sy,h}=this.map,u=this.u,g=.5/h,a=(n+sx)*3,b=(n-sx)*3,c=(n+sy)*3,d=(n-sy)*3,e=n*3+3,f=n*3-3,xx=1+(u[a]-u[b])*g,yx=(u[a+1]-u[b+1])*g,zx=(u[a+2]-u[b+2])*g,xy=(u[c]-u[d])*g,yy=1+(u[c+1]-u[d+1])*g,zy=(u[c+2]-u[d+2])*g,xz=(u[e]-u[f])*g,yz=(u[e+1]-u[f+1])*g,zz=1+(u[e+2]-u[f+2])*g;return xx*(yy*zz-yz*zy)-xy*(yx*zz-yz*zx)+xz*(yx*zy-yy*zx)}
 // where a spot of the standard body goes. v is [x,y,z] in metres
 bend(v,out=[0,0,0]){const{lo,h,dim:[X,Y,Z],sx,sy}=this.map,u=this.u,a=clamp((v[0]-lo[0])/h,0,X-1.001),b=clamp((v[1]-lo[1])/h,0,Y-1.001),c=clamp((v[2]-lo[2])/h,0,Z-1.001),i=a|0,j=b|0,k=c|0,f=a-i,g=b-j,e=c-k,n=(i*sx+j*sy+k)*3;const X3=sx*3,Y3=sy*3;for(let q=0;q<3;q++){const l=n+q;const p=(u[l]*(1-e)+u[l+3]*e)*(1-g)+(u[l+Y3]*(1-e)+u[l+Y3+3]*e)*g,r=(u[l+X3]*(1-e)+u[l+X3+3]*e)*(1-g)+(u[l+X3+Y3]*(1-e)+u[l+X3+Y3+3]*e)*g;out[q]=v[q]+p*(1-f)+r*f}return out}
}
export const plain={sex:'m',age:22,height:165.5,weight:65,muscle:.4,frame:0,cup:.5,face:[0,.7,.3],s:{}};
