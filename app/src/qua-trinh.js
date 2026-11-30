'use strict';
// Quá trình công tác của cán bộ (vị trí tại thời điểm ghi, ngày hiệu lực) và lịch sử phân công chuyên đề.
const { fail, text_, longText_, today_, now_, dmy } = require('./util');

/** Không thuộc đơn vị nào (trước khi tiếp nhận / sau khi chuyển đi). */
const NOWHERE = Object.freeze({ pid: null, id: null, doi: '', phong: '', cv: '' });
const QT_COLS = 'can_bo_id, ngay, loai, tu_phong_id, tu_doi_id, tu_doi, tu_phong, tu_chuc_vu, den_phong_id, den_doi_id, den_doi, den_phong, den_chuc_vu, so_quyet_dinh, ly_do, ghi_chu, nguoi_ghi, ghi_luc';
const QT_INSERT = 'INSERT INTO qua_trinh_cong_tac (' + QT_COLS + ') VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)';
/** Khóa đơn vị dùng ở API và giao diện: 'p3' = phòng id 3, 'd5' = đội id 5. */
const unitKey = (u) => (u.doi ? 'd' + u.doi : u.pb ? 'p' + u.pb : '');
const LS_INSERT = 'INSERT INTO lich_su_phan_cong (can_bo_id, chuyen_de_id, cd_ma, cd_ten, vai_tro, tu_ngay, den_ngay, ly_do, nguoi_ghi, ghi_luc) VALUES (?,?,?,?,?,?,?,?,?,?)';
/** Số quyết định, lý do, ghi chú từ dữ liệu người dùng gửi lên. */
const qtMeta = (input) => ({ soQd: text_(input.soQd, 100), lyDo: text_(input.lyDo, 200), ghiChu: longText_(input.ghiChu, 1000) });

