{
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const W=60,D=20,FLOORS=[1,2,3,4];

/* fonts load without blocking the page */
{const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&display=swap';document.head.appendChild(l)}

/* ---------- Sample floor plan: [slots, number, name, type, search words] ---------- */
const ST=[1,'','West stairs','stairs'],SE=[1,'','East stairs','stairs'],WC=n=>[1,n,'Toilets','wc','hojatxona tualet wc restroom'],LR=n=>[1,n,'Lecture room','class'];
const PLAN={
 1:{n:[ST,[1,'101','Admissions office','office','qabul admission priyom'],[1,'102','Accounting','office','buxgalteriya bugalteriya kassa'],[1,'103',"Rector's office",'office','rektor rektorat'],[1,'104','Dean, Energy faculty','office','dekanat dekan energetika'],[1,'105','Dean, Mechanical faculty','office','dekanat dekan mexanika'],LR('106'),WC('107'),[1,'108','Medical room','office','tibbiyot vrach doctor nurse'],SE],
    s:[[2,'','Canteen','food','oshxona stolovaya cafe food'],LR('109'),[1,'110','Cloakroom','service','garderob kiyim'],[2,'','Main entrance and lobby','entrance','kirish vxod lobby'],[1,'111','Security','service','qorovul oxrana'],LR('112'),LR('113'),[1,'114','Print and copy centre','service','print kseroks copy']]},
 2:{n:[ST,[1,'201','Electrical circuits lab','lab','laboratoriya elektr'],[1,'202','Physics lab','lab','fizika laboratoriya'],LR('203'),[2,'','Library and reading hall','library','kutubxona biblioteka books'],LR('204'),WC('205'),[1,'206','Dept. of Foreign Languages','office','kafedra ingliz tili english'],SE],
    s:[LR('207'),[1,'208','Computer lab','lab','kompyuter computer'],[1,'209','Computer lab','lab','kompyuter computer'],LR('210'),LR('211'),LR('212'),[1,'213','Seminar room','class'],LR('214'),[1,'215',"Teachers' room",'office',"o'qituvchilar xonasi teachers"],LR('216')]},
 3:{n:[ST,LR('301'),[1,'302','Dept. of Mechanical Engineering','office','kafedra mexanika'],[1,'303','Dept. of Information Technology','office','kafedra IT axborot'],LR('304'),[1,'305','Drawing studio','class','chizmachilik drawing'],LR('306'),WC('307'),LR('308'),SE],
    s:[[2,'309','Large lecture hall','hall','auditoriya katta'],LR('310'),LR('311'),LR('312'),[3,'','Assembly hall','hall','faollar zali akt zal majlis'],[1,'313','Student council','office','yoshlar ittifoqi'],LR('314')]},
 4:{n:[ST,LR('401'),[1,'402','Dept. of Electrical Engineering','office','kafedra elektr'],LR('403'),[1,'404','Research lab','lab','ilmiy laboratoriya research'],LR('405'),LR('406'),WC('407'),LR('408'),SE],
    s:[LR('409'),LR('410'),[3,'','Conference hall','hall','konferensiya zal conference'],LR('411'),LR('412'),LR('413'),LR('414'),LR('415')]}
};
const R=[],byId={};
const slug=s=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
for(const f of FLOORS)for(const side of ['n','s']){
  let s=0;
  for(const [span,num,name,type,alias=''] of PLAN[f][side]){
    const x0=s*6,x1=(s+span)*6;s+=span;
    const r={id:num||slug(name)+'-'+f,num,name,type,alias,f,side,x0,x1,z0:side==='n'?0:12,z1:side==='n'?8:20};
    r.cx=(x0+x1)/2;r.cz=(r.z0+r.z1)/2;r.dz=side==='n'?8:12;
    r.label=num?num+' · '+name:name;
    r.title=num?(name==='Lecture room'?'Room '+num:'Room '+num+' ('+name+')'):name;
    R.push(r);byId[r.id]=r;
  }
}
const lobby=R.find(r=>r.type==='entrance');

/* ---------- Walking graph ---------- */
const N={},E={};
const node=(id,x,z,f,o)=>{N[id]=Object.assign({id,x,z,f},o);E[id]=[]};
const link=(a,b,w)=>{if(w==null)w=Math.hypot(N[a].x-N[b].x,N[a].z-N[b].z);E[a].push([b,w]);E[b].push([a,w])};
for(const f of FLOORS){
  const rs=R.filter(r=>r.f===f);
  const xs=[...new Set(rs.map(r=>r.cx))].sort((a,b)=>a-b);
  xs.forEach((x,i)=>{node(`k${f}_${x}`,x,10,f,{t:'cor'});if(i)link(`k${f}_${xs[i-1]}`,`k${f}_${x}`)});
  rs.forEach(r=>{const st=r.type==='stairs';node('c:'+r.id,r.cx,st?7.4:r.cz,f,{t:st?'stairs':'room',r});node('d:'+r.id,r.cx,r.dz,f,{t:'door',r});link('c:'+r.id,'d:'+r.id);link('d:'+r.id,`k${f}_${r.cx}`)});
}
R.filter(r=>r.type==='stairs'&&r.f<4).forEach(r=>{const up=R.find(u=>u.type==='stairs'&&u.f===r.f+1&&u.cx===r.cx);link('c:'+r.id,'c:'+up.id,12)});
node('entrance',lobby.cx,D+1.5,1,{t:'ext'});link('entrance','c:'+lobby.id);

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

/* ---------- Turn-by-turn directions ---------- */
const m=x=>Math.max(1,Math.round(x))+' m';
function directions(p){
  const n=p.length,s=N[p[0]],dest=N[p[n-1]].r;
  const sName=s.t==='ext'?'the main entrance':s.r.title;
  const out=[{k:'start',t:'Start at '+sName,end:0}];
  let acc=0,ph=null,leftStairs=false,intoStairs=false,arrived=false;
  for(let i=1;i<n;i++){
    const a=N[p[i-1]],b=N[p[i]];
    if(a.f!==b.f){
      let j=i;while(j<n&&N[p[j-1]].f!==N[p[j]].f)j++;
      const tf=N[p[j-1]].f,dir=tf>a.f?'up':'down';
      if(!intoStairs&&acc>0.5)out.push({k:'straight',t:`Walk ${m(acc)} to the ${a.r.name.toLowerCase()}`,end:i-1});
      out.push({k:dir,t:`Take the stairs ${dir} to floor ${tf}`,end:j-1});
      acc=0;ph=ph&&{x:-ph.x,z:-ph.z};leftStairs=true;intoStairs=false;i=j-1;continue;
    }
    const len=Math.hypot(b.x-a.x,b.z-a.z),h={x:(b.x-a.x)/len,z:(b.z-a.z)/len};
    if(ph&&ph.x*h.x+ph.z*h.z<0.7){
      const dir=(ph.x*h.z-ph.z*h.x)>0?'right':'left';
      const fromRoom=out.length===1&&acc<7&&s.t!=='ext';
      if(i-1===n-3){
        const pre=leftStairs&&acc<7?'Leave the stairs. ':fromRoom?`Leave ${sName}. `:acc>0.5?`Walk ${m(acc)}. `:'';
        out.push({k:dir,t:`${pre}${cap(dest.title)} is the door on your ${dir}`,end:n-1});arrived=true;break;
      }
      let t;
      if(b.t==='door'&&b.r.type==='stairs'){
        t=(fromRoom?`Leave ${sName} and turn`:acc>0.5?`Walk ${m(acc)}, then turn`:'Turn')+` ${dir} into the ${b.r.name.toLowerCase()}`;intoStairs=true;
      }else if(leftStairs&&acc<7)t=`Leave the stairs and turn ${dir} into the corridor`;
      else if(fromRoom)t=`Leave ${sName} and turn ${dir} into the corridor`;
      else if(out.length===1&&s.t==='ext')t=`Walk through the lobby to the corridor, then turn ${dir}`;
      else t=`Walk ${m(acc)}, then turn ${dir}`;
      out.push({k:dir,t:cap(t),end:i-1});acc=0;leftStairs=false;
    }
    acc+=len;ph=h;
  }
  if(!arrived)out.push({k:'straight',t:`Cross the corridor. ${cap(dest.title)} is straight ahead`,end:n-1});
  out.push({k:'arrive',t:`You're there: ${dest.label}, floor ${dest.f}`,end:n-1});
  return out;
}
const ICON={
  start:'<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="9"/>',
  straight:'<path d="M12 20V5M6 11l6-6 6 6"/>',
  right:'<path d="M6 20v-7a3 3 0 0 1 3-3h10M14 5l5 5-5 5"/>',
  left:'<path d="M18 20v-7a3 3 0 0 0-3-3H5M10 5l-5 5 5 5"/>',
  up:'<path d="M3 20h5v-5h5v-5h5V5h3"/>',
  down:'<path d="M3 5h5v5h5v5h5v5h3"/>',
  arrive:'<circle cx="12" cy="10" r="3"/><path d="M12 21s-7-6.5-7-11a7 7 0 0 1 14 0c0 4.5-7 11-7 11z"/>'
};

/* ---------- App state ---------- */
const S={from:'entrance',to:'312',view:'all',rf:null,path:null,steps:[]};
const stage=$('#stage'),fromSel=$('#from'),q=$('#q'),res=$('#res'),walkBtn=$('#walk'),status=$('#status');
const nodeOf=v=>v==='entrance'?'entrance':'c:'+v;
let V=null,V3=null,mode='2d',chose2D=false;
try{chose2D=localStorage.getItem('adti-view')==='2d'}catch(e){}

function markStep(idx){
  let a=S.steps.findIndex(s=>s.end>idx);if(a<0)a=S.steps.length-1;
  document.querySelectorAll('#steps li').forEach((li,i)=>li.classList.toggle('on',i===a));
}
function syncFloorButtons(){document.querySelectorAll('#floors button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===String(S.view))))}
function setView(v,frame){S.view=v;syncFloorButtons();V.view(frame)}

/* ---------- 2D map view (always available) ---------- */
const svg=$('#map');
function lines(text,max,n){const L=[];let cur='';for(const w of text.split(' ')){const t=cur?cur+' '+w:w;if(t.length>max&&cur){L.push(cur);cur=w}else cur=t}L.push(cur);if(L.length>n){L.length=n;L[n-1]=L[n-1].slice(0,max-1)+'…'}return L.map(l=>l.length>max?l.slice(0,max-1)+'…':l)}
const V2={
  anim:false,pts:null,w:null,
  on(b){svg.style.display=b?'':'none';if(!b)this.stop()},
  route(){this.anim=true;this.stop()},
  view(){this.draw();this.anim=false},
  floorsShown(){return S.view==='all'?(S.rf?[...S.rf].sort((a,b)=>b-a):[4,3,2,1]):[S.view]},
  draw(){
    const fs=this.floorsShown();
    const off={};fs.forEach((f,i)=>off[f]=i*27);
    svg.setAttribute('viewBox',`-9 -9 79 ${fs.length*27+8}`);
    let h='';
    for(const f of fs){
      h+=`<g transform="translate(0 ${off[f]})"><text class="fl" x="0" y="-1.5">Floor ${f}</text><rect class="slab" x="-.5" y="-.5" width="61" height="21" rx=".6"/><rect class="cor" x="0" y="8" width="60" height="4"/>`;
      for(const r of R.filter(r=>r.f===f)){
        const w=r.x1-r.x0,max=Math.floor(w*1.9);
        h+=`<g class="rm${r.id===S.to&&S.path?' dest':''}" data-id="${esc(r.id)}"><rect x="${r.x0}" y="${r.z0}" width="${w}" height="8" style="fill:var(--t-${r.type})"/>`;
        if(r.type==='stairs'){for(let k=1;k<7;k++)h+=`<line x1="${r.x0+3}" x2="${r.x1-.5}" y1="${k*1.1}" y2="${k*1.1}"/>`;h+=`<text class="s" x="${r.x0+1.6}" y="${r.cz+.3}">${r.name.split(' ')[0]}</text>`}
        else if(r.num){h+=`<text class="n" x="${r.cx}" y="${r.cz-.4}">${esc(r.num)}</text>`+lines(r.name,max,2).map((l,i)=>`<text class="s" x="${r.cx}" y="${r.cz+1.1+i*1}">${esc(l)}</text>`).join('')}
        else{const L=lines(r.name,Math.floor(w*1.45),2);h+=L.map((l,i)=>`<text class="b" x="${r.cx}" y="${r.cz+.4-(L.length-1)*.6+i*1.2}">${esc(l)}</text>`).join('')}
        h+='</g>';
        const gw=r.type==='entrance'?2:.8;
        h+=`<rect class="door" x="${r.cx-gw}" y="${r.dz-.2}" width="${gw*2}" height=".4"/>`;
        if(r.type==='entrance')h+=`<rect class="door" x="${r.cx-1.6}" y="19.8" width="3.2" height=".4"/><text class="s" x="${r.cx+3.2}" y="21.6">Entrance</text>`;
      }
      h+='</g>';
    }
    this.pts=null;
    if(S.path){
      let d='',pen=false,pf=null;const pts=[];
      S.path.forEach(id=>{const n=N[id];if(off[n.f]==null){pen=false;pf=null;pts.push(null);return}if(pf!==null&&pf!==n.f)pen=false;pf=n.f;const x=n.x,y=n.z+off[n.f];d+=(pen?'L':'M')+x+' '+y+' ';pen=true;pts.push([x,y])});
      if(d)h+=`<path class="ro${this.anim?' anim':''}" pathLength="1" d="${d}"/><path class="ry" d="${d}"/>`;
      for(let i=0;i<S.path.length-1;i++){const A=N[S.path[i]],B=N[S.path[i+1]];if(A.f!==B.f&&(i===0||N[S.path[i-1]].f===A.f)&&off[A.f]!=null){let j=i+1;while(j<S.path.length-1&&N[S.path[j+1]].f!==N[S.path[j]].f)j++;const tf=N[S.path[j]].f;h+=`<text class="tag" x="${A.x+1.6}" y="${off[A.f]+5.8}">${tf>A.f?'Up':'Down'} to ${tf}</text>`}}
      if(pts[0])h+=`<circle class="pin" cx="${pts[0][0]}" cy="${pts[0][1]}" r=".9"/>`;
      const L=pts[pts.length-1];if(L)h+=`<circle class="ring" cx="${L[0]}" cy="${L[1]}" r="1.6"/>`;
      h+='<circle id="wk" class="wk" r=".75" cx="-99" cy="-99"/><circle id="foc" class="foc" r="1.8" cx="-99" cy="-99"/>';
      if(S.view==='all')this.pts=pts;
    }
    svg.innerHTML=h;
  },
  stop(){this.w=null},
  walk(){
    if(!S.path)return;
    if(S.view!=='all'){S.view='all';syncFloorButtons();this.draw()}
    const pts=this.pts;if(!pts)return;
    const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+(N[S.path[i]].f!==N[S.path[i-1]].f?0:Math.hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1])));
    const wk=svg.querySelector('#wk');this.w={s:0,last:performance.now()};walkBtn.textContent='Walking…';
    const step=now=>{
      const w=this.w;if(!w)return;
      w.s+=Math.min(.05,(now-w.last)/1000)*9;w.last=now;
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
    if(S.view!=='all'&&S.view!==n.f){S.view='all';syncFloorButtons();this.draw()}
    const o=this.floorsShown().indexOf(n.f)*27;
    const c=svg.querySelector('#foc');if(c){c.setAttribute('cx',n.x);c.setAttribute('cy',n.z+o)}
  }
};
svg.addEventListener('click',e=>{const g=e.target.closest('.rm');if(!g)return;const r=byId[g.dataset.id];if(!r||r.type==='stairs'||r.id===S.to)return;S.to=r.id;go()});

/* ---------- Panel ---------- */
fromSel.innerHTML='<option value="entrance">Main entrance</option>'+FLOORS.map(f=>`<optgroup label="Floor ${f}">`+R.filter(r=>r.f===f&&r.type!=='stairs'&&r.type!=='entrance').map(r=>`<option value="${esc(r.id)}">${esc(r.label)}</option>`).join('')+'</optgroup>').join('');

function go(frame=true){
  const a=nodeOf(S.from),b='c:'+S.to,dest=byId[S.to];
  fromSel.value=S.from;q.value=dest.label;res.innerHTML='';
  walkBtn.textContent='Walk me there';
  if(a===b){
    S.path=null;S.rf=null;S.steps=[];
    $('#sum').innerHTML='<div style="grid-column:1/-1"><b>You are already here</b><span>Pick a different destination.</span></div>';$('#steps').innerHTML='';
    V.route();setView('all',frame);return;
  }
  const rt=route(a,b);
  S.path=rt.p;S.steps=directions(rt.p);S.rf=new Set(rt.p.map(id=>N[id].f));
  let horiz=0;for(let i=1;i<rt.p.length;i++){const x=N[rt.p[i-1]],y=N[rt.p[i]];if(x.f===y.f)horiz+=Math.hypot(x.x-y.x,x.z-y.z)}
  const f0=N[a].f,f1=dest.f,secs=horiz/1.2+Math.abs(f1-f0)*18;
  $('#sum').innerHTML=`<div><b>${m(horiz)}</b><span>walking</span></div><div><b>${secs<60?'&lt;1':Math.round(secs/60)} min</b><span>estimated</span></div><div><b>${f0===f1?'Floor '+f1:f0+' → '+f1}</b><span>${f0===f1?'same floor':'floors'}</span></div>`;
  $('#steps').innerHTML=S.steps.map((s,i)=>`<li data-i="${i}" tabindex="0"><i><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[s.k]}</svg></i><span>${esc(s.t)}</span></li>`).join('');
  V.route();setView('all',frame);writeHash();
}

function search(t){
  const toks=t.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if(!toks.length){res.innerHTML='';return}
  const hits=R.filter(r=>r.type!=='stairs'&&toks.every(k=>`${r.num} ${r.name} ${r.alias} floor ${r.f}`.toLowerCase().includes(k))).slice(0,7);
  res.innerHTML=hits.length?hits.map(r=>`<button type="button" role="option" data-id="${esc(r.id)}"><b>${esc(r.num||'·')}</b><span>${esc(r.name)}</span><small>Floor ${r.f}</small></button>`).join(''):`<p>No room matches “${esc(t.trim())}”.</p>`;
}
q.addEventListener('input',()=>search(q.value));
q.addEventListener('focus',()=>q.select());
q.addEventListener('keydown',e=>{if(e.key==='Enter'){const b=res.querySelector('button');if(b)b.click()}if(e.key==='Escape'){res.innerHTML='';q.value=byId[S.to].label}});
res.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;S.to=b.dataset.id;go()});
fromSel.addEventListener('change',()=>{S.from=fromSel.value;go()});
$('#swap').addEventListener('click',()=>{const f=S.from;S.from=S.to===lobby.id?'entrance':S.to;S.to=f==='entrance'?lobby.id:f;go()});

