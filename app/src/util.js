'use strict';
// Hàm tiện ích thuần (không đụng CSDL): chuẩn hóa chuỗi, ngày giờ, mật khẩu, lỗi nghiệp vụ.
const crypto = require('node:crypto');
const { TZ } = require('./config');

/** Lỗi nghiệp vụ: thông báo được trả nguyên văn cho người dùng. */
class UserError extends Error {}
/** Trình duyệt giữ phiên bản dữ liệu cũ (`ver`), cần tải lại. */
class StaleError extends UserError {}
const fail = (m) => {
  throw new UserError(m);
};

const dtf = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
});
/** Thời điểm hiện tại theo giờ Việt Nam, dạng `YYYY-MM-DD HH:MM:SS`. */
const now_ = () => dtf.format(new Date());
const today_ = () => now_().slice(0, 10);
const stamp_ = () => now_().replace(/[^0-9]/g, '');
/** `YYYY-MM-DD` → `DD/MM/YYYY`. */
const dmy = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '');

/** Chuỗi một dòng: gộp khoảng trắng, cắt độ dài. */
const text_ = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
/** Chuỗi nhiều dòng: chỉ cắt khoảng trắng hai đầu. */
const longText_ = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
/** Chuẩn hóa để so khớp: bỏ dấu, chữ thường, gộp khoảng trắng. */
const norm = (s) => String(s == null ? '' : s)
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D')
  .toLowerCase().replace(/\s+/g, ' ').trim();
/** Tên viết tắt từ chữ cái đầu: "Phòng Kinh tế" → "PKT". */
const vietTat = (ten) => ten.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 6);

/** Khoảng cách Levenshtein. */
function lev(a, b) {
  const m = a.length, n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
/** Gợi ý tên gần nhất (khoảng cách ≤ max(2, 25% độ dài)), không có thì `null`. */
function suggest(name, candidates) {
  const n = norm(name);
  let best = null, bd = 99;
  for (const c of candidates) {
    const d = lev(n, norm(c));
    if (d < bd) { bd = d; best = c; }
  }
  return best && bd <= Math.max(2, Math.floor(n.length * 0.25)) ? best : null;
}
/** Chạy `fn`; lỗi UNIQUE của SQLite được đổi thành lỗi nghiệp vụ `msg`. */
const uniq = (fn, msg) => {
  try { return fn(); } catch (e) {
    if (/UNIQUE/i.test(String(e.message))) fail(msg);
    throw e;
  }
};

/* ---- mã cán bộ ---- */
const MA_RE = /^[\p{L}\p{N}][\p{L}\p{N}._/-]*$/u;
/** Mã `CBxxxx` tiếp theo, lớn hơn mọi mã `CB<số>` trong `used`. */
function nextMaCb(used) {
  let n = 0;
  for (const c of used) {
    const m = /^CB(\d+)$/i.exec(c);
    if (m) n = Math.max(n, Number(m[1]));
  }
  return 'CB' + String(n + 1).padStart(4, '0');
}
/** Kiểm tra định dạng mã cán bộ người dùng nhập; trả mã đã cắt gọn (có thể rỗng). */
function maCb_(v) {
  const s = text_(v, 30);
  if (s && !MA_RE.test(s)) fail('Mã cán bộ chỉ gồm chữ, số và các ký tự . _ / -, không có khoảng trắng.');
  return s;
}

/* ---- mật khẩu, token ---- */
const randStr = (len, chars) => Array.from({ length: len }, () => chars[crypto.randomInt(chars.length)]).join('');
const tempPassword_ = () => randStr(6, 'abcdefghjkmnpqrstuvwxyz') + randStr(4, '23456789');
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const safeEq = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
function checkPolicy(pw) {
  pw = String(pw || '');
  if (pw.length < 8 || pw.length > 100 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) fail('Mật khẩu cần ít nhất 8 ký tự, gồm cả chữ và số.');
}

module.exports = {
  UserError, StaleError, fail,
  now_, today_, stamp_, dmy,
  text_, longText_, norm, vietTat, lev, suggest, uniq,
  MA_RE, nextMaCb, maCb_,
  tempPassword_, hashPw, safeEq, sha, checkPolicy
};
