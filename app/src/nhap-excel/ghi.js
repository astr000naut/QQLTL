'use strict';
// So sánh dữ liệu nhập với CSDL hiện tại và ghi thay thế toàn bộ; giữ quá trình công tác, lịch sử phân công
// theo mã cán bộ, mã chuyên đề.
const { DANG, DI } = require('../config');
const { norm, today_, now_, vietTat } = require('../util');
const { NOWHERE, QT_INSERT, LS_INSERT } = require('../qua-trinh');

function createNhapExcel({ db, at, addQt }) {
  /** Cán bộ trong file so với CSDL theo mã cán bộ: ai thay đổi đội/chức vụ/trạng thái, ai không còn trong file. */
  function importDiff(model) {
    const cur = new Map(db.prepare(`SELECT c.id, c.ma_cb, c.ho_ten, c.chuc_vu, c.trang_thai, c.doi_id, d.ten AS doi, p.ten AS phong
      FROM can_bo c LEFT JOIN doi d ON d.id = c.doi_id LEFT JOIN phong_ban p ON p.id = d.phong_ban_id`).all().map((x) => [norm(x.ma_cb), x]));
    const changed = [], seen = new Set();
    for (const x of model.cbs) {
      const o = cur.get(norm(x.ma));
      if (!o) continue;
      seen.add(o.id);
      const loai = o.trang_thai === DANG && x.tt !== DANG ? 'chuyen_di'
        : o.trang_thai !== DANG && x.tt === DANG ? 'tiep_nhan'
          : x.tt !== DANG ? null
            : norm(o.doi) !== norm(x.doi.ten) ? 'dieu_chuyen'
              : o.chuc_vu !== x.cv ? 'chuc_vu' : null;
      if (loai) changed.push({ x, o, loai });
    }
    const missing = [...cur.values()].filter((o) => !seen.has(o.id));
    return { changed, missing, cur };
  }

  /**
   * Xóa 7 bảng nghiệp vụ rồi ghi lại từ `model` (kết quả parseImport không còn lỗi). Phải gọi trong giao dịch.
   * @returns {{nMoved: number, nMissing: number}}
   */
  function writeImport(model, username) {
    const diff = importDiff(model);
    const oldDoi = new Map(db.prepare('SELECT id, ten FROM doi').all().map((x) => [x.id, norm(x.ten)]));
    const oldQt = new Map();
    for (const h of db.prepare('SELECT * FROM qua_trinh_cong_tac ORDER BY id').all()) {
      if (!oldQt.has(h.can_bo_id)) oldQt.set(h.can_bo_id, []);
      oldQt.get(h.can_bo_id).push(h);
    }
    // phân công, lịch sử phân công hiện có, khóa theo mã cán bộ / mã chuyên đề
    const key = (cbMa, cdMa) => norm(cbMa) + '|' + norm(cdMa);
    const oldPc = new Map(db.prepare(`SELECT c.ma_cb AS b, d.ma AS m, d.ten, p.vai_tro AS v, p.tu_ngay AS t
      FROM phan_cong p JOIN can_bo c ON c.id = p.can_bo_id JOIN chuyen_de d ON d.id = p.chuyen_de_id`).all().map((r) => [key(r.b, r.m), r]));
    const oldLs = db.prepare(`SELECT l.*, c.ma_cb AS b, d.ma AS m FROM lich_su_phan_cong l JOIN can_bo c ON c.id = l.can_bo_id
      LEFT JOIN chuyen_de d ON d.id = l.chuyen_de_id ORDER BY l.id`).all();
    for (const t of ['lich_su_phan_cong', 'phan_cong', 'qua_trinh_cong_tac', 'chuyen_de_doi', 'chuyen_de', 'can_bo', 'doi', 'phong_ban']) db.exec('DELETE FROM ' + t);

    // cơ cấu và cán bộ, theo thứ tự trong file
    const ids = new Map(), newDoi = new Map();
    const insPb = db.prepare('INSERT INTO phong_ban (ten, viet_tat, thu_tu) VALUES (?,?,?)');
    const insDoi = db.prepare('INSERT INTO doi (phong_ban_id, ten, thu_tu) VALUES (?,?,?)');
    const insCb = db.prepare('INSERT INTO can_bo (ma_cb, doi_id, ho_ten, chuc_vu, trang_thai, thu_tu) VALUES (?,?,?,?,?,?)');
    let pt = 0;
    for (const p of model.pbs) {
      const pid = Number(insPb.run(p.ten, p.vt || vietTat(p.ten), ++pt).lastInsertRowid);
      let dt = 0;
      for (const o of p.dois) {
        const did = Number(insDoi.run(pid, o.ten, ++dt).lastInsertRowid);
        ids.set(o, did);
        newDoi.set(norm(o.ten), did);
        let ct = 0;
        for (const c of o.cbs) ids.set(c, Number(insCb.run(c.ma, did, c.ten, c.cv, DANG, ++ct).lastInsertRowid));
      }
    }
    let gt = 0;
    for (const c of model.gone) ids.set(c, Number(insCb.run(c.ma, null, c.ten, c.cv, DI, ++gt).lastInsertRowid));

    // chép lại lịch sử cũ: id đội cũ đổi sang id đội mới cùng tên (không còn đội cùng tên thì để trống, vẫn giữ tên)
    const remap = (oid) => (oid && oldDoi.has(oid) ? newDoi.get(oldDoi.get(oid)) || null : null);
    const insOld = db.prepare(QT_INSERT);
    const changed = new Map(diff.changed.map((c) => [c.x, c]));
    let nMoved = 0;
    for (const c of model.cbs) {
      const nid = ids.get(c), o = diff.cur.get(norm(c.ma));
      if (!o) { // người mới
        if (c.tt === DANG) addQt(nid, 'khoi_tao', null, NOWHERE, at(ids.get(c.doi), c.cv), { ghiChu: 'Nhập từ file Excel' }, username);
        continue;
      }
      for (const h of oldQt.get(o.id) || []) {
        insOld.run(nid, h.ngay, h.loai, remap(h.tu_doi_id), h.tu_doi, h.tu_phong, h.tu_chuc_vu, remap(h.den_doi_id), h.den_doi, h.den_phong, h.den_chuc_vu,
          h.so_quyet_dinh, h.ly_do, h.ghi_chu, h.nguoi_ghi, h.ghi_luc);
      }
      const ch = changed.get(c);
      if (!ch) continue;
      const tu = o.trang_thai === DANG ? { id: newDoi.get(norm(o.doi)) || null, doi: o.doi || '', phong: o.phong || '', cv: o.chuc_vu } : NOWHERE;
      const den = c.tt === DANG ? at(ids.get(c.doi), c.cv) : NOWHERE;
      addQt(nid, ch.loai, today_(), tu, den, { lyDo: ch.loai === 'chuyen_di' ? 'Cập nhật từ file Excel' : '', ghiChu: 'Cập nhật từ file Excel' }, username);
      nMoved++;
    }

    // chuyên đề, phân công (giữ ngày bắt đầu nếu cùng cán bộ, cùng chuyên đề, cùng vai trò)
    const insCd = db.prepare('INSERT INTO chuyen_de (ma, ten, linh_vuc, ghi_chu) VALUES (?,?,?,?)');
    const insCdd = db.prepare('INSERT INTO chuyen_de_doi (chuyen_de_id, doi_id, chu_quan, thu_tu) VALUES (?,?,?,?)');
    const insPc = db.prepare('INSERT INTO phan_cong (chuyen_de_id, can_bo_id, vai_tro, tu_ngay) VALUES (?,?,?,?)');
    const today = today_(), newCd = new Map(), newCb = new Map(model.cbs.map((c) => [norm(c.ma), ids.get(c)])), kept = new Set();
    for (const c of model.cds) {
      const cid = Number(insCd.run(c.ma, c.ten, c.lv || '', c.gc || '').lastInsertRowid);
      newCd.set(norm(c.ma), cid);
      c.dois.forEach((o, i) => insCdd.run(cid, ids.get(o), i === 0 ? 1 : 0, i));
      for (const [cbx, vt] of c.pc) {
        const k = key(cbx.ma, c.ma), o = oldPc.get(k);
        if (o && o.v === vt) kept.add(k);
        insPc.run(cid, ids.get(cbx), vt, o && o.v === vt ? o.t : today);
      }
    }

    // lịch sử phân công: chép lại (cán bộ không còn trong file thì bỏ cùng hồ sơ); lượt cũ không còn trong file thì kết thúc hôm nay
    const insLs = db.prepare(LS_INSERT);
    for (const h of oldLs) {
      const b = newCb.get(norm(h.b));
      if (b) insLs.run(b, h.m ? newCd.get(norm(h.m)) || null : null, h.cd_ma, h.cd_ten, h.vai_tro, h.tu_ngay, h.den_ngay, h.ly_do, h.nguoi_ghi, h.ghi_luc);
    }
    const luc = now_();
    for (const [k, o] of oldPc) {
      const b = newCb.get(norm(o.b));
      if (kept.has(k) || !b) continue;
      insLs.run(b, newCd.get(norm(o.m)) || null, o.m, o.ten, o.v, o.t && o.t > today ? null : o.t, today, 'Cập nhật từ file Excel', username || '', luc);
    }
    return { nMoved, nMissing: diff.missing.length };
  }

  return { importDiff, writeImport };
}

