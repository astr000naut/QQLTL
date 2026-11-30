'use strict';
// API chuyên đề và phân công.
const { DANG } = require('../config');
const { fail, text_, longText_, uniq } = require('../util');
const { ADMIN_ONLY } = require('../auth');

module.exports = ({ db, tx, one, log_, auth, checkVer, bump }) => ({
  apiLuuChuyenDe(ctx, token, ver, input) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver); input = input || {};
      const ma = text_(input.ma, 30), ten = text_(input.ten, 300);
      if (!ma) fail('Vui lòng nhập mã chuyên đề.');
      if (!ten) fail('Vui lòng nhập tên chuyên đề.');
      const lv = text_(input.lv, 100), mota = longText_(input.mota, 2000);
      const dois = [...new Set((Array.isArray(input.dois) ? input.dois : []).map(Number))];
      if (!dois.length) fail('Vui lòng chọn đội chủ trì cho chuyên đề.');
      for (const d of dois) if (!one('SELECT id FROM doi WHERE id=?', d)) fail('Có đội không hợp lệ.');
      const pcs = Array.isArray(input.pc) ? input.pc : [], seen = new Set();
      for (const p of pcs) {
        const b = Number(p && p.cb);
        const x = one('SELECT ho_ten, trang_thai FROM can_bo WHERE id=?', b);
        if (!x) fail('Có cán bộ không hợp lệ.');
        if (x.trang_thai !== DANG) fail(x.ho_ten + ' đã chuyển khỏi đơn vị, không thể phân công.');
        if (seen.has(b)) fail('Một cán bộ không thể được phân công hai lần trong cùng một chuyên đề.');
        if (p.vt !== 'c' && p.vt !== 'p') fail('Vai trò không hợp lệ.');
        seen.add(b);
      }
      let id = Number(input.id);
      const dup = 'Mã "' + ma + '" đã được dùng cho chuyên đề khác.';
      if (id) {
        if (!one('SELECT id FROM chuyen_de WHERE id=?', id)) fail('Không tìm thấy chuyên đề.');
        uniq(() => db.prepare('UPDATE chuyen_de SET ma=?, ten=?, linh_vuc=?, ghi_chu=? WHERE id=?').run(ma, ten, lv, mota, id), dup);
        db.prepare('DELETE FROM chuyen_de_doi WHERE chuyen_de_id=?').run(id);
        db.prepare('DELETE FROM phan_cong WHERE chuyen_de_id=?').run(id);
      } else {
        id = Number(uniq(() => db.prepare('INSERT INTO chuyen_de (ma, ten, linh_vuc, ghi_chu) VALUES (?,?,?,?)').run(ma, ten, lv, mota).lastInsertRowid, dup));
      }
      dois.forEach((d, i) => db.prepare('INSERT INTO chuyen_de_doi (chuyen_de_id, doi_id, chu_quan, thu_tu) VALUES (?,?,?,?)').run(id, d, i === 0 ? 1 : 0, i));
      for (const p of pcs) db.prepare('INSERT INTO phan_cong (chuyen_de_id, can_bo_id, vai_tro) VALUES (?,?,?)').run(id, Number(p.cb), p.vt === 'c' ? 'chu_tri' : 'phoi_hop');
      log_(me.username, input.id ? 'Sửa chuyên đề' : 'Thêm chuyên đề', ma + ': ' + ten + ' (' + pcs.length + ' cán bộ)');
      return { id, ver: bump() };
    });
  },
  apiXoaChuyenDe(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver);
      const c = one('SELECT * FROM chuyen_de WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy chuyên đề.');
      db.prepare('DELETE FROM chuyen_de WHERE id=?').run(c.id);
      log_(me.username, 'Xóa chuyên đề', c.ma + ': ' + c.ten);
      return { ver: bump() };
    });
  },
});
