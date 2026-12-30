// The route map of the nerves, and the light that runs along it.
// Routes: a centre line through every nerve, joined where nerves really join. It can find the way between any two points.
// Glow: draws chosen stretches as light that shines through bone and muscle. Several can glow at once, each in its own colour.
import * as THREE from 'three';

const inflate=async b64=>{const b=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())};
const add=(b,n,bytes,out)=>{let v=0;const m=bytes===4?4294967296:1<<(8*bytes);for(let i=0;i<n;i++){let x=0;for(let k=bytes-1;k>=0;k--)x=x*256+b[k*n+i];v=(v+x)%m;out[i]=v}return out};

export class Routes{
 static async load(o,parts){const r=new Routes(),n=o.n,m=o.links,[x,y,z,d,ra,pt,tw,a,b]=await Promise.all(['x','y','z','d','r','part','twig','a','b'].map(k=>inflate(o[k])));
  r.v=o.v;r.n=n;r.m=m;r.pos=new Float32Array(n*3);[x,y,z].forEach((q,k)=>{const t=add(q,n,2,new Uint16Array(n));for(let i=0;i<n;i++)r.pos[i*3+k]=o.min[k]+t[i]/65535*o.span});
  r.d=Float32Array.from(add(d,n,2,new Uint16Array(n)),v=>v/10000);r.r=Float32Array.from(add(ra,n,1,new Uint8Array(n)),v=>v/20000);r.part=add(pt,n,2,new Uint16Array(n));r.twig=add(tw,n,1,new Uint8Array(n));r.parts=parts;
  r.a=add(a,m,4,new Uint32Array(m));const g=add(b,m,4,new Uint32Array(m));r.b=new Uint32Array(m);for(let i=0;i<m;i++)r.b[i]=r.a[i]+g[i];
  r.len=new Float32Array(m);const P=r.pos,deg=new Uint32Array(n+1);for(let i=0;i<m;i++){const p=r.a[i]*3,q=r.b[i]*3;r.len[i]=Math.hypot(P[p]-P[q],P[p+1]-P[q+1],P[p+2]-P[q+2]);deg[r.a[i]+1]++;deg[r.b[i]+1]++}
  for(let i=0;i<n;i++)deg[i+1]+=deg[i];r.at=deg;r.to=new Uint32Array(m*2);const f=deg.slice();for(let i=0;i<m;i++){r.to[f[r.a[i]]++]=i;r.to[f[r.b[i]]++]=i}
  r.first=new Map();for(let i=0;i<n;i++){const p=parts[r.part[i]];r.first.has(p)?r.first.get(p).push(i):r.first.set(p,[i])}return r}
 nodes(p){return this.first.get(p)||[]}
 // shortest way outward from some points; "ok" says which points may be used. Returns the link each point was reached by
 spread(from,ok,until=null){const D=new Float64Array(this.n).fill(1e9),via=new Int32Array(this.n).fill(-1),H=[],up=(d,i)=>{let k=H.length;H.push([d,i]);while(k){const p=k-1>>1;if(H[p][0]<=d)break;H[k]=H[p];k=p}H[k]=[d,i]},down=()=>{const t=H[0],e=H.pop();if(H.length){let k=0;for(;;){let c=2*k+1;if(c>=H.length)break;if(c+1<H.length&&H[c+1][0]<H[c][0])c++;if(H[c][0]>=e[0])break;H[k]=H[c];k=c}H[k]=e}return t};
  for(const i of from){D[i]=0;up(0,i)}while(H.length){const[d,i]=down();if(d>D[i])continue;if(i===until)break;for(let k=this.at[i];k<this.at[i+1];k++){const e=this.to[k],j=this.a[e]===i?this.b[e]:this.a[e];if(ok&&!ok(j))continue;const q=d+this.len[e];if(q<D[j]){D[j]=q;via[j]=e;up(q,j)}}}return{D,via}}
 back(s,i){const o=[];while(s.via[i]>=0){const e=s.via[i];o.push([e,i]);i=this.a[e]===i?this.b[e]:this.a[e]}return o}
 // the way between two points, as a list of points from a to b
 way(a,b){const s=this.spread([a],null,b);if(s.D[b]>1e8)return null;const l=[b];for(const[e,i]of this.back(s,b))l.push(this.a[e]===i?this.b[e]:this.a[e]);return l.reverse()}
 link(i,j){for(let k=this.at[i];k<this.at[i+1];k++){const e=this.to[k];if(this.a[e]===j||this.b[e]===j)return e}return-1}
 within(set){const o=[];for(let e=0;e<this.m;e++)if(set.has(this.parts[this.part[this.a[e]]])&&set.has(this.parts[this.part[this.b[e]]]))o.push(e);return o}
 // from a nerve back to the cord or brain, along every root that feeds it
 home(own,path,starts){const all=new Set([...own,...path]),ok=i=>all.has(this.parts[this.part[i]]),from=[...own].flatMap(p=>this.nodes(p));if(!from.length)return[];const s=this.spread(from,ok),o=new Set();
  for(const p of path)if(starts(p)){let best=-1;for(const i of this.nodes(p))if(s.D[i]<1e8&&(best<0||this.d[i]<this.d[best]))best=i;if(best>=0)for(const[e]of this.back(s,best))o.add(e)}return[...o]}
 // the point of one nerve that lies closest to a spot on the screen
 under(p,x,y,project){const v=new THREE.Vector3();let b=1e9,o=-1;for(const i of this.nodes(p)){const[X,Y]=project(v.fromArray(this.pos,i*3)),d=(X-x)**2+(Y-y)**2;if(d<b){b=d;o=i}}return o}
 metres(edges,twigs=false){let s=0;for(const e of edges)if(twigs||!this.twig[this.a[e]])s+=this.len[e];return s}
 box(edges){const lo=[9,9,9],hi=[-9,-9,-9];for(const e of edges)for(const i of[this.a[e],this.b[e]])for(let k=0;k<3;k++){const q=this.pos[i*3+k];lo[k]=Math.min(lo[k],q);hi[k]=Math.max(hi[k],q)}return[...lo,...hi]}
}

