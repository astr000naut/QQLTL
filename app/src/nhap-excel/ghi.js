'use strict';
// So sánh dữ liệu nhập với CSDL hiện tại và ghi thay thế toàn bộ; giữ quá trình công tác, chức danh, lịch sử phân công
// theo mã cán bộ, mã chuyên đề.
const { DANG, DI } = require('../config');
const { norm, today_, now_, vietTat } = require('../util');
const { NOWHERE, QT_INSERT, LS_INSERT } = require('../qua-trinh');

function createNhapExcel({ db, at, addQt }) {
  const nk = (x) => norm(x.doi ? x.doi.ten : x.pb ? x.pb.ten : '');   // nơi công tác (tên) trong file
  const rk = (ten, dv) => norm(ten) + '|' + norm(dv);                 // khóa chức danh: tên chức danh | tên đơn vị
  /** Chức danh đang giữ trong CSDL, theo id cán bộ. */
  function oldRoles() {
    const m = new Map();
    for (const r of db.prepare(`SELECT k.can_bo_id AS b, k.tu_ngay AS tu, c.ten, c.cap, COALESCE(d.ten, p.ten) AS dv FROM chuc_danh_can_bo k
      JOIN chuc_danh c ON c.id = k.chuc_danh_id LEFT JOIN doi d ON d.id = k.doi_id LEFT JOIN phong_ban p ON p.id = k.phong_ban_id ORDER BY k.id`).all()) {
      if (!m.has(r.b)) m.set(r.b, []);
      m.get(r.b).push(r);
    }
    return m;
  }
  /** Cán bộ trong file so với CSDL theo mã cán bộ: ai thay đổi nơi công tác / trạng thái / chức danh, ai không còn trong file. */
  function importDiff(model) {
    const cur = new Map(db.prepare(`SELECT c.id, c.ma_cb, c.ho_ten, c.trang_thai, c.doi_id, c.phong_ban_id, d.ten AS doi, p.ten AS phong
      FROM can_bo c LEFT JOIN doi d ON d.id = c.doi_id LEFT JOIN phong_ban p ON p.id = c.phong_ban_id`).all().map((x) => [norm(x.ma_cb), x]));
    const roles = oldRoles();
    const changed = [], roleChanged = [], seen = new Set();
    for (const x of model.cbs) {
      const o = cur.get(norm(x.ma));
      if (!o) continue;
      seen.add(o.id);
      const loai = o.trang_thai === DANG && x.tt !== DANG ? 'chuyen_di'
        : o.trang_thai !== DANG && x.tt === DANG ? 'tiep_nhan'
          : x.tt !== DANG ? null
            : norm(o.doi || o.phong) !== nk(x) ? 'dieu_chuyen' : null;
      if (loai) changed.push({ x, o, loai });
      const a = new Set((roles.get(o.id) || []).map((r) => rk(r.ten, r.dv))), b = new Set(x.roles.map((r) => rk(r.ten, r.unit.ten)));
      if (x.tt === DANG && (a.size !== b.size || [...a].some((k) => !b.has(k)))) roleChanged.push({ x, o });
    }
    const missing = [...cur.values()].filter((o) => !seen.has(o.id));
    return { changed, roleChanged, missing, cur, roles };
  }

  /**
   * Xóa các bảng nghiệp vụ rồi ghi lại từ `model` (kết quả parseImport không còn lỗi). Phải gọi trong giao dịch.
   * Danh mục chức danh không bị xóa; chức danh trong file phải có trong danh mục (parseImport đã kiểm tra).
   * @returns {{nMoved: number, nMissing: number}}
   */
  function writeImport(model, username) {
    const diff = importDiff(model);
    const oldDoi = new Map(db.prepare('SELECT id, ten FROM doi').all().map((x) => [x.id, norm(x.ten)]));
    const oldPb = new Map(db.prepare('SELECT id, ten FROM phong_ban').all().map((x) => [x.id, norm(x.ten)]));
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
    for (const t of ['lich_su_phan_cong', 'phan_cong', 'qua_trinh_cong_tac', 'chuc_danh_can_bo', 'chuyen_de_don_vi', 'chuyen_de', 'can_bo', 'doi', 'phong_ban']) db.exec('DELETE FROM ' + t);

    // cơ cấu và cán bộ, theo thứ tự trong file: cán bộ trực thuộc phòng trước, rồi các đội
    const ids = new Map(), newDoi = new Map(), newPb = new Map();
    const insPb = db.prepare('INSERT INTO phong_ban (ten, viet_tat, thu_tu) VALUES (?,?,?)');
    const insDoi = db.prepare('INSERT INTO doi (phong_ban_id, ten, thu_tu) VALUES (?,?,?)');
    const insCb = db.prepare('INSERT INTO can_bo (ma_cb, phong_ban_id, doi_id, ho_ten, trang_thai, thu_tu) VALUES (?,?,?,?,?,?)');
    let pt = 0;
    for (const p of model.pbs) {
      const pid = Number(insPb.run(p.ten, p.vt || vietTat(p.ten), ++pt).lastInsertRowid);
      ids.set(p, pid); newPb.set(norm(p.ten), pid);
      let ct = 0;
      for (const c of p.cbs) ids.set(c, Number(insCb.run(c.ma, pid, null, c.ten, DANG, ++ct).lastInsertRowid));
      let dt = 0;
      for (const o of p.dois) {
        const did = Number(insDoi.run(pid, o.ten, ++dt).lastInsertRowid);
        ids.set(o, did);
        newDoi.set(norm(o.ten), did);
        let ct2 = 0;
        for (const c of o.cbs) ids.set(c, Number(insCb.run(c.ma, pid, did, c.ten, DANG, ++ct2).lastInsertRowid));
      }
    }
    let gt = 0;
    for (const c of model.gone) ids.set(c, Number(insCb.run(c.ma, null, null, c.ten, DI, ++gt).lastInsertRowid));
    const where = (u) => (u.kind === 'doi' ? { doi: ids.get(u) } : { pb: ids.get(u) });
    const placeOf = (c) => (c.doi ? { doi: ids.get(c.doi) } : { pb: ids.get(c.pb) });

    // chép lại lịch sử cũ: id đội / phòng cũ đổi sang id mới cùng tên (không còn đơn vị cùng tên thì để trống, vẫn giữ tên)
    const remap = (oid) => (oid && oldDoi.has(oid) ? newDoi.get(oldDoi.get(oid)) || null : null);
    const remapP = (oid) => (oid && oldPb.has(oid) ? newPb.get(oldPb.get(oid)) || null : null);
    const insOld = db.prepare(QT_INSERT);
    const changed = new Map(diff.changed.map((c) => [c.x, c]));
    const catalog = new Map(db.prepare('SELECT id, ten, cap FROM chuc_danh').all().map((r) => [r.cap + '|' + r.ten, r.id]));
    const insRole = db.prepare('INSERT INTO chuc_danh_can_bo (can_bo_id, chuc_danh_id, phong_ban_id, doi_id, tu_ngay) VALUES (?,?,?,?,?)');
    const today = today_(), note = { ghiChu: 'Cập nhật từ file Excel' };
    let nMoved = 0;
    for (const c of model.cbs) {
      const nid = ids.get(c), o = diff.cur.get(norm(c.ma));
      const held = new Map(((o && diff.roles.get(o.id)) || []).map((r) => [rk(r.ten, r.dv), r]));
      if (!o) { // người mới
        if (c.tt === DANG) addQt(nid, 'khoi_tao', null, NOWHERE, at(placeOf(c), c.roles.filter((r) => r.unit === c.doi || r.unit === c.pb && !c.doi).map((r) => r.ten).join(', ')), { ghiChu: 'Nhập từ file Excel' }, username);
      } else {
        for (const h of oldQt.get(o.id) || []) {
          insOld.run(nid, h.ngay, h.loai, remapP(h.tu_phong_id), remap(h.tu_doi_id), h.tu_doi, h.tu_phong, h.tu_chuc_vu, remapP(h.den_phong_id), remap(h.den_doi_id), h.den_doi, h.den_phong, h.den_chuc_vu,
            h.so_quyet_dinh, h.ly_do, h.ghi_chu, h.nguoi_ghi, h.ghi_luc);
        }
        const ch = changed.get(c);
        if (ch) {
          const tu = o.trang_thai === DANG ? { pid: newPb.get(norm(o.phong)) || null, id: o.doi ? newDoi.get(norm(o.doi)) || null : null, doi: o.doi || '', phong: o.phong || '', cv: '' } : NOWHERE;
          if (ch.loai === 'chuyen_di') tu.cv = [...held.values()].map((r) => r.ten + ' ' + r.dv).join('; ');
          const den = c.tt === DANG ? at(placeOf(c)) : NOWHERE;
          addQt(nid, ch.loai, today, tu, den, { lyDo: ch.loai === 'chuyen_di' ? 'Cập nhật từ file Excel' : '', ghiChu: note.ghiChu }, username);
          nMoved++;
        }
        // chức danh bị bỏ trong file: ghi "Thôi chức danh" (người chuyển đi đã ghi ở dòng chuyển đi)
        if (c.tt === DANG && o.trang_thai === DANG) {
          const want = new Set(c.roles.map((r) => rk(r.ten, r.unit.ten)));
          for (const [k, r] of held) if (!want.has(k)) { addQt(nid, 'thoi_chuc_danh', today, { pid: null, id: null, doi: r.cap === 'doi' ? r.dv : '', phong: r.cap === 'phong' ? r.dv : '', cv: r.ten }, NOWHERE, note, username); nMoved++; }
        }
      }
      if (c.tt !== DANG) continue;
      for (const r of c.roles) {
        const old = held.get(rk(r.ten, r.unit.ten)), u = where(r.unit);
        const tu = r.tu || (old ? old.tu : o ? today : null);
        insRole.run(nid, catalog.get(r.unit.kind + '|' + r.ten), u.doi ? null : u.pb, u.doi || null, tu);
        if (o && !old) { addQt(nid, 'bo_nhiem', tu, NOWHERE, at(u, r.ten), note, username); nMoved++; }
      }
    }

    // chuyên đề, phân công (giữ ngày bắt đầu nếu cùng cán bộ, cùng chuyên đề, cùng vai trò)
    const insCd = db.prepare('INSERT INTO chuyen_de (ma, ten, linh_vuc, ghi_chu) VALUES (?,?,?,?)');
    const insDv = db.prepare('INSERT INTO chuyen_de_don_vi (chuyen_de_id, phong_ban_id, doi_id, chu_tri, thu_tu) VALUES (?,?,?,?,?)');
    const insPc = db.prepare('INSERT INTO phan_cong (chuyen_de_id, can_bo_id, vai_tro, tu_ngay) VALUES (?,?,?,?)');
    const newCd = new Map(), newCb = new Map(model.cbs.map((c) => [norm(c.ma), ids.get(c)])), kept = new Set();
    for (const c of model.cds) {
      const cid = Number(insCd.run(c.ma, c.ten, c.lv || '', c.gc || '').lastInsertRowid);
      newCd.set(norm(c.ma), cid);
      c.dvs.forEach((o, i) => { const u = where(o); insDv.run(cid, u.doi ? null : u.pb, u.doi || null, i === 0 ? 1 : 0, i); });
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
      msg: diff.changed.length + ' cán bộ thay đổi nơi công tác hoặc trạng thái so với dữ liệu hiện tại (' + list(diff.changed, (c) => c.x.ten + ' – ' + c.x.ma)
        + '). Khi ghi, hệ thống ghi nhận vào quá trình công tác với ngày hiệu lực là hôm nay.'
    });
  }
  if (diff.roleChanged.length) {
    w.push({
      sheet: 'Cán bộ', row: diff.roleChanged[0].x.r,
      msg: diff.roleChanged.length + ' cán bộ thay đổi chức danh so với dữ liệu hiện tại (' + list(diff.roleChanged, (c) => c.x.ten + ' – ' + c.x.ma)
        + '). Khi ghi, hệ thống ghi nhận bổ nhiệm / thôi chức danh vào quá trình công tác với ngày hiệu lực là hôm nay (hoặc ngày ghi ở trang tính Kiêm nhiệm).'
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
