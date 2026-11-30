'use strict';
// Mở CSDL, chạy nâng cấp lược đồ, cung cấp các hàm truy vấn dùng chung, phiên bản dữ liệu, nhật ký, sao lưu.
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { StaleError, now_, stamp_ } = require('../util');
const { migrate } = require('./migrations');

/**
 * @param {object} CFG cấu hình (cần DB_PATH, KEEP_BACKUPS)
 */
function openStore(CFG) {
  fs.mkdirSync(path.dirname(CFG.DB_PATH), { recursive: true });
  const db = new DatabaseSync(CFG.DB_PATH);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON;');

  /** Chạy `fn` trong một giao dịch ghi; lỗi thì hủy toàn bộ. */
  function tx(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      db.exec('COMMIT');
      return r;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  const one = (sql, ...a) => db.prepare(sql).get(...a);
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  const cnt = (sql, ...a) => Number(one(sql, ...a).n);

  /* ---- sao lưu ---- */
  function backupDir() {
    const d = path.join(path.dirname(CFG.DB_PATH), 'backup');
    fs.mkdirSync(d, { recursive: true });
    return d;
  }
  /** Sao lưu nhất quán (kể cả phần còn trong -wal) ra `file`. */
  function backupTo(file) {
    db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    db.exec("VACUUM INTO '" + file.replace(/'/g, "''") + "'");
  }
  /** Chỉ giữ CFG.KEEP_BACKUPS bản `truoc-nhap-*.db` mới nhất. */
  function pruneBackups() {
    const d = backupDir();
    const files = fs.readdirSync(d).filter((f) => /^truoc-nhap-.*\.db$/.test(f)).sort();
    for (const f of files.slice(0, Math.max(0, files.length - CFG.KEEP_BACKUPS))) fs.rmSync(path.join(d, f), { force: true });
  }

  /* ---- nâng cấp lược đồ ---- */
  let upgradedFrom = null;
  const migrated = migrate(db, {
    tx, now: now_,
    backup: () => {
      upgradedFrom = path.join(backupDir(), 'truoc-nang-cap-' + stamp_() + '.db');
      backupTo(upgradedFrom);
    }
  });
  if (upgradedFrom) console.log('Đã nâng cấp dữ liệu:\n  ' + migrated.join('\n  ') + '\nBản sao lưu trước nâng cấp: ' + upgradedFrom);

  /* ---- câu lệnh dùng nhiều ---- */
  const q = {
    userGet: db.prepare('SELECT * FROM users WHERE username = ?'),
    userInsert: db.prepare('INSERT INTO users (username,vaiTro,salt,hash,doiMatKhau,taoLuc) VALUES (?,?,?,?,?,?)'),
    logInsert: db.prepare('INSERT INTO log (t,u,a,d) VALUES (?,?,?,?)'),
    logLast: db.prepare('SELECT t,u,a,d FROM log ORDER BY n DESC LIMIT 300'),
    sesGet: db.prepare('SELECT * FROM sessions WHERE th = ?'),
    sesPut: db.prepare('INSERT OR REPLACE INTO sessions (th,username,h,created,last,ghiNho) VALUES (?,?,?,?,?,?)'),
    sesTouch: db.prepare('UPDATE sessions SET last = ? WHERE th = ?'),
    sesDel: db.prepare('DELETE FROM sessions WHERE th = ?'),
    sesDelUser: db.prepare('DELETE FROM sessions WHERE username = ?'),
    sesPurge: db.prepare('DELETE FROM sessions WHERE last < ? OR created < ?'),
    metaGet: db.prepare('SELECT v FROM meta WHERE k = ?'),
    metaSet: db.prepare('INSERT OR REPLACE INTO meta (k,v) VALUES (?,?)')
  };

  /** Ghi nhật ký; lỗi ghi nhật ký không làm hỏng thao tác chính. */
  const log_ = (u, a, d) => {
    try { q.logInsert.run(now_(), u, a, String(d || '').slice(0, 2000)); } catch (e) { console.error(e); }
  };

  /* ---- phiên bản dữ liệu (khóa lạc quan) ---- */
  const curVer = () => Number((q.metaGet.get('ver') || { v: 0 }).v);
  const bump = () => {
    q.metaSet.run('ver', String(curVer() + 1));
    return curVer();
  };
  function checkVer(ver) {
    if (Number(ver) !== curVer()) throw new StaleError('Dữ liệu vừa được thay đổi ở nơi khác. Trang đã tải lại dữ liệu mới, vui lòng kiểm tra rồi làm lại.');
  }

  return { db, q, tx, one, all, run, cnt, log_, curVer, bump, checkVer, backupDir, backupTo, pruneBackups, migrated };
}

module.exports = { openStore };
