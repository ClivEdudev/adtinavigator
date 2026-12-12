/* ADTI Navigator: routing, directions, the 2D campus plan and the side panel.
   Rooms come from data/campus.json (edit them with editor.html); building positions come from js/geo.js.
   The 3D building view lives in js/scene3d.js and is loaded in the background. */
{
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const VERSION='10';

/* fonts load without blocking the page */
{const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&display=swap';document.head.appendChild(l)}

const GEO=window.ADTI_GEO,{BLD,BLOCKS,toXZ}=GEO;
const EX=3.6,CW=3,LR='Lecture room';
let HOURS={};
const R=[],byId={},SLOTS=[],STAIRS=[],DOORS=[],N={},E={};
const node=(id,x,z,f,o)=>{N[id]=Object.assign({id,x,z,f},o||{});E[id]=E[id]||[];return id};
const link=(a,b,w)=>{if(!N[a]||!N[b])return;if(w==null)w=Math.hypot(N[a].x-N[b].x,N[a].z-N[b].z);E[a].push([b,w]);E[b].push([a,w])};
const slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

/* ---------- build rooms and the walking graph from the room data ---------- */
function addRoom(blk,f,tok,side,cA,cB,out){
  let id=tok.num?'r-'+slug(tok.num):slug(tok.n)+'-'+blk.id+f;
  if(!id||id==='r-')id='room-'+blk.id+f;
  if(byId[id]){let k=2;while(byId[id+'-'+k])k++;id=id+'-'+k}
  const p0=toXZ(blk,tok.a0,cA),p1=toXZ(blk,tok.a1,cB);
  const r={id,num:tok.num,name:tok.n,type:tok.t,alias:tok.al||'',b:blk.b,blk:blk.id,f,side,a0:tok.a0,a1:tok.a1,c0:Math.min(cA,cB),c1:Math.max(cA,cB),cOut:out,
    x0:Math.min(p0.x,p1.x),x1:Math.max(p0.x,p1.x),z0:Math.min(p0.z,p1.z),z1:Math.max(p0.z,p1.z),kind:'room'};
  r.cx=(r.x0+r.x1)/2;r.cz=(r.z0+r.z1)/2;r.depth=Math.abs(cB-cA);
  r.note=tok.nt||'';
  if(GEO.HOURS_TYPES.includes(tok.t)){r.hours=tok.h||HOURS[blk.b]||null;r.ownHours=!!tok.h}
  r.label=(tok.num?tok.num+' · ':'')+tok.n;
  r.title=tok.num?'Room '+tok.num+(tok.n===LR?'':' ('+tok.n+')'):'the '+tok.n.toLowerCase();
  R.push(r);byId[id]=r;return r;
}
function buildCampus(data){
  HOURS=data.hours||{};
  for(const blk of BLOCKS)blk.floors=GEO.floorsOf(blk,data);
  for(const k in BLD){BLD[k].id=k;BLD[k].blocks=BLOCKS.filter(b=>b.b===k);BLD[k].floors=Math.max(...BLD[k].blocks.map(b=>b.floors))}
  const junction={};
  for(const blk of BLOCKS){
    if(blk.closed)continue;
    const mid=(blk.c0+blk.c1)/2,cLo=mid-CW/2,cHi=mid+CW/2,b=blk.b;
    for(let f=1;f<=blk.floors;f++){
      if(blk.open){
        const rs=[];
        for(const tok of GEO.tokens(blk,f,'all',data)){
          if(tok.k==='open')continue;
          const r=addRoom(blk,f,tok,'all',blk.c0,blk.c1,blk.c0);
          const p=toXZ(blk,(tok.a0+tok.a1)/2,mid);node('c:'+r.id,p.x,p.z,f,{t:'room',r,b});rs.push(r);
          SLOTS.push({blk,f,side:'all',k:'room',a0:tok.a0,a1:tok.a1,c0:blk.c0,c1:blk.c1,r});
        }
        for(let i=1;i<rs.length;i++)link('c:'+rs[i-1].id,'c:'+rs[i].id);
        continue;
      }
      const cor=new Set([blk.a0+.5,blk.a1-.5]),pend=[];
      for(const side of ['lo','hi']){
        const cA=side==='lo'?blk.c0:cHi,cB=side==='lo'?cLo:blk.c1;
        const out=side==='lo'?blk.c0:blk.c1,edge=side==='lo'?cLo:cHi,dir=side==='lo'?-1:1,bm=(cA+cB)/2,depth=cB-cA;
        for(const tok of GEO.tokens(blk,f,side,data)){
          const s={blk,f,side,k:tok.k,a0:tok.a0,a1:tok.a1,c0:cA,c1:cB,out,edge,dir,depth,tok};
          SLOTS.push(s);
          const am=(s.a0+s.a1)/2;
          if(tok.k==='room'){
            const r=addRoom(blk,f,tok,side,cA,cB,out);s.r=r;
            const pc=toXZ(blk,am,bm),pd=toXZ(blk,am,edge);
            node('c:'+r.id,pc.x,pc.z,f,{t:'room',r,b});node('d:'+r.id,pd.x,pd.z,f,{t:'door',r,b});
            link('c:'+r.id,'d:'+r.id);cor.add(am);pend.push(['d:'+r.id,am]);
          }else if(tok.k==='stairs'){
            const key=blk.id+side+s.a0,da=s.a0+1;
            const pl=toXZ(blk,da,edge+dir*1.2),pd=toXZ(blk,da,edge);
            const ln=node('st:'+key+':'+f,pl.x,pl.z,f,{t:'stairs',slot:s,b});
            const dn=node('sd:'+key+':'+f,pd.x,pd.z,f,{t:'sdoor',slot:s,b});
            link(ln,dn);cor.add(da);pend.push([dn,da]);s.key=key;STAIRS.push(s);
          }else{
            const pc=toXZ(blk,am,bm);
            const on=node('op:'+blk.id+side+Math.round(s.a0*10)+':'+f,pc.x,pc.z,f,{t:'open',slot:s,b});s.node=on;
            cor.add(am);pend.push([on,am]);
            if(tok.wing)junction[tok.wing+':'+f]=on;
            if(tok.k==='lobby'){
              const pe=toXZ(blk,am,out);
              const en=node('ed:'+blk.id+':'+side+Math.round(s.a0*10),pe.x,pe.z,f,{t:'edoor',b,name:tok.n.toLowerCase().includes('entrance')?tok.n.toLowerCase():'entrance'});
              link(en,on);DOORS.push({blk,side,a:am,c:out,f,node:en,x:pe.x,z:pe.z});
            }
          }
        }
      }
      const as=[...cor].sort((p,q)=>p-q);
      as.forEach((a,i)=>{const p=toXZ(blk,a,mid);node(`k:${blk.id}:${f}:${a}`,p.x,p.z,f,{t:'cor',b});if(i)link(`k:${blk.id}:${f}:${as[i-1]}`,`k:${blk.id}:${f}:${a}`)});
      for(const [n,a] of pend)link(n,`k:${blk.id}:${f}:${a}`);
    }
  }
  for(const s of STAIRS){const up=STAIRS.find(u=>u.key===s.key&&u.f===s.f+1);if(up)link('st:'+s.key+':'+s.f,'st:'+up.key+':'+up.f,10)}
  for(const w of BLOCKS.filter(b=>b.wing))for(let f=1;f<=w.floors;f++)link(`k:${w.id}:${f}:${w.a0+.5}`,junction[w.id+':'+f]);
  /* fixed outer doors: the main building's south-east end and the cafeteria */
  {const e=node('ed:eS:end',150.3,6.5,1,{t:'edoor',b:'eco',name:'south-east entrance'});link(e,'k:eS:1:149.5');}
  {const cf=BLOCKS.find(b=>b.id==='cf'),dr=R.find(r=>r.blk==='cf'&&r.f===1&&14>=r.a0&&14<=r.a1)||R.find(r=>r.blk==='cf');
   if(dr){const e=node('ed:cf',14,cf.c1+.3,1,{t:'edoor',b:'cafe',name:'entrance'});link(e,'c:'+dr.id);DOORS.push({blk:cf,side:'all',a:14,c:cf.c1,f:1,node:e,x:14,z:cf.c1,fixed:true})}}
  /* outdoor places */
  const addPlace=(id,name,x,z,alias,title)=>{const r={id,num:'',name,type:'place',alias,b:null,f:1,kind:'place',cx:x,cz:z,label:name,title:title||'the '+name.toLowerCase()};R.push(r);byId[id]=r;node('c:'+id,x,z,1,{t:'place',r})};
  addPlace('dormitory','Student dormitory',104,-35.6,'yotoqxona dorm turar joy obshejitie');
  addPlace('stadium','Stadium',82,-74,'stadion futbol football sport maydon arena','the stadium');
  /* campus paths: one walkway from the main gate with a spur to every front door */
  const walk=[['gate',168],['o1',156],['oDM',104],['oST',82],['oCF',14]];
  for(const [id,x] of walk)node(id,x,-14,1,{t:id==='gate'?'gate':'out'});
  for(const d of DOORS){if(d.fixed)continue;const front=(d.blk.id==='eS'&&d.side==='lo')||(['ib','ir'].includes(d.blk.id)&&d.side==='hi');
    if(front){const id='sp:'+d.node;node(id,d.x,-14,1,{t:'out'});link(id,d.node);walk.push([id,d.x])}}
  walk.sort((p,q)=>q[1]-p[1]).forEach((w,i,arr)=>{if(i)link(arr[i-1][0],w[0])});
  node('oSE',156,6.5,1,{t:'out'});node('oST2',82,-60,1,{t:'out'});
  [['o1','oSE'],['oSE','ed:eS:end'],['oST','oST2'],['oST2','c:stadium'],['oDM','c:dormitory'],['oCF','ed:cf']].forEach(([a,b])=>link(a,b));
}

function route(a,b){
  const dist={},prev={},done=new Set();
  for(const k in N)dist[k]=Infinity;dist[a]=0;
  for(;;){
    let u=null,best=Infinity;
    for(const k in dist)if(!done.has(k)&&dist[k]<best){best=dist[k];u=k}
    if(u===null||u===b)break;
    done.add(u);
    for(const [v,w] of E[u]){const nd=dist[u]+w;if(nd<dist[v]){dist[v]=nd;prev[v]=u}}
  }
  if(dist[b]===Infinity)return null;
  const p=[b];while(p[0]!==a)p.unshift(prev[p[0]]);
  return {p,d:dist[b]};
}

/* ---------- turn-by-turn directions ---------- */
const m=x=>Math.max(1,Math.round(x))+' m';
const outdoor=n=>n.t==='out'||n.t==='gate'||n.t==='place';
function directions(p){
  const n=p.length,s=N[p[0]],dest=N[p[n-1]].r;
  const sName=s.t==='gate'?'the main gate':s.r.title;
  const out=[{k:'start',t:'Start at '+sName,end:0}];
  let acc=0,ph=null,leftStairs=false,intoStairs=false,arrived=false;
  const flush=(txt,k,end)=>{out.push({k,t:cap(txt),end});acc=0};
  for(let i=1;i<n;i++){
    const a=N[p[i-1]],b=N[p[i]];
    if(a.f!==b.f){
      let j=i;while(j<n&&N[p[j-1]].f!==N[p[j]].f)j++;
      const tf=N[p[j-1]].f,dir=tf>a.f?'up':'down';
      if(!intoStairs&&acc>.5)flush(`walk ${m(acc)} to the stairs`,'straight',i-1);
      flush(`take the stairs ${dir} to floor ${tf}`,dir,j-1);
      ph=ph&&{x:-ph.x,z:-ph.z};leftStairs=true;intoStairs=false;i=j-1;continue;
    }
    const len=Math.hypot(b.x-a.x,b.z-a.z);
    if(len<.01)continue;
    const h={x:(b.x-a.x)/len,z:(b.z-a.z)/len};
    if(b.t==='edoor'&&outdoor(a)){flush(`${acc>3?`walk ${m(acc)} and enter`:'enter'} the ${BLD[b.b].name} by the ${b.name}`,'enter',i);ph=h;leftStairs=false;continue}
    if(a.t==='edoor'&&outdoor(b)){flush(`${acc>3?`walk ${m(acc)} and leave`:'leave'} the ${BLD[a.b].name} by the ${a.name}`,'exit',i-1);ph=h;acc=len;continue}
    if(ph&&ph.x*h.x+ph.z*h.z<.7){
      const dir=(ph.x*h.z-ph.z*h.x)>0?'right':'left';
      const fromRoom=out.length===1&&acc<7&&s.t==='room';
      if(i-1===n-3&&dest.kind==='room'){
        const pre=leftStairs&&acc<7?'Leave the stairs. ':fromRoom?`Leave ${sName}. `:acc>.5?`Walk ${m(acc)}. `:'';
        out.push({k:dir,t:`${pre}${cap(dest.title)} is the door on your ${dir}`,end:n-1});arrived=true;break;
      }
      let t;
      if(b.t==='sdoor'){t=(fromRoom?`leave ${sName} and turn`:acc>.5?`walk ${m(acc)}, then turn`:'turn')+` ${dir} into the stairs`;intoStairs=true}
      else if(leftStairs&&acc<7)t=`leave the stairs and turn ${dir}`;
      else if(fromRoom)t=`leave ${sName} and turn ${dir} into the corridor`;
      else if(outdoor(a)&&outdoor(b)&&acc>.5)t=`walk ${m(acc)} along the campus path, then turn ${dir}`;
      else t=acc>.5?`walk ${m(acc)}, then turn ${dir}`:`turn ${dir}`;
      flush(t,dir,i-1);leftStairs=false;
    }
    acc+=len;ph=h;
  }
  if(!arrived){
    if(dest.kind==='place')out.push({k:'straight',t:`Walk ${m(acc)} to ${dest.title}`,end:n-1});
    else out.push({k:'straight',t:`${cap(dest.title)} is straight ahead`,end:n-1});
  }
  out.push({k:'arrive',t:`You're there: ${dest.label}${dest.kind==='room'?`, ${BLD[dest.b].short}, floor ${dest.f}`:''}`,end:n-1});
  return out;
}
const ICON={
  start:'<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="9"/>',
  straight:'<path d="M12 20V5M6 11l6-6 6 6"/>',
  right:'<path d="M6 20v-7a3 3 0 0 1 3-3h10M14 5l5 5-5 5"/>',
  left:'<path d="M18 20v-7a3 3 0 0 0-3-3H5M10 5l-5 5 5 5"/>',
  up:'<path d="M3 20h5v-5h5v-5h5V5h3"/>',
  down:'<path d="M3 5h5v5h5v5h5v5h3"/>',
  enter:'<path d="M10 17l5-5-5-5M15 12H3M14 3h5a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-5"/>',
  exit:'<path d="M14 17l5-5-5-5M19 12H7M10 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>',
  arrive:'<circle cx="12" cy="10" r="3"/><path d="M12 21s-7-6.5-7-11a7 7 0 0 1 14 0c0 4.5-7 11-7 11z"/>'
};

/* ---------- app state ---------- */
const S={from:'entrance',to:null,view:'all',tab:'campus',fb:null,rf:null,path:null,steps:[]};
const stage=$('#stage'),fromSel=$('#from'),q=$('#q'),res=$('#res'),walkBtn=$('#walk'),status=$('#status'),floorsEl=$('#floors'),tabsEl=$('#tabs');
const nodeOf=v=>v==='entrance'?'gate':'c:'+v;
let V=null,V3=null,V2=null;
const mode=()=>V&&V===V3?'3d':'2d';

function markStep(idx){
  let a=S.steps.findIndex(s=>s.end>idx);if(a<0)a=S.steps.length-1;
  document.querySelectorAll('#steps li').forEach((li,i)=>li.classList.toggle('on',i===a));
}
function buildFloorButtons(){
  const B=S.fb&&BLD[S.fb],n=B?B.floors:0;
  floorsEl.hidden=!B;
  let h='<button data-v="all">All</button>';
  for(let f=n;f>=1;f--)h+=`<button data-v="${f}">${f}</button>`;
  floorsEl.innerHTML=h;floorsEl.setAttribute('aria-label','Floor of the '+(B?B.short+' building':'campus'));
  if(S.view!=='all'&&S.view>n)S.view='all';
  syncFloorButtons();
}
function syncFloorButtons(){floorsEl.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===String(S.view))))}
function setView(v,frame){S.view=v;syncFloorButtons();V.view(frame)}
floorsEl.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;V.stop();walkBtn.textContent='Walk me there';setView(b.dataset.v==='all'?'all':+b.dataset.v,true)});

