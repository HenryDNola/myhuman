// The body engine. It knows how to load, draw, fade, hide, find and select parts.
// It holds no anatomy: that all comes from the files in content/.
import * as THREE from 'three';
import {Turn} from './turn.js';
import {Shade} from './look.js';
import {Glow} from './glow.js';
import {Blood,Chambers,MOVE,pump} from './vessels.js';

import {BG,FADE as DIM,ink,floor} from './theme.js';
import {BEND,GLSL,upload} from './bend.js';
const thinInk=(s,c)=>s.def.thin?ink(c):c;
const inflate=async(b64)=>{const b=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())};
const undelta=(o,n,ch,bytes,out)=>{const m=n/ch;for(let k=0;k<ch;k++){let v=0;for(let i=0;i<m;i++){const at=k*m+i;v=bytes===2?(v+o[at]+(o[n+at]<<8))&65535:(v+o[at])&255;out[i*ch+k]=v}}return out};

export class BodyEngine{
 constructor(stage,{onSelect=()=>{},onDraw=()=>{}}={}){
  Object.assign(this,{toneSet:'natural',onRest:()=>{},onTap:null,onStep:()=>{},moved:0,tall:1,person:null,calm:matchMedia('(prefers-reduced-motion:reduce)').matches,stage,onSelect,onDraw,systems:[],parts:[],byId:new Map(),keys:new Map(),only:null,selected:null,lit:null,dirty:true,fly:null,W:1,H:1});
  const R=this.R=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
  this.best=Math.min(devicePixelRatio,2.5);this.move=Math.min(devicePixelRatio,2);this.ratio=this.best;R.setPixelRatio(this.ratio);/* sharp when still, lighter while moving */R.autoClear=false;R.info.autoReset=false;stage.prepend(R.domElement);this.shade=new Shade(R,BG);this.glow=new Glow(R,this.shade);this.live={...BEND,uC:{value:0},uA:{value:0},uB:{value:0},uOpen:{value:0}};this.blood=new Blood(R,this.shade);this.chambers=new Chambers(R,this.live);
  this.cam=new THREE.PerspectiveCamera(28,1,.005,12);
  const c=this.ctl=new Turn(this.cam,R.domElement,{minDistance:.02,maxDistance:6,rest:.05,calm:this.calm,box:new THREE.Box3(new THREE.Vector3(-.4,-.02,-.12),new THREE.Vector3(.4,1.7,.32)),before:()=>this.steady()});
  c.addEventListener('start',()=>{this.fly=null;this.home=null;this.onTurn?.()});
  c.addEventListener('change',()=>{this.dirty=true;this.lastTurn=performance.now()});
  this.multi=R.extensions.has('WEBGL_multi_draw');
  this.rt=new THREE.WebGLRenderTarget(45,45);this.buf=new Uint8Array(45*45*4);
  new ResizeObserver(()=>this.size()).observe(stage);
  this.taps();this.last=0;const loop=t=>{requestAnimationFrame(loop);this.tick(t)};requestAnimationFrame(loop);
 }
 get half(){return Math.tan(this.cam.fov*Math.PI/360)}

