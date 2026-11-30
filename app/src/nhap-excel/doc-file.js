'use strict';
// Đọc và kiểm tra dữ liệu nhập từ Excel (hàm thuần, không đụng CSDL).
// Đầu vào: { coCau, canBo, chuyenDe, phanCong, kiemNhiem? } là mảng các dòng (dòng 1 là tiêu đề), do trình duyệt đọc từ file .xlsx.
const { DANG, DI } = require('../config');
const { text_, norm, suggest, MA_RE, nextMaCb } = require('../util');

/** Danh mục chức danh mặc định (giống bước nâng cấp 4), dùng khi không truyền danh mục từ CSDL. */
const DEFAULT_CHUC_DANH = [
  { ten: 'Trưởng phòng', cap: 'phong' }, { ten: 'Phó Trưởng phòng', cap: 'phong' }, { ten: 'Phụ trách', cap: 'phong' },
  { ten: 'Đội trưởng', cap: 'doi' }, { ten: 'Đội phó', cap: 'doi' }, { ten: 'Phụ trách', cap: 'doi' }
];
// cách viết tắt / cách ghi cũ → tên chức danh mặc định
const ALIAS = {
  doi: { dt: 'Đội trưởng', 'doi truong': 'Đội trưởng', truong: 'Đội trưởng', dp: 'Đội phó', 'doi pho': 'Đội phó', pho: 'Đội phó', pt: 'Phụ trách' },
  phong: { tp: 'Trưởng phòng', 'truong phong': 'Trưởng phòng', truong: 'Trưởng phòng', pp: 'Phó Trưởng phòng', ptp: 'Phó Trưởng phòng', 'pho phong': 'Phó Trưởng phòng',
    'pho truong phong': 'Phó Trưởng phòng', pho: 'Phó Trưởng phòng', pt: 'Phụ trách' }
};
/**
 * Đọc ô "Chức vụ" / "Chức danh": một hoặc nhiều chức danh cách nhau bằng dấu ; hoặc dấu phẩy.
 * @param {string} s  @param {'phong'|'doi'} cap  @param {{ten,cap}[]} [catalog]
 * @returns {{list: string[], bad: string[]}} list: tên chức danh trong danh mục; bad: phần không nhận ra
 */
