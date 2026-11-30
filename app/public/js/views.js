'use strict';
// Các trang: V[tên trang](tham số) trả về HTML
/* ===== Các trang ===== */
const V = {};
const notFound = ()=>`<div class="panel" style="max-width:560px;margin:32px auto;text-align:center"><h2>Không tìm thấy nội dung</h2><p class="muted">Mục này không tồn tại hoặc đã bị xóa.</p><a class="btn" href="#tong-quan">Về trang chủ</a></div>`;
const noData = ()=>`<div class="panel" style="max-width:640px;margin:32px auto;text-align:center"><h2>Hệ thống chưa có dữ liệu</h2>${isAdmin()
  ?`<p class="muted">Vui lòng nhập cơ cấu tổ chức, danh sách cán bộ và chuyên đề từ file Excel theo mẫu.</p><div class="row" style="justify-content:center"><button type="button" class="btn" ${act('exportTemplate')}>Tải file mẫu</button><a class="btn pri" href="#nhap-du-lieu">Nhập dữ liệu</a></div>`
  :`<p class="muted">Dữ liệu đang được cập nhật. Vui lòng quay lại sau.</p>`}</div>`;
const SEARCH_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

V['tong-quan'] = ()=>{
  if(!PB.length) return noData();
  const nl=noLead(), idle=idleCb();
  return `
  <section class="hero">
    <h1>Tra cứu phân công chuyên đề</h1>
    <p>Nhập tên hoặc mã chuyên đề, tên hoặc mã cán bộ, tên đội hoặc phòng. Hỗ trợ tìm kiếm không dấu.</p>
    <div class="search">${SEARCH_ICON}
      <input id="bigq" type="search" placeholder="Ví dụ: đất đai, CĐ-12, Nguyễn Văn Hùng…" autocomplete="off" aria-label="Tìm kiếm"></div>
    <div class="panel results" id="bigres" hidden></div>
  </section>
  <section><div class="grid g4">
    <a class="panel stat" href="#co-cau"><b>${PB.length}</b><span>Phòng</span></a>
    <a class="panel stat" href="#co-cau"><b>${DOI.length}</b><span>Đội</span></a>
    <a class="panel stat" href="#co-cau"><b>${CB.length}</b><span>Cán bộ</span></a>
    <a class="panel stat" href="#chuyen-de"><b>${CD.length}</b><span>Chuyên đề</span></a>
  </div></section>
  ${isAdmin()&&(nl.length||idle.length)?`<section class="notice attn"><b>Cần lưu ý</b><div class="attn-cols">
    ${nl.length?`<div><b>${nl.length} chuyên đề chưa có cán bộ chủ trì</b><ul>
      ${nl.slice(0,8).map(c=>`<li><a href="#cd-${c.id}">${esc(c.ma)} · ${esc(c.ten)}</a></li>`).join('')}</ul>${nl.length>8?`<a href="#chuyen-de?chua-chu-tri">Xem tất cả</a>`:''}</div>`:''}
    ${idle.length?`<div><b>${idle.length} cán bộ chưa được phân công chuyên đề</b><ul>
      ${idle.slice(0,8).map(c=>`<li>${cbLink(c.id)} <span class="muted sm">${esc(c.ma)} · ${esc(noiName(c))}</span> <button type="button" class="lnk" ${act('assignCb',c.id)}>Phân công</button></li>`).join('')}</ul>
      ${idle.length>8?`<a href="#so-do">Xem tất cả trên sơ đồ tổ chức</a>`:''}</div>`:''}</div></section>`:''}
  <section><div class="row between" style="margin-bottom:12px"><h2 style="margin:0">Danh sách phòng</h2><div class="actions"><a href="#so-do">Xem sơ đồ tổ chức</a><a href="#co-cau">Xem cơ cấu tổ chức</a>${isAdmin()?`<button type="button" class="btn" ${act('editPb',0)}>Thêm phòng</button>`:''}</div></div>
  <div class="grid g3">${PB.map(p=>`<a class="panel pbcard" href="#pb-${p.id}">
      <span class="t">${esc(p.ten)}</span>
      ${headsAt('p'+p.id).length?`<span class="sm">${headsAt('p'+p.id).map(k=>`${esc(chdName(k))}: ${esc(cb(k.cb).ten)}`).join(' · ')}</span>`:''}
      <ul>${doiOfPb(p.id).map(d=>`<li>${esc(d.ten)}</li>`).join('')}${cbOfPb(p.id).length?`<li>Cán bộ trực thuộc phòng (${cbOfPb(p.id).length})</li>`:''}${!doiOfPb(p.id).length&&!cbOfPb(p.id).length?'<li class="muted">Chưa có đội</li>':''}</ul>
      <span class="nums">${doiOfPb(p.id).length} đội · ${memberCount(p.id)} cán bộ · ${cdOfPb(p.id).length} chuyên đề</span>
    </a>`).join('')}</div></section>`;
};

V['cd'] = id=>{
  const c=cd(id); if(!c) return notFound();
  const ld=leadsOf(c), co=cosOf(c);
  lastList=[c.id]; lastName=slug(c.ma);
  const unitLine=k=>{const h=headsAt(k).map(x=>`${esc(chdName(x))}: ${esc(cb(x.cb).ten)}`);
    return `<div>${uLink(k)} <span class="muted sm">(${k[0]==='d'?esc(pb(uPb(k)).ten):'cấp phòng'}${h.length?'; '+h.join(', '):''})</span></div>`};
  const pLine=id=>{const x=cb(id);return `<div class="p">${cbLink(id)} <span class="muted">— ${cvDoi(x)}</span>${isOut(c,id)?' '+TAG_OUT:''}</div>`};
  const pbs=[...new Set(c.dv.map(uPb))];
  return pagehead(`<a href="#chuyen-de">Chuyên đề</a>${SEP}<span>${esc(c.ma)}</span>`, esc(c.ten), `Mã chuyên đề: <b>${esc(c.ma)}</b>${c.lv?` · Lĩnh vực: ${esc(c.lv)}`:''}`,
    actions({admin:[['Sửa chuyên đề','editCd',c.id]], excel:1}))+`
  <div class="tw" style="max-width:920px"><table class="kv"><tbody>
    <tr><th>Mã chuyên đề</th><td class="ma">${esc(c.ma)}</td></tr>
    <tr><th>Tên chuyên đề</th><td>${esc(c.ten)}</td></tr>
    <tr><th>Lĩnh vực</th><td>${c.lv?esc(c.lv):'<span class="muted">Chưa xác định</span>'}</td></tr>
    <tr><th>Thuộc phòng</th><td>${pbs.map(pbLink).join(', ')}</td></tr>
    <tr><th>Đơn vị chủ trì</th><td>${unitLine(c.dv[0])}</td></tr>
    <tr><th>Đơn vị phối hợp</th><td>${c.dv.length>1?c.dv.slice(1).map(unitLine).join(''):'<span class="muted">Không có</span>'}</td></tr>
    <tr><th>Cán bộ chủ trì</th><td>${ld.length?`<div class="plist">${ld.map(pLine).join('')}</div>`:NO_LEAD}</td></tr>
    <tr><th>Cán bộ phối hợp</th><td>${co.length?`<div class="plist">${co.map(pLine).join('')}</div>`:'<span class="muted">Không có</span>'}</td></tr>
    <tr><th>Ghi chú</th><td style="white-space:pre-wrap">${c.mota?esc(c.mota):'<span class="muted">Không có</span>'}</td></tr>
  </tbody></table></div>
  ${(()=>{const h=lsOfCd(c.id);return h.length?`<section><details class="xm"><summary>Cán bộ từng phụ trách (${h.length})</summary><div class="xbody" style="margin-top:10px">${lsTable(h,{who:1})}</div></details></section>`:''})()}`;
};

