'use strict';
// Nâng cấp lược đồ CSDL (src/db/migrations.js).
const os = require('node:os'), path = require('node:path'), fs = require('node:fs');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { DatabaseSync } = require('node:sqlite');
const { createApp } = require('../src/app');
const { LATEST } = require('../src/db/migrations');

test('DB bản 2.0: cấp mã theo id, giữ id và phân công (thêm cột ngày bắt đầu, bảng lịch sử phân công), ghi "bắt đầu theo dõi", có sao lưu; chạy lại không nâng cấp lần nữa', () => {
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
    DELETE FROM can_bo WHERE id = 1; INSERT INTO can_bo (doi_id, ho_ten) VALUES (1, 'Cường');
    INSERT INTO chuyen_de (ma, ten) VALUES ('CĐ-01', 'Một');
    INSERT INTO phan_cong VALUES (1, 2, 'chu_tri'), (1, 3, 'phoi_hop');`);
  o.close();
  const run = () => {
    const x = createApp({ DB_PATH: f }), q = (sql) => x.db.prepare(sql).all();
    const r = {
      cb: q('SELECT id, ma_cb, doi_id, ho_ten, trang_thai FROM can_bo ORDER BY id'), pc: q('SELECT * FROM phan_cong ORDER BY can_bo_id'),
      qt: q('SELECT can_bo_id, loai, ngay, den_doi, den_phong, den_chuc_vu FROM qua_trinh_cong_tac ORDER BY id'), fk: q('PRAGMA foreign_key_check'),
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
  assert.deepEqual(m.qt.map((q) => [q.can_bo_id, q.loai, q.ngay, q.den_doi, q.den_phong, q.den_chuc_vu]), [[2, 'khoi_tao', null, 'Đội 1', 'Phòng A', 'CB'], [3, 'khoi_tao', null, 'Đội 1', 'Phòng A', 'CB']]);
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
    assert.ok(cols.includes('ma_cb') && cols.includes('trang_thai'));
    assert.equal(x.db.prepare('SELECT COUNT(*) n FROM log').get().n, 0);
    assert.ok(!fs.existsSync(path.join(dir, 'backup')) || fs.readdirSync(path.join(dir, 'backup')).length === 0);
  } finally { x.close(); }
});
