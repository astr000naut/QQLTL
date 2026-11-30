'use strict';
// Điều hướng theo #hash, sự kiện toàn trang
/* ===== Điều hướng ===== */
const NAV=[['tong-quan','Tra cứu'],['chuyen-de','Chuyên đề'],['co-cau','Cơ cấu tổ chức'],['so-do','Sơ đồ tổ chức']];
const ADMIN_NAV=[['nhap-du-lieu','Nhập dữ liệu từ Excel'],['chuc-danh','Danh mục chức danh'],['nhat-ky','Nhật ký hệ thống'],['tai-khoan','Quản lý tài khoản']];
const ALIAS={'nhap-excel':'nhap-du-lieu'};
function route(){
  closeModal(true); closeConfirm(false); closeMenus();
  let h=(location.hash||'#tong-quan').slice(1);
  let arg=''; const qi=h.indexOf('?'); if(qi>=0){arg=h.slice(qi+1);h=h.slice(0,qi)}
  if(ALIAS[h]){ h=ALIAS[h]; history.replaceState(null,'','#'+h); }
  document.body.classList.toggle('anon', !token);
  document.body.classList.toggle('is-admin', isAdmin());
  $('#whoami').textContent = D&&D.me ? (isAdmin()?'Quản trị viên':'Tài khoản tra cứu') : '';
  $('#userList').innerHTML = D&&D.me ? `<div class="who">Đăng nhập với tên <b>${esc(D.me.username)}</b></div>${isAdmin()?'<a href="#tai-khoan">Đổi mật khẩu</a>':''}<div class="sep"></div><button type="button" ${act('logout')}>Đăng xuất</button>` : '';
  const d=new Date(); $('#printdate').textContent=`Ngày in: ngày ${d.getDate()} tháng ${d.getMonth()+1} năm ${d.getFullYear()}`;
  let html, key=h;
  if(!token){ html=V['dang-nhap'](); key='dang-nhap'; }
  else if(!D){ html = h==='doi-mat-khau' ? V['doi-mat-khau']() : '<p class="empty">Đang tải dữ liệu…</p>'; }
  else {
    const m=h.match(/^(cd|cb|doi|pb)-(\d+)$/);
    if(m){ html=V[m[1]](+m[2]); key={cd:'chuyen-de',cb:'co-cau',doi:'co-cau',pb:'co-cau'}[m[1]]; }
    else if(NAV.some(n=>n[0]===h) || h==='doi-mat-khau') html=V[h](arg);
    else if(ADMIN_NAV.some(n=>n[0]===h)) html=isAdmin()?V[h]():`<div class="panel" style="max-width:560px;margin:32px auto;text-align:center"><h2>Không có quyền truy cập</h2><p class="muted">Chức năng này chỉ dành cho quản trị viên.</p><a class="btn" href="#tong-quan">Về trang chủ</a></div>`;
    else { html=V['tong-quan'](); key='tong-quan'; }
  }
  const adminOn=ADMIN_NAV.some(n=>n[0]===key);
  $('#nav').innerHTML=NAV.map(([k,t])=>`<a href="#${k}" class="${k===key?'on':''}">${t}</a>`).join('')
    +(isAdmin()?`<details class="menu ${adminOn?'on':''}" id="adminMenu"><summary>Quản trị</summary><div class="mlist">${ADMIN_NAV.map(([k,t])=>`<a href="#${k}">${t}</a>`).join('')}<div class="sep"></div><button type="button" ${act('downloadBackup')}>Tải bản sao lưu dữ liệu</button></div></details>`:'');
  $('#view').innerHTML=html;
  document.body.classList.toggle('wide', key==='so-do'); document.body.classList.remove('hdr-hide');
  const on=$('#nav .on'); if(on&&isPhone()) $('#nav').scrollLeft=Math.max(0,on.offsetLeft-$('#nav').offsetLeft-24);   // mục đang xem luôn thấy được
  document.title=(()=>{const t=$('#view h1');return (t&&key!=='tong-quan'?t.textContent.trim()+' – ':'')+'Phân công chuyên đề'})();
  $('#hsearchWrap').hidden=key==='tong-quan'||key==='dang-nhap'; $('#hdrop').hidden=true; $('#hsearch').value='';
  navHint(); hdrSize();
  bindView(h); window.scrollTo(0,0);
}
function bindView(h){
  const bq=$('#bigq'); if(bq) bindSearch(bq,$('#bigres'));
  if($('#sdtree')) bindSoDo();
  if($('#ft')){['#fq','#fpb','#fdoi','#flv','#fnl'].forEach(s=>$(s).addEventListener('input',renderCdTable));renderCdTable()}
  if($('#pbf')) $('#pbf').querySelectorAll('button').forEach(b=>b.onclick=()=>{
    $('#pbf').querySelectorAll('button').forEach(x=>x.classList.toggle('on',x===b));
    $$('#pbt tr[data-dv]').forEach(tr=>tr.hidden=!!b.dataset.d&&!tr.dataset.dv.split(',').includes(b.dataset.d));
    lastList=$$('#pbt tr[data-dv]').filter(tr=>!tr.hidden).map(tr=>+tr.dataset.href.slice(3));
  });
  if($('#ccq')){
    $('#openAll').onclick=()=>$$('details.od').forEach(d=>d.open=true);
    $('#closeAll').onclick=()=>$$('details.od').forEach(d=>d.open=false);
    $('#ccq').addEventListener('input',e=>{
      const q=norm(e.target.value.trim()); let any=false;
      $$('section.org').forEach(sec=>{
        const pbHit=!q||sec.dataset.s.includes(q); let n=0;
        sec.querySelectorAll('details.od').forEach(d=>{const hit=pbHit||d.dataset.s.includes(q);d.hidden=!hit;if(hit)n++;d.open=!!q&&!pbHit&&hit;
          d.querySelectorAll('tr[data-s]').forEach(tr=>tr.style.background=q&&!pbHit&&tr.dataset.s.includes(q)?'var(--lead-soft)':'')});
        sec.hidden=!(pbHit||n); if(!sec.hidden) any=true;
      });
      $('#ccnone').hidden=any;
    });
  }
  $$('[data-show]').forEach(b=>b.onclick=()=>{const i=document.getElementById(b.dataset.show);const s=i.type==='password';i.type=s?'text':'password';b.textContent=s?'Ẩn':'Hiện'});
  if($('#loginF')) $('#loginF').onsubmit=async e=>{
    e.preventDefault(); $('#lerr').textContent='';
    const r=await rawApi('apiLogin',$('#lu').value.trim(),$('#lp').value,$('#lr').checked);
    if(!r.ok){ $('#lerr').textContent=r.error; return }
    saveToken(r.data.token, $('#lr').checked && r.data.vaiTro==='khach');
    if(r.data.mustChange){ D=null; location.hash='doi-mat-khau'; route(); return }
    await boot(); location.hash='tong-quan'; route();
  };
  if($('#pwF')) $('#pwF').onsubmit=async e=>{
    e.preventDefault(); const err=$('#pwErr'); err.textContent='';
    if($('#pw1').value!==$('#pw2').value){ err.textContent='Hai lần nhập mật khẩu mới không khớp nhau.'; return }
    const r=await rawApi('apiChangePassword',token,$('#pw0').value,$('#pw1').value);
    if(!r.ok){ err.textContent=r.error; return }
    saveToken(r.data.token,false); await boot(); toast('Đã đổi mật khẩu thành công.'); location.hash='tong-quan'; route();
  };
  if($('#guestF')) $('#guestF').onsubmit=async e=>{
    e.preventDefault(); const r=await rawApi('apiDatMatKhauKhach',token,$('#gp').value);
    if(!r.ok){ $('#gErr').textContent=r.error; return } $('#gErr').textContent=''; $('#gp').value=''; toast('Đã đặt mật khẩu mới cho tài khoản tra cứu.');
  };
  if($('#dz')){
    const dz=$('#dz');
    $('#xf').onchange=e=>{handleFile(e.target.files[0]);e.target.value=''};
    ['dragenter','dragover'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add('over')}));
    ['dragleave','drop'].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove('over')}));
    dz.addEventListener('drop',e=>handleFile(e.dataTransfer.files[0]));
    if(IMP){ $('#fname').textContent='Đã chọn: '+IMP.name; renderImp(); }
  }
  if(h==='nhat-ky'&&D&&isAdmin()) loadLog();
}
function closeMenus(except){ $$('details.menu[open]').forEach(d=>{ if(d!==except) d.open=false }) }
bindSearch($('#hsearch'),$('#hdrop'));
/* Các thao tác được phép gọi qua data-act (xem act() trong ui.js) */
const ACTIONS = ['logout','downloadBackup','exportTemplate','exportAll','exportList','print','openGone',
  'editPb','editDoi','editCb','editCd','moveCb','leaveCb','assignCb','editQt','giaoCd','thoiCd','editChd'];
