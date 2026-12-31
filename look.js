// How solid parts (muscle, tendon, bone) are shaded: fibres, sheen, soft shadows in the grooves, clean lines between neighbours.
// The engine calls surface() once per system, and shade.before() ahead of every picture.
import * as THREE from './lib/three.module.min.js';
import {GLSL} from './bend.js';
import {MOVE} from './vessels.js';

const NOISE=`
float hs(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}`;

// a small photo studio, used only for reflections
function studio(R){const s=new THREE.Scene(),box=(c,k,p,w,h)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(k),side:THREE.DoubleSide}));m.position.set(...p);m.lookAt(0,0,0);s.add(m)};
 s.background=new THREE.Color('#2a2230');box('#fff4e6',5,[-4,5,4],4,3);box('#dfe6ff',2.2,[6,1,2],2,6);box('#ffe2d0',1.6,[0,-6,1],8,5);box('#ffffff',2.4,[0,3,-6],7,2);
 const g=new THREE.PMREMGenerator(R),t=g.fromScene(s,.03).texture;g.dispose();return t}

export class Shade{
 constructor(R,bg){this.R=R;this.env=studio(R);this.on=true;this.cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);this.quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2));this.quad.frustumCulled=false;this.scene=new THREE.Scene();this.scene.add(this.quad);
  const near={minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter},lin={depthBuffer:false};
  this.g=new THREE.WebGLRenderTarget(4,4,near);this.a=new THREE.WebGLRenderTarget(4,4,lin);this.b=new THREE.WebGLRenderTarget(4,4,lin);
  this.uni={uG:{value:this.g.texture},uAO:{value:this.a.texture},uRes:{value:new THREE.Vector2(4,4)},uNF:{value:new THREE.Vector2(.01,3)},uAOn:{value:1},uMm:{value:1}};
  const V='varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',Z='uniform sampler2D uG;uniform vec2 uNF;float dz(vec2 q){vec4 t=texture2D(uG,q);return t.a<.01?1e3:uNF.x+(t.r*255.*256.+t.g*255.)/65535.*(uNF.y-uNF.x);}';
  const mk=(f,u,x={})=>new THREE.ShaderMaterial({vertexShader:V,fragmentShader:f,uniforms:u,depthTest:false,depthWrite:false,...x});
  this.back=mk('varying vec2 v;uniform vec3 c;void main(){gl_FragColor=vec4(c,1.);}',{c:{value:new THREE.Color(bg).convertLinearToSRGB()}});
  // shadow in the grooves: how much of the space just above each point is filled by something nearer
  this.aoU={uG:this.uni.uG,uNF:this.uni.uNF,uTan:{value:new THREE.Vector2()},uR:{value:new THREE.Vector2()},uPx:{value:new THREE.Vector2()},uN:{value:16}};
  this.ao=mk(Z+`varying vec2 v;uniform vec2 uTan,uR,uPx;uniform float uN;
   vec3 at(vec2 q){float z=dz(q);return vec3((q*2.-1.)*uTan*z,-z);}
   void main(){vec3 P=at(v);if(-P.z>900.){gl_FragColor=vec4(1.);return;}
    vec3 l=at(v-vec2(uPx.x,0.)),r=at(v+vec2(uPx.x,0.)),d=at(v-vec2(0.,uPx.y)),u=at(v+vec2(0.,uPx.y));vec3 dx=abs(l.z-P.z)<abs(r.z-P.z)?P-l:r-P,dy=abs(d.z-P.z)<abs(u.z-P.z)?P-d:u-P;vec3 n=normalize(cross(dx,dy));
    float ph=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2831853;float o=0.,w=0.;
    for(int k=0;k<2;k++){float R=k==0?uR.x:uR.y;vec2 rad=R/(uTan*2.*-P.z);float s=0.;
     for(int i=0;i<24;i++){if(float(i)>=uN)break;float t=(float(i)+.5)/uN,a=ph+float(i)*2.3999632;vec3 q=at(v+vec2(cos(a),sin(a))*rad*sqrt(t))-P;float m=dot(q,q);s+=max(0.,dot(q,n)-.012*R-.0006*-P.z)/(m+.02*R*R)*R*smoothstep(4.*R*R,R*R,m);}
     o+=(k==0?.62:.5)*s/uN;}
    gl_FragColor=vec4(clamp(1.-o,0.,1.),0.,0.,1.);}`,this.aoU);
  this.blU={uG:this.uni.uG,uNF:this.uni.uNF,uT:{value:null},uD:{value:new THREE.Vector2()},uK:{value:1}};
  this.blur=mk(Z+`varying vec2 v;uniform sampler2D uT;uniform vec2 uD;uniform float uK;void main(){float z=dz(v),s=0.,w=0.;for(int i=-4;i<=4;i++){vec2 q=v+uD*float(i);float g=exp(-float(i*i)/9.)*max(.0005,1.-abs(dz(q)-z)*uK);s+=texture2D(uT,q).r*g;w+=g;}gl_FragColor=vec4(s/w,0.,0.,1.);}`,this.blU);}
 pass(m,to){this.quad.material=m;this.R.setRenderTarget(to);this.R.render(this.scene,this.cam)}
 // jobs: the solid systems about to be drawn. fast: fewer samples while the body turns
 before(jobs,cam,W,H,ratio,mpp,fast){const w=Math.round(W*ratio),h=Math.round(H*ratio),R=this.R,use=this.on&&jobs.length>0&&!(fast&&this.lazy);this.uni.uAOn.value=use?1:0;this.uni.uRes.value.set(w,h);this.uni.uMm.value=mpp;if(!use)return;
  if(this.g.width!==w||this.g.height!==h)this.g.setSize(w,h);const k=Math.max(.5,Math.min(1,1/ratio*1.15)),aw=Math.round(w*k),ah=Math.round(h*k);if(this.a.width!==aw||this.a.height!==ah){this.a.setSize(aw,ah);this.b.setSize(aw,ah)}
  this.uni.uNF.value.set(cam.near,cam.far);R.setRenderTarget(this.g);R.setClearColor(0,0);R.clear();
  for(const[s,,part]of jobs){s.uni.uP.value=part;s.mesh.material=s.gMat;R.render(s.scene,cam);s.mesh.material=s.mat}
  const t=Math.tan(cam.fov*Math.PI/360);this.aoU.uTan.value.set(t*cam.aspect,t);this.aoU.uPx.value.set(1/w,1/h);const big=Math.min(.05,Math.max(.0016,mpp*46));this.aoU.uR.value.set(big,big*.28);this.aoU.uN.value=fast?8:20;
  this.pass(this.ao,this.a);this.blU.uK.value=1/(big*.6);this.blU.uT.value=this.a.texture;this.blU.uD.value.set(1/aw,0);this.pass(this.blur,this.b);this.blU.uT.value=this.b.texture;this.blU.uD.value.set(0,1/ah);this.pass(this.blur,this.a);R.setRenderTarget(null)}
 backdrop(){this.pass(this.back,null)}

 // the material of one solid system. fib: this system has fibres
 surface(def,uni,fib){if(def.moves)return this.organ(def,uni);const mat=new THREE.MeshStandardMaterial({roughness:.5,metalness:0,envMap:this.env,envMapIntensity:fib?.75:.6,polygonOffset:!!def.frame,polygonOffsetFactor:1.5,polygonOffsetUnits:4});
  mat.onBeforeCompile=s=>{Object.assign(s.uniforms,uni,this.uni);
   s.vertexShader=`${GLSL}uniform sampler2D uS;uniform float uP;varying vec4 vS;varying vec3 vO;varying float vW;${fib?'attribute vec4 fib;varying vec3 vF;':''}\n`+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nvW=-mvPosition.z;if(uP>.5&&((uP<1.5)!=(vS.a>.5)))gl_Position=vec4(2.,2.,2.,1.);').replace('#include <begin_vertex>',`int pid=int(getIndirectIndex(gl_DrawID));vS=texelFetch(uS,ivec2(pid,0),0);vec3 transformed=vec3(position);vO=(modelMatrix*vec4(position,1.)).xyz;transformed+=(bend(vO)-vO)/modelMatrix[0][0];vO*=1000.;${fib?'vF=vec3(fib.xy*.05,fib.z*.001);':''}`);
   s.fragmentShader=`uniform sampler2D uG,uAO;uniform vec2 uRes,uNF;uniform float uAOn,uMm;varying vec4 vS;varying vec3 vO;varying float vW;${fib?'varying vec3 vF;':''}${NOISE}
    float hgt,ao_=1.,line_=1.,ten_=0.;
    vec2 gz(vec2 q){vec4 t=texture2D(uG,q);return vec2(t.a<.01?1e3:uNF.x+(t.r*255.*256.+t.g*255.)/65535.*(uNF.y-uNF.x),t.b);}
    ${fib?`// strands at five sizes, each fading out before it gets too fine to draw cleanly
    float strands(vec2 q,float px){float h=0.,sz=6.4;for(int k=0;k<6;k++){float f=1./sz,on=1.-smoothstep(.22,.55,px*f);if(on<=0.)break;float a=ns(vec3(q*f+float(k)*17.3,dot(vO,vec3(.31,.83,.47))/(14.+sz*7.)));h+=on*(a-.5)*sz*(k<2?.62:1.);sz*=.5;}return h;}`:''}
    `+s.fragmentShader
    .replace('#include <color_fragment>',`vec3 tint=pow(vS.rgb,vec3(2.2));float pxw=uMm*1000./max(.5,1.);
     {vec2 q=gl_FragCoord.xy/uRes,e=1./uRes;vec2 me=gz(q);if(uAOn>.5&&abs(me.x-vW)<.0025+vW*.002){ao_=texture2D(uAO,q).r;float d=0.;for(int i=0;i<4;i++){vec2 o=i==0?vec2(e.x,0.):i==1?vec2(-e.x,0.):i==2?vec2(0.,e.y):vec2(0.,-e.y);vec2 g=gz(q+o*1.2);d+=(abs(g.y-me.y)>.002&&g.x<900.&&g.x<me.x+.0012)?1.:0.;}line_=1.-.5*min(1.,d*.5);}}
     bool own=vS.a>.5;
     ${fib?`float fw=max(length(vec2(dFdx(vF.x),dFdy(vF.x))),length(vec2(dFdx(vF.y),dFdy(vF.y))));hgt=strands(vF.xy,fw);float rel=clamp(hgt/3.2+.5,0.,1.);
     float mot=ns(vO/19.)*.6+ns(vO/7.)*.4;ten_=smoothstep(.36,.66,vF.z+(rel-.5)*.55*smoothstep(0.,.12,vF.z)*(1.-smoothstep(.9,1.,vF.z)));
     vec3 flesh=tint*mix(.52,1.42,rel)*mix(.86,1.12,mot);flesh=mix(flesh,tint*vec3(1.35,1.25,1.2)+.02,.35*smoothstep(.62,.95,rel));vec3 cord=vec3(.78,.71,.60)*mix(.72,1.1,rel);
     vec3 col=mix(flesh,cord,ten_*mix(.8,1.,smoothstep(.82,1.,vF.z)));diffuseColor.rgb=own?col:tint;`
     :`float g1=ns(vO/5.),g2=ns(vO/1.3);hgt=(g1-.5)*.5+(g2-.5)*.22*(1.-smoothstep(.3,.9,uMm*1000./1.3));vec3 col=tint*mix(.86,1.08,g1*.6+g2*.4);diffuseColor.rgb=own?col:tint;`}`)
    .replace('#include <roughnessmap_fragment>',`float roughnessFactor=${fib?'mix(.5,.4,ten_)+(.5-clamp(hgt/3.2+.5,0.,1.))*.16':'.62'};if(!own)roughnessFactor=.9;`)
    .replace('#include <normal_fragment_maps>',`if(own){vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1)*faceDirection,hm=hgt*${fib?'mix(.00034,.0002,ten_)':'.0003'};vec3 gr=sign(dt)*(dFdx(hm)*r1+dFdy(hm)*r2);normal=normalize(abs(dt)*normal-gr);}`)
    .replace('#include <emissivemap_fragment>',`if(vS.a>.9)totalEmissiveRadiance+=vec3(1.,.62,.16)*pow(1.-abs(dot(normalize(vViewPosition),normal)),2.2)*.75;`)
    .replace('#include <aomap_fragment>',`{float a2=ao_*ao_;reflectedLight.indirectDiffuse*=a2;reflectedLight.indirectSpecular*=a2;reflectedLight.directDiffuse*=mix(.42,1.,ao_);reflectedLight.directSpecular*=a2;${fib?'reflectedLight.indirectDiffuse+=own?diffuseColor.rgb*vec3(.10,.035,.03)*ao_:vec3(0.);':''}}`)
    .replace('#include <opaque_fragment>','outgoingLight*=line_;\n#include <opaque_fragment>')};
  mat.customProgramCacheKey=()=>'solid'+(fib?1:0);return mat}
 // organs: soft, moist, slightly mottled. The heart beats and can be cut open, the lungs breathe
 organ(def,uni){const mat=new THREE.MeshStandardMaterial({roughness:.42,metalness:0,envMap:this.env,envMapIntensity:.8,side:THREE.DoubleSide});
  mat.onBeforeCompile=s=>{Object.assign(s.uniforms,uni,this.uni);
   s.vertexShader=`uniform sampler2D uS;uniform float uP;attribute vec4 fib;varying vec4 vS;varying vec3 vO;varying float vW,vI,vH,vK;${MOVE}\n`+s.vertexShader.replace('#include <project_vertex>','vec4 mvPosition=viewMatrix*vec4(moved((modelMatrix*vec4(position,1.)).xyz,vH,vI),1.);gl_Position=projectionMatrix*mvPosition;vW=-mvPosition.z;if(uP>.5&&((uP<1.5)!=(vS.a>.5)))gl_Position=vec4(2.,2.,2.,1.);').replace('#include <begin_vertex>','int pid=int(getIndirectIndex(gl_DrawID));vS=texelFetch(uS,ivec2(pid,0),0);vH=floor(texelFetch(uS,ivec2(pid,1),0).b*255./100.+.5);vI=fib.x*.001;vec3 transformed=vec3(position);vO=(modelMatrix*vec4(position,1.)).xyz;vK=sliced(vO);vO*=1000.;');
   s.fragmentShader=`uniform sampler2D uG,uAO;uniform vec2 uRes,uNF;uniform float uAOn,uMm,uOpen,uC;varying vec4 vS;varying vec3 vO;varying float vW,vI,vH,vK;${NOISE}
    float hgt,ao_=1.,line_=1.;bool back_;vec2 gz(vec2 q){vec4 t=texture2D(uG,q);return vec2(t.a<.01?1e3:uNF.x+(t.r*255.*256.+t.g*255.)/65535.*(uNF.y-uNF.x),t.b);}\n`+s.fragmentShader
    .replace('#include <color_fragment>',`if(uOpen>.5&&vH>.5&&vH<1.5&&vK>0.)discard;back_=!gl_FrontFacing;vec3 tint=pow(vS.rgb,vec3(2.2));{vec2 q=gl_FragCoord.xy/uRes,e=1./uRes;vec2 me=gz(q);if(uAOn>.5&&abs(me.x-vW)<.0025+vW*.002){ao_=texture2D(uAO,q).r;float d=0.;for(int i=0;i<4;i++){vec2 o=i==0?vec2(e.x,0.):i==1?vec2(-e.x,0.):i==2?vec2(0.,e.y):vec2(0.,-e.y);vec2 g=gz(q+o*1.2);d+=(abs(g.y-me.y)>.002&&g.x<900.&&g.x<me.x+.0012)?1.:0.;}line_=1.-.4*min(1.,d*.5);}}
     bool own=vS.a>.5;float g1=ns(vO/9.),g2=ns(vO/2.6),g3=ns(vO/.8)*(1.-smoothstep(.3,.9,uMm*1000./.8));hgt=(g1-.5)*.9+(g2-.5)*.4+(g3-.5)*.12;vec3 col=tint*mix(.74,1.2,g1*.55+g2*.45);
     if(vH>.5&&vH<1.5){float fat=smoothstep(.56,.72,ns(vO/15.+4.)*.62+ns(vO/4.)*.38)*(1.-vI)*smoothstep(1206.,1240.,vO.y);col=mix(col,vec3(.72,.55,.33)*mix(.8,1.1,g2),fat*.55);col=mix(col,col*vec3(1.12,.92,.9),vI);col*=1.-.12*uC;}
     if(vH>1.5){float lob=abs(ns(vO/11.)-.5)*2.;col=mix(col*.72,col,smoothstep(.03,.16,lob));}
     if(back_)col=vec3(.36,.055,.045)*mix(.75,1.15,g2);diffuseColor.rgb=own?col:tint;`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=back_?.8:mix(.34,.55,ns(vO/6.));if(!own)roughnessFactor=.9;')
    .replace('#include <normal_fragment_maps>',`if(own&&!back_){vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1)*faceDirection,hm=hgt*.00042;vec3 gr=sign(dt)*(dFdx(hm)*r1+dFdy(hm)*r2);normal=normalize(abs(dt)*normal-gr);}if(back_)normal=vec3(0.,0.,1.);`)
    .replace('#include <emissivemap_fragment>','if(vS.a>.9)totalEmissiveRadiance+=vec3(1.,.62,.16)*pow(1.-abs(dot(normalize(vViewPosition),normal)),2.4)*.38;')
    .replace('#include <aomap_fragment>','{float a2=ao_*ao_;reflectedLight.indirectDiffuse*=a2;reflectedLight.indirectSpecular*=a2;reflectedLight.directDiffuse*=mix(.42,1.,ao_);reflectedLight.directSpecular*=a2;reflectedLight.indirectDiffuse+=own?diffuseColor.rgb*vec3(.10,.04,.035)*ao_:vec3(0.);}')
    .replace('#include <opaque_fragment>','outgoingLight*=line_;\n#include <opaque_fragment>')};
  mat.customProgramCacheKey=()=>'organ';return mat}
}
