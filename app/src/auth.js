'use strict';
// Tài khoản, phiên đăng nhập, khóa tạm khi nhập sai mật khẩu.
const crypto = require('node:crypto');
const { fail, now_, sha, hashPw, tempPassword_ } = require('./util');

/** Lỗi phiên: giao diện xóa token và về trang đăng nhập. */
const AUTH = 'AUTH';
/** Phải đổi mật khẩu trước khi làm việc khác. */
const MUSTCHANGE = 'MUSTCHANGE';
/** Tùy chọn `auth(token, ADMIN_ONLY)`: chỉ quản trị. */
const ADMIN_ONLY = Object.freeze({ admin: true });

function createAuth({ CFG, db, q }) {
  function insertUser(username, vaiTro, pw, mustChange) {
    const salt = crypto.randomBytes(16).toString('hex');
    q.userInsert.run(username, vaiTro, salt, hashPw(pw, salt), mustChange ? 1 : 0, now_());
  }
  /** Đặt mật khẩu mới và đăng xuất mọi phiên của người đó. */
  function setPassword(u, pw, mustChange) {
    const salt = crypto.randomBytes(16).toString('hex');
    db.prepare('UPDATE users SET salt=?, hash=?, doiMatKhau=? WHERE username=?').run(salt, hashPw(pw, salt), mustChange ? 1 : 0, u.username);
    q.sesDelUser.run(u.username);
  }

  /* ---- phiên ---- */
  // Phiên lưu băm của token, kèm 16 ký tự đầu của băm mật khẩu: đổi mật khẩu là mọi phiên cũ hết hiệu lực.
  function newSession(u, ghiNho) {
    const token = crypto.randomBytes(32).toString('hex');
    const t = Date.now();
    q.sesPut.run(sha(token), u.username, u.hash.slice(0, 16), t, t, ghiNho && u.vaiTro === CFG.GUEST ? 1 : 0);
    return token;
  }
  function limits(u, s) {
    if (u.vaiTro === CFG.ADMIN) return { idle: (CFG.ADMIN_IDLE_MINUTES + 1) * 60000, life: CFG.ADMIN_SESSION_HOURS * 3600000 };
    const ms = s.ghiNho ? CFG.GUEST_REMEMBER_DAYS * 86400000 : CFG.GUEST_HOURS * 3600000;
    return { idle: ms, life: ms };
  }
  /**
   * Kiểm tra token, gia hạn phiên, trả bản ghi người dùng.
   * @param {object} [opts] `{admin: true}` chỉ cho quản trị; `{allowMustChange: true}` cho phép khi chưa đổi mật khẩu.
   */
  function auth(token, opts) {
    opts = opts || {};
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new Error(AUTH);
    const th = sha(token), s = q.sesGet.get(th), t = Date.now();
    const u = s && q.userGet.get(s.username);
    if (!u || u.hash.slice(0, 16) !== s.h) {
      if (s) q.sesDel.run(th);
      throw new Error(AUTH);
    }
    const lim = limits(u, s);
    if (t - s.last > lim.idle || t - s.created > lim.life) {
      q.sesDel.run(th);
      throw new Error(AUTH);
    }
    q.sesTouch.run(t, th);
    if (u.doiMatKhau && !opts.allowMustChange) throw new Error(MUSTCHANGE);
    if (opts.admin && u.vaiTro !== CFG.ADMIN) fail('Bạn không có quyền thực hiện thao tác này.');
    return u;
  }
  const purgeSessions = () => {
    const cut = Date.now() - CFG.GUEST_REMEMBER_DAYS * 86400000;
    q.sesPurge.run(cut, cut);
  };

  /* ---- đếm số lần sai (trong bộ nhớ) ---- */
  const fails = new Map(); // khóa -> { n, until }
  function failCount(k) {
    const f = fails.get(k);
    if (!f) return 0;
    if (Date.now() > f.until) { fails.delete(k); return 0; }
    return f.n;
  }
  const failAdd = (k) => fails.set(k, { n: failCount(k) + 1, until: Date.now() + CFG.LOCK_MINUTES * 60000 });
  const failClear = (k) => fails.delete(k);

  /** Tạo 2 tài khoản nếu chưa có (in mật khẩu tạm ra màn hình); `forceAdmin` đặt lại mật khẩu quản trị. */
  function ensureUsers(forceAdmin) {
    let out = '';
    const make = (username, vaiTro, mustChange, label) => {
      const pw = tempPassword_(), ex = q.userGet.get(username);
      if (!ex) insertUser(username, vaiTro, pw, mustChange);
      else if (forceAdmin && vaiTro === CFG.ADMIN) setPassword(ex, pw, true);
      else return;
      out += label + ' — tên đăng nhập: ' + username + '   mật khẩu tạm: ' + pw + '\n';
    };
    make(CFG.ADMIN_USER, CFG.ADMIN, true, 'Quản trị (phải đổi mật khẩu ở lần đăng nhập đầu)');
    make(CFG.GUEST_USER, CFG.GUEST, false, 'Tài khoản tra cứu (chỉ xem; quản trị viên đặt lại mật khẩu trong mục Quản lý tài khoản)');
    if (out) console.log('\n===== TÀI KHOẢN =====\n' + out);
  }

  return { auth, newSession, setPassword, insertUser, purgeSessions, failCount, failAdd, failClear, ensureUsers };
}

module.exports = { createAuth, AUTH, MUSTCHANGE, ADMIN_ONLY };
