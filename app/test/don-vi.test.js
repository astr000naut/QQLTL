'use strict';
// Kiểm thử đơn vị cho các hàm thuần (không cần CSDL, máy chủ).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { norm, suggest, nextMaCb, maCb_, vietTat, dmy, UserError } = require('../src/util');
const { parseChucVu, parseVaiTro, parseTrangThai, parseImport, parseNgay } = require('../src/nhap-excel/doc-file');

test('norm: bỏ dấu, chữ thường, gộp khoảng trắng', () => {
  assert.equal(norm('  Đội   Một  '), 'doi mot');
  assert.equal(norm('NGUYỄN Văn Ấn'), 'nguyen van an');
  assert.equal(norm(null), '');
});

test('suggest: gợi ý tên gần đúng, không gợi ý khi quá xa', () => {
  assert.equal(suggest('Doi 1', ['Đội 1', 'Đội 2 dài']), 'Đội 1');
  assert.equal(suggest('Phòng Tổ chức', ['Đội 1']), null);
});

test('mã cán bộ: cấp mã tiếp theo, kiểm tra định dạng', () => {
  assert.equal(nextMaCb([]), 'CB0001');
  assert.equal(nextMaCb(['CB0009', 'cb0012', 'X99']), 'CB0013');
  assert.equal(maCb_(' A01 '), 'A01');
  assert.equal(maCb_(''), '');
  assert.throws(() => maCb_('A 01'), UserError);
  assert.throws(() => maCb_('-A'), UserError);
});

test('vietTat, dmy', () => {
  assert.equal(vietTat('Phòng Kinh tế'), 'PKT');
  assert.equal(dmy('2025-06-01'), '01/06/2025');
  assert.equal(dmy(''), '');
});

test('đọc chức vụ, vai trò, trạng thái', () => {
  const cv = (x, cap) => parseChucVu(x, cap);
  assert.deepEqual(['', 'Cán bộ', 'Đội phó', 'DT', 'đội trưởng', 'Phụ trách; ĐP'].map((x) => cv(x, 'doi').list), [[], [], ['Đội phó'], ['Đội trưởng'], ['Đội trưởng'], ['Phụ trách', 'Đội phó']]);
  assert.deepEqual(['TP', 'Phó phòng', 'Phó Trưởng phòng, Phụ trách'].map((x) => cv(x, 'phong').list), [['Trưởng phòng'], ['Phó Trưởng phòng'], ['Phó Trưởng phòng', 'Phụ trách']]);
  assert.deepEqual(cv('Giám đốc; Đội phó', 'doi'), { list: ['Đội phó'], bad: ['Giám đốc'] });
  assert.deepEqual(cv('Đội trưởng', 'phong').bad, ['Đội trưởng'], 'chức danh cấp đội không dùng được cho phòng');
  assert.deepEqual(parseChucVu('Tổ trưởng', 'doi', [{ ten: 'Tổ trưởng', cap: 'doi' }]).list, ['Tổ trưởng'], 'dùng danh mục từ CSDL');
  assert.deepEqual(['', '05/03/2025', '2025-3-5', '31/02/2025', 'abc'].map(parseNgay), ['', '2025-03-05', '2025-03-05', null, null]);
  assert.deepEqual(['Chủ trì', 'ct', 'Phối hợp chính', 'PH', 'x'].map(parseVaiTro), ['chu_tri', 'chu_tri', 'phoi_hop', 'phoi_hop', null]);
  assert.deepEqual(['', 'Đang công tác', 'Đã chuyển đi', 'nghỉ hưu', 'Chuyển khỏi đơn vị', 'Đang nghỉ phép'].map(parseTrangThai),
    ['dang_cong_tac', 'dang_cong_tac', 'da_chuyen_di', 'da_chuyen_di', 'da_chuyen_di', null]);
});

test('parseImport: file hợp lệ, tự cấp mã tránh mã đã có', () => {
  const r = parseImport({
    coCau: [['h'], ['Phòng A', '', 'Đội 1']],
    canBo: [['h'], ['An', 'DT', 'Đội 1'], ['Bình', '', 'Đội 1', 'B1'], ['Cũ', '', '', 'C1', 'Đã chuyển đi']],
    chuyenDe: [['h'], ['CĐ-1', 'Một', '', 'Đội 1']],
    phanCong: [['h'], ['CĐ-1', 'An', '', 'Chủ trì'], ['CĐ-1', '', '', 'PH', 'b1']]
  }, { reserved: ['CB0007'] });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.stats, { phong: 1, doi: 1, canBo: 2, canBoDi: 1, chuyenDe: 1, phanCong: 2, kiemNhiem: 0 });
  assert.equal(r.model.cbs[0].ma, 'CB0008');
  assert.ok(r.warnings.some((w) => /chưa có mã/.test(w.msg)));
});

