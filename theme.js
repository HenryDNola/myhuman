// The look, in one place. Everything stands on white.
import * as THREE from './lib/three.module.min.js';
export const BG='#ffffff',FADE='#cfd3e2',TRACK='#6f6a86'; // the page, parts that step back, the way back to the spine
const C=new THREE.Color(),H={};
// a colour made for a dark page, turned into one that reads on white: same hue, deeper
export const ink=(c,max=.47,sat=.62)=>{C.set(c).getHSL(H,THREE.SRGBColorSpace);if(H.l<=max)return c;return'#'+C.setHSL(H.h,H.s<.1?H.s:Math.max(H.s*.92,sat),max,THREE.SRGBColorSpace).getHexString(THREE.SRGBColorSpace)};
// a floor of soft shadow, so that things stand on the page and do not float in it
export function floor(r,y,k=.2){const m=new THREE.Mesh(new THREE.CircleGeometry(r,48),new THREE.ShaderMaterial({transparent:true,depthWrite:false,depthTest:false,uniforms:{k:{value:k}},vertexShader:'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 v;uniform float k;void main(){float d=length(v);float a=pow(max(0.,1.-d),1.7);gl_FragColor=vec4(.16,.15,.30,a*k);}'}));m.rotation.x=-Math.PI/2;m.position.y=y;return m}