/* tabs: the campus plan, or one building in 3D */
function buildTabs(){
  tabsEl.innerHTML='<button role="tab" data-t="campus">Campus</button>'+Object.values(BLD).filter(B=>!B.closed).map(B=>`<button role="tab" data-t="${B.id}">${esc(B.short)}</button>`).join('');
}
function setTab(t,frame=true){
  S.tab=t;S.fb=t==='campus'?null:t;S.view='all';buildFloorButtons();
  tabsEl.querySelectorAll('button').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.t===t)));
  const nv=t!=='campus'&&V3?V3:V2;
  if(nv!==V){if(V)V.on(false);V=nv;V.on(true)}
  if(V===V3)V3.setBuilding(t);
  stage.classList.toggle('day',V===V3);
  $('#hint').textContent=V===V3?'Drag to rotate · scroll or pinch to zoom · tap a room to go there':'Drag to move · scroll or pinch to zoom · tap a building or room';
  walkBtn.textContent='Walk me there';
  V.route();V.view(frame);
}
tabsEl.addEventListener('click',e=>{const b=e.target.closest('button');if(b&&b.dataset.t!==S.tab){V.stop();setTab(b.dataset.t)}});

/* =====================================================================
   2D CAMPUS PLAN (zoom with the wheel or pinch, drag to pan)
   ===================================================================== */
