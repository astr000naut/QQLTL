'use strict';
// Sơ đồ tổ chức dạng cây: đơn vị → phòng (lãnh đạo phòng, cán bộ trực thuộc) → đội → cán bộ, hiện luôn danh sách cán bộ.
// Thiết kế cho số lượng lớn: cán bộ xếp lưới nhiều cột trong thẻ đội, chế độ "Gọn", lọc theo phòng, tô sáng khi tìm.
/* ===== Sơ đồ tổ chức ===== */
let sdPb = 0, sdCompact = false;   // phòng đang xem (0 = tất cả), chế độ hiển thị: giữ khi chuyển trang

const sdLeads = d=>CD.filter(c=>c.dv[0]==='d'+d).length;   // số chuyên đề đội chủ trì
/* Các điểm cần chú ý, dùng cho cả dòng tổng hợp và nhãn trên sơ đồ */
function sdAlerts(){
  const noHead=DOI.filter(d=>!truongOf(d.id)), noCd=DOI.filter(d=>!sdLeads(d.id)), idle=CB.filter(c=>!cdOfCb(c.id).length);
  const pbNoHead=PB.filter(p=>!headsAt('p'+p.id).length);
  return {noHead, noCd, idle, pbNoHead};
}

// cán bộ trên sơ đồ; key: đơn vị đang vẽ (chức danh tại đơn vị đó hiện dạng viết tắt); kiem: đánh dấu người kiêm nhiệm từ nơi khác
function sdMember(c, key, kiem){
  const ts=cdOfCb(c.id), nc=ts.filter(t=>roleIn(t,c.id)==='c').length, rs=rolesAt(c.id,key), lead=rs.length>0;
  const cls='t-cb'+(lead?' lead':'')+(ts.length?'':' idle');
  const tip=`${c.ten} – ${c.ma} – ${cvText(c)}: ${ts.length?`${ts.length} chuyên đề (chủ trì ${nc}, phối hợp ${ts.length-nc})`:'chưa được phân công chuyên đề'}`;
  return `<li><a class="${cls}" href="#cb-${c.id}" title="${esc(tip)}" data-s="${esc(norm(c.ten+' '+c.ma))}">`
    +`<span class="nm">${lead?`<span class="cv">${esc(rs.map(abbr).join(', '))}</span> `:''}${esc(c.ten)}</span>`
    +`<span class="sub"><span class="m">${esc(c.ma)}</span>${kiem?`<span class="m">${esc(noiName(c))}</span>`:ts.length?`<span class="n">${ts.length} CĐ</span>`:'<span class="n0">Chưa phân công</span>'}</span></a></li>`;
}
// người giữ chức danh ở đơn vị nhưng công tác nơi khác (kiêm nhiệm)
const sdKiem = key=>[...new Set(knAt(key).map(k=>k.cb))].map(cb).filter(c=>unitOf(c)!==key);

function sdDoi(d){
  const key='d'+d.id, mem=cbOfDoi(d.id), kiem=sdKiem(key), nCd=cdOfDoi(d.id).length, nLead=sdLeads(d.id), head=truongOf(d.id);
  const warn=(!head?'<span class="tag warn">Chưa có lãnh đạo đội</span>':'')+(!nLead?'<span class="tag warn">Chưa chủ trì chuyên đề nào</span>':'');
  return `<li class="t-doi"><div class="t-node doi${warn?' alert':''}" data-s="${esc(norm(d.ten))}">
    <div class="t-h">${doiLink(d.id)}<span class="t-meta">${mem.length} cán bộ · ${nCd} chuyên đề${nCd?` (chủ trì ${nLead})`:''}</span></div>
    ${warn?`<div class="t-warn">${warn}</div>`:''}
    ${kiem.length?`<ul class="t-cbs">${kiem.map(c=>sdMember(c,key,1)).join('')}</ul>`:''}
    ${mem.length?`<ul class="t-cbs">${mem.map(c=>sdMember(c,key)).join('')}</ul>`:'<p class="empty sm">Đội chưa có cán bộ.</p>'}
  </div></li>`;
}

function sdTree(){
  const pbs=PB.filter(p=>!sdPb||p.id===sdPb);
  const nCb=pbs.reduce((s,p)=>s+memberCount(p.id),0), nDoi=pbs.reduce((s,p)=>s+doiOfPb(p.id).length,0);
  return `<div class="t-root"><div class="t-node root"><b>${sdPb?esc(pb(sdPb).ten):'Toàn đơn vị'}</b>
      <span>${sdPb?'':`${PB.length} phòng · `}${nDoi} đội · ${nCb} cán bộ</span></div></div>
    <ul class="t-pbs${pbs.length===1?' one':''}">${pbs.map(p=>{const key='p'+p.id, ds=doiOfPb(p.id), own=cbOfPb(p.id), kiem=sdKiem(key), noHead=!headsAt(key).length;return `<li class="t-pb">
      <div class="t-node pb${noHead?' alert':''}" data-s="${esc(norm(p.ten+' '+p.vt))}"><div class="t-h">${pbLink(p.id)}${p.vt?` <span class="t-vt">${esc(p.vt)}</span>`:''}</div>
        <span class="t-meta">${ds.length} đội · ${memberCount(p.id)} cán bộ · ${cdOfPb(p.id).length} chuyên đề</span>
        ${noHead?'<div class="t-warn"><span class="tag warn">Chưa có lãnh đạo phòng</span></div>':''}
        ${kiem.length?`<ul class="t-cbs">${kiem.map(c=>sdMember(c,key,1)).join('')}</ul>`:''}
        ${own.length?`<ul class="t-cbs">${own.map(c=>sdMember(c,key)).join('')}</ul>`:''}</div>
      ${ds.length?`<ul class="t-dois">${ds.map(sdDoi).join('')}</ul>`:own.length?'':'<p class="empty sm t-none">Phòng chưa có đội.</p>'}
    </li>`}).join('')}</ul>`;
}

