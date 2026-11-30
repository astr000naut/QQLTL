'use strict';
// Kiểm thử tích hợp: node test.js  (dùng DB tạm, cổng tạm)
const os = require('os'), path = require('path'), fs = require('fs');
process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pc-')), 't.db');
const assert = require('node:assert/strict');
const { server, db, CFG, ensureUsers } = require('./server.js');

let port;
const call = async (fn, ...args) => (await fetch(`http://127.0.0.1:${port}/api/${fn}`, { method: 'POST', body: JSON.stringify(args) })).json();
const ok = async (fn, ...a) => { const r = await call(fn, ...a); assert.equal(r.ok, true, fn + ': ' + JSON.stringify(r)); return r.data; };
const bad = async (fn, re, ...a) => { const r = await call(fn, ...a); assert.equal(r.ok, false, fn + ' lẽ ra phải lỗi'); assert.match(r.error, re); return r; };
const step = (s) => console.log('✓ ' + s);

const SAMPLE = {
  coCau: [['Phòng', 'Viết tắt', 'Đội'], ['Phòng A', 'PA', 'Đội 1'], ['Phòng A', '', 'Đội 2'], ['Phòng B', 'PB', 'Đội 3']],
  canBo: [['Họ tên', 'Chức vụ', 'Đội'], ['Nguyễn Văn An', 'Đội trưởng', 'Đội 1'], ['Trần Thị Bình', 'Cán bộ', 'Đội 1'],
    ['Lê Văn Cường', 'Đội phó', 'Đội 2'], ['Nguyễn Văn An', 'Cán bộ', 'Đội 3'], ['Phạm Dũng', 'Đội trưởng', 'Đội 3']],
  chuyenDe: [['Mã', 'Tên', 'Lĩnh vực', 'Đội', 'Ghi chú'], ['CĐ-01', 'Chuyên đề một', 'Kinh tế', 'Đội 1', ''],
    ['CĐ-02', 'Chuyên đề hai', 'Xã hội', 'Đội 1; Đội 3', ''], ['CĐ-03', 'Chuyên đề ba', '', 'Đội 2', '']],
  phanCong: [['Mã', 'Họ tên', 'Đội', 'Vai trò'], ['CĐ-01', 'Nguyễn Văn An', 'Đội 1', 'Chủ trì'], ['CĐ-01', 'Trần Thị Bình', '', 'Phối hợp'],
    ['CĐ-02', 'Phạm Dũng', '', 'Chủ trì'], ['CĐ-02', 'Lê Văn Cường', '', 'Phối hợp']]
};
const clone = (o) => JSON.parse(JSON.stringify(o));
const CVN = { DT: 'Đội trưởng', DP: 'Đội phó', CB: 'Cán bộ' };

