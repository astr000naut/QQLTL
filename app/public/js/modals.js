'use strict';
// Hộp thoại sửa dữ liệu (quản trị)
/* ===== Hộp thoại ===== */
let MOD=null;
function openModal(o){
  // o: {title, body, onSave, saveLabel, cancelLabel, delLabel, onDelete, snap}
  $('#modalRoot').innerHTML=`<div class="scrim" id="scrim"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt">
    <header><h2 id="mt">${o.title}</h2><button type="button" class="x" aria-label="Đóng" id="mclose">×</button></header>
    <div class="body" id="mbody">${o.body}<p class="help" style="margin:0"><span class="req">*</span> Thông tin bắt buộc</p></div>
    <footer>${o.onDelete?`<button type="button" class="btn danger sp" id="mdel">${o.delLabel||'Xóa'}</button>`:''}<button type="button" class="btn" id="mcancel">${o.cancelLabel||'Hủy'}</button><button type="button" class="btn pri" id="msave">${o.saveLabel||'Lưu'}</button></footer></div></div>`;
  MOD={snap:o.snap||(()=>''),init:''};
  $('#mclose').onclick=$('#mcancel').onclick=tryCloseModal;
  $('#scrim').addEventListener('mousedown',e=>{if(e.target.id==='scrim')tryCloseModal()});
  $('#msave').onclick=async()=>{
    const b=$('#msave'); b.disabled=true;
    const err=await o.onSave();                     // chuỗi = lỗi nhập liệu; true = đã lưu xong; falsy = máy chủ báo lỗi
    if(b.isConnected) b.disabled=false;
    if(typeof err==='string') toast(err);
  };
  if(o.onDelete) $('#mdel').onclick=o.onDelete;
  // điện thoại: không tự đặt con trỏ vào ô đầu tiên, tránh bàn phím bật lên che nửa hộp thoại
  const f=$('#mbody').querySelector('input,select'); if(f&&!isPhone()) f.focus();
  return MOD;
}
function modalSnapshot(){ return [...$('#mbody').querySelectorAll('input,select,textarea')].filter(x=>x.type!=='search'&&!x.dataset.nosnap).map(x=>x.type==='radio'||x.type==='checkbox'?x.checked:x.value).join('|')+'§'+(MOD?MOD.snap():'') }
function armSnapshot(){ if(MOD) MOD.init=modalSnapshot() }
async function tryCloseModal(){
  if(!MOD) return closeModal(true);
  if(modalSnapshot()!==MOD.init && !(await confirmBox({title:'Đóng biểu mẫu?',msg:'Các thông tin vừa nhập chưa được lưu sẽ bị mất.',ok:'Đóng, không lưu',danger:true}))) return;
  closeModal(true);
}
function closeModal(){ const r=$('#modalRoot'); if(r) r.innerHTML=''; MOD=null }
let CONF=null;
function confirmBox(o){
  return new Promise(res=>{
    closeConfirm(false); CONF=res;
    $('#confirmRoot').innerHTML=`<div class="scrim top"><div class="modal small" role="alertdialog" aria-modal="true" aria-labelledby="ct"><header><h2 id="ct">${o.title}</h2></header>
      <div class="body"><p style="margin:0">${o.msg}</p></div><footer><button type="button" class="btn" id="cno">Hủy</button><button type="button" class="btn ${o.danger?'danger solid':'pri'}" id="cyes">${o.ok||'Đồng ý'}</button></footer></div></div>`;
    $('#cno').onclick=()=>closeConfirm(false); $('#cyes').onclick=()=>closeConfirm(true); $('#cno').focus();
  });
}
function closeConfirm(v){ const r=$('#confirmRoot'); if(r) r.innerHTML=''; if(CONF){const f=CONF;CONF=null;f(v)} }

/* Ô chọn đội gom theo phòng */
const doiOptions=(sel,skip)=>PB.map(p=>{const ds=doiOfPb(p.id).filter(d=>!(skip||[]).includes(d.id));return ds.length?`<optgroup label="${esc(p.ten)}">${ds.map(d=>`<option value="${d.id}" ${d.id===sel?'selected':''}>${esc(d.ten)}</option>`).join('')}</optgroup>`:''}).join('');
/* Ô chọn đơn vị (phòng hoặc đội), giá trị 'p3' / 'd5'; pLabel: chữ thêm sau tên phòng */
const unitOptions=(sel,skip,pLabel)=>PB.map(p=>{const ks=['p'+p.id,...doiOfPb(p.id).map(d=>'d'+d.id)].filter(k=>!(skip||[]).includes(k));
  return ks.length?`<optgroup label="${esc(p.ten)}">${ks.map(k=>`<option value="${k}" ${k===sel?'selected':''}>${k[0]==='p'?esc(p.ten)+(pLabel||''):esc(uName(k))}</option>`).join('')}</optgroup>`:''}).join('');
/* Ô chọn chức danh theo cấp của đơn vị */
const chdOptions=(key,sel,none)=>`<option value="">${none||'— Không —'}</option>`+CHD.filter(x=>x.cap===(key&&key[0]==='d'?'doi':'phong')).map(x=>`<option value="${x.id}" ${x.id===sel?'selected':''}>${esc(x.ten)}</option>`).join('');
const toKey=v=>typeof v==='number'?(v?'d'+v:''):(v||'');   // cách gọi cũ: số id đội

