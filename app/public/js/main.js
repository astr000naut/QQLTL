'use strict';
// Khởi động
/* ===== Khởi động ===== */
async function boot(){
  token=readToken();
  if(!token){ D=null; return }
  const r=await api('apiTaiDuLieu',token);
  if(r){ D=r; index(); }
}
(async()=>{ await boot(); if(!token && location.hash!=='#dang-nhap') location.hash='dang-nhap'; route(); })();
