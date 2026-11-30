'use strict';
// Trạng thái, gọi máy chủ, truy vấn dữ liệu đã tải
/* ===== Trạng thái ===== */
// CB: cán bộ đang công tác; CBX: mọi cán bộ (kể cả đã chuyển đi); LS: lượt phân công đã kết thúc
// CHD: danh mục chức danh; KN: chức danh đang giữ (một người giữ được nhiều chức danh ở nhiều phòng, đội)
let D = null, PB = [], DOI = [], CB = [], CBX = [], CD = [], QT = [], LS = [], CHD = [], KN = [], token = null, IMP = null;
const $ = s=>document.querySelector(s);
const $$ = s=>[...document.querySelectorAll(s)];
const esc = s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const norm = s=>String(s==null?'':s).normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase();
// màn hình điện thoại (cùng ngưỡng với @media(max-width:720px) trong app.css)
const isPhone = ()=>typeof matchMedia==='function'&&matchMedia('(max-width:720px)').matches;
const isAdmin = ()=>!!(D && D.me && D.me.vaiTro==='quan_tri');
function readToken(){ try{ return localStorage.getItem('pc-token') || sessionStorage.getItem('pc-token') }catch(e){ return null } }
function saveToken(t, persist){ try{ localStorage.removeItem('pc-token'); sessionStorage.removeItem('pc-token'); (persist?localStorage:sessionStorage).setItem('pc-token', t) }catch(e){} token=t }
function clearToken(){ try{ localStorage.removeItem('pc-token'); sessionStorage.removeItem('pc-token') }catch(e){} token=null; D=null }

/* ===== Gọi máy chủ ===== */
let nBusy = 0;
function busy(n){ nBusy=Math.max(0,nBusy+n); document.body.classList.toggle('busy', nBusy>0) }
function rawApi(fn, ...args){
  busy(1);
  return fetch('api/'+fn, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(args)})
    .then(r=>r.json())
    .catch(()=>({ok:false, error:'Không kết nối được máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.'}))
    .then(r=>{ busy(-1); return r });
}
async function api(fn, ...args){
  const r = await rawApi(fn, ...args);
  if (r.ok) return r.data;
  if (r.auth) { clearToken(); toast(r.error); route(); }
  else if (r.mustChange) { toast(r.error); location.hash = 'doi-mat-khau'; route(); }
  else if (r.stale) { await reload(); closeModal(); toast(r.error); route(); }
  else toast(r.error);
  return null;
}
const W = (fn, ...args) => api(fn, token, D.ver, ...args);   // thao tác ghi: kèm phiên bản dữ liệu
function index(){ PB=D.pb; DOI=D.doi; CBX=D.cb; CB=CBX.filter(c=>!isGone(c)); CD=D.cd; QT=D.qt||[]; LS=D.ls||[]; CHD=D.chd||[]; KN=D.kn||[] }
async function reload(){ const r = await api('apiTaiDuLieu', token); if (r) { D=r; index(); } return !!r }
async function saved(msg, hash){ if (await reload()) { toast(msg); if (hash && location.hash!=='#'+hash) location.hash = hash; else route(); } }
function toast(msg){ const t=document.createElement('div'); t.className='toast'; t.setAttribute('role','status'); t.textContent=msg; $('#toastRoot').append(t); setTimeout(()=>t.remove(), 3500) }