test('parseImport: báo lỗi đội sai (kèm gợi ý), mã trùng, phân công người đã chuyển đi', () => {
  const r = parseImport({
    coCau: [['h'], ['Phòng A', '', 'Đội 1']],
    canBo: [['h'], ['An', '', 'Doi 2', 'A'], ['Bình', '', 'Đội 1', 'B'], ['Bảo', '', 'Đội 1', 'b'], ['Cũ', '', '', 'C', 'Nghỉ hưu']],
    chuyenDe: [['h'], ['CĐ-1', 'Một', '', 'Đội 1']],
    phanCong: [['h'], ['CĐ-1', '', '', 'CT', 'C']]
  });
  const msgs = r.errors.map((e) => e.sheet + ':' + e.row + ':' + e.msg).join('\n');
  assert.match(msgs, /Cán bộ:2:Không có đội "Doi 2".*Có phải "Đội 1"/);
  assert.match(msgs, /Cán bộ:4:Mã cán bộ "b" bị trùng/);
  assert.match(msgs, /Phân công:2:.*đã chuyển khỏi đơn vị/);
});

test('parseImport: cán bộ trực thuộc phòng, chuyên đề của phòng, kiêm nhiệm', () => {
  const r = parseImport({
    coCau: [['h'], ['Phòng A', 'PA', 'Đội 1'], ['Phòng B', '', '']],
    canBo: [['h'], ['Trưởng', 'Trưởng phòng', '', 'T1', '', 'Phòng A'], ['An', 'ĐT', 'Đội 1', 'A1'], ['Bình', '', '', 'B1', '', 'PA']],
    chuyenDe: [['h'], ['CĐ-1', 'Một', '', 'Phòng A; Đội 1'], ['CĐ-2', 'Hai', '', 'Phòng B']],
    phanCong: [['h'], ['CĐ-1', 'Bình', 'Phòng A', 'Chủ trì'], ['CĐ-2', 'Trưởng', '', 'Chủ trì']],
    kiemNhiem: [['h'], ['A1', '', 'Phó Trưởng phòng', 'Phòng A', '01/02/2025'], ['T1', '', 'Phụ trách', 'Phòng B', '']]
  });
  assert.deepEqual(r.errors, []);
  assert.equal(r.stats.kiemNhiem, 2);
  const [pa, pbb] = r.model.pbs, t = r.model.cbs.find((x) => x.ma === 'T1'), a = r.model.cbs.find((x) => x.ma === 'A1');
  assert.deepEqual(pa.cbs.map((x) => x.ma), ['T1', 'B1']); assert.equal(t.doi, null); assert.equal(t.pb, pa);
  assert.deepEqual(t.roles.map((x) => [x.ten, x.unit.ten]), [['Trưởng phòng', 'Phòng A'], ['Phụ trách', 'Phòng B']]);
  assert.deepEqual(a.roles.map((x) => [x.ten, x.unit.ten, x.tu]), [['Đội trưởng', 'Đội 1', ''], ['Phó Trưởng phòng', 'Phòng A', '2025-02-01']]);
  assert.deepEqual(r.model.cds.map((c) => c.dvs.map((u) => u.ten)), [['Phòng A', 'Đội 1'], ['Phòng B']]);
  const e = parseImport({ coCau: [['h'], ['Phòng A', '', 'Đội 1'], ['Đội 1', '', '']], canBo: [['h'], ['X', 'Đội trưởng', '', 'X1', '', 'Phòng A'], ['Y', '', '', 'Y1']], chuyenDe: [['h']] });
  const m = e.errors.map((x) => x.sheet + ':' + x.msg).join('\n');
  assert.match(m, /Tên phòng "Đội 1" trùng với tên một đội/);
  assert.match(m, /Chức vụ "Đội trưởng" không có trong danh mục chức danh cấp phòng/);
  assert.match(m, /Thiếu đội \(hoặc phòng/);
});

test('parseImport: sheet trống', () => {
  const r = parseImport({});
  assert.match(r.errors[0].msg, /chưa có dữ liệu/);
});
