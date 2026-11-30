'use strict';
// API đọc toàn bộ dữ liệu cho giao diện. Cấu trúc kết quả xem docs/04-api.md.
const plain = (rows) => rows.map((x) => Object.assign({}, x));

module.exports = ({ db, auth, curVer }) => {
  function snapshot() {
    const pb = db.prepare('SELECT id, ten, viet_tat AS vt FROM phong_ban ORDER BY thu_tu, id').all();
    const doi = db.prepare('SELECT id, phong_ban_id AS pb, ten FROM doi ORDER BY thu_tu, id').all();
    const cb = db.prepare('SELECT id, ma_cb AS ma, doi_id AS doi, ho_ten AS ten, chuc_vu AS cv, trang_thai AS tt FROM can_bo ORDER BY thu_tu, id').all();
    const qt = db.prepare('SELECT * FROM qua_trinh_cong_tac ORDER BY can_bo_id, ngay IS NOT NULL, ngay, id').all().map((r) => ({
      id: r.id, cb: r.can_bo_id, ngay: r.ngay || '', loai: r.loai,
      tu: { doi: r.tu_doi_id, ten: r.tu_doi, pb: r.tu_phong, cv: r.tu_chuc_vu },
      den: { doi: r.den_doi_id, ten: r.den_doi, pb: r.den_phong, cv: r.den_chuc_vu },
      qd: r.so_quyet_dinh, lyDo: r.ly_do, gc: r.ghi_chu, luc: r.ghi_luc
    }));
    const cd = db.prepare('SELECT id, ma, ten, linh_vuc AS lv, ghi_chu AS mota FROM chuyen_de ORDER BY ma, id').all();
    const byId = new Map(cd.map((c) => [c.id, Object.assign({}, c, { dois: [], pc: [] })]));
    for (const r of db.prepare('SELECT chuyen_de_id AS c, doi_id AS d FROM chuyen_de_doi ORDER BY chuyen_de_id, chu_quan DESC, thu_tu').all()) byId.get(r.c).dois.push(r.d);
    for (const r of db.prepare('SELECT chuyen_de_id AS c, can_bo_id AS b, vai_tro AS v, tu_ngay AS t FROM phan_cong ORDER BY chuyen_de_id, vai_tro, rowid').all()) {
      byId.get(r.c).pc.push({ cb: r.b, vt: r.v === 'chu_tri' ? 'c' : 'p', tu: r.t || '' });
    }
    const ls = db.prepare('SELECT * FROM lich_su_phan_cong ORDER BY den_ngay DESC, id DESC').all().map((r) => ({
      id: r.id, cb: r.can_bo_id, cd: r.chuyen_de_id, ma: r.cd_ma, ten: r.cd_ten, vt: r.vai_tro === 'chu_tri' ? 'c' : 'p',
      tu: r.tu_ngay || '', den: r.den_ngay, lyDo: r.ly_do
    }));
    return { pb: plain(pb), doi: plain(doi), cb: plain(cb), cd: [...byId.values()], qt, ls };
  }

  return {
    apiTaiDuLieu(ctx, token) {
      const me = auth(token);
      return Object.assign({ me: { username: me.username, vaiTro: me.vaiTro }, ver: curVer() }, snapshot());
    }
  };
};