function editCd(id, preset){
  if(!PB.length){ toast('Vui lòng thêm phòng, đội trước khi thêm chuyên đề.'); return }
  preset=toKey(preset);
  const c=id?cd(id):{id:0,ma:'',ten:'',lv:'',mota:'',dv:preset?[preset]:[],pc:[]};
  if(!id){ const used=new Set(CD.map(x=>x.ma)); let n=CD.length+1; while(used.has('CĐ-'+String(n).padStart(2,'0'))) n++; c.ma='CĐ-'+String(n).padStart(2,'0'); }
  const st={chu:c.dv[0]||'', phoi:c.dv.slice(1), lead:leadsOf(c), co:cosOf(c)};
  const pickerHtml=(k,ph)=>`<div class="sel" id="e_${k}"></div><input id="e_${k}q" type="search" placeholder="${ph}" autocomplete="off" aria-label="${ph}"><div class="picker" id="e_${k}p" hidden></div>`;
  const M=openModal({title:id?`Sửa chuyên đề ${esc(c.ma)}`:'Thêm chuyên đề', saveLabel:id?'Lưu thay đổi':'Thêm chuyên đề', body:`
    <div class="two"><div class="field"><label for="e_ma">Mã chuyên đề <span class="req">*</span></label><input id="e_ma" value="${esc(c.ma)}"></div>
    <div class="field"><label for="e_lv">Lĩnh vực</label><input id="e_lv" list="lvlist" value="${esc(c.lv)}"><datalist id="lvlist">${[...new Set(CD.map(x=>x.lv).filter(Boolean))].map(l=>`<option value="${esc(l)}">`).join('')}</datalist></div></div>
    <div class="field"><label for="e_ten">Tên chuyên đề <span class="req">*</span></label><input id="e_ten" value="${esc(c.ten)}"></div>
    <div class="two"><div class="field"><label for="e_chu">Đơn vị chủ trì <span class="req">*</span></label><select id="e_chu"><option value="">— Chọn phòng hoặc đội —</option>${unitOptions(st.chu,[],' (cấp phòng)')}</select></div>
    <div class="field"><label for="e_phoiSel">Đơn vị phối hợp</label><div class="chipsel" id="e_phoi"></div><select id="e_phoiSel" data-nosnap="1"></select></div></div>
    <div class="field"><span class="flabel">Cán bộ chủ trì</span>${pickerHtml('lead','Tìm cán bộ chủ trì theo tên, mã, đơn vị, chức danh…')}</div>
    <div class="field"><span class="flabel">Cán bộ phối hợp</span>${pickerHtml('co','Tìm cán bộ phối hợp theo tên, mã, đơn vị, chức danh…')}</div>
    <div class="field"><label for="e_mt">Ghi chú</label><textarea id="e_mt" rows="2">${esc(c.mota)}</textarea></div>`,
    snap:()=>JSON.stringify(st),
    onSave:async()=>{
      const ten=$('#e_ten').value.trim(), ma=$('#e_ma').value.trim();
      if(!ma) return 'Vui lòng nhập mã chuyên đề.';
      if(!ten) return 'Vui lòng nhập tên chuyên đề.';
      if(!st.chu) return 'Vui lòng chọn đơn vị chủ trì.';
      const pc=[...st.lead.map(x=>({cb:x,vt:'c'})),...st.co.map(x=>({cb:x,vt:'p'}))];
      const r=await W('apiLuuChuyenDe',{id:id||0,ma,ten,lv:$('#e_lv').value,mota:$('#e_mt').value,dv:[st.chu,...st.phoi],pc});
      if(!r) return false; closeModal(); await saved(id?`Đã cập nhật chuyên đề ${ma}.`:`Đã thêm chuyên đề ${ma}.`, id?null:'cd-'+r.id); return true;
    },
    delLabel:'Xóa chuyên đề',
    onDelete:id?async()=>{
      if(!(await confirmBox({title:`Xóa chuyên đề ${esc(c.ma)}?`,msg:`Chuyên đề “${esc(c.ten)}” cùng toàn bộ phân công cán bộ (${c.pc.length} lượt) sẽ bị xóa. Thao tác này không thể hoàn tác.`,ok:'Xóa chuyên đề',danger:true}))) return;
      const r=await W('apiXoaChuyenDe',id); if(r){closeModal(); await saved(`Đã xóa chuyên đề ${c.ma}.`,'chuyen-de')}
    }:null});
  const dvs=()=>[st.chu,...st.phoi].filter(Boolean);
  const selRow=(x,k)=>{const p=cb(x);return `<div class="a"><span class="nm"><b>${esc(p.ten)}</b> <span class="mcb">${esc(p.ma)}</span> <span class="muted sm">${cvDoi(p)}</span> ${dvs().length&&!inUnits(p,dvs())?TAG_OUT:''}</span>
    <button type="button" class="lnk" data-mv="${k}:${x}">${k==='lead'?'Chuyển sang phối hợp':'Chuyển sang chủ trì'}</button><button type="button" class="x" data-rm="${k}:${x}" aria-label="Bỏ ${esc(p.ten)}">×</button></div>`};
  const draw=()=>{
    if(st.phoi.includes(st.chu)) st.phoi=st.phoi.filter(x=>x!==st.chu);
    $('#e_phoi').innerHTML=st.phoi.map(d=>`<span>${esc(uName(d))}<button type="button" class="x" data-rd="${d}" aria-label="Bỏ ${esc(uName(d))}">×</button></span>`).join('');
    $('#e_phoiSel').innerHTML=`<option value="">${st.phoi.length?'— Thêm đơn vị phối hợp khác —':'— Chọn để thêm đơn vị phối hợp —'}</option>`+unitOptions('',dvs(),' (cấp phòng)');
    $('#e_phoi').querySelectorAll('[data-rd]').forEach(b=>b.onclick=()=>{st.phoi=st.phoi.filter(x=>x!==b.dataset.rd);draw()});
    ['lead','co'].forEach(k=>{
      $('#e_'+k).innerHTML=st[k].map(x=>selRow(x,k)).join('')||`<span class="none">${k==='lead'?'Chưa chọn cán bộ chủ trì.':'Chưa chọn cán bộ phối hợp.'}</span>`;
      drawPick(k);
    });
    $('#mbody').querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{const [k,x]=b.dataset.rm.split(':');st[k]=st[k].filter(v=>v!==+x);draw()});
    $('#mbody').querySelectorAll('[data-mv]').forEach(b=>b.onclick=()=>{const [k,x]=b.dataset.mv.split(':'),o=k==='lead'?'co':'lead';st[k]=st[k].filter(v=>v!==+x);st[o].push(+x);draw()});
  };
  const drawPick=k=>{
    const q=$('#e_'+k+'q'), box=$('#e_'+k+'p'), qs=norm(q.value.trim());
    if(document.activeElement!==q&&!qs){box.hidden=true;return}
    const avail=CB.filter(x=>!st.lead.includes(x.id)&&!st.co.includes(x.id)&&(!qs||qs.split(/\s+/).every(w=>norm(cbKey(x)).includes(w))));
    const ds=dvs(), inT=avail.filter(x=>ds.length&&inUnits(x,ds)), outT=avail.filter(x=>!(ds.length&&inUnits(x,ds)));
    const opt=x=>`<button type="button" class="opt" data-add="${x.id}"><span>${esc(x.ten)} <span class="mcb">${esc(x.ma)}</span></span><span class="muted sm">${cvDoi(x)}</span></button>`;
    box.innerHTML=(inT.length?`<div class="grp">Thuộc đơn vị phụ trách chuyên đề</div>${inT.map(opt).join('')}`:'')+(outT.length?`<div class="grp">Đơn vị khác</div>${outT.slice(0,qs?60:10).map(opt).join('')}${!qs&&outT.length>10?'<div class="opt muted sm">Gõ tên, mã hoặc đơn vị để tìm thêm cán bộ ở đơn vị khác…</div>':''}`:'')||'<div class="opt muted">Không tìm thấy cán bộ phù hợp.</div>';
    box.hidden=false;
    box.querySelectorAll('[data-add]').forEach(b=>b.onmousedown=e=>{e.preventDefault();st[k].push(+b.dataset.add);q.value='';draw();q.focus()});
  };
  $('#e_chu').onchange=e=>{st.chu=e.target.value;draw()};
  $('#e_phoiSel').onchange=e=>{const v=e.target.value;if(v){st.phoi.push(v);draw()}};
  ['lead','co'].forEach(k=>{const q=$('#e_'+k+'q');q.addEventListener('input',()=>drawPick(k));
    // điện thoại: đưa ô tìm lên đầu hộp thoại để danh sách gợi ý không bị bàn phím che
    q.addEventListener('focus',()=>{drawPick(k); if(isPhone()) setTimeout(()=>q.isConnected&&q.scrollIntoView({block:'start',behavior:'smooth'}),300)});
    q.addEventListener('blur',()=>setTimeout(()=>{if($('#e_'+k+'p'))drawPick(k)},120))});
  draw(); armSnapshot(); if(!id&&!isPhone()) $('#e_ten').focus();
}

