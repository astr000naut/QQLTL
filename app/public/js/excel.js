'use strict';
// Xuất Excel (SheetJS)
/* ===== Excel ===== */
const HDR = {
  coCau:['Phòng','Tên viết tắt','Đội'],
  canBo:['Họ và tên','Chức vụ (chức danh tại nơi công tác, ví dụ: Đội trưởng, Trưởng phòng; để trống nếu là cán bộ; nhiều chức danh cách nhau bằng dấu ;)','Đội (để trống nếu trực thuộc phòng hoặc đã chuyển đi)','Mã cán bộ (để trống thì hệ thống tự cấp)','Trạng thái (để trống nếu đang công tác; ghi "Đã chuyển đi" nếu đã chuyển khỏi đơn vị)','Phòng (chỉ cần ghi với cán bộ trực thuộc phòng, không ở đội nào)'],
  chuyenDe:['Mã chuyên đề','Tên chuyên đề','Lĩnh vực','Đơn vị phụ trách (tên phòng hoặc đội; đơn vị ghi đầu tiên chủ trì; nhiều đơn vị cách nhau bằng dấu ;)','Ghi chú'],
  phanCong:['Mã chuyên đề','Họ và tên','Đội (hoặc phòng, với cán bộ trực thuộc phòng)','Vai trò (Chủ trì/Phối hợp)','Mã cán bộ (nếu ghi thì dùng mã để xác định cán bộ)'],
  kiemNhiem:['Mã cán bộ','Họ và tên','Chức danh','Phòng hoặc đội giữ chức danh','Từ ngày (ngày/tháng/năm, có thể để trống)']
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
  return [['Cơ cấu',[HDR.coCau,...data.coCau],[28,14,30]],['Cán bộ',[HDR.canBo,...data.canBo],[28,22,30,16,22,28]],
    ['Chuyên đề',[HDR.chuyenDe,...data.chuyenDe],[14,48,20,50,30]],['Phân công',[HDR.phanCong,...data.phanCong],[14,28,30,24,16]],
    ['Kiêm nhiệm',[HDR.kiemNhiem,...data.kiemNhiem],[14,28,22,30,18]]];
}
function exportTemplate(){
  saveWorkbook(templateSheets({
    coCau:[['Phòng Nghiệp vụ 1','NV1','Đội 1'],['Phòng Nghiệp vụ 1','','Đội 2']],
    canBo:[['Hoàng Văn E','Trưởng phòng','','CB0006','','Phòng Nghiệp vụ 1'],['Đỗ Thị G','','','CB0007','','Phòng Nghiệp vụ 1'],
      ['Nguyễn Văn A','Đội trưởng','Đội 1','CB0001',''],['Trần Thị B','Cán bộ','Đội 1','CB0002',''],['Lê Văn C','Đội phó','Đội 2','CB0003',''],['Nguyễn Văn A','Cán bộ','Đội 2','CB0004',''],['Phạm Văn D','Cán bộ','','CB0005','Đã chuyển đi']],
    chuyenDe:[['CĐ-01','Tên chuyên đề ví dụ','Lĩnh vực','Đội 1',''],['CĐ-02','Chuyên đề do Đội 1 chủ trì, Đội 2 phối hợp','','Đội 1; Đội 2',''],['CĐ-03','Chuyên đề do phòng trực tiếp chủ trì','','Phòng Nghiệp vụ 1; Đội 2','']],
    phanCong:[['CĐ-01','Nguyễn Văn A','Đội 1','Chủ trì','CB0001'],['CĐ-01','Trần Thị B','','Phối hợp',''],['CĐ-02','Lê Văn C','','Chủ trì',''],['CĐ-02','Nguyễn Văn A','','Phối hợp','CB0004'],['CĐ-03','Đỗ Thị G','','Chủ trì','CB0007']],
    kiemNhiem:[['CB0001','Nguyễn Văn A','Phó Trưởng phòng','Phòng Nghiệp vụ 1','01/01/2025']]
  }), 'mau-nhap-phan-cong.xlsx');
}
function exportAll(){
  const coCau=[]; PB.forEach(p=>{const ds=doiOfPb(p.id); if(!ds.length) coCau.push([p.ten,p.vt,'']); else ds.forEach(d=>coCau.push([p.ten,p.vt,d.ten]))});
  const phanCong=[]; CD.forEach(c=>c.pc.forEach(p=>{const x=cb(p.cb); phanCong.push([c.ma,x.ten,noiName(x),p.vt==='c'?'Chủ trì':'Phối hợp',x.ma])}));
  const kiemNhiem=KN.filter(k=>k.dv!==unitOf(cb(k.cb))).map(k=>{const x=cb(k.cb);return [x.ma,x.ten,chdName(k),uName(k.dv),dmy(k.tu)]});
  const sheets=templateSheets({coCau, kiemNhiem,
    canBo:CBX.map(c=>isGone(c)?[c.ten,'','',c.ma,'Đã chuyển đi','']:[c.ten,rolesAt(c.id,unitOf(c)).join('; '),c.doi?doi(c.doi).ten:'',c.ma,'',c.doi?'':pb(c.pb).ten]),
    chuyenDe:CD.map(c=>[c.ma,c.ten,c.lv,c.dv.map(uName).join('; '),c.mota]), phanCong});
  // trang tính chỉ để đọc, bị bỏ qua khi nhập lại (quá trình công tác được giữ theo mã cán bộ)
  sheets.push(['Quá trình công tác',[['Mã cán bộ','Họ và tên','Ngày hiệu lực','Nội dung','Từ đội','Từ phòng','Chức vụ cũ','Đến đội','Đến phòng','Chức vụ mới','Số quyết định','Lý do','Ghi chú'],
    ...QT.map(q=>{const c=cb(q.cb)||{};return [c.ma,c.ten,dmy(q.ngay),QT_LABEL[q.loai],q.tu.ten,q.tu.pb,cvT(q.tu.cv),q.den.ten,q.den.pb,cvT(q.den.cv),q.qd,q.lyDo,q.gc]})],[14,26,14,20,20,24,14,20,24,14,18,26,30]]);
  saveWorkbook(sheets, 'phan-cong-toan-bo-'+today()+'.xlsx');
}
function exportCds(ids, name){
  const list=ids.map(cd).filter(Boolean);
  saveWorkbook([['Chuyên đề',[['Mã chuyên đề','Tên chuyên đề','Lĩnh vực','Đơn vị chủ trì','Đơn vị phối hợp','Thuộc phòng','Cán bộ chủ trì','Cán bộ phối hợp','Ghi chú'],
    ...list.map(c=>[c.ma,c.ten,c.lv,uName(c.dv[0]),c.dv.slice(1).map(uName).join('; '),[...new Set(c.dv.map(k=>pb(uPb(k)).ten))].join('; '),
      leadsOf(c).map(cbName).join('; '),cosOf(c).map(cbName).join('; '),c.mota||''])],[14,50,20,30,30,28,30,40,30]]], name+'-'+today()+'.xlsx');
}
let lastList = [], lastName = 'chuyen-de';
function exportList(){ exportCds(lastList, lastName) }
const slug = s=>norm(s).replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