/* Lịch sử phân công: các lượt phụ trách chuyên đề đã kết thúc */
const lsWhen = x=>`${x.tu?dmy(x.tu):'<span class="muted" title="Phân công có từ trước khi hệ thống ghi ngày bắt đầu">không rõ</span>'} – ${dmy(x.den)}`;
function lsTable(list, o){
  o=o||{};
  return `<div class="tw"><table class="rt ls"><thead><tr>${o.who?'<th>Cán bộ</th>':'<th>Chuyên đề</th>'}<th>Vai trò</th><th style="width:210px">Thời gian phụ trách</th><th>Lý do kết thúc</th></tr></thead><tbody>
    ${list.map(x=>`<tr>${o.who?`<td data-label="Cán bộ">${cbLink(x.cb)} <span class="mcb">${esc((cb(x.cb)||{}).ma)}</span></td>`
      :`<td data-label="Chuyên đề">${x.cd&&cd(x.cd)?`<a href="#cd-${x.cd}">${esc(cd(x.cd).ma)} · ${esc(cd(x.cd).ten)}</a>`:`${esc(x.ma)} · ${esc(x.ten)} <span class="muted sm">(đã xóa)</span>`}</td>`}
      <td data-label="Vai trò">${x.vt==='c'?TAG_LEAD:TAG_CO}</td><td class="d" data-label="Thời gian">${lsWhen(x)}</td>
      <td data-label="Lý do kết thúc">${esc(x.lyDo)||'<span class="muted">—</span>'}</td></tr>`).join('')}
  </tbody></table></div>`;
}
const lsSection = id=>{const h=lsOfCb(id);return h.length?`<section><h2>Đã từng phụ trách ${h.length} lượt chuyên đề</h2>${lsTable(h)}</section>`:''};

/* Quá trình công tác */
const QT_LABEL = {khoi_tao:'Bắt đầu theo dõi', tiep_nhan:'Tiếp nhận', dieu_chuyen:'Điều chuyển', chuc_vu:'Thay đổi chức vụ', chuyen_di:'Chuyển khỏi đơn vị',
  bo_nhiem:'Giao chức danh', thoi_chuc_danh:'Thôi chức danh'};
// vị trí trong quá trình công tác: đội (kèm phòng), hoặc phòng (cán bộ trực thuộc phòng)
const placeHtml = p=>p.ten?`${p.doi&&doi(p.doi)?doiLink(p.doi):esc(p.ten)}${p.pb?` <span class="muted sm">(${esc(p.pb)})</span>`:''}`
  :p.pb?`${p.pid&&pb(p.pid)?pbLink(p.pid):esc(p.pb)}`:'<span class="muted">—</span>';
function qtContent(q){
  const A='<span class="arrow">→</span>', tu=cvT(q.tu.cv), den=cvT(q.den.cv);
  switch(q.loai){
    case 'khoi_tao': return `${den?esc(den)+', ':''}${placeHtml(q.den)}`;
    case 'tiep_nhan': return `Vào ${placeHtml(q.den)}${den?', '+esc(den):''}`;
    case 'dieu_chuyen': return `${placeHtml(q.tu)} ${A} ${placeHtml(q.den)}${tu!==den?`<div class="line">Chức vụ: ${esc(tu||'Cán bộ')} ${A} ${esc(den||'Cán bộ')}</div>`:''}`;
    case 'chuc_vu': return `${esc(tu||'Cán bộ')} ${A} ${esc(den||'Cán bộ')} <span class="muted sm">(${esc(q.den.ten||q.den.pb)})</span>`;
    case 'chuyen_di': return `Rời ${placeHtml(q.tu)}${tu?`<div class="line">Chức danh khi chuyển: ${esc(tu)}</div>`:''}${q.lyDo?`<div class="line">Lý do: ${esc(q.lyDo)}</div>`:''}`;
    case 'bo_nhiem': return `${esc(den)} ${placeHtml(q.den)}`;
    case 'thoi_chuc_danh': return `${esc(tu)} ${placeHtml(q.tu)}`;
  }
  return '';
}
function qtTable(list, o){
  o=o||{};
  if(!list.length) return '<p class="empty">Chưa có thông tin.</p>';
  const adm=isAdmin()&&!o.noEdit;
  return `<div class="tw"><table class="rt qt"><thead><tr><th style="width:120px">Ngày hiệu lực</th>${o.who?'<th>Cán bộ</th>':''}<th>Nội dung</th><th>Số quyết định</th><th>Ghi chú</th>${adm?'<th class="noprint"></th>':''}</tr></thead><tbody>
    ${list.map(q=>`<tr><td class="d" data-label="Ngày hiệu lực">${q.ngay?dmy(q.ngay):`<span class="muted" title="Ghi nhận lúc ${esc(fmtTime(q.luc))}">—</span>`}</td>
      ${o.who?`<td data-label="Cán bộ">${cbLink(q.cb)} <span class="mcb">${esc((cb(q.cb)||{}).ma)}</span></td>`:''}
      <td data-label="${esc(QT_LABEL[q.loai])}"><b>${esc(QT_LABEL[q.loai])}</b><div class="line">${qtContent(q)}</div></td>
      <td data-label="Số quyết định">${esc(q.qd)||'<span class="muted">—</span>'}</td>
      <td data-label="Ghi chú" style="white-space:pre-wrap">${esc(q.gc)||'<span class="muted">—</span>'}</td>
      ${adm?`<td class="noprint"><button type="button" class="lnk" ${act('editQt',q.id)}>Sửa</button></td>`:''}</tr>`).join('')}
  </tbody></table></div>`;
}