const svg=$('#map');
const TYPEFILL=t=>`var(--t-${t==='place'?'service':t})`;
function lines(text,max,n){const L=[];let cur='';for(const w of text.split(' ')){const t=cur?cur+' '+w:w;if(t.length>max&&cur){L.push(cur);cur=w}else cur=t}L.push(cur);if(L.length>n){L.length=n;L[n-1]=L[n-1].slice(0,max-1)+'…'}return L.map(l=>l.length>max?l.slice(0,max-1)+'…':l)}
const SITE={x:-14,y:-160,w:196,h:278};
const bldBox=bid=>{let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const b of BLD[bid].blocks){const p=toXZ(b,b.a0,b.c0),q2=toXZ(b,b.a1,b.c1);x0=Math.min(x0,p.x,q2.x);x1=Math.max(x1,p.x,q2.x);z0=Math.min(z0,p.z,q2.z);z1=Math.max(z1,p.z,q2.z)}return [x0,z0,x1,z1]};
V2={
  anim:false,pts:null,w:null,vb:{...SITE},
  on(b){svg.style.display=b?'':'none';if(!b)this.stop()},
  route(){this.anim=true;this.stop()},
  view(frame){
    if(frame){
      if(S.tab!=='campus'){const [x0,z0,x1,z1]=bldBox(S.tab);this.fit(x0-8,z0-8,x1+8,z1+8)}
      else if(S.path){const xs=S.path.map(k=>N[k].x),zs=S.path.map(k=>N[k].z);this.fit(Math.min(...xs)-14,Math.min(...zs)-14,Math.max(...xs)+14,Math.max(...zs)+14)}
      else this.vb={...SITE};
    }
    this.draw();this.anim=false;
  },
  fit(x0,z0,x1,z1){
    const r=svg.getBoundingClientRect(),asp=(r.width||900)/(r.height||600);
    let w=x1-x0,h=z1-z0;if(w/h<asp)w=h*asp;else h=w/asp;
    const cx=(x0+x1)/2,cz=(z0+z1)/2;this.vb={x:cx-w/2,y:cz-h/2,w,h};
  },
  apply(){const v=this.vb;svg.setAttribute('viewBox',`${v.x} ${v.y} ${v.w} ${v.h}`)},
  floor(){return S.view==='all'?1:S.view},
  draw(){
    const fl=this.floor();
    let h=`<rect class="gnd" x="-40" y="-200" width="260" height="340"/>`;
    h+=`<rect class="road" x="164" y="-200" width="14" height="340"/><rect class="road" x="-40" y="-200" width="24" height="340" opacity=".55"/>`;
    h+=`<rect class="lot" x="128" y="16" width="32" height="40"/><rect class="site" x="108" y="74" width="52" height="36"/><text class="pl" x="134" y="93">Dormitory (under construction)</text>`;
    h+=`<g transform="translate(82 -112) rotate(-23)"><ellipse class="track" rx="68" ry="34"/><rect class="pitch" x="-46" y="-20" width="40" height="40"/><rect class="pitch" x="-2" y="-20" width="40" height="40"/><rect class="court" x="42" y="-12" width="14" height="24"/></g><text class="pl" x="82" y="-108">Stadium</text>`;
    h+=`<polyline class="fence" points="163,-10 163,112 -8,112 -8,-152 163,-152 163,-18"/>`;
    for(const blk of BLOCKS){
      const p0=toXZ(blk,blk.a0,blk.c0),p1=toXZ(blk,blk.a1,blk.c1);
      const x=Math.min(p0.x,p1.x),z=Math.min(p0.z,p1.z),w=Math.abs(p1.x-p0.x),d=Math.abs(p1.z-p0.z);
      const has=!blk.closed&&fl<=blk.floors;
      h+=`<rect class="${has?'slab':'roof'} bk" x="${x-.4}" y="${z-.4}" width="${w+.8}" height="${d+.8}" data-b="${blk.b}"/>`;
      if(!has)continue;
      if(!blk.open){const mid=(blk.c0+blk.c1)/2,q0=toXZ(blk,blk.a0,mid-CW/2),q1=toXZ(blk,blk.a1,mid+CW/2);h+=`<rect class="cor" x="${Math.min(q0.x,q1.x)}" y="${Math.min(q0.z,q1.z)}" width="${Math.abs(q1.x-q0.x)}" height="${Math.abs(q1.z-q0.z)}"/>`}
      for(const s of SLOTS.filter(s=>s.blk===blk&&s.f===fl)){
        const a=toXZ(blk,s.a0,s.c0),b=toXZ(blk,s.a1,s.c1),sx=Math.min(a.x,b.x),sz=Math.min(a.z,b.z),sw=Math.abs(b.x-a.x),sd=Math.abs(b.z-a.z);
        if(s.k==='room'){
          const r=s.r,big=Math.min(sw,sd)>=5,L=lines(r.name,Math.floor(Math.max(sw,sd)*1.6),2);
          h+=`<g class="rm${r.id===S.to&&S.path?' dest':''}" data-id="${esc(r.id)}"><rect x="${sx}" y="${sz}" width="${sw}" height="${sd}" style="fill:${TYPEFILL(r.type)}"/>`;
          if(r.num)h+=`<text class="n" x="${r.cx}" y="${r.cz+(big?-.2:.45)}">${esc(r.num)}</text>`;
          if(big||!r.num)h+=L.map((l,i)=>`<text class="s" x="${r.cx}" y="${r.cz+(r.num?1:.3)+i*.9}">${esc(l)}</text>`).join('');
          h+='</g>';
        }else if(s.k==='stairs'){
          h+=`<g class="rm"><rect x="${sx}" y="${sz}" width="${sw}" height="${sd}" style="fill:var(--t-stairs)"/>`;
          for(let k=1;k<6;k++){const p=toXZ(blk,s.a0+2+k*.9,s.c0),q2=toXZ(blk,s.a0+2+k*.9,s.c1);h+=`<line x1="${p.x}" y1="${p.z}" x2="${q2.x}" y2="${q2.z}"/>`}
          h+='</g>';
        }else h+=`<rect class="cor" x="${sx}" y="${sz}" width="${sw}" height="${sd}"/>`;
      }
    }
    for(const k in BLD){const B=BLD[k],[x0,z0,x1]=bldBox(k);h+=`<text class="bn" x="${(x0+x1)/2}" y="${z0-2}" data-b="${k}">${esc(k==='eco'?B.name:B.short)}</text>`}
    h+=`<text class="pl" x="171" y="-17">Main gate</text>`;
    this.pts=null;
    if(S.path){
      let d='',pen=false,pf=null;const pts=[];
      S.path.forEach(id=>{const n=N[id];const vis=S.view==='all'||n.f===fl;if(!vis){pen=false;pf=null;pts.push(null);return}
        if(pf!==null&&pf!==n.f)pen=false;pf=n.f;d+=(pen?'L':'M')+n.x+' '+n.z+' ';pen=true;pts.push([n.x,n.z])});
      if(d)h+=`<path class="ro${this.anim?' anim':''}" pathLength="1" d="${d}"/><path class="ry" d="${d}"/>`;
      for(let i=0;i<S.path.length-1;i++){const A=N[S.path[i]],B2=N[S.path[i+1]];if(A.f!==B2.f&&(i===0||N[S.path[i-1]].f===A.f)&&(S.view==='all'||A.f===fl)){let j=i+1;while(j<S.path.length-1&&N[S.path[j+1]].f!==N[S.path[j]].f)j++;h+=`<text class="tag" x="${A.x}" y="${A.z-1.6}">${N[S.path[j]].f>A.f?'Up':'Down'} to ${N[S.path[j]].f}</text>`}}
      if(pts[0])h+=`<circle class="pin" cx="${pts[0][0]}" cy="${pts[0][1]}" r="1.1"/>`;
      const L=pts[pts.length-1];if(L)h+=`<circle class="ring" cx="${L[0]}" cy="${L[1]}" r="2"/>`;
      h+='<circle id="wk" class="wk" r="1" cx="-999" cy="-999"/><circle id="foc" class="foc" r="2.6" cx="-999" cy="-999"/>';
      if(S.view==='all')this.pts=pts;
    }
    svg.innerHTML=h;this.apply();
  },
  stop(){this.w=null},
  walk(){
    if(!S.path)return;
    if(S.view!=='all'){S.view='all';syncFloorButtons();this.draw()}
    const pts=this.pts;if(!pts)return;
    const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));
    const wk=svg.querySelector('#wk');this.w={s:0,last:performance.now()};walkBtn.textContent='Walking…';
    const step=now=>{
      const w=this.w;if(!w)return;
      w.s+=Math.min(.05,(now-w.last)/1000)*14;w.last=now;
      let i=1;while(i<cum.length-1&&cum[i]<w.s)i++;
      const t=Math.min(1,(w.s-cum[i-1])/((cum[i]-cum[i-1])||1));
      wk.setAttribute('cx',pts[i-1][0]+(pts[i][0]-pts[i-1][0])*t);wk.setAttribute('cy',pts[i-1][1]+(pts[i][1]-pts[i-1][1])*t);
      const done=w.s>=cum[cum.length-1];markStep(done?pts.length-1:i-1);
      if(done){this.w=null;walkBtn.textContent='Walk again';return}
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  },
  focus(idx){
    const n=N[S.path[idx]];
    if(S.view!=='all'&&S.view!==n.f){S.view='all';syncFloorButtons()}
    this.fit(n.x-25,n.z-25,n.x+25,n.z+25);this.draw();
    const c=svg.querySelector('#foc');if(c){c.setAttribute('cx',n.x);c.setAttribute('cy',n.z)}
  }
};
{
  const ptrs=new Map();let moved=0,pinch=null;
  const toWorld=(cx,cy)=>{const r=svg.getBoundingClientRect(),v=V2.vb,s=Math.max(v.w/r.width,v.h/r.height),ox=v.x+(v.w-r.width*s)/2,oy=v.y+(v.h-r.height*s)/2;return {x:ox+(cx-r.left)*s,y:oy+(cy-r.top)*s,s}};
  const zoom=(k,cx,cy)=>{const p=toWorld(cx,cy),v=V2.vb;const nw=Math.min(400,Math.max(18,v.w*k)),kk=nw/v.w;v.x=p.x-(p.x-v.x)*kk;v.y=p.y-(p.y-v.y)*kk;v.w*=kk;v.h*=kk;V2.apply()};
  svg.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(e.deltaY*.0015),e.clientX,e.clientY)},{passive:false});
  svg.addEventListener('pointerdown',e=>{ptrs.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=0;if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch=Math.hypot(a.x-b.x,a.y-b.y)}});
  svg.addEventListener('pointermove',e=>{const p=ptrs.get(e.pointerId);if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;moved+=Math.abs(dx)+Math.abs(dy);
    if(ptrs.size===1&&moved>4){try{svg.setPointerCapture(e.pointerId)}catch(err){}const s=toWorld(0,0).s;V2.vb.x-=dx*s;V2.vb.y-=dy*s;V2.apply()}
    else if(ptrs.size===2&&pinch){const [a,b]=[...ptrs.values()],d=Math.hypot(a.x-b.x,a.y-b.y);zoom(pinch/d,(a.x+b.x)/2,(a.y+b.y)/2);pinch=d}});
  const end=e=>{ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null};
  svg.addEventListener('pointerup',end);svg.addEventListener('pointercancel',end);
  svg.addEventListener('click',e=>{
    if(moved>6)return;
    const g=e.target.closest('.rm[data-id]');
    if(g){const r=byId[g.dataset.id];if(r&&r.id!==S.to){S.to=r.id;go()}return}
    const bk=e.target.closest('[data-b]');
    if(bk&&S.tab==='campus'&&V3&&!BLD[bk.dataset.b].closed)setTab(bk.dataset.b);
  });
}

