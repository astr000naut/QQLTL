'use strict';
/**
 * Phân công chuyên đề – máy chủ Node.js + SQLite (không cần cài thư viện, cần Node >= 22.13).
 * Chạy:  node server.js
 * Tạo tài khoản lần đầu:  node server.js --khoi-tao      Quên mật khẩu quản trị:  node server.js --reset-admin
 * Cấu hình qua biến môi trường: PORT, HOST, DB_PATH, TRUST_PROXY (xem src/config.js).
 * Mã nguồn: src/ (xem docs/02-kien-truc.md).
 */
const { createApp } = require('./src/app');

if (require.main === module) {
  const app = createApp();
  const { CFG } = app;
  if (process.argv.includes('--reset-admin')) {
    app.ensureUsers(true);
    process.exit(0);
  }
  app.ensureUsers(false);
  if (process.argv.includes('--khoi-tao')) process.exit(0);
  setInterval(app.purgeSessions, 600000).unref();
  app.server.listen(CFG.PORT, CFG.HOST, () => console.log('Phân công chuyên đề đang chạy tại http://localhost:' + CFG.PORT + '  (dữ liệu: ' + CFG.DB_PATH + ')'));
}

module.exports = { createApp };
