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

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); port = server.address().port;
  // tạo tài khoản như khi khởi động, bắt mật khẩu từ log
  let logged = ''; const orig = console.log; console.log = (s) => { logged += s; };
  ensureUsers(false); console.log = orig;
  const pwA0 = /tên đăng nhập: quantri\s+mật khẩu tạm: (\S+)/.exec(logged)[1], pwK = /tên đăng nhập: khach\s+mật khẩu tạm: (\S+)/.exec(logged)[1];
  step('tạo 2 tài khoản');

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
  for (const [fn, ...a] of [['apiLuuPhong', d0.ver, { ten: 'X' }], ['apiXoaPhong', d0.ver, 1], ['apiLuuDoi', d0.ver, {}], ['apiLuuCanBo', d0.ver, {}],
    ['apiLuuChuyenDe', d0.ver, {}], ['apiGhiNhap', SAMPLE], ['apiKiemTraNhap', SAMPLE], ['apiNhatKy'], ['apiSaoLuu'], ['apiDatMatKhauKhach', 'MatKhau999']])
    await bad(fn, /không có quyền/, K, ...a);
  step('khách bị chặn mọi thao tác ghi / quản trị');

  // Nhập Excel: file hợp lệ
  let chk = await ok('apiKiemTraNhap', A, SAMPLE);
  assert.deepEqual(chk.errors, []);
  assert.deepEqual(chk.stats, { phong: 2, doi: 3, canBo: 5, chuyenDe: 3, phanCong: 4 });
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

  // Chuyển cán bộ: giữ / gỡ phân công
  const binh = cbOf('Trần Thị Bình', 'Đội 1'), nPc = (cbId) => d.cd.filter((c) => c.pc.some((p) => p.cb === cbId)).length;
  assert.equal(nPc(binh.id), 1);
  await ok('apiLuuCanBo', A, d.ver, { id: binh.id, ten: binh.ten, cv: 'CB', doi: id('Đội 2') }, 'giu');
  d = await ok('apiTaiDuLieu', A); assert.equal(nPc(binh.id), 1); assert.equal(d.cb.find((c) => c.id === binh.id).doi, id('Đội 2'));
  await ok('apiLuuCanBo', A, d.ver, { id: binh.id, ten: binh.ten, cv: 'CB', doi: id('Đội 3') }, 'go');
  d = await ok('apiTaiDuLieu', A); assert.equal(nPc(binh.id), 0);
  await bad('apiLuuCanBo', /đã có cán bộ tên/, A, d.ver, { ten: 'Phạm Dũng', cv: 'CB', doi: id('Đội 3') });
  step('chuyển đội: giữ phân công / gỡ phân công; chặn trùng tên trong đội');

  // Xóa cán bộ → phân công đi theo; xóa chuyên đề
  const dung = cbOf('Phạm Dũng', 'Đội 3'); assert.equal(nPc(dung.id), 1);
  await ok('apiXoaCanBo', A, d.ver, dung.id);
  d = await ok('apiTaiDuLieu', A); assert.equal(nPc(dung.id), 0);
  assert.equal(d.cd.find((c) => c.ma === 'CĐ-02').pc.length, 1);
  await ok('apiXoaChuyenDe', A, d.ver, d.cd.find((c) => c.ma === 'CĐ-10').id);
  d = await ok('apiTaiDuLieu', A); assert.equal(d.cd.length, 3);
  step('xóa cán bộ (phân công xóa theo), xóa chuyên đề');

  // Nhật ký, sao lưu, mật khẩu khách
  const lg = await ok('apiNhatKy', A); assert.ok(lg.length > 5 && lg.some((x) => x.a === 'Nhập dữ liệu từ Excel') && lg.some((x) => x.a === 'Chuyển cán bộ'));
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
