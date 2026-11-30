'use strict';
// API đọc toàn bộ dữ liệu cho giao diện. Cấu trúc kết quả xem docs/04-api.md.
const plain = (rows) => rows.map((x) => Object.assign({}, x));

module.exports = ({ db, auth, curVer }) => {
  function snapshot() {
    const pb = db.prepare('SELECT id, ten, viet_tat AS vt FROM phong_ban ORDER BY thu_tu, id').all();
    const doi = db.prepare('SELECT id, phong_ban_id AS pb, ten FROM doi ORDER BY thu_tu, id').all();
    const cb = db.prepare('SELECT id, ma_cb AS ma, phong_ban_id AS pb, doi_id AS doi, ho_ten AS ten, trang_thai AS tt FROM can_bo ORDER BY thu_tu, id').all();
    const chd = db.prepare("SELECT id, ten, cap, truong AS tr FROM chuc_danh ORDER BY cap DESC, thu_tu, id").all();
    const kn = db.prepare(`SELECT k.id, k.can_bo_id AS cb, k.chuc_danh_id AS chd, k.phong_ban_id AS pb, k.doi_id AS doi, k.tu_ngay AS tu
      FROM chuc_danh_can_bo k JOIN chuc_danh c ON c.id = k.chuc_danh_id ORDER BY c.cap DESC, c.thu_tu, k.id`).all()
      .map((r) => ({ id: r.id, cb: r.cb, chd: r.chd, dv: r.doi ? 'd' + r.doi : 'p' + r.pb, tu: r.tu || '' }));
    const qt = db.prepare('SELECT * FROM qua_trinh_cong_tac ORDER BY can_bo_id, ngay IS NOT NULL, ngay, id').all().map((r) => ({
      id: r.id, cb: r.can_bo_id, ngay: r.ngay || '', loai: r.loai,
      tu: { pid: r.tu_phong_id, doi: r.tu_doi_id, ten: r.tu_doi, pb: r.tu_phong, cv: r.tu_chuc_vu },
      den: { pid: r.den_phong_id, doi: r.den_doi_id, ten: r.den_doi, pb: r.den_phong, cv: r.den_chuc_vu },
      qd: r.so_quyet_dinh, lyDo: r.ly_do, gc: r.ghi_chu, luc: r.ghi_luc
    }));
    const cd = db.prepare('SELECT id, ma, ten, linh_vuc AS lv, ghi_chu AS mota FROM chuyen_de ORDER BY ma, id').all();
    // dv: đơn vị phụ trách ('p3' phòng / 'd5' đội), phần tử đầu là đơn vị chủ trì
    const byId = new Map(cd.map((c) => [c.id, Object.assign({}, c, { dv: [], pc: [] })]));
    for (const r of db.prepare('SELECT chuyen_de_id AS c, phong_ban_id AS p, doi_id AS d FROM chuyen_de_don_vi ORDER BY chuyen_de_id, chu_tri DESC, thu_tu').all()) {
      byId.get(r.c).dv.push(r.d ? 'd' + r.d : 'p' + r.p);
    }
    for (const r of db.prepare('SELECT chuyen_de_id AS c, can_bo_id AS b, vai_tro AS v, tu_ngay AS t FROM phan_cong ORDER BY chuyen_de_id, vai_tro, rowid').all()) {
      byId.get(r.c).pc.push({ cb: r.b, vt: r.v === 'chu_tri' ? 'c' : 'p', tu: r.t || '' });
    }
    const ls = db.prepare('SELECT * FROM lich_su_phan_cong ORDER BY den_ngay DESC, id DESC').all().map((r) => ({
      id: r.id, cb: r.can_bo_id, cd: r.chuyen_de_id, ma: r.cd_ma, ten: r.cd_ten, vt: r.vai_tro === 'chu_tri' ? 'c' : 'p',
      tu: r.tu_ngay || '', den: r.den_ngay, lyDo: r.ly_do
    }));
    return { pb: plain(pb), doi: plain(doi), cb: plain(cb), chd: plain(chd), kn, cd: [...byId.values()], qt, ls };
  }

  return {
    apiTaiDuLieu(ctx, token) {
      const me = auth(token);
      return Object.assign({ me: { username: me.username, vaiTro: me.vaiTro }, ver: curVer() }, snapshot());
    }
  };
};
