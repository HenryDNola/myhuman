// "Follow a nerve": builds a set of nerve parts from an area, a main nerve or a spinal root, and gives each branch its own colour.
export const HUES=['#f0432e','#1f7ae0','#e0a100','#1fa04c','#8a4be0','#e0389f','#0ea59b','#ef7a12','#7aa813','#4f5ce0','#c21d55','#9a6a3c'],TRUNK='#6f6a86',MAIN='#1f1836';
export class Follow{
 constructor(E,sets){Object.assign(this,{E,sets,side:''});this.S=E.system('nerves')}
 get(key,lv){return this.E.get('nerves',key,this.side,lv)}
 // a request is {area:[heading,index]} or {keys:[...],name} or {root:'L4'}
 make(rq){const E=this.E,own=new Set(),entries=[],add=(label,parts,key)=>{parts=parts.filter(p=>!own.has(p));if(!parts.length)return;parts.forEach(p=>own.add(p));entries.push({label,parts,key})};
  let title,does='',note='',srcs=[],path=new Set(),served,angle=null,move='';
  const plain=k=>k.replace(/\+$/,''),grab=k=>{const l=this.get(plain(k));return k.endsWith('+')?[...l,...l.flatMap(p=>E.downstream(p))]:l};
  const NAMES={direct:'Short branches into nearby muscles',back:'Back branches · deep back muscles and skin'};
  const byHead=(l,lvs)=>{const g=new Map(),rest=[];for(const p of l){let h=p.card.head;if(p.card.ups&&p.card.g==='twig')h=E.parents(p).find(u=>E.levels(u)?.some(x=>lvs.includes(x)))?.card.head||h;if(!h){rest.push(p);continue}g.has(h)?g.get(h).push(p):g.set(h,[p])}
   [...g].sort((a,b)=>this.sets.heads[a[0]]-this.sets.heads[b[0]]).forEach(([h,ps])=>add(NAMES[h]||this.S.parts.find(q=>q.key===h).card.name,ps,NAMES[h]?null:h));return rest};
  if(rq.area){const a=this.sets.areas[rq.area[0]],d=a.list[rq.area[1]];title=d.name;does=d.does;srcs=d.srcs||[];angle=d.angle??a.angle;
   for(const[l,k]of d.entries)add(l,k.flatMap(grab),k.length===1||!d.entries.some(e=>e!==d.entries&&e[1][0]===k[0]&&e[0]!==l)?plain(k[0]):null);
   for(const k of d.path)this.get(k).forEach(p=>path.add(p))}
  else if(rq.root){const L=rq.root,l=this.S.parts.filter(p=>(!this.side||!p.side||p.side===this.side)&&(p.lv?p.lv===L:p.card.lv?.includes(L)));title='Spinal root '+L;angle=.35;const[f,m]=this.sets.root[L];does='Feels: '+f;move=m?'Moves: '+m:'';
   byHead(l,[L]).forEach(p=>path.add(p));note='Shows every nerve known to carry '+L+' fibres. Most of these nerves carry neighbouring roots too, and the exact levels can differ by about one between people and between books.';srcs=['DM','RH','RP']}
  else{const st=rq.keys.flatMap(k=>this.get(k,rq.lv&&[rq.lv]));title=rq.name||st[0]?.card.name||rq.keys[0];angle=rq.angle??null;const c=st[0]?.card;if(rq.keys.length===1&&c){does=c.does;if(rq.lv)note='Spinal level: '+rq.lv+'.';else if(c.roots)note='Spinal levels: '+c.roots+'.'}
   if(rq.keys.length>1){for(const k of rq.keys)add(this.get(k)[0].card.name,this.get(k).flatMap(p=>[p,...E.downstream(p)]),k)}
   else{const plexus=c&&!c.head&&c.lv;if(!plexus)add('Main nerve',st);else st.forEach(p=>path.add(p));const down=[...new Set(st.flatMap(p=>E.downstream(p)))].filter(p=>!own.has(p));
    if(plexus)byHead(down,c.lv).forEach(p=>path.add(p));
    else{const kids=new Map(),tw=[];for(const p of st)for(const q of E.children(p)){if(own.has(q)||!down.includes(q))continue;if(q.card.g==='twig')tw.push(q);else kids.has(q.key)?kids.get(q.key).push(q):kids.set(q.key,[q])}
     for(const[k,ps]of kids)add(ps[0].card.name,ps.flatMap(p=>[p,...E.downstream(p)]).filter(p=>down.includes(p)),k);
     const tk=[...new Set(tw.map(q=>q.key))];if(tk.length>7&&kids.size)add('Branches into '+tk.length+' muscles',tw);else for(const k of tk)add(tw.find(q=>q.key===k).card.name,tw.filter(q=>q.key===k),k);add('Smaller branches',down)}}}
  for(const p of own)E.upstream(p).forEach(q=>{if(!own.has(q))path.add(q)});
  const lvl=rq.root;served=E.serves([...own]).filter(q=>!lvl||!q.card.lv||q.card.lv.includes(lvl));
  const colors=new Map();for(const p of path)colors.set(p,TRUNK);let h=0;for(const e of entries){e.color=e.label==='Main nerve'?MAIN:HUES[h++%HUES.length];for(const p of e.parts)colors.set(p,e.color)}
  return{rq,spinal:!rq.area&&[...own].some(p=>E.levels(p)),title,does,move,note,srcs,entries,colors,served,angle,own,parts:new Set([...own,...path,...served])}}
 // the area groups a nerve is listed in
 groups(key){if(!this.idx){this.idx=new Map();const s=this.side;this.side='';this.sets.areas.forEach((h,i)=>h.list.forEach((d,j)=>{for(const p of this.make({area:[i,j]}).own){if(!this.idx.has(p.key))this.idx.set(p.key,new Map());this.idx.get(p.key).set(d.name,{area:[i,j]})}}));this.side=s}return[...(this.idx.get(key)||[])]}
}
