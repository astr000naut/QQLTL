'use strict';
// Ô chọn có tìm kiếm dùng chung cho mọi <select> (hộp thoại, bộ lọc): khi có hơn COMBO_MIN lựa chọn thì tự gắn ô tìm.
// <select> gốc vẫn giữ nguyên (chỉ ẩn đi): mã khác vẫn đọc .value, gán innerHTML, nghe 'input' / 'change' như cũ.
// Tìm theo chữ hiển thị, tên nhóm (optgroup) và từ khóa phụ ở data-s (mã cán bộ, nơi công tác, chức danh…);
// không phân biệt dấu, hoa thường; nhiều từ thì phải khớp đủ các từ, không cần đúng thứ tự.
const COMBO_MIN = 10;
const COMBO_MAX_SHOW = 300;   // số dòng vẽ tối đa mỗi lần (gõ thêm để thu hẹp)

function comboItems(sel){
  const out=[];
  const add=(o,g)=>{ if(o.tagName==='OPTION') out.push({v:o.value, t:o.textContent, g, dis:o.disabled, k:norm(o.textContent+' '+(g||'')+' '+(o.dataset.s||''))}) };
  for(const n of sel.children){ if(n.tagName==='OPTGROUP') for(const o of n.children) add(o,n.label); else add(n,'') }
  return out;
}
const comboCount = sel=>comboItems(sel).filter(x=>x.v!=='').length;

function comboAttach(sel){
  if(sel.dataset.combo||sel.multiple||sel.dataset.nocombo) return;
  sel.dataset.combo='1';
  const box=document.createElement('div'); box.className='combo';
  const inp=document.createElement('input');
  inp.type='search'; inp.autocomplete='off'; inp.dataset.nosnap='1';
  inp.setAttribute('role','combobox'); inp.setAttribute('aria-autocomplete','list'); inp.setAttribute('aria-expanded','false');
  const list=document.createElement('div'); list.className='picker combo-list'; list.hidden=true; list.setAttribute('role','listbox');
  if(sel.id){ inp.id=sel.id+'__q'; list.id=sel.id+'__l'; inp.setAttribute('aria-controls',list.id) }
  box.append(inp,list); sel.after(box);
  let items=[], shown=[], act=-1, open=false;

  const label=()=>{ const o=sel.options[sel.selectedIndex]; return o?o.textContent:'' };
  const placeholder=()=>{ const o=[...sel.options].find(x=>x.value===''); return (o?o.textContent:'— Chọn —')+' (gõ để tìm)' };
  const sync=()=>{
    items=comboItems(sel);
    const on=items.filter(x=>x.v!=='').length>COMBO_MIN;
    sel.classList.toggle('combo-src',on); box.hidden=!on;
    inp.disabled=sel.disabled;
    const lab=sel.id&&document.querySelector(`label[for="${sel.id}"]`);
    if(lab) lab.htmlFor=on?inp.id:sel.id;
    inp.setAttribute('aria-label',sel.getAttribute('aria-label')||(lab?lab.textContent.replace('*','').trim():'Chọn'));
    inp.placeholder=placeholder();
    if(!open) inp.value=sel.value===''?'':label();
    if(open) draw();
  };
  const draw=()=>{
    const q=norm(inp.value.trim()).split(/\s+/).filter(Boolean);
    // khi vừa mở (ô đang hiện đúng lựa chọn hiện tại) thì hiện đủ danh sách
    const all=!q.length||inp.value===label();
    shown=items.filter(x=>!x.dis&&(all||q.every(w=>x.k.includes(w))));
    const more=shown.length-COMBO_MAX_SHOW; shown=shown.slice(0,COMBO_MAX_SHOW);
    if(act>=shown.length) act=shown.length-1;
    let g=null, h='';
    shown.forEach((x,i)=>{
      if(x.g!==g){ g=x.g; if(g) h+=`<div class="grp">${esc(g)}</div>` }
      h+=`<button type="button" class="opt${i===act?' on':''}${x.v===sel.value?' cur':''}" role="option" aria-selected="${x.v===sel.value}" data-i="${i}" tabindex="-1"><span>${esc(x.t)}</span></button>`;
    });
    if(more>0) h+=`<div class="opt muted sm">Còn ${more} lựa chọn khác: gõ thêm để thu hẹp…</div>`;
    list.innerHTML=h||'<div class="opt muted">Không tìm thấy lựa chọn phù hợp.</div>';
    list.querySelectorAll('[data-i]').forEach(b=>b.addEventListener('mousedown',e=>{e.preventDefault();pick(shown[+b.dataset.i])}));
    const a=list.querySelector('.opt.on'); if(a&&a.scrollIntoView) a.scrollIntoView({block:'nearest'});
  };
  const show=()=>{
    if(open||inp.disabled) return; open=true; list.hidden=false; inp.setAttribute('aria-expanded','true');
    items=comboItems(sel); act=Math.max(0,items.filter(x=>!x.dis).findIndex(x=>x.v===sel.value)); draw();
    if(typeof inp.select==='function') inp.select();
  };
  const hide=()=>{ if(!open) return; open=false; list.hidden=true; inp.setAttribute('aria-expanded','false'); inp.value=sel.value===''?'':label() };
  const pick=x=>{
    if(!x) return;
    const changed=sel.value!==x.v; sel.value=x.v; hide();
    if(changed){ sel.dispatchEvent(new Event('input',{bubbles:true})); sel.dispatchEvent(new Event('change',{bubbles:true})) }
  };

  inp.addEventListener('mousedown',()=>{ if(document.activeElement===inp) open?hide():show() });
  inp.addEventListener('focus',()=>show());
  inp.addEventListener('blur',()=>hide());
  list.addEventListener('mousedown',e=>e.preventDefault());   // bấm thanh cuộn của danh sách không làm mất focus ô tìm
  inp.addEventListener('input',()=>{ if(!open) show(); act=0; draw() });
  inp.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){ e.preventDefault(); if(!open){show();return} act=Math.min(shown.length-1,Math.max(0,act+(e.key==='ArrowDown'?1:-1))); draw() }
    else if(e.key==='Enter'){ if(open){ e.preventDefault(); pick(shown[act]) } }
    else if(e.key==='Escape'){ if(open){ e.preventDefault(); e.stopPropagation(); hide() } }
    else if(e.key==='Tab'){ hide() }
  });
  sel.addEventListener('change',()=>{ if(!open) inp.value=sel.value===''?'':label() });
  new MutationObserver(sync).observe(sel,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['disabled']});
  sync();
}

// tự gắn cho mọi <select> mới xuất hiện trên trang
function comboScan(root){
  if(!root||root.nodeType!==1) return;
  if(root.tagName==='SELECT') comboAttach(root);
  else root.querySelectorAll('select').forEach(comboAttach);
}
if(typeof MutationObserver==='function'&&document.body){
  new MutationObserver(ms=>{ for(const m of ms) for(const n of m.addedNodes) comboScan(n) }).observe(document.body,{childList:true,subtree:true});
  comboScan(document.body);
}
