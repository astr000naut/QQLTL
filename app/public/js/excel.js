'use strict';
// Xuất Excel (SheetJS)
/* ===== Excel ===== */
const HDR = {
  coCau:['Phòng','Tên viết tắt','Đội'], canBo:['Họ và tên','Chức vụ','Đội (để trống nếu đã chuyển đi)','Mã cán bộ (để trống thì hệ thống tự cấp)','Trạng thái (để trống nếu đang công tác; ghi "Đã chuyển đi" nếu đã chuyển khỏi đơn vị)'],
  chuyenDe:['Mã chuyên đề','Tên chuyên đề','Lĩnh vực','Đội phụ trách (đội ghi đầu tiên là đội chủ trì; nhiều đội cách nhau bằng dấu ;)','Ghi chú'], phanCong:['Mã chuyên đề','Họ và tên','Đội','Vai trò (Chủ trì/Phối hợp)','Mã cán bộ (nếu ghi thì dùng mã để xác định cán bộ)']
};
function needXlsx(){ if(typeof XLSX==='undefined'){ toast('Chưa tải được thư viện Excel. Vui lòng tải lại trang và thử lại.'); return false } return true }
function saveWorkbook(sheets, file){
  if(!needXlsx()) return;
  const wb=XLSX.utils.book_new();
  sheets.forEach(([name,rows,widths])=>{ const ws=XLSX.utils.aoa_to_sheet(rows); ws['!cols']=(widths||[]).map(w=>({wch:w})); XLSX.utils.book_append_sheet(wb,ws,name) });
  XLSX.writeFile(wb,file);
}
const today = ()=>{const d=new Date(),z=n=>String(n).padStart(2,'0');return `${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`};
function templateSheets(data){
  return [['Cơ cấu',[HDR.coCau,...data.coCau],[28,14,30]],['Cán bộ',[HDR.canBo,...data.canBo],[28,14,30,16,22]],
    ['Chuyên đề',[HDR.chuyenDe,...data.chuyenDe],[14,48,20,50,30]],['Phân công',[HDR.phanCong,...data.phanCong],[14,28,30,24,16]]];
}
function exportTemplate(){
  saveWorkbook(templateSheets({
    coCau:[['Phòng Nghiệp vụ 1','NV1','Đội 1'],['Phòng Nghiệp vụ 1','','Đội 2']],
    canBo:[['Nguyễn Văn A','Đội trưởng','Đội 1','CB0001',''],['Trần Thị B','Cán bộ','Đội 1','CB0002',''],['Lê Văn C','Đội phó','Đội 2','CB0003',''],['Nguyễn Văn A','Cán bộ','Đội 2','CB0004',''],['Phạm Văn D','Cán bộ','','CB0005','Đã chuyển đi']],
    chuyenDe:[['CĐ-01','Tên chuyên đề ví dụ','Lĩnh vực','Đội 1',''],['CĐ-02','Chuyên đề do Đội 1 chủ trì, Đội 2 phối hợp','','Đội 1; Đội 2','']],
    phanCong:[['CĐ-01','Nguyễn Văn A','Đội 1','Chủ trì','CB0001'],['CĐ-01','Trần Thị B','','Phối hợp',''],['CĐ-02','Lê Văn C','','Chủ trì',''],['CĐ-02','Nguyễn Văn A','','Phối hợp','CB0004']]
  }), 'mau-nhap-phan-cong.xlsx');
}
function exportAll(){
  const coCau=[]; PB.forEach(p=>{const ds=doiOfPb(p.id); if(!ds.length) coCau.push([p.ten,p.vt,'']); else ds.forEach(d=>coCau.push([p.ten,p.vt,d.ten]))});
  const phanCong=[]; CD.forEach(c=>c.pc.forEach(p=>{const x=cb(p.cb); phanCong.push([c.ma,x.ten,doi(x.doi).ten,p.vt==='c'?'Chủ trì':'Phối hợp',x.ma])}));
  const sheets=templateSheets({coCau, canBo:CBX.map(c=>[c.ten,CV[c.cv],isGone(c)?'':doi(c.doi).ten,c.ma,isGone(c)?'Đã chuyển đi':'']),
    chuyenDe:CD.map(c=>[c.ma,c.ten,c.lv,c.dois.map(d=>doi(d).ten).join('; '),c.mota]), phanCong});
  // trang tính chỉ để đọc, bị bỏ qua khi nhập lại (quá trình công tác được giữ theo mã cán bộ)
  sheets.push(['Quá trình công tác',[['Mã cán bộ','Họ và tên','Ngày hiệu lực','Nội dung','Từ đội','Từ phòng','Chức vụ cũ','Đến đội','Đến phòng','Chức vụ mới','Số quyết định','Lý do','Ghi chú'],
    ...QT.map(q=>{const c=cb(q.cb)||{};return [c.ma,c.ten,dmy(q.ngay),QT_LABEL[q.loai],q.tu.ten,q.tu.pb,CV[q.tu.cv]||'',q.den.ten,q.den.pb,CV[q.den.cv]||'',q.qd,q.lyDo,q.gc]})],[14,26,14,20,20,24,14,20,24,14,18,26,30]]);
  saveWorkbook(sheets, 'phan-cong-toan-bo-'+today()+'.xlsx');
}
function exportCds(ids, name){
  const list=ids.map(cd).filter(Boolean);
  saveWorkbook([['Chuyên đề',[['Mã chuyên đề','Tên chuyên đề','Lĩnh vực','Đội chủ trì','Đội phối hợp','Thuộc phòng','Cán bộ chủ trì','Cán bộ phối hợp','Ghi chú'],
    ...list.map(c=>[c.ma,c.ten,c.lv,doi(c.dois[0]).ten,c.dois.slice(1).map(d=>doi(d).ten).join('; '),[...new Set(c.dois.map(d=>pb(doi(d).pb).ten))].join('; '),
      leadsOf(c).map(cbName).join('; '),cosOf(c).map(cbName).join('; '),c.mota||''])],[14,50,20,30,30,28,30,40,30]]], name+'-'+today()+'.xlsx');
}
let lastList = [], lastName = 'chuyen-de';
function exportList(){ exportCds(lastList, lastName) }
const slug = s=>norm(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
