'use strict';
// API danh mục chức danh (Trưởng phòng, Phó Trưởng phòng, Phụ trách, Đội trưởng…) và giao / thôi chức danh cho cán bộ.
// Một cán bộ giữ được nhiều chức danh ở nhiều phòng, đội (kiêm nhiệm); một phòng, đội có thể có nhiều người phụ trách.
const { DANG } = require('../config');
const { fail, text_, uniq, dmy } = require('../util');
const { ADMIN_ONLY } = require('../auth');
const { qtMeta } = require('../qua-trinh');

const CAP = { phong: 'phòng', doi: 'đội' };

module.exports = ({ db, tx, one, cnt, log_, auth, checkVer, bump, ngay_, unit_, rolesOf, endRoles, giaoChucDanh }) => ({
  // input: {id?, ten, cap: 'phong'|'doi', truong: bool, thuTu?}
  apiLuuChucDanh(ctx, token, ver, input) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver); input = input || {};
      const ten = text_(input.ten, 80); if (!ten) fail('Vui lòng nhập tên chức danh.');
      const cap = input.cap; if (!CAP[cap]) fail('Vui lòng chọn chức danh dùng cho phòng hay cho đội.');
      const truong = input.truong ? 1 : 0;
      const dup = 'Đã có chức danh "' + ten + '" cấp ' + CAP[cap] + '.';
      let id = Number(input.id);
      if (id) {
        const cur = one('SELECT * FROM chuc_danh WHERE id=?', id); if (!cur) fail('Không tìm thấy chức danh.');
        if (cur.cap !== cap && cnt('SELECT COUNT(*) n FROM chuc_danh_can_bo WHERE chuc_danh_id=?', id)) fail('Chức danh đang được giao cho cán bộ, không đổi được cấp phòng / đội.');
        const tt = Number.isFinite(Number(input.thuTu)) && input.thuTu !== '' && input.thuTu != null ? Number(input.thuTu) : cur.thu_tu;
        uniq(() => db.prepare('UPDATE chuc_danh SET ten=?, cap=?, truong=?, thu_tu=? WHERE id=?').run(ten, cap, truong, tt, id), dup);
        log_(me.username, 'Sửa chức danh', (cur.ten !== ten ? cur.ten + ' → ' : '') + ten + ' (cấp ' + CAP[cap] + ')');
      } else {
        const tt = Number(input.thuTu) || cnt('SELECT COUNT(*) n FROM chuc_danh WHERE cap=?', cap) + 1;
        id = Number(uniq(() => db.prepare('INSERT INTO chuc_danh (ten, cap, truong, thu_tu) VALUES (?,?,?,?)').run(ten, cap, truong, tt).lastInsertRowid, dup));
        log_(me.username, 'Thêm chức danh', ten + ' (cấp ' + CAP[cap] + ')');
      }
      return { id, ver: bump() };
    });
  },
  apiXoaChucDanh(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver);
      const r = one('SELECT * FROM chuc_danh WHERE id=?', Number(id)); if (!r) fail('Không tìm thấy chức danh.');
      const n = cnt('SELECT COUNT(*) n FROM chuc_danh_can_bo WHERE chuc_danh_id=?', r.id);
      if (n) fail('Không xóa được: còn ' + n + ' cán bộ đang giữ chức danh ' + r.ten + '. Vui lòng cho thôi chức danh trước.');
      db.prepare('DELETE FROM chuc_danh WHERE id=?').run(r.id);
      log_(me.username, 'Xóa chức danh', r.ten + ' (cấp ' + CAP[r.cap] + ')');
      return { ver: bump() };
    });
  },
  // Giao chức danh (bổ nhiệm, giao phụ trách) cho cán bộ đang công tác, tại bất kỳ phòng / đội nào (kiêm nhiệm).
  // input: {chucDanh, noi: 'p3'|'d5', ngay?, soQd?, ghiChu?}
  apiGiaoChucDanh(ctx, token, ver, cbId, input) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver); input = input || {};
      const c = one('SELECT * FROM can_bo WHERE id=?', Number(cbId)); if (!c) fail('Không tìm thấy cán bộ.');
      if (c.trang_thai !== DANG) fail(c.ho_ten + ' đã chuyển khỏi đơn vị, không giao được chức danh.');
      if (!Number(input.chucDanh)) fail('Vui lòng chọn chức danh.');
      const u = unit_(input.noi), ngay = ngay_(input.ngay), m = qtMeta(input);
      const t = giaoChucDanh(c.id, Number(input.chucDanh), u, ngay, m, me.username);
      log_(me.username, 'Giao chức danh', c.ho_ten + ' (' + c.ma_cb + '): ' + t + ', từ ' + dmy(ngay) + (m.soQd ? ', QĐ ' + m.soQd : ''));
      return { ver: bump() };
    });
  },
  // Thôi một chức danh đang giữ. input: {ngay?, soQd?, ghiChu?}
  apiThoiChucDanh(ctx, token, ver, id, input) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver); input = input || {};
      const k = one('SELECT * FROM chuc_danh_can_bo WHERE id=?', Number(id)); if (!k) fail('Không tìm thấy chức danh đang giữ.');
      const c = one('SELECT * FROM can_bo WHERE id=?', k.can_bo_id), r = rolesOf(c.id).find((x) => x.id === k.id);
      const ngay = ngay_(input.ngay), m = qtMeta(input);
      if (k.tu_ngay && ngay < k.tu_ngay) fail('Ngày thôi chức danh không được trước ngày giao (' + dmy(k.tu_ngay) + ').');
      endRoles(c.id, [r], ngay, m, me.username);
      log_(me.username, 'Thôi chức danh', c.ho_ten + ' (' + c.ma_cb + '): ' + r.cv + ' ' + r.dv + ', từ ' + dmy(ngay) + (m.soQd ? ', QĐ ' + m.soQd : ''));
      return { ver: bump() };
    });
  }
});