document.addEventListener('click',e=>{
  const a=e.target.closest('[data-act]');
  if(a && ACTIONS.includes(a.dataset.act)) globalThis[a.dataset.act](...JSON.parse(a.dataset.args||'[]'));
  if(!e.target.closest('.hsearch'))$('#hdrop').hidden=true;
  const m=e.target.closest('details.menu'); closeMenus(m);
  if(m && e.target.closest('.mlist a,.mlist button')) m.open=false;
  const tr=e.target.closest('tr[data-href]');
  if(tr && !e.target.closest('a,button,input,select,label')) location.hash=tr.dataset.href;
});
document.addEventListener('toggle',e=>{ // đặt vị trí menu thả xuống để không tràn ra ngoài màn hình
  const m=e.target; if(!(m.matches&&m.matches('details.menu'))||!m.open) return;
  const l=m.querySelector('.mlist'); if(!l) return;
  l.style.top=l.style.left=l.style.right='';
  if(isPhone()) return;                        // điện thoại: menu hiện ở đáy màn hình (app.css)
  if(m.closest('nav.main')){                   // menu quản trị trong thanh điều hướng cuộn ngang: đặt theo nút
    const r=m.querySelector('summary').getBoundingClientRect();
    l.style.top=(r.bottom+4)+'px'; l.style.left=Math.max(8,Math.min(r.right-230,innerWidth-238))+'px'; return;
  }
  if(l.getBoundingClientRect().left<8){ l.style.right='auto'; l.style.left='0' }   // nút nằm sát mép trái: mở menu sang phải
},true);
document.addEventListener('keydown',e=>{
  if(e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)&&D&&!$('#modalRoot').innerHTML){e.preventDefault();($('#bigq')||$('#hsearch')).focus()}
  if(e.key==='Escape'){ if($('#confirmRoot').innerHTML) closeConfirm(false); else if($('#modalRoot').innerHTML) tryCloseModal(); $('#hdrop').hidden=true; closeMenus(); }
});
// Điện thoại: đầu trang (tiêu đề, ô tìm, thanh điều hướng) ẩn khi cuộn xuống, hiện lại khi cuộn lên
let lastY=0;
window.addEventListener('scroll',()=>{
  if($('#adminMenu')&&$('#adminMenu').open&&!isPhone()) closeMenus();
  const y=window.scrollY||0, b=document.body;
  if(!isPhone()||y<80||document.activeElement===$('#hsearch')||document.querySelector('details.menu[open]')){ b.classList.remove('hdr-hide'); lastY=y; return }
  if(Math.abs(y-lastY)<8) return;
  b.classList.toggle('hdr-hide', y>lastY); lastY=y;
},{passive:true});
// làm mờ mép phải thanh điều hướng khi còn mục bị khuất; ghi chiều cao đầu trang cho scroll-padding (cuộn tới mục không bị che)
function navHint(){ const n=$('#nav'); if(n&&n.parentNode&&n.parentNode.classList) n.parentNode.classList.toggle('more', n.scrollWidth-n.scrollLeft-n.clientWidth>4) }
function hdrSize(){ const h=$('header.top'); if(h&&h.offsetHeight&&document.documentElement) document.documentElement.style.setProperty('--hdr-h',h.offsetHeight+'px') }
$('#nav').addEventListener('scroll',navHint,{passive:true});
window.addEventListener('resize',()=>{navHint();hdrSize()});
window.addEventListener('hashchange',route);
async function logout(){ if(token) await rawApi('apiLogout',token); clearToken(); IMP=null; PB=DOI=CB=CBX=CD=QT=[]; location.hash='dang-nhap'; route(); }
// giữ phiên khi người dùng chỉ đọc (không gọi máy chủ): báo hoạt động tối đa mỗi 60 giây
let lastPing=0;
['click','keydown','scroll'].forEach(ev=>addEventListener(ev,()=>{ if(!token||Date.now()-lastPing<60000) return; lastPing=Date.now(); rawApi('apiPing',token).then(r=>{ if(r&&r.auth){ clearToken(); toast(r.error); route(); } }) },{passive:true}));