/* ---------- opening hours of the destination ---------- */
const hrsEl=$('#hrs');
function showHours(dest){
  const h=dest&&dest.hours,st=h&&GEO.hoursStatus(h);
  if(!st&&!(dest&&dest.note)){hrsEl.hidden=true;hrsEl.innerHTML='';return}
  hrsEl.hidden=false;hrsEl.className=st?(st.open?'open':'shut'):'';
  hrsEl.innerHTML=(st?`<b><i></i>${esc(st.text)}</b><span>${esc(GEO.hoursText(h))}${dest.ownHours?'':' (building hours)'}</span>`:'')+(dest.note?`<p>${esc(dest.note)}</p>`:'');
}
setInterval(()=>{if(S.to&&byId[S.to]&&!hrsEl.hidden)showHours(byId[S.to])},60000);

/* ---------- panel ---------- */
function go(frame=true){
  const a=nodeOf(S.from),b='c:'+S.to,dest=byId[S.to];
  fromSel.value=S.from;q.value=dest.label;res.innerHTML='';
  walkBtn.textContent='Walk me there';
  const tab=dest.kind==='room'?dest.b:'campus';
  if(tab!==S.tab)setTab(tab,false);
  if(a===b){
    S.path=null;S.rf=null;S.steps=[];
    $('#sum').innerHTML='<div style="grid-column:1/-1"><b>You are already here</b><span>Pick a different destination.</span></div>';$('#steps').innerHTML='';showHours(dest);
    V.route();setView('all',frame);return;
  }
  const rt=route(a,b);
  if(!rt){$('#sum').innerHTML='<div style="grid-column:1/-1"><b>No route found</b><span>This room is not connected to a corridor or entrance.</span></div>';$('#steps').innerHTML='';S.path=null;V.route();setView('all',frame);return}
  S.path=rt.p;S.steps=directions(rt.p);S.rf=new Set(rt.p.map(id=>N[id].f));
  let horiz=0;for(let i=1;i<rt.p.length;i++){const x=N[rt.p[i-1]],y=N[rt.p[i]];if(x.f===y.f)horiz+=Math.hypot(x.x-y.x,x.z-y.z)}
  const f1=N[b].f,secs=horiz/1.25+(new Set(rt.p.map(k=>N[k].f)).size-1)*18;
  $('#sum').innerHTML=`<div><b>${m(horiz)}</b><span>walking</span></div><div><b>${secs<60?'&lt;1':Math.round(secs/60)} min</b><span>estimated</span></div><div><b>${dest.kind==='room'?'Floor '+f1:'Outdoors'}</b><span>${esc(dest.kind==='room'?BLD[dest.b].short:'Campus')}</span></div>`;
  showHours(dest);
  $('#steps').innerHTML=S.steps.map((s,i)=>`<li data-i="${i}" tabindex="0"><i><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[s.k]}</svg></i><span>${esc(s.t)}</span></li>`).join('');
  V.route();setView('all',frame);writeHash();
}
function search(t){
  const toks=t.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(!toks.length){res.innerHTML='';return}
  const hits=R.filter(r=>toks.every(k=>`${r.num} ${r.name} ${r.alias} ${r.b?BLD[r.b].name+' '+BLD[r.b].short+' '+BLD[r.b].uz+' '+BLD[r.b].alias:''} floor ${r.f}`.toLowerCase().includes(k))).slice(0,8);
  res.innerHTML=hits.length?hits.map(r=>`<button type="button" role="option" data-id="${esc(r.id)}"><b>${esc(r.num||'·')}</b><span>${esc(r.name)}</span><small>${esc(r.b?BLD[r.b].short+' · '+r.f:'Campus')}</small></button>`).join(''):`<p>No room matches “${esc(t.trim())}”.</p>`;
}
const CH=[['Nearest toilets',r=>r.type==='wc'],['ARM (library)',r=>r.b==='irc'&&r.type==='library'],['Cafeteria',r=>r.type==='food'],['IBKT dean’s office',r=>r.b==='ibkt'&&/dean/i.test(r.name)&&!/deputy/i.test(r.name)],['Economics dean’s office',r=>r.b==='eco'&&/dean/i.test(r.name)&&!/deputy/i.test(r.name)],['Dormitory',r=>r.id==='dormitory'],['Stadium',r=>r.id==='stadium']];
function focusStep(i){
  const st=S.steps[i];if(!st||!S.path)return;
  V.stop();walkBtn.textContent='Walk me there';
  const n=N[S.path[st.end]],t=n.b||'campus';
  if(V3&&t!==S.tab)setTab(t,false);
  V.focus(st.end);
  document.querySelectorAll('#steps li').forEach((li,j)=>li.classList.toggle('on',j===i));
}
function initPanel(){
  fromSel.innerHTML='<option value="entrance">Main gate</option>'+
    Object.values(BLD).filter(B=>!B.closed).map(B=>`<optgroup label="${esc(B.short)}">`+R.filter(r=>r.b===B.id&&r.type!=='wc').sort((a,b)=>a.f-b.f||String(a.num).localeCompare(String(b.num),undefined,{numeric:true})).map(r=>`<option value="${esc(r.id)}">${esc(r.label)} · floor ${r.f}</option>`).join('')+'</optgroup>').join('')+
    '<optgroup label="Campus">'+R.filter(r=>r.kind==='place').map(r=>`<option value="${esc(r.id)}">${esc(r.name)}</option>`).join('')+'</optgroup>';
  q.addEventListener('input',()=>search(q.value));
  q.addEventListener('focus',()=>q.select());
  q.addEventListener('keydown',e=>{if(e.key==='Enter'){const b=res.querySelector('button');if(b)b.click()}if(e.key==='Escape'){res.innerHTML='';q.value=byId[S.to].label}});
  res.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;S.to=b.dataset.id;go()});
  fromSel.addEventListener('change',()=>{S.from=fromSel.value;go()});
  $('#swap').addEventListener('click',()=>{const f=S.from;if(byId[S.to].type!=='wc')S.from=S.to;S.to=f==='entrance'?'stadium':f;if(S.from===S.to)S.to=R[0].id;go()});
  $('#chips').innerHTML=CH.map((c,i)=>R.some(c[1])?`<button type="button" data-i="${i}">${c[0]}</button>`:'').join('');
  $('#chips').addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    const ids=R.filter(CH[b.dataset.i][1]).map(r=>r.id);
    const a=nodeOf(S.from);let best=ids[0],bd=Infinity;
    for(const id of ids){if(nodeOf(id)===a)continue;const r=route(a,'c:'+id);if(r&&r.d<bd){bd=r.d;best=id}}
    S.to=best;go();
  });
  $('#steps').addEventListener('click',e=>{const li=e.target.closest('li');if(li)focusStep(+li.dataset.i)});
  $('#steps').addEventListener('keydown',e=>{if(e.key==='Enter'){const li=e.target.closest('li');if(li)focusStep(+li.dataset.i)}});
  $('#reset').addEventListener('click',()=>{V.stop();setView(S.view,true)});
  walkBtn.addEventListener('click',()=>V.walk());
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#res')&&e.target!==q&&res.innerHTML){res.innerHTML='';q.value=byId[S.to].label}});
}

