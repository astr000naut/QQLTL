'use strict';
/**
 * Lắp ráp ứng dụng: cấu hình → CSDL (kèm nâng cấp lược đồ) → các dịch vụ → API → máy chủ HTTP.
 * Không có tác dụng phụ khi `require`; CSDL chỉ được mở khi gọi `createApp()`.
 *
 * Mỗi bước nhận đối tượng `app` đã có các phần trước và bổ sung phần của mình:
 *   openStore     → db, q, tx, one, cnt, log_, curVer, bump, checkVer, backupDir, backupTo, pruneBackups
 *   createAuth    → auth, newSession, setPassword, ensureUsers, purgeSessions, failCount/failAdd/failClear
 *   createQuaTrinh→ at, addQt, ngay_, endPc, allMaCb, unit_, rolesOf, rolesText, endRoles, giaoChucDanh
 *   createNhapExcel → importDiff, writeImport
 */
const { loadConfig } = require('./config');
const { openStore } = require('./db');
const { createAuth } = require('./auth');
const { createQuaTrinh } = require('./qua-trinh');
const { createNhapExcel } = require('./nhap-excel/ghi');
const { createApi, runApi } = require('./api');
const { createHttpServer } = require('./http');

/**
 * @param {object} [over] ghi đè cấu hình, ví dụ `{ DB_PATH }`
 */
function createApp(over) {
  const app = { CFG: loadConfig(over) };
  Object.assign(app, openStore(app.CFG));
  Object.assign(app, createAuth(app));
  Object.assign(app, createQuaTrinh(app));
  Object.assign(app, createNhapExcel(app));
  app.API = createApi(app);
  app.runApi = (fn, args, ctx) => runApi(app.API, fn, args, ctx);
  app.server = createHttpServer(app);
  app.close = () => {
    app.server.close();
    app.db.close();
  };
  return app;
}

module.exports = { createApp };
