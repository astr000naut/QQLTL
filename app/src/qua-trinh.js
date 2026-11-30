'use strict';
// Quá trình công tác của cán bộ: vị trí tại thời điểm ghi, ghi một dòng lịch sử, kiểm tra ngày hiệu lực.
const { fail, text_, longText_, today_, now_, dmy } = require('./util');

/** Không thuộc đội nào (trước khi tiếp nhận / sau khi chuyển đi). */
const NOWHERE = Object.freeze({ id: null, doi: '', phong: '', cv: '' });
const QT_COLS = 'can_bo_id, ngay, loai, tu_doi_id, tu_doi, tu_phong, tu_chuc_vu, den_doi_id, den_doi, den_phong, den_chuc_vu, so_quyet_dinh, ly_do, ghi_chu, nguoi_ghi, ghi_luc';
const QT_INSERT = 'INSERT INTO qua_trinh_cong_tac (' + QT_COLS + ') VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)';
/** Số quyết định, lý do, ghi chú từ dữ liệu người dùng gửi lên. */
const qtMeta = (input) => ({ soQd: text_(input.soQd, 100), lyDo: text_(input.lyDo, 200), ghiChu: longText_(input.ghiChu, 1000) });

function createQuaTrinh({ db, one }) {
  /** Vị trí công tác: giữ cả id đội lẫn tên đội, tên phòng (để lịch sử không đổi khi đội bị đổi tên hoặc xóa). */
  function at(doiId, cv) {
    const r = doiId ? one('SELECT d.ten AS d, p.ten AS p FROM doi d JOIN phong_ban p ON p.id = d.phong_ban_id WHERE d.id=?', doiId) : null;
    return r ? { id: doiId, doi: r.d, phong: r.p, cv: cv || '' } : Object.assign({}, NOWHERE, { cv: cv || '' });
  }
  /**
   * Ghi một dòng quá trình công tác.
   * @param {'khoi_tao'|'tiep_nhan'|'dieu_chuyen'|'chuc_vu'|'chuyen_di'} loai
   * @param {string|null} ngay ngày hiệu lực YYYY-MM-DD (null với khoi_tao)
   * @param {{id,doi,phong,cv}} tu vị trí cũ  @param {{id,doi,phong,cv}} den vị trí mới
   * @param {{soQd?,lyDo?,ghiChu?}} [m]
   */
  function addQt(cbId, loai, ngay, tu, den, m, user, luc) {
    m = m || {};
    db.prepare(QT_INSERT).run(
      cbId, ngay || null, loai, tu.id, tu.doi, tu.phong, tu.cv, den.id, den.doi, den.phong, den.cv,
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
  const allMaCb = () => db.prepare('SELECT ma_cb AS m FROM can_bo').all().map((r) => r.m);

  return { at, addQt, ngay_, allMaCb };
}

module.exports = { createQuaTrinh, NOWHERE, QT_COLS, QT_INSERT, qtMeta };