V['so-do'] = ()=>{
  if(!PB.length) return noData();
  if(sdPb&&!pb(sdPb)) sdPb=0;
  const a=sdAlerts(), nGone=CBX.filter(isGone).length;
  const al=[a.pbNoHead.length&&`${a.pbNoHead.length} phòng chưa có lãnh đạo`, a.noHead.length&&`${a.noHead.length} đội chưa có lãnh đạo`, a.noCd.length&&`${a.noCd.length} đội chưa chủ trì chuyên đề nào`,
    a.idle.length&&`${a.idle.length} cán bộ chưa được phân công chuyên đề`].filter(Boolean);
  return pagehead('', 'Sơ đồ tổ chức', `${PB.length} phòng · ${DOI.length} đội · ${CB.length} cán bộ đang công tác. Bấm vào tên phòng, đội hoặc cán bộ để xem chi tiết.`,
    actions())+`
  <div class="filters noprint sd-tools">
    <input id="sdq" type="search" placeholder="Tìm cán bộ (tên, mã), đội hoặc phòng trên sơ đồ…" aria-label="Tìm trên sơ đồ">
    <div class="pills" id="sdpb" role="group" aria-label="Xem theo phòng"><button type="button" data-pb="0" class="${sdPb?'':'on'}">Tất cả</button>
      ${PB.map(p=>`<button type="button" data-pb="${p.id}" class="${sdPb===p.id?'on':''}" title="${esc(p.ten)}">${esc(p.vt||p.ten)}</button>`).join('')}</div>
    <div class="pills" id="sdmode" role="group" aria-label="Cách hiển thị"><button type="button" data-c="0" class="${sdCompact?'':'on'}">Chi tiết</button><button type="button" data-c="1" class="${sdCompact?'on':''}">Gọn</button></div>
  </div>
  <div class="sd-legend noprint"><span><i class="k lead"></i>Chức danh viết tắt: ${[...new Set(CHD.map(x=>x.ten))].map(t=>`${esc(abbr(t))}: ${esc(t)}`).join(', ')}</span><span><i class="k"></i>CĐ: số chuyên đề được phân công</span><span><i class="k idle"></i>Chưa được phân công chuyên đề</span>
    ${al.length?`<label class="check sm"><input type="checkbox" id="sdwarn"> Chỉ làm nổi các điểm cần chú ý (${al.join('; ')})</label>`:'<span class="tag ok">Không có điểm cần chú ý</span>'}</div>
  <p class="empty" id="sdnone" hidden>Không tìm thấy cán bộ, đội hoặc phòng phù hợp trên sơ đồ.</p>
  <div class="tree${sdCompact?' compact':''}" id="sdtree">${sdTree()}</div>
  ${nGone?`<p class="muted sm noprint">Sơ đồ chỉ gồm cán bộ đang công tác. ${nGone} cán bộ đã chuyển khỏi đơn vị xem ở trang <a href="#co-cau" ${act('openGone')}>Cơ cấu tổ chức</a>.</p>`:''}`;
};

/* Tô sáng kết quả tìm và làm mờ phần còn lại; hoặc chỉ làm nổi các điểm cần chú ý */
function sdFilter(){
  const q=norm(($('#sdq')||{}).value||'').trim(), warn=!!($('#sdwarn')&&$('#sdwarn').checked), tree=$('#sdtree');
  if(!tree) return;
  tree.classList.toggle('filtering', !!q||warn);
  let any=!q;
  $$('#sdtree .t-cb').forEach(a=>{
    const hit=q?a.dataset.s.includes(q):warn&&a.classList.contains('idle');
    a.classList.toggle('hit',hit); if(q&&hit) any=true;
  });
  $$('#sdtree .t-node').forEach(n=>{
    const hit=q?!!n.dataset.s&&n.dataset.s.includes(q):warn&&n.classList.contains('alert');
    n.classList.toggle('hit',hit); if(q&&hit) any=true;
  });
  $('#sdnone').hidden=any;
  const first=q&&tree.querySelector('.hit'); if(first&&first.scrollIntoView) first.scrollIntoView({block:'nearest',inline:'nearest'});
}
function bindSoDo(){
  $('#sdq').addEventListener('input',sdFilter);
  if($('#sdwarn')) $('#sdwarn').addEventListener('change',sdFilter);
  $('#sdpb').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    sdPb=+b.dataset.pb; $('#sdpb').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
    $('#sdtree').innerHTML=sdTree(); sdFilter();
  });
  $('#sdmode').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    sdCompact=b.dataset.c==='1'; $('#sdmode').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
    $('#sdtree').classList.toggle('compact',sdCompact);
  });
}