V['cb'] = id=>{
  const c=cb(id); if(!c) return notFound();
  if(isGone(c)) return goneCbView(c);
  const key=unitOf(c), p=pb(c.pb), list=cdOfCb(c.id).sort((a,b)=>(roleIn(a,c.id)===roleIn(b,c.id))?a.ma.localeCompare(b.ma,'vi',{numeric:true}):roleIn(a,c.id)==='c'?-1:1);
  const nLead=list.filter(x=>roleIn(x,c.id)==='c').length;
  lastList=list.map(x=>x.id); lastName='chuyen-de-'+slug(c.ten);
  const mates=(c.doi?cbOfDoi(c.doi):cbOfPb(c.pb)).filter(x=>x.id!==c.id), roles=knOf(c.id);
  return pagehead(`${crumbCoCau}${SEP}${pbLink(c.pb)}${c.doi?SEP+doiLink(c.doi):''}`, esc(c.ten),
    `Mã cán bộ: <b>${esc(c.ma)}</b> · ${esc(cvOf(c))} · ${c.doi?`${esc(doi(c.doi).ten)} · ${esc(p.ten)}`:`${esc(p.ten)} (trực thuộc phòng)`}`,
    actions({admin:[['Sửa thông tin cán bộ','editCb',c.id],['Phân công chuyên đề','assignCb',c.id],['Điều chuyển','moveCb',c.id],['Giao chức danh, kiêm nhiệm','giaoCd',c.id],['Chuyển khỏi đơn vị','leaveCb',c.id]], excel:1}))+`
  ${roles.length?`<section><h2>Chức danh đang giữ</h2><div class="tw"><table class="rt"><thead><tr><th>Chức danh</th><th>Đơn vị</th><th style="width:130px">Từ ngày</th>${isAdmin()?'<th class="noprint"></th>':''}</tr></thead><tbody>
    ${roles.map(k=>`<tr><td data-label="Chức danh"><b>${esc(chdName(k))}</b>${k.dv!==key?' <span class="tag">Kiêm nhiệm</span>':''}</td><td data-label="Đơn vị">${uLink(k.dv)}${k.dv[0]==='d'?` <span class="muted sm">(${esc(pb(uPb(k.dv)).ten)})</span>`:''}</td>
      <td class="d" data-label="Từ ngày">${k.tu?dmy(k.tu):'<span class="muted" title="Có từ trước khi hệ thống ghi ngày">không rõ</span>'}</td>${isAdmin()?`<td class="noprint"><button type="button" class="lnk" ${act('thoiCd',k.id)}>Thôi chức danh</button></td>`:''}</tr>`).join('')}
  </tbody></table></div></section>`:''}
  <section><h2>Được phân công ${list.length} chuyên đề <span class="muted" style="font-weight:400;font-size:16px">(chủ trì ${nLead}, phối hợp ${list.length-nLead})</span></h2>
  ${list.length?`<div class="tw"><table class="rt"><thead><tr><th style="width:84px">Mã</th><th>Tên chuyên đề</th><th>Vai trò</th><th>Đơn vị phụ trách</th><th>Cán bộ cùng phụ trách</th></tr></thead><tbody>
    ${list.map(x=>`<tr data-href="cd-${x.id}"><td class="ma" data-label="Mã">${esc(x.ma)}</td><td class="nolabel" data-label="Chuyên đề"><a href="#cd-${x.id}">${esc(x.ten)}</a></td>
      <td data-label="Vai trò">${roleIn(x,c.id)==='c'?TAG_LEAD:TAG_CO}${pcSince(x,c.id)?`<div class="muted sm">từ ${dmy(pcSince(x,c.id))}</div>`:''}</td>
      <td data-label="Đơn vị phụ trách"><div><span class="lbl">Chủ trì:</span> ${uLink(x.dv[0])}</div>${x.dv.length>1?`<div class="line"><span class="lbl">Phối hợp:</span> ${x.dv.slice(1).map(uLink).join(', ')}</div>`:''}</td>
      <td data-label="Cùng phụ trách">${x.pc.filter(p=>p.cb!==c.id).map(p=>cbLink(p.cb)).join(', ')||'<span class="muted">Không có</span>'}</td></tr>`).join('')}
  </tbody></table></div>`:`<p class="empty">Cán bộ chưa được phân công chuyên đề nào.${isAdmin()?` <button type="button" class="lnk" ${act('assignCb',c.id)}>Phân công ngay</button>`:''}</p>`}
  </section>
  ${lsSection(c.id)}
  <section><h2>Quá trình công tác</h2>${qtTable(qtOf(c.id))}</section>
  <section class="noprint"><h2>${c.doi?'Cán bộ cùng đội':'Cán bộ cùng trực thuộc phòng'}</h2>${mates.length?memberTable(mates):'<p class="empty">Không có.</p>'}</section>`;
};
function goneCbView(c){
  const q=lastOut(c.id);
  lastList=[]; lastName='can-bo-'+slug(c.ten);
  return pagehead(`${crumbCoCau}${SEP}<a href="#co-cau" ${act('openGone')}>Cán bộ đã chuyển khỏi đơn vị</a>`, `${esc(c.ten)} ${TAG_GONE}`,
    `Mã cán bộ: <b>${esc(c.ma)}</b>${q?` · Trước khi chuyển: ${esc(q.tu.ten||q.tu.pb||'')}${cvT(q.tu.cv)?` (${esc(cvT(q.tu.cv))})`:''} · Chuyển đi ngày ${dmy(q.ngay)}${q.lyDo?` (${esc(q.lyDo)})`:''}`:''}`,
    actions({admin:[['Sửa thông tin cán bộ','editCb',c.id],['Tiếp nhận trở lại','moveCb',c.id]]}))+`
  ${lsSection(c.id)}
  <section><h2>Quá trình công tác</h2>${qtTable(qtOf(c.id))}</section>`;
}
// ctx.topics: chỉ đếm các chuyên đề này; ctx.showDoi: thêm cột nơi công tác; ctx.at: chức vụ tính tại đơn vị này (mặc định: nơi công tác)
function memberTable(list, ctx){
  ctx=ctx||{};
  return `<div class="tw"><table class="rt"><thead><tr><th style="width:110px">Mã cán bộ</th><th>Họ và tên</th><th>Chức vụ</th>${ctx.showDoi?'<th>Nơi công tác</th>':''}<th class="num">Chủ trì</th><th class="num">Phối hợp</th></tr></thead><tbody>
    ${list.map(m=>{const ts=ctx.topics||cdOfCb(m.id);const nc=ts.filter(t=>roleIn(t,m.id)==='c').length,np=ts.filter(t=>roleIn(t,m.id)==='p').length;
      const cv=rolesAt(m.id,ctx.at||unitOf(m)).join(', ')||'Cán bộ', kn=kiemOf(m);
      return `<tr data-href="cb-${m.id}"><td class="mcb" data-label="Mã cán bộ">${esc(m.ma)}</td><td class="nolabel" data-label="Họ và tên">${cbLink(m.id)}</td><td data-label="Chức vụ">${esc(cv)}${kn&&!ctx.at?`<div class="muted sm">Kiêm: ${esc(kn)}</div>`:''}</td>${ctx.showDoi?`<td data-label="Nơi công tác">${uLink(unitOf(m))}</td>`:''}<td class="num" data-label="Chủ trì">${nc}</td><td class="num" data-label="Phối hợp">${np}</td></tr>`}).join('')}
  </tbody></table></div>`;
}
/* Lãnh đạo, người phụ trách một đơn vị (kể cả người kiêm nhiệm từ đơn vị khác) */
function leadTable(key){
  const list=knAt(key);
  if(!list.length) return `<p class="empty">Chưa giao chức danh nào.${isAdmin()?` <button type="button" class="lnk" ${act('giaoCd',0,key)}>Giao chức danh</button>`:''}</p>`;
  return `<div class="tw"><table class="rt"><thead><tr><th>Chức danh</th><th>Họ và tên</th><th>Nơi công tác</th><th style="width:130px">Từ ngày</th>${isAdmin()?'<th class="noprint"></th>':''}</tr></thead><tbody>
    ${list.map(k=>{const x=cb(k.cb);return `<tr data-href="cb-${x.id}"><td data-label="Chức danh"><b>${esc(chdName(k))}</b></td><td class="nolabel" data-label="Họ và tên">${cbLink(x.id)} <span class="mcb">${esc(x.ma)}</span></td>
      <td data-label="Nơi công tác">${unitOf(x)===key?'<span class="muted">Tại đơn vị</span>':`${uLink(unitOf(x))} <span class="tag">Kiêm nhiệm</span>`}</td>
      <td class="d" data-label="Từ ngày">${k.tu?dmy(k.tu):'<span class="muted">không rõ</span>'}</td>${isAdmin()?`<td class="noprint"><button type="button" class="lnk" ${act('thoiCd',k.id)}>Thôi chức danh</button></td>`:''}</tr>`}).join('')}
  </tbody></table></div>`;
}
const headsText = key=>headsAt(key).map(k=>`${esc(chdName(k))}: ${cbLink(k.cb)}`).join(' · ');