const dateField=(id,label,val,help)=>`<div class="field"><label for="${id}">${label}</label><input id="${id}" type="date" value="${esc(val||today())}" max="${today()}">${help?`<span class="help">${help}</span>`:''}</div>`;
const qdField=(id,val)=>`<div class="field"><label for="${id}">Số quyết định</label><input id="${id}" value="${esc(val||'')}" placeholder="Ví dụ: 125/QĐ-PA"></div>`;
// cảnh báo (không chặn) khi đã có cán bộ khác cùng họ tên
function bindDupName(selfId){
  const f=()=>{const n=norm($('#c_ten').value.trim()), same=n?CBX.filter(x=>x.id!==selfId&&norm(x.ten)===n):[];
    $('#c_dup').hidden=!same.length;
    $('#c_dup').innerHTML=same.length?`<span>Đã có cán bộ cùng họ tên: ${same.map(x=>`<b>${esc(x.ten)}</b> (${esc(x.ma)}, ${cvDoi(x)})`).join('; ')}. Nếu là người khác, vui lòng kiểm tra mã cán bộ để tránh nhầm lẫn.</span>`:''};
  $('#c_ten').addEventListener('input',f); f();
}
function editCb(id, preset){
  if(!id&&!PB.length){ toast('Vui lòng thêm phòng trước khi thêm cán bộ.'); return }
  const c=id?cb(id):{id:0,ma:nextMa(),ten:''}, noi=toKey(preset)||(DOI[0]?'d'+DOI[0].id:'p'+PB[0].id);
  const n=id?cdOfCb(id).length:0;
  openModal({title:id?'Sửa thông tin cán bộ':'Thêm cán bộ', saveLabel:id?'Lưu thay đổi':'Thêm cán bộ', body:`
    <div class="two"><div class="field"><label for="c_ma">Mã cán bộ <span class="req">*</span></label><input id="c_ma" value="${esc(c.ma)}" maxlength="30" autocomplete="off"><span class="help">Không trùng giữa các cán bộ. Gồm chữ, số và . _ / -</span></div>
    <div class="field"><label for="c_ten">Họ và tên <span class="req">*</span></label><input id="c_ten" value="${esc(c.ten)}"></div></div>
    <div class="note" id="c_dup" hidden></div>
    ${id?`<p class="help" style="margin:0">Để điều chuyển, giao hoặc thôi chức danh, ghi nhận cán bộ chuyển khỏi đơn vị, vui lòng dùng chức năng tương ứng trong nút <b>Cập nhật</b> trên trang cán bộ, để hệ thống lưu quá trình công tác.</p>`:`
    <div class="two"><div class="field"><label for="c_noi">Nơi công tác <span class="req">*</span></label><select id="c_noi">${unitOptions(noi,[],' (trực thuộc phòng)')}</select><span class="help">Chọn tên phòng nếu cán bộ trực thuộc phòng, không ở đội nào.</span></div>
    <div class="field"><label for="c_cv">Chức danh</label><select id="c_cv">${chdOptions(noi,0,'— Cán bộ (không có chức danh) —')}</select><span class="help">Chức danh kiêm nhiệm ở phòng, đội khác: giao sau trên trang cán bộ.</span></div></div>
    <div class="two">${dateField('c_ngay','Ngày tiếp nhận <span class="req">*</span>')}${qdField('c_qd')}</div>`}`,
    onSave:async()=>{
      const ten=$('#c_ten').value.trim(), ma=$('#c_ma').value.trim(); if(!ma) return 'Vui lòng nhập mã cán bộ.'; if(!ten) return 'Vui lòng nhập họ và tên cán bộ.';
      const input=id?{id,ma,ten}:{ma,ten,noi:$('#c_noi').value,chucDanh:+$('#c_cv').value||0,ngay:$('#c_ngay').value,soQd:$('#c_qd').value};
      const r=await W('apiLuuCanBo',input);
      if(!r) return false; closeModal(); await saved(id?`Đã cập nhật thông tin cán bộ ${ten}.`:`Đã thêm cán bộ ${ten} (mã ${r.ma}).`, id?null:'cb-'+r.id); return true;
    },
    delLabel:'Xóa cán bộ',
    onDelete:id?async()=>{
      if(!(await confirmBox({title:`Xóa cán bộ ${esc(c.ten)}?`,msg:`${isGone(c)?'':'Nếu cán bộ nghỉ hưu hoặc chuyển công tác, vui lòng dùng chức năng <b>Chuyển khỏi đơn vị</b> để giữ lại hồ sơ. '}Chỉ xóa khi cán bộ bị nhập nhầm: hồ sơ, quá trình công tác${n?` và phân công ở ${n} chuyên đề`:''} sẽ bị xóa. Thao tác này không thể hoàn tác.`,ok:'Xóa cán bộ',danger:true}))) return;
      const r=await W('apiXoaCanBo',id); if(r){closeModal(); await saved(`Đã xóa cán bộ ${c.ten}.`,isGone(c)?'co-cau':c.doi?'doi-'+c.doi:'pb-'+c.pb)}
    }:null});
  if(!id) $('#c_noi').onchange=()=>{$('#c_cv').innerHTML=chdOptions($('#c_noi').value,0,'— Cán bộ (không có chức danh) —')};
  bindDupName(c.id); armSnapshot();
}
// Điều chuyển nơi công tác (đội, hoặc trực thuộc phòng) cán bộ đang công tác, hoặc tiếp nhận trở lại (cán bộ đã chuyển đi).
// Cùng lúc có thể thôi các chức danh đang giữ và giao chức danh tại nơi mới.
function moveCb(id){
  const c=cb(id); if(!c) return; const back=isGone(c), cur=back?'':unitOf(c), roles=back?[]:knOf(id);
  const topics=back?[]:cdOfCb(id), n=topics.length, soleLead=topics.filter(t=>leadsOf(t).length===1&&roleIn(t,id)==='c');
  const q=back?lastOut(id):null;
  let touched=false;   // người dùng đã tự chọn chức danh cần thôi
  openModal({title:back?`Tiếp nhận trở lại: ${esc(c.ten)}`:`Điều chuyển: ${esc(c.ten)}`, saveLabel:back?'Tiếp nhận':'Lưu điều chuyển', body:`
    <div class="notice info">${back?`Cán bộ đã chuyển khỏi đơn vị${q?` từ ngày ${dmy(q.ngay)}${q.tu.ten||q.tu.pb?` (trước đó: ${esc(q.tu.ten||q.tu.pb)})`:''}`:''}.`:`Hiện tại: ${cvDoi(c)} · Mã cán bộ ${esc(c.ma)}`}</div>
    <div class="two"><div class="field"><label for="m_noi">${back?'Nơi tiếp nhận':'Nơi công tác mới'} <span class="req">*</span></label><select id="m_noi">${back?'<option value="">— Chọn đội hoặc phòng —</option>':''}${unitOptions(cur,[],' (trực thuộc phòng)')}</select></div>
    <div class="field"><label for="m_cv">Chức danh tại nơi mới</label><select id="m_cv"></select></div></div>
    ${roles.length?`<div class="field"><span class="flabel">Thôi chức danh đang giữ</span>${roles.map(k=>`<label class="check"><input type="checkbox" data-thoi="${k.id}" data-dv="${k.dv}"> ${esc(chdName(k))} ${esc(uName(k.dv))}${k.dv!==cur?' <span class="muted sm">(kiêm nhiệm)</span>':''}</label>`).join('')}
      <span class="help">Chức danh không đánh dấu được giữ nguyên (kiêm nhiệm).</span></div>`:''}
    <div class="two">${dateField('m_ngay','Ngày hiệu lực <span class="req">*</span>','','Không được sau ngày hôm nay.')}${qdField('m_qd')}</div>
    <div class="field"><label for="m_gc">Ghi chú</label><textarea id="m_gc" rows="2"></textarea></div>
    ${n?`<div class="note" id="m_move" hidden><span>Cán bộ đang được phân công <b>${n}</b> chuyên đề. Khi chuyển sang nơi khác:</span>
      <label class="check"><input type="radio" name="mv" value="giu" checked> Giữ nguyên phân công (cán bộ được ghi là “Cán bộ đơn vị khác” ở các chuyên đề đó)</label>
      <label class="check"><input type="radio" name="mv" value="go"> Gỡ cán bộ khỏi tất cả chuyên đề đang phụ trách</label>
      ${soleLead.length?`<span class="sm" id="m_lead" hidden>Nếu gỡ, các chuyên đề sau sẽ không còn cán bộ chủ trì: ${soleLead.map(t=>`<b>${esc(t.ma)}</b>`).join(', ')}.</span>`:''}</div>`:''}`,
    onSave:async()=>{
      const noi=$('#m_noi').value, ngay=$('#m_ngay').value, cvId=+$('#m_cv').value||0;
      const thoi=$$('#mbody [data-thoi]').filter(x=>x.checked).map(x=>+x.dataset.thoi);
      if(!noi) return 'Vui lòng chọn nơi công tác.'; if(!ngay) return 'Vui lòng chọn ngày hiệu lực.';
      if(!back&&noi===cur&&!thoi.length&&!cvId) return 'Vui lòng chọn nơi công tác khác với hiện tại (để giao hoặc thôi chức danh, dùng chức năng Giao chức danh).';
      const mv=document.querySelector('input[name=mv]:checked');
      const r=await W('apiDieuChuyenCanBo',id,{noi,ngay,thoi,chucDanh:cvId,soQd:$('#m_qd').value,ghiChu:$('#m_gc').value},mv&&noi!==cur?mv.value:'giu');
      if(!r) return false; closeModal(); await saved(back?`Đã tiếp nhận trở lại cán bộ ${c.ten}.`:noi!==cur?`Đã ghi nhận điều chuyển cho cán bộ ${c.ten}.`:`Đã cập nhật chức danh cho cán bộ ${c.ten}.`);
      if((back||noi!==cur)&&CD.length) assignCb(id,{ngay,after:1});   // gợi ý phân công chuyên đề ở nơi mới
      return true;
    }});
  const upd=()=>{
    const noi=$('#m_noi').value, keep=$('#m_cv').value;
    $('#m_cv').innerHTML=chdOptions(noi,+keep,'— Không giao chức danh —');
    // mặc định: chuyển đi nơi khác thì thôi chức danh ở nơi cũ
    if(!touched) $$('#mbody [data-thoi]').forEach(x=>x.checked=!!noi&&noi!==cur&&x.dataset.dv===cur);
    if($('#m_move')) $('#m_move').hidden=noi===cur;
    if($('#m_lead')) $('#m_lead').hidden=document.querySelector('input[name=mv]:checked').value!=='go';
  };
  $('#m_noi').onchange=upd; $$('input[name=mv]').forEach(x=>x.onchange=upd);
  $$('#mbody [data-thoi]').forEach(x=>x.addEventListener('change',()=>{touched=true}));
  upd(); armSnapshot();
}
// Giao chức danh (bổ nhiệm, giao phụ trách, kiêm nhiệm) ở bất kỳ phòng, đội nào.
// id: cán bộ (0: chọn trong hộp thoại); preset: đơn vị chọn sẵn ('p3' / 'd5')
function giaoCd(id, preset){
  if(!CHD.length){ toast('Chưa có chức danh. Vui lòng thêm ở trang Quản trị › Danh mục chức danh.'); return }
  const c=id?cb(id):null; if(id&&(!c||isGone(c))) return;
  const key=preset||(c?unitOf(c):'');
  const cbOpts=()=>PB.map(p=>{const ks=['p'+p.id,...doiOfPb(p.id).map(d=>'d'+d.id)];const list=ks.flatMap(k=>k[0]==='p'?cbOfPb(p.id):cbOfDoi(+k.slice(1)));
    return list.length?`<optgroup label="${esc(p.ten)}">${list.map(x=>`<option value="${x.id}" data-s="${esc(cbKey(x))}">${esc(x.ten)} (${esc(x.ma)}) – ${esc(noiName(x))}</option>`).join('')}</optgroup>`:''}).join('');
  openModal({title:c?`Giao chức danh: ${esc(c.ten)}`:`Giao chức danh${key?' – '+esc(uName(key)):''}`, saveLabel:'Giao chức danh', body:`
    ${c?`<div class="notice info">${cvDoi(c)}</div>`:`<div class="field"><label for="g_cb">Cán bộ <span class="req">*</span></label><select id="g_cb"><option value="">— Chọn cán bộ —</option>${cbOpts()}</select>
      <span class="help">Có thể chọn cán bộ ở đơn vị khác (kiêm nhiệm).</span></div>`}
    <div class="two"><div class="field"><label for="g_dv">Phòng hoặc đội <span class="req">*</span></label><select id="g_dv">${unitOptions(key,[],' (cấp phòng)')}</select></div>
    <div class="field"><label for="g_cv">Chức danh <span class="req">*</span></label><select id="g_cv"></select></div></div>
    <div class="note" id="g_has" hidden></div>
    <div class="two">${dateField('g_ngay','Từ ngày <span class="req">*</span>','','Không được sau ngày hôm nay.')}${qdField('g_qd')}</div>
    <div class="field"><label for="g_gc">Ghi chú</label><textarea id="g_gc" rows="2"></textarea></div>`,
    onSave:async()=>{
      const who=c?c.id:+$('#g_cb').value, noi=$('#g_dv').value, cv=+$('#g_cv').value;
      if(!who) return 'Vui lòng chọn cán bộ.'; if(!cv) return 'Vui lòng chọn chức danh.'; if(!$('#g_ngay').value) return 'Vui lòng chọn ngày.';
      const r=await W('apiGiaoChucDanh',who,{chucDanh:cv,noi,ngay:$('#g_ngay').value,soQd:$('#g_qd').value,ghiChu:$('#g_gc').value});
      if(!r) return false; closeModal(); await saved(`Đã giao chức danh ${chd(cv).ten} ${uName(noi)} cho ${cb(who).ten}.`); return true;
    }});
  const upd=()=>{
    const noi=$('#g_dv').value, keep=+$('#g_cv').value;
    $('#g_cv').innerHTML=chdOptions(noi,keep,'— Chọn chức danh —');
    const h=knAt(noi); $('#g_has').hidden=!h.length;
    $('#g_has').innerHTML=h.length?`<span>Đang giữ chức danh ở ${esc(uName(noi))}: ${h.map(k=>`${esc(chdName(k))} ${esc(cb(k.cb).ten)}`).join('; ')}.</span>`:'';
  };
  $('#g_dv').onchange=upd; upd(); armSnapshot();
}
// Thôi một chức danh đang giữ
function thoiCd(kid){
  const k=KN.find(x=>x.id===kid); if(!k) return; const c=cb(k.cb);
  openModal({title:`Thôi chức danh: ${esc(c.ten)}`, saveLabel:'Xác nhận thôi chức danh', body:`
    <div class="notice info"><b>${esc(chdName(k))} ${esc(uName(k.dv))}</b>${k.tu?` · từ ngày ${dmy(k.tu)}`:''}</div>
    <div class="two">${dateField('t_ngay','Ngày thôi <span class="req">*</span>','','Không được sau ngày hôm nay.')}${qdField('t_qd')}</div>
    <div class="field"><label for="t_gc">Ghi chú</label><textarea id="t_gc" rows="2"></textarea></div>`,
    onSave:async()=>{
      if(!$('#t_ngay').value) return 'Vui lòng chọn ngày.';
      const r=await W('apiThoiChucDanh',kid,{ngay:$('#t_ngay').value,soQd:$('#t_qd').value,ghiChu:$('#t_gc').value});
      if(!r) return false; closeModal(); await saved(`Đã ghi nhận ${c.ten} thôi chức danh ${chdName(k)} ${uName(k.dv)}.`); return true;
    }});
  armSnapshot();
}
// Thêm / sửa / xóa chức danh trong danh mục
function editChd(id){
  const x=id?chd(id):{id:0,ten:'',cap:'doi',tr:0}, n=id?KN.filter(k=>k.chd===id).length:0;
  openModal({title:id?'Sửa chức danh':'Thêm chức danh', saveLabel:id?'Lưu thay đổi':'Thêm chức danh', body:`
    <div class="field"><label for="h_ten">Tên chức danh <span class="req">*</span></label><input id="h_ten" value="${esc(x.ten)}" maxlength="80" placeholder="Ví dụ: Phó Trưởng phòng, Phụ trách, Tổ trưởng"></div>
    <div class="field"><label for="h_cap">Dùng cho <span class="req">*</span></label><select id="h_cap" ${n?'disabled':''}><option value="phong" ${x.cap==='phong'?'selected':''}>Phòng</option><option value="doi" ${x.cap==='doi'?'selected':''}>Đội</option></select>
      ${n?`<span class="help">Đang có ${n} cán bộ giữ chức danh này nên không đổi được.</span>`:''}</div>
    <label class="check"><input type="checkbox" id="h_tr" ${x.tr?'checked':''}> <span>Cấp trưởng<br><span class="help">Người giữ chức danh này được coi là người đứng đầu đơn vị (ví dụ: Trưởng phòng, Đội trưởng, Phụ trách).</span></span></label>
    ${id?`<div class="field"><label for="h_tt">Thứ tự hiển thị</label><input id="h_tt" type="number" min="0" value="${CHD.filter(y=>y.cap===x.cap).indexOf(x)+1}"><span class="help">Số nhỏ đứng trước.</span></div>`:''}`,
    onSave:async()=>{
      const ten=$('#h_ten').value.trim(); if(!ten) return 'Vui lòng nhập tên chức danh.';
      const r=await W('apiLuuChucDanh',{id:id||0,ten,cap:$('#h_cap').value,truong:$('#h_tr').checked,thuTu:$('#h_tt')?$('#h_tt').value:''});
      if(!r) return false; closeModal(); await saved(id?`Đã cập nhật chức danh ${ten}.`:`Đã thêm chức danh ${ten}.`); return true;
    },
    delLabel:'Xóa chức danh',
    onDelete:id?async()=>{
      if(!(await confirmBox({title:`Xóa chức danh ${esc(x.ten)}?`,msg:'Chỉ xóa được chức danh không còn ai giữ. Quá trình công tác đã ghi không thay đổi.',ok:'Xóa chức danh',danger:true}))) return;
      const r=await W('apiXoaChucDanh',id); if(r){closeModal(); await saved(`Đã xóa chức danh ${x.ten}.`)}
    }:null});
  armSnapshot();
}
// Phân công chuyên đề cho một cán bộ: ưu tiên chuyên đề của đội / phòng cán bộ đang thuộc; o.after: mở ngay sau khi điều chuyển
function assignCb(id, o){
  o=o||{}; const c=cb(id); if(!c||isGone(c)) return;
  const key=unitOf(c), ownKeys=[key,'p'+c.pb];   // chuyên đề của nơi công tác và của phòng chứa nơi đó
  const free=CD.filter(t=>!t.pc.some(p=>p.cb===id)), mine=free.filter(t=>t.dv.some(k=>ownKeys.includes(k))), other=free.filter(t=>!mine.includes(t));
  const has=cdOfCb(id), dn=esc(noiName(c));
  const row=t=>`<div class="pcrow" data-s="${esc(norm(t.ma+' '+t.ten))}"><label class="check"><input type="checkbox" data-cd="${t.id}"><span><b class="ma">${esc(t.ma)}</b> ${esc(t.ten)}
      <span class="muted sm">· chủ trì: ${esc(uName(t.dv[0]))}</span>${leadsOf(t).length?'':' '+NO_LEAD}</span></label>
    <select data-vt="${t.id}" aria-label="Vai trò ở ${esc(t.ma)}"><option value="p">Phối hợp</option><option value="c" ${leadsOf(t).length?'':'selected'}>Chủ trì</option></select></div>`;
  openModal({title:`Phân công chuyên đề: ${esc(c.ten)}`, saveLabel:'Phân công', cancelLabel:o.after?'Để sau':'Hủy', body:`
    <div class="notice info">${o.after?`Đã ghi nhận ${esc(c.ten)} công tác tại <b>${dn}</b>. `:`${esc(cvOf(c))}, <b>${dn}</b>. `}
      ${has.length?`Đang phụ trách ${has.length} chuyên đề: ${has.map(t=>esc(t.ma)).join(', ')}.`:'Hiện chưa được phân công chuyên đề nào.'}</div>
    <div class="field"><span class="flabel">Chuyên đề của ${dn}</span>${mine.length?`<div class="pclist">${mine.map(row).join('')}</div>`
      :`<p class="empty sm" style="margin:0">${CD.some(t=>t.dv.some(k=>ownKeys.includes(k)))?'Cán bộ đã được phân công mọi chuyên đề của đơn vị.':'Đơn vị chưa phụ trách chuyên đề nào.'}</p>`}</div>
    ${other.length?`<div class="field"><label class="check"><input type="checkbox" id="a_all" data-nosnap="1"> Hiện cả chuyên đề của đơn vị khác (${other.length})</label>
      <div id="a_other" hidden><input id="a_q" type="search" placeholder="Lọc theo mã hoặc tên chuyên đề…" aria-label="Lọc chuyên đề"><div class="pclist">${other.map(row).join('')}</div></div></div>`:''}
    ${dateField('a_ngay','Ngày bắt đầu phụ trách <span class="req">*</span>',o.ngay,'Không được sau ngày hôm nay.')}`,
    onSave:async()=>{
      const list=$$('#mbody [data-cd]').filter(x=>x.checked).map(x=>({cd:+x.dataset.cd,vt:$(`#mbody [data-vt="${x.dataset.cd}"]`).value}));
      if(!list.length) return 'Vui lòng chọn ít nhất một chuyên đề.'; if(!$('#a_ngay').value) return 'Vui lòng chọn ngày bắt đầu phụ trách.';
      const r=await W('apiPhanCongCanBo',id,list,$('#a_ngay').value);
      if(!r) return false; closeModal(); await saved(`Đã phân công ${list.length} chuyên đề cho cán bộ ${c.ten}.`); return true;
    }});
  if($('#a_all')){
    $('#a_all').onchange=()=>{ $('#a_other').hidden=!$('#a_all').checked };
    $('#a_q').oninput=()=>{ const q=norm($('#a_q').value).trim(); $$('#a_other .pcrow').forEach(r=>r.hidden=!!q&&!r.dataset.s.includes(q)) };
  }
  armSnapshot();
}
// Cán bộ chuyển khỏi đơn vị: giữ hồ sơ, quá trình công tác; gỡ mọi phân công
function leaveCb(id){
  const c=cb(id); if(!c||isGone(c)) return;
  const topics=cdOfCb(id), soleLead=topics.filter(t=>leadsOf(t).length===1&&roleIn(t,id)==='c');
  openModal({title:`Chuyển khỏi đơn vị: ${esc(c.ten)}`, saveLabel:'Xác nhận chuyển đi', body:`
    <div class="notice info">Dùng khi cán bộ nghỉ hưu, chuyển công tác ra ngoài đơn vị, thôi việc… Hồ sơ và quá trình công tác vẫn được lưu, tra cứu được trong mục <b>Cán bộ đã chuyển khỏi đơn vị</b> ở trang Cơ cấu tổ chức.</div>
    ${topics.length?`<div class="note"><span>Cán bộ sẽ được gỡ khỏi <b>${topics.length}</b> chuyên đề đang phụ trách: ${topics.map(t=>`${esc(t.ma)} (${roleIn(t,id)==='c'?'chủ trì':'phối hợp'})`).join(', ')}.</span>
      ${soleLead.length?`<span><b>Lưu ý:</b> các chuyên đề sau sẽ không còn cán bộ chủ trì, cần phân công người thay: ${soleLead.map(t=>`<a href="#cd-${t.id}">${esc(t.ma)}</a>`).join(', ')}.</span>`:''}</div>`:''}
    <div class="field"><label for="l_ly">Lý do <span class="req">*</span></label><input id="l_ly" list="l_lylist" placeholder="Chọn hoặc nhập lý do"><datalist id="l_lylist"><option value="Nghỉ hưu"><option value="Chuyển công tác ra ngoài đơn vị"><option value="Thôi việc"></datalist></div>
    <div class="two">${dateField('l_ngay','Ngày hiệu lực <span class="req">*</span>','','Không được sau ngày hôm nay.')}${qdField('l_qd')}</div>
    <div class="field"><label for="l_gc">Ghi chú</label><textarea id="l_gc" rows="2" placeholder="Ví dụ: chuyển đến đơn vị nào"></textarea></div>`,
    onSave:async()=>{
      const ly=$('#l_ly').value.trim(), ngay=$('#l_ngay').value; if(!ly) return 'Vui lòng nhập lý do.'; if(!ngay) return 'Vui lòng chọn ngày hiệu lực.';
      const r=await W('apiChuyenDiCanBo',id,{lyDo:ly,ngay,soQd:$('#l_qd').value,ghiChu:$('#l_gc').value});
      if(!r) return false; closeModal(); await saved(`Đã ghi nhận cán bộ ${c.ten} chuyển khỏi đơn vị${topics.length?`, gỡ khỏi ${topics.length} chuyên đề`:''}.`); return true;
    }});
  armSnapshot();
}
// Sửa / xóa một dòng quá trình công tác (không làm thay đổi đội, chức vụ hiện tại)
function editQt(qid){
  const q=QT.find(x=>x.id===qid); if(!q) return; const c=cb(q.cb);
  openModal({title:`Sửa quá trình công tác: ${esc(c.ten)}`, saveLabel:'Lưu thay đổi', body:`
    <div class="notice info"><b>${esc(QT_LABEL[q.loai])}</b><div>${qtContent(q)}</div></div>
    <p class="help" style="margin:0">Chỉ sửa được ngày, số quyết định, lý do và ghi chú. Nếu ghi nhầm đội hoặc chức vụ, vui lòng xóa dòng này rồi điều chuyển lại.</p>
    <div class="two">${q.loai==='khoi_tao'?`<div class="field"><span class="flabel">Ngày hiệu lực</span><span class="muted">Không xác định (dữ liệu có từ trước, ghi nhận lúc ${esc(fmtTime(q.luc))})</span></div>`:dateField('q_ngay','Ngày hiệu lực <span class="req">*</span>',q.ngay)}${qdField('q_qd',q.qd)}</div>
    ${q.loai==='chuyen_di'?`<div class="field"><label for="q_ly">Lý do <span class="req">*</span></label><input id="q_ly" value="${esc(q.lyDo)}"></div>`:''}
    <div class="field"><label for="q_gc">Ghi chú</label><textarea id="q_gc" rows="2">${esc(q.gc)}</textarea></div>`,
    onSave:async()=>{
      const r=await W('apiSuaQuaTrinh',qid,{ngay:$('#q_ngay')?$('#q_ngay').value:'',soQd:$('#q_qd').value,lyDo:$('#q_ly')?$('#q_ly').value:'',ghiChu:$('#q_gc').value});
      if(!r) return false; closeModal(); await saved('Đã cập nhật quá trình công tác.'); return true;
    },
    delLabel:'Xóa dòng này',
    onDelete:async()=>{
      if(!(await confirmBox({title:'Xóa dòng quá trình công tác?',msg:`Chỉ xóa dòng lịch sử “${esc(QT_LABEL[q.loai])}${q.ngay?` ngày ${dmy(q.ngay)}`:''}”. Đội, chức vụ và trạng thái hiện tại của cán bộ không thay đổi.`,ok:'Xóa dòng',danger:true}))) return;
      const r=await W('apiXoaQuaTrinh',qid); if(r){closeModal(); await saved('Đã xóa dòng quá trình công tác.')}
    }});
  armSnapshot();
}
function editDoi(id, presetPb){
  if(!PB.length){ toast('Vui lòng thêm phòng trước khi thêm đội.'); return }
  const d=id?doi(id):{id:0,ten:'',pb:presetPb||PB[0].id};
  openModal({title:id?'Sửa thông tin đội':'Thêm đội', saveLabel:id?'Lưu thay đổi':'Thêm đội', body:`
    <div class="field"><label for="d_ten">Tên đội <span class="req">*</span></label><input id="d_ten" value="${esc(d.ten)}"><span class="help">Tên đội không được trùng với đội khác, kể cả đội thuộc phòng khác.</span></div>
    <div class="field"><label for="d_pb">Thuộc phòng <span class="req">*</span></label><select id="d_pb">${PB.map(p=>`<option value="${p.id}" ${p.id===d.pb?'selected':''}>${esc(p.ten)}</option>`).join('')}</select>
    ${id?'<span class="help">Khi chuyển đội sang phòng khác, cán bộ và chuyên đề của đội được chuyển theo.</span>':''}</div>`,
    onSave:async()=>{ const ten=$('#d_ten').value.trim(); if(!ten) return 'Vui lòng nhập tên đội.';
      const r=await W('apiLuuDoi',{id:id||0,ten,pb:+$('#d_pb').value}); if(!r) return false; closeModal(); await saved(id?`Đã cập nhật thông tin ${ten}.`:`Đã thêm ${ten}.`, id?null:'doi-'+r.id); return true },
    delLabel:'Xóa đội',
    onDelete:id?async()=>{
      if(!(await confirmBox({title:`Xóa ${esc(d.ten)}?`,msg:'Chỉ xóa được đội không còn cán bộ, chuyên đề và người giữ chức danh của đội. Thao tác này không thể hoàn tác.',ok:'Xóa đội',danger:true}))) return;
      const r=await W('apiXoaDoi',id); if(r){closeModal(); await saved(`Đã xóa ${d.ten}.`,'pb-'+d.pb)}
    }:null});
  armSnapshot();
}
function editPb(id){
  const p=id?pb(id):{id:0,ten:'',vt:''};
  openModal({title:id?'Sửa thông tin phòng':'Thêm phòng', saveLabel:id?'Lưu thay đổi':'Thêm phòng', body:`
    <div class="field"><label for="p_ten">Tên phòng <span class="req">*</span></label><input id="p_ten" value="${esc(p.ten)}"></div>
    <div class="field"><label for="p_vt">Tên viết tắt</label><input id="p_vt" value="${esc(p.vt)}"><span class="help">Ví dụ: TH, NV1. Dùng khi hiển thị gọn.</span></div>`,
    onSave:async()=>{ const ten=$('#p_ten').value.trim(); if(!ten) return 'Vui lòng nhập tên phòng.';
      const r=await W('apiLuuPhong',{id:id||0,ten,vt:$('#p_vt').value}); if(!r) return false; closeModal(); await saved(id?`Đã cập nhật thông tin ${ten}.`:`Đã thêm ${ten}.`, id?null:'pb-'+r.id); return true },
    delLabel:'Xóa phòng',
    onDelete:id?async()=>{
      if(!(await confirmBox({title:`Xóa ${esc(p.ten)}?`,msg:'Chỉ xóa được phòng không còn đội, cán bộ trực thuộc, chuyên đề và người giữ chức danh của phòng. Thao tác này không thể hoàn tác.',ok:'Xóa phòng',danger:true}))) return;
      const r=await W('apiXoaPhong',id); if(r){closeModal(); await saved(`Đã xóa ${p.ten}.`,'tong-quan')}
    }:null});
  armSnapshot();
}