 // ---- adding a body system: shapes (what it looks like) + cards (what we know)
 async addSystem(def,shapes,cards){
  const n=shapes.points,k=shapes.corners,[p8,n8,i8,f8,t8]=await Promise.all([inflate(shapes.p),inflate(shapes.n),inflate(shapes.i),shapes.f&&inflate(shapes.f),shapes.t&&inflate(shapes.t)]);const FB=f8&&undelta(f8,n*2,2,2,new Int16Array(n*2)),TN=t8&&undelta(t8,n,1,1,new Uint8Array(n));
  const P=undelta(p8,n*3,3,2,new Uint16Array(n*3)),N=undelta(n8,n*3,3,1,new Int8Array(n*3)),X=undelta(i8,k,3,2,new Uint16Array(k));
  const count=shapes.parts.length,state=new Uint8Array(count*2*4),tex=new THREE.DataTexture(state,count,2);tex.needsUpdate=true;
  const uni={...(def.moves?this.live:BEND),uS:{value:tex},uF:{value:0},uT:{value:def.thin?.75:0},uP:{value:0},uE:{value:def.shade||0}};
  const mat=def.thin?new THREE.MeshLambertMaterial({transparent:false,polygonOffset:!!def.frame,polygonOffsetFactor:1.5,polygonOffsetUnits:4}):this.shade.surface(def,uni,!!FB);/* bones sit a hair behind the muscles fixed to them */
  if(def.thin)mat.onBeforeCompile=s=>{Object.assign(s.uniforms,uni);
   s.uniforms.uDet=uni.uDet;s.vertexShader=GLSL+'uniform sampler2D uS;uniform float uF,uP;attribute float imp;varying vec4 vS;varying float vImp;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nif(uP>.5&&((uP<1.5)!=(vS.a>.5))||more.g>.5&&dot(normal,normal)<.4)gl_Position=vec4(2.,2.,2.,1.);').replace('#include <begin_vertex>',`int pid=int(getIndirectIndex(gl_DrawID));vImp=imp;vS=texelFetch(uS,ivec2(pid,0),0);vec4 more=texelFetch(uS,ivec2(pid,1),0); // more.g: leave out this nerve's fine skin twigs, which are stored with short normals
    vec3 transformed=vec3(position)+normal*uF*more.r*(vS.a>.9?1.35:vS.a>.5?1.:.35);{vec3 wp=(modelMatrix*vec4(position,1.)).xyz;transformed+=(bend(wp)-wp)/modelMatrix[0][0];}`);
   s.fragmentShader='uniform float uT,uE,uDet;varying vec4 vS;varying float vImp;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>','if(vImp<uDet)discard;').replace('#include <opaque_fragment>','if(uE>0.){float rim=1.-abs(dot(normalize(vViewPosition),normalize(vNormal)));outgoingLight*=1.-uE*smoothstep(.42,.98,rim);}\n#include <opaque_fragment>').replace('#include <color_fragment>','vec3 tint=pow(vS.rgb,vec3(2.2));diffuseColor.rgb*=vS.a>.9?mix(tint,vec3(1.),uT):tint;').replace('#include <emissivemap_fragment>','if(vS.a>.9)totalEmissiveRadiance+=tint*uT*.6;')};
  if(def.thin)mat.customProgramCacheKey=()=>'body';
  const nInst=count,mesh=new THREE.BatchedMesh(nInst,n,k,mat);mesh.sortObjects=false;mesh.perObjectFrustumCulled=true;mesh.frustumCulled=false;
  mesh.position.fromArray(shapes.min);mesh.scale.setScalar(shapes.span);
  const sys={def,mesh,mat,uni,state,tex,opacity:def.opacity,index:this.systems.length,parts:[]};
  const id4=new THREE.Matrix4();
  shapes.parts.forEach((s,j)=>{
   const geo=s.lod.map(([v0,vc,i0,ic])=>{const g=new THREE.BufferGeometry(),p4=new Uint16Array(vc*4),n4=new Int8Array(vc*4);
    for(let a=0;a<vc;a++)for(let q=0;q<3;q++){p4[a*4+q]=P[(v0+a)*3+q];n4[a*4+q]=N[(v0+a)*3+q]}
    g.setAttribute('position',new THREE.BufferAttribute(p4,4,true));g.setAttribute('normal',new THREE.BufferAttribute(n4,4,true));if(FB){const f4=new Int16Array(vc*4);for(let a=0;a<vc;a++){f4[a*4]=FB[(v0+a)*2];f4[a*4+1]=FB[(v0+a)*2+1];f4[a*4+2]=TN[v0+a]*1000/255}g.setAttribute('fib',new THREE.BufferAttribute(f4,4))}g.setIndex(new THREE.BufferAttribute(new Uint32Array(X.subarray(i0,i0+ic)),1));return mesh.addGeometry(g)});
   const inst=mesh.addInstance(geo[0]);mesh.setMatrixAt(inst,id4);
   const[,key,lv='',side='']=s.id.match(/^(.*?)(?:@(\w+))?(?:\.([lr]))?$/); // name @ spinal level . side
   const part={id:s.id,key,lv,side,box:s.b,sys,inst,geo,now:0,c:new THREE.Vector3(...s.c),r:s.r,err:s.e,card:cards[key],shown:true,on:true};
   part.fat=!def.thin||part.card.kind==='cord'?0:part.card.fine?70:255;state[(count+inst)*4]=part.fat;if(def.moves)state[(count+inst)*4+2]=(def.moves[part.card.g]||0)*100; // how much a part is thickened when seen from afar
   const kk=def.id+':'+key;this.keys.has(kk)?this.keys.get(kk).push(part):this.keys.set(kk,[part]);
   sys.parts.push(part);this.parts.push(part);this.byId.set(def.id+':'+s.id,part)});
  // drawing used only to find out what is under a finger
  if(def.thin){uni.uDet={value:0};mesh.geometry.setAttribute('imp',new THREE.BufferAttribute(new Uint8Array(n).fill(255),1,true))}
  sys.pickMat=new THREE.ShaderMaterial({uniforms:{...uni,uSys:{value:sys.index+1},uDeep:{value:0}},vertexShader:`#include <common>\n#include <batching_pars_vertex>\nuniform sampler2D uS;uniform float uF;flat varying int vId;varying float vZ,vImp;${def.thin?'attribute float imp;':''}${def.moves?'attribute vec4 fib;'+MOVE:GLSL}
   void main(){int pid=int(getIndirectIndex(gl_DrawID));vId=pid;vImp=${def.thin?'imp':'1.'};vec4 more=texelFetch(uS,ivec2(pid,1),0);vec3 q=vec3(position)+normal*uF*more.r;${def.moves?'vec3 wp=(modelMatrix*vec4(q,1.)).xyz;float hw=floor(more.b*255./100.+.5);if(uOpen>.5&&hw>.5&&hw<1.5&&sliced(wp)>0.){gl_Position=vec4(2.,2.,2.,1.);return;}vec4 e=viewMatrix*vec4(moved(wp,hw,fib.x*.001),1.);':'vec4 e=viewMatrix*vec4(bend((modelMatrix*vec4(position,1.)).xyz)+(q-position)*modelMatrix[0][0],1.);'}vZ=-e.z;gl_Position=more.g>.5&&dot(normal,normal)<.4?vec4(2.,2.,2.,1.):projectionMatrix*e;}`,
   fragmentShader:`uniform float uSys,uDeep${def.thin?',uDet':''};flat varying int vId;varying float vZ,vImp;void main(){${def.thin?'if(vImp<uDet)discard;':''}`+'if(uDeep>.5){float d=clamp(vZ/12.,0.,.9999)*255.;gl_FragColor=vec4(floor(d)/255.,fract(d),0.,1.);return;}gl_FragColor=vec4(float(vId%256)/255.,float(vId/256)/255.,uSys/255.,1.);}'});
  // depth and part number of what is nearest, for the groove shadows and the lines between neighbours
  if(!def.thin)sys.gMat=new THREE.ShaderMaterial({uniforms:{...uni,uSys:{value:sys.index+1},uNF:this.shade.uni.uNF},vertexShader:`#include <common>\n#include <batching_pars_vertex>\nuniform sampler2D uS;uniform float uP,uSys;flat varying float vI;varying float vZ,vK;${def.moves?'attribute vec4 fib;'+MOVE:GLSL}
   void main(){int pid=int(getIndirectIndex(gl_DrawID));vec4 s=texelFetch(uS,ivec2(pid,0),0);vI=mod(float(pid)*7.+uSys*53.,254.)/255.;${def.moves?'vec3 wp=(modelMatrix*vec4(position,1.)).xyz;float hw=floor(texelFetch(uS,ivec2(pid,1),0).b*255./100.+.5);vK=uOpen>.5&&hw>.5&&hw<1.5?sliced(wp):-1.;vec4 e=viewMatrix*vec4(moved(wp,hw,fib.x*.001),1.);':'vK=-1.;vec4 e=viewMatrix*vec4(bend((modelMatrix*vec4(position,1.)).xyz),1.);'}vZ=-e.z;gl_Position=uP>.5&&((uP<1.5)!=(s.a>.5))?vec4(2.,2.,2.,1.):projectionMatrix*e;}`,
   side:def.moves?THREE.DoubleSide:THREE.FrontSide,fragmentShader:'uniform vec2 uNF;flat varying float vI;varying float vZ,vK;void main(){if(vK>0.)discard;float d=clamp((vZ-uNF.x)/(uNF.y-uNF.x),0.,1.)*65535.;float h=floor(d/256.);gl_FragColor=vec4(h/255.,floor(d-h*256.)/255.,vI+1./255.,1.);}'});
  sys.scene=new THREE.Scene();const sun=new THREE.DirectionalLight('#fff',2);sys.sun=sun;sys.scene.add(sun,sun.target,mesh);
  if(def.thin)sys.scene.add(new THREE.HemisphereLight('#fff','#b9b4cc',1.9));else{sun.color.set('#fff3e4');sun.intensity=2.3;const rim=sys.rim=new THREE.DirectionalLight('#cdd8ff',1.1);sys.scene.add(new THREE.HemisphereLight('#fff9f4','#a49aa6',.95),rim,rim.target)}
  this.systems.push(sys);this.paint();if(this.person)this.reshape(this.person);return sys}

 // ---- how fine: 0 only the main trunks, 1 every last twig. Each spot of a nerve knows how much nerve hangs beyond it
 async grade(routes){let t0=performance.now();const rest=async()=>{if(performance.now()-t0<9)return;await new Promise(r=>setTimeout(r,12));t0=performance.now()};const s=this.systems.find(x=>x.def.thin),m=s.mesh,A=m.geometry.attributes,sc=m.scale.x,at=m.position,n=routes.n,acc=new Float64Array(n),o=[...Array(n).keys()].sort((a,b)=>routes.d[b]-routes.d[a]);for(const i of o){let b=-1,e0=0;for(let k=routes.at[i];k<routes.at[i+1];k++){const e=routes.to[k],j=routes.a[e]===i?routes.b[e]:routes.a[e];if(routes.d[j]<routes.d[i]&&(b<0||routes.d[j]<routes.d[b])){b=j;e0=e}}acc[i]+=.002;if(b>=0)acc[b]+=acc[i]+routes.len[e0]}
  const v=Uint8Array.from(acc,x=>Math.max(1,Math.min(255,(Math.log10(x)+2.7)/4.3*255))),P=A.position.array,I=A.imp.array,at0=routes.pos0||routes.pos;for(const p of s.parts){await rest();const l=routes.nodes(p);if(!l.length)continue;for(const g of p.geo){await rest();const f=m.getGeometryRangeAt(g);for(let i=f.vertexStart;i<f.vertexStart+f.vertexCount;i++){const x=P[i*4]/65535*sc+at.x,y=P[i*4+1]/65535*sc+at.y,z=P[i*4+2]/65535*sc+at.z;let b=9,w=0;for(const j of l){const d=(at0[j*3]-x)**2+(at0[j*3+1]-y)**2+(at0[j*3+2]-z)**2;if(d<b){b=d;w=j}}I[i]=v[w]}}}A.imp.needsUpdate=true;this.dirty=true}
 fineness(v){const s=this.systems.find(x=>x.def.thin);s.uni.uDet.value=v>.995?0:(1-v)*.86;this.dirty=true}
 // ---- what is showing
 setOpacity(sysId,v){if(sysId==='skin'){if(this.skin)this.skin.opacity=v;this.dirty=true;return}if(sysId==='blood'){this.blood.opacity=v;this.dirty=true;return}const s=this.system(sysId);s.opacity=v;this.dirty=true}
 tone(set){this.toneSet=set;this.paint()}
 system(id){return this.systems.find(s=>s.def.id===id)}
 show(parts,on){for(const p of parts)p.shown=on;this.reveal(parts)}
 reveal(parts=this.parts){const f=this.only;for(const p of parts)p.sys.mesh.setVisibleAt(p.inst,p.shown&&!p.gone&&(!f||f.parts.has(p)||p.sys.def.frame||f.faint&&!f.hide?.has(p.sys.def.id)&&(!f.near||!p.sys.def.thin||f.near.has(p))));this.dirty=true}
 // follow a chosen set: {parts:Set, colors:Map(part to colour), faint:bool, own:Set, near:Set, hide:Set}. Parts not in "own" are only on the way there, so they lose their skin twigs. Everything else is hidden, or faint: then "near" limits which
 // thin parts stay faintly visible and "hide" names systems that go completely. null shows the whole body again
 follow(f){this.only=f;for(const p of this.parts)if(p.fat){const a=(p.sys.parts.length+p.inst)*4,inn=f?.parts.has(p);p.sys.state[a]=inn?255:p.fat;p.sys.state[a+1]=inn&&f.own&&!f.own.has(p)?255:0}this.reveal();this.paint()}
 group(sysId,g){return this.system(sysId).parts.filter(p=>p.card.g===g)}

 // ---- connections. A part can come in one piece per spinal level; a card's "up" names what it branches from, "ups" lists all of them where nerves merge
 get(sys,key,side='',lv=null){let l=(this.keys.get(`${sys}:${key}`)||[]).filter(q=>!side||!q.side||q.side===side);if(lv&&l.some(q=>q.lv))l=l.filter(q=>!q.lv||lv.includes(q.lv));return l}
 levels(p){return p.lv?[p.lv]:p.card.lv||null}
 meet(p,q){const a=this.levels(p),b=this.levels(q);return!a||!b||a.some(x=>b.includes(x))}
 parents(p){const c=p.card,o=[];for(const k of c.ups||(c.up?[c.up]:[]))for(const q of this.get(p.sys.def.id,k,p.side,this.levels(p)))if(this.meet(p,q))o.push(q);return o}
 walk(p,next){const o=new Set(),todo=[p];while(todo.length)for(const q of next(todo.pop()))if(q!==p&&!o.has(q)&&this.meet(p,q)){o.add(q);todo.push(q)}return[...o]}
 upstream(p){return this.walk(p,q=>this.parents(q))}
 children(p){const s=p.sys;if(!s.kids){s.kids=new Map();for(const q of s.parts)for(const u of this.parents(q))s.kids.has(u)?s.kids.get(u).push(q):s.kids.set(u,[q])}return s.kids.get(p)||[]}
 downstream(p){return this.walk(p,q=>this.children(q))}
 // the way back from a nerve to where it starts, as steps of [{key,parts}]. Where levels take different roads, they wait for each other
 rank(sys,k,seen=''){const m=this.ranks||(this.ranks=new Map()),id=sys+k;if(m.has(id))return m.get(id);if(seen.includes('|'+k+'|'))return 0;const c=this.keys.get(sys+':'+k)?.[0].card,u=c?c.ups||(c.up?[c.up]:[]):[],r=u.length?1+Math.max(...u.map(x=>this.rank(sys,x,seen+'|'+k+'|'))):0;m.set(id,r);return r}
 route(from){const sys=from[0].sys.def.id,out=[],done=new Set();let front=[...from];while(front.length&&out.length<24){const R=Math.max(...front.map(p=>this.rank(sys,p.key))),now=front.filter(p=>this.rank(sys,p.key)===R);front=front.filter(p=>!now.includes(p));now.forEach(p=>done.add(p));
   const g=new Map();for(const p of now)g.has(p.key)?g.get(p.key).push(p):g.set(p.key,[p]);out.unshift([...g].map(([key,parts])=>({key,parts})));
   for(const p of now){const c=p.card,want=new Set(this.levels(p)||[]);let first=true;for(const k of c.up?[c.up,...(c.ups||[]).filter(k=>k!==c.up)]:c.ups||[]){const l=this.get(sys,k,p.side,this.levels(p)).filter(q=>this.meet(p,q)&&!done.has(q)),lv=l.flatMap(q=>this.levels(q)||[]).filter(x=>want.has(x));if(!l.length||!first&&!lv.length)continue;first=false;lv.forEach(x=>want.delete(x));for(const q of l)if(!front.includes(q))front.push(q);if(!want.size)break}}}
  out.pop();return out}

 // ---- a different person. The shapes stay as they are: only the stretch map changes, and the few numbers kept on this side (middles, sizes, boxes) are moved along
 // map: {bend(point), map, u} from person.js, or null for the standard body
 reshape(who,k=1){const on=!!who&&k>0,b=v=>{if(!on)return v;const q=who.bend(v);return k===1?q:q.map((x,i)=>v[i]+(x-v[i])*k)};if(who)upload(who.map,who.u);BEND.uWk.value=on?k:0;this.person=on?who:null;this.bendAt=b;
  for(const p of this.parts){if(!p.c0){p.c0=p.c.clone();p.r0=p.r;p.box0=p.box}const c=p.c0.toArray(),q=b(c);p.c.fromArray(q);if(!on){p.r=p.r0;p.box=p.box0;p.reach=p.r0;continue}
   const lo=[9,9,9],hi=[-9,-9,-9],B=p.box0||[...c.map(x=>x-p.r0),...c.map(x=>x+p.r0)];for(let i=0;i<8;i++){const w=b([B[i&1?3:0],B[i&2?4:1],B[i&4?5:2]]);for(let j=0;j<3;j++){lo[j]=Math.min(lo[j],w[j]);hi[j]=Math.max(hi[j],w[j])}}
   let far=0,near=0;for(let j=0;j<3;j++)for(const s of[-1,1]){const v=[...c];v[j]+=s*p.r0*.8;const w=b(v),d=Math.hypot(w[0]-q[0],w[1]-q[1],w[2]-q[2])/.8;far=Math.max(far,d);near+=d/6}p.r=near;p.reach=far*1.2+.01;p.box=p.box0?[...lo,...hi]:undefined}
  for(const s of this.systems){const m=s.mesh,k1=1/m.scale.x;for(const p of s.parts)for(const g of p.geo){const S=m.getBoundingSphereAt(g,new THREE.Sphere());const I=m._geometryInfo[g];if(!I.keep)I.keep=S.clone();if(on){I.boundingSphere.center.copy(p.c).sub(m.position).multiplyScalar(k1);I.boundingSphere.radius=p.reach*k1}else I.boundingSphere.copy(I.keep)}}
  const all=(o)=>{if(!o?.pos)return;if(!o.pos0){if(!on)return;o.pos0=o.pos;o.pos=new Float32Array(o.pos0)}const P=o.pos0,Q=o.pos;if(!on){Q.set(P);return}for(let i=0;i<P.length;i+=3){const w=b([P[i],P[i+1],P[i+2]]);Q[i]=w[0];Q[i+1]=w[1];Q[i+2]=w[2]}};
  all(this.blood);all(this.glow.routes);if(this.glow.routes)this.glow.build();const top=b([0,1.642,.09])[1];this.tall=top/1.642;this.ctl.box?.max.set(Math.max(.4,this.tall*.42),1.7*this.tall,.36);this.lines_=null;this.aoKept=false;this.dirty=true;this.onShape?.()}
 spot(v){if(!this.bendAt)return v;return v.isVector3?new THREE.Vector3(...this.bendAt(v.toArray())):this.bendAt(v)}
 placed([t,h,w]){if(!this.person)return[t,h,w];const b=this.bendAt,c=b(t),lim=y=>Math.min(1.642,Math.max(0,y)),y1=lim(t[1]+h/2),y0=lim(t[1]-h/2),k=Math.max(.6,(b([0,y1,.09])[1]-b([0,y0,.09])[1])/Math.max(.02,y1-y0)),e=.04,kw=(b([t[0]+e,t[1],t[2]])[0]-b([t[0]-e,t[1],t[2]])[0])/2/e;if(h>1.2)c[1]=t[1]*this.tall;return[c,h*k,w*Math.max(k,Math.min(1.5,kw))]}
 select(p){this.selected=p;this.paint();this.onSelect(p)}
 // ---- links between systems: a muscle or tooth card names its nerve (by), a nerve's card names what it serves (moves)
 driver(p){return p.card.by?this.get(p.sys.def.by,p.card.by,p.side):[]}
 serves(nerves){const o=new Set(),to=this.systems.filter(x=>nerves.length&&x.def.by===nerves[0].sys.def.id);for(const q of nerves)for(const k of q.card.moves||[])for(const s of to)this.get(s.def.id,k,q.side).forEach(x=>o.add(x));return[...o]}
 driven(p){return this.serves([p,...this.downstream(p)])}
 paint(){const p=this.selected,f=this.only,lit=new Set(),dims=new Set();
  if(p){lit.add(p);dims.add(p.sys);const wires=p.card.by?this.driver(p):p.card.up!==undefined?[p]:[];
   for(const w of wires){dims.add(w.sys);lit.add(w);this.upstream(w).forEach(q=>lit.add(q));
    if(w===p){this.downstream(p).forEach(q=>lit.add(q));for(const q of this.driven(p)){dims.add(q.sys);lit.add(q)}}}}
  else if(f){f.parts.forEach(q=>lit.add(q));for(const s of this.systems)if(f.faint?!s.def.frame||s.parts.some(q=>lit.has(q)):s.parts.some(q=>lit.has(q)))dims.add(s)}
  const col=new THREE.Color();
  for(const s of this.systems){for(const q of s.parts){const own=(!dims.has(s)||lit.has(q))&&!this.wait?.has(q);q.on=own;
    col.set(this.hot?.has(q)?'#ffb300':own?thinInk(s,f?.colors.get(q)||(s.def.tones&&q.card.tone!==undefined&&q.card.kind!=='tendon'?s.def.tones[this.toneSet][q.card.tone]:s.def.groups[q.card.g].color)):DIM).convertLinearToSRGB();const a=q.inst*4;s.state[a]=col.r*255;s.state[a+1]=col.g*255;s.state[a+2]=col.b*255;s.state[a+3]=q===p||this.hot?.has(q)?255:own?170:85}
   s.tex.needsUpdate=true}
  this.dims=dims;this.dirty=true}

 // ---- drawing
 size(){const w=this.stage.clientWidth,h=this.stage.clientHeight;if(!w||!h)return;const first=this.W===1;this.W=w;this.H=h;this.R.setSize(w,h);this.cam.aspect=w/h;this.cam.updateProjectionMatrix();if(first||this.home)this.goTo(this.home||null,{quick:true,keep:true});if(this.systems.length)this.draw()}
 prepare(){const cam=this.cam,per=2*this.half/this.H,dist=cam.position.distanceTo(this.ctl.target),mpp=dist*per;this.mpp=mpp;const nr=Math.max(.004,dist*.05),fr=dist+2.6;if(Math.abs(cam.near/nr-1)>.02||Math.abs(cam.far/fr-1)>.02){cam.near=nr;cam.far=fr;cam.updateProjectionMatrix()}
  const coarse=this.resting?1:this.heavy||1.25,under=this.systems.some(s=>!s.def.thin&&!s.def.frame&&s.opacity>.75); // over solid muscle, nerves are drawn as fine lines
  for(const s of this.systems){s.uni.uF.value=s.def.thin?Math.min(.0026,Math.max(0,(under&&!this.dims?.has(s)?.5:1.15)*mpp-.0006))/s.mesh.scale.x:0;
   for(const p of s.parts){if(p.geo.length>1&&s.opacity>.01){const near=Math.max(.02,cam.position.distanceTo(p.c)-p.r)*per,ok=near*.7*(this.only?.parts.has(p)&&s.def.thin?.45:coarse);let want=0;for(let k=1;k<p.geo.length;k++)if(p.err[k]<ok*(k===p.now?1.2:1))want=k;if(want!==p.now){p.now=want;s.mesh.setGeometryIdAt(p.inst,p.geo[want])}}}
   s.sun.position.copy(cam.localToWorld(new THREE.Vector3(.4,.7,1)));s.sun.target.position.copy(cam.position);if(s.rim){s.sun.position.copy(cam.localToWorld(new THREE.Vector3(-.75,.95,.75)));s.rim.position.copy(cam.localToWorld(new THREE.Vector3(1,.35,-.55)));s.rim.target.position.copy(cam.position)}}}
 draw(){const R=this.R,cam=this.cam;cam.updateMatrixWorld();this.prepare();R.info.reset();
  // each job is [system, opacity, which parts: 0 all, 1 lit, 2 dimmed]. When something is chosen, it is drawn first and the rest fades over it
  const K=this.skin,kO=K?.ready&&K.v?K.opacity||0:0,whole=kO>.98&&!this.only&&!this.selected;const jobs=[];if(!whole)for(const s of this.systems)if(s.opacity>.01){if(this.dims?.has(s)&&!s.def.thin)jobs.push([s,this.selected?.sys===s?Math.max(.8,s.opacity):s.opacity,1],[s,Math.min(.3,s.opacity),2]);else jobs.push([s,s.opacity,0])}
  const solid=jobs.filter(j=>j[1]>.98),clear=jobs.filter(j=>j[1]<=.98).sort((a,b)=>(a[2]===2)-(b[2]===2)||a[0].index-b[0].index); // inner systems first, dimmed parts last
  if(!(this.beating&&this.still&&this.aoKept)){this.aoKept=true;this.shade.before(whole?[[K.job,1,0]]:jobs.filter(j=>!j[0].def.thin&&j[1]>=.2),cam,this.W,this.H,this.ratio,this.mpp,!this.resting)}R.setRenderTarget(null);R.setClearColor(BG,1);R.clear();this.shade.backdrop();if(!this.only||this.only.faint){const F=this.floor||(this.floor=new THREE.Scene().add(floor(.52,-.006,.26)));F.visible=cam.position.y>.02;F.children[0].material.uniforms.k.value=.26*Math.min(1,Math.max(0,(this.mpp-.0012)/.002));if(F.visible)R.render(F,cam)}
  for(const[s,,part]of solid){s.uni.uP.value=part;Object.assign(s.mat,{colorWrite:true,depthWrite:true,opacity:1,transparent:false});R.render(s.scene,cam)}
  if(!whole&&this.blood.ready&&this.blood.opacity>.01){this.blood.prepare(cam,this.W,this.H,this.ratio,2*this.half/this.H,this.mpp);if(this.mpp<.0014&&this.live.uOpen.value>.5)this.chambers.draw(cam,this.blood,this.ratio,this.H);this.blood.draw(cam)}
  for(const[s,o,part]of clear){s.uni.uP.value=part; // depth first, then colour, so only the nearest surface is tinted
   Object.assign(s.mat,{colorWrite:false,depthWrite:true,opacity:1,transparent:false});R.render(s.scene,cam);
   Object.assign(s.mat,{colorWrite:true,depthWrite:false,opacity:o,transparent:true});R.render(s.scene,cam)}
  if(kO>.01&&(!this.only||this.only.faint)){const z=whole?1:Math.min(1,Math.max(0,(this.mpp-.00035)/.0009));if(z>.02)K.draw(cam,whole?1:Math.min(.9,kO)*z)}
  if(this.glow.active)this.glow.draw(cam,this.W,this.H,this.ratio,2*this.half/this.H,performance.now(),true);
  this.stats={calls:R.info.render.calls,triangles:R.info.render.triangles};this.onDraw(this)}
 tick(t){const dt=Math.min(60,t-this.last)||0;this.last=t;if(this.stage.clientHeight<2)return; // covered: rest
  if(this.organ?.on)return this.organTick(dt);
  if(this.unit?.on)return this.unitTick(dt);
  if(this.micro?.on){this.ctl.enabled=false;if(this.ratio!==Math.min(2,this.best))this.sharp(Math.min(2,this.best));const B=this.blood;B.tick(dt/1000);this.micro.draw(B.playing&&!this.freeze?dt/1000*B.rate:0,this.W,this.H,Math.max(0,Math.sin(B.phase/B.T*Math.PI*2)));this.onBeat?.(performance.now());return}this.ctl.enabled=true;
  if(this.fly){const f=this.fly,k=Math.min(1,(performance.now()-f.t0)/650),e=k*k*(3-2*k),{a,b}=f;this.ctl.target.lerpVectors(f.A,f.B,e);this.lastTurn=performance.now();
   this.cam.position.setFromSphericalCoords(a.radius+(b.radius-a.radius)*e,a.phi+(b.phi-a.phi)*e,a.theta+f.turn*e).add(this.ctl.target);this.ctl.settle(e);this.dirty=true;if(k===1)this.fly=null}
  this.ctl.update();if(!this.fly)this.pace(this.cam.position.distanceTo(this.ctl.target));
  const now=performance.now();if(this.wave)this.step(now);
  // the pump: while blood shows, time runs and every picture is new
  const B=this.blood,beating=this.beating=B.ready&&B.opacity>.01&&B.playing&&!document.hidden&&!this.freeze;if(beating){B.tick(Math.min(.1,(t-(this.lastBeat||t))/1000));this.lastBeat=t}else this.lastBeat=0;
  if(B.ready){const p=pump(B.phase,B.T),L=this.live;L.uC.value=p.C;L.uA.value=p.A;L.uB.value=B.breath}
  const turning=!!this.fly||now-(this.lastTurn||0)<120;
  if((this.dirty||beating)&&this.W>1&&!this.hold){const only=beating&&!this.dirty&&!turning;this.still=only&&this.resting;this.dirty=false;
   if(turning){this.resting=false;this.moved=now;this.told=false;if(this.ratio!==this.move)this.sharp(this.move);this.draw();
    // measure while moving: groove shadows go first, then pixels, then detail; ease back when there is room
    if(dt>4){this.ema=(this.ema||20)*.88+dt*.12;if(now-(this.tuned||0)>450){if(this.ema>34){this.tuned=now;if(!this.shade.lazy)this.shade.lazy=true;else if(this.move>1.2)this.move=Math.max(1,this.move*.82);else this.heavy=Math.min(3,(this.heavy||1.25)*1.4)}else if(this.ema<18&&this.move<this.best){this.tuned=now;this.move=Math.min(this.best,this.move*1.08)}}}}
   else{const r=beating?Math.min(this.best,this.pulseRatio||this.best):this.best;if(!this.resting){this.resting=true;this.moved=now;this.still=false}else if(!only&&!beating){this.moved=now;this.told=false}if(this.ratio!==r){this.sharp(r);this.still=false}this.draw();
    // a beating heart needs a steady picture rate: give up sharpness first
    if(beating&&dt>4){this.ebb=(this.ebb||16)*.93+dt*.07;if(now-(this.tuned2||0)>700){if(this.ebb>27&&r>.9){this.tuned2=now;this.pulseRatio=Math.max(.9,r*.84)}else if(this.ebb<17.5&&r<this.best){this.tuned2=now;this.pulseRatio=Math.min(this.best,r*1.06)}}}
    if(!this.told&&now-this.moved>220){this.told=true;this.onRest(this)}}
   this.onBeat?.(now)}
  else if(!this.resting&&this.moved&&now-this.moved>140&&!this.hold){this.resting=true;if(this.ratio!==this.best)this.sharp(this.best);this.draw();this.told=false}
  else{if(this.resting&&!this.told&&now-this.moved>220&&!this.hold){this.told=true;this.onRest(this)}
   // a moving light over a still body: only the light is drawn again, about 30 times a second
   if(this.glow.moving&&this.glow.active&&!this.hold&&now-(this.lit30||0)>32){this.lit30=now;if(!this.glow.draw(this.cam,this.W,this.H,this.ratio,2*this.half/this.H,now,false))this.dirty=true}}}
 // one organ on the table: the body waits while the organ viewer draws
 organTick(dt){const o=this.organ,B=this.blood,r=this.orgRatio||(this.orgRatio=Math.min(2,this.best));this.ctl.enabled=false;if(this.ratio!==r){this.sharp(r);o.dirty=true}o.playing=!this.freeze;if(B.ready&&!this.freeze)B.tick(dt/1000);const drew=o.draw(dt/1000,this.W,this.H,B.ready?B.phase/B.T:0);
  // keep it moving smoothly on any phone: soft shadows go first, then sharpness
  if(drew&&dt>4){this.ebo=(this.ebo||18)*.9+dt*.1;const n=performance.now();if(n-(this.tuned3||0)>600){if(this.ebo>36){this.tuned3=n;if(r>1.3)this.orgRatio=Math.max(1.2,r*.85);else o.uni.uSh.value=0}else if(this.ebo<17&&r<this.best){this.tuned3=n;this.orgRatio=Math.min(this.best,r*1.08)}}}this.onBeat?.(performance.now())}
 // a close-up: always moving, so sharpness gives way first
 unitTick(dt){const u=this.unit,B=this.blood,held=this.freeze,r=held?this.best:this.uRatio||(this.uRatio=Math.min(2,this.best));this.ctl.enabled=false;if(this.ratio!==r){this.sharp(r);u.dirty=true}if(B.ready&&!held)B.tick(dt/1000);u.draw(held?0:dt/1000,this.W,this.H,B.ready?Math.max(0,Math.sin(B.phase/B.T*Math.PI*2)):0);if(dt>4&&!held){this.ebu=(this.ebu||18)*.92+dt*.08;const n=performance.now();if(n-(this.tuned4||0)>700){if(this.ebu>30&&r>1){this.tuned4=n;this.uRatio=Math.max(1,r*.86)}else if(this.ebu<17.2&&r<Math.min(2,this.best)){this.tuned4=n;this.uRatio=Math.min(2,this.best,r*1.06)}}}this.onBeat?.(performance.now())}
 sharp(r){this.ratio=r;this.R.setPixelRatio(r)}
 // ---- light up a list of steps one after another, e.g. from the cord out to the skin. What has not been reached yet waits in the dark
 play(steps,pace=650){this.wave={steps,pace,t0:performance.now(),at:-1};this.step(performance.now())}
 stop(){if(!this.wave&&!this.hot)return;this.wave=this.hot=this.wait=null;this.onStep(null);this.paint()}
 step(now){const w=this.wave,k=Math.floor((now-w.t0)/w.pace);if(k===w.at)return;w.at=k;if(k>=w.steps.length+1)return this.stop();
  if(k<w.steps.length){this.hot=new Set(w.steps[k]);this.wait=new Set(w.steps.slice(k+1).flat());this.onStep(w.steps[k],k,w.steps.length)}else{this.hot=null;this.wait=null}this.paint()}
 // ---- what is in view: for each part of one system, how many small squares of the screen it fills and where its middle is
 inView(sys,cols=110){const s=this.system(sys);if(!s||s.opacity<=.01)return[];const w=cols,h=Math.max(8,Math.round(cols*this.H/this.W)),R=this.R,cam=this.cam;if(!this.rt2||this.rt2.width!==w||this.rt2.height!==h){this.rt2?.dispose();this.rt2=new THREE.WebGLRenderTarget(w,h);this.buf2=new Uint8Array(w*h*4)}
  const keep=s.uni.uF.value;if(s.def.thin)s.uni.uF.value=Math.max(keep,.75*this.mpp*this.W/w/s.mesh.scale.x);const ratio=R.getPixelRatio();R.setRenderTarget(this.rt2);R.setClearColor(0,0);R.clear();
  s.mesh.material=s.pickMat;R.render(s.scene,cam);s.mesh.material=s.mat;s.uni.uF.value=keep;R.readRenderTargetPixels(this.rt2,0,0,w,h,this.buf2);R.setRenderTarget(null);
  const B=this.buf2,m=new Map();for(let j=0;j<h;j++)for(let i=0;i<w;i++){const a=(j*w+i)*4;if(!B[a+2])continue;const id=B[a]+B[a+1]*256;let e=m.get(id);if(!e)m.set(id,e={n:0,x:0,y:0,px:[]});e.n++;e.x+=i;e.y+=j;e.px.push(i,j)}
  const f=this.W/w,o=[];for(const[id,e]of m){const cx=e.x/e.n,cy=e.y/e.n;let b=1e9,X=0,Y=0;for(let k=0;k<e.px.length;k+=2){const d=(e.px[k]-cx)**2+(e.px[k+1]-cy)**2;if(d<b){b=d;X=e.px[k];Y=e.px[k+1]}}o.push({part:s.parts[id],n:e.n,share:e.n/(w*h),x:(X+.5)*f,y:this.H-(Y+.5)*f})}return o}

 // ---- moving the view. A view is [centre, height, width] in metres
 goTo(view,{angle=null,quick=false,keep=false,real=false}={}){if(!view)return;const[t,h,w]=real?view:this.placed(view),I=this.inset||[0,0],free=Math.max(.4,(this.H-I[0]-I[1])/this.H),d=Math.max(h/free,w/this.cam.aspect)/2/this.half*1.04,B=new THREE.Vector3(...t);B.y+=(I[0]-I[1])/2*(2*d*this.half/this.H);const cur=this.cam.position.clone().sub(this.ctl.target);
  const s0=new THREE.Spherical().setFromVector3(cur.lengthSq()?cur:new THREE.Vector3(0,0,1)),th=angle===null?(cur.lengthSq()?s0.theta:0):angle,b=new THREE.Spherical(d,Math.PI/2-.05,th);
  if(!keep)this.home=null;this.fly=null;
  if(quick||this.calm){this.cam.position.setFromSpherical(b).add(B);this.ctl.target.copy(B);this.ctl.settle();this.ctl.update();this.dirty=true;return}
  let turn=th-s0.theta;turn=Math.atan2(Math.sin(turn),Math.cos(turn));this.fly={t0:performance.now(),A:this.ctl.target.clone(),B,a:s0,b,turn}}
 // remember a camera position, and fly back to it
 pose(){return{p:this.cam.position.clone(),t:this.ctl.target.clone()}}
 goPose(o){if(!o)return;const B=o.t.clone(),a=new THREE.Spherical().setFromVector3(this.cam.position.clone().sub(this.ctl.target)),b=new THREE.Spherical().setFromVector3(o.p.clone().sub(o.t));this.home=null;this.fly=null;
  if(this.calm){this.cam.position.copy(o.p);this.ctl.target.copy(B);this.ctl.settle();this.ctl.update();this.dirty=true;return}let turn=b.theta-a.theta;turn=Math.atan2(Math.sin(turn),Math.cos(turn));this.fly={t0:performance.now(),A:this.ctl.target.clone(),B,a,b,turn}}
 get angle(){const v=this.cam.position.clone().sub(this.ctl.target);return Math.atan2(v.x,v.z)}
 focus(p){const s=Math.max(.05,p.r*2.3);this.goTo([p.c.toArray(),s,s*.8],{real:true})}
 // frame a set of parts by their outer box
 fit(parts,{angle=null,quick=false}={}){const lo=[9,9,9],hi=[-9,-9,-9];for(const p of parts)for(let k=0;k<3;k++){const b=p.box||[p.c.x-p.r,p.c.y-p.r,p.c.z-p.r,p.c.x+p.r,p.c.y+p.r,p.c.z+p.r];lo[k]=Math.min(lo[k],b[k]);hi[k]=Math.max(hi[k],b[k+3])}
  const d=hi.map((x,k)=>x-lo[k]),th=angle??new THREE.Spherical().setFromVector3(this.cam.position.clone().sub(this.ctl.target)).theta,w=Math.abs(Math.cos(th))*d[0]+Math.abs(Math.sin(th))*d[2],deep=Math.abs(Math.sin(th))*d[0]+Math.abs(Math.cos(th))*d[2];
  this.goTo([hi.map((x,k)=>(x+lo[k])/2),Math.max(.03,d[1]*1.1+deep*.25),Math.max(.03,w*1.1+deep*.15)],{angle,quick,real:true})}
 // turn to face one side, in place. level: stand it upright too
 turnTo(angle,level){this.fly=null;this.steady();const o=this.pose(),v=o.p.clone().sub(o.t),P=this.ctl.pivot||o.t,s=new THREE.Spherical().setFromVector3(v),q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),angle-s.theta);o.t.sub(P).applyQuaternion(q).add(P);s.theta=angle;s.phi=level?Math.PI/2-.05:Math.min(2.44,Math.max(.7,s.phi));o.p.setFromSpherical(s).add(o.t);const h=this.home;this.goPose(o);this.home=h}

 // a part flies off to the side it sits on, and is gone
 toss(p){const m=p.sys.mesh,s=m.scale.x,d=p.c.clone().sub(new THREE.Vector3(p.c.x*.3,p.c.y,.06));if(d.length()<.02)d.set(0,0,1);d.normalize().multiplyScalar(.5).add(new THREE.Vector3(0,.12,0));if(this.calm||p.sys.def.moves){this.show([p],false);return}const M=new THREE.Matrix4(),t0=performance.now(),go=()=>{const k=Math.min(1,(performance.now()-t0)/330),e=k*k*.8+k*.2;M.makeTranslation(d.x*e/s,d.y*e/s,d.z*e/s);m.setMatrixAt(p.inst,M);this.dirty=true;if(k<1)requestAnimationFrame(go);else{this.show([p],false);m.setMatrixAt(p.inst,M.identity())}};go()}
 // ---- keep turning calm at any zoom: pivot on the surface in view, and turn slower the closer you are
 steady(){if(this.fly||!this.systems.length||!this.ctl.enabled)return;const d=this.depthAhead();const now=this.cam.position.distanceTo(this.ctl.target),D=d||now;
  if(d){const dir=this.cam.getWorldDirection(new THREE.Vector3());this.ctl.target.copy(this.cam.position).addScaledVector(dir,Math.max(d,this.ctl.minDistance*1.01))}
  this.pace(D);this.ctl.pivot=this.middle(d)}
 pace(D){const k=Math.min(1,Math.max(.07,Math.sqrt(D/4)));this.ctl.rotateSpeed=k;this.ctl.zoomSpeed=.55+.45*k}
 // the line down the middle of the trunk, each arm and each leg, as a row of points with a thickness
 get lines(){if(this.lines_)return this.lines_;const s=this.system('skeleton'),V=(x,y,z)=>new THREE.Vector3(x,y,z),at=(k,e)=>s?.parts.find(p=>p.key===k&&(!e||p.side===e));if(!s||!at('Humerus','l')||!at('Femur','l'))return[];const out=[],put=(a,b,r)=>{const n=Math.max(2,Math.ceil(a.distanceTo(b)/.02));for(let i=0;i<=n;i++)out.push({p:a.clone().lerp(b,i/n),r})};
  for(const e of['l','r']){const h=at('Humerus',e),f=at('Radius',e).c.clone().lerp(at('Ulna',e).c,.5),d=f.clone().sub(h.c).normalize(),el=h.c.clone().addScaledVector(d,h.r*.95),w=f.clone().addScaledVector(f.clone().sub(el).normalize(),.12);put(h.c.clone().addScaledVector(d,-h.r),el,.045);put(el,w,.04);put(w,at('Distal phalanx of second finger of hand',e).c,.03);
   const m=at('Femur',e),t=at('Tibia',e),k=m.c.clone().lerp(t.c,m.r/(m.r+t.r));put(m.c.clone().add(V(0,m.r*.9,0)),k,.08);put(k,at('Talus',e).c,.05);put(at('Talus',e).c,at('Distal phalanx of second finger of foot',e).c,.035)}
  const z=(at('Vertebra T7').c.z+at('Body of sternum').c.z)/2,n=at('Vertebra T1').c.y;put(V(0,at('Sacrum').c.y,z-.02),V(0,n-.04,z),.15);put(V(0,n,z-.03),V(0,at('Frontal bone').c.y+.05,z-.01),.08);return this.lines_=out}
 // what to turn round. The chosen part if it fills a fair piece of the picture, else the middle of the limb or trunk in view, and very close up the surface itself
 middle(d){const c=this.cam,t=this.ctl.target,D=c.position.distanceTo(t),tall=2*this.half*D,on=this.only&&!this.only.faint?[...(this.only.own?.size?this.only.own:this.only.parts)]:this.selected?[this.selected]:null;
  if(on?.length){const b=new THREE.Box3();for(const p of on)b.union(new THREE.Box3(p.c.clone().subScalar(p.r),p.c.clone().addScalar(p.r)));const m=b.getCenter(new THREE.Vector3()),s=Math.max(...b.getSize(new THREE.Vector3()).toArray()),q=m.clone().project(c);if(s>tall*.3&&s<tall*2.2&&Math.abs(q.x)<1.1&&Math.abs(q.y)<1.1)return m}
  const dir=c.getWorldDirection(new THREE.Vector3());
  if(tall>1.05){const mid=new THREE.Vector3(0,.86*this.tall,.09),q=mid.clone().project(c);if(Turn.free&&Math.abs(q.x)<.8&&Math.abs(q.y)<.8)return mid;const h=dir.x*dir.x+dir.z*dir.z,s=h>.05?-(t.x*dir.x+(t.z-.09)*dir.z)/h:0;return new THREE.Vector3(0,h>.05?Math.min(1.65*this.tall,Math.max(0,t.y+dir.y*s)):.86*this.tall,.09)}
  const v=new THREE.Vector3();let best=null,bc=1e9;for(const l of this.lines){v.copy(l.p).sub(c.position);const a=v.dot(dir);if(a<=0)continue;const off=Math.sqrt(Math.max(0,v.lengthSq()-a*a)),k=Math.max(0,off-l.r)*3+off*.2+(d?Math.abs(a-d-l.r):a*.2);if(k<bc){bc=k;best=l.p}}
  if(!best)return t.clone();const x=Math.min(1,Math.max(0,(tall-.05)/.17));return t.clone().lerp(best,x*x*(3-2*x))}
 depthAhead(){const Q=45,R=this.R,cam=this.cam;this.prepare();cam.updateMatrixWorld();cam.setViewOffset(this.W,this.H,this.W/2-Q/2,this.H/2-Q/2,Q,Q);R.setRenderTarget(this.rt);R.setClearColor(0,0);R.clear();
  for(const s of this.systems)if(s.opacity>.04){s.pickMat.uniforms.uDeep.value=1;s.mesh.material=s.pickMat;R.render(s.scene,cam);s.mesh.material=s.mat;s.pickMat.uniforms.uDeep.value=0}
  R.readRenderTargetPixels(this.rt,0,0,Q,Q,this.buf);R.setRenderTarget(null);cam.clearViewOffset();this.dirty=true;
  let best=0,bd=1e9;for(let j=0;j<Q;j++)for(let i=0;i<Q;i++){const a=(j*Q+i)*4;if(this.buf[a+3]){const q=(i-22)**2+(j-22)**2;if(q<bd){bd=q;best=(this.buf[a]+this.buf[a+1]/255)/255*12}}}return best}

 // everything that lies under one spot, one system at a time, whatever is showing
 probe(x,y){const S=this.systems,keep=S.map(s=>s.opacity),list=[];for(const s of S){S.forEach(q=>q.opacity=q===s?1:0);const p=this.pickAt(x,y);if(p&&!p.gone)list.push(p)}S.forEach((s,i)=>s.opacity=keep[i]);return{list,vessel:this.blood.ready&&list.length?this.pickVessel(x,y):-1}}
 pickVessel(x,y){const Q=45,cam=this.cam;this.prepare();this.blood.prepare(cam,this.W,this.H,1,2*this.half/this.H,this.mpp);const solid=this.systems.some(s=>!s.def.thin&&!s.def.frame&&s.opacity>.9&&s.def.id==='muscles');cam.setViewOffset(this.W,this.H,x-Q/2,y-Q/2,Q,Q);const v=this.blood.pick(cam,this.rt,this.buf,solid?9:15);cam.clearViewOffset();this.dirty=true;return v}
 // ---- touch: find the nearest part to the finger, thin things first
 pickAt(x,y){const Q=45,R=this.R,cam=this.cam,seen=this.systems.filter(s=>s.opacity>.01);this.prepare();
  const scan=(list,reach)=>{cam.setViewOffset(this.W,this.H,x-Q/2,y-Q/2,Q,Q);R.setRenderTarget(this.rt);R.setClearColor(0,0);R.clear();
   for(const s of list){s.mesh.material=s.pickMat;R.render(s.scene,cam);s.mesh.material=s.mat}
   R.readRenderTargetPixels(this.rt,0,0,Q,Q,this.buf);R.setRenderTarget(null);cam.clearViewOffset();
   let best=null,bd=reach*reach;for(let j=0;j<Q;j++)for(let i=0;i<Q;i++){const a=(j*Q+i)*4,s=this.buf[a+2];if(s){const sys=this.systems[s-1],d=(i-22)**2+(j-22)**2-(sys.def.thin?60:0);if(d<bd){bd=d;best=sys.parts[this.buf[a]+this.buf[a+1]*256]}}}return best};
  const thin=seen.filter(s=>s.def.thin),wall=seen.some(s=>!s.def.thin&&s.opacity>.9);
  const rest=seen.filter(s=>!s.def.thin).sort((a,b)=>b.opacity-a.opacity);let hit=wall?scan(seen,16):scan(thin,18);for(const s of rest)hit=hit||scan([s],8);/* of the see-through systems, the clearest one wins */this.dirty=true;return hit}
 taps(){const c=this.R.domElement,pts=new Set();let dn=null;
  c.addEventListener('pointerdown',e=>{pts.add(e.pointerId);if(this.fly){this.fly=null;this.ctl.even()}this.home=null;dn=pts.size>1?null:[e.clientX,e.clientY,performance.now()]});
  addEventListener('pointerup',e=>{pts.delete(e.pointerId);if(dn&&e.target===c&&Math.hypot(e.clientX-dn[0],e.clientY-dn[1])<8&&performance.now()-dn[2]<500){const r=c.getBoundingClientRect();const px=e.clientX-r.left,py=e.clientY-r.top;if(this.unit?.on){this.unit.onTap?.(this.unit.pick(px,py));dn=null;return}if(this.organ?.on){const o=this.organ;(o.onTap||o.onPart)?.call(o,o.pick(px,py));dn=null;return}if(this.blood.ready&&this.blood.opacity>.25&&this.onVessel){const v=this.pickVessel(px,py);if(v>=0&&this.onVessel(v,px,py)){dn=null;return}}const hit=this.pickAt(px,py);this.onTap?this.onTap(hit,e.clientX-r.left,e.clientY-r.top):this.select(hit)}dn=null});
  addEventListener('pointercancel',e=>{pts.delete(e.pointerId);dn=null})}
 project(v){const q=v.clone().project(this.cam);return[(q.x+1)/2*this.W,(1-q.y)/2*this.H]}
}
