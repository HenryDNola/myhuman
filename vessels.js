// Blood: draws every vessel as a smooth round tube, moves the blood inside at its worked-out speed, and answers questions about any point of the net.
// Pressure and speed come from the file (one heartbeat, worked out for the whole net); nothing here is made up on the spot.
import * as THREE from 'three';
import {GLSL} from './bend.js';

const inflate=async b64=>{const b=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())};
const un=(b,n,by,signed,delta=true)=>{const o=new Float64Array(n),m=2**(8*by);let v=0;for(let i=0;i<n;i++){let x=0;for(let k=by-1;k>=0;k--)x=x*256+b[k*n+i];if(delta){v=(v+x)%m;x=v}o[i]=signed&&x>=m/2?x-m:x}return o};
const TW=512;

// ---- how the heart squeezes and the lungs breathe. The same rule moves the heart, its own vessels, the lungs and theirs. Metres, page axes (x left, y up, z front)
export const HEART={base:[.020,1.238,.112],apex:[.071,1.193,.160]};
export const MOVE=`${GLSL}uniform float uC,uA,uB;
 vec3 beat(vec3 p,float inner){vec3 b=vec3(${HEART.base}),e=vec3(${HEART.apex})-b;float L=length(e);vec3 a=e/L;vec3 d=p-b;float h=dot(d,a)/L;vec3 q=d-a*h*L;
  float v=smoothstep(-.12,.16,h),up=smoothstep(-.62,-.05,h);                                   // v: ventricles, up: how much of the base's pull reaches the atria
  float rad=1.-uC*v*mix(.075,.30,inner)-uA*(1.-v)*smoothstep(-.9,-.3,h)*mix(.05,.16,inner);float tw=uC*(h-.35)*.17*v;
  vec3 s=cross(a,q);q=q*cos(tw)+s*sin(tw);return b+a*(h*L+uC*.0115*up*(1.-clamp(h,0.,1.)))+q*rad;}
 vec3 breathe(vec3 p){vec3 h=vec3(sign(p.x)*.018,1.262,.075);vec3 d=p-h;float low=smoothstep(1.30,1.13,p.y);return h+d*(1.-uB*vec3(.035,.012,.045))+vec3(0.,uB*.0115*low,0.);}
 uniform float uOpen;float sliced(vec3 p){vec3 a=vec3(.071,1.193,.160),m=vec3(.038,1.226,.104),t=vec3(.005,1.223,.130);vec3 n=normalize(cross(m-a,t-a));if(n.z<0.)n=-n;return dot(p-a,n);}  // the cut that opens all four chambers
 vec3 moved(vec3 p,float how,float inner){return bend(how<.5?p:how<1.5?beat(p,inner):breathe(p));}`;
const ramp=(x,a,b)=>{const k=Math.min(1,Math.max(0,(x-a)/(b-a)));return k*k*(3-2*k)};
// state of the pump at time t of the beat (seconds from the opening of the aortic valve): how far the ventricles and atria are squeezed, which valves are open
export function pump(t,T){const s=(t/T*.8333);const eject=ramp(s,-.02,.29)-0,fill=.72*ramp(s,.36,.54)+.08*ramp(s,.54,.72)+.2*ramp(s,.715,.80);const C=Math.max(0,s<.36?eject:1-fill);const A=ramp(s,.70,.79)-ramp(s,.80,.8333)+(1-ramp(s,0,.10))*0;return{C,A:Math.max(0,A),out:s>=0&&s<.31,into:s>.36&&s<.805,s}}