V['doi'] = id=>{
  const d=doi(id); if(!d) return notFound();
  const key='d'+d.id, mem=cbOfDoi(d.id), topics=cdOfDoi(d.id).sort((a,b)=>(a.dv[0]===key?0:1)-(b.dv[0]===key?0:1));
  const outIds=[...new Set(topics.flatMap(t=>t.pc.map(p=>p.cb)))].filter(x=>cb(x).doi!==d.id);
  const rows=[...mem,...outIds.map(cb)];
  const nChu=topics.filter(x=>x.dv[0]===key).length, hd=headsText(key);
  lastList=topics.map(t=>t.id); lastName='chuyen-de-'+slug(d.ten);
  return pagehead(`${crumbCoCau}${SEP}${pbLink(d.pb)}`, esc(d.ten), `${hd?hd+' · ':''}${mem.length} cán bộ · ${topics.length} chuyên đề (chủ trì ${nChu}, phối hợp ${topics.length-nChu})`,
    actions({admin:[['Sửa thông tin đội','editDoi',d.id],['Thêm cán bộ vào đội','editCb',0,key],['Giao chức danh trong đội','giaoCd',0,key],['Thêm chuyên đề cho đội','editCd',0,key]], excel:1}))+`
  <section><h2>Lãnh đạo, phụ trách đội</h2>${leadTable(key)}</section>
  <section><h2>Chuyên đề của đội</h2>${cdTable(topics, key)}</section>
  <section><h2>Cán bộ của đội</h2>${mem.length?memberTable(mem,{topics,at:key}):'<p class="empty">Đội chưa có cán bộ.</p>'}</section>
  ${outIds.length?`<section><h2>Cán bộ đội khác tham gia</h2>${memberTable(outIds.map(cb),{topics,showDoi:1})}</section>`:''}
  ${(()=>{const mv=QT.filter(q=>q.loai!=='khoi_tao'&&(q.tu.doi===d.id||q.den.doi===d.id)).sort((a,b)=>(b.ngay||'').localeCompare(a.ngay||'')||b.id-a.id);
    return mv.length?`<section><details class="xm"><summary>Biến động cán bộ của đội (${mv.length})</summary><div class="xbody" style="margin-top:10px">${qtTable(mv,{who:1,noEdit:1})}</div></details></section>`:''})()}
  ${topics.length&&rows.length?`<section><details class="xm"><summary>Xem dạng bảng chéo (cán bộ × chuyên đề)</summary><div class="xbody" style="margin-top:10px">
    <div class="tw"><table class="matrix"><thead><tr><th>Cán bộ</th>${topics.map(t=>`<th class="c">${cdLink(t.id)}</th>`).join('')}<th class="num">Số chuyên đề</th></tr></thead><tbody>
    ${rows.map(p=>`<tr><td style="white-space:nowrap">${cbLink(p.id)} ${p.doi!==d.id?TAG_OUT:`<span class="muted sm">${esc(rolesAt(p.id,key).join(', ')||'Cán bộ')}</span>`}</td>
      ${topics.map(t=>{const r=roleIn(t,p.id);return `<td class="c">${r==='c'?'<span class="mk c" title="Chủ trì">C</span>':r==='p'?'<span class="mk p" title="Phối hợp">P</span>':''}</td>`}).join('')}
      <td class="num">${topics.filter(t=>roleIn(t,p.id)).length}</td></tr>`).join('')}
    </tbody></table></div>
    <p class="sm muted" style="margin:8px 0 0"><b>C</b>: Chủ trì · <b>P</b>: Phối hợp</p>
    <div class="keys">${topics.map(t=>`<div><b>${esc(t.ma)}</b>: ${esc(t.ten)}</div>`).join('')}</div></div></details></section>`:''}`;
};