/* hash, e.g. #from-entrance-to-r-e-214 (what a QR code would open) */
function readHash(){
  const h=decodeURIComponent(location.hash.slice(1));let f=null,t=null,mm;
  if((mm=h.match(/^from-(.+?)-to-(.+)$/))){f=mm[1];t=mm[2]}
  else if((mm=h.match(/^from-(.+)$/)))f=mm[1];
  else if((mm=h.match(/^to-(.+)$/)))t=mm[1];
  let ch=false;
  if(f){if(f==='entrance'){S.from='entrance';ch=true}else if(byId[f]){S.from=f;ch=true}}
  if(t&&byId[t]){S.to=t;ch=true}
  return ch;
}
const routeHash=()=>`from-${S.from}-to-${S.to}`;
function writeHash(){try{if(location.hash.slice(1)!==routeHash())history.replaceState(null,'','#'+routeHash())}catch(e){}}
addEventListener('hashchange',()=>{if(R.length&&readHash())go()});
const shareBtn=$('#share');
shareBtn.addEventListener('click',async()=>{
  writeHash();
  const label=shareBtn.querySelector('span'),url=location.href.split('#')[0]+'#'+routeHash();
  try{await navigator.clipboard.writeText(url);label.textContent='Link copied'}catch(e){label.textContent=url}
  setTimeout(()=>{label.textContent='Copy link to this route'},2500);
});