export class Glow{
 constructor(R,shade){Object.assign(this,{R,shade,items:[],temp:null,moving:false,dim:true,power:1,routes:null,count:0});
  this.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));this.quad.frustumCulled=false;this.scene=new THREE.Scene();this.scene.add(this.quad);
  const o={depthBuffer:false},rt=()=>new THREE.WebGLRenderTarget(4,4,o);this.L=rt();this.q=[rt(),rt()];this.h=[rt(),rt()];
  this.u={uRes:shade.uni.uRes,uG:shade.uni.uG,uNF:shade.uni.uNF,uAOn:shade.uni.uAOn,uRatio:{value:1},uT:{value:0},uMove:{value:0},uPer:{value:.001}};
  // each link is one flat strip that always faces you, with round ends
  this.line=new THREE.ShaderMaterial({uniforms:this.u,depthTest:false,depthWrite:false,transparent:true,blending:THREE.CustomBlending,blendEquation:THREE.MaxEquation,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,side:THREE.DoubleSide,
   vertexShader:`attribute vec4 pa,pb;attribute vec4 tint;attribute vec2 way;uniform vec2 uRes;uniform float uRatio,uPer;varying vec3 vc;varying vec2 vq;varying float vl,vh,vz,vd;
   void main(){vec4 A=viewMatrix*vec4(pa.xyz,1.),B=viewMatrix*vec4(pb.xyz,1.);float n=-.004;if(A.z>n&&B.z>n){gl_Position=vec4(2.,2.,2.,1.);return;}if(A.z>n)A=mix(B,A,(B.z-n)/(B.z-A.z));if(B.z>n)B=mix(A,B,(A.z-n)/(A.z-B.z));
    vec4 a=projectionMatrix*A,b=projectionMatrix*B;vec2 sa=a.xy/a.w*.5*uRes,sb=b.xy/b.w*.5*uRes,d=sb-sa;float l=length(d);d=l>.001?d/l:vec2(1.,0.);vec2 nn=vec2(-d.y,d.x);float t=position.x>0.?1.:0.;vec4 c=t>.5?b:a;float z=t>.5?-B.z:-A.z;
    float w=max(1.7*uRatio,mix(pa.w,pb.w,t)/(uPer*z)*uRatio*1.06);float pad=w+1.5;vec2 p=(t>.5?sb:sa)+d*(t>.5?pad:-pad)+nn*position.y*2.*pad;
    vq=vec2(t>.5?l+pad:-pad,position.y*2.*pad);vl=l;vh=w;vz=z;vc=tint.rgb;vd=mix(way.x,way.y,t);gl_Position=vec4(p/(.5*uRes)*c.w,0.,c.w);}`,
   fragmentShader:`uniform sampler2D uG;uniform vec2 uNF,uRes;uniform float uAOn,uRatio,uT,uMove;varying vec3 vc;varying vec2 vq;varying float vl,vh,vz,vd;
   void main(){float x=length(vec2(vq.x-clamp(vq.x,0.,vl),vq.y));float body=1.-smoothstep(vh-1.,vh+1.,x);if(body<=0.)discard;
    float core=exp(-pow(x/(1.25*uRatio+vh*.22),2.)),wide=smoothstep(3.*uRatio,9.*uRatio,vh);float s=mix(1.,.42+.58*core,wide)*body;vec3 c=mix(vc,vc*.62,core*.55);
    if(uMove>.5){float g=.34,p=fract(vd/g-uT*.75),q=exp(-pow((1.-p)*g/.022,2.))+exp(-pow(p*g/.085,2.));s*=.34+.9*min(1.,q);c=mix(c,vc*.28,.7*min(1.,q));}
    if(uAOn>.5){vec4 t=texture2D(uG,gl_FragCoord.xy/uRes);float z=uNF.x+(t.r*255.*256.+t.g*255.)/65535.*(uNF.y-uNF.x);if(t.a>.01&&z<vz-.0035)s*=.62;}
    gl_FragColor=vec4(c*s,s);}`});
  const g=this.geo=new THREE.InstancedBufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-.5,-.5,0,.5,-.5,0,.5,.5,0,-.5,.5,0]),3));g.setIndex([0,1,2,0,2,3]);this.mesh=new THREE.Mesh(g,this.line);this.mesh.frustumCulled=false;this.lines=new THREE.Scene();this.lines.add(this.mesh);
  const V='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',mk=(f,u,x={})=>new THREE.ShaderMaterial({vertexShader:V,fragmentShader:f,uniforms:u,depthTest:false,depthWrite:false,...x});
  this.shrink=mk('varying vec2 v;uniform sampler2D s;uniform vec2 e;void main(){gl_FragColor=.25*(texture2D(s,v+e)+texture2D(s,v-e)+texture2D(s,v+vec2(e.x,-e.y))+texture2D(s,v+vec2(-e.x,e.y)));}',{s:{value:null},e:{value:new THREE.Vector2()}});
  this.soft=mk('varying vec2 v;uniform sampler2D s;uniform vec2 e;void main(){vec4 c=texture2D(s,v)*.1965;c+=(texture2D(s,v+e*1.41)+texture2D(s,v-e*1.41))*.2969;c+=(texture2D(s,v+e*3.29)+texture2D(s,v-e*3.29))*.0945;c+=(texture2D(s,v+e*5.18)+texture2D(s,v-e*5.18))*.0104;gl_FragColor=c;}',{s:{value:null},e:{value:new THREE.Vector2()}});
  // the light added to the picture: a halo that shines through, then the bright line itself
  this.mix=mk(`varying vec2 v;uniform sampler2D L,h0,h1;uniform float k;void main(){vec4 c=texture2D(L,v),a=texture2D(h0,v),b=texture2D(h1,v);vec3 h=(a.rgb*2.5+b.rgb*3.4)*k;float m=max(h.r,max(h.g,h.b)),A=min(1.,c.a),q=(1.-exp(-m*1.25))*.72*(1.-A);vec3 hue=m>.0001?h/m:vec3(0.);gl_FragColor=vec4(hue*q+c.rgb*A/max(c.a,.0001)*step(.0001,c.a),clamp(A+q,0.,1.));}`,{L:{value:this.L.texture},h0:{value:this.h[0].texture},h1:{value:this.h[1].texture},k:{value:1}},{transparent:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor});
  this.shadeOff=mk('void main(){gl_FragColor=vec4(1.,1.,1.,.62);}',{},{transparent:true});this.copy=mk('varying vec2 v;uniform sampler2D s;void main(){gl_FragColor=vec4(texture2D(s,v).rgb,1.);}',{s:{value:null}})}
 get active(){return this.count>0}
 // gather every link that should glow. Later items win where two overlap
 build(){const r=this.routes;if(!r)return;const l=[],seen=new Map();for(const it of[...this.items.filter(i=>i.on),...(this.temp?[this.temp]:[])]){const c=new THREE.Color(it.color).convertLinearToSRGB();for(const e of it.edges)seen.set(e,c)}
  if(this.temp?.order){const c=new THREE.Color(this.temp.color).convertLinearToSRGB();for(const e of this.temp.order)seen.delete(e);for(const[e,k]of seen)l.push([e,k]);this.lead=l.length;for(const e of this.temp.order)l.push([e,c])}else for(const x of seen)l.push(x);
  const n=l.length,A=new Float32Array(n*4),B=new Float32Array(n*4),T=new Float32Array(n*4),W=new Float32Array(n*2);l.forEach(([e,c],k)=>{const i=r.a[e],j=r.b[e];for(let q=0;q<3;q++){A[k*4+q]=r.pos[i*3+q];B[k*4+q]=r.pos[j*3+q]}A[k*4+3]=Math.min(r.r[i],.0035);B[k*4+3]=Math.min(r.r[j],.0035);T[k*4]=c.r;T[k*4+1]=c.g;T[k*4+2]=c.b;T[k*4+3]=1;W[k*2]=r.d[i];W[k*2+1]=r.d[j]});
  const g=this.geo;for(const[k,a,s]of[['pa',A,4],['pb',B,4],['tint',T,4],['way',W,2]])g.setAttribute(k,new THREE.InstancedBufferAttribute(a,s));g.instanceCount=n;this.count=n;if(this.temp?.order)this.upTo(this.shown||0)}
 upTo(n){this.shown=n;if(this.temp?.order)this.geo.instanceCount=this.count=(this.lead||0)+n}
 pass(m,to,W,H){const R=this.R;this.quad.material=m;R.setRenderTarget(to);R.render(this.scene,this.cam)}
 // fresh: the body underneath was just drawn. Otherwise only the light moved, and the kept picture of the body is put back first
 draw(cam,W,H,ratio,per,now,fresh){const R=this.R,w=Math.round(W*ratio),h=Math.round(H*ratio);
  if(this.L.width!==w||this.L.height!==h){this.L.setSize(w,h);[4,8].forEach((k,i)=>{for(const t of[this.q[i],this.h[i]])t.setSize(Math.max(2,Math.ceil(w/k)),Math.max(2,Math.ceil(h/k)))})}
  if(this.moving){if(!this.keep||this.keep.image.width!==w||this.keep.image.height!==h){this.keep?.dispose();this.keep=new THREE.FramebufferTexture(w,h);fresh=fresh||false;if(!fresh)return false}
   if(fresh)R.copyFramebufferToTexture(this.keep);else{this.copy.uniforms.s.value=this.keep;this.pass(this.copy,null)}}
  this.u.uRes.value.set(w,h);this.u.uRatio.value=ratio;this.u.uPer.value=per;this.u.uT.value=now/1000%4000;this.u.uMove.value=this.moving?1:0;
  R.setRenderTarget(this.L);R.setClearColor(0,0);R.clear();R.render(this.lines,cam);
  let src=this.L;for(let i=0;i<2;i++){const q=this.q[i],t=this.h[i];this.shrink.uniforms.s.value=src.texture;this.shrink.uniforms.e.value.set(.5/src.width*(i?1:2),.5/src.height*(i?1:2));this.pass(this.shrink,q);for(let k=0;k<(i?2:1);k++){this.soft.uniforms.s.value=q.texture;this.soft.uniforms.e.value.set((1+k*.7)/q.width,0);this.pass(this.soft,t);this.soft.uniforms.s.value=t.texture;this.soft.uniforms.e.value.set(0,(1+k*.7)/q.height);this.pass(this.soft,q)}src=q}
  this.mix.uniforms.h0.value=this.q[0].texture;this.mix.uniforms.h1.value=this.q[1].texture;this.mix.uniforms.k.value=this.power;if(this.dim)this.pass(this.shadeOff,null);this.pass(this.mix,null);return true}
}
