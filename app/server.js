'use strict';
/**
 * Theo dõi hồ sơ – máy chủ Node.js + SQLite (không cần cài thư viện, cần Node >= 22.13).
 * Chạy:  node server.js        Quên mật khẩu admin:  node server.js --reset-admin
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const CFG = {
  PORT: Number(process.env.PORT || 3000),
  HOST: process.env.HOST || '0.0.0.0',
  DB_PATH: process.env.DB_PATH || path.join(__dirname, 'data', 'qltl.db'),
  TZ: 'Asia/Ho_Chi_Minh',
  SESSION_HOURS: 6,
  IDLE_MINUTES: 15,
  MAX_FAILS: 5,        // số lần sai mật khẩu (theo IP + tên đăng nhập) trước khi tạm khóa
  MAX_FAILS_IP: 30,    // tổng số lần sai từ một IP
  LOCK_MINUTES: 15,
  STATUSES: ['Chưa xử lý', 'Đang xử lý', 'Chờ duyệt', 'Hoàn thành', 'Tạm dừng'],
  PRIORITIES: ['Thấp', 'Trung bình', 'Cao'],
  ADMIN: 'quanly',
  MEMBER: 'thanhvien'
};
const LABEL = { trangThai: 'Trạng thái', phuTrach: 'Phụ trách', hanXuLy: 'Hạn', uuTien: 'Ưu tiên', ngayNhan: 'Ngày nhận' };
const REC_COLS = ['id', 'hoTen', 'chuyenDe', 'phuTrach', 'trangThai', 'uuTien', 'ngayNhan', 'hanXuLy', 'ghiChu', 'taoLuc', 'taoBoi', 'capNhatLuc', 'capNhatBoi'];

/* ======================= CƠ SỞ DỮ LIỆU ======================= */
fs.mkdirSync(path.dirname(CFG.DB_PATH), { recursive: true });
const db = new DatabaseSync(CFG.DB_PATH);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
CREATE TABLE IF NOT EXISTS users (
  username TEXT PRIMARY KEY, hoTen TEXT NOT NULL, vaiTro TEXT NOT NULL, chuyenDe TEXT NOT NULL DEFAULT '',
  salt TEXT NOT NULL, hash TEXT NOT NULL, kichHoat INTEGER NOT NULL DEFAULT 1, doiMatKhau INTEGER NOT NULL DEFAULT 1,
  taoLuc TEXT NOT NULL, dangNhapCuoi TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS records (
  id TEXT PRIMARY KEY, hoTen TEXT NOT NULL, chuyenDe TEXT NOT NULL, phuTrach TEXT NOT NULL, trangThai TEXT NOT NULL,
  uuTien TEXT NOT NULL, ngayNhan TEXT NOT NULL DEFAULT '', hanXuLy TEXT NOT NULL DEFAULT '', ghiChu TEXT NOT NULL DEFAULT '',
  taoLuc TEXT NOT NULL, taoBoi TEXT NOT NULL, capNhatLuc TEXT NOT NULL, capNhatBoi TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_records_phutrach ON records(phuTrach);
CREATE TABLE IF NOT EXISTS log (
  n INTEGER PRIMARY KEY AUTOINCREMENT, t TEXT NOT NULL, u TEXT NOT NULL, a TEXT NOT NULL, id TEXT NOT NULL DEFAULT '', d TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS sessions (
  th TEXT PRIMARY KEY, username TEXT NOT NULL, h TEXT NOT NULL, created INTEGER NOT NULL, last INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
`);
const q = {
  userGet: db.prepare('SELECT * FROM users WHERE username = ?'),
  userAll: db.prepare('SELECT * FROM users'),
  userInsert: db.prepare('INSERT INTO users (username,hoTen,vaiTro,chuyenDe,salt,hash,kichHoat,doiMatKhau,taoLuc) VALUES (?,?,?,?,?,?,1,1,?)'),
  recGet: db.prepare('SELECT * FROM records WHERE id = ?'),
  recAll: db.prepare('SELECT * FROM records ORDER BY id'),
  recMine: db.prepare('SELECT * FROM records WHERE phuTrach = ? ORDER BY id'),
  recInsert: db.prepare(`INSERT INTO records (${REC_COLS.join(',')}) VALUES (${REC_COLS.map(() => '?').join(',')})`),
  recDelete: db.prepare('DELETE FROM records WHERE id = ?'),
  logInsert: db.prepare('INSERT INTO log (t,u,a,id,d) VALUES (?,?,?,?,?)'),
  logLast: db.prepare('SELECT t,u,a,id,d FROM log ORDER BY n DESC LIMIT 300'),
  sesGet: db.prepare('SELECT * FROM sessions WHERE th = ?'),
  sesPut: db.prepare('INSERT OR REPLACE INTO sessions (th,username,h,created,last) VALUES (?,?,?,?,?)'),
  sesTouch: db.prepare('UPDATE sessions SET last = ? WHERE th = ?'),
  sesDel: db.prepare('DELETE FROM sessions WHERE th = ?'),
  sesDelUser: db.prepare('DELETE FROM sessions WHERE username = ?'),
  sesPurge: db.prepare('DELETE FROM sessions WHERE last < ? OR created < ?'),
  metaGet: db.prepare('SELECT v FROM meta WHERE k = ?'),
  metaSet: db.prepare('INSERT OR REPLACE INTO meta (k,v) VALUES (?,?)')
};
function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

/* ======================= TIỆN ÍCH ======================= */
class UserError extends Error {}
const fail = (m) => { throw new UserError(m); };
const dtf = new Intl.DateTimeFormat('sv-SE', { timeZone: CFG.TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const now_ = () => dtf.format(new Date());
const stamp_ = () => { const d = new Date(); return dtf.format(d) + '.' + String(d.getMilliseconds()).padStart(3, '0'); };
const today_ = () => now_().slice(0, 10);
const text_ = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
const log_ = (u, a, id, d) => { try { q.logInsert.run(now_(), u, a, id || '', d || ''); } catch (e) { console.error(e); } };
const randStr = (len, chars) => Array.from({ length: len }, () => chars[crypto.randomInt(chars.length)]).join('');
const tempPassword_ = () => randStr(6, 'abcdefghjkmnpqrstuvwxyz') + randStr(4, '23456789');
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const safeEq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const publicUser = (u) => ({ username: u.username, hoTen: u.hoTen, vaiTro: u.vaiTro, chuyenDe: u.chuyenDe, kichHoat: !!u.kichHoat, dangNhapCuoi: u.dangNhapCuoi });

function insertUser(u, pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  q.userInsert.run(u.username, u.hoTen, u.vaiTro, u.chuyenDe || '', salt, hashPw(pw, salt), now_());
}
function setPassword(u, pw, mustChange) {
  const salt = crypto.randomBytes(16).toString('hex');
  db.prepare('UPDATE users SET salt=?, hash=?, doiMatKhau=? WHERE username=?').run(salt, hashPw(pw, salt), mustChange ? 1 : 0, u.username);
  q.sesDelUser.run(u.username);
}
function checkPolicy(pw) {
  pw = String(pw || '');
  if (pw.length < 8 || pw.length > 100 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) fail('Mật khẩu cần ít nhất 8 ký tự, gồm cả chữ và số.');
}

/* ======================= PHIÊN & ĐĂNG NHẬP ======================= */
function newSession(u) {
  const token = crypto.randomBytes(32).toString('hex');
  const t = Date.now();
  q.sesPut.run(sha(token), u.username, u.hash.slice(0, 16), t, t);
  return token;
}
function auth(token, opts) {
  opts = opts || {};
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new Error('AUTH');
  const th = sha(token), s = q.sesGet.get(th), t = Date.now();
  if (!s || t - s.last > (CFG.IDLE_MINUTES + 1) * 60000 || t - s.created > CFG.SESSION_HOURS * 3600000) { q.sesDel.run(th); throw new Error('AUTH'); }
  const u = q.userGet.get(s.username);
  if (!u || !u.kichHoat || u.hash.slice(0, 16) !== s.h) { q.sesDel.run(th); throw new Error('AUTH'); }
  q.sesTouch.run(t, th);
  if (u.doiMatKhau && !opts.allowMustChange) throw new Error('MUSTCHANGE');
  if (opts.admin && u.vaiTro !== CFG.ADMIN) fail('Bạn không có quyền thực hiện thao tác này.');
  return u;
}
const fails = new Map(); // khóa -> { n, until }
function failCount(k) { const f = fails.get(k); if (!f) return 0; if (Date.now() > f.until) { fails.delete(k); return 0; } return f.n; }
function failAdd(k) { fails.set(k, { n: failCount(k) + 1, until: Date.now() + CFG.LOCK_MINUTES * 60000 }); }

/* ======================= KIỂM TRA DỮ LIỆU ======================= */
function cleanRecord(i, isCreate) {
  const o = {};
  if (isCreate || i.hoTen !== undefined) { o.hoTen = text_(i.hoTen, 120); if (!o.hoTen) fail('Vui lòng nhập họ và tên.'); }
  if (isCreate || i.chuyenDe !== undefined) { o.chuyenDe = text_(i.chuyenDe, 200); if (!o.chuyenDe) fail('Vui lòng nhập tên chuyên đề.'); }
  if (isCreate || i.trangThai !== undefined) {
    o.trangThai = i.trangThai || CFG.STATUSES[0];
    if (!CFG.STATUSES.includes(o.trangThai)) fail('Trạng thái không hợp lệ.');
  }
  if (isCreate || i.uuTien !== undefined) {
    o.uuTien = i.uuTien || CFG.PRIORITIES[1];
    if (!CFG.PRIORITIES.includes(o.uuTien)) fail('Mức ưu tiên không hợp lệ.');
  }
  for (const k of ['ngayNhan', 'hanXuLy']) {
    if (isCreate || i[k] !== undefined) {
      const v = String(i[k] || '').trim();
      if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail('Ngày không hợp lệ.');
      o[k] = v;
    }
  }
  if (isCreate || i.ghiChu !== undefined) o.ghiChu = String(i.ghiChu == null ? '' : i.ghiChu).trim().slice(0, 2000);
  return o;
}
const checkDates = (r) => { if (r.ngayNhan && r.hanXuLy && r.hanXuLy < r.ngayNhan) fail('Hạn xử lý phải sau ngày nhận.'); };
function checkAssignee(username) {
  const u = q.userGet.get(String(username || '').toLowerCase());
  if (!u || !u.kichHoat) fail('Người phụ trách không hợp lệ hoặc đã bị khóa.');
  return u.username;
}
function nextId() {
  const r = q.metaGet.get('SEQ');
  const n = Number(r ? r.v : 0) + 1;
  q.metaSet.run('SEQ', String(n));
  return 'HS-' + String(n).padStart(4, '0');
}
const saveRec = (r) => db.prepare(`UPDATE records SET ${REC_COLS.slice(1).map((c) => c + '=?').join(',')} WHERE id=?`).run(...REC_COLS.slice(1).map((c) => r[c]), r.id);

/* ======================= API ======================= */
const API = {
  apiLogin(ctx, username, password) {
    username = String(username || '').trim().toLowerCase();
    const k1 = ctx.ip + '|' + username, k2 = ctx.ip;
    if (failCount(k1) >= CFG.MAX_FAILS || failCount(k2) >= CFG.MAX_FAILS_IP) fail('Tạm khóa do nhập sai nhiều lần. Thử lại sau ' + CFG.LOCK_MINUTES + ' phút.');
    const u = username ? q.userGet.get(username) : null;
    // luôn băm một lần để thời gian phản hồi không lộ tên đăng nhập có tồn tại hay không
    const calc = hashPw(String(password || ''), u ? u.salt : 'x'.repeat(32));
    const ok = !!u && !!u.kichHoat && safeEq(calc, u.hash);
    if (!ok) { failAdd(k1); failAdd(k2); log_(username || '?', 'Đăng nhập thất bại', '', ''); fail('Sai tên đăng nhập hoặc mật khẩu.'); }
    fails.delete(k1);
    db.prepare('UPDATE users SET dangNhapCuoi=? WHERE username=?').run(now_(), u.username);
    log_(u.username, 'Đăng nhập', '', '');
    return { token: newSession(u), mustChange: !!u.doiMatKhau };
  },
  apiLogout(ctx, token) { if (typeof token === 'string') q.sesDel.run(sha(token)); return true; },
  apiPing(ctx, token) { auth(token, { allowMustChange: true }); return true; },
  apiChangePassword(ctx, token, oldPw, newPw) {
    const me = auth(token, { allowMustChange: true });
    if (!safeEq(hashPw(String(oldPw || ''), me.salt), me.hash)) fail('Mật khẩu hiện tại không đúng.');
    checkPolicy(newPw);
    if (newPw === oldPw) fail('Mật khẩu mới phải khác mật khẩu cũ.');
    setPassword(me, newPw, false);
    log_(me.username, 'Đổi mật khẩu');
    return { token: newSession(q.userGet.get(me.username)) };
  },
  apiBootstrap(ctx, token) {
    const me = auth(token), admin = me.vaiTro === CFG.ADMIN;
    return {
      me: publicUser(me),
      records: admin ? q.recAll.all() : q.recMine.all(me.username),
      users: admin ? q.userAll.all().map(publicUser) : [publicUser(me)],
      statuses: CFG.STATUSES, priorities: CFG.PRIORITIES, idleMinutes: CFG.IDLE_MINUTES
    };
  },
  apiSaveRecord(ctx, token, input) {
    return tx(() => {
      const me = auth(token), admin = me.vaiTro === CFG.ADMIN, ts = stamp_();
      input = input || {};
      if (!input.id) {
        if (!admin) input.hoTen = me.hoTen; // thành viên chỉ tạo hồ sơ cho chính mình
        const data = cleanRecord(input, true);
        const owner = admin && input.phuTrach ? checkAssignee(input.phuTrach) : me.username;
        const rec = Object.assign({ id: '' }, data, { phuTrach: owner, taoLuc: ts, taoBoi: me.username, capNhatLuc: ts, capNhatBoi: me.username });
        if (!rec.ngayNhan) rec.ngayNhan = today_();
        checkDates(rec);
        rec.id = nextId();
        q.recInsert.run(...REC_COLS.map((c) => rec[c]));
        log_(me.username, 'Tạo hồ sơ', rec.id, 'Trạng thái: ' + rec.trangThai);
        return rec;
      }
      const cur = q.recGet.get(String(input.id));
      if (!cur) fail('Không tìm thấy hồ sơ (có thể đã bị xóa).');
      if (!admin && cur.phuTrach !== me.username) fail('Bạn không có quyền sửa hồ sơ này.');
      if (input.capNhatLuc && input.capNhatLuc !== cur.capNhatLuc) fail('Hồ sơ vừa được người khác cập nhật. Dữ liệu đã được tải lại, vui lòng kiểm tra rồi sửa tiếp.');
      if (!admin) delete input.hoTen; // thành viên không đổi tên người trong hồ sơ
      const next = Object.assign({}, cur, cleanRecord(input, false), { capNhatLuc: ts, capNhatBoi: me.username });
      if (admin && input.phuTrach) next.phuTrach = checkAssignee(input.phuTrach);
      checkDates(next);
      const changes = Object.keys(LABEL).filter((c) => cur[c] !== next[c]).map((c) => LABEL[c] + ': ' + (cur[c] || '—') + ' → ' + (next[c] || '—'));
      if (['hoTen', 'chuyenDe', 'ghiChu'].some((c) => cur[c] !== next[c])) changes.push('Sửa thông tin');
      saveRec(next);
      log_(me.username, 'Cập nhật hồ sơ', next.id, changes.join('; '));
      return next;
    });
  },
  apiBulkUpdate(ctx, token, items, changes) {
    return tx(() => {
      const me = auth(token), admin = me.vaiTro === CFG.ADMIN;
      items = Array.isArray(items) ? items.slice(0, 1000) : [];
      changes = changes || {};
      const ch = {};
      if (changes.trangThai !== undefined) {
        if (!CFG.STATUSES.includes(changes.trangThai)) fail('Trạng thái không hợp lệ.');
        ch.trangThai = changes.trangThai;
      }
      if (changes.phuTrach !== undefined) {
        if (!admin) fail('Chỉ quản lý được giao hồ sơ cho người khác.');
        ch.phuTrach = checkAssignee(changes.phuTrach);
      }
      if (!Object.keys(ch).length || !items.length) fail('Chưa chọn hồ sơ hoặc thay đổi.');
      const ts = stamp_(), updated = [], skipped = [];
      for (const it of items) {
        const cur = it && q.recGet.get(String(it.id));
        if (!cur) { skipped.push({ id: it && it.id, reason: 'không tồn tại' }); continue; }
        if (!admin && cur.phuTrach !== me.username) { skipped.push({ id: cur.id, reason: 'không có quyền' }); continue; }
        if (it.capNhatLuc && it.capNhatLuc !== cur.capNhatLuc) { skipped.push({ id: cur.id, reason: 'vừa được người khác sửa' }); continue; }
        const next = Object.assign({}, cur, ch, { capNhatLuc: ts, capNhatBoi: me.username });
        saveRec(next); updated.push(next);
      }
      if (updated.length) {
        const what = Object.keys(ch).map((c) => LABEL[c] + ' → ' + ch[c]).join('; ');
        log_(me.username, 'Cập nhật hàng loạt', updated.length + ' hồ sơ', (what + ' | ' + updated.map((r) => r.id).join(', ')).slice(0, 2000));
      }
      return { updated, skipped };
    });
  },
  apiDeleteRecord(ctx, token, id) {
    return tx(() => {
      const me = auth(token, { admin: true });
      if (!q.recGet.get(String(id))) fail('Không tìm thấy hồ sơ.');
      q.recDelete.run(String(id));
      log_(me.username, 'Xóa hồ sơ', String(id));
      return true;
    });
  },
  apiSaveUser(ctx, token, input) {
    return tx(() => {
      const me = auth(token, { admin: true });
      input = input || {};
      const username = String(input.username || '').trim().toLowerCase();
      if (!/^[a-z0-9._]{3,30}$/.test(username)) fail('Tên đăng nhập 3–30 ký tự, chỉ gồm chữ thường không dấu, số, dấu chấm hoặc gạch dưới.');
      const hoTen = text_(input.hoTen, 120);
      if (!hoTen) fail('Vui lòng nhập họ tên.');
      const vaiTro = input.vaiTro === CFG.ADMIN ? CFG.ADMIN : CFG.MEMBER;
      const chuyenDe = text_(input.chuyenDe, 300);
      const active = input.kichHoat !== false;
      const existing = q.userGet.get(username);
      if (input.isNew) {
        if (existing) fail('Tên đăng nhập đã tồn tại.');
        const pw = tempPassword_();
        insertUser({ username, hoTen, vaiTro, chuyenDe }, pw);
        log_(me.username, 'Tạo tài khoản', '', '@' + username + ' (' + vaiTro + ')');
        return { tempPassword: pw };
      }
      if (!existing) fail('Không tìm thấy tài khoản.');
      if (existing.username === me.username && (vaiTro !== CFG.ADMIN || !active)) fail('Bạn không thể tự hạ quyền hoặc tự khóa tài khoản của chính mình.');
      db.prepare('UPDATE users SET hoTen=?, vaiTro=?, chuyenDe=?, kichHoat=? WHERE username=?').run(hoTen, vaiTro, chuyenDe, active ? 1 : 0, username);
      if (!active) q.sesDelUser.run(username);
      log_(me.username, 'Sửa tài khoản', '', '@' + username + (active ? '' : ' (đã khóa)'));
      return { user: publicUser(q.userGet.get(username)) };
    });
  },
  apiResetPassword(ctx, token, username) {
    return tx(() => {
      const me = auth(token, { admin: true });
      const u = q.userGet.get(String(username || '').toLowerCase());
      if (!u) fail('Không tìm thấy tài khoản.');
      const pw = tempPassword_();
      setPassword(u, pw, true);
      for (const k of [...fails.keys()]) if (k.endsWith('|' + u.username)) fails.delete(k);
      log_(me.username, 'Đặt lại mật khẩu', '', '@' + u.username);
      return { tempPassword: pw };
    });
  },
  apiGetLog(ctx, token) { auth(token, { admin: true }); return q.logLast.all(); }
};

function runApi(fn, args, ctx) {
  try {
    return { ok: true, data: API[fn](ctx, ...args) };
  } catch (e) {
    if (e instanceof UserError) return { ok: false, error: e.message };
    if (e.message === 'AUTH') return { ok: false, auth: true, error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
    if (e.message === 'MUSTCHANGE') return { ok: false, mustChange: true, error: 'Bạn cần đổi mật khẩu trước khi tiếp tục.' };
    console.error(e);
    return { ok: false, error: 'Có lỗi phía máy chủ. Vui lòng thử lại sau ít phút.' };
  }
}

/* ======================= MÁY CHỦ HTTP ======================= */
const INDEX = path.join(__dirname, 'public', 'index.html');
const HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store'
};
function send(res, code, body, type) {
  res.writeHead(code, Object.assign({ 'Content-Type': type || 'application/json; charset=utf-8' }, HEADERS));
  res.end(body);
}
const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (req.method === 'GET' && (url === '/' || url === '/index.html')) return send(res, 200, fs.readFileSync(INDEX), 'text/html; charset=utf-8');
  if (req.method === 'GET' && url === '/healthz') return send(res, 200, '{"ok":true}');
  const m = req.method === 'POST' && url.match(/^\/api\/(\w+)$/);
  if (!m || !Object.prototype.hasOwnProperty.call(API, m[1])) return send(res, 404, '{"ok":false,"error":"Không tìm thấy."}');
  const chunks = []; let size = 0;
  req.on('data', (c) => { size += c.length; if (size > 1e6) { res.writeHead(413).end(); req.destroy(); } else chunks.push(c); });
  req.on('end', () => {
    let args;
    try { args = JSON.parse(Buffer.concat(chunks).toString('utf8') || '[]'); if (!Array.isArray(args)) throw 0; } catch (e) { return send(res, 400, '{"ok":false,"error":"Yêu cầu không hợp lệ."}'); }
    send(res, 200, JSON.stringify(runApi(m[1], args, { ip: req.socket.remoteAddress || '?' })));
  });
});

/* ======================= KHỞI ĐỘNG ======================= */
function ensureAdmin(force) {
  const admin = q.userAll.all().find((u) => u.vaiTro === CFG.ADMIN);
  const pw = tempPassword_();
  if (!admin) insertUser({ username: 'admin', hoTen: 'Quản trị viên', vaiTro: CFG.ADMIN }, pw);
  else if (force) setPassword(admin, pw, true);
  else return null;
  const name = admin ? admin.username : 'admin';
  console.log('\n===== TÀI KHOẢN QUẢN LÝ =====\nTên đăng nhập: ' + name + '\nMật khẩu tạm:  ' + pw + '\n(Bắt buộc đổi mật khẩu ở lần đăng nhập đầu tiên.)\n');
  return pw;
}

if (require.main === module) {
  if (process.argv.includes('--reset-admin')) { ensureAdmin(true); process.exit(0); }
  ensureAdmin(false);
  setInterval(() => q.sesPurge.run(Date.now() - (CFG.IDLE_MINUTES + 1) * 60000, Date.now() - CFG.SESSION_HOURS * 3600000), 600000).unref();
  server.listen(CFG.PORT, CFG.HOST, () => console.log('Theo dõi hồ sơ đang chạy tại http://localhost:' + CFG.PORT + '  (dữ liệu: ' + CFG.DB_PATH + ')'));
}
module.exports = { server, db, CFG };
