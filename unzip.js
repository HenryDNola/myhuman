// Unpacking the packed files, using as little memory as possible. Phones close a page that takes too much of it.
// text to bytes, in short pieces. (Turning the whole text into a list first takes ten times the memory.)
const bytes=t=>{if(Uint8Array.fromBase64)return Uint8Array.fromBase64(t);const n=t.length,o=new Uint8Array(n/4*3-(t.endsWith('==')?2:t.endsWith('=')?1:0));let k=0;for(let i=0;i<n;i+=65536){const s=atob(t.slice(i,i+65536));for(let j=0;j<s.length;j++)o[k++]=s.charCodeAt(j)}return o};
// phones older than iOS 16.4 cannot unpack by themselves, so here is the whole method (RFC 1951)
const LB=[3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258],LX=[0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0],DB=[1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577],DX=[0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13],OR=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
const tree=l=>{const c=new Uint16Array(16),at=new Uint16Array(16),s=new Uint16Array(l.length);for(const x of l)c[x]++;c[0]=0;for(let i=1;i<16;i++)at[i]=at[i-1]+c[i-1];for(let i=0;i<l.length;i++)if(l[i])s[at[l[i]]++]=i;
 // a table for the first ten bits, and the slow way for the few longer ones
 const T=new Int32Array(1024).fill(-1);let code=0,k=0;for(let n=1;n<=10;n++){for(let i=0;i<c[n];i++,code++,k++){let r=0;for(let b=0;b<n;b++)r|=(code>>b&1)<<(n-1-b);for(let q=r;q<1024;q+=1<<n)T[q]=s[k]<<4|n}code<<=1}return{c,s,T}};
export function inflateSync(b){let p=0,w=0,z=0,o=new Uint8Array(Math.max(1024,b.length*4)),k=0;const bits=n=>{while(z<n){w|=b[p++]<<z;z+=8}const v=w&(1<<n)-1;w>>>=n;z-=n;return v},room=n=>{if(k+n>o.length){const q=new Uint8Array(Math.max(o.length*2,k+n));q.set(o);o=q}};
 const sym=t=>{while(z<15&&p<b.length){w|=b[p++]<<z;z+=8}const e=t.T[w&1023];if(e>=0){w>>>=e&15;z-=e&15;return e>>4}let code=0,first=0,i=0;for(let n=1;n<16;n++){code|=w&1;w>>>=1;z--;const c=t.c[n];if(code-c<first)return t.s[i+(code-first)];i+=c;first=first+c<<1;code<<=1}throw Error('A file is damaged')};
 let fixed=null;for(let last=0;!last;){last=bits(1);const type=bits(2);if(type===0){p-=z>>3;w=z=0;const n=b[p]|b[p+1]<<8;p+=4;room(n);o.set(b.subarray(p,p+n),k);p+=n;k+=n;continue}let L,D;
  if(type===1){if(!fixed){const l=new Uint8Array(288).fill(8,0,144).fill(9,144,256).fill(7,256,280).fill(8,280);fixed=[tree(l),tree(new Uint8Array(30).fill(5))]}[L,D]=fixed}
  else{const nl=bits(5)+257,nd=bits(5)+1,nc=bits(4)+4,l=new Uint8Array(19);for(let i=0;i<nc;i++)l[OR[i]]=bits(3);const C=tree(l),a=new Uint8Array(nl+nd);for(let i=0;i<nl+nd;){const s=sym(C);if(s<16)a[i++]=s;else{const v=s===16?a[i-1]:0,r=s===16?3+bits(2):s===17?3+bits(3):11+bits(7);a.fill(v,i,i+r);i+=r}}L=tree(a.subarray(0,nl));D=tree(a.subarray(nl))}
  for(;;){const s=sym(L);if(s<256){if(k===o.length)room(1);o[k++]=s;continue}if(s===256)break;const n=LB[s-257]+bits(LX[s-257]),q=sym(D),d=DB[q]+bits(DX[q]);room(n);for(let i=0;i<n;i++,k++)o[k]=o[k-d]}}
 return o.slice(0,k)}
const NATIVE=(()=>{try{new DecompressionStream('deflate-raw');return true}catch{return false}})();
const run=async(b,kind)=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream(kind))).arrayBuffer());
export const inflate=async t=>{const b=bytes(t);return NATIVE&&b.length>9e4?run(b,'deflate-raw'):inflateSync(b)}; // small pieces are quicker done here than sent away
export const unzip=async t=>{const b=bytes(t);if(NATIVE)return run(b,'gzip');let p=10;const f=b[3];if(f&4)p+=2+(b[10]|b[11]<<8);if(f&8)while(b[p++]);if(f&16)while(b[p++]);if(f&2)p+=2;return inflateSync(b.subarray(p))};