V['pb'] = id=>{
  const p=pb(id); if(!p) return notFound();
  const key='p'+p.id, ds=doiOfPb(p.id), topics=cdOfPb(p.id), own=cbOfPb(p.id), nDirect=topics.filter(t=>t.dv.includes(key)).length, hd=headsText(key);
  lastList=topics.map(t=>t.id); lastName='chuyen-de-'+slug(p.ten);
  return pagehead(crumbCoCau, esc(p.ten)+(p.vt?` <span class="muted" style="font-weight:400">(${esc(p.vt)})</span>`:''), `${hd?hd+' · ':''}${ds.length} đội · ${memberCount(p.id)} cán bộ · ${topics.length} chuyên đề`,
    actions({admin:[['Sửa thông tin phòng','editPb',p.id],['Giao chức danh của phòng','giaoCd',0,key],['Thêm cán bộ trực thuộc phòng','editCb',0,key],['Thêm đội','editDoi',0,p.id],['Thêm chuyên đề của phòng','editCd',0,key]], excel:1}))+`
  <section><h2>Lãnh đạo, phụ trách phòng</h2>${leadTable(key)}</section>
  <section><h2>Các đội thuộc phòng</h2>${ds.length?`<div class="tw"><table class="rt"><thead><tr><th>Tên đội</th><th>Lãnh đạo đội</th><th class="num">Số cán bộ</th><th class="num">Số chuyên đề</th></tr></thead><tbody>
    ${ds.map(d=>{const h=headsAt('d'+d.id);return `<tr data-href="doi-${d.id}"><td class="nolabel" data-label="Đội">${doiLink(d.id)}</td><td data-label="Lãnh đạo đội">${h.length?h.map(k=>`${cbLink(k.cb)} <span class="muted sm">${esc(chdName(k))}</span>`).join(', '):'<span class="muted">Chưa có</span>'}</td><td class="num" data-label="Số cán bộ">${cbOfDoi(d.id).length}</td><td class="num" data-label="Số chuyên đề">${cdOfDoi(d.id).length}</td></tr>`}).join('')}
  </tbody></table></div>`:'<p class="empty">Phòng chưa có đội.</p>'}</section>
  ${own.length?`<section><h2>Cán bộ trực thuộc phòng (${own.length})</h2>${memberTable(own,{at:key})}</section>`:''}
  <section><h2>Chuyên đề của phòng</h2>
  ${ds.length&&topics.length?`<div class="filters noprint" id="pbf"><div class="pills"><button type="button" class="on" data-d="">Tất cả</button>${nDirect?`<button type="button" data-d="${key}">Phòng trực tiếp (${nDirect})</button>`:''}${ds.map(d=>`<button type="button" data-d="d${d.id}">${esc(d.ten)}</button>`).join('')}</div></div>`:''}
  ${cdTable(topics, key, 'pbt')}</section>`;
};

V['co-cau'] = ()=>{
  if(!PB.length) return noData();
  const codes=(c,vt)=>cdOfCb(c.id).filter(x=>roleIn(x,c.id)===vt).map(x=>cdLink(x.id)).join(', ');
  const block=(key,mem,label)=>{const hd=headsAt(key);return `<details class="od" data-s="${esc(norm(label+' '+uName(key)+' '+mem.map(m=>m.ten+' '+m.ma).join(' ')))}"><summary>${key[0]==='d'?doiLink(+key.slice(1)):`<span>${label}</span>`}<span class="muted sm">${hd.length?hd.map(k=>`${esc(chdName(k))}: ${esc(cb(k.cb).ten)}`).join(', ')+' · ':''}${mem.length} cán bộ${key[0]==='d'?` · ${cdOfDoi(+key.slice(1)).length} chuyên đề`:''}</span></summary>
      <div class="inner">${mem.length?`<div class="tw"><table class="rt"><thead><tr><th style="width:110px">Mã cán bộ</th><th>Họ và tên</th><th>Chức vụ</th><th>Chủ trì chuyên đề</th><th>Phối hợp chuyên đề</th></tr></thead><tbody>
      ${mem.map(c=>`<tr data-s="${esc(norm(c.ten+' '+c.ma))}"><td class="mcb" data-label="Mã cán bộ">${esc(c.ma)}</td><td class="nolabel" data-label="Họ và tên">${cbLink(c.id)}</td><td data-label="Chức vụ">${esc(rolesAt(c.id,key).join(', ')||'Cán bộ')}${kiemOf(c)?`<div class="muted sm">Kiêm: ${esc(kiemOf(c))}</div>`:''}</td><td class="cdlist" data-label="Chủ trì">${codes(c,'c')||'<span class="muted">—</span>'}</td><td class="cdlist" data-label="Phối hợp">${codes(c,'p')||'<span class="muted">—</span>'}</td></tr>`).join('')}
      </tbody></table></div>`:'<p class="empty" style="margin:0">Đội chưa có cán bộ.</p>'}</div></details>`};
  return pagehead('', 'Cơ cấu tổ chức', `${PB.length} phòng · ${DOI.length} đội · ${CB.length} cán bộ. Chọn một đội để xem danh sách cán bộ và chuyên đề được phân công. Xem dạng cây ở trang <a href="#so-do">Sơ đồ tổ chức</a>.`,
    actions({admin:[['Thêm phòng','editPb',0],['Thêm đội','editDoi',0],['Thêm cán bộ','editCb',0]]}))+`
  <div class="filters noprint"><input id="ccq" type="search" placeholder="Lọc theo tên phòng, đội hoặc cán bộ…" aria-label="Lọc cơ cấu tổ chức">
    <button type="button" class="btn" id="openAll">Mở tất cả</button><button type="button" class="btn" id="closeAll">Thu gọn</button></div>
  <div class="grid" style="gap:16px">
  ${PB.map(p=>{const key='p'+p.id, hd=headsAt(key), own=cbOfPb(p.id);return `<section class="panel org" data-s="${esc(norm(p.ten+' '+p.vt+' '+hd.map(k=>cb(k.cb).ten).join(' ')))}">
    <div class="org-h"><div>${pbLink(p.id)}${p.vt?` <span class="muted">(${esc(p.vt)})</span>`:''}${hd.length?`<div class="sm">${headsText(key)}</div>`:''}</div><div class="muted sm">${doiOfPb(p.id).length} đội · ${memberCount(p.id)} cán bộ · ${cdOfPb(p.id).length} chuyên đề</div></div>
    ${own.length?block(key,own,'Cán bộ trực thuộc phòng'):''}
    ${doiOfPb(p.id).map(d=>block('d'+d.id,cbOfDoi(d.id),'')).join('')||(own.length?'':'<p class="empty" style="padding:12px 20px;margin:0">Phòng chưa có đội.</p>')}
  </section>`}).join('')}</div>
  <p class="empty" id="ccnone" hidden>Không tìm thấy phòng, đội hoặc cán bộ phù hợp.</p>
  ${goneSection()}`;
};
// Cán bộ đã chuyển khỏi đơn vị: vẫn tra cứu được hồ sơ và quá trình công tác
function goneSection(){
  const g=CBX.filter(isGone).map(c=>({c,q:lastOut(c.id)||{tu:{},ngay:'',lyDo:''}})).sort((a,b)=>(b.q.ngay||'').localeCompare(a.q.ngay||''));
  if(!g.length) return '';
  return `<section id="da-chuyen-di"><details class="xm"><summary>Cán bộ đã chuyển khỏi đơn vị (${g.length})</summary><div class="xbody" style="margin-top:10px"><div class="tw"><table class="rt">
    <thead><tr><th style="width:110px">Mã cán bộ</th><th>Họ và tên</th><th>Trước khi chuyển</th><th>Ngày chuyển</th><th>Lý do</th></tr></thead><tbody>
    ${g.map(({c,q})=>`<tr data-href="cb-${c.id}"><td class="mcb" data-label="Mã cán bộ">${esc(c.ma)}</td><td class="nolabel" data-label="Họ và tên">${cbLink(c.id)}</td>
      <td data-label="Trước khi chuyển">${esc(q.tu.ten||q.tu.pb||'')}${q.tu.ten&&q.tu.pb?` <span class="muted sm">(${esc(q.tu.pb)})</span>`:''}${cvT(q.tu.cv)?`<div class="muted sm">${esc(cvT(q.tu.cv))}</div>`:''}</td>
      <td data-label="Ngày chuyển" style="white-space:nowrap">${dmy(q.ngay)||'—'}</td><td data-label="Lý do">${esc(q.lyDo)||'<span class="muted">—</span>'}</td></tr>`).join('')}
  </tbody></table></div></div></details></section>`;
}