const CH=[['Nearest toilets','wc'],['Library','library'],['Canteen','food'],['Accounting','102'],['Dean’s offices','dean'],['Assembly hall','assembly-hall-3']];
$('#chips').innerHTML=CH.map((c,i)=>`<button type="button" data-i="${i}">${c[0]}</button>`).join('');
$('#chips').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const key=CH[b.dataset.i][1];
  const ids=byId[key]?[key]:R.filter(r=>r.type===key||(key==='dean'&&r.name.startsWith('Dean'))).map(r=>r.id);
  const a=nodeOf(S.from);let best=ids[0],bd=Infinity;
  for(const id of ids){if(nodeOf(id)===a)continue;const r=route(a,'c:'+id);if(r&&r.d<bd){bd=r.d;best=id}}
  S.to=best;go();
});
function focusStep(i){
  const st=S.steps[i];if(!st||!S.path)return;
  V.stop();walkBtn.textContent='Walk me there';V.focus(st.end);
  document.querySelectorAll('#steps li').forEach((li,j)=>li.classList.toggle('on',j===i));
}
$('#steps').addEventListener('click',e=>{const li=e.target.closest('li');if(li)focusStep(+li.dataset.i)});
$('#steps').addEventListener('keydown',e=>{if(e.key==='Enter'){const li=e.target.closest('li');if(li)focusStep(+li.dataset.i)}});
document.querySelectorAll('#floors button').forEach(b=>b.addEventListener('click',()=>{V.stop();walkBtn.textContent='Walk me there';setView(b.dataset.v==='all'?'all':+b.dataset.v,true)}));
$('#reset').addEventListener('click',()=>{V.stop();setView(S.view,true)});
walkBtn.addEventListener('click',()=>V.walk());

