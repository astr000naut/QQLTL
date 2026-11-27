'use strict';
// Kiểm thử tích hợp: node test.js  (dùng DB tạm, cổng tạm)
const os = require('os'), path = require('path'), fs = require('fs');
process.env.DB_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'qltl-')), 't.db');
const assert = require('node:assert/strict');
const { server } = require('./server.js');
const { spawnSync } = require('child_process');

let port;
const call = async (fn, ...args) => (await fetch(`http://127.0.0.1:${port}/api/${fn}`, { method: 'POST', body: JSON.stringify(args) })).json();
const ok = async (fn, ...a) => { const r = await call(fn, ...a); assert.equal(r.ok, true, fn + ': ' + JSON.stringify(r)); return r.data; };
const bad = async (fn, re, ...a) => { const r = await call(fn, ...a); assert.equal(r.ok, false, fn + ' lẽ ra phải lỗi'); assert.match(r.error, re); return r; };

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); port = server.address().port;
  // tạo admin như khi khởi động
  const out = spawnSync(process.execPath, ['server.js', '--reset-admin'], { env: process.env, encoding: 'utf8' });
  const pw0 = /Mật khẩu tạm:\s+(\S+)/.exec(out.stdout)[1];
  console.log('✓ tạo admin, mật khẩu tạm', pw0.length, 'ký tự');

  await bad('apiLogin', /Sai tên/, 'admin', 'saimatkhau');
  let l = await ok('apiLogin', 'admin', pw0); assert.equal(l.mustChange, true);
  await bad('apiBootstrap', /đổi mật khẩu/, l.token);
  await bad('apiChangePassword', /ít nhất 8/, l.token, pw0, 'abc');
  l = await ok('apiChangePassword', l.token, pw0, 'MatKhau123'); const A = l.token;
  console.log('✓ đăng nhập, bắt buộc đổi mật khẩu, đổi mật khẩu');

  const u = await ok('apiSaveUser', A, { isNew: true, username: 'an.nv', hoTen: 'Nguyễn Văn An', vaiTro: 'thanhvien' });
  const v = await ok('apiSaveUser', A, { isNew: true, username: 'binh.tt', hoTen: 'Trần Thị Bình', vaiTro: 'thanhvien' });
  await bad('apiSaveUser', /đã tồn tại/, A, { isNew: true, username: 'an.nv', hoTen: 'x' });
  let an = await ok('apiLogin', 'an.nv', u.tempPassword); assert.equal(an.mustChange, true);
  an = await ok('apiChangePassword', an.token, u.tempPassword, 'AnPass1234'); const AN = an.token;
  console.log('✓ admin tạo user, user đổi mật khẩu lần đầu');

  const r1 = await ok('apiSaveRecord', A, { hoTen: 'Lê Văn C', chuyenDe: 'Toán', phuTrach: 'an.nv', hanXuLy: '2030-01-01' });
  const r2 = await ok('apiSaveRecord', A, { hoTen: 'Phạm D', chuyenDe: 'Văn', phuTrach: 'binh.tt' });
  assert.equal(r1.id, 'HS-0001');
  let bs = await ok('apiBootstrap', AN);
  assert.deepEqual(bs.records.map((r) => r.id), ['HS-0001']); assert.equal(bs.users.length, 1);
  await bad('apiSaveRecord', /không có quyền/, AN, { id: 'HS-0002', trangThai: 'Hoàn thành' });
  await bad('apiDeleteRecord', /không có quyền/, AN, 'HS-0001');
  await bad('apiGetLog', /không có quyền/, AN);
  await bad('apiBulkUpdate', /Chỉ quản lý/, AN, [{ id: 'HS-0001' }], { phuTrach: 'binh.tt' });
  const A_del = (id) => ok('apiDeleteRecord', A, id);
  const mine = await ok('apiSaveRecord', AN, { hoTen: 'Người Khác', chuyenDe: 'Lý', phuTrach: 'binh.tt' });
  assert.equal(mine.phuTrach, 'an.nv'); assert.equal(mine.hoTen, 'Nguyễn Văn An');
  const ed = await ok('apiSaveRecord', AN, { id: mine.id, hoTen: 'Đổi Tên', phuTrach: 'binh.tt', ghiChu: 'x', capNhatLuc: mine.capNhatLuc });
  assert.equal(ed.phuTrach, 'an.nv'); assert.equal(ed.hoTen, 'Nguyễn Văn An');
  await A_del(mine.id);
  console.log('✓ phân quyền: thành viên chỉ thấy/sửa hồ sơ của mình');

  const s1 = await ok('apiSaveRecord', AN, { id: 'HS-0001', trangThai: 'Đang xử lý', capNhatLuc: r1.capNhatLuc });
  await bad('apiSaveRecord', /người khác cập nhật/, A, { id: 'HS-0001', trangThai: 'Hoàn thành', capNhatLuc: r1.capNhatLuc });
  await ok('apiSaveRecord', A, { id: 'HS-0001', trangThai: 'Hoàn thành', capNhatLuc: s1.capNhatLuc });
  console.log('✓ chống ghi đè khi hai người cùng sửa');

  const b = await ok('apiBulkUpdate', A, [{ id: 'HS-0001' }, { id: 'HS-0002' }, { id: 'HS-9999' }], { trangThai: 'Tạm dừng' });
  assert.equal(b.updated.length, 2); assert.equal(b.skipped.length, 1);
  await bad('apiBulkUpdate', /không hợp lệ/, A, [{ id: 'HS-0001' }], { trangThai: 'Bậy' });
  console.log('✓ cập nhật hàng loạt');

  await bad('apiSaveRecord', /Ngày không hợp lệ/, A, { hoTen: 'x', chuyenDe: 'y', hanXuLy: 'abc' });
  const xss = await ok('apiSaveRecord', A, { hoTen: '=1+1<script>', chuyenDe: 'y' });
  assert.equal(xss.hoTen, '=1+1<script>');   // lưu nguyên văn, giao diện tự escape
  console.log('✓ kiểm tra dữ liệu đầu vào, giá trị bắt đầu bằng "=" lưu nguyên vẹn');

  await ok('apiSaveUser', A, { username: 'an.nv', hoTen: 'Nguyễn Văn An', vaiTro: 'thanhvien', kichHoat: false });
  await bad('apiBootstrap', /hết hạn/, AN);
  await bad('apiLogin', /Sai tên/, 'an.nv', 'AnPass1234');
  await bad('apiSaveUser', /tự hạ quyền/, A, { username: 'admin', hoTen: 'x', vaiTro: 'thanhvien' });
  const rp = await ok('apiResetPassword', A, 'binh.tt'); assert.ok(rp.tempPassword);
  console.log('✓ khóa tài khoản đá phiên cũ ngay, đặt lại mật khẩu');

  for (let i = 0; i < 5; i++) await call('apiLogin', 'admin', 'sai' + i);
  await bad('apiLogin', /Tạm khóa/, 'admin', 'MatKhau123');
  await ok('apiBootstrap', A); // admin đang đăng nhập không bị ảnh hưởng
  console.log('✓ khóa đăng nhập sau 5 lần sai');

  const log = await ok('apiGetLog', A); assert.ok(log.length > 10);
    const gone = await fetch(`http://127.0.0.1:${port}/`); assert.equal(gone.status, 200);
  assert.match(await (await fetch(`http://127.0.0.1:${port}/`)).text(), /Theo dõi hồ sơ/);
  console.log('✓ nhật ký, đăng xuất, phục vụ giao diện');

  // Tốc độ với 10.000 hồ sơ
  const { db } = require('./server.js');
  const ad = { token: A };
  db.exec('BEGIN'); const ins = db.prepare("INSERT INTO records VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)");
  for (let i = 0; i < 10000; i++) ins.run('HS-X' + i, 'Tên ' + i, 'CĐ ' + (i % 20), 'binh.tt', 'Chưa xử lý', 'Trung bình', '2026-01-01', '', '', 't', 'u', '2026-01-01 00:00:00.000', 'u');
  db.exec('COMMIT');
  let t = Date.now(); const big = await ok('apiBootstrap', ad.token); const tBoot = Date.now() - t;
  t = Date.now(); await ok('apiSaveRecord', ad.token, { id: 'HS-X500', trangThai: 'Hoàn thành' }); const tSave = Date.now() - t;
  t = Date.now(); await ok('apiBulkUpdate', ad.token, big.records.slice(0, 1000).map((r) => ({ id: r.id })), { trangThai: 'Đang xử lý' }); const tBulk = Date.now() - t;
  console.log(`✓ 10.000 hồ sơ: tải ${tBoot}ms · lưu 1 hồ sơ ${tSave}ms · cập nhật 1000 hồ sơ ${tBulk}ms`);
  await ok('apiLogout', A); await bad('apiBootstrap', /hết hạn/, A);
  console.log('✓ đăng xuất vô hiệu hóa phiên');
  server.close(); console.log('\nTẤT CẢ ĐẠT');
})().catch((e) => { console.error('✗ THẤT BẠI:', e.message); process.exit(1); });
