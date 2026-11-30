'use strict';
// API cán bộ: thêm, sửa mã/họ tên, điều chuyển, chuyển khỏi đơn vị, phân công chuyên đề, xóa; sửa/xóa dòng quá trình công tác.
const { CV, DANG, DI } = require('../config');
const { fail, text_, uniq, dmy, nextMaCb, maCb_ } = require('../util');
const { ADMIN_ONLY } = require('../auth');
const { NOWHERE, qtMeta } = require('../qua-trinh');

module.exports = ({ db, tx, one, cnt, log_, auth, checkVer, bump, at, addQt, ngay_, endPc, allMaCb }) => ({
  // Thêm cán bộ: {ma?, ten, cv, doi, ngay?, soQd?, ghiChu?} – ghi "Tiếp nhận" vào quá trình công tác.
  // Sửa cán bộ: {id, ma, ten} – chỉ sửa mã và họ tên; đổi đội/chức vụ dùng apiDieuChuyenCanBo để có lịch sử.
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
        if (!CV[input.cv]) fail('Chức vụ không hợp lệ.');
        const doi = one('SELECT * FROM doi WHERE id=?', Number(input.doi)); if (!doi) fail('Đội không hợp lệ.');
        const ngay = ngay_(input.ngay);
        if (!ma) ma = nextMaCb(allMaCb());
        const n = cnt('SELECT COUNT(*) n FROM can_bo WHERE doi_id=?', doi.id);
        id = Number(uniq(() => db.prepare('INSERT INTO can_bo (ma_cb, doi_id, ho_ten, chuc_vu, thu_tu) VALUES (?,?,?,?,?)').run(ma, doi.id, ten, input.cv, n + 1).lastInsertRowid, dup()));
        addQt(id, 'tiep_nhan', ngay, NOWHERE, at(doi.id, input.cv), qtMeta(input), me.username);
        log_(me.username, 'Thêm cán bộ', ten + ' (' + ma + ', ' + doi.ten + ')');
      }
      return { id, ma, ver: bump() };
    });
  },
  // Điều chuyển đội và/hoặc thay đổi chức vụ cán bộ đang công tác; với cán bộ đã chuyển đi thì là tiếp nhận trở lại.
  // input: {doi, cv, ngay, soQd?, ghiChu?}; cheDo = 'go' để gỡ mọi phân công khi chuyển sang đội khác.
  apiDieuChuyenCanBo(ctx, token, ver, id, input, cheDo) {
    return tx(() => {
      const me = auth(token, ADMIN_ONLY); checkVer(ver); input = input || {};
      const c = one('SELECT * FROM can_bo WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy cán bộ.');
      if (!CV[input.cv]) fail('Chức vụ không hợp lệ.');
      const doi = one('SELECT * FROM doi WHERE id=?', Number(input.doi)); if (!doi) fail('Vui lòng chọn đội.');
      const ngay = ngay_(input.ngay, c.id), m = qtMeta(input);
      const den = at(doi.id, input.cv);
      let loai, note = '';
      if (c.trang_thai !== DANG) loai = 'tiep_nhan';
      else if (c.doi_id !== doi.id) {
        loai = 'dieu_chuyen';
        if (cheDo === 'go') {
          const n = endPc('p.can_bo_id=?', [c.id], ngay, 'Điều chuyển sang ' + doi.ten, me.username);
          if (n) note = ' (gỡ khỏi ' + n + ' chuyên đề)';
        }
      } else if (c.chuc_vu !== input.cv) loai = 'chuc_vu';
      else fail('Đội và chức vụ mới trùng với hiện tại. Vui lòng chọn đội hoặc chức vụ khác.');
      const tu = c.trang_thai === DANG ? at(c.doi_id, c.chuc_vu) : NOWHERE;
      addQt(c.id, loai, ngay, tu, den, m, me.username);
      db.prepare('UPDATE can_bo SET doi_id=?, chuc_vu=?, trang_thai=? WHERE id=?').run(doi.id, input.cv, DANG, c.id);
      const label = { tiep_nhan: 'Tiếp nhận lại cán bộ', dieu_chuyen: 'Điều chuyển cán bộ', chuc_vu: 'Thay đổi chức vụ' }[loai];
      log_(me.username, label, c.ho_ten + ' (' + c.ma_cb + '): ' + (tu.doi ? tu.doi + ', ' + CV[tu.cv] + ' → ' : '') + den.doi + ', ' + CV[den.cv] + ', hiệu lực ' + dmy(ngay) + (m.soQd ? ', QĐ ' + m.soQd : '') + note);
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
      const tu = at(c.doi_id, c.chuc_vu);
      const n = endPc('p.can_bo_id=?', [c.id], ngay, 'Chuyển khỏi đơn vị: ' + m.lyDo, me.username);
      addQt(c.id, 'chuyen_di', ngay, tu, NOWHERE, m, me.username);
      db.prepare('UPDATE can_bo SET doi_id=NULL, trang_thai=? WHERE id=?').run(DI, c.id);
      log_(me.username, 'Cán bộ chuyển khỏi đơn vị', c.ho_ten + ' (' + c.ma_cb + '), ' + tu.doi + ': ' + m.lyDo + ', hiệu lực ' + dmy(ngay) + (m.soQd ? ', QĐ ' + m.soQd : '') + (n ? ' (gỡ khỏi ' + n + ' chuyên đề)' : ''));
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
  // Sửa ngày hiệu lực, số quyết định, lý do, ghi chú của một dòng quá trình công tác (không đổi đội/chức vụ).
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
  // Xóa dòng ghi sai; không thay đổi đội, chức vụ, trạng thái hiện tại của cán bộ.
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