export class Blood{
 constructor(R,shade){Object.assign(this,{R,shade,opacity:0,detail:.36,mode:0,rate:1,playing:true,time:0,ready:false,lit:null,parts:[]})}
 async load(o,live){const n=o.n,ks=['x','y','z','par','r','v','q','g','p','a','tau','k','lab','wp','wv','wx'],b=await Promise.all(ks.map(k=>inflate(o[k]))),B=Object.fromEntries(ks.map((k,i)=>[k,b[i]]));
  this.o=o;this.n=n;this.T=o.beat;this.G=o.groups;this.NT=o.steps;const ex=(a,lo,hi)=>Float32Array.from(a,x=>lo*Math.exp(x/4095*Math.log(hi/lo)));
  const[x,y,z]=['x','y','z'].map((k,i)=>un(B[k],n,2).map(v=>o.min[i]+v/65535*o.span));this.pos=new Float32Array(n*3);for(let i=0;i<n;i++){this.pos[i*3]=x[i];this.pos[i*3+1]=y[i];this.pos[i*3+2]=z[i]}
  this.par=Uint32Array.from(un(B.par,n,4));this.r=ex(un(B.r,n,2),.02,20).map(v=>v/1000);this.v=ex(un(B.v,n,2),1e-4,1);this.q=ex(un(B.q,n,2),1e-3,7000);this.g=Uint16Array.from(un(B.g,n,2));this.pm=Float32Array.from(un(B.p,n,1),v=>v/2);this.amp=Float32Array.from(un(B.a,n,1),v=>v/255);this.tau=Float32Array.from(un(B.tau,n,2),v=>v/1e4);this.k=Uint8Array.from(un(B.k,n,1));this.lab=Uint16Array.from(un(B.lab,n,2));
  const m=this.G*this.NT,W=['wp','wv','wx'].map((k,i)=>un(B[k],m,2,true).map(v=>v/2000*o.scale[i]));this.W=W;
  // distance from the heart, children, and where each named vessel lies
  this.s=new Float32Array(n).fill(-1);const P=this.pos,st=[];for(let i=0;i<n;i++){let j=i;while(this.s[j]<0&&this.par[j]!==j){st.push(j);j=this.par[j]}if(this.s[j]<0)this.s[j]=0;while(st.length){const c=st.pop(),p=this.par[c];this.s[c]=this.s[p]+Math.hypot(P[c*3]-P[p*3],P[c*3+1]-P[p*3+1],P[c*3+2]-P[p*3+2])}}
  const cnt=new Uint32Array(n+1);for(let i=0;i<n;i++)if(this.par[i]!==i)cnt[this.par[i]+1]++;for(let i=0;i<n;i++)cnt[i+1]+=cnt[i];this.kat=cnt;this.kid=new Uint32Array(n);const f=cnt.slice();for(let i=0;i<n;i++)if(this.par[i]!==i)this.kid[f[this.par[i]]++]=i;
  this.nn=o.names.length;this.of=new Map();for(let i=0;i<n;i++){const l=this.lab[i];this.of.has(l)?this.of.get(l).push(i):this.of.set(l,[i])}
  this.oxygen();
  // which ones ride on the beating heart (1) or the breathing lungs (2)
  const heart=/coronary|Circumflex|descending artery|marginal|posterolateral|cardiac vein|left ventricle|Coronary sinus|o:Heart$/i,mv=[...o.names,...o.terr].map(t=>heart.test(t)&&!/tibial|femoral|humeral|iliac|scapular|genicular|colon|mandibular|colic|gut/i.test(t)?1:/o:Lung$|o:Airways|Bronchial/.test(t)?2:0);this.mv=Uint8Array.from(this.lab,(l,i)=>mv[l]||(this.k[i]===2||this.k[i]===3?2:0));
  // ---- on the graphics side everything lives in small pictures, one spot per point
  const H=Math.ceil(n/TW),tex=(a,ch,type=THREE.FloatType)=>{const t=new THREE.DataTexture(a,TW,H,ch,type);t.needsUpdate=true;return t},A0=new Float32Array(TW*H*4),A1=new Float32Array(TW*H*4),A2=new Float32Array(TW*H*4);this.hi=new Uint8Array(TW*H*4).fill(255);
  for(let i=0;i<n;i++){A0.set([P[i*3],P[i*3+1],P[i*3+2],this.r[i]],i*4);A1.set([this.s[i],this.tau[i],this.v[i],this.g[i]],i*4);A2.set([this.par[i],this.pm[i],this.amp[i],this.k[i]+8*this.mv[i]],i*4)}
  const w=new Float32Array(this.NT*this.G*4);for(let i=0;i<m;i++){w[i*4]=W[0][i];w[i*4+1]=W[1][i];w[i*4+2]=W[2][i]}const tw=new THREE.DataTexture(w,this.NT,this.G,THREE.RGBAFormat,THREE.FloatType);tw.needsUpdate=true;
  const ox=new Uint8Array(TW*H);for(let i=0;i<n;i++)ox[i]=Math.round(this.ox[i]*255);const tO=new THREE.DataTexture(ox,TW,H,THREE.RedFormat,THREE.UnsignedByteType);tO.needsUpdate=true;this.tO=tO;
  this.tH=tex(this.hi,THREE.RGBAFormat,THREE.UnsignedByteType);const u=this.u={t0:{value:tex(A0,THREE.RGBAFormat)},t1:{value:tex(A1,THREE.RGBAFormat)},t2:{value:tex(A2,THREE.RGBAFormat)},tW:{value:tw},tH:{value:this.tH},tO:{value:tO},uNow:{value:0},uBeat:{value:this.T},uRes:{value:new THREE.Vector2()},uPer:{value:.001},uCut:{value:0},uMin:{value:1},uMode:{value:0},uAlpha:{value:1},uCell:{value:.01},...live,uFirst:{value:0},uDim:{value:0},uFog:{value:new THREE.Vector2(1,1)}};
  const VS=pick=>`uniform highp sampler2D t0,t1,t2,tW,tH;uniform float uNow,uBeat,uPer,uCut,uMin;uniform int uFirst;uniform vec2 uRes;varying vec2 q;varying float l,w,ph,vp,vv,vk,vz,vh;varying vec3 vs,vn;flat varying float vi;${MOVE}
   vec4 wv(float g,float t){float x=fract(t/uBeat)*${this.NT}.;int a=int(x)%${this.NT},b=(a+1)%${this.NT};return mix(texelFetch(tW,ivec2(a,int(g)),0),texelFetch(tW,ivec2(b,int(g)),0),fract(x));}
   void main(){int id=gl_InstanceID+uFirst;ivec2 c=ivec2(id%${TW},id/${TW});vec4 a=texelFetch(t0,c,0),a1=texelFetch(t1,c,0),a2=texelFetch(t2,c,0);int p=int(a2.x+.5);vi=float(id);vh=texelFetch(tH,c,0).r;
    if(p==id||vh<.02||a.w<uCut*.8||uOpen>.5&&a2.w>7.5&&a2.w<15.5&&sliced(a.xyz)>0.){gl_Position=vec4(2.,2.,2.,1.);return;}ivec2 e=ivec2(p%${TW},p/${TW});vec4 b=texelFetch(t0,e,0),b1=texelFetch(t1,e,0);float how=floor(a2.w/8.);vk=a2.w-8.*how;
    vec4 W=wv(a1.w,uNow-a1.y);vp=a2.y+W.x*a2.z;vv=a1.z*mix(1.,W.y,a2.z);float swell=1.+.0024*W.x*a2.z;
    vec4 A=viewMatrix*vec4(moved(a.xyz,how,0.),1.),B=viewMatrix*vec4(moved(b.xyz,how,0.),1.);float n=-.0015;if(A.z>n&&B.z>n){gl_Position=vec4(2.,2.,2.,1.);return;}if(A.z>n)A=mix(B,A,(B.z-n)/(B.z-A.z));if(B.z>n)B=mix(A,B,(A.z-n)/(A.z-B.z));
    float ra=a.w*swell*smoothstep(uCut*.8,uCut*1.35,a.w),rb=min(b.w,a.w*1.6)*swell*smoothstep(uCut*.8,uCut*1.35,a.w);float t=position.x>0.?1.:0.;vec3 C=t>.5?B.xyz:A.xyz;float r0=mix(ra,rb,t),r=max(r0,uMin*uPer*-C.z);
    vec3 dir=B.xyz-A.xyz;float len=length(dir);dir=len>1e-7?dir/len:vec3(1.,0.,0.);vec3 eye=normalize(-C),sd=cross(dir,eye);float sl=length(sd);sd=sl>.02?sd/sl:normalize(cross(vec3(0.,1.,.01),eye));vec3 al=normalize(cross(eye,sd));
    vec3 pos=C+sd*position.y*2.*r*${pick?'1.':'1.04'}+al*(t>.5?1.:-1.)*r*sign(dot(al,dir)+1e-4)+eye*r*.9;q=vec2(t>.5?len+r:-r,position.y*2.*1.04);l=len;w=r;vs=sd;vn=eye;vz=-C.z;
    float X=a1.z*(uNow+W.z*a2.z);bool out_=vk<.5||(vk>1.5&&vk<2.5)||vk>4.5;ph=mix(a1.x,b1.x,t)*(out_?1.:-1.)-X;gl_Position=projectionMatrix*vec4(pos,1.);}`;
  this.mat=new THREE.ShaderMaterial({uniforms:u,side:THREE.DoubleSide,vertexShader:VS(false),fragmentShader:`uniform highp sampler2D tO;uniform float uMode,uAlpha,uCell,uPer,uDim;uniform vec2 uFog;varying vec2 q;varying float l,w,ph,vp,vv,vk,vz,vh;varying vec3 vs,vn;flat varying float vi;
   float hs(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}float ns(vec2 x){vec2 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}
   vec3 full(float s){return s>.75?mix(vec3(.36,.05,.24),vec3(.90,.10,.07),smoothstep(.74,.97,s)):mix(vec3(.10,.16,.60),vec3(.36,.05,.24),smoothstep(.32,.75,s));}
    vec3 heat(float t){t=clamp(t,0.,1.);return t<.25?mix(vec3(.16,.22,.62),vec3(.10,.55,.78),t*4.):t<.5?mix(vec3(.10,.55,.78),vec3(.25,.75,.42),t*4.-1.):t<.75?mix(vec3(.25,.75,.42),vec3(.98,.80,.22),t*4.-2.):mix(vec3(.98,.80,.22),vec3(.90,.18,.14),t*4.-3.);}
   void main(){float ex=q.x<0.?-q.x/w:q.x>l?(q.x-l)/w:0.;float d2=q.y*q.y+ex*ex;if(d2>1.)discard;vec3 n=normalize(vs*q.y+vn*sqrt(1.-q.y*q.y));
    bool red=vk<.5||(vk>2.5&&vk<3.5);vec3 c=uMode<.5?(red?vec3(.86,.13,.12):vk>3.5?vec3(.47,.27,.72):vec3(.20,.36,.82)):uMode<1.5?(red?vec3(.80,.09,.09):vec3(.42,.07,.15)):uMode<2.5?heat(log(max(vp,2.)/3.)/log(125./3.)):uMode>3.5?full(texelFetch(tO,ivec2(int(vi+.5)%${TW},int(vi+.5)/${TW}),0).r):heat(log(max(abs(vv),.002)/.002)/log(1./.002));
    float cell=max(uCell,exp2(ceil(log2(w*2.2))));float px=cell/(uPer*vz);float g=ns(vec2(ph/cell+vi*.0,q.y*1.4+3.))*.62+ns(vec2(ph/cell*2.3+9.,q.y*2.6+1.))*.38;float show=smoothstep(3.,9.,px);
    float beat=red?clamp((vp-88.)/70.,-.2,.5):0.;vec3 k=c*(1.+beat*.75);k=mix(k,k*mix(.42,1.75,smoothstep(.28,.74,g))+vec3(.16,.05,.04)*smoothstep(.62,.8,g),show*.92);
    vec3 L=normalize(vec3(-.55,.68,.60));float df=max(0.,dot(n,L)),rim=pow(1.-max(0.,dot(n,vn)),2.);float sp=pow(max(0.,dot(reflect(-L,n),vn)),38.);float fine=smoothstep(1.,3.5,w/(uPer*vz));
    vec3 o=k*mix(1.02,.40+.95*df,fine)+vec3(.55)*sp*fine*.8;o=mix(o,o*.55+c*.12,rim*fine*.7);if(vh<.9)o=mix(vec3(.24,.17,.30),o,.22);
    o=mix(o,vec3(.17,.12,.21),clamp((vz-uFog.x)/uFog.y,0.,1.)*.72);gl_FragColor=vec4(pow(clamp(o,0.,1.),vec3(.80)),uAlpha*(vh<.9?.5:1.));}`});
  this.pickMat=new THREE.ShaderMaterial({uniforms:u,side:THREE.DoubleSide,vertexShader:VS(true),fragmentShader:'varying vec2 q;varying float l,w,vh;flat varying float vi;void main(){float ex=q.x<0.?-q.x/w:q.x>l?(q.x-l)/w:0.;if(q.y*q.y+ex*ex>1.||vh<.9)discard;float i=vi+1.;gl_FragColor=vec4(mod(i,256.)/255.,mod(floor(i/256.),256.)/255.,floor(i/65536.)/255.,1.);}'});
  const geo=this.geo=new THREE.InstancedBufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]),3));geo.setIndex([0,1,2,0,2,3]);geo.instanceCount=n;this.mesh=new THREE.Mesh(geo,this.mat);this.mesh.frustumCulled=false;this.scene=new THREE.Scene();this.scene.add(this.mesh);this.pipes(VS);this.ready=true;return this}
 // the wide vessels get real walls: one smooth skin along each run, so there are no seams
 pipes(){const R0=.00095,S=18,P=this.pos,V=[],D=[],I=[],n=this.n;let big=0;while(big<n&&this.r[big]>=R0)big++;this.big=big;const done=new Uint8Array(big),v3=(i)=>new THREE.Vector3(P[i*3],P[i*3+1],P[i*3+2]);
  const start=[];for(let i=0;i<big;i++){const p=this.par[i];if(p===i||p>=big){start.push(i);continue}let b=-1;for(const c of this.kids(p))if(c<big&&(b<0||(this.lab[c]===this.lab[p])>(this.lab[b]===this.lab[p])||(this.lab[c]===this.lab[p])===(this.lab[b]===this.lab[p])&&this.q[c]>this.q[b]))b=c;if(b!==i)start.push(i)}
  for(const s0 of start){const run=[];if(this.par[s0]!==s0)run.push(this.par[s0]);let i=s0;for(;;){run.push(i);let b=-1;for(const c of this.kids(i))if(c<big&&(b<0||(this.lab[c]===this.lab[i])>(this.lab[b]===this.lab[i])||(this.lab[c]===this.lab[i])===(this.lab[b]===this.lab[i])&&this.q[c]>this.q[b]))b=c;if(b<0)break;i=b}
   if(run.length<2)continue;const C=run.map(v3),side=this.par[s0]!==s0,rad=run.map((j,k)=>k===0&&side?this.r[run[1]]:this.r[j]);let u=null;const o=V.length/4;for(let k=0;k<run.length;k++){const t=C[Math.min(k+1,C.length-1)].clone().sub(C[Math.max(k-1,0)]);if(t.lengthSq()<1e-14)t.set(0,1,0);t.normalize();if(!u)u=new THREE.Vector3(1,.01,0).cross(t).lengthSq()>.01?new THREE.Vector3(1,.01,0).cross(t):new THREE.Vector3(0,0,1).cross(t);u.addScaledVector(t,-u.dot(t)).normalize();const w=t.clone().cross(u);
     for(let a=0;a<=S;a++){const f=a/S*2*Math.PI,x=Math.cos(f),y=Math.sin(f);V.push(run[k],a/S,rad[k],run[Math.min(1,run.length-1)]);D.push(u.x*x+w.x*y,u.y*x+w.y*y,u.z*x+w.z*y)}
     if(k)for(let a=0;a<S;a++){const q=o+(k-1)*(S+1)+a,r=q+S+1;I.push(q,r,q+1,q+1,r,r+1)}}
   for(const[k,sg]of[[0,-1],[run.length-1,1]]){if(k===0&&side)continue;const t=C[k].clone().sub(C[k?k-1:1]).normalize(),c0=V.length/4;V.push(run[k],.5,0,run[1]);D.push(t.x,t.y,t.z);for(let a=0;a<S;a++){const q=o+k*(S+1)+a;I.push(q,q+1,c0)}}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(V.length/4*3),3));g.setAttribute('pv',new THREE.BufferAttribute(new Float32Array(V),4));g.setAttribute('pd',new THREE.BufferAttribute(new Float32Array(D),3));g.setIndex(I);
  const vs=`uniform highp sampler2D t0,t1,t2,tW,tH;uniform float uNow,uBeat,uCut;attribute vec4 pv;attribute vec3 pd;varying float vq;varying vec2 q;varying float l,w,ph,vp,vv,vk,vz,vh;varying vec3 vs,vn;flat varying float vi;${MOVE}
   vec4 wv(float g,float t){float x=fract(t/uBeat)*${this.NT}.;int a=int(x)%${this.NT},b=(a+1)%${this.NT};return mix(texelFetch(tW,ivec2(a,int(g)),0),texelFetch(tW,ivec2(b,int(g)),0),fract(x));}
   void main(){int id=int(pv.x+.5),h=int(pv.w+.5);ivec2 c=ivec2(id%${TW},id/${TW}),e=ivec2(h%${TW},h/${TW});vec4 a=texelFetch(t0,c,0),a1=texelFetch(t1,c,0),a2=texelFetch(t2,c,0),b1=texelFetch(t1,e,0),b2=texelFetch(t2,e,0);vi=float(id);vh=min(texelFetch(tH,c,0).r,texelFetch(tH,e,0).r);float how=floor(b2.w/8.);vk=b2.w-8.*how;vq=vh<.02?-1.:max(a.w,pv.z)/max(uCut*.8,1e-6)-1.;if(uOpen>.5&&how>.5&&how<1.5&&sliced(a.xyz)>0.)vq=-1.;
    vec4 W=wv(a1.w,uNow-a1.y),W2=wv(b1.w,uNow-b1.y);vp=a2.y+W.x*a2.z;vv=a1.z*mix(1.,W.y,a2.z);vec3 p=moved(a.xyz,how,0.)+pd*pv.z*(1.+.0024*W.x*a2.z);vec4 m=viewMatrix*vec4(p,1.);vz=-m.z;vs=normalize(mat3(viewMatrix)*pd);vn=normalize(-m.xyz);q=vec2(0.,pv.y);l=1.;w=max(pv.z,.0003);bool out_=vk<.5||(vk>1.5&&vk<2.5)||vk>4.5;ph=a1.x*(out_?1.:-1.)-b1.z*(uNow+W2.z*b2.z);gl_Position=projectionMatrix*m;}`;
  const fs=this.mat.fragmentShader.replace('float ex=q.x<0.?-q.x/w:q.x>l?(q.x-l)/w:0.;float d2=q.y*q.y+ex*ex;if(d2>1.)discard;vec3 n=normalize(vs*q.y+vn*sqrt(1.-q.y*q.y));','if(vq<0.)discard;vec3 n=normalize(vs);if(dot(n,vn)<0.)n=-n;').replace('uniform vec2 uFog;','uniform vec2 uFog;varying float vq;').replace('ns(vec2(ph/cell+vi*.0,q.y*1.4+3.))','ns(vec2(ph/cell,abs(q.y*2.-1.)*4.+3.))').replace('ns(vec2(ph/cell*2.3+9.,q.y*2.6+1.))','ns(vec2(ph/cell*2.3+9.,abs(q.y*2.-1.)*8.+1.))');
  this.mat2=new THREE.ShaderMaterial({uniforms:this.u,side:THREE.DoubleSide,vertexShader:vs,fragmentShader:fs});this.pick2=new THREE.ShaderMaterial({uniforms:this.u,side:THREE.DoubleSide,vertexShader:vs,fragmentShader:'varying vec2 q;varying float l,w,vh,vq;flat varying float vi;void main(){if(vh<.9||vq<0.)discard;float i=vi+1.;gl_FragColor=vec4(mod(i,256.)/255.,mod(floor(i/256.),256.)/255.,floor(i/65536.)/255.,1.);}'});
  this.wide=new THREE.Mesh(g,this.mat2);this.wide.frustumCulled=false;this.scene.add(this.wide);this.u.uFirst.value=big}
 skin(pick){this.mesh.material=pick?this.pickMat:this.mat;this.wide.material=pick?this.pick2:this.mat2}
 // ---- time
 tick(dt){if(this.playing)this.time+=dt*this.rate;if(this.time>1800*this.T)this.time-=1200*this.T}
 get phase(){return this.time%this.T}
 get breath(){return .5-.5*Math.cos(this.time/4.2*2*Math.PI)}
 wave(i,t,k){const g=this.g[i],x=((t-this.tau[i])/this.T%1+1)%1*this.NT,a=Math.floor(x)%this.NT,b=(a+1)%this.NT,f=x-Math.floor(x),w=this.W[k];return w[g*this.NT+a]*(1-f)+w[g*this.NT+b]*f}
 pressure(i,t=this.time){return this.pm[i]+this.amp[i]*this.wave(i,t,0)}
 speed(i,t=this.time){return this.v[i]*(1+this.amp[i]*(this.wave(i,t,1)-1))}
 // ---- oxygen. Every tissue takes its usual share out of the blood that passes through it (ml from each 100 ml, at rest), and the veins mix what comes back, all the way to the heart.
 oxygen(){const n=this.n,C=new Float32Array(n),A=19.7,cap=20.1,o=this.o,nn=this.nn,take=o.terr.map(t=>/^m:/.test(t)?5.8:/^b:/.test(t)?3.6:t==='skin'||/skin/i.test(t)?1.8:/Heart/.test(t)?12:/Brain|Cerebell/.test(t)?6.4:/Kidney/.test(t)?1.4:/Spleen/.test(t)?1.6:/Stomach|Duoden|Jejun|Ileum|Colon|Rect|Pancrea|Gallb|Append/.test(t)?3.4:/Eye/.test(t)?1.5:/Adrenal|Thyroid|Testis|Prostate/.test(t)?3:4.5);this.take=take;
  const ord=Array.from({length:n},(_,i)=>i).sort((a,b)=>this.s[b]-this.s[a]),sum=new Float32Array(n),mix=new Float32Array(n),run=(k,liver)=>{for(const i of ord){if(this.k[i]!==k)continue;if(!sum[i]){const l=this.lab[i];C[i]=l>=nn?(liver&&/Liver/.test(o.terr[l-nn])?liver:A-take[l-nn]):14}else C[i]=mix[i]/sum[i];const p=this.par[i];if(p!==i&&this.k[p]===k){sum[p]+=this.q[i];mix[p]+=this.q[i]*C[i]}}},root=k=>{let q=0,m=0;for(let i=0;i<n;i++)if(this.k[i]===k&&(this.par[i]===i||this.k[this.par[i]]!==k)){q+=this.q[i];m+=this.q[i]*C[i]}return[q,q?m/q:14]};
  run(4);const[Qp,Cp]=root(4),Qa=o.flows['o:Liver']||350,Cl=(Qa*A+Qp*Cp)/(Qa+Qp)-2.4;run(1,Cl);const[Qv,Cv]=root(1);for(let i=0;i<n;i++){const k=this.k[i];C[i]=k===0||k===3?A:k===2?Cv:k===5?Cp:C[i]}this.ox=C.map(c=>Math.min(1,c/cap));this.ox2={used:Qv*(A-Cv)/100,mixed:Cv/cap,portal:Cp/cap,liver:Cl/cap,flow:Qv,cap}}
 // oxygen one place uses, in ml a minute
 flow(t){const o=this.o,n=o.terr[t];this.dup||=o.terr.reduce((m,x)=>m.set(x,(m.get(x)||0)+1),new Map());return(o.flows[n]||0)/this.dup.get(n)}
 uses(t){const f=this.flow(t);return f*(/Liver/.test(this.o.terr[t])?0:this.take[t])/100}
 range(i){let a=1e9,b=-1e9,c=1e9,d=-1e9;for(let k=0;k<48;k++){const t=k/48*this.T,p=this.pressure(i,t),v=this.speed(i,t);a=Math.min(a,p);b=Math.max(b,p);c=Math.min(c,v);d=Math.max(d,v)}return{lo:a,hi:b,vlo:c,vhi:d}}
 // ---- names and ways
 name(i){const l=this.lab[i];return l<this.nn?this.o.names[l]:this.o.terr[l-this.nn]}
 kids(i){return this.kid.subarray(this.kat[i],this.kat[i+1])}
 way(i){const o=[i];while(this.par[i]!==i){i=this.par[i];o.push(i)}return o}
 below(i){const o=[],st=[i];while(st.length){const j=st.pop();o.push(j);for(const c of this.kids(j))st.push(c)}return o}
 highlight(set){this.lit=set;this.hi.fill(set?90:255);if(set)for(const i of set)this.hi[i*4]=255;this.tH.needsUpdate=true}
 only(test){this.lit=null;for(let i=0;i<this.n;i++)this.hi[i*4]=test?.(i)===false?0:255;this.tH.needsUpdate=true}
 box(ids){const lo=[9,9,9],hi=[-9,-9,-9];for(const i of ids)for(let k=0;k<3;k++){const v=this.pos[i*3+k];lo[k]=Math.min(lo[k],v);hi[k]=Math.max(hi[k],v)}return[...lo,...hi]}
 // ---- drawing
 prepare(cam,W,H,ratio,per,mpp){const u=this.u,D=this.detail;u.uNow.value=this.time;u.uPer.value=per/ratio;u.uRes.value.set(W*ratio,H*ratio);u.uMin.value=.62*ratio;u.uMode.value=this.mode;const cut=Math.max(Math.exp(Math.log(.0042)+(Math.log(.00005)-Math.log(.0042))*Math.pow(D,.62)),mpp*(.14-.115*D));u.uCut.value=cut;u.uCell.value=Math.pow(2,Math.ceil(Math.log2(mpp*11)));
  const dist=mpp/per;u.uFog.value.set(dist-Math.min(.02,mpp*30),Math.min(.30,mpp*330));const c=u.uCut.value*.8;let a=0,b=this.n;while(a<b){const m=a+b>>1;this.r[m]>=c?a=m+1:b=m}this.geo.instanceCount=Math.max(0,a-this.big);this.shown=a}
 draw(cam){const o=this.opacity,set=x=>{Object.assign(this.mat,x);Object.assign(this.mat2,x)};this.skin(false);if(o>.98&&!this.lit){set({transparent:false,colorWrite:true,depthWrite:true});this.u.uAlpha.value=1;this.R.render(this.scene,cam);return}
  this.u.uAlpha.value=o;set({colorWrite:false,depthWrite:true,transparent:false});this.R.render(this.scene,cam);set({colorWrite:true,depthWrite:false,transparent:true});this.R.render(this.scene,cam)}
 // which vessel is under the finger (rt is a 45 by 45 square round it)
 pick(cam,rt,buf,reach){const R=this.R,Q=45,keep=this.u.uMin.value;this.u.uMin.value=1.4;this.skin(true);R.setRenderTarget(rt);R.setClearColor(0,0);R.clear();R.render(this.scene,cam);R.readRenderTargetPixels(rt,0,0,Q,Q,buf);R.setRenderTarget(null);this.skin(false);this.u.uMin.value=keep;
  let best=-1,bd=reach*reach;for(let j=0;j<Q;j++)for(let i=0;i<Q;i++){const a=(j*Q+i)*4,v=buf[a]+buf[a+1]*256+buf[a+2]*65536;if(v){const d=(i-22)**2+(j-22)**2-Math.min(60,this.r[v-1]*12000);if(d<bd){bd=d;best=v-1}}}return best}
 inView(cam,W,H,cols){const w=cols,h=Math.max(8,Math.round(cols*H/W)),R=this.R;if(!this.rv||this.rv.width!==w||this.rv.height!==h){this.rv?.dispose();this.rv=new THREE.WebGLRenderTarget(w,h);this.bv=new Uint8Array(w*h*4)}this.skin(true);const k=[this.u.uMin.value,this.u.uPer.value];this.u.uPer.value=k[1]*(this.u.uRes.value.x/w);this.u.uMin.value=.5;R.setRenderTarget(this.rv);R.setClearColor(0,0);R.clear();R.render(this.scene,cam);R.readRenderTargetPixels(this.rv,0,0,w,h,this.bv);R.setRenderTarget(null);this.skin(false);[this.u.uMin.value,this.u.uPer.value]=k;
  const m=new Map(),B=this.bv;for(let j=0;j<h;j++)for(let i=0;i<w;i++){const a=(j*w+i)*4,v=B[a]+B[a+1]*256+B[a+2]*65536;if(!v)continue;const id=this.lab[v-1];if(id>=this.nn)continue;let e=m.get(id);if(!e)m.set(id,e={n:0,px:[],id:v-1});e.n++;e.px.push(i,j)}const f=W/w,o=[];for(const[id,e]of m){let cx=0,cy=0;for(let k=0;k<e.px.length;k+=2){cx+=e.px[k];cy+=e.px[k+1]}cx/=e.n;cy/=e.n;let b=1e9,X=0,Y=0;for(let k=0;k<e.px.length;k+=2){const d=(e.px[k]-cx)**2+(e.px[k+1]-cy)**2;if(d<b){b=d;X=e.px[k];Y=e.px[k+1]}}o.push({name:this.o.names[id],i:e.id,n:e.n,x:(X+.5)*f,y:H-(Y+.5)*f,k:this.k[e.id]})}return o}
}

