// One way to turn things, used by every view: the body, an organ on the table, a close-up, a tissue.
// Level (the usual way): a swipe does one thing at a time. Sideways spins round an upright line through what you are
// looking at, up and down tilts, and the tilt stops before you lose which way is up.
// Free: any direction, all the way round, and two fingers can twist the picture.
import * as THREE from './lib/three.module.min.js';
import {ic} from './icons.js';
const V=()=>new THREE.Vector3(),UP=new THREE.Vector3(0,1,0),clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const Q=new THREE.Quaternion(),A=V(),B=V(),C=V();
export class Turn extends THREE.EventDispatcher{
 static free=false;
 // before(): called as a movement starts, so the view can say what to turn round (pivot) and how far the view may slide (box)
 constructor(cam,dom,o={}){super();Object.assign(this,{cam,dom,enabled:true,target:V(),pivot:null,up:UP.clone(),axis:UP.clone(),minDistance:.02,maxDistance:6,rotateSpeed:1,zoomSpeed:1,tilt:.87,rest:null,box:null,slide:true,calm:false,before:null},o);
  this.p=new Map();this.how='';this.want=[0,0];this.zoom=0;this.at=[0,0];this.t=performance.now();this.wasFree=Turn.free;dom.style.touchAction='none';
  const on=(n,f,x)=>dom.addEventListener(n,f.bind(this),x);on('pointerdown',this.down);on('pointermove',this.moved);on('pointerup',this.lift);on('pointercancel',this.lift);on('wheel',this.wheel,{passive:false});on('contextmenu',e=>this.enabled&&e.preventDefault())}
 get W(){return this.dom.clientWidth||1}
 get H(){return this.dom.clientHeight||1}
 get dist(){return this.cam.position.distanceTo(this.target)}
 get per(){return 2*Math.tan(this.cam.fov*Math.PI/360)*this.dist/this.H} // one pixel, measured where we are looking
 get busy(){return this.p.size>0||Math.abs(this.want[0])+Math.abs(this.want[1])>1e-4||Math.abs(this.zoom)>1e-4||!!this.right}
 begin(){this.before?.();this.dispatchEvent({type:'start'})}
 spot(e){const r=this.dom.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}

