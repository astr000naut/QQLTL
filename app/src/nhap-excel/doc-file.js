'use strict';
// Đọc và kiểm tra dữ liệu nhập từ Excel (hàm thuần, không đụng CSDL).
// Đầu vào: { coCau, canBo, chuyenDe, phanCong } là mảng các dòng (dòng 1 là tiêu đề), do trình duyệt đọc từ file .xlsx.
const { DANG, DI } = require('../config');
const { text_, norm, suggest, MA_RE, nextMaCb } = require('../util');

function parseChucVu(s) {
  const n = norm(s);
  if (!n || n === 'can bo' || n === 'cb') return 'CB';
  if (n.includes('pho') || n === 'dp') return 'DP';
  if (n.includes('truong') || n === 'dt') return 'DT';
  return null;
}
function parseVaiTro(s) {
  const n = norm(s);
  if (n.startsWith('chu tri') || n === 'ct') return 'chu_tri';
  if (n.startsWith('phoi hop') || n === 'ph') return 'phoi_hop';
  return null;
}
function parseTrangThai(s) {
  const n = norm(s);
  if (!n || n === 'dang cong tac' || n === 'dang') return DANG;
  if (/^(da )?(chuyen di|chuyen khoi( don vi)?|nghi huu|thoi cong tac|thoi viec)$/.test(n)) return DI;
  return null;
}
/**
 * Kiểm tra toàn bộ file. Trả lỗi, cảnh báo, số lượng và mô hình dữ liệu để ghi.
 * @param {object} d dữ liệu các sheet
 * @param {{reserved?: string[]}} [opts] reserved: mã cán bộ đã có trong CSDL (tránh khi tự cấp mã)
 */
