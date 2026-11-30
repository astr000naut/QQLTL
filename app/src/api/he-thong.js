'use strict';
// API nhật ký và tải bản sao lưu.
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { now_ } = require('../util');
const { ADMIN_ONLY } = require('../auth');

module.exports = ({ q, log_, auth, backupDir, backupTo }) => ({
  apiNhatKy(ctx, token) {
    auth(token, ADMIN_ONLY);
    return q.logLast.all().map((x) => Object.assign({}, x));
  },
  apiSaoLuu(ctx, token) {
    const me = auth(token, ADMIN_ONLY);
    const file = path.join(backupDir(), 'tai-ve-' + crypto.randomBytes(6).toString('hex') + '.db');
    try {
      backupTo(file);
      return { ten: 'phancong-' + now_().slice(0, 10) + '.db', b64: fs.readFileSync(file).toString('base64') };
    } finally {
      fs.rmSync(file, { force: true });
      log_(me.username, 'Tải bản sao lưu', '');
    }
  }
});