V['chuyen-de'] = (arg)=>{
  if(!CD.length&&!PB.length) return noData();
  const lvs=[...new Set(CD.map(c=>c.lv).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'vi'));
  return pagehead('', 'Danh mục chuyên đề', `Toàn bộ ${CD.length} chuyên đề và cán bộ, đơn vị được phân công phụ trách.`,
    actions({admin:[['Thêm chuyên đề','editCd',0]], excel:1}))+`
  <div class="filters noprint">
    <input id="fq" type="search" placeholder="Lọc theo tên, mã chuyên đề hoặc tên cán bộ…" aria-label="Lọc chuyên đề">
    <select id="fpb" aria-label="Lọc theo phòng"><option value="">Tất cả các phòng</option>${PB.map(p=>`<option value="${p.id}">${esc(p.ten)}</option>`).join('')}</select>
    <select id="fdoi" aria-label="Lọc theo đội"><option value="">Tất cả các đội</option>${DOI.map(d=>`<option value="${d.id}">${esc(d.ten)}</option>`).join('')}</select>
    <select id="flv" aria-label="Lọc theo lĩnh vực"><option value="">Tất cả lĩnh vực</option>${lvs.map(l=>`<option>${esc(l)}</option>`).join('')}</select>
    <label class="check"><input type="checkbox" id="fnl" ${arg==='chua-chu-tri'?'checked':''}> Chỉ hiện chuyên đề chưa có cán bộ chủ trì</label>
  </div>
  <div class="muted sm" id="fcount" style="margin-bottom:8px"></div>
  <div class="tw"><table class="rt">${cdHead()}<tbody id="ft"></tbody></table></div>`;
};
function renderCdTable(){
  const qs=norm($('#fq').value.trim()), fp=+$('#fpb').value, fd=+$('#fdoi').value, fl=$('#flv').value, fn=$('#fnl').checked;
  // chỉ cho chọn các đội thuộc phòng đang lọc
  [...$('#fdoi').options].forEach(o=>{ if(o.value) o.hidden=!!fp&&doi(+o.value).pb!==fp });
  const list=CD.filter(c=>(!fp||c.dv.some(k=>uPb(k)===fp))&&(!fd||c.dv.includes('d'+fd))&&(!fl||c.lv===fl)&&(!fn||!leadsOf(c).length)
    &&(!qs||norm(c.ten+' '+c.ma+' '+c.pc.map(p=>cb(p.cb).ten).join(' ')).includes(qs)));
  lastList=list.map(c=>c.id); lastName='danh-muc-chuyen-de';
  $('#fcount').textContent=list.length===CD.length?`Hiển thị toàn bộ ${CD.length} chuyên đề`:`Hiển thị ${list.length}/${CD.length} chuyên đề phù hợp bộ lọc`;
  $('#ft').innerHTML=list.map(t=>cdRow(t)).join('')||`<tr><td colspan="4" class="empty">Không có chuyên đề phù hợp bộ lọc.</td></tr>`;
}

