'use strict';
// Mảnh HTML dùng chung, tìm kiếm
/* ===== Mảnh HTML dùng chung ===== */
const doiLink = id=>{const d=doi(id);return d?`<a href="#doi-${d.id}">${esc(d.ten)}</a>`:''};
const pbLink = id=>{const p=pb(id);return p?`<a href="#pb-${p.id}">${esc(p.ten)}</a>`:''};
const cbLink = id=>{const c=cb(id);return c?`<a href="#cb-${c.id}">${esc(c.ten)}</a>`:''};
const cdLink = id=>{const c=cd(id);return c?`<a href="#cd-${c.id}" title="${esc(c.ten)}">${esc(c.ma)}</a>`:''};
const SEP = '<span class="sep">›</span>';
const crumbCoCau = '<a href="#co-cau">Cơ cấu tổ chức</a>';
const TAG_OUT = '<span class="tag out" title="Cán bộ thuộc đội không phụ trách chuyên đề này">Cán bộ đội khác</span>';
const TAG_LEAD = '<span class="tag lead">Chủ trì</span>', TAG_CO = '<span class="tag co">Phối hợp</span>';
const NO_LEAD = '<span class="tag warn">Chưa có cán bộ chủ trì</span>';
const peopleInline = (ids,c)=>ids.map(id=>cbLink(id)+(c&&isOut(c,id)?' '+TAG_OUT:'')).join(', ');
const cvDoi = x=>isGone(x)?`${CV[x.cv]}, đã chuyển khỏi đơn vị`:`${CV[x.cv]}, ${esc(doi(x.doi).ten)}`;
const TAG_GONE = '<span class="tag gone">Đã chuyển khỏi đơn vị</span>';

/* Thuộc tính gọi một thao tác khi bấm, thay cho onclick viết trong HTML (CSP không cho chạy mã nội tuyến).
   act('editCb', 5) → data-act="editCb" data-args="[5]"; tên thao tác phải có trong ACTIONS (router.js). */
const act = (name, ...args)=>`data-act="${name}"`+(args.length?` data-args="${esc(JSON.stringify(args))}"`:'');

/* Nút thao tác của trang: in, xuất Excel và (quản trị) nhóm cập nhật.
   o.admin: [[nhãn, tênThaoTác, ...thamSố], …] */
function actions(o){
  o=o||{}; let h='<div class="actions">';
  const ad=isAdmin()?(o.admin||[]):[];
  if(ad.length===1) h+=`<button type="button" class="btn pri" ${act(...ad[0].slice(1))}>${ad[0][0]}</button>`;
  else if(ad.length>1) h+=`<details class="menu btn"><summary>Cập nhật</summary><div class="mlist">${ad.map(([t,...a])=>`<button type="button" ${act(...a)}>${t}</button>`).join('')}</div></details>`;
  if(o.excel) h+=`<button type="button" class="btn" ${act('exportList')}>Xuất Excel</button>`;
  if(o.print!==false) h+=`<button type="button" class="btn" ${act('print')}>In danh sách</button>`;
  return h+'</div>';
}
function pagehead(crumb, title, sub, act){
  return `${crumb?`<div class="crumb">${crumb}</div>`:''}<div class="pagehead"><div><h1>${title}</h1>${sub?`<div class="sub">${sub}</div>`:''}</div>${act||''}</div>`;
}

/* Dòng bảng chuyên đề dùng chung */
function cdRow(t, ctxDoi){
  const ld=leadsOf(t), co=cosOf(t);
  const role = ctxDoi ? `<td data-label="Vai trò của đội">${t.dois[0]===ctxDoi?TAG_LEAD:TAG_CO}</td>` : '';
  return `<tr data-href="cd-${t.id}" data-dois="${t.dois.join(',')}" data-nolead="${ld.length?0:1}">
    <td class="ma" data-label="Mã">${esc(t.ma)}</td>
    <td data-label="Chuyên đề" class="nolabel"><a href="#cd-${t.id}">${esc(t.ten)}</a>${t.lv?`<div class="line muted">Lĩnh vực: ${esc(t.lv)}</div>`:''}</td>${role}
    <td data-label="Đội phụ trách" class="nl"><div><span class="lbl" data-m="Đội chủ trì:">Chủ trì:</span> ${doiLink(t.dois[0])}</div>${t.dois.length>1?`<div class="line"><span class="lbl" data-m="Đội phối hợp:">Phối hợp:</span> ${t.dois.slice(1).map(doiLink).join(', ')}</div>`:''}</td>
    <td data-label="Cán bộ phụ trách" class="nl"><div><span class="lbl" data-m="Cán bộ chủ trì:">Chủ trì:</span> ${ld.length?peopleInline(ld,t):NO_LEAD}</div>${co.length?`<div class="line"><span class="lbl" data-m="Cán bộ phối hợp:">Phối hợp:</span> ${peopleInline(co,t)}</div>`:''}</td></tr>`;
}
const cdHead = ctxDoi=>`<thead><tr><th style="width:84px">Mã</th><th>Tên chuyên đề</th>${ctxDoi?'<th>Vai trò của đội</th>':''}<th>Đội phụ trách</th><th>Cán bộ phụ trách</th></tr></thead>`;
const cdTable = (list, ctxDoi, bodyId)=>`<div class="tw"><table class="rt">${cdHead(ctxDoi)}<tbody${bodyId?` id="${bodyId}"`:''}>${list.map(t=>cdRow(t,ctxDoi)).join('')||`<tr><td colspan="5" class="empty">Chưa có chuyên đề.</td></tr>`}</tbody></table></div>`;

