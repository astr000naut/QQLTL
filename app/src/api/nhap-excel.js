'use strict';
// API nhập dữ liệu từ Excel: kiểm tra (không ghi) và ghi thay thế toàn bộ. Quy tắc xem docs/05-nhap-xuat-excel.md.
const path = require('node:path');
const fs = require('node:fs');
const { fail, stamp_ } = require('../util');
const { ADMIN_ONLY } = require('../auth');
const { parseImport } = require('../nhap-excel/doc-file');
const { diffWarnings } = require('../nhap-excel/ghi');

module.exports = ({ db, tx, log_, auth, bump, backupDir, backupTo, pruneBackups, allMaCb, importDiff, writeImport }) => {
  // danh mục chức danh hiện có (để đọc cột Chức vụ, trang tính Kiêm nhiệm) và mã cán bộ đã dùng (để tự cấp mã)
  const opts = () => ({ reserved: allMaCb(), chucDanh: db.prepare('SELECT ten, cap FROM chuc_danh ORDER BY cap DESC, thu_tu').all() });
  return {
    apiKiemTraNhap(ctx, token, data) {
      auth(token, ADMIN_ONLY);
      const r = parseImport(data, opts());
      const warnings = r.errors.length ? r.warnings : diffWarnings(importDiff(r.model)).concat(r.warnings);
      return { errors: r.errors, warnings: warnings.slice(0, 300), stats: r.stats };
    },
    apiGhiNhap(ctx, token, data) {
      const me = auth(token, ADMIN_ONLY);
      const r = parseImport(data, opts()); // kiểm tra lại, không tin kết quả bước trước
      if (r.errors.length) fail('File còn ' + r.errors.length + ' lỗi, chưa thể ghi. Vui lòng sửa file rồi kiểm tra lại.');
      const file = path.join(backupDir(), 'truoc-nhap-' + stamp_() + '.db');
      if (!fs.existsSync(file)) backupTo(file);
      pruneBackups();
      return tx(() => {
        const { nMoved, nMissing } = writeImport(r.model, me.username);
        const s = r.stats;
        log_(me.username, 'Nhập dữ liệu từ Excel', s.phong + ' phòng, ' + s.doi + ' đội, ' + s.canBo + ' cán bộ đang công tác, ' + s.canBoDi + ' cán bộ đã chuyển đi, '
          + s.chuyenDe + ' chuyên đề, ' + s.phanCong + ' phân công'
          + (nMoved ? '; ghi nhận ' + nMoved + ' thay đổi vào quá trình công tác' : '') + (nMissing ? '; xóa ' + nMissing + ' cán bộ không có trong file' : ''));
        return { stats: s, warnings: r.warnings, ver: bump() };
      });
    }
  };
};