function switchMode(md){
  if(V)V.on(false);
  mode=md;V=md==='3d'?V3:V2;V.on(true);
  stage.classList.toggle('day',md==='3d');
  $('#mode').textContent=md==='3d'?'2D map':'3D view';
  $('#hint').textContent=md==='3d'?'Drag to rotate · scroll or pinch to zoom · tap any room to go there':'Tap any room to go there';
  walkBtn.textContent='Walk me there';
  V.route();V.view(true);
}
$('#mode').addEventListener('click',()=>{chose2D=mode==='3d';try{chose2D?localStorage.setItem('adti-view','2d'):localStorage.removeItem('adti-view')}catch(e){}switchMode(mode==='3d'?'2d':'3d')});

/* hash, e.g. #from-208-to-101 (what a QR code would open) */
function readHash(){
  const h=decodeURIComponent(location.hash.slice(1));let f=null,t=null,mm;
  if((mm=h.match(/^from-(.+?)-to-(.+)$/))){f=mm[1];t=mm[2]}
  else if((mm=h.match(/^from-(.+)$/)))f=mm[1];
  else if((mm=h.match(/^to-(.+)$/)))t=mm[1];
  let ch=false;
  if(f){if(f==='entrance'||f===lobby.id){S.from='entrance';ch=true}else if(byId[f]&&byId[f].type!=='stairs'){S.from=f;ch=true}}
  if(t&&byId[t]&&byId[t].type!=='stairs'){S.to=t;ch=true}
  return ch;
}
const routeHash=()=>`from-${S.from}-to-${S.to}`;
function writeHash(){try{if(location.hash.slice(1)!==routeHash())history.replaceState(null,'','#'+routeHash())}catch(e){}}