// Nâng cấp DB phiên bản 2.0 (chưa có mã cán bộ, trạng thái, quá trình công tác) – chạy trong tiến trình riêng
function testMigration() {
  const { DatabaseSync } = require('node:sqlite'), { execFileSync } = require('node:child_process');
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
  const run = () => JSON.parse(execFileSync(process.execPath, ['-e', `const { db } = require('./server.js'); process.stdout.write('\\n' + JSON.stringify({
      cb: db.prepare('SELECT id, ma_cb, doi_id, ho_ten, trang_thai FROM can_bo ORDER BY id').all(), pc: db.prepare('SELECT * FROM phan_cong ORDER BY can_bo_id').all(),
      qt: db.prepare('SELECT can_bo_id, loai, ngay, den_doi, den_phong, den_chuc_vu FROM qua_trinh_cong_tac ORDER BY id').all(), fk: db.prepare('PRAGMA foreign_key_check').all(),
      seq: db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'can_bo'").get(),
      bk: require('fs').readdirSync(require('path').join(${JSON.stringify(dir)}, 'backup')) }))`],
    { cwd: __dirname, env: Object.assign({}, process.env, { DB_PATH: f }) }).toString().trim().split('\n').pop());
  const m = run();
  assert.deepEqual(m.cb.map((c) => [c.id, c.ma_cb, c.doi_id, c.ho_ten, c.trang_thai]), [[2, 'CB0002', 1, 'Bình', 'dang_cong_tac'], [3, 'CB0003', 1, 'Cường', 'dang_cong_tac']]);
  assert.equal(m.pc.length, 2); assert.deepEqual(m.fk, []); assert.equal(m.seq.seq, 3);
  assert.deepEqual(m.qt.map((q) => [q.can_bo_id, q.loai, q.ngay, q.den_doi, q.den_phong, q.den_chuc_vu]), [[2, 'khoi_tao', null, 'Đội 1', 'Phòng A', 'CB'], [3, 'khoi_tao', null, 'Đội 1', 'Phòng A', 'CB']]);
  assert.equal(m.bk.filter((x) => /^truoc-nang-cap-/.test(x)).length, 1);
  const m2 = run(); // chạy lại: không nâng cấp lần nữa
  assert.equal(m2.qt.length, 2); assert.equal(m2.bk.length, 1);
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); port = server.address().port;
  // tạo tài khoản như khi khởi động, bắt mật khẩu từ log
  let logged = ''; const orig = console.log; console.log = (s) => { logged += s; };
  ensureUsers(false); console.log = orig;
  const pwA0 = /tên đăng nhập: quantri\s+mật khẩu tạm: (\S+)/.exec(logged)[1], pwK = /tên đăng nhập: khach\s+mật khẩu tạm: (\S+)/.exec(logged)[1];
  step('tạo 2 tài khoản');
  testMigration();
  step('nâng cấp DB cũ: cấp mã cán bộ, giữ id và phân công, ghi "bắt đầu theo dõi", có sao lưu, chạy lại không nâng cấp lần nữa');

  await bad('apiLogin', /Sai tên/, 'quantri', 'saimatkhau');
  let l = await ok('apiLogin', 'quantri', pwA0); assert.equal(l.mustChange, true);
  await bad('apiTaiDuLieu', /đổi mật khẩu/, l.token);
  await bad('apiChangePassword', /ít nhất 8/, l.token, pwA0, 'abc');
  const A = (await ok('apiChangePassword', l.token, pwA0, 'MatKhau123')).token;
  const g = await ok('apiLogin', 'khach', pwK, true); assert.equal(g.mustChange, false); const K = g.token;
  await bad('apiChangePassword', /không tự đổi/, K, pwK, 'MatKhau456');
  step('đăng nhập, đổi mật khẩu, khách không tự đổi');

  // Khách không ghi được
  const d0 = await ok('apiTaiDuLieu', K); assert.equal(d0.me.vaiTro, 'khach'); assert.equal(d0.cd.length, 0);
  for (const [fn, ...a] of [['apiLuuPhong', d0.ver, { ten: 'X' }], ['apiXoaPhong', d0.ver, 1], ['apiLuuDoi', d0.ver, {}], ['apiLuuCanBo', d0.ver, {}], ['apiDieuChuyenCanBo', d0.ver, 1, {}], ['apiChuyenDiCanBo', d0.ver, 1, {}],
    ['apiSuaQuaTrinh', d0.ver, 1, {}], ['apiXoaQuaTrinh', d0.ver, 1],
    ['apiLuuChuyenDe', d0.ver, {}], ['apiGhiNhap', SAMPLE], ['apiKiemTraNhap', SAMPLE], ['apiNhatKy'], ['apiSaoLuu'], ['apiDatMatKhauKhach', 'MatKhau999']])
    await bad(fn, /không có quyền/, K, ...a);
  step('khách bị chặn mọi thao tác ghi / quản trị');

  // Nhập Excel: file hợp lệ
  let chk = await ok('apiKiemTraNhap', A, SAMPLE);
  assert.deepEqual(chk.errors, []);
  assert.deepEqual(chk.stats, { phong: 2, doi: 3, canBo: 5, canBoDi: 0, chuyenDe: 3, phanCong: 4 });
  assert.ok(chk.warnings.some((w) => /5 cán bộ chưa có mã.*CB0001 … CB0005/.test(w.msg)), 'phải báo sẽ tự cấp mã');
  assert.ok(chk.warnings.some((w) => /CĐ-03.*chưa có cán bộ/.test(w.msg)), 'phải cảnh báo CĐ-03 chưa có người');
  step('kiểm tra nhập: file hợp lệ, có cảnh báo chuyên đề chưa có người');

  // Nhập Excel: các loại lỗi
  const E = clone(SAMPLE);
  E.canBo.push(['Hoàng Em', 'Cán bộ', 'Đội 9']);                       // đội không tồn tại (gợi ý Đội 1/2/3)
  E.phanCong.push(['CĐ-02', 'Nguyễn Văn An', '', 'Phối hợp']);          // trùng tên ở 2 đội, không ghi đội
  E.phanCong.push(['CĐ-99', 'Phạm Dũng', '', 'Chủ trì']);               // mã không tồn tại
  E.phanCong.push(['CĐ-03', 'Phạm Dzũng', '', 'Chủ trì']);               // sai chính tả → gợi ý
  E.phanCong.push(['CĐ-03', 'Phạm Dũng', '', 'Giám sát']);              // vai trò sai
  E.chuyenDe.push(['CĐ-01', 'Trùng mã', '', 'Đội 1', '']);              // trùng mã
  chk = await ok('apiKiemTraNhap', A, E);
  const msgs = chk.errors.map((e) => e.sheet + ':' + e.row + ' ' + e.msg).join('\n');
  assert.match(msgs, /Không có đội "Đội 9"/);
  assert.match(msgs, /Có 2 cán bộ tên "Nguyễn Văn An"/);
  assert.match(msgs, /Không có chuyên đề mã "CĐ-99"/);
  assert.match(msgs, /Có phải "Phạm Dũng"\?/);
  assert.match(msgs, /Vai trò "Giám sát"/);
  assert.match(msgs, /Mã "CĐ-01" bị trùng/);
  await bad('apiGhiNhap', /còn \d+ lỗi/, A, E);
  assert.equal((await ok('apiTaiDuLieu', A)).pb.length, 0);
  step('kiểm tra nhập: bắt đủ các loại lỗi, không ghi khi còn lỗi');

  // Ghi nhập
  const w = await ok('apiGhiNhap', A, SAMPLE);
  assert.equal(w.stats.chuyenDe, 3);
  let d = await ok('apiTaiDuLieu', K);
  assert.equal(d.pb.length, 2); assert.equal(d.doi.length, 3); assert.equal(d.cb.length, 5); assert.equal(d.cd.length, 3);
  const byMa = (ma) => d.cd.find((c) => c.ma === ma);
  assert.deepEqual(byMa('CĐ-02').dois.map((x) => d.doi.find((o) => o.id === x).ten), ['Đội 1', 'Đội 3']);
  assert.equal(byMa('CĐ-02').pc.length, 2);
  assert.equal(byMa('CĐ-01').pc.find((p) => p.vt === 'c').cb, d.cb.find((c) => c.ten === 'Nguyễn Văn An' && d.doi.find((o) => o.id === c.doi).ten === 'Đội 1').id);
  assert.ok(fs.readdirSync(path.join(path.dirname(CFG.DB_PATH), 'backup')).some((f) => /^truoc-nhap-/.test(f)), 'phải có bản sao lưu trước khi nhập');
  step('ghi nhập, dữ liệu đọc lại đúng, có sao lưu trước khi ghi');

  // Ghi lỗi giữa chừng thì dữ liệu cũ còn nguyên (transaction)
  const T = clone(SAMPLE); T.chuyenDe.push(['CĐ-04', 'X', '', 'Đội 1', '']);
  const realRun = db.prepare; let calls = 0;
  db.prepare = function (sql) { const st = realRun.call(db, sql); if (/INSERT INTO phan_cong \(chuyen_de_id, can_bo_id, vai_tro\) VALUES \(\?,\?,\?\)$/.test(sql) && ++calls >= 1) return { run() { throw new Error('mô phỏng lỗi đĩa'); } }; return st; };
  const rr = await call('apiGhiNhap', A, T); db.prepare = realRun;
  assert.equal(rr.ok, false);
  d = await ok('apiTaiDuLieu', A); assert.equal(d.cd.length, 3); assert.equal(d.cb.length, 5);
  step('ghi nhập thất bại giữa chừng thì dữ liệu cũ còn nguyên');

  // Phiên bản dữ liệu cũ bị từ chối
  const staleVer = d.ver;
  await ok('apiLuuPhong', A, d.ver, { ten: 'Phòng C', vt: 'PC' });
  const r1 = await bad('apiLuuPhong', /thay đổi ở nơi khác/, A, staleVer, { ten: 'Phòng D' });
  assert.equal(r1.stale, true);
  d = await ok('apiTaiDuLieu', A);
  step('từ chối ghi khi trình duyệt giữ phiên bản dữ liệu cũ');

  // CRUD phòng / đội
  const pC = d.pb.find((p) => p.ten === 'Phòng C');
  await bad('apiLuuPhong', /Đã có phòng/, A, d.ver, { ten: 'Phòng A' });
  let r = await ok('apiLuuDoi', A, d.ver, { ten: 'Đội 4', pb: pC.id });
  d = await ok('apiTaiDuLieu', A);
  await bad('apiLuuDoi', /Đã có đội/, A, d.ver, { ten: 'Đội 4', pb: pC.id });
  await bad('apiXoaPhong', /còn 1 đội/, A, d.ver, pC.id);
  await ok('apiXoaDoi', A, d.ver, r.id);
  d = await ok('apiTaiDuLieu', A);
  await ok('apiXoaPhong', A, d.ver, pC.id);
  d = await ok('apiTaiDuLieu', A);
  const id = (n) => d.doi.find((x) => x.ten === n).id, cbOf = (n, doi) => d.cb.find((c) => c.ten === n && c.doi === id(doi));
  await bad('apiXoaDoi', /còn 2 cán bộ và 2 chuyên đề/, A, d.ver, id('Đội 1'));
  step('ràng buộc xóa phòng / đội');

  // Chuyên đề nhiều đội, người ngoài đội
  const an1 = cbOf('Nguyễn Văn An', 'Đội 1'), cuong = cbOf('Lê Văn Cường', 'Đội 2');
  r = await ok('apiLuuChuyenDe', A, d.ver, { ma: 'CĐ-10', ten: 'Chuyên đề mười', lv: 'Khác', dois: [id('Đội 2'), id('Đội 1')], pc: [{ cb: cuong.id, vt: 'c' }, { cb: an1.id, vt: 'p' }] });
  d = await ok('apiTaiDuLieu', A);
  const c10 = d.cd.find((c) => c.ma === 'CĐ-10');
  assert.deepEqual(c10.dois, [id('Đội 2'), id('Đội 1')]); assert.equal(c10.pc.length, 2);
  await bad('apiLuuChuyenDe', /chọn đội chủ trì/, A, d.ver, { ma: 'CĐ-11', ten: 'X', dois: [], pc: [] });
  await bad('apiLuuChuyenDe', /hai lần/, A, d.ver, { ma: 'CĐ-11', ten: 'X', dois: [id('Đội 1')], pc: [{ cb: an1.id, vt: 'c' }, { cb: an1.id, vt: 'p' }] });
  await bad('apiLuuChuyenDe', /đã được dùng/, A, d.ver, { ma: 'CĐ-01', ten: 'X', dois: [id('Đội 1')], pc: [] });
  r = await ok('apiLuuChuyenDe', A, d.ver, { id: c10.id, ma: 'CĐ-10', ten: 'Chuyên đề mười (sửa)', dois: [id('Đội 1')], pc: [{ cb: an1.id, vt: 'c' }] });
  d = await ok('apiTaiDuLieu', A);
  assert.equal(d.cd.find((c) => c.ma === 'CĐ-10').pc.length, 1);
  step('chuyên đề nhiều đội, người ngoài đội, sửa chuyên đề');

  // Mã cán bộ: tự cấp khi nhập; trùng họ tên trong cùng đội được phép (khác mã); trùng mã bị chặn
  const qtOf = (cbId) => d.qt.filter((q) => q.cb === cbId);
  assert.deepEqual(d.cb.map((c) => c.ma).sort(), ['CB0001', 'CB0002', 'CB0003', 'CB0004', 'CB0005']);
  assert.ok(d.cb.every((c) => qtOf(c.id).length === 1 && qtOf(c.id)[0].loai === 'khoi_tao'), 'mỗi cán bộ nhập lần đầu có 1 dòng bắt đầu theo dõi');
  r = await ok('apiLuuCanBo', A, d.ver, { ten: 'Phạm Dũng', cv: 'CB', doi: id('Đội 3'), ngay: '2025-01-05', soQd: '12/QĐ' });
  assert.equal(r.ma, 'CB0006');
  d = await ok('apiTaiDuLieu', A);
  await bad('apiLuuCanBo', /đã được dùng/, A, d.ver, { ma: 'cb0001', ten: 'Người mới', cv: 'CB', doi: id('Đội 3') });
  await bad('apiLuuCanBo', /không có khoảng trắng/, A, d.ver, { ma: 'CB 01', ten: 'Người mới', cv: 'CB', doi: id('Đội 3') });
  await bad('apiLuuCanBo', /sau ngày hôm nay/, A, d.ver, { ten: 'Người mới', cv: 'CB', doi: id('Đội 3'), ngay: '2999-01-01' });
  const h0 = qtOf(r.id);
  assert.deepEqual(h0.map((q) => [q.loai, q.ngay, q.den.ten, q.den.pb, q.den.cv, q.qd]), [['tiep_nhan', '2025-01-05', 'Đội 3', 'Phòng B', 'CB', '12/QĐ']]);
  await ok('apiLuuCanBo', A, d.ver, { id: r.id, ma: 'PD-02', ten: 'Phạm Văn Dũng' });
  d = await ok('apiTaiDuLieu', A);
  assert.deepEqual([d.cb.find((c) => c.id === r.id).ma, d.cb.find((c) => c.id === r.id).ten, d.cb.find((c) => c.id === r.id).doi], ['PD-02', 'Phạm Văn Dũng', id('Đội 3')]);
  await ok('apiLuuCanBo', A, d.ver, { id: r.id, ma: 'PD-02', ten: 'Phạm Dũng' });           // trùng họ tên với người cùng Đội 3: được
  d = await ok('apiTaiDuLieu', A);
  step('mã cán bộ: tự cấp, chặn trùng mã, cho phép trùng họ tên; thêm cán bộ ghi "tiếp nhận"');

  // Điều chuyển / thay đổi chức vụ: ghi quá trình công tác, giữ hoặc gỡ phân công
  const binh = cbOf('Trần Thị Bình', 'Đội 1'), nPc = (cbId) => d.cd.filter((c) => c.pc.some((p) => p.cb === cbId)).length;
  assert.equal(nPc(binh.id), 1);
  await bad('apiDieuChuyenCanBo', /trùng với hiện tại/, A, d.ver, binh.id, { doi: id('Đội 1'), cv: 'CB' });
  await bad('apiDieuChuyenCanBo', /sau ngày hôm nay/, A, d.ver, binh.id, { doi: id('Đội 2'), cv: 'CB', ngay: '2999-01-01' });
  await bad('apiDieuChuyenCanBo', /không hợp lệ/, A, d.ver, binh.id, { doi: id('Đội 2'), cv: 'CB', ngay: '2025-02-30' });
  await ok('apiDieuChuyenCanBo', A, d.ver, binh.id, { doi: id('Đội 2'), cv: 'CB', ngay: '2025-03-01', soQd: '45/QĐ-PA', ghiChu: 'Tăng cường' }, 'giu');
  d = await ok('apiTaiDuLieu', A); assert.equal(nPc(binh.id), 1); assert.equal(d.cb.find((c) => c.id === binh.id).doi, id('Đội 2'));
  let hb = qtOf(binh.id).at(-1);
  assert.deepEqual([hb.loai, hb.ngay, hb.tu.ten, hb.tu.pb, hb.tu.doi, hb.den.ten, hb.den.doi, hb.qd, hb.gc], ['dieu_chuyen', '2025-03-01', 'Đội 1', 'Phòng A', id('Đội 1'), 'Đội 2', id('Đội 2'), '45/QĐ-PA', 'Tăng cường']);
  await bad('apiDieuChuyenCanBo', /trước ngày của lần thay đổi gần nhất \(01\/03\/2025\)/, A, d.ver, binh.id, { doi: id('Đội 3'), cv: 'CB', ngay: '2025-02-01' });
  await ok('apiDieuChuyenCanBo', A, d.ver, binh.id, { doi: id('Đội 2'), cv: 'DP', ngay: '2025-06-01' });
  d = await ok('apiTaiDuLieu', A); assert.equal(d.cb.find((c) => c.id === binh.id).cv, 'DP');
  await ok('apiDieuChuyenCanBo', A, d.ver, binh.id, { doi: id('Đội 3'), cv: 'DP', ngay: '2025-07-01' }, 'go');
  d = await ok('apiTaiDuLieu', A); assert.equal(nPc(binh.id), 0);
  assert.deepEqual(qtOf(binh.id).map((q) => q.loai), ['khoi_tao', 'dieu_chuyen', 'chuc_vu', 'dieu_chuyen']);
  assert.deepEqual([qtOf(binh.id)[2].tu.cv, qtOf(binh.id)[2].den.cv], ['CB', 'DP']);
  step('điều chuyển, thay đổi chức vụ: ghi quá trình công tác, kiểm tra ngày hiệu lực, giữ / gỡ phân công');

  // Xóa cán bộ → phân công đi theo; xóa chuyên đề
  const dung = cbOf('Phạm Dũng', 'Đội 3'); assert.equal(nPc(dung.id), 1);
  await ok('apiXoaCanBo', A, d.ver, dung.id);
  d = await ok('apiTaiDuLieu', A); assert.equal(nPc(dung.id), 0);
  assert.equal(d.cd.find((c) => c.ma === 'CĐ-02').pc.length, 1);
  await ok('apiXoaChuyenDe', A, d.ver, d.cd.find((c) => c.ma === 'CĐ-10').id);
  d = await ok('apiTaiDuLieu', A); assert.equal(d.cd.length, 3);
  assert.equal(qtOf(dung.id).length, 0);
  step('xóa cán bộ (phân công và quá trình công tác xóa theo), xóa chuyên đề');

  // Chuyển khỏi đơn vị, tiếp nhận trở lại; sửa / xóa dòng quá trình công tác
  const cuong2 = cbOf('Lê Văn Cường', 'Đội 2'); assert.equal(nPc(cuong2.id), 1);
  await bad('apiChuyenDiCanBo', /lý do/, A, d.ver, cuong2.id, { ngay: '2025-08-01' });
  await ok('apiChuyenDiCanBo', A, d.ver, cuong2.id, { ngay: '2025-08-01', lyDo: 'Nghỉ hưu', soQd: '99/QĐ' });
  d = await ok('apiTaiDuLieu', A);
  let cg = d.cb.find((c) => c.id === cuong2.id), hc = qtOf(cg.id).at(-1);
  assert.deepEqual([cg.tt, cg.doi, nPc(cg.id)], ['da_chuyen_di', null, 0]);
  assert.deepEqual([hc.loai, hc.ngay, hc.tu.ten, hc.tu.cv, hc.den.ten, hc.lyDo, hc.qd], ['chuyen_di', '2025-08-01', 'Đội 2', 'DP', '', 'Nghỉ hưu', '99/QĐ']);
  await bad('apiChuyenDiCanBo', /đã chuyển khỏi/, A, d.ver, cg.id, { lyDo: 'X' });
  await bad('apiLuuChuyenDe', /đã chuyển khỏi đơn vị/, A, d.ver, { ma: 'CĐ-12', ten: 'X', dois: [id('Đội 1')], pc: [{ cb: cg.id, vt: 'c' }] });
  assert.ok(!d.cb.filter((c) => c.doi === id('Đội 2')).some((c) => c.id === cg.id));
  await ok('apiDieuChuyenCanBo', A, d.ver, cg.id, { doi: id('Đội 1'), cv: 'CB', ngay: '2025-09-01' });
  d = await ok('apiTaiDuLieu', A);
  cg = d.cb.find((c) => c.id === cuong2.id); hc = qtOf(cg.id).at(-1);
  assert.deepEqual([cg.tt, cg.doi, cg.cv, hc.loai, hc.tu.ten, hc.den.ten], ['dang_cong_tac', id('Đội 1'), 'CB', 'tiep_nhan', '', 'Đội 1']);
  await bad('apiSuaQuaTrinh', /sau ngày hôm nay/, A, d.ver, hc.id, { ngay: '2999-01-01' });
  await ok('apiSuaQuaTrinh', A, d.ver, hc.id, { ngay: '2025-09-02', soQd: '100/QĐ', ghiChu: 'Ghi bổ sung' });
  d = await ok('apiTaiDuLieu', A); hc = qtOf(cg.id).at(-1);
  assert.deepEqual([hc.ngay, hc.qd, hc.gc, hc.den.ten], ['2025-09-02', '100/QĐ', 'Ghi bổ sung', 'Đội 1']);
  const nq = qtOf(cg.id).length;
  await ok('apiXoaQuaTrinh', A, d.ver, hc.id);
  d = await ok('apiTaiDuLieu', A); assert.equal(qtOf(cg.id).length, nq - 1); assert.equal(d.cb.find((c) => c.id === cg.id).doi, id('Đội 1'));
  await ok('apiChuyenDiCanBo', A, d.ver, cg.id, { ngay: '2025-10-01', lyDo: 'Chuyển công tác ra ngoài đơn vị' });
  d = await ok('apiTaiDuLieu', A);
  step('chuyển khỏi đơn vị (gỡ phân công, không phân công lại được), tiếp nhận trở lại, sửa / xóa dòng quá trình công tác');

  // Nhập lại từ file xuất ra (có mã cán bộ): giữ quá trình công tác, ghi nhận thay đổi, cảnh báo người không có trong file
  const dn = (i) => d.doi.find((x) => x.id === i).ten;
  const X = {
    coCau: [['Phòng', 'Viết tắt', 'Đội']].concat(d.doi.map((o) => [d.pb.find((p) => p.id === o.pb).ten, '', o.ten])),
    canBo: [['Họ và tên', 'Chức vụ', 'Đội', 'Mã cán bộ', 'Trạng thái']].concat(d.cb.map((c) => [c.ten, CVN[c.cv], c.doi ? dn(c.doi) : '', c.ma, c.tt === 'da_chuyen_di' ? 'Đã chuyển đi' : ''])),
    chuyenDe: [['Mã', 'Tên', 'Lĩnh vực', 'Đội', 'Ghi chú']].concat(d.cd.map((c) => [c.ma, c.ten, c.lv, c.dois.map(dn).join('; '), c.mota])),
    phanCong: [['Mã', 'Họ tên', 'Đội', 'Vai trò', 'Mã cán bộ']].concat(d.cd.flatMap((c) => c.pc.map((p) => { const x = d.cb.find((y) => y.id === p.cb); return [c.ma, x.ten, dn(x.doi), p.vt === 'c' ? 'Chủ trì' : 'Phối hợp', x.ma]; })))
  };
  assert.deepEqual((await ok('apiKiemTraNhap', A, X)).errors, []);
  const rowOf = (ma) => X.canBo.find((x) => x[3] === ma);
  rowOf(binh.ma)[2] = 'Đội 1';                                                  // Bình: Đội 3 → Đội 1
  const an3 = cbOf('Nguyễn Văn An', 'Đội 3'); rowOf(an3.ma)[4] = 'Đã chuyển đi';   // An (Đội 3): chuyển đi
  X.canBo = X.canBo.filter((x) => x[3] !== 'PD-02');                              // PD-02: không có trong file
  const Y = clone(X);
  Y.phanCong.push(['CĐ-03', 'Lê Văn Cường', '', 'Chủ trì', cg.ma]);              // người đã chuyển đi
  Y.phanCong.push(['CĐ-03', 'Trần Thị Bình', '', 'Chủ trì', 'CB0001']);          // mã không khớp họ tên
  Y.canBo.push(['Người mới', 'Cán bộ', 'Đội 1', 'cb0001', '']);                   // trùng mã (không phân biệt hoa thường)
  Y.canBo.push(['Người mới 2', 'Cán bộ', 'Đội 1', '', 'Đang nghỉ phép']);         // trạng thái sai
  const ey = (await ok('apiKiemTraNhap', A, Y)).errors.map((e) => e.msg).join('\n');
  assert.match(ey, /Lê Văn Cường.*đã chuyển khỏi đơn vị/); assert.match(ey, /là của "Nguyễn Văn An", không khớp họ tên "Trần Thị Bình"/);
  assert.match(ey, /Mã cán bộ "cb0001" bị trùng/); assert.match(ey, /Trạng thái "Đang nghỉ phép"/);
  chk = await ok('apiKiemTraNhap', A, X);
  assert.deepEqual(chk.errors, []); assert.equal(chk.stats.canBoDi, 2);
  assert.ok(chk.warnings.some((w) => /^2 cán bộ thay đổi/.test(w.msg)), JSON.stringify(chk.warnings));
  assert.ok(chk.warnings.some((w) => /^1 cán bộ hiện có không có trong file.*PD-02/.test(w.msg)));
  const hbBefore = qtOf(binh.id).length;
  await ok('apiGhiNhap', A, X);
  d = await ok('apiTaiDuLieu', A);
  const nb = d.cb.find((c) => c.ma === binh.ma), hn = qtOf(nb.id);
  assert.equal(nb.doi, id('Đội 1')); assert.equal(hn.length, hbBefore + 1);
  assert.deepEqual([hn.at(-1).loai, hn.at(-1).tu.ten, hn.at(-1).den.ten, hn.at(-1).gc], ['dieu_chuyen', 'Đội 3', 'Đội 1', 'Cập nhật từ file Excel']);
  assert.equal(hn[1].den.doi, id('Đội 2'), 'id đội trong lịch sử cũ được đổi sang id đội mới cùng tên');
  assert.equal(hn[1].qd, '45/QĐ-PA');
  const na = d.cb.find((c) => c.ma === an3.ma);
  assert.deepEqual([na.tt, qtOf(na.id).at(-1).loai, qtOf(na.id).at(-1).tu.ten], ['da_chuyen_di', 'chuyen_di', 'Đội 3']);
  assert.ok(!d.cb.some((c) => c.ma === 'PD-02'));
  assert.equal(d.cb.find((c) => c.ma === cg.ma).tt, 'da_chuyen_di'); assert.equal(qtOf(d.cb.find((c) => c.ma === cg.ma).id).length, nq);
  assert.equal((await ok('apiTaiDuLieu', K)).qt.length, d.qt.length);
  step('nhập lại theo mã cán bộ: giữ quá trình công tác, ghi nhận điều chuyển / chuyển đi, cảnh báo người không có trong file');

  // Nhật ký, sao lưu, mật khẩu khách
  const lg = await ok('apiNhatKy', A); assert.ok(lg.length > 5 && lg.some((x) => x.a === 'Nhập dữ liệu từ Excel') && lg.some((x) => x.a === 'Điều chuyển cán bộ') && lg.some((x) => x.a === 'Cán bộ chuyển khỏi đơn vị'));
  const bk = await ok('apiSaoLuu', A); assert.equal(Buffer.from(bk.b64, 'base64').subarray(0, 15).toString(), 'SQLite format 3');
  await bad('apiDatMatKhauKhach', /ít nhất 8/, A, 'abc');
  await ok('apiDatMatKhauKhach', A, 'KhachMoi2026');
  await bad('apiTaiDuLieu', /hết hạn/, K);                         // phiên khách cũ bị đăng xuất
  await bad('apiLogin', /Sai tên/, 'khach', pwK);
  const K2 = (await ok('apiLogin', 'khach', 'KhachMoi2026', false)).token; await ok('apiTaiDuLieu', K2);
  step('nhật ký, sao lưu, đổi mật khẩu khách làm phiên khách cũ hết hiệu lực');

  // Thời hạn phiên
  const age = (tok, ms) => db.prepare('UPDATE sessions SET created=created-?, last=last-? WHERE th=?').run(ms, ms, require('crypto').createHash('sha256').update(tok).digest('hex'));
  age(A, 20 * 60000); await bad('apiTaiDuLieu', /hết hạn/, A);                                       // quản trị: 15 phút không thao tác
  const K3 = (await ok('apiLogin', 'khach', 'KhachMoi2026', true)).token; age(K3, 20 * 86400000); await ok('apiTaiDuLieu', K3); // khách ghi nhớ: còn hạn
  age(K3, 15 * 86400000); await bad('apiTaiDuLieu', /hết hạn/, K3);                                  // quá 30 ngày
  const K4 = (await ok('apiLogin', 'khach', 'KhachMoi2026', false)).token; age(K4, 13 * 3600000); await bad('apiTaiDuLieu', /hết hạn/, K4); // không ghi nhớ: 12 giờ
  step('thời hạn phiên: quản trị 15 phút nhàn rỗi, khách 12 giờ / 30 ngày nếu ghi nhớ');

  // Tiêu đề bảo mật HTTP
  const h = await fetch(`http://127.0.0.1:${port}/`); assert.match(h.headers.get('x-robots-tag'), /noindex/); assert.match(h.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal((await fetch(`http://127.0.0.1:${port}/vendor/xlsx.full.min.js`)).status, 200);
  assert.equal((await fetch(`http://127.0.0.1:${port}/healthz`)).status, 200);
  step('tiêu đề bảo mật, tệp SheetJS, healthz');
  console.log('\nTất cả kiểm thử đều qua.');
  process.exit(0);
})().catch((e) => { console.error('✗', e); process.exit(1); });