/* ---- Nhập dữ liệu ---- */
V['nhap-du-lieu'] = ()=>{
  const st=IMP?3:2;
  const cls=n=>n<st?'done':n===st?'cur':'';
  return pagehead('<span>Quản trị</span>', 'Nhập dữ liệu từ Excel', 'Dùng khi nhập dữ liệu lần đầu hoặc cập nhật hàng loạt. Hệ thống kiểm tra toàn bộ file trước, chỉ ghi khi không còn lỗi.', '')+`
  <div class="notice info" style="margin-bottom:16px">Khi ghi, <b>toàn bộ dữ liệu hiện có sẽ được thay thế</b> bằng nội dung trong file. Hệ thống tự động sao lưu dữ liệu cũ trước khi ghi.
    Để chỉ sửa một vài chuyên đề, cán bộ, vui lòng sửa trực tiếp trên từng trang.</div>
  <div class="steps">
    <div class="step ${cls(1)} done"><span class="n">1</span><div><b>Chuẩn bị file</b><div class="sm muted">File gồm các trang tính: Cơ cấu, Cán bộ, Chuyên đề, Phân công và (không bắt buộc) Kiêm nhiệm.</div>
      <div class="row" style="margin-top:8px"><button type="button" class="btn" ${act('exportTemplate')}>Tải file mẫu</button>${CD.length||PB.length?`<button type="button" class="btn" ${act('exportAll')}>Tải dữ liệu hiện có</button>`:''}</div></div></div>
    <div class="step ${cls(2)}"><span class="n">2</span><div><b>Chọn file để kiểm tra</b><div class="sm muted">Nên ghi “Mã cán bộ” cho từng người: mã giúp phân biệt cán bộ trùng họ tên và giữ quá trình công tác khi nhập lại.</div></div></div>
    <div class="step ${cls(3)}"><span class="n">3</span><div><b>Xem kết quả và ghi dữ liệu</b><div class="sm muted">Nếu có lỗi, sửa trong file Excel rồi chọn lại file.</div></div></div>
  </div>
  <div class="dz" id="dz">Kéo thả file Excel vào đây hoặc <label class="btn" for="xf" style="cursor:pointer">Chọn file…</label>
    <input id="xf" type="file" accept=".xlsx,.xlsm,.xls" hidden><div id="fname" class="sm" style="margin-top:8px"></div></div>
  <div id="impres"></div>`;
};
function renderImp(){
  const box=$('#impres'); if(!box||!IMP) return;
  const r=IMP.res, s=r.stats, bad=r.errors.length;
  const tbl=list=>`<div class="tw"><table><thead><tr><th>Trang tính</th><th class="num">Dòng</th><th>Nội dung</th></tr></thead><tbody>${list.map(e=>`<tr><td>${esc(e.sheet)}</td><td class="num">${e.row}</td><td>${esc(e.msg)}</td></tr>`).join('')}</tbody></table></div>`;
  const cmp=[['Phòng',PB.length,s.phong],['Đội',DOI.length,s.doi],['Cán bộ đang công tác',CB.length,s.canBo],['Cán bộ đã chuyển đi',CBX.length-CB.length,s.canBoDi],['Chuyên đề',CD.length,s.chuyenDe],['Lượt phân công',totalPc(),s.phanCong]];
  box.innerHTML=`<section class="panel" style="margin-top:18px"><div class="row between" style="margin-bottom:12px"><h2 style="margin:0">Kết quả kiểm tra file: ${esc(IMP.name)}</h2>
    <div class="row">${bad?`<span class="tag warn">${bad} lỗi</span>`:'<span class="tag ok">Không có lỗi</span>'}${r.warnings.length?`<span class="tag">${r.warnings.length} cảnh báo</span>`:''}</div></div>
    <div class="tw" style="max-width:520px"><table><thead><tr><th>Nội dung</th><th class="num">Hiện có</th><th class="num">Trong file</th></tr></thead><tbody>
      ${cmp.map(([k,a,b])=>`<tr><td>${k}</td><td class="num">${a}</td><td class="num"><b>${b}</b></td></tr>`).join('')}</tbody></table></div>
    ${bad?`<h3 style="margin-top:18px;color:var(--warn)">Lỗi cần sửa trước khi ghi</h3>${tbl(r.errors)}`:''}
    ${r.warnings.length?`<details style="margin-top:16px" ${bad?'':'open'}><summary style="cursor:pointer;font-weight:600;margin-bottom:8px">Cảnh báo (không ngăn việc ghi dữ liệu)</summary>${tbl(r.warnings)}</details>`:''}
    ${bad?'':`<label class="check" style="margin-top:18px"><input type="checkbox" id="impAck"> Tôi đã kiểm tra và đồng ý thay thế toàn bộ dữ liệu hiện có (${CD.length} chuyên đề, ${CBX.length} cán bộ) bằng dữ liệu trong file.</label>`}
    <div class="row" style="margin-top:16px;justify-content:flex-end">
      <button type="button" class="btn" id="impCancel">Hủy</button>
      <button type="button" class="btn pri" id="impGo" disabled>Ghi dữ liệu</button></div></section>`;
  $('#impCancel').onclick=()=>{IMP=null;route()};
  if($('#impAck')) $('#impAck').onchange=e=>$('#impGo').disabled=!e.target.checked;
  $('#impGo').onclick=async()=>{
    const r=await api('apiGhiNhap',token,IMP.data); if(!r) return;
    IMP=null; await reload(); toast(`Đã nhập dữ liệu: ${r.stats.chuyenDe} chuyên đề, ${r.stats.canBo} cán bộ, ${r.stats.doi} đội.`); location.hash='tong-quan'; route();
  };
}
async function handleFile(f){
  if(!f) return; if(!needXlsx()) return;
  $('#fname').textContent='Đang đọc file '+f.name+'…';
  let data={};
  try{
    const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});
    const want={'co cau':'coCau','can bo':'canBo','chuyen de':'chuyenDe','phan cong':'phanCong','kiem nhiem':'kiemNhiem'};
    wb.SheetNames.forEach(n=>{const k=want[norm(n).trim()]; if(k) data[k]=XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,defval:'',raw:false})});
  }catch(e){ $('#fname').textContent=''; toast('Không đọc được file. Vui lòng dùng file Excel (.xlsx) theo mẫu.'); return }
  const miss=['coCau','canBo','chuyenDe'].filter(k=>!data[k]);
  if(miss.length){ $('#fname').textContent=''; const nm={coCau:'Cơ cấu',canBo:'Cán bộ',chuyenDe:'Chuyên đề'}; toast('File thiếu trang tính: '+miss.map(k=>nm[k]).join(', ')+'. Vui lòng dùng file mẫu.'); return }
  data.phanCong=data.phanCong||[];
  const res=await api('apiKiemTraNhap',token,data); if(!res){ $('#fname').textContent=''; return }
  IMP={name:f.name,data,res}; route();
}

/* ---- Danh mục chức danh ---- */
V['chuc-danh'] = ()=>{
  const n=id=>KN.filter(k=>k.chd===id).length;
  const tbl=cap=>{const list=CHD.filter(x=>x.cap===cap);return `<div class="tw"><table class="rt"><thead><tr><th>Chức danh</th><th>Viết tắt</th><th>Cấp trưởng</th><th class="num">Số người đang giữ</th><th class="noprint"></th></tr></thead><tbody>
    ${list.map(x=>`<tr><td data-label="Chức danh"><b>${esc(x.ten)}</b></td><td data-label="Viết tắt">${esc(abbr(x.ten))}</td><td data-label="Cấp trưởng">${x.tr?'Có':'<span class="muted">Không</span>'}</td>
      <td class="num" data-label="Số người đang giữ">${n(x.id)}</td><td class="noprint"><button type="button" class="lnk" ${act('editChd',x.id)}>Sửa</button></td></tr>`).join('')||'<tr><td colspan="5" class="empty">Chưa có chức danh.</td></tr>'}
  </tbody></table></div>`};
  return pagehead('<span>Quản trị</span>', 'Danh mục chức danh', 'Chức danh dùng khi giao nhiệm vụ lãnh đạo, phụ trách cho cán bộ. Một cán bộ có thể giữ nhiều chức danh ở nhiều phòng, đội (kiêm nhiệm); một phòng, đội có thể có nhiều người phụ trách.',
    actions({admin:[['Thêm chức danh','editChd',0]], print:false}))+`
  <div class="notice info" style="margin-bottom:16px">Chức danh đánh dấu <b>cấp trưởng</b> dùng để nhận biết phòng, đội đã có người đứng đầu: phòng, đội không có ai giữ chức danh cấp trưởng được nêu ở mục cần chú ý trên Sơ đồ tổ chức. Đổi tên chức danh không làm thay đổi quá trình công tác đã ghi.</div>
  <section><h2>Cấp phòng</h2>${tbl('phong')}</section>
  <section><h2>Cấp đội</h2>${tbl('doi')}</section>`;
};