/* ===== Tìm kiếm ===== */
function search(qs){
  const n=norm(qs.trim()); if(!n) return null;
  const hit=s=>norm(s).includes(n);
  return {
    cd: CD.filter(c=>hit(c.ten)||hit(c.ma)||hit(c.lv)).slice(0,8),
    cb: [...CB,...CBX.filter(isGone)].filter(c=>hit(c.ten)||norm(c.ma)===n||hit(c.ma)&&n.length>=3).slice(0,8),
    org: [...PB.filter(p=>hit(p.ten)||hit(p.vt)).map(p=>({k:'pb',x:p})), ...DOI.filter(d=>hit(d.ten)).map(d=>({k:'doi',x:d}))].slice(0,8)
  };
}
function resultsHtml(r){
  if(!r) return '';
  if(!r.cd.length&&!r.cb.length&&!r.org.length) return `<div class="rgroup"><div class="ritem muted">Không tìm thấy kết quả phù hợp. Vui lòng thử lại với từ khóa ngắn hơn.</div></div>`;
  let h='';
  if(r.cd.length) h+=`<div class="rgroup"><div class="gh">Chuyên đề</div>${r.cd.map(c=>{
    const l=leadsOf(c).map(id=>cb(id).ten).join(', ')||'chưa có';
    return `<a class="ritem" href="#cd-${c.id}"><div class="t">${esc(c.ma)} · ${esc(c.ten)}</div><div class="d">Đội chủ trì: ${esc(doi(c.dois[0]).ten)} · Cán bộ chủ trì: ${esc(l)}</div></a>`}).join('')}</div>`;
  if(r.cb.length) h+=`<div class="rgroup"><div class="gh">Cán bộ</div>${r.cb.map(c=>`<a class="ritem" href="#cb-${c.id}"><div class="t">${esc(c.ten)} <span class="mcb">${esc(c.ma)}</span>${isGone(c)?' '+TAG_GONE:''}</div><div class="d">${isGone(c)?`${CV[c.cv]} · chuyển đi ngày ${dmy((lastOut(c.id)||{}).ngay)}`:`${cvDoi(c)} · ${cdOfCb(c.id).length} chuyên đề`}</div></a>`).join('')}</div>`;
  if(r.org.length) h+=`<div class="rgroup"><div class="gh">Phòng, đội</div>${r.org.map(o=>o.k==='pb'
    ?`<a class="ritem" href="#pb-${o.x.id}"><div class="t">${esc(o.x.ten)}</div><div class="d">${doiOfPb(o.x.id).length} đội · ${cdOfPb(o.x.id).length} chuyên đề</div></a>`
    :`<a class="ritem" href="#doi-${o.x.id}"><div class="t">${esc(o.x.ten)}</div><div class="d">${esc(pb(o.x.pb).ten)} · ${cbOfDoi(o.x.id).length} cán bộ · ${cdOfDoi(o.x.id).length} chuyên đề</div></a>`).join('')}</div>`;
  return h;
}
function bindSearch(input, box){
  let hl=-1;
  const items=()=>[...box.querySelectorAll('a.ritem')];
  const mark=()=>items().forEach((a,i)=>a.classList.toggle('hl',i===hl));
  input.addEventListener('input',()=>{const r=search(input.value);box.hidden=!r;box.innerHTML=resultsHtml(r);hl=-1});
  input.addEventListener('keydown',e=>{
    const it=items(); if(!it.length) return;
    if(e.key==='ArrowDown'){e.preventDefault();hl=Math.min(it.length-1,hl+1);mark();it[hl].scrollIntoView({block:'nearest'})}
    else if(e.key==='ArrowUp'){e.preventDefault();hl=Math.max(0,hl-1);mark();it[hl].scrollIntoView({block:'nearest'})}
    else if(e.key==='Enter'){e.preventDefault();location.hash=it[Math.max(0,hl)].getAttribute('href').slice(1)}
  });
}