/* ===== Truy vấn dữ liệu ===== */
const pb = id=>PB.find(x=>x.id===id), doi = id=>DOI.find(x=>x.id===id), cb = id=>CBX.find(x=>x.id===id), cd = id=>CD.find(x=>x.id===id);
const isGone = c=>c.tt==='da_chuyen_di';
const qtOf = id=>QT.filter(q=>q.cb===id);
const lastOut = id=>qtOf(id).filter(q=>q.loai==='chuyen_di').pop();
// tên cán bộ kèm mã khi có người trùng họ tên (dùng cho file Excel, danh sách in)
const cbName = id=>{const c=cb(id); if(!c) return ''; return CBX.some(x=>x.id!==c.id&&norm(x.ten)===norm(c.ten))?`${c.ten} (${c.ma})`:c.ten};
const nextMa = ()=>{let n=0; CBX.forEach(c=>{const m=/^CB(\d+)$/i.exec(c.ma); if(m) n=Math.max(n,+m[1])}); return 'CB'+String(n+1).padStart(4,'0')};
const dmy = s=>s?`${s.slice(8,10)}/${s.slice(5,7)}/${s.slice(0,4)}`:'';
/* Đơn vị: khóa 'p3' (phòng id 3) hoặc 'd5' (đội id 5); nơi công tác của cán bộ là một đội, hoặc phòng khi không ở đội nào */
const unitOf = c=>c.doi?'d'+c.doi:'p'+c.pb;
const uObj = k=>k&&k[0]==='d'?doi(+k.slice(1)):k&&k[0]==='p'?pb(+k.slice(1)):null;
const uName = k=>(uObj(k)||{}).ten||'';
const uPb = k=>k&&k[0]==='d'?(doi(+k.slice(1))||{}).pb:k?+k.slice(1):0;   // phòng chứa đơn vị
const noiName = c=>uName(unitOf(c));
/* Chức danh */
const chd = id=>CHD.find(x=>x.id===id);
const chdName = k=>(chd(k.chd)||{}).ten||'';
const knOf = id=>KN.filter(k=>k.cb===id);
// từ khóa tìm cán bộ: họ tên, mã, nơi công tác, chức danh đang giữ (cả kiêm nhiệm)
const cbKey = x=>[x.ten,x.ma,noiName(x),...knOf(x.id).map(k=>chdName(k)+' '+uName(k.dv))].join(' ');
const knAt = key=>KN.filter(k=>k.dv===key);
const headsAt = key=>knAt(key).filter(k=>(chd(k.chd)||{}).tr);
const rolesAt = (id,key)=>KN.filter(k=>k.cb===id&&k.dv===key).map(chdName);
const rank = (id,key)=>{const i=KN.filter(k=>k.cb===id&&k.dv===key).map(k=>CHD.findIndex(x=>x.id===k.chd));return i.length?Math.min(...i):999};
// viết tắt chức danh: Đội trưởng → ĐT, Phó Trưởng phòng → PTP
const abbr = t=>String(t||'').split(/\s+/).filter(Boolean).map(w=>w[0].toUpperCase()).join('');
// tên chức danh cũ (mã trước bản 2.4) trong quá trình công tác
const cvT = s=>({DT:'Đội trưởng',DP:'Đội phó',CB:''})[s]??(s||'');
const byRank = key=>(a,b)=>rank(a.id,key)-rank(b.id,key);
const doiOfPb = id=>DOI.filter(d=>d.pb===id);
const cbOfDoi = id=>CB.filter(c=>c.doi===id).sort(byRank('d'+id));
const cbOfPb = id=>CB.filter(c=>c.pb===id&&!c.doi).sort(byRank('p'+id));   // cán bộ trực thuộc phòng (không ở đội nào)
const cdOfDoi = id=>CD.filter(c=>c.dv.includes('d'+id));
const cdOfPb = id=>CD.filter(c=>c.dv.some(k=>uPb(k)===id));
const cdOfCb = id=>CD.filter(c=>c.pc.some(p=>p.cb===id));
const roleIn = (c,id)=>{const p=c.pc.find(p=>p.cb===id);return p&&p.vt};
const leadsOf = c=>c.pc.filter(p=>p.vt==='c').map(p=>p.cb);
const cosOf = c=>c.pc.filter(p=>p.vt==='p').map(p=>p.cb);
// cán bộ thuộc (hoặc giữ chức danh ở) một trong các đơn vị `keys`; đơn vị là phòng thì gồm cả cán bộ các đội của phòng
const inUnits = (x,keys)=>{const mine=[unitOf(x),...knOf(x.id).map(k=>k.dv)];return keys.some(k=>mine.includes(k)||k==='p'+x.pb)};
const isOut = (c,id)=>!inUnits(cb(id),c.dv);
const truongOf = id=>{const h=headsAt('d'+id)[0];return h&&cb(h.cb)};
const memberCount = pid=>CB.filter(c=>c.pb===pid).length;
const noLead = ()=>CD.filter(c=>!c.pc.some(p=>p.vt==='c'));
const idleCb = ()=>CB.filter(c=>!cdOfCb(c.id).length);   // cán bộ đang công tác chưa được phân công chuyên đề nào
const lsOfCb = id=>LS.filter(x=>x.cb===id), lsOfCd = id=>LS.filter(x=>x.cd===id);
const pcSince = (c,id)=>{const p=c.pc.find(p=>p.cb===id);return p&&p.tu||''};
const totalPc = ()=>CD.reduce((s,c)=>s+c.pc.length,0);
