'use strict';
// API cán bộ: thêm, sửa mã/họ tên, điều chuyển (đội hoặc trực thuộc phòng), chuyển khỏi đơn vị, phân công chuyên đề, xóa; sửa/xóa dòng quá trình công tác.
const { DANG, DI } = require('../config');
const { fail, text_, uniq, dmy, nextMaCb, maCb_ } = require('../util');
const { ADMIN_ONLY } = require('../auth');
const { NOWHERE, qtMeta } = require('../qua-trinh');

module.exports = ({ db, tx, one, cnt, log_, auth, checkVer, bump, at, addQt, ngay_, endPc, allMaCb, unit_, rolesOf, rolesText, endRoles, giaoChucDanh }) => ({
  // Thêm cán bộ: {ma?, ten, noi: 'd5'|'p3', chucDanh?, ngay?, soQd?, ghiChu?} – ghi "Tiếp nhận" (và "Bổ nhiệm" nếu có chức danh).
  //   noi: đội, hoặc phòng (cán bộ trực thuộc phòng, không ở đội nào). Cách gọi cũ {doi: id} vẫn dùng được.
  // Sửa cán bộ: {id, ma, ten} – chỉ sửa mã và họ tên; đổi nơi công tác, chức danh dùng các API riêng để có lịch sử.
  apiLuuCanBo(ctx, token, ver, input) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver); input = input || {};
      const ten = text_(input.ten, 120); if (!ten) fail('Vui lòng nhập họ tên.');
      let ma = maCb_(input.ma), id = Number(input.id);
      const dup = () => 'Mã cán bộ "' + ma + '" đã được dùng cho cán bộ khác.';
      if (id) {
        const cur = one('SELECT * FROM can_bo WHERE id=?', id); if (!cur) fail('Không tìm thấy cán bộ.');
        if (!ma) fail('Vui lòng nhập mã cán bộ.');
        uniq(() => db.prepare('UPDATE can_bo SET ma_cb=?, ho_ten=? WHERE id=?').run(ma, ten, id), dup());
        const ch = [cur.ma_cb !== ma ? 'mã ' + cur.ma_cb + ' → ' + ma : '', cur.ho_ten !== ten ? 'họ tên ' + cur.ho_ten + ' → ' + ten : ''].filter(Boolean);
        log_(me.username, 'Sửa cán bộ', ten + ' (' + ma + ')' + (ch.length ? ': ' + ch.join('; ') : ''));
      } else {
        const u = unit_(input.noi != null ? input.noi : input.doi, 'Vui lòng chọn đội hoặc phòng công tác.');
        const ngay = ngay_(input.ngay), m = qtMeta(input);
        if (!ma) ma = nextMaCb(allMaCb());
        const n = cnt('SELECT COUNT(*) n FROM can_bo WHERE phong_ban_id=? AND doi_id IS ?', u.pb, u.doi);
        id = Number(uniq(() => db.prepare('INSERT INTO can_bo (ma_cb, phong_ban_id, doi_id, ho_ten, thu_tu) VALUES (?,?,?,?,?)').run(ma, u.pb, u.doi, ten, n + 1).lastInsertRowid, dup()));
        addQt(id, 'tiep_nhan', ngay, NOWHERE, at(u), m, me.username);
        const cv = Number(input.chucDanh) ? giaoChucDanh(id, Number(input.chucDanh), u, ngay, m, me.username) : '';
        log_(me.username, 'Thêm cán bộ', ten + ' (' + ma + ', ' + u.ten + (cv ? ', ' + cv : '') + ')');
      }
      return { id, ma, ver: bump() };
    });
  },
  // Điều chuyển nơi công tác (đội, hoặc trực thuộc phòng) cán bộ đang công tác; với cán bộ đã chuyển đi thì là tiếp nhận trở lại.
  // input: {noi, ngay, soQd?, ghiChu?, thoi?: [id chức danh đang giữ cần thôi], chucDanh?: id chức danh giao tại nơi mới}
  // cheDo = 'go' để gỡ mọi phân công chuyên đề khi chuyển sang nơi khác.
  apiDieuChuyenCanBo(ctx, token, ver, id, input, cheDo) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver); input = input || {};
      const c = one('SELECT * FROM can_bo WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy cán bộ.');
      const u = unit_(input.noi != null ? input.noi : input.doi, 'Vui lòng chọn đội hoặc phòng.');
      const ngay = ngay_(input.ngay, c.id), m = qtMeta(input);
      const cur = rolesOf(c.id), thoiIds = new Set((Array.isArray(input.thoi) ? input.thoi : []).map(Number));
      const thoi = cur.filter((r) => thoiIds.has(r.id));
      if (thoi.length !== thoiIds.size) fail('Có chức danh không hợp lệ hoặc cán bộ không còn giữ.');
      const cdId = Number(input.chucDanh) || 0;
      const back = c.trang_thai !== DANG, moved = back || c.phong_ban_id !== u.pb || c.doi_id !== u.doi;
      if (!moved && !thoi.length && !cdId) fail('Nơi công tác mới trùng với hiện tại. Vui lòng chọn đội hoặc phòng khác.');
      let note = '';
      const tu = back ? NOWHERE : at({ pb: c.phong_ban_id, doi: c.doi_id });
      endRoles(c.id, thoi, ngay, m, me.username);
      if (moved) {
        if (!back && cheDo === 'go') {
          const n = endPc('p.can_bo_id=?', [c.id], ngay, 'Điều chuyển sang ' + u.ten, me.username);
          if (n) note += ' (gỡ khỏi ' + n + ' chuyên đề)';
        }
        addQt(c.id, back ? 'tiep_nhan' : 'dieu_chuyen', ngay, tu, at(u), m, me.username);
        db.prepare('UPDATE can_bo SET phong_ban_id=?, doi_id=?, trang_thai=? WHERE id=?').run(u.pb, u.doi, DANG, c.id);
      }
      const cv = cdId ? giaoChucDanh(c.id, cdId, u, ngay, m, me.username) : '';
      const what = [moved ? (tu.phong ? (tu.doi || tu.phong) + ' → ' : '') + u.ten : '', thoi.length ? 'thôi ' + rolesText(thoi) : '', cv ? 'giao ' + cv : ''].filter(Boolean);
      log_(me.username, back ? 'Tiếp nhận lại cán bộ' : moved ? 'Điều chuyển cán bộ' : 'Thay đổi chức danh', c.ho_ten + ' (' + c.ma_cb + '): ' + what.join('; ') + ', hiệu lực ' + dmy(ngay) + (m.soQd ? ', QĐ ' + m.soQd : '') + note);
      return { ver: bump() };
    });
  },
  // Cán bộ chuyển khỏi đơn vị (nghỉ hưu, chuyển công tác nơi khác…): giữ hồ sơ và lịch sử, gỡ mọi phân công.
  apiChuyenDiCanBo(ctx, token, ver, id, input) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver); input = input || {};
      const c = one('SELECT * FROM can_bo WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy cán bộ.');
      if (c.trang_thai !== DANG) fail('Cán bộ này đã chuyển khỏi đơn vị.');
      const ngay = ngay_(input.ngay, c.id), m = qtMeta(input);
      if (!m.lyDo) fail('Vui lòng nhập lý do (ví dụ: nghỉ hưu, chuyển công tác).');
      // chức danh đang giữ được ghi vào dòng "Chuyển khỏi đơn vị" rồi bỏ
      const roles = rolesOf(c.id), tu = at({ pb: c.phong_ban_id, doi: c.doi_id }, rolesText(roles));
      const n = endPc('p.can_bo_id=?', [c.id], ngay, 'Chuyển khỏi đơn vị: ' + m.lyDo, me.username);
      addQt(c.id, 'chuyen_di', ngay, tu, NOWHERE, m, me.username);
      db.prepare('DELETE FROM chuc_danh_can_bo WHERE can_bo_id=?').run(c.id);
      db.prepare('UPDATE can_bo SET phong_ban_id=NULL, doi_id=NULL, trang_thai=? WHERE id=?').run(DI, c.id);
      log_(me.username, 'Cán bộ chuyển khỏi đơn vị', c.ho_ten + ' (' + c.ma_cb + '), ' + (tu.doi || tu.phong) + ': ' + m.lyDo + ', hiệu lực ' + dmy(ngay) + (m.soQd ? ', QĐ ' + m.soQd : '') + (n ? ' (gỡ khỏi ' + n + ' chuyên đề)' : ''));
      return { ver: bump() };
    });
  },
  // Phân công thêm chuyên đề cho một cán bộ đang công tác (dùng ngay sau khi điều chuyển, tiếp nhận).
  // list: [{cd, vt: 'c'|'p'}]; ngay: ngày bắt đầu phụ trách (mặc định hôm nay).
  apiPhanCongCanBo(ctx, token, ver, id, list, ngay) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver);
      const c = one('SELECT * FROM can_bo WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy cán bộ.');
      if (c.trang_thai !== DANG) fail(c.ho_ten + ' đã chuyển khỏi đơn vị, không thể phân công.');
      list = Array.isArray(list) ? list : [];
      if (!list.length) fail('Vui lòng chọn ít nhất một chuyên đề.');
      const tu = ngay_(ngay), seen = new Set(), ma = [];
      for (const p of list) {
        const t = one('SELECT id, ma FROM chuyen_de WHERE id=?', Number(p && p.cd)); if (!t) fail('Có chuyên đề không hợp lệ.');
        if (p.vt !== 'c' && p.vt !== 'p') fail('Vai trò không hợp lệ.');
        if (seen.has(t.id)) fail('Chuyên đề ' + t.ma + ' được chọn hai lần.');
        if (one('SELECT 1 AS x FROM phan_cong WHERE chuyen_de_id=? AND can_bo_id=?', t.id, c.id)) fail('Cán bộ đã được phân công chuyên đề ' + t.ma + '.');
        seen.add(t.id);
        db.prepare('INSERT INTO phan_cong (chuyen_de_id, can_bo_id, vai_tro, tu_ngay) VALUES (?,?,?,?)').run(t.id, c.id, p.vt === 'c' ? 'chu_tri' : 'phoi_hop', tu);
        ma.push(t.ma + (p.vt === 'c' ? ' (chủ trì)' : ' (phối hợp)'));
      }
      log_(me.username, 'Phân công chuyên đề', c.ho_ten + ' (' + c.ma_cb + '): ' + ma.join(', ') + ', từ ' + dmy(tu));
      return { ver: bump() };
    });
  },
  apiXoaCanBo(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver);
      const c = one('SELECT * FROM can_bo WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy cán bộ.');
      const n = cnt('SELECT COUNT(*) n FROM phan_cong WHERE can_bo_id=?', c.id);
      db.prepare('DELETE FROM can_bo WHERE id=?').run(c.id);
      log_(me.username, 'Xóa cán bộ', c.ho_ten + ' (' + c.ma_cb + ')' + (n ? ' (gỡ khỏi ' + n + ' chuyên đề)' : ''));
      return { ver: bump() };
    });
  },
  // Sửa ngày hiệu lực, số quyết định, lý do, ghi chú của một dòng quá trình công tác (không đổi nơi công tác, chức danh).
  apiSuaQuaTrinh(ctx, token, ver, id, input) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver); input = input || {};
      const r = one('SELECT * FROM qua_trinh_cong_tac WHERE id=?', Number(id)); if (!r) fail('Không tìm thấy dòng quá trình công tác.');
      const ngay = r.loai === 'khoi_tao' ? null : ngay_(input.ngay), m = qtMeta(input);
      if (r.loai === 'chuyen_di' && !m.lyDo) fail('Vui lòng nhập lý do.');
      db.prepare('UPDATE qua_trinh_cong_tac SET ngay=?, so_quyet_dinh=?, ly_do=?, ghi_chu=? WHERE id=?').run(ngay, m.soQd, m.lyDo, m.ghiChu, r.id);
      const c = one('SELECT ho_ten, ma_cb FROM can_bo WHERE id=?', r.can_bo_id);
      log_(me.username, 'Sửa quá trình công tác', c.ho_ten + ' (' + c.ma_cb + ')' + (ngay ? ', ngày ' + dmy(ngay) : ''));
      return { ver: bump() };
    });
  },
  // Xóa dòng ghi sai; không thay đổi nơi công tác, chức danh, trạng thái hiện tại của cán bộ.
  apiXoaQuaTrinh(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver);
      const r = one('SELECT * FROM qua_trinh_cong_tac WHERE id=?', Number(id)); if (!r) fail('Không tìm thấy dòng quá trình công tác.');
      db.prepare('DELETE FROM qua_trinh_cong_tac WHERE id=?').run(r.id);
      const c = one('SELECT ho_ten, ma_cb FROM can_bo WHERE id=?', r.can_bo_id);
      log_(me.username, 'Xóa dòng quá trình công tác', c.ho_ten + ' (' + c.ma_cb + ')' + (r.ngay ? ', ngày ' + dmy(r.ngay) : ''));
      return { ver: bump() };
    });
  },
});
