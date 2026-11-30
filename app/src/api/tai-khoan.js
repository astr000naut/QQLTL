'use strict';
// API tài khoản và phiên đăng nhập.
const { fail, now_, sha, hashPw, safeEq, checkPolicy } = require('../util');
const { ADMIN_ONLY } = require('../auth');

module.exports = ({ CFG, db, q, log_, auth, newSession, setPassword, failCount, failAdd, failClear }) => ({
  apiLogin(ctx, username, password, ghiNho) {
    username = String(username || '').trim().toLowerCase();
    const k1 = ctx.ip + '|' + username, k2 = ctx.ip;
    if (failCount(k1) >= CFG.MAX_FAILS || failCount(k2) >= CFG.MAX_FAILS_IP) fail('Tài khoản tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau ' + CFG.LOCK_MINUTES + ' phút.');
    const u = username ? q.userGet.get(username) : null;
    // luôn băm một lần để thời gian phản hồi không lộ tên đăng nhập có tồn tại hay không
    const calc = hashPw(String(password || ''), u ? u.salt : 'x'.repeat(32));
    if (!u || !safeEq(calc, u.hash)) {
      failAdd(k1);
      failAdd(k2);
      log_(username || '?', 'Đăng nhập thất bại', '');
      fail('Sai tên đăng nhập hoặc mật khẩu.');
    }
    failClear(k1);
    db.prepare('UPDATE users SET dangNhapCuoi=? WHERE username=?').run(now_(), u.username);
    log_(u.username, 'Đăng nhập', '');
    return { token: newSession(u, !!ghiNho), mustChange: !!u.doiMatKhau, vaiTro: u.vaiTro, username: u.username };
  },
  apiLogout(ctx, token) {
    if (typeof token === 'string') q.sesDel.run(sha(token));
    return true;
  },
  apiPing(ctx, token) {
    auth(token, { allowMustChange: true });
    return true;
  },
  apiChangePassword(ctx, token, oldPw, newPw) {
    const me = auth(token, { allowMustChange: true });
    if (me.vaiTro !== CFG.ADMIN) fail('Tài khoản tra cứu không tự đổi được mật khẩu. Vui lòng liên hệ quản trị viên.');
    if (!safeEq(hashPw(String(oldPw || ''), me.salt), me.hash)) fail('Mật khẩu hiện tại không đúng.');
    checkPolicy(newPw);
    if (newPw === oldPw) fail('Mật khẩu mới phải khác mật khẩu cũ.');
    setPassword(me, newPw, false);
    log_(me.username, 'Đổi mật khẩu', '');
    return { token: newSession(q.userGet.get(me.username), false) };
  },
  apiDatMatKhauKhach(ctx, token, newPw) {
    const me = auth(token, ADMIN_ONLY);
    checkPolicy(newPw);
    const g = q.userGet.get(CFG.GUEST_USER);
    if (!g) fail('Chưa có tài khoản tra cứu.');
    setPassword(g, String(newPw), false);
    log_(me.username, 'Đổi mật khẩu tài khoản tra cứu', 'Mọi phiên của tài khoản tra cứu bị đăng xuất');
    return true;
  }
});
