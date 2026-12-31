// The stretch map on the graphics chip: one small 3D picture that every bone, nerve, muscle, vessel and organ reads to know how far to move.
import * as THREE from './lib/three.module.min.js';
const none=new THREE.Data3DTexture(new Uint16Array(4),1,1,1);none.type=THREE.HalfFloatType;none.format=THREE.RGBAFormat;none.needsUpdate=true;
export const BEND={uW:{value:none},uWl:{value:new THREE.Vector3()},uWs:{value:new THREE.Vector3(1,1,1)},uWh:{value:new THREE.Vector3()},uWk:{value:0}};
export const GLSL=`uniform highp sampler3D uW;uniform vec3 uWl,uWs,uWh;uniform float uWk;vec3 bend(vec3 p){if(uWk<.0005)return p;return p+uWk*texture(uW,((p-uWl)*uWs+uWh).zyx).xyz;}\n`;
let tex=null;
export function upload(map,u){const[X,Y,Z]=map.dim,n=X*Y*Z;if(!tex){tex=new THREE.Data3DTexture(new Uint16Array(n*4),Z,Y,X);tex.type=THREE.HalfFloatType;tex.format=THREE.RGBAFormat;tex.minFilter=tex.magFilter=THREE.LinearFilter;tex.unpackAlignment=1;BEND.uW.value=tex;BEND.uWl.value.fromArray(map.lo);BEND.uWs.value.set(1/(map.h*X),1/(map.h*Y),1/(map.h*Z));BEND.uWh.value.set(.5/X,.5/Y,.5/Z)}
 const d=tex.image.data,H=THREE.DataUtils.toHalfFloat;for(let i=0;i<n;i++){const a=i*3,b=i*4;if(u[a]||u[a+1]||u[a+2]){d[b]=H(u[a]);d[b+1]=H(u[a+1]);d[b+2]=H(u[a+2])}else d[b]=d[b+1]=d[b+2]=0}tex.needsUpdate=true}