/* copy a link to the current route */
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

/* close the search list when tapping elsewhere */
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#res')&&e.target!==q&&res.innerHTML){res.innerHTML='';q.value=byId[S.to].label}});

addEventListener('hashchange',()=>{if(readHash())go()});

readHash();
/* loading screen: the 2D map is only shown if the 3D view can't load (or the visitor chose 2D) */
const loader=$('#loader'),lbar=$('#lbar');
const progress=p=>{lbar.style.width=p+'%'};
function hideLoader(){if(!loader||loader.classList.contains('out'))return;loader.classList.add('out');setTimeout(()=>loader.hidden=true,500)}
V=V2;
const want3D=hasGL()&&!chose2D;
if(!want3D){V2.on(true);hideLoader()}else V2.on(false);
go(false);

/* ---------- 3D view, loaded in the background ---------- */
window.ADTI={S,R,N,byId,FLOORS,W,D,stage,walkBtn,go,markStep,syncFloorButtons,esc,isDark,mode:()=>mode};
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
function fallback2D(msg){
  status.textContent=msg;status.hidden=false;
  if(mode!=='3d'){V2.on(true)}
  hideLoader();
}
async function boot3D(){
  if(!hasGL()){status.textContent='This device cannot show 3D, so the 2D map is shown.';status.hidden=false;return}
  progress(18);
  for(const u of THREE_SRC){if(window.THREE)break;try{await loadScript(u)}catch(e){}}
  if(!window.THREE){fallback2D('The 3D view could not load on this connection, so the 2D map is shown.');return}
  progress(55);
  for(const u of ['vendor/RoomEnvironment.js','https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/environments/RoomEnvironment.js']){if(window.THREE.RoomEnvironment)break;try{await loadScript(u)}catch(e){}}
  progress(70);
  try{await loadScript('js/scene3d.js?v=7')}catch(e){fallback2D('The 3D view could not load, so the 2D map is shown.');return}
  progress(85);
  await new Promise(r=>setTimeout(r,30));
  try{V3=window.ADTI_init3D(window.ADTI)}catch(e){console.error(e);fallback2D('3D view is not available on this device, so the 2D map is shown.');return}
  progress(100);
  status.hidden=true;$('#mode').hidden=false;
  if(!chose2D){switchMode('3d');requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(hideLoader,120)))}
}
boot3D();
setTimeout(()=>{if(mode!=='3d'&&!chose2D&&hasGL())fallback2D('The 3D view is taking a while to load, so the 2D map is shown for now.')},20000);
}
