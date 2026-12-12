/* ADTI room details editor: fills in data/campus.json one question at a time.
   Saves a draft on this device (localStorage) as you type; "Preview in navigator" shows the draft in index.html;
   "Finish and export" gives the campus.json file to upload to the repository. */
{
const $=s=>document.querySelector(s);
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
{const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Source+Serif+4:opsz,wght@8..60,600;8..60,700&display=swap';document.head.appendChild(l)}
const GEO=window.ADTI_GEO,{BLD,BLOCKS,TYPES,SIZE_NAMES}=GEO;
const KEY='adti-campus-draft',DONE_KEY='adti-editor-done',POS_KEY='adti-editor-pos';
const EDIT=BLOCKS.filter(b=>!b.closed);
const card=$('#card'),outline=$('#outline'),jump=$('#jump'),savedEl=$('#saved'),bar=$('#bar');
let D=null,Q=[],qi=0,done=new Set();
const store={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{localStorage.setItem(k,v);return true}catch(e){return false}},del:k=>{try{localStorage.removeItem(k)}catch(e){}}};
const clone=o=>JSON.parse(JSON.stringify(o));
const sideShort=(blk,side)=>(blk.sides[side]||'').split(' (')[0];
const blkTitle=blk=>blk.b==='eco'?'Economics · '+blk.label:BLD[blk.b].short+(blk.b==='cafe'?'':' building');

/* ---------- saving ---------- */
let saveT=null;
function save(now){
  clearTimeout(saveT);
  const go=()=>{const ok=store.set(KEY,JSON.stringify(D));const t=new Date();savedEl.textContent=ok?`Saved on this device · ${t.getHours()}:${String(t.getMinutes()).padStart(2,'0')}`:'Could not save on this device';};
  if(now)go();else saveT=setTimeout(go,300);
}
const saveDone=()=>store.set(DONE_KEY,JSON.stringify([...done]));

/* ---------- keep the data in step with the floors and fixed staircases ---------- */
function normalize(){
  D.blocks=D.blocks||{};
  for(const blk of EDIT){
    const B=D.blocks[blk.id]||(D.blocks[blk.id]={floors:1,levels:{}});
    B.levels=B.levels||{};
    if(blk.wing)B.floors=Math.min(B.floors,D.blocks.eS.floors);
    for(let f=1;f<=B.floors;f++){
      if(!B.levels[f]){
        const prev=B.levels[f-1];
        B.levels[f]=prev?clone(prev):{};
        const strip=L=>L.forEach(seg=>seg.forEach(r=>r.num=''));
        if(prev){if(blk.open)(B.levels[f].rooms||[]).forEach(r=>r.num='');else ['lo','hi'].forEach(s=>B.levels[f][s]&&strip(B.levels[f][s]))}
      }
      const L=B.levels[f];
      if(blk.open){L.rooms=L.rooms||[];continue}
      for(const side of ['lo','hi']){
        const {segs}=GEO.segments(blk,f,side,D);
        const cur=L[side]||[];
        if(cur.length===segs.length)continue;
        const all=cur.flat(),live=segs.map((s,i)=>s.a1-s.a0>.5?i:-1).filter(i=>i>=0),lists=segs.map(()=>[]);
        all.forEach((r,k)=>lists[live[Math.min(live.length-1,Math.floor(k*live.length/Math.max(1,all.length)))]].push(r));
        L[side]=lists;
      }
    }
  }
}
function buildQ(){
  Q=[{k:'floors'}];
  for(const blk of EDIT){const n=D.blocks[blk.id].floors;for(let f=1;f<=n;f++)for(const side of blk.open?['all']:['lo','hi'])Q.push({k:'side',blk,f,side,key:`${blk.id}:${f}:${side}`})}
  Q.push({k:'review'});
  if(qi>=Q.length)qi=Q.length-1;
}
const listsOf=(blk,f,side)=>{const L=D.blocks[blk.id].levels[f];return blk.open?[L.rooms]:L[side]};
const roomCount=(blk,f,side)=>listsOf(blk,f,side).reduce((s,l)=>s+l.filter(r=>r.n).length,0);

/* ---------- outline ---------- */
function renderOutline(){
  let h=`<button data-q="0" ${qi===0?'aria-current="step"':''}><span>Floors of each building</span><span class="dot ${done.has('floors')?'done':''}"></span></button>`;
  let opts=`<option value="0">Floors of each building</option>`,last=null;
  Q.forEach((q,i)=>{
    if(q.k!=='side')return;
    if(q.blk!==last){h+=`<h3>${esc(blkTitle(q.blk))}</h3>`;last=q.blk;opts+=`<optgroup label="${esc(blkTitle(q.blk))}">`}
    const lab=`Floor ${q.f}${q.side==='all'?'':' · '+sideShort(q.blk,q.side)}`;
    h+=`<button data-q="${i}" ${qi===i?'aria-current="step"':''}><span>${esc(lab)} <small>${roomCount(q.blk,q.f,q.side)} rooms</small></span><span class="dot ${done.has(q.key)?'done':''}"></span></button>`;
    opts+=`<option value="${i}">${esc(lab)}</option>`;
    const nx=Q[i+1];if(!nx||nx.blk!==q.blk)opts+='</optgroup>';
  });
  h+=`<h3>Finish</h3><button data-q="${Q.length-1}" ${qi===Q.length-1?'aria-current="step"':''}><span>Review and export</span></button>`;
  opts+=`<option value="${Q.length-1}">Review and export</option>`;
  outline.innerHTML=h;jump.innerHTML=opts;jump.value=qi;
  bar.style.width=Math.round(qi/(Q.length-1)*100)+'%';
}
outline.addEventListener('click',e=>{const b=e.target.closest('button[data-q]');if(b)goTo(+b.dataset.q)});
jump.addEventListener('change',()=>goTo(+jump.value));
function goTo(i){qi=Math.max(0,Math.min(Q.length-1,i));store.set(POS_KEY,String(qi));render();window.scrollTo({top:0,behavior:'smooth'})}
function next(){const q=Q[qi];if(q.k==='side')done.add(q.key);if(q.k==='floors')done.add('floors');saveDone();goTo(qi+1)}

/* ---------- the floor-plan diagram ---------- */
function plan(blk,f,side){
  const blocks=BLOCKS.filter(b=>b.b===blk.b&&!b.closed);
  let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;
  for(const b of blocks){const p=GEO.toXZ(b,b.a0,b.c0),q=GEO.toXZ(b,b.a1,b.c1);x0=Math.min(x0,p.x,q.x);x1=Math.max(x1,p.x,q.x);z0=Math.min(z0,p.z,q.z);z1=Math.max(z1,p.z,q.z)}
  const W=x1-x0,fs=Math.max(1.2,W/90),m=Math.max(6,W*.08);
  const rect=(b,a0,a1,c0,c1,cls,extra)=>{const p=GEO.toXZ(b,a0,c0),q=GEO.toXZ(b,a1,c1);return `<rect class="${cls}" x="${Math.min(p.x,q.x)}" y="${Math.min(p.z,q.z)}" width="${Math.abs(q.x-p.x)}" height="${Math.abs(q.z-p.z)}" ${extra||''}/>`};
  let h='';
  for(const b of blocks)if(b!==blk&&f<=D.blocks[b.id].floors)h+=rect(b,b.a0,b.a1,b.c0,b.c1,'blk');
  h+=rect(blk,blk.a0,blk.a1,blk.c0,blk.c1,'cur');
  const mid=(blk.c0+blk.c1)/2,cLo=mid-1.5,cHi=mid+1.5;
  if(!blk.open)h+=rect(blk,blk.a0,blk.a1,cLo,cHi,'cor');
  for(const sd of blk.open?['all']:['lo','hi']){
    const cA=sd==='all'?blk.c0:sd==='lo'?blk.c0:cHi,cB=sd==='all'?blk.c1:sd==='lo'?cLo:blk.c1;
    for(const t of GEO.tokens(blk,f,sd,D)){
      const cls=t.k==='stairs'?'st':t.k==='open'?'op':'rm'+(sd===side?' on':'');
      h+=rect(blk,t.a0,t.a1,cA,cB,cls);
      const len=t.a1-t.a0,c=GEO.toXZ(blk,(t.a0+t.a1)/2,(cA+cB)/2);
      const lab=t.k==='stairs'?'Stairs':t.k==='open'?(t.wing?'Wing':''):(t.num||'');
      if(lab&&len>fs*1.6)h+=`<text class="num" x="${c.x}" y="${c.z+fs*.35}" style="font-size:${fs}px">${esc(lab)}</text>`;
    }
    if(sd===side){
      h+=rect(blk,blk.a0-.6,blk.a1+.6,cA-.6,cB+.6,'band');
      const c=(cA+cB)/2,p=GEO.toXZ(blk,blk.a0-1,c),a=GEO.toXZ(blk,blk.a0-4.5,c),u=GEO.toXZ(blk,blk.a0-4.5,c-2),v=GEO.toXZ(blk,blk.a0-4.5,c+2);
      h+=`<polygon class="arr" points="${p.x},${p.z} ${u.x},${u.z} ${v.x},${v.z}"/>`;
      const lt=GEO.toXZ(blk,blk.a0-6,c);
      h+=`<text class="lbl" x="${lt.x}" y="${lt.z}" style="font-size:${fs*1.5}px" text-anchor="${blk.axis==='x'?'end':'middle'}" dominant-baseline="middle">Start</text>`;
    }
  }
  h+=`<text class="lbl" x="${x1+m-1}" y="${z0-m+fs*2}" style="font-size:${fs*1.3}px" text-anchor="end">Main gate this way →</text>`;
  return `<svg class="plan" viewBox="${x0-m} ${z0-m} ${W+2*m} ${z1-z0+2*m}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Floor plan of ${esc(blkTitle(blk))}, floor ${f}, with this side highlighted">${h}</svg>`;
}

/* ---------- question cards ---------- */
const ANCHOR_ICON={stairs:'<svg viewBox="0 0 24 24"><path d="M3 20h5v-5h5v-5h5V5h3"/></svg>',wing:'<svg viewBox="0 0 24 24"><path d="M4 12h16M14 6l6 6-6 6"/></svg>'};
const typeOpts=v=>Object.entries(TYPES).map(([k,l])=>`<option value="${k}"${k===v?' selected':''}>${esc(l)}</option>`).join('');
const sizeOpts=v=>Object.entries(SIZE_NAMES).map(([k,l])=>`<option value="${k}"${k===v?' selected':''}>${esc(l)}</option>`).join('');
function rowHTML(r,si,ri,n){
  return `<div class="row" data-s="${si}" data-r="${ri}">
    <span class="i">${ri+1}</span>
    <input class="num" value="${esc(r.num)}" placeholder="No. e.g. 214" aria-label="Room number" autocomplete="off">
    <input class="nm" value="${esc(r.n)}" placeholder="Name, e.g. Lecture room" aria-label="Room name" autocomplete="off">
    <select class="t" aria-label="Kind of room">${typeOpts(r.t)}</select>
    <select class="s" aria-label="Size">${sizeOpts(r.s||'S')}</select>
    <span class="tools"><button type="button" data-a="up" aria-label="Move up" ${ri===0?'disabled':''}>↑</button><button type="button" data-a="down" aria-label="Move down" ${ri===n-1?'disabled':''}>↓</button><button type="button" data-a="more" aria-label="Other names for search">…</button><button type="button" data-a="del" aria-label="Remove room">✕</button></span>
    <div class="al" ${r.al?'':'hidden'}><input class="aln" value="${esc(r.al)}" placeholder="Other names people search for (Uzbek, Russian), e.g. dekanat, kutubxona" aria-label="Search words"></div>
  </div>`;
}
function renderSide(q){
  const {blk,f,side}=q,lists=listsOf(blk,f,side),{segs,anchors}=blk.open?{segs:[{a0:blk.a0,a1:blk.a1}],anchors:[]}:GEO.segments(blk,f,side,D);
  const sideTxt=blk.open?'the rooms of the building':`the rooms on the <em>${esc(sideShort(blk,side))}</em>`;
  let h=`<div class="qnum">Question ${qi+1} of ${Q.length} · ${esc(blkTitle(blk))}</div>
    <h2>Floor ${f}: list ${sideTxt}</h2>
    <p class="help">Go along the ${esc(blk.sides[side])}, starting from ${esc(blk.start)}. Add every room in order, including toilets, offices and storage. ${blk.open?'':'Staircases'+(blk.id==='eS'?' and the places where the wings join':'')+' stay where they are; they are shown in grey between the lists.'} Pick a size so the rooms come out about the right width; the exact metres don't matter.</p>
    <div id="planBox">${plan(blk,f,side)}</div>`;
  segs.forEach((sg,si)=>{
    const len=sg.a1-sg.a0,list=lists[si]||(lists[si]=[]);
    if(len>.5){
      const prevA=anchors[si-1],nextA=anchors[si];
      const between=si===0&&!nextA?'':`<small>${prevA?'after '+esc(prevA.name.replace(' joins here','')):'from the start'} → ${nextA?'up to '+esc(nextA.name.replace(' joins here','')):'to the end'}</small>`;
      h+=`<div class="seg" data-s="${si}"><h3><span>${segs.filter(s=>s.a1-s.a0>.5).length>1?'Stretch '+(segs.slice(0,si+1).filter(s=>s.a1-s.a0>.5).length):'Rooms'}</span>${between}</h3>
        <div class="rows">${list.length?list.map((r,ri)=>rowHTML(r,si,ri,list.length)).join(''):'<div class="empty">No rooms here yet. An empty stretch is shown as open corridor space.</div>'}</div>
        <div class="addrow"><button class="btn" type="button" data-a="add" data-s="${si}">+ Add room</button><button class="btn ghost" type="button" data-a="addwc" data-s="${si}">+ Toilets</button>${f===1&&!blk.open&&!blk.wing?`<button class="btn ghost" type="button" data-a="addent" data-s="${si}">+ Entrance hall</button>`:''}</div></div>`;
    }
    const x=anchors[si];
    if(x)h+=`<div class="anchor">${ANCHOR_ICON[x.k]}${esc(x.name)}${x.k==='stairs'?' (fixed)':''}</div>`;
  });
  const others=[];for(let g=1;g<=D.blocks[blk.id].floors;g++)if(g!==f&&roomCount(blk,g,side))others.push(g);
  h+=`<div class="copybar">${others.map(g=>`<button class="btn ghost" type="button" data-a="copy" data-f="${g}">Copy from floor ${g}</button>`).join('')}<button class="btn ghost danger" type="button" data-a="clear">Clear this side</button></div>`;
  h+=navHTML();
  card.innerHTML=h;
}
function navHTML(){return `<div class="nav2"><button class="btn" type="button" data-a="back" ${qi===0?'disabled':''}>← Back</button><button class="btn pri" type="button" data-a="next">${qi===Q.length-2?'Review':'Next'} →</button></div>`}
function renderFloors(){
  let h=`<div class="qnum">Question 1 of ${Q.length}</div><h2>How many floors does each building have?</h2>
    <p class="help">Count the floors above ground, including the ground floor. Each floor gets its own questions next. When you add a floor, it starts as a copy of the floor below, with the room numbers left blank.</p><div class="floors">`;
  for(const blk of EDIT){
    const n=D.blocks[blk.id].floors,max=blk.wing?D.blocks.eS.floors:8;
    h+=`<div class="fl"><div><b>${esc(blkTitle(blk))}</b><small>${blk.wing?'joins the main block':esc(BLD[blk.b].uz)}</small></div><div class="step"><button type="button" data-a="dec" data-b="${blk.id}" aria-label="One floor fewer" ${n<=1?'disabled':''}>−</button><output>${n}</output><button type="button" data-a="inc" data-b="${blk.id}" aria-label="One more floor" ${n>=max?'disabled':''}>+</button></div></div>`;
  }
  h+=`</div><p class="help">The dormitory has no questions: it is shown from the outside only.</p>`+navHTML();
  card.innerHTML=h;
}
function issues(){
  const out=[],nums={};
  for(const blk of EDIT)for(let f=1;f<=D.blocks[blk.id].floors;f++)for(const side of blk.open?['all']:['lo','hi'])listsOf(blk,f,side).forEach(l=>l.forEach(r=>{
    if(!r.n)return;const k=(r.num||'').trim().toLowerCase();if(k)(nums[k]=nums[k]||[]).push({blk,f,side});
  }));
  for(const k in nums)if(nums[k].length>1){const a=nums[k][0];out.push({t:`Room number “${k}” is used ${nums[k].length} times.`,q:Q.findIndex(q=>q.key===`${a.blk.id}:${a.f}:${a.side}`)})}
  for(const id of ['ib','ir']){const blk=EDIT.find(b=>b.id===id);const has=['lo','hi'].some(s=>listsOf(blk,1,s).some(l=>l.some(r=>r.t==='entrance')));
    if(!has)out.push({t:`The ${BLD[blk.b].short} building has no entrance hall on floor 1, so routes can't enter it from outside.`,q:Q.findIndex(q=>q.key===`${id}:1:hi`)})}
  let unnum=0;for(const q of Q)if(q.k==='side')listsOf(q.blk,q.f,q.side).forEach(l=>l.forEach(r=>{if(r.n&&!r.num&&!['wc','entrance','service'].includes(r.t))unnum++}));
  if(unnum)out.push({t:`${unnum} rooms have no number yet. They still work, but people can't search for them by number.`,q:-1});
  return out;
}
function renderReview(){
  const per={};let total=0;
  for(const q of Q)if(q.k==='side'){const n=roomCount(q.blk,q.f,q.side);per[q.blk.b]=(per[q.blk.b]||0)+n;total+=n}
  const iss=issues(),json=JSON.stringify(D,null,1);
  card.innerHTML=`<div class="qnum">Last step</div><h2>Review and export</h2>
    <div class="stats"><div class="stat"><b>${total}</b><span>rooms in total</span></div>${Object.keys(per).map(b=>`<div class="stat"><b>${per[b]}</b><span>${esc(BLD[b].short)}</span></div>`).join('')}<div class="stat"><b>${done.size}/${Q.length-1}</b><span>questions answered</span></div></div>
    <h3>Things to check</h3>
    <ul class="issues">${iss.length?iss.map(i=>`<li class="w">${esc(i.t)} ${i.q>=0?`<button type="button" data-a="goto" data-q="${i.q}">Go there</button>`:''}</li>`).join(''):'<li class="ok">Nothing to fix. Every building has a way in and no room number is repeated.</li>'}</ul>
    <h3>Publish your rooms</h3>
    <ol class="how"><li>Download <b>campus.json</b> below.</li><li>On GitHub, open the repository <b>ClivEdudev/adtinavigator</b>, go into the <b>data</b> folder, choose <b>Add file → Upload files</b> and upload it so it replaces the old campus.json, then commit.</li><li>Netlify redeploys the site within a minute. You can also send the file to Claude to do it for you.</li></ol>
    <div class="copybar"><button class="btn pri" type="button" data-a="download">Download campus.json</button><button class="btn" type="button" data-a="copyjson">Copy JSON</button><label class="btn ghost">Load a campus.json<input type="file" accept=".json,application/json" data-a="import" hidden></label><button class="btn ghost danger" type="button" data-a="reset">Start again from the published rooms</button></div>
    <details><summary>Show the JSON</summary><textarea readonly aria-label="campus.json contents">${esc(json)}</textarea></details>`+navHTML();
}
function render(){
  const q=Q[qi];
  if(q.k==='floors')renderFloors();else if(q.k==='review')renderReview();else renderSide(q);
  renderOutline();
}
const refreshPlan=()=>{const q=Q[qi];if(q.k==='side'){const box=$('#planBox');if(box)box.innerHTML=plan(q.blk,q.f,q.side)}};

/* ---------- editing ---------- */
const newRoom=t=>({num:'',n:t==='wc'?'Toilets':t==='entrance'?'Entrance hall':'',t:t||'class',s:t==='entrance'?'S':'S',al:''});
card.addEventListener('input',e=>{
  const row=e.target.closest('.row');if(!row)return;
  const q=Q[qi],r=listsOf(q.blk,q.f,q.side)[+row.dataset.s][+row.dataset.r];
  if(e.target.classList.contains('num'))r.num=e.target.value;
  else if(e.target.classList.contains('nm'))r.n=e.target.value;
  else if(e.target.classList.contains('aln'))r.al=e.target.value;
  save();refreshPlan();
});
card.addEventListener('change',e=>{
  const row=e.target.closest('.row');
  if(row){const q=Q[qi],r=listsOf(q.blk,q.f,q.side)[+row.dataset.s][+row.dataset.r];
    if(e.target.classList.contains('t')){r.t=e.target.value;if(r.t==='wc'&&!r.n)r.n='Toilets';if(r.t==='entrance'&&!r.n)r.n='Entrance hall';row.querySelector('.nm').value=r.n}
    if(e.target.classList.contains('s'))r.s=e.target.value;
    save();refreshPlan();return}
  if(e.target.dataset.a==='import'){
    const file=e.target.files[0];if(!file)return;
    file.text().then(t=>{try{const d=JSON.parse(t);if(!d.blocks)throw new Error('no blocks');D=d;normalize();buildQ();save(true);goTo(0)}catch(err){alertBox('That file is not a campus.json from this editor.')}});
  }
});
card.addEventListener('keydown',e=>{
  if(e.key!=='Enter'||!e.target.classList.contains('nm'))return;
  e.preventDefault();
  const row=e.target.closest('.row'),q=Q[qi],si=+row.dataset.s,ri=+row.dataset.r,list=listsOf(q.blk,q.f,q.side)[si];
  list.splice(ri+1,0,newRoom('class'));save();renderSide(q);renderOutline();
  const nr=card.querySelector(`.row[data-s="${si}"][data-r="${ri+1}"] .num`);if(nr)nr.focus();
});
let resetArmed=false;
card.addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]');if(!b||b.tagName==='INPUT')return;
  const a=b.dataset.a,q=Q[qi];
  if(a==='next')return next();
  if(a==='back')return goTo(qi-1);
  if(a==='goto')return goTo(+b.dataset.q);
  if(a==='inc'||a==='dec'){D.blocks[b.dataset.b].floors+=a==='inc'?1:-1;normalize();buildQ();save();renderFloors();renderOutline();return}
  if(a==='download'){const blob=new Blob([JSON.stringify(D,null,1)],{type:'application/json'});const u=URL.createObjectURL(blob);const l=document.createElement('a');l.href=u;l.download='campus.json';document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),2000);b.textContent='Downloading campus.json…';setTimeout(()=>b.textContent='Download campus.json',2500);return}
  if(a==='copyjson'){try{await navigator.clipboard.writeText(JSON.stringify(D,null,1));b.textContent='Copied'}catch(err){b.textContent='Copy failed: use "Show the JSON"'}setTimeout(()=>b.textContent='Copy JSON',2500);return}
  if(a==='reset'){
    if(!resetArmed){resetArmed=true;b.textContent='Click again to discard your edits';setTimeout(()=>{resetArmed=false;b.textContent='Start again from the published rooms'},4000);return}
    store.del(KEY);store.del(DONE_KEY);done=new Set();D=await fetchPublished();normalize();buildQ();save(true);goTo(0);return;
  }
  if(q.k!=='side')return;
  const lists=listsOf(q.blk,q.f,q.side);
  if(a==='add'||a==='addwc'||a==='addent'){const list=lists[+b.dataset.s];list.push(newRoom(a==='addwc'?'wc':a==='addent'?'entrance':'class'));save();renderSide(q);renderOutline();const rows=card.querySelectorAll(`.row[data-s="${b.dataset.s}"]`);const last=rows[rows.length-1];if(last)last.querySelector(a==='add'?'.num':'.nm').focus();return}
  if(a==='copy'){
    const src=listsOf(q.blk,+b.dataset.f,q.side),cp=clone(src).map(l=>l.map(r=>Object.assign(r,{num:''})));
    if(q.blk.open)D.blocks[q.blk.id].levels[q.f].rooms=cp[0];else{D.blocks[q.blk.id].levels[q.f][q.side]=cp;normalize()}
    save();renderSide(q);renderOutline();return;
  }
  if(a==='clear'){if(q.blk.open)D.blocks[q.blk.id].levels[q.f].rooms=[];else D.blocks[q.blk.id].levels[q.f][q.side]=lists.map(()=>[]);save();renderSide(q);renderOutline();return}
  const row=b.closest('.row');if(!row)return;
  const list=lists[+row.dataset.s],ri=+row.dataset.r;
  if(a==='del')list.splice(ri,1);
  if(a==='up'&&ri>0)[list[ri-1],list[ri]]=[list[ri],list[ri-1]];
  if(a==='down'&&ri<list.length-1)[list[ri+1],list[ri]]=[list[ri],list[ri+1]];
  if(a==='more'){const al=row.querySelector('.al');al.hidden=!al.hidden;if(!al.hidden)al.querySelector('input').focus();return}
  save();renderSide(q);renderOutline();
});
function alertBox(msg){const p=document.createElement('p');p.className='help';p.style.color='var(--bad)';p.textContent=msg;card.prepend(p);setTimeout(()=>p.remove(),5000)}

/* preview the draft in the navigator */
$('#preview').addEventListener('click',()=>{save(true);store.set('adti-preview','1')});
$('#toReview').addEventListener('click',()=>goTo(Q.length-1));

async function fetchPublished(){const r=await fetch('data/campus.json?v=9',{cache:'no-cache'});if(!r.ok)throw new Error(r.status);return r.json()}
(async function start(){
  try{const d=store.get(KEY);if(d)D=JSON.parse(d)}catch(e){D=null}
  if(!D){try{D=await fetchPublished()}catch(e){card.innerHTML='<h2>The room data could not load</h2><p class="help">Open this page from the published site, where data/campus.json is next to it.</p>';return}}
  try{done=new Set(JSON.parse(store.get(DONE_KEY)||'[]'))}catch(e){done=new Set()}
  normalize();buildQ();
  qi=Math.min(Q.length-1,+(store.get(POS_KEY)||0)||0);
  savedEl.textContent=store.get(KEY)?'Draft saved on this device':'Starting from the published rooms';
  render();
})();
}