function createQuaTrinh({ db, one }) {
  /**
   * Vị trí công tác: giữ cả id lẫn tên đội, tên phòng (để lịch sử không đổi khi đơn vị bị đổi tên hoặc xóa).
   * @param {{pb?: number, doi?: number|null}} u đơn vị (đội, hoặc phòng khi không có đội)
   * @param {string} [cv] tên chức danh (với dòng bổ nhiệm / thôi chức danh) hoặc danh sách chức danh
   */
  function at(u, cv) {
    u = u || {};
    if (u.doi) {
      const r = one('SELECT d.ten AS d, p.ten AS p, p.id AS pid FROM doi d JOIN phong_ban p ON p.id = d.phong_ban_id WHERE d.id=?', u.doi);
      if (r) return { pid: r.pid, id: u.doi, doi: r.d, phong: r.p, cv: cv || '' };
    } else if (u.pb) {
      const r = one('SELECT ten FROM phong_ban WHERE id=?', u.pb);
      if (r) return { pid: u.pb, id: null, doi: '', phong: r.ten, cv: cv || '' };
    }
    return Object.assign({}, NOWHERE, { cv: cv || '' });
  }
  /**
   * Đọc đơn vị từ khóa 'p3' / 'd5' (hoặc số id đội, cách gọi cũ). Báo lỗi nếu không có.
   * @returns {{pb: number, doi: number|null, ten: string, cap: 'phong'|'doi'}}
   */
  function unit_(v, msg) {
    const m = /^([pd])(\d+)$/.exec(String(v == null ? '' : v)) || (Number(v) ? ['', 'd', String(v)] : null);
    if (m && m[1] === 'd') {
      const d = one('SELECT id, phong_ban_id AS pb, ten FROM doi WHERE id=?', Number(m[2]));
      if (d) return { pb: d.pb, doi: d.id, ten: d.ten, cap: 'doi' };
    } else if (m) {
      const p = one('SELECT id, ten FROM phong_ban WHERE id=?', Number(m[2]));
      if (p) return { pb: p.id, doi: null, ten: p.ten, cap: 'phong' };
    }
    return fail(msg || 'Vui lòng chọn phòng hoặc đội.');
  }
  /** Chức danh đang giữ của cán bộ, kèm tên chức danh và tên đơn vị. */
  const rolesOf = (cbId) => db.prepare(`SELECT k.id, k.chuc_danh_id AS cd, k.phong_ban_id AS pb, k.doi_id AS doi, k.tu_ngay AS tu, c.ten AS cv,
      COALESCE(d.ten, p.ten) AS dv FROM chuc_danh_can_bo k JOIN chuc_danh c ON c.id = k.chuc_danh_id
      LEFT JOIN doi d ON d.id = k.doi_id LEFT JOIN phong_ban p ON p.id = k.phong_ban_id
      WHERE k.can_bo_id=? ORDER BY c.cap DESC, c.thu_tu, k.id`).all(cbId);
  /** "Đội trưởng Đội 1; Phụ trách Phòng B" */
  const rolesText = (list) => list.map((r) => r.cv + ' ' + r.dv).join('; ');
  /**
   * Ghi một dòng quá trình công tác.
   * @param {'khoi_tao'|'tiep_nhan'|'dieu_chuyen'|'chuc_vu'|'chuyen_di'|'bo_nhiem'|'thoi_chuc_danh'} loai
   * @param {string|null} ngay ngày hiệu lực YYYY-MM-DD (null với khoi_tao)
   * @param {{pid,id,doi,phong,cv}} tu vị trí cũ  @param {{pid,id,doi,phong,cv}} den vị trí mới (kết quả `at`)
   * @param {{soQd?,lyDo?,ghiChu?}} [m]
   */
  function addQt(cbId, loai, ngay, tu, den, m, user, luc) {
    m = m || {};
    db.prepare(QT_INSERT).run(
      cbId, ngay || null, loai, tu.pid, tu.id, tu.doi, tu.phong, tu.cv, den.pid, den.id, den.doi, den.phong, den.cv,
      m.soQd || '', m.lyDo || '', m.ghiChu || '', user || '', luc || now_());
  }
  /** Ngày hiệu lực: mặc định hôm nay; không sau hôm nay; không trước lần thay đổi gần nhất của cán bộ (nếu truyền canBoId). */
  function ngay_(v, canBoId) {
    const s = String(v == null ? '' : v).trim() || today_();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (!d || d.getUTCDate() !== +m[3] || d.getUTCMonth() !== +m[2] - 1 || +m[1] < 1950) fail('Ngày hiệu lực không hợp lệ.');
    if (s > today_()) fail('Ngày hiệu lực không được sau ngày hôm nay, vì thay đổi có hiệu lực ngay khi lưu.');
    if (canBoId) {
      const l = one('SELECT MAX(ngay) AS m FROM qua_trinh_cong_tac WHERE can_bo_id=?', canBoId).m;
      if (l && s < l) fail('Ngày hiệu lực không được trước ngày của lần thay đổi gần nhất (' + dmy(l) + ').');
    }
    return s;
  }
  /**
   * Kết thúc các phân công thỏa `where` (điều kiện trên bảng phan_cong, bí danh `p`): chép sang lich_su_phan_cong rồi xóa.
   * @returns {number} số lượt phân công đã kết thúc
   */
  function endPc(where, args, ngay, lyDo, user) {
    const rows = db.prepare(`SELECT p.chuyen_de_id AS c, p.can_bo_id AS b, p.vai_tro AS v, p.tu_ngay AS t, d.ma, d.ten
      FROM phan_cong p JOIN chuyen_de d ON d.id = p.chuyen_de_id WHERE ${where}`).all(...args);
    const ins = db.prepare(LS_INSERT), del = db.prepare('DELETE FROM phan_cong WHERE chuyen_de_id=? AND can_bo_id=?'), luc = now_();
    for (const r of rows) {
      ins.run(r.b, r.c, r.ma, r.ten, r.v, r.t && r.t > ngay ? null : r.t, ngay, lyDo || '', user || '', luc);
      del.run(r.c, r.b);
    }
    return rows.length;
  }
  const allMaCb = () => db.prepare('SELECT ma_cb AS m FROM can_bo').all().map((r) => r.m);

  /** Thôi các chức danh (mảng dòng của rolesOf): ghi dòng "Thôi chức danh" cho từng chức danh rồi xóa. */
  function endRoles(cbId, list, ngay, m, user) {
    for (const r of list) {
      addQt(cbId, 'thoi_chuc_danh', ngay, at(r, r.cv), NOWHERE, m, user);
      db.prepare('DELETE FROM chuc_danh_can_bo WHERE id=?').run(r.id);
    }
  }

  /**
   * Giao chức danh `cdId` tại đơn vị `u` (kết quả unit_) cho cán bộ đang công tác; ghi dòng "Bổ nhiệm".
   * @returns {string} "Tên chức danh Tên đơn vị" (để ghi nhật ký)
   */
  function giaoChucDanh(cbId, cdId, u, ngay, m, user) {
    const r = one('SELECT * FROM chuc_danh WHERE id=?', cdId); if (!r) fail('Chức danh không hợp lệ.');
    if (r.cap !== u.cap) fail('Chức danh "' + r.ten + '" dùng cho ' + (r.cap === 'phong' ? 'phòng' : 'đội') + ', không giao được ở ' + u.ten + '.');
    if (one('SELECT 1 AS x FROM chuc_danh_can_bo WHERE can_bo_id=? AND chuc_danh_id=? AND phong_ban_id IS ? AND doi_id IS ?', cbId, cdId, u.doi ? null : u.pb, u.doi)) {
      fail('Cán bộ đang giữ chức danh ' + r.ten + ' ' + u.ten + '.');
    }
    db.prepare('INSERT INTO chuc_danh_can_bo (can_bo_id, chuc_danh_id, phong_ban_id, doi_id, tu_ngay) VALUES (?,?,?,?,?)').run(cbId, cdId, u.doi ? null : u.pb, u.doi, ngay);
    addQt(cbId, 'bo_nhiem', ngay, NOWHERE, at(u, r.ten), m, user);
    return r.ten + ' ' + u.ten;
  }

  return { at, addQt, ngay_, endPc, allMaCb, unit_, rolesOf, rolesText, endRoles, giaoChucDanh };
}

module.exports = { createQuaTrinh, NOWHERE, QT_COLS, QT_INSERT, LS_INSERT, qtMeta, unitKey };