/* theme: automatic, light or dark (remembered on this device) */
const root=document.documentElement,mq=matchMedia('(prefers-color-scheme: dark)'),themeBtn=$('#theme');
const hostTheme=root.dataset.theme&&!(()=>{try{return localStorage.getItem('adti-theme')}catch(e){return null}})()?root.dataset.theme:'';
let themePref='auto';try{const t=localStorage.getItem('adti-theme');if(t==='light'||t==='dark')themePref=t}catch(e){}
const THEME_ICON={
  auto:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M12 4v16a8 8 0 0 0 0-16z" fill="currentColor" stroke="none"/></svg>',
  light:'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  dark:'<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>'
};
const THEME_NAME={auto:'automatic',light:'light',dark:'dark'};
function applyTheme(){
  if(themePref==='auto'){if(hostTheme)root.dataset.theme=hostTheme;else delete root.dataset.theme}
  else root.dataset.theme=themePref;
  themeBtn.innerHTML=THEME_ICON[themePref];
  themeBtn.setAttribute('aria-label','Theme: '+THEME_NAME[themePref]+'. Click to change.');
  themeBtn.title='Theme: '+THEME_NAME[themePref];
}
themeBtn.addEventListener('click',()=>{
  themePref={auto:'light',light:'dark',dark:'auto'}[themePref];
  try{themePref==='auto'?localStorage.removeItem('adti-theme'):localStorage.setItem('adti-theme',themePref)}catch(e){}
  applyTheme();
});
applyTheme();
const isDark=()=>{const t=root.dataset.theme;return t?t==='dark':mq.matches};

