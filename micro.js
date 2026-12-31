// The capillaries: a tiny block of tissue at true size, with single red cells squeezing through at true speed.
// A body has billions of these, so this is one typical block for the kind of tissue you came from, not a map of a real spot.
import * as THREE from './lib/three.module.min.js';
import {Turn} from './turn.js';
const U=.001; // one unit here is a millimetre; sizes below are in thousandths of a millimetre (microns)
export const TISSUE={muscle:{name:'muscle',about:'Capillaries run alongside the muscle fibres. Red cells pass one at a time and hand over oxygen on the way.',speed:.5},lung:{name:'lung',about:'Capillaries wrap round the tiny air sacs. Here dark blood picks up oxygen and turns bright red.',speed:.9},other:{name:'tissue',about:'Capillaries form a fine mesh between the cells. Red cells pass one at a time and hand over oxygen on the way.',speed:.6}};
export class Micro{
 constructor(R,env){this.R=R;this.env=env;this.scene=null;this.cam=new THREE.PerspectiveCamera(34,1,.002,20);this.ctl=new Turn(this.cam,R.domElement,{enabled:false,slide:false,minDistance:.06,maxDistance:2.2,rotateSpeed:.7})}
 open(kind){this.close();this.kind=kind;const s=this.scene=new THREE.Scene(),lung=kind==='lung',mus=kind==='muscle';s.background=new THREE.Color('#ffffff');s.fog=new THREE.Fog(s.background,1.1,2.6);
  let seed=5;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647},V=(x,y,z)=>new THREE.Vector3(x*U,y*U,z*U),N=mus?16:18,L=340;
  // an arteriole comes in on the left, a venule leaves on the right
  const inn=[V(-L-120,-260,20),V(-L-60,-120,10),V(-L-30,20,0),V(-L-20,170,-10)],out=[V(L+20,-170,10),V(L+30,-10,0),V(L+55,130,-10),V(L+120,290,-25)],ci=new THREE.CatmullRomCurve3(inn),co=new THREE.CatmullRomCurve3(out),ways=[],caps=[];const sacs=[];
  if(lung)for(let i=0;i<5;i++)sacs.push([V(-220+i%3*220,i<3?-95:110,(i%2?60:-50)),.100]);
  for(let i=0;i<N;i++){const u=(i+.5)/N,a=ci.getPoint(.35+.62*u),b=co.getPoint(.05+.62*u),P=[a],y=(u-.5)*330,z=(rnd()-.5)*(mus?150:210);for(let k=1;k<8;k++){const f=k/8,w=mus?9:lung?34:46;P.push(new THREE.Vector3((-L+2*L*f)*U,(y+Math.sin(f*7+i*2.1)*w*.5+(rnd()-.5)*w)*U,(z+Math.cos(f*6+i)*w*.6+(rnd()-.5)*w)*U))}P.push(b);
   if(lung)for(const p of P.slice(1,-1)){let best=null,bd=9;for(const[c,r]of sacs){const d=p.distanceTo(c)-r;if(Math.abs(d)<Math.abs(bd)){bd=d;best=[c,r]}}if(best)p.sub(best[0]).setLength(best[1]+.004).add(best[0])}
   caps.push({c:new THREE.CatmullRomCurve3(P),u0:.35+.62*u,u1:.05+.62*u,sp:.75+.5*rnd()})}
  for(let i=0;i<N-1;i++)for(let k=0;k<(mus?2:3);k++){const f=.2+.6*rnd();const p=caps[i].c.getPoint(f),q=caps[i+1].c.getPoint(Math.min(.95,f+.06));if(p.distanceTo(q)<.13)ways.push(new THREE.CatmullRomCurve3([p,p.clone().lerp(q,.5).add(V((rnd()-.5)*14,(rnd()-.5)*14,(rnd()-.5)*14)),q]))}
  // vessel walls: clear, one cell thick
  const wall=new THREE.MeshPhysicalMaterial({color:'#f2a49a',transparent:true,opacity:.20,roughness:.25,envMap:this.env,envMapIntensity:1,side:THREE.DoubleSide,depthWrite:false}),line=new THREE.MeshPhysicalMaterial({color:'#ffd0c4',transparent:true,opacity:.16,roughness:.2,envMap:this.env,side:THREE.BackSide,depthWrite:false});const tube=(c,r,n=60)=>{const g=new THREE.TubeGeometry(c,n,r*U,12);s.add(new THREE.Mesh(g,wall),new THREE.Mesh(g,line))};
  tube(ci,17);tube(co,24);caps.forEach(c=>tube(c.c,4.1,110));ways.forEach(c=>tube(c,3.6,16));
  // cell nuclei of the wall
  const nu=new THREE.InstancedMesh(new THREE.SphereGeometry(1,10,8),new THREE.MeshStandardMaterial({color:'#7d5aa8',roughness:.6}),caps.length*4),M=new THREE.Matrix4(),q=new THREE.Quaternion(),X=new THREE.Vector3(1,0,0);let k=0;caps.forEach((c,i)=>{for(let j=0;j<4;j++){const f=.12+.22*j+.1*rnd(),p=c.c.getPoint(f),t=c.c.getTangent(f),o=new THREE.Vector3(rnd()-.5,rnd()-.5,rnd()-.5).cross(t).setLength(4.4*U);q.setFromUnitVectors(X,t);M.compose(p.add(o),q,new THREE.Vector3(7*U,2*U,1.2*U));nu.setMatrixAt(k++,M)}});s.add(nu);
  if(mus){const m=new THREE.MeshPhysicalMaterial({color:'#b0453d',transparent:true,opacity:.20,roughness:.5,envMap:this.env,depthWrite:false});for(let y=-3;y<=3;y++)for(let z=-1;z<=1;z++){const g=new THREE.CylinderGeometry(24*U,24*U,820*U,18,1,true);g.rotateZ(Math.PI/2);const f=new THREE.Mesh(g,m);f.position.copy(V(0,y*54+(z&1?27:0),z*52));s.add(f)}}
  else if(lung){const m=new THREE.MeshPhysicalMaterial({color:'#cfe4f2',transparent:true,opacity:.16,roughness:.15,envMap:this.env,envMapIntensity:1.4,depthWrite:false,side:THREE.DoubleSide});for(const[c,r]of sacs){const b=new THREE.Mesh(new THREE.SphereGeometry(r*.985,40,28),m);b.position.copy(c);s.add(b)}}
  else{const m=new THREE.MeshPhysicalMaterial({color:'#d9a58f',transparent:true,opacity:.16,roughness:.6,envMap:this.env,depthWrite:false}),c=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,2),m,130);for(let i=0;i<130;i++){M.compose(V((rnd()-.5)*660,(rnd()-.5)*400,(rnd()-.5)*230),q.random(),new THREE.Vector3(14*U,(10+5*rnd())*U,12*U));c.setMatrixAt(i,M)}s.add(c)}
  // red cells: eight microns across, dished on both sides
  const prof=[];for(let i=0;i<=14;i++){const r=i/14;prof.push(new THREE.Vector2(3.9*r*U,(.55+1.15*Math.pow(r,2)*(1.8-1.35*r*r))*U*Math.sqrt(Math.max(0,1-Math.pow(r,8)))))}const half=prof.slice().reverse().map(p=>new THREE.Vector2(p.x,-p.y)).reverse();const pts=[...half,...prof.slice().reverse()];
  const g=new THREE.LatheGeometry(pts,22);g.computeVertexNormals();this.cells=[];caps.forEach((c,i)=>{const len=c.c.getLength(),n=Math.round(len/(13.5*U));for(let j=0;j<n;j++)this.cells.push({c,len,o:(j+rnd()*.5)/n,big:0})});for(const[c,r,n,b]of[[ci,17,150,1],[co,24,230,2]])for(let j=0;j<n;j++){const a=rnd()*6.283,d=Math.sqrt(rnd())*.78*r*U;this.cells.push({c:{c,sp:1},len:c.getLength(),o:rnd(),big:b,a,d,spin:rnd()*6})}
  this.red=new THREE.InstancedMesh(g,new THREE.MeshPhysicalMaterial({roughness:.32,envMap:this.env,envMapIntensity:.9,clearcoat:.35,clearcoatRoughness:.4}),this.cells.length);this.red.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.red.setColorAt(0,new THREE.Color(1,1,1));this.red.frustumCulled=false;s.add(this.red);
  s.add(new THREE.HemisphereLight('#fff6f0','#b09aa4',1.25));const l=new THREE.DirectionalLight('#fff',2.2);l.position.set(-.5,.9,1);s.add(l);
  this.cam.position.set(-.02,.22,1.12);this.ctl.target.set(-.13,-.01,0);this.ctl.settle();this.ctl.enabled=true;this.t=0;this.on=true}
 close(){if(!this.on)return;this.scene.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.()});this.on=false;this.ctl.enabled=false;this.scene=null}
 draw(dt,W,H,beat){const v=TISSUE[this.kind].speed,lung=this.kind==='lung';this.t+=dt;this.cam.aspect=W/H;this.cam.updateProjectionMatrix();this.ctl.update();const M=new THREE.Matrix4(),q=new THREE.Quaternion(),q2=new THREE.Quaternion(),Y=new THREE.Vector3(0,1,0),S=new THREE.Vector3(),c=new THREE.Color(),A=new THREE.Color('#e02a1e'),B=new THREE.Color('#5d1024'),n=new THREE.Vector3();
  this.cells.forEach((x,i)=>{const sp=x.big===1?v*3.2*(.75+.5*beat):x.big===2?v*1.3:v*x.c.sp;const f=((x.o+this.t*sp/x.len)%1+1)%1,p=x.c.c.getPoint(f),t=x.c.c.getTangent(f);let ox;
   if(x.big){n.set(0,0,1).cross(t).normalize();const w=t.clone().cross(n);p.addScaledVector(n,Math.cos(x.a)*x.d).addScaledVector(w,Math.sin(x.a)*x.d);q.setFromAxisAngle(n.set(Math.sin(x.spin),Math.cos(x.spin),.4).normalize(),x.spin+this.t*2);S.set(1,1,1);ox=(x.big===1)!==lung?1:0}
   else{q.setFromUnitVectors(Y,t);S.set(.86,1.75,.86);ox=lung?Math.min(1,f*2.6):1-Math.min(1,Math.max(0,(f-.08)*1.1))}
   M.compose(p,q,S);this.red.setMatrixAt(i,M);c.copy(B).lerp(A,ox);this.red.setColorAt(i,c)});this.red.instanceMatrix.needsUpdate=true;this.red.instanceColor.needsUpdate=true;
  this.R.setRenderTarget(null);this.R.setClearColor(this.scene.background,1);this.R.clear();this.R.render(this.scene,this.cam)}
}
