'use strict';
// Kiểm thử đơn vị cho các hàm thuần (không cần CSDL, máy chủ).
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { norm, suggest, nextMaCb, maCb_, vietTat, dmy, UserError } = require('../src/util');
const { parseChucVu, parseVaiTro, parseTrangThai, parseImport } = require('../src/nhap-excel/doc-file');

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
  assert.deepEqual(['', 'Cán bộ', 'Đội phó', 'DT', 'Đội trưởng', 'Giám đốc'].map(parseChucVu), ['CB', 'CB', 'DP', 'DT', 'DT', null]);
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
  assert.deepEqual(r.stats, { phong: 1, doi: 1, canBo: 2, canBoDi: 1, chuyenDe: 1, phanCong: 2 });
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

test('parseImport: sheet trống', () => {
  const r = parseImport({});
  assert.match(r.errors[0].msg, /chưa có dữ liệu/);
});