 // ---- fingers and mouse
 down(e){if(!this.enabled)return;try{this.dom.setPointerCapture(e.pointerId)}catch{}const s=this.spot(e);this.p.set(e.pointerId,s);const n=this.p.size;
  if(n===1){this.how=e.button>0||e.shiftKey||e.ctrlKey||e.metaKey?'slide?':'turn?';this.from=s;this.drift=[0,0]}else if(n===2){this.how='two?';this.two=this.pair()}else this.how='done'}
 pair(){const[a,b]=[...this.p.values()];return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(20,Math.hypot(a.x-b.x,a.y-b.y)),a:Math.atan2(b.y-a.y,b.x-a.x)}}
 moved(e){const q=this.p.get(e.pointerId);if(!q||!this.enabled)return;const s=this.spot(e),dx=s.x-q.x,dy=s.y-q.y;
  if(this.how==='turn?'||this.how==='slide?'){const x=s.x-this.from.x,y=s.y-this.from.y;if(Math.hypot(x,y)<6)return;this.p.set(e.pointerId,s);this.how=this.how==='turn?'?'turn':'slide';this.lock=Math.abs(x)>=Math.abs(y)*.8?0:1;this.tilted=false;this.begin();return}
  this.p.set(e.pointerId,s);
  if(this.how==='turn'){const k=Math.PI/clamp(Math.min(this.W,this.H*1.3),320,760)*this.rotateSpeed;
   if(Turn.free){this.want[0]-=dx*k;this.want[1]+=dy*k;return}
   // one direction at a time; a clear change of mind swaps it
   const m=this.drift;m[0]=m[0]*.86+dx;m[1]=m[1]*.86+dy;const x=Math.abs(m[0]),y=Math.abs(m[1]);if(!this.lock&&y>x*1.9&&y>12)this.lock=1;else if(this.lock&&x>y*1.3&&x>9)this.lock=0;
   if(this.lock){this.want[1]+=dy*k;this.tilted=true}else this.want[0]-=dx*k;return}
  if(this.how==='slide'){if(this.slide)this.push(dx,dy);return}
  if(this.how==='two?'||this.how==='two'){const n=this.pair(),o=this.two;if(this.how==='two?'){if(Math.hypot(n.x-o.x,n.y-o.y)<4&&Math.abs(n.d-o.d)<6&&!(Turn.free&&Math.abs(n.a-o.a)*n.d>9))return;this.how='two';this.begin()}
   if(this.slide)this.push(n.x-o.x,n.y-o.y);this.scale(Math.pow(o.d/n.d,this.zoomSpeed),n.x,n.y);
   if(Turn.free){let r=n.a-o.a;r=Math.atan2(Math.sin(r),Math.cos(r));this.rigid(V().copy(this.cam.position).sub(this.target).normalize(),r,this.under(n.x,n.y,V()),true);this.nudged=true}
   this.two=n}}
 lift(e){if(!this.p.delete(e.pointerId))return;if(this.p.size){this.how='done';return} // the finger left behind after a pinch does nothing
  if(this.how==='turn'&&this.tilted&&!Turn.free&&this.rest!==null&&Math.abs(this.height-this.rest+this.want[1])<.1)this.want[1]=this.rest-this.height; // nearly level: settle level
  this.how=''}
 wheel(e){if(!this.enabled)return;e.preventDefault();const now=performance.now();if(now-(this.wheelAt||0)>250)this.begin();this.wheelAt=now;const s=this.spot(e);this.at=[s.x,s.y];this.zoom=clamp(this.zoom+clamp(e.deltaY*(e.deltaMode?18:1)*(e.ctrlKey?.009:.0014),-.4,.4)*this.zoomSpeed,-1.6,1.6)}

 // ---- moving the camera
 get height(){return Math.asin(clamp(C.copy(this.cam.position).sub(this.target).normalize().dot(this.axis),-1,1))} // how far above level we look from
 // turn camera, target and (when free) which way is up, as one piece, round a point
 rigid(ax,ang,p,roll){Q.setFromAxisAngle(ax,ang);const c=this.cam;c.position.sub(p).applyQuaternion(Q).add(p);this.target.sub(p).applyQuaternion(Q).add(p);if(roll)this.up.applyQuaternion(Q)}
 spin(a,b){const p=(this.pivot||this.target).clone(),free=Turn.free,back=V(),side=V();if(free)this.up.set(0,1,0).applyQuaternion(this.cam.quaternion);
  if(a)this.rigid((free?this.up:this.axis).clone(),a,p,free);if(!b)return;
  if(!free){const h=this.height,l=this.tilt;if(b*h>0)b*=clamp((l-Math.abs(h))/.3,0,1);b=b>0?Math.min(b,Math.max(0,l-h)):Math.max(b,Math.min(0,-l-h))}
  back.copy(this.cam.position).sub(this.target).normalize();side.crossVectors(this.up,back).normalize();this.rigid(side,-b,p,free)}
 // the point under a finger, as deep as the thing we look at
 under(x,y,o){const k=this.per,q=this.cam.quaternion;return o.copy(this.target).addScaledVector(A.set(1,0,0).applyQuaternion(q),(x-this.W/2)*k).addScaledVector(A.set(0,1,0).applyQuaternion(q),-(y-this.H/2)*k)}
 scale(f,x,y){const d=this.dist,raw=d*f;f=clamp(raw,this.minDistance,this.maxDistance)/d;const past=raw<this.minDistance?Math.log(this.minDistance/raw):raw>this.maxDistance?-Math.log(raw/this.maxDistance):0;this.over=past?(this.over||0)*(past*(this.over||0)<0?0:1)+past:0;if(Math.abs(this.over)>.4){this.dispatchEvent({type:this.over>0?'deep':'wide'});this.over=0}const p=this.under(x,y,V());this.cam.position.sub(p).multiplyScalar(f).add(p);this.target.sub(p).multiplyScalar(f).add(p);this.keep();this.nudged=true}
 push(dx,dy){const k=this.per,q=this.cam.quaternion;B.set(1,0,0).applyQuaternion(q).multiplyScalar(-dx*k).addScaledVector(A.set(0,1,0).applyQuaternion(q),dy*k);this.cam.position.add(B);this.target.add(B);this.keep();this.nudged=true}
 // never slide off the thing altogether
 keep(){if(!this.box)return;C.copy(this.target).clamp(this.box.min,this.box.max).sub(this.target);if(C.lengthSq()){this.target.add(C);this.cam.position.add(C)}}
 // stand upright again, still looking at the same side
 straight(ms=450){const l=this.tilt*.92,back=V().copy(this.cam.position).sub(this.target).normalize(),h=Math.asin(clamp(back.dot(this.axis),-1,1)),e=clamp(h,-l,l),u=V().set(0,1,0).applyQuaternion(this.cam.quaternion),f=back.clone().addScaledVector(this.axis,-back.dot(this.axis));
  if(f.length()<.15){f.copy(u).multiplyScalar(-Math.sign(h));f.addScaledVector(this.axis,-f.dot(this.axis))}f.normalize();const to=f.multiplyScalar(Math.cos(e)).addScaledVector(this.axis,Math.sin(e));
  this.want=[0,0];this.dispatchEvent({type:'start'});this.right={a:this.cam.quaternion.clone(),b:new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(to,V(),this.axis)),s:performance.now(),ms:this.calm?1:ms}}
 // called along a flight (e from 0 to 1): whatever way up we were, end the usual way up
 settle(e=1){this.right=null;this.want=[0,0];this.zoom=0;this.axis.copy(UP);if(e>=1){this.up.copy(UP);return}if(this.up.dot(UP)<-.98)this.up.addScaledVector(A.set(1,0,0).applyQuaternion(this.cam.quaternion),.3);this.up.lerp(UP,e).normalize()}
 // after looking straight down or up at something: "level" now means level with this picture
 base(){this.cam.updateMatrixWorld();if(Math.abs(this.height)>1.05){this.axis.set(0,1,0).applyQuaternion(this.cam.quaternion);this.up.copy(this.axis)}}
 // a flight was cut short: finish standing up
 even(){if(!Turn.free&&!this.right&&this.up.dot(this.axis)<.9999)this.straight(250)}
 stop(){this.want=[0,0];this.zoom=0;this.right=null}

 // ---- every frame. Movement glides a little and then stops: nothing keeps spinning
 update(){const now=performance.now(),dt=Math.min(.05,(now-this.t)/1000);this.t=now;let did=this.nudged;this.nudged=false;const f=this.calm?1:1-Math.exp(-dt*20),c=this.cam;
  if(this.wasFree!==Turn.free){this.wasFree=Turn.free;if(!Turn.free&&this.enabled)this.straight()}
  if(this.right){const r=this.right,k=clamp((now-r.s)/r.ms,0,1),e=k*k*(3-2*k),d=this.dist;Q.slerpQuaternions(r.a,r.b,e);c.position.copy(this.target).addScaledVector(A.set(0,0,1).applyQuaternion(Q),d);this.up.set(0,1,0).applyQuaternion(Q);if(k===1){this.up.copy(this.axis);this.right=null}did=true}
  const w=this.want;if(!this.right&&(w[0]||w[1])){const a=w[0]*f,b=w[1]*f;w[0]-=a;w[1]-=b;if(Math.abs(w[0])+Math.abs(w[1])<2e-4)w[0]=w[1]=0;this.spin(a,b);did=true}
  if(this.zoom){const z=this.zoom*f;this.zoom-=z;if(Math.abs(this.zoom)<1e-3)this.zoom=0;this.scale(Math.exp(z),...this.at);this.nudged=false;did=true}
  c.up.copy(this.up);c.lookAt(this.target);if(did)this.dispatchEvent({type:'change'});return!!did}
}