// ---- blood inside the chambers: it waits in the atria, drops into the ventricles between beats, and is thrown out when they squeeze
export class Chambers{
 constructor(R,live){this.R=R;const N=2600,S=new Float32Array(N*4),V=(...p)=>p;for(let i=0;i<N;i++){S[i*4]=i%2;S[i*4+1]=Math.floor(i/2)%3;S[i*4+2]=Math.random();S[i*4+3]=Math.random()}
  // right side: great veins, right atrium, valve, right ventricle, lung artery. left side: lung veins, left atrium, valve, left ventricle, aorta (metres, with a rough inner radius)
  const right=[[-.016,1.292,.112,.007],[-.018,1.262,.112,.010],[-.012,1.235,.120,.014],[.006,1.222,.130,.010],[.030,1.207,.147,.011],[.034,1.222,.155,.010],[.028,1.250,.150,.009],[.024,1.268,.143,.009],[.022,1.290,.128,.009]],left=[[.012,1.250,.082,.012],[.014,1.246,.086,.013],[.018,1.240,.092,.013],[.034,1.227,.106,.010],[.052,1.208,.132,.011],[.046,1.216,.132,.010],[.026,1.244,.122,.009],[.021,1.262,.120,.009],[.014,1.288,.124,.009]];
  this.u={pr:{value:right.map(p=>new THREE.Vector4(...p))},pl:{value:left.map(p=>new THREE.Vector4(...p))},uE:{value:0},uF:{value:0},...live,uSize:{value:3},uMode:{value:0},uSeed:{value:0}};
  const g=this.geo=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(N*3),3));g.setAttribute('sd',new THREE.BufferAttribute(S,4));this.mat=new THREE.ShaderMaterial({uniforms:this.u,transparent:false,vertexShader:`attribute vec4 sd;uniform vec4 pr[9],pl[9];uniform float uE,uF,uSize,uSeed;varying float vs;varying float vl;${MOVE}
   float h1(float n){return fract(sin(n*78.233)*43758.5453);}
   vec4 at(float side,float u){float x=clamp(u,0.,.9999)*8.;int i=int(x);float f=fract(x);f=f*f*(3.-2.*f);return side<.5?mix(pr[i],pr[i+1],f):mix(pl[i],pl[i+1],f);}
   void main(){float stage=mod(sd.y+uSeed,3.),seed=float(gl_VertexID);float go=stage<.5?uE:stage<1.5?uF:uE,lag=h1(seed*1.7)*.35;go=clamp((go*1.35-lag)/1.,0.,1.);
    float a=stage<.5?0.:stage<1.5?.25:.5,b=stage<.5?.25:stage<1.5?.5:1.;float sp=(h1(seed*3.1)-.5)*.16;float u=clamp(mix(a,b,go)+sp*(1.-.6*abs(go*2.-1.)),0.,1.);vec4 c=at(sd.x,u);
    vec3 r=normalize(vec3(h1(seed)-.5,h1(seed+9.)-.5,h1(seed+21.)-.5))*pow(h1(seed+33.),.4)*c.w;vec3 p=bend(beat(c.xyz+r,.8));vs=sd.x;vl=h1(seed+5.);vec4 m=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=clamp(uSize/-m.z,1.5,26.);}`,
   fragmentShader:`uniform float uMode;varying float vs,vl;void main(){vec2 q=gl_PointCoord*2.-1.;float d=dot(q,q);if(d>1.)discard;float z=sqrt(1.-d);vec3 c=vs>.5?vec3(.86,.10,.09):(uMode<.5?vec3(.20,.34,.80):vec3(.40,.07,.14));c*=.6+.7*max(0.,dot(vec3(q.x,-q.y,z),normalize(vec3(-.5,.7,.6))))+.2*vl;gl_FragColor=vec4(pow(c,vec3(.8)),1.);}`});
  this.pts=new THREE.Points(g,this.mat);this.pts.frustumCulled=false;this.scene=new THREE.Scene();this.scene.add(this.pts)}
 draw(cam,b,ratio,H){const s=b.phase/b.T*.8333,u=this.u;u.uE.value=Math.min(1,Math.max(0,s/.30));u.uF.value=s<.36?0:.74*Math.min(1,(s-.36)/.18)+.06*Math.min(1,Math.max(0,(s-.54)/.17))+.2*Math.min(1,Math.max(0,(s-.71)/.09));u.uSeed.value=Math.floor(b.time/b.T)%3;u.uSize.value=.0021*H*ratio/(2*Math.tan(cam.fov*Math.PI/360));u.uMode.value=b.mode?1:0;this.R.render(this.scene,cam)}
}
