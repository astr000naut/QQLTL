'use strict';
// API phòng ban, đội.
const { fail, text_, uniq, vietTat } = require('../util');
const { ADMIN_ONLY } = require('../auth');

module.exports = ({ db, tx, one, cnt, log_, auth, checkVer, bump }) => ({
  apiLuuPhong(ctx, token, ver, input) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY);
      checkVer(ver);
      input = input || {};
      const ten = text_(input.ten, 120);
      if (!ten) fail('Vui lòng nhập tên phòng.');
      const vt = text_(input.vt, 20) || vietTat(ten);
      const dup = 'Đã có phòng tên "' + ten + '".';
      let id = Number(input.id);
      if (id) {
        if (!one('SELECT id FROM phong_ban WHERE id=?', id)) fail('Không tìm thấy phòng.');
        uniq(() => db.prepare('UPDATE phong_ban SET ten=?, viet_tat=? WHERE id=?').run(ten, vt, id), dup);
        log_(me.username, 'Sửa phòng', ten);
      } else {
        const n = cnt('SELECT COUNT(*) n FROM phong_ban');
        id = Number(uniq(() => db.prepare('INSERT INTO phong_ban (ten, viet_tat, thu_tu) VALUES (?,?,?)').run(ten, vt, n + 1).lastInsertRowid, dup));
        log_(me.username, 'Thêm phòng', ten);
      }
      return { id, ver: bump() };
    });
  },
  apiXoaPhong(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY);
      checkVer(ver);
      const p = one('SELECT * FROM phong_ban WHERE id=?', Number(id));
      if (!p) fail('Không tìm thấy phòng.');
      const n = cnt('SELECT COUNT(*) n FROM doi WHERE phong_ban_id=?', p.id);
      if (n) fail('Không xóa được: ' + p.ten + ' còn ' + n + ' đội. Vui lòng chuyển hoặc xóa các đội trước.');
      const nc = cnt('SELECT COUNT(*) n FROM can_bo WHERE phong_ban_id=?', p.id), nd = cnt('SELECT COUNT(*) n FROM chuyen_de_don_vi WHERE phong_ban_id=?', p.id);
      const nr = cnt('SELECT COUNT(*) n FROM chuc_danh_can_bo WHERE phong_ban_id=?', p.id);
      if (nc || nd || nr) fail('Không xóa được: ' + p.ten + ' còn ' + [nc && nc + ' cán bộ trực thuộc', nd && nd + ' chuyên đề', nr && nr + ' người giữ chức danh của phòng'].filter(Boolean).join(', ') + '. Vui lòng chuyển hoặc xóa trước.');
      db.prepare('DELETE FROM phong_ban WHERE id=?').run(p.id);
      log_(me.username, 'Xóa phòng', p.ten);
      return { ver: bump() };
    });
  },

  apiLuuDoi(ctx, token, ver, input) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY);
      checkVer(ver);
      input = input || {};
      const ten = text_(input.ten, 120);
      if (!ten) fail('Vui lòng nhập tên đội.');
      const pb = Number(input.pb);
      if (!one('SELECT id FROM phong_ban WHERE id=?', pb)) fail('Phòng không hợp lệ.');
      const dup = 'Đã có đội tên "' + ten + '".';
      let id = Number(input.id);
      if (id) {
        if (!one('SELECT id FROM doi WHERE id=?', id)) fail('Không tìm thấy đội.');
        uniq(() => db.prepare('UPDATE doi SET ten=?, phong_ban_id=? WHERE id=?').run(ten, pb, id), dup);
        db.prepare('UPDATE can_bo SET phong_ban_id=? WHERE doi_id=?').run(pb, id); // cán bộ của đội chuyển theo đội
        log_(me.username, 'Sửa đội', ten);
      } else {
        const n = cnt('SELECT COUNT(*) n FROM doi WHERE phong_ban_id=?', pb);
        id = Number(uniq(() => db.prepare('INSERT INTO doi (phong_ban_id, ten, thu_tu) VALUES (?,?,?)').run(pb, ten, n + 1).lastInsertRowid, dup));
        log_(me.username, 'Thêm đội', ten);
      }
      return { id, ver: bump() };
    });
  },
  apiXoaDoi(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY);
      checkVer(ver);
      const d = one('SELECT * FROM doi WHERE id=?', Number(id));
      if (!d) fail('Không tìm thấy đội.');
      const nc = cnt('SELECT COUNT(*) n FROM can_bo WHERE doi_id=?', d.id), nd = cnt('SELECT COUNT(*) n FROM chuyen_de_don_vi WHERE doi_id=?', d.id);
      const nr = cnt('SELECT COUNT(*) n FROM chuc_danh_can_bo WHERE doi_id=?', d.id);
      if (nc || nd || nr) fail('Không xóa được: ' + d.ten + ' còn ' + [nc && nc + ' cán bộ', nd && nd + ' chuyên đề', nr && nr + ' người giữ chức danh của đội'].filter(Boolean).join(', ') + '. Vui lòng chuyển hoặc xóa trước.');
      db.prepare('DELETE FROM doi WHERE id=?').run(d.id);
      log_(me.username, 'Xóa đội', d.ten);
      return { ver: bump() };
    });
  }
});