/* ---------- loading ---------- */
const loader=$('#loader'),lbar=$('#lbar');
const progress=p=>{lbar.style.width=p+'%'};
function hideLoader(){if(!loader||loader.classList.contains('out'))return;loader.classList.add('out');setTimeout(()=>loader.hidden=true,500)}
function hasGL(){try{const c=document.createElement('canvas');return !!(c.getContext('webgl2')||c.getContext('webgl'))}catch(e){return false}}
function loadScript(src){
  return new Promise((ok,no)=>{
    const s=document.createElement('script');s.src=src;
    const t=setTimeout(()=>{s.remove();no(new Error('timeout'))},15000);
    s.onload=()=>{clearTimeout(t);ok()};
    s.onerror=()=>{clearTimeout(t);s.remove();no(new Error('failed'))};
    document.body.appendChild(s);
  });
}
const THREE_SRC=['vendor/three.min.js','https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js','https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js'];
async function boot3D(){
  const no3D=msg=>{status.textContent=msg;status.hidden=false;hideLoader()};
  if(!hasGL())return no3D('This device cannot show 3D, so buildings are shown as 2D plans.');
  for(const u of THREE_SRC){if(window.THREE)break;try{await loadScript(u)}catch(e){}}
  if(!window.THREE)return no3D('The 3D view could not load on this connection, so buildings are shown as 2D plans.');
  progress(65);
  for(const u of ['vendor/RoomEnvironment.js','https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/environments/RoomEnvironment.js']){if(window.THREE.RoomEnvironment)break;try{await loadScript(u)}catch(e){}}
  try{await loadScript('js/scene3d.js?v='+VERSION)}catch(e){return no3D('The 3D view could not load, so buildings are shown as 2D plans.')}
  progress(85);
  try{V3=window.ADTI_init3D(window.ADTI)}catch(e){console.error(e);return no3D('3D view is not available on this device, so buildings are shown as 2D plans.')}
  progress(100);
  if(S.tab!=='campus')setTab(S.tab);
  requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(hideLoader,120)));
}
/* the separate editor site sends its draft here for a preview (only into this visitor's own tab) */
const EDITORS=[location.origin,'https://adtieditor.netlify.app','https://adtinavigator-editor.netlify.app'];
const okEditor=o=>EDITORS.includes(o)||/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
function draftFromEditor(){
  if(!window.opener)return Promise.resolve(null);
  return new Promise(done=>{
    const on=e=>{if(!okEditor(e.origin)||!e.data||e.data.type!=='adti-draft'||!e.data.data||!e.data.data.blocks)return;clearTimeout(t);removeEventListener('message',on);done(e.data.data)};
    const t=setTimeout(()=>{removeEventListener('message',on);done(null)},5000);
    addEventListener('message',on);
    try{window.opener.postMessage({type:'adti-ready'},'*')}catch(e){}
  });
}
async function start(){
  progress(12);
  let data=null,draft=false;
  if(/[?&]preview=1/.test(location.search)){
    try{const d=sessionStorage.getItem('adti-session-draft');if(d){data=JSON.parse(d);draft=true}}catch(e){}
    if(!data){data=await draftFromEditor();if(data){draft=true;try{sessionStorage.setItem('adti-session-draft',JSON.stringify(data))}catch(e){}}}
  }
  if(!data)try{if(localStorage.getItem('adti-preview')==='1'){const d=localStorage.getItem('adti-campus-draft');if(d){data=JSON.parse(d);draft=true}}}catch(e){}
  if(!data){
    try{const r=await fetch('data/campus.json?v='+VERSION,{cache:'no-cache'});if(!r.ok)throw new Error(r.status);data=await r.json()}
    catch(e){$('#sum').innerHTML='<div style="grid-column:1/-1"><b>Room data could not load</b><span>data/campus.json is missing or broken.</span></div>';hideLoader();return}
  }
  if(draft){const bar=$('#draftbar');bar.hidden=false;$('#stopdraft').addEventListener('click',()=>{try{localStorage.removeItem('adti-preview');sessionStorage.removeItem('adti-session-draft')}catch(e){}location.replace(location.pathname+location.hash)})}
  buildCampus(data);
  progress(30);
  S.to=(R.find(r=>r.blk==='w3'&&r.f===2&&r.type==='hall')||R.find(r=>r.kind==='room')).id;
  window.ADTI={S,R,N,E,byId,BLD,BLOCKS,SLOTS,STAIRS,DOORS,EX,CW,toXZ,stage,walkBtn,go,markStep,syncFloorButtons,esc,isDark,mode};
  initPanel();buildTabs();
  readHash();
  V=V2;V2.on(true);
  setTab('campus',false);
  go(true);
  boot3D();
  setTimeout(hideLoader,20000);
}
start();
}
