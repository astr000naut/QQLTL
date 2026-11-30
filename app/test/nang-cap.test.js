'use strict';
// Nâng cấp lược đồ CSDL (src/db/migrations.js).
const os = require('node:os'), path = require('node:path'), fs = require('node:fs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { DatabaseSync } = require('node:sqlite');
const { createApp } = require('../src/app');
const { LATEST } = require('../src/db/migrations');

test('DB bản 2.0: cấp mã theo id, giữ id và phân công (thêm cột ngày bắt đầu, bảng lịch sử phân công), ghi "bắt đầu theo dõi", chức vụ thành chức danh, chuyên đề theo đơn vị, có sao lưu; chạy lại không nâng cấp lần nữa', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-mig-')), f = path.join(dir, 'cu.db');
  const o = new DatabaseSync(f);
  o.exec(`PRAGMA foreign_keys = ON;
    CREATE TABLE phong_ban (id INTEGER PRIMARY KEY AUTOINCREMENT, ten TEXT NOT NULL UNIQUE, viet_tat TEXT NOT NULL DEFAULT '', thu_tu INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE doi (id INTEGER PRIMARY KEY AUTOINCREMENT, phong_ban_id INTEGER NOT NULL REFERENCES phong_ban(id) ON DELETE RESTRICT, ten TEXT NOT NULL UNIQUE, thu_tu INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE can_bo (id INTEGER PRIMARY KEY AUTOINCREMENT, doi_id INTEGER NOT NULL REFERENCES doi(id) ON DELETE RESTRICT,
      ho_ten TEXT NOT NULL, chuc_vu TEXT NOT NULL DEFAULT 'CB' CHECK (chuc_vu IN ('DT','DP','CB')), thu_tu INTEGER NOT NULL DEFAULT 0, UNIQUE (doi_id, ho_ten));
    CREATE TABLE chuyen_de (id INTEGER PRIMARY KEY AUTOINCREMENT, ma TEXT NOT NULL UNIQUE, ten TEXT NOT NULL, linh_vuc TEXT NOT NULL DEFAULT '', ghi_chu TEXT NOT NULL DEFAULT '');
    CREATE TABLE phan_cong (chuyen_de_id INTEGER NOT NULL REFERENCES chuyen_de(id) ON DELETE CASCADE, can_bo_id INTEGER NOT NULL REFERENCES can_bo(id) ON DELETE CASCADE,
      vai_tro TEXT NOT NULL CHECK (vai_tro IN ('chu_tri','phoi_hop')), PRIMARY KEY (chuyen_de_id, can_bo_id));
    INSERT INTO phong_ban (ten) VALUES ('Phòng A');
    INSERT INTO doi (phong_ban_id, ten) VALUES (1, 'Đội 1');
    INSERT INTO can_bo (doi_id, ho_ten, chuc_vu) VALUES (1, 'An', 'DT'), (1, 'Bình', 'CB');
    DELETE FROM can_bo WHERE id = 1; INSERT INTO can_bo (doi_id, ho_ten, chuc_vu) VALUES (1, 'Cường', 'DP');
    CREATE TABLE chuyen_de_doi (chuyen_de_id INTEGER NOT NULL REFERENCES chuyen_de(id) ON DELETE CASCADE, doi_id INTEGER NOT NULL REFERENCES doi(id) ON DELETE RESTRICT,
      chu_quan INTEGER NOT NULL DEFAULT 0, thu_tu INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (chuyen_de_id, doi_id));
    INSERT INTO chuyen_de (ma, ten) VALUES ('CĐ-01', 'Một');
    INSERT INTO chuyen_de_doi VALUES (1, 1, 1, 0);
    INSERT INTO phan_cong VALUES (1, 2, 'chu_tri'), (1, 3, 'phoi_hop');`);
  o.close();
  const run = () => {
    const x = createApp({ DB_PATH: f }), q = (sql) => x.db.prepare(sql).all();
    const r = {
      cb: q('SELECT id, ma_cb, doi_id, ho_ten, trang_thai FROM can_bo ORDER BY id'), pc: q('SELECT * FROM phan_cong ORDER BY can_bo_id'),
      qt: q('SELECT can_bo_id, loai, ngay, den_doi, den_phong, den_chuc_vu, den_phong_id FROM qua_trinh_cong_tac ORDER BY id'), fk: q('PRAGMA foreign_key_check'),
      pb: q('SELECT id, phong_ban_id FROM can_bo ORDER BY id'), kn: q('SELECT k.can_bo_id, c.ten, k.doi_id, k.tu_ngay FROM chuc_danh_can_bo k JOIN chuc_danh c ON c.id = k.chuc_danh_id ORDER BY k.id'),
      dv: q('SELECT chuyen_de_id, phong_ban_id, doi_id, chu_tri FROM chuyen_de_don_vi'), cols: q('PRAGMA table_info(can_bo)').map((c) => c.name),
      seq: x.db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'can_bo'").get(), uv: x.db.prepare('PRAGMA user_version').get().user_version,
      bk: fs.readdirSync(path.join(dir, 'backup')), ls: q('SELECT COUNT(*) AS n FROM lich_su_phan_cong')[0].n
    };
    x.close();
    return r;
  };
  const m = run();
  assert.deepEqual(m.cb.map((c) => [c.id, c.ma_cb, c.doi_id, c.ho_ten, c.trang_thai]), [[2, 'CB0002', 1, 'Bình', 'dang_cong_tac'], [3, 'CB0003', 1, 'Cường', 'dang_cong_tac']]);
  assert.equal(m.pc.length, 2); assert.ok(m.pc.every((p) => p.tu_ngay === null), 'phân công cũ: ngày bắt đầu để trống'); assert.equal(m.ls, 0);
  assert.deepEqual(m.fk, []); assert.equal(m.seq.seq, 3); assert.equal(m.uv, LATEST);
  assert.deepEqual(m.qt.map((q) => [q.can_bo_id, q.loai, q.ngay, q.den_doi, q.den_phong, q.den_chuc_vu, q.den_phong_id]),
    [[2, 'khoi_tao', null, 'Đội 1', 'Phòng A', '', 1], [3, 'khoi_tao', null, 'Đội 1', 'Phòng A', 'Đội phó', 1]], 'chức vụ cũ (mã) đổi sang tên');
  // bước 4: cán bộ có phòng, bỏ cột chức vụ; đội trưởng / đội phó thành chức danh; chuyên đề theo đơn vị
  assert.deepEqual(m.pb.map((x) => [x.id, x.phong_ban_id]), [[2, 1], [3, 1]]); assert.ok(!m.cols.includes('chuc_vu'));
  assert.deepEqual(m.kn.map((k) => [k.can_bo_id, k.ten, k.doi_id, k.tu_ngay]), [[3, 'Đội phó', 1, null]]);
  assert.deepEqual(m.dv.map((x) => [x.chuyen_de_id, x.phong_ban_id, x.doi_id, x.chu_tri]), [[1, null, 1, 1]]);
  assert.equal(m.bk.filter((x) => /^truoc-nang-cap-/.test(x)).length, 1);
  const m2 = run(); // chạy lại: không nâng cấp lần nữa
  assert.equal(m2.qt.length, 2); assert.equal(m2.bk.length, 1);
});

test('DB mới: chạy hết các bước, không tạo bản sao lưu, không ghi nhật ký nâng cấp', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-mig-'));
  const x = createApp({ DB_PATH: path.join(dir, 'moi.db') });
  try {
    assert.equal(x.db.prepare('PRAGMA user_version').get().user_version, LATEST);
    const cols = x.db.prepare('PRAGMA table_info(can_bo)').all().map((c) => c.name);
    assert.ok(cols.includes('ma_cb') && cols.includes('trang_thai') && cols.includes('phong_ban_id'));
    assert.equal(x.db.prepare('SELECT COUNT(*) n FROM chuc_danh').get().n, 6);
    assert.equal(x.db.prepare('SELECT COUNT(*) n FROM log').get().n, 0);
    assert.ok(!fs.existsSync(path.join(dir, 'backup')) || fs.readdirSync(path.join(dir, 'backup')).length === 0);
  } finally { x.close(); }
});