/* ---- Nhật ký, tài khoản ---- */
const UNAME = u=>u==='quantri'?'Quản trị viên':u==='khach'?'Tài khoản tra cứu':u;
const fmtTime = t=>{const m=/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(t||'');return m?`${m[4]}:${m[5]}, ${m[3]}/${m[2]}/${m[1]}`:esc(t)};
let LOG=[];
V['nhat-ky'] = ()=>pagehead('<span>Quản trị</span>', 'Nhật ký hệ thống', '300 thao tác gần nhất: đăng nhập, cập nhật dữ liệu, nhập dữ liệu, sao lưu.', actions({print:true}))+`
  <div class="filters noprint"><input id="lq" type="search" placeholder="Lọc theo nội dung…" aria-label="Lọc nhật ký"><select id="la" aria-label="Loại thao tác"><option value="">Tất cả thao tác</option></select></div>
  <div class="tw"><table class="rt"><thead><tr><th>Thời gian</th><th>Tài khoản</th><th>Thao tác</th><th>Chi tiết</th></tr></thead><tbody id="logbody"><tr><td colspan="4" class="empty">Đang tải…</td></tr></tbody></table></div>`;
async function loadLog(){
  const l=await api('apiNhatKy',token); if(!l||!$('#logbody')) return;
  LOG=l; $('#la').innerHTML='<option value="">Tất cả thao tác</option>'+[...new Set(l.map(x=>x.a))].sort((a,b)=>a.localeCompare(b,'vi')).map(a=>`<option>${esc(a)}</option>`).join('');
  const draw=()=>{const q=norm($('#lq').value.trim()),a=$('#la').value;
    const list=LOG.filter(x=>(!a||x.a===a)&&(!q||norm(x.a+' '+x.d+' '+UNAME(x.u)).includes(q)));
    $('#logbody').innerHTML=list.map(x=>`<tr><td data-label="Thời gian" style="white-space:nowrap">${fmtTime(x.t)}</td><td data-label="Tài khoản">${esc(UNAME(x.u))}</td><td data-label="Thao tác">${/thất bại/.test(x.a)?`<span class="tag warn">${esc(x.a)}</span>`:esc(x.a)}</td><td data-label="Chi tiết">${esc(x.d)||'<span class="muted">—</span>'}</td></tr>`).join('')||'<tr><td colspan="4" class="empty">Không có thao tác phù hợp.</td></tr>'};
  $('#lq').oninput=draw; $('#la').onchange=draw; draw();
}
async function downloadBackup(){
  const r=await api('apiSaoLuu',token); if(!r) return;
  const bin=atob(r.b64), u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u8[i]=bin.charCodeAt(i);
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([u8],{type:'application/octet-stream'})); a.download=r.ten; document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  toast('Đã tải bản sao lưu. File có chứa mật khẩu đã mã hóa, vui lòng lưu giữ cẩn thận.');
}
const pwField=(id,label,ac,help)=>`<div class="field"><label for="${id}">${label}</label><div class="pwbox"><input id="${id}" type="password" autocomplete="${ac}" required><button type="button" class="lnk" data-show="${id}">Hiện</button></div>${help?`<span class="help">${help}</span>`:''}</div>`;
const PW_HELP='Ít nhất 8 ký tự, gồm cả chữ và số.';
function pwForm(forced){
  return `<form class="form panel" id="pwF" style="max-width:460px;width:100%"><h2 style="margin:0">${forced?'Đặt mật khẩu mới':'Mật khẩu quản trị viên'}</h2>
    ${forced?'<div class="notice info">Đây là lần đăng nhập đầu tiên hoặc mật khẩu vừa được đặt lại. Vui lòng đặt mật khẩu mới để tiếp tục.</div>':`<p class="muted" style="margin:0">Tên đăng nhập: <b>${esc(D&&D.me?D.me.username:'')}</b></p>`}
    ${pwField('pw0','Mật khẩu hiện tại','current-password')}${pwField('pw1','Mật khẩu mới','new-password',PW_HELP)}${pwField('pw2','Nhập lại mật khẩu mới','new-password')}
    <div class="err" id="pwErr" role="alert"></div><div><button class="btn pri" type="submit">Đổi mật khẩu</button></div></form>`;
}
V['doi-mat-khau'] = ()=>`<div style="display:flex;justify-content:center;margin-top:24px">${pwForm(true)}</div>`;
V['tai-khoan'] = ()=>pagehead('<span>Quản trị</span>', 'Quản lý tài khoản', 'Hệ thống có hai tài khoản: quản trị viên (cập nhật dữ liệu) và tài khoản tra cứu (chỉ xem).', '')+`
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));align-items:start">${pwForm(false)}
    <form class="form panel" id="guestF"><h2 style="margin:0">Mật khẩu tài khoản tra cứu</h2>
      <p class="muted" style="margin:0">Tên đăng nhập: <b>khach</b>. Sau khi đặt mật khẩu mới, mọi máy đang dùng tài khoản tra cứu sẽ phải đăng nhập lại.</p>
      <div class="field"><label for="gp">Mật khẩu mới</label><input id="gp" type="text" autocomplete="off" required><span class="help">${PW_HELP}</span></div>
      <div class="err" id="gErr" role="alert"></div><div><button class="btn pri" type="submit">Đặt mật khẩu</button></div></form></div>`;

V['dang-nhap'] = ()=>`
  <div class="login"><div class="panel lp">
  <div class="head"><span class="logo"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/></svg></span>
    <div><h1 style="font-size:22px">Đăng nhập hệ thống</h1><div class="muted sm">Tra cứu phân công chuyên đề</div></div></div>
  <form id="loginF" class="form"><div class="field"><label for="lu">Tên đăng nhập</label><input id="lu" autocomplete="username" autocapitalize="off" spellcheck="false" required></div>
  ${pwField('lp','Mật khẩu','current-password')}
  <label class="check"><input type="checkbox" checked id="lr"><span>Duy trì đăng nhập trên máy này<br><span class="help">Chỉ áp dụng với tài khoản tra cứu, tối đa 30 ngày. Không chọn khi dùng máy công cộng.</span></span></label>
  <div class="err" id="lerr" role="alert"></div>
  <button class="btn pri" type="submit" style="justify-content:center;min-height:44px">Đăng nhập</button></form></div>
  <p class="foot">Quên mật khẩu, vui lòng liên hệ quản trị viên hệ thống.</p></div>`;

/* Mở danh sách cán bộ đã chuyển khỏi đơn vị ở cuối trang Cơ cấu tổ chức (chạy sau khi trang được vẽ) */
function openGone(){ setTimeout(()=>{const x=$('#da-chuyen-di details');if(x){x.open=true;x.scrollIntoView()}},50) }