/** Cảnh báo so sánh với dữ liệu hiện tại (hiện ở bước kiểm tra file). */
function diffWarnings(diff) {
  const w = [];
  const list = (arr, f) => arr.slice(0, 5).map(f).join('; ') + (arr.length > 5 ? '; …' : '');
  if (diff.changed.length) {
    w.push({
      sheet: 'Cán bộ', row: diff.changed[0].x.r,
      msg: diff.changed.length + ' cán bộ thay đổi đội, chức vụ hoặc trạng thái so với dữ liệu hiện tại (' + list(diff.changed, (c) => c.x.ten + ' – ' + c.x.ma)
        + '). Khi ghi, hệ thống ghi nhận vào quá trình công tác với ngày hiệu lực là hôm nay.'
    });
  }
  if (diff.missing.length) {
    w.push({
      sheet: 'Cán bộ', row: '',
      msg: diff.missing.length + ' cán bộ hiện có không có trong file (theo mã cán bộ: ' + list(diff.missing, (o) => o.ho_ten + ' – ' + o.ma_cb)
        + '). Khi ghi, các cán bộ này bị xóa cùng quá trình công tác. Nếu cán bộ đã chuyển đi, vui lòng giữ dòng và ghi trạng thái "Đã chuyển đi".'
    });
  }
  return w;
}

module.exports = { createNhapExcel, diffWarnings };