// ---- which side are we looking at, in words
const SIDES=['Front','Front left','Left side','Back left','Back','Back right','Right side','Front right'];
export function facing(ctl){const b=V().copy(ctl.cam.position).sub(ctl.target).normalize(),u=V().set(0,1,0).applyQuaternion(ctl.cam.quaternion),e=b.y,flat=Math.hypot(b.x,b.z);
 // looking nearly straight down or up, the top of the picture says which way the front is
 const f=flat<.2?u.clone().multiplyScalar(-Math.sign(e)):b,th=Math.atan2(f.x,f.z),side=SIDES[(Math.round(th/(Math.PI/4))+8)%8],over=u.y<-.25?'upside down':e>.42?'from above':e<-.42?'from below':'';
 return{th,side:Math.abs(e)>.94?(e>0?'Top':'Underside'):side,over:Math.abs(e)>.94?'':over}}

// ---- the little dial (a head seen from above) and the Free switch, for the corner of a view
const pads=new Set();
export class Pad{
 constructor(btn,ctl,{dial=true,front=null,turn=null}={}){this.ctl=ctl;const e=this.el=document.createElement('div');e.className='pad';e.setAttribute('role','group');e.setAttribute('aria-label','Turning');
  if(dial){const d=this.dial=btn(null,()=>front());d.className='dial';d.innerHTML='<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19.5"/><path class="eye" d="M22 38.4l-3.6 5h7.2z"/><g><ellipse cx="22" cy="22" rx="14.5" ry="6"/><path d="M19.4 28.5h5.2L22 34z"/><circle class="hd" cx="22" cy="22" r="7.6"/></g></svg><span></span><span></span>';this.g=d.querySelector('g');this.words=d.querySelectorAll('span');e.append(d)}
  if(turn){const t=btn('Turn',turn);t.className='turn';e.append(t)}this.free=btn(null,()=>{Turn.free=!Turn.free;pads.forEach(p=>p.sync());this.say?.(Turn.free)});this.free.innerHTML=ic('free')+'<span>Free</span>';this.free.title='Turn in any direction';e.append(this.free);pads.add(this);this.sync()}
 sync(){this.free.setAttribute('aria-pressed',Turn.free)}
 show(){if(!this.dial)return;const f=facing(this.ctl),t=f.side+(f.over?', '+f.over:''),a=Math.round(f.th*180/Math.PI);if(a!==this.a){this.a=a;this.g.setAttribute('transform',`rotate(${a} 22 22)`)}if(t!==this.t){this.t=t;this.words[0].textContent=f.side;this.words[1].textContent=f.over;this.dial.setAttribute('aria-label','Showing: '+t.toLowerCase()+'. Go back to the front')}}
}