function parseImport(d, opts) {
  d = d || {};
  const errors = [], warnings = [];
  const err = (sheet, row, msg) => { if (errors.length < 300) errors.push({ sheet, row, msg }); };
  const warn = (sheet, row, msg) => { if (warnings.length < 300) warnings.push({ sheet, row, msg }); };
  const rows = (key) => (Array.isArray(d[key]) ? d[key].slice(1, 5001) : [])
    .map((r, i) => ({ r: i + 2, c: (Array.isArray(r) ? r : []).slice(0, 8).map((x) => text_(x, 600)) }))
    .filter((x) => x.c.some(Boolean));

  const pbs = new Map(), dois = new Map(); // theo tên đã chuẩn hóa
  for (const { r, c } of rows('coCau')) {
    const [tenP, vt, tenD] = c;
    if (!tenP) { err('Cơ cấu', r, 'Thiếu tên phòng.'); continue; }
    let p = pbs.get(norm(tenP));
    if (!p) { p = { ten: tenP, vt: vt || '', dois: [] }; pbs.set(norm(tenP), p); } else if (!p.vt && vt) p.vt = vt;
    if (!tenD) continue;
    const key = norm(tenD), ex = dois.get(key);
    if (ex) { err('Cơ cấu', r, 'Đội "' + tenD + '" bị trùng' + (ex.phong !== p ? ' (đã có trong ' + ex.phong.ten + '). Tên đội không được trùng giữa các phòng, vui lòng đặt tên khác nhau.' : '.')); continue; }
    const o = { ten: tenD, phong: p, cbs: [], r }; dois.set(key, o); p.dois.push(o);
  }
  if (!pbs.size) err('Cơ cấu', 1, 'Trang tính "Cơ cấu" chưa có dữ liệu.');
  const doiNames = [...dois.values()].map((x) => x.ten);
  const findDoi = (sheet, r, name) => {
    const o = dois.get(norm(name));
    if (!o) { const s = suggest(name, doiNames); err(sheet, r, 'Không có đội "' + name + '" trong trang tính Cơ cấu.' + (s ? ' Có phải "' + s + '"?' : '')); }
    return o;
  };

  const cbList = [], byMa = new Map(), noMa = [];
  for (const { r, c } of rows('canBo')) {
    const [ten, cvS, tenD, ma, ttS] = c;
    if (!ten) { err('Cán bộ', r, 'Thiếu họ tên.'); continue; }
    const tt = parseTrangThai(ttS);
    if (!tt) { err('Cán bộ', r, 'Trạng thái "' + ttS + '" không hợp lệ (để trống nếu đang công tác, hoặc ghi "Đã chuyển đi").'); continue; }
    if (tt === DANG && !tenD) { err('Cán bộ', r, 'Thiếu đội của "' + ten + '".'); continue; }
    const cv = parseChucVu(cvS);
    if (!cv) { err('Cán bộ', r, 'Chức vụ "' + cvS + '" không hợp lệ (dùng: Đội trưởng, Đội phó hoặc Cán bộ).'); continue; }
    if (ma && !MA_RE.test(ma)) { err('Cán bộ', r, 'Mã cán bộ "' + ma + '" chỉ được gồm chữ, số và các ký tự . _ / -, không có khoảng trắng.'); continue; }
    if (ma && byMa.has(norm(ma))) { err('Cán bộ', r, 'Mã cán bộ "' + ma + '" bị trùng (đã dùng cho ' + byMa.get(norm(ma)).ten + ', dòng ' + byMa.get(norm(ma)).r + ').'); continue; }
    let o = null;
    if (tt === DANG) { o = findDoi('Cán bộ', r, tenD); if (!o) continue; }
    const x = { ma, ten, cv, tt, doi: o, r };
    if (ma) byMa.set(norm(ma), x); else noMa.push(x);
    if (o) {
      const same = o.cbs.filter((y) => norm(y.ten) === norm(ten));
      if (same.length) warn('Cán bộ', r, '"' + ten + '" trùng họ tên với cán bộ ở dòng ' + same.map((y) => y.r).join(', ') + ' trong cùng ' + o.ten + '. Nếu là một người, vui lòng xóa bớt dòng; nếu là hai người, vui lòng ghi mã cán bộ khác nhau.');
      o.cbs.push(x);
    }
    cbList.push(x);
  }
  // cán bộ chưa có mã: tự cấp mã CBxxxx, tránh mọi mã đã có trong file và trong dữ liệu hiện tại
  if (noMa.length) {
    const used = [...byMa.values()].map((x) => x.ma).concat((opts && opts.reserved) || []);
    for (const x of noMa) { x.ma = nextMaCb(used); used.push(x.ma); byMa.set(norm(x.ma), x); }
    warn('Cán bộ', noMa[0].r, noMa.length + ' cán bộ chưa có mã cán bộ. Hệ thống sẽ tự cấp mã (' + noMa[0].ma + (noMa.length > 1 ? ' … ' + noMa[noMa.length - 1].ma : '') + '). Nên ghi mã cho từng người để tránh nhầm lẫn khi trùng họ tên.');
  }
  const active = cbList.filter((x) => x.tt === DANG);

  const cds = new Map();
  for (const { r, c } of rows('chuyenDe')) {
    const [ma, ten, lv, dsD, gc] = c;
    if (!ma) { err('Chuyên đề', r, 'Thiếu mã chuyên đề.'); continue; }
    if (!ten) { err('Chuyên đề', r, 'Thiếu tên chuyên đề (mã ' + ma + ').'); continue; }
    const key = norm(ma);
    if (cds.has(key)) { err('Chuyên đề', r, 'Mã "' + ma + '" bị trùng.'); continue; }
    const names = String(dsD || '').split(/[;\n]/).map((s) => text_(s, 200)).filter(Boolean);
    if (!names.length) { err('Chuyên đề', r, 'Chuyên đề ' + ma + ' chưa có đội phụ trách.'); continue; }
    const ds = [];
    for (const nm of names) { const o = findDoi('Chuyên đề', r, nm); if (o && !ds.includes(o)) ds.push(o); }
    if (ds.length !== new Set(names.map(norm)).size) continue; // đã báo lỗi ở trên
    cds.set(key, { ma, ten, lv, gc, dois: ds, pc: new Map(), r });
  }

  let nPc = 0;
  for (const { r, c } of rows('phanCong')) {
    const [ma, ten, tenD, vtS, maCb] = c;
    if (!ma && !ten && !maCb) continue;
    const cd = cds.get(norm(ma));
    if (!cd) { const s = suggest(ma, [...cds.values()].map((x) => x.ma)); err('Phân công', r, 'Không có chuyên đề mã "' + ma + '".' + (s ? ' Có phải "' + s + '"?' : '')); continue; }
    if (!ten && !maCb) { warn('Phân công', r, 'Chuyên đề ' + cd.ma + ' có dòng chưa ghi họ tên cán bộ.'); continue; }
    const vt = parseVaiTro(vtS);
    if (!vt) { err('Phân công', r, 'Vai trò "' + vtS + '" không hợp lệ (dùng: Chủ trì hoặc Phối hợp).'); continue; }
    let x;
    if (maCb) { // có mã cán bộ: xác định theo mã, họ tên (nếu ghi) phải khớp
      x = byMa.get(norm(maCb));
      if (!x) { const s = suggest(maCb, [...byMa.values()].map((y) => y.ma)); err('Phân công', r, 'Không có cán bộ mã "' + maCb + '" trong trang tính Cán bộ.' + (s ? ' Có phải "' + s + '"?' : '')); continue; }
      if (ten && norm(ten) !== norm(x.ten)) { err('Phân công', r, 'Mã cán bộ "' + maCb + '" là của "' + x.ten + '", không khớp họ tên "' + ten + '".'); continue; }
      if (x.tt !== DANG) { err('Phân công', r, '"' + x.ten + '" (' + x.ma + ') đã chuyển khỏi đơn vị, không thể phân công.'); continue; }
    } else {
      let cands = active.filter((y) => norm(y.ten) === norm(ten));
      if (tenD) {
        const o = findDoi('Phân công', r, tenD); if (!o) continue;
        cands = cands.filter((y) => y.doi === o);
      }
      if (!cands.length) {
        const gone = cbList.find((y) => y.tt !== DANG && norm(y.ten) === norm(ten));
        if (gone) { err('Phân công', r, '"' + ten + '" (' + gone.ma + ') đã chuyển khỏi đơn vị, không thể phân công.'); continue; }
        const s = suggest(ten, active.map((y) => y.ten)); err('Phân công', r, 'Không có cán bộ "' + ten + '"' + (tenD ? ' trong ' + tenD : '') + '.' + (s ? ' Có phải "' + s + '"?' : '')); continue;
      }
      if (cands.length > 1) { err('Phân công', r, 'Có ' + cands.length + ' cán bộ tên "' + ten + '"' + (tenD ? ' trong ' + tenD : '') + ' (mã ' + cands.map((y) => y.ma).join(', ') + '). Vui lòng ghi ' + (tenD ? '' : 'cột Đội hoặc ') + 'cột Mã cán bộ.'); continue; }
      x = cands[0];
    }
    if (cd.pc.has(x)) { err('Phân công', r, '"' + x.ten + '" bị phân công trùng cho chuyên đề ' + cd.ma + '.'); continue; }
    cd.pc.set(x, vt); nPc++;
  }

  for (const cd of cds.values()) {
    if (!cd.pc.size) warn('Chuyên đề', cd.r, cd.ma + ' chưa có cán bộ phụ trách.');
    else if (![...cd.pc.values()].includes('chu_tri')) warn('Chuyên đề', cd.r, cd.ma + ' chưa có cán bộ chủ trì.');
  }
  for (const o of dois.values()) if (!o.cbs.length) warn('Cơ cấu', o.r, o.ten + ' chưa có cán bộ.');
  for (const p of pbs.values()) if (!p.dois.length) warn('Cơ cấu', 1, p.ten + ' chưa có đội.');

  return {
    errors, warnings, model: { pbs: [...pbs.values()], cds: [...cds.values()], gone: cbList.filter((x) => x.tt !== DANG), cbs: cbList },
    stats: { phong: pbs.size, doi: dois.size, canBo: active.length, canBoDi: cbList.length - active.length, chuyenDe: cds.size, phanCong: nPc }
  };
}

module.exports = { parseImport, parseChucVu, parseVaiTro, parseTrangThai };
