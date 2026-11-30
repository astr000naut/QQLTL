'use strict';
// API chuyên đề và phân công. Lượt phân công bị bỏ, đổi vai trò hoặc thuộc chuyên đề bị xóa được chuyển vào lịch sử.
const { DANG } = require('../config');
const { fail, text_, longText_, uniq, today_ } = require('../util');
const { ADMIN_ONLY } = require('../auth');

module.exports = ({ db, tx, one, log_, auth, checkVer, bump, endPc, unit_ }) => ({
  apiLuuChuyenDe(ctx, token, ver, input) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver); input = input || {};
      const ma = text_(input.ma, 30), ten = text_(input.ten, 300);
      if (!ma) fail('Vui lòng nhập mã chuyên đề.');
      if (!ten) fail('Vui lòng nhập tên chuyên đề.');
      const lv = text_(input.lv, 100), mota = longText_(input.mota, 2000);
      // đơn vị phụ trách: phòng hoặc đội, đơn vị đầu tiên chủ trì ('p3' / 'd5'; cách gọi cũ: dois = [id đội])
      const keys = Array.isArray(input.dv) ? input.dv.map(String) : (Array.isArray(input.dois) ? input.dois : []).map((d) => 'd' + Number(d));
      if (!keys.length) fail('Vui lòng chọn đơn vị chủ trì (phòng hoặc đội) cho chuyên đề.');
      const dvs = [], seenDv = new Set();
      for (const k of keys) {
        const u = unit_(k, 'Có phòng hoặc đội không hợp lệ.'), key = u.doi ? 'd' + u.doi : 'p' + u.pb;
        if (!seenDv.has(key)) { seenDv.add(key); dvs.push(u); }
      }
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
      const dup = 'Mã "' + ma + '" đã được dùng cho chuyên đề khác.', today = today_();
      const keep = new Map(); // cán bộ giữ nguyên vai trò → ngày bắt đầu cũ
      if (id) {
        if (!one('SELECT id FROM chuyen_de WHERE id=?', id)) fail('Không tìm thấy chuyên đề.');
        // người bị bỏ hoặc đổi vai trò: chuyển lượt phân công cũ vào lịch sử (theo mã, tên trước khi sửa)
        const vt = new Map(pcs.map((p) => [Number(p.cb), p.vt === 'c' ? 'chu_tri' : 'phoi_hop']));
        for (const o of db.prepare('SELECT can_bo_id AS b, vai_tro AS v, tu_ngay AS t FROM phan_cong WHERE chuyen_de_id=?').all(id)) {
          if (vt.get(o.b) === o.v) keep.set(o.b, o.t);
          else endPc('p.chuyen_de_id=? AND p.can_bo_id=?', [id, o.b], today, vt.has(o.b) ? 'Đổi vai trò' : 'Gỡ khỏi chuyên đề', me.username);
        }
        uniq(() => db.prepare('UPDATE chuyen_de SET ma=?, ten=?, linh_vuc=?, ghi_chu=? WHERE id=?').run(ma, ten, lv, mota, id), dup);
        db.prepare('DELETE FROM chuyen_de_don_vi WHERE chuyen_de_id=?').run(id);
        db.prepare('DELETE FROM phan_cong WHERE chuyen_de_id=?').run(id);
      } else {
        id = Number(uniq(() => db.prepare('INSERT INTO chuyen_de (ma, ten, linh_vuc, ghi_chu) VALUES (?,?,?,?)').run(ma, ten, lv, mota).lastInsertRowid, dup));
      }
      const insDv = db.prepare('INSERT INTO chuyen_de_don_vi (chuyen_de_id, phong_ban_id, doi_id, chu_tri, thu_tu) VALUES (?,?,?,?,?)');
      dvs.forEach((u, i) => insDv.run(id, u.doi ? null : u.pb, u.doi, i === 0 ? 1 : 0, i));
      const insPc = db.prepare('INSERT INTO phan_cong (chuyen_de_id, can_bo_id, vai_tro, tu_ngay) VALUES (?,?,?,?)');
      for (const p of pcs) insPc.run(id, Number(p.cb), p.vt === 'c' ? 'chu_tri' : 'phoi_hop', keep.has(Number(p.cb)) ? keep.get(Number(p.cb)) : today);
      log_(me.username, input.id ? 'Sửa chuyên đề' : 'Thêm chuyên đề', ma + ': ' + ten + ' (' + pcs.length + ' cán bộ)');
      return { id, ver: bump() };
    });
  },
  apiXoaChuyenDe(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver);
      const c = one('SELECT * FROM chuyen_de WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy chuyên đề.');
      const n = endPc('p.chuyen_de_id=?', [c.id], today_(), 'Chuyên đề bị xóa', me.username);
      db.prepare('DELETE FROM chuyen_de WHERE id=?').run(c.id);
      log_(me.username, 'Xóa chuyên đề', c.ma + ': ' + c.ten + (n ? ' (' + n + ' lượt phân công chuyển vào lịch sử)' : ''));
      return { ver: bump() };
    });
  },
});