function parseChucVu(s, cap, catalog) {
  const names = (catalog || DEFAULT_CHUC_DANH).filter((c) => c.cap === cap).map((c) => c.ten);
  const list = [], bad = [];
  for (const part of String(s == null ? '' : s).split(/[;,\n]/).map((x) => x.trim()).filter(Boolean)) {
    const n = norm(part);
    if (n === 'can bo' || n === 'cb') continue;
    const hit = names.find((x) => norm(x) === n) || names.find((x) => ALIAS[cap][n] && norm(x) === norm(ALIAS[cap][n]));
    if (hit) { if (!list.includes(hit)) list.push(hit); } else bad.push(part);
  }
  return { list, bad };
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
    if (!p) { p = { kind: 'phong', ten: tenP, vt: vt || '', dois: [], cbs: [], r }; pbs.set(norm(tenP), p); } else if (!p.vt && vt) p.vt = vt;
    if (!tenD) continue;
    const key = norm(tenD), ex = dois.get(key);
    if (ex) { err('Cơ cấu', r, 'Đội "' + tenD + '" bị trùng' + (ex.phong !== p ? ' (đã có trong ' + ex.phong.ten + '). Tên đội không được trùng giữa các phòng, vui lòng đặt tên khác nhau.' : '.')); continue; }
    const o = { kind: 'doi', ten: tenD, phong: p, cbs: [], r }; dois.set(key, o); p.dois.push(o);
  }
  for (const [k, p] of pbs) if (dois.has(k)) err('Cơ cấu', p.r, 'Tên phòng "' + p.ten + '" trùng với tên một đội. Vui lòng đặt tên khác nhau để phân biệt khi ghi đơn vị phụ trách.');
  if (!pbs.size) err('Cơ cấu', 1, 'Trang tính "Cơ cấu" chưa có dữ liệu.');
  const doiNames = [...dois.values()].map((x) => x.ten);
  const findDoi = (sheet, r, name) => {
    const o = dois.get(norm(name));
    if (!o) { const s = suggest(name, doiNames); err(sheet, r, 'Không có đội "' + name + '" trong trang tính Cơ cấu.' + (s ? ' Có phải "' + s + '"?' : '')); }
    return o;
  };
  const pbByVt = new Map([...pbs.values()].filter((p) => p.vt).map((p) => [norm(p.vt), p]));
  const findPb = (sheet, r, name) => {
    const p = pbs.get(norm(name)) || pbByVt.get(norm(name));
    if (!p) { const s = suggest(name, [...pbs.values()].map((x) => x.ten)); err(sheet, r, 'Không có phòng "' + name + '" trong trang tính Cơ cấu.' + (s ? ' Có phải "' + s + '"?' : '')); }
    return p;
  };
  /** Phòng hoặc đội theo tên (đội trước, rồi tên / tên viết tắt phòng). */
  const findUnit = (sheet, r, name) => {
    const u = dois.get(norm(name)) || pbs.get(norm(name)) || pbByVt.get(norm(name));
    if (!u) { const s = suggest(name, doiNames.concat([...pbs.values()].map((x) => x.ten))); err(sheet, r, 'Không có phòng hoặc đội "' + name + '" trong trang tính Cơ cấu.' + (s ? ' Có phải "' + s + '"?' : '')); }
    return u;
  };
  const catalog = (opts && opts.chucDanh) || DEFAULT_CHUC_DANH;
  const cvList = (cap) => catalog.filter((c) => c.cap === cap).map((c) => c.ten).join(', ');

  const cbList = [], byMa = new Map(), noMa = [];
  for (const { r, c } of rows('canBo')) {
    const [ten, cvS, tenD, ma, ttS, tenP] = c;
    if (!ten) { err('Cán bộ', r, 'Thiếu họ tên.'); continue; }
    const tt = parseTrangThai(ttS);
    if (!tt) { err('Cán bộ', r, 'Trạng thái "' + ttS + '" không hợp lệ (để trống nếu đang công tác, hoặc ghi "Đã chuyển đi").'); continue; }
    if (tt === DANG && !tenD && !tenP) { err('Cán bộ', r, 'Thiếu đội (hoặc phòng, với cán bộ trực thuộc phòng) của "' + ten + '".'); continue; }
    if (ma && !MA_RE.test(ma)) { err('Cán bộ', r, 'Mã cán bộ "' + ma + '" chỉ được gồm chữ, số và các ký tự . _ / -, không có khoảng trắng.'); continue; }
    if (ma && byMa.has(norm(ma))) { err('Cán bộ', r, 'Mã cán bộ "' + ma + '" bị trùng (đã dùng cho ' + byMa.get(norm(ma)).ten + ', dòng ' + byMa.get(norm(ma)).r + ').'); continue; }
    // nơi công tác: đội; hoặc phòng (cột Phòng) khi cán bộ trực thuộc phòng
    let unit = null, roles = [];
    if (tt === DANG) {
      if (tenD) {
        unit = findDoi('Cán bộ', r, tenD); if (!unit) continue;
        if (tenP) { const p = findPb('Cán bộ', r, tenP); if (!p) continue; if (p !== unit.phong) { err('Cán bộ', r, unit.ten + ' thuộc ' + unit.phong.ten + ', không thuộc ' + p.ten + '. Với cán bộ ở đội, có thể để trống cột Phòng.'); continue; } }
      } else { unit = findPb('Cán bộ', r, tenP); if (!unit) continue; }
      const cv = parseChucVu(cvS, unit.kind, catalog);
      if (cv.bad.length) { err('Cán bộ', r, 'Chức vụ "' + cv.bad.join(', ') + '" không có trong danh mục chức danh cấp ' + (unit.kind === 'doi' ? 'đội' : 'phòng') + ' (' + cvList(unit.kind) + '; để trống nếu là cán bộ). Có thể thêm chức danh ở trang Quản trị › Danh mục chức danh.'); continue; }
      roles = cv.list.map((t) => ({ ten: t, unit, tu: '' }));
    }
    const x = { ma, ten, tt, doi: unit && unit.kind === 'doi' ? unit : null, pb: unit ? (unit.kind === 'doi' ? unit.phong : unit) : null, roles, r };
    if (ma) byMa.set(norm(ma), x); else noMa.push(x);
    if (unit) {
      const same = unit.cbs.filter((y) => norm(y.ten) === norm(ten));
      if (same.length) warn('Cán bộ', r, '"' + ten + '" trùng họ tên với cán bộ ở dòng ' + same.map((y) => y.r).join(', ') + ' trong cùng ' + unit.ten + '. Nếu là một người, vui lòng xóa bớt dòng; nếu là hai người, vui lòng ghi mã cán bộ khác nhau.');
      unit.cbs.push(x);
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

  // Kiêm nhiệm (không bắt buộc): chức danh ở phòng / đội khác nơi công tác
  let nKn = 0;
  for (const { r, c } of rows('kiemNhiem')) {
    const [maCb, ten, cvS, tenU, tuS] = c;
    if (!maCb && !ten) continue;
    let x = maCb ? byMa.get(norm(maCb)) : null;
    if (maCb && !x) { err('Kiêm nhiệm', r, 'Không có cán bộ mã "' + maCb + '" trong trang tính Cán bộ.'); continue; }
    if (!x) {
      const cands = active.filter((y) => norm(y.ten) === norm(ten));
      if (cands.length !== 1) { err('Kiêm nhiệm', r, cands.length ? 'Có ' + cands.length + ' cán bộ tên "' + ten + '". Vui lòng ghi mã cán bộ.' : 'Không có cán bộ "' + ten + '" đang công tác.'); continue; }
      x = cands[0];
    }
    if (x.tt !== DANG) { err('Kiêm nhiệm', r, '"' + x.ten + '" (' + x.ma + ') đã chuyển khỏi đơn vị, không giao được chức danh.'); continue; }
    if (!tenU) { err('Kiêm nhiệm', r, 'Thiếu phòng hoặc đội.'); continue; }
    const u = findUnit('Kiêm nhiệm', r, tenU); if (!u) continue;
    const cv = parseChucVu(cvS, u.kind, catalog);
    if (!cv.list.length || cv.bad.length) { err('Kiêm nhiệm', r, 'Chức danh "' + (cv.bad.join(', ') || cvS) + '" không có trong danh mục chức danh cấp ' + (u.kind === 'doi' ? 'đội' : 'phòng') + ' (' + cvList(u.kind) + ').'); continue; }
    const tu = parseNgay(tuS);
    if (tu === null) { err('Kiêm nhiệm', r, 'Ngày "' + tuS + '" không hợp lệ (dùng dạng ngày/tháng/năm).'); continue; }
    for (const t of cv.list) {
      if (x.roles.some((y) => y.ten === t && y.unit === u)) { warn('Kiêm nhiệm', r, x.ten + ' đã có chức danh ' + t + ' ' + u.ten + ' (dòng bị bỏ qua).'); continue; }
      x.roles.push({ ten: t, unit: u, tu }); nKn++;
    }
  }

  const cds = new Map();
  for (const { r, c } of rows('chuyenDe')) {
    const [ma, ten, lv, dsD, gc] = c;
    if (!ma) { err('Chuyên đề', r, 'Thiếu mã chuyên đề.'); continue; }
    if (!ten) { err('Chuyên đề', r, 'Thiếu tên chuyên đề (mã ' + ma + ').'); continue; }
    const key = norm(ma);
    if (cds.has(key)) { err('Chuyên đề', r, 'Mã "' + ma + '" bị trùng.'); continue; }
    const names = String(dsD || '').split(/[;\n]/).map((s) => text_(s, 200)).filter(Boolean);
    if (!names.length) { err('Chuyên đề', r, 'Chuyên đề ' + ma + ' chưa có đơn vị (phòng hoặc đội) phụ trách.'); continue; }
    const ds = []; let bad = false;
    for (const nm of names) { const o = findUnit('Chuyên đề', r, nm); if (!o) bad = true; else if (!ds.includes(o)) ds.push(o); }
    if (bad) continue; // đã báo lỗi ở trên
    cds.set(key, { ma, ten, lv, gc, dvs: ds, pc: new Map(), r });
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
      if (tenD) { // cột Đội: đội, hoặc phòng với cán bộ trực thuộc phòng
        const o = findUnit('Phân công', r, tenD); if (!o) continue;
        cands = cands.filter((y) => (o.kind === 'doi' ? y.doi === o : y.pb === o && !y.doi));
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
  for (const p of pbs.values()) if (!p.dois.length && !p.cbs.length) warn('Cơ cấu', p.r, p.ten + ' chưa có đội và cán bộ.');

  return {
    errors, warnings, model: { pbs: [...pbs.values()], cds: [...cds.values()], gone: cbList.filter((x) => x.tt !== DANG), cbs: cbList },
    stats: { phong: pbs.size, doi: dois.size, canBo: active.length, canBoDi: cbList.length - active.length, chuyenDe: cds.size, phanCong: nPc, kiemNhiem: nKn }
  };
}
/** Ngày trong ô Excel: trống → ''; d/m/yyyy, yyyy-mm-dd → 'YYYY-MM-DD'; sai → null. */
function parseNgay(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return '';
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s), y, mo, d;
  if (m) [y, mo, d] = [+m[1], +m[2], +m[3]];
  else if ((m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s))) [y, mo, d] = [+m[3], +m[2], +m[1]];
  else return null;
  const t = new Date(Date.UTC(y, mo - 1, d));
  if (t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d || y < 1950) return null;
  return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
}

module.exports = { parseImport, parseChucVu, parseVaiTro, parseTrangThai, parseNgay, DEFAULT_CHUC_DANH };
