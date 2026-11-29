'use strict';
/**
 * Phân công chuyên đề – máy chủ Node.js + SQLite (không cần cài thư viện, cần Node >= 22.13).
 * Chạy:  node server.js
 * Tạo tài khoản lần đầu:  node server.js --khoi-tao      Quên mật khẩu quản trị:  node server.js --reset-admin
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const CFG = {
  PORT: Number(process.env.PORT || 3000),
  HOST: process.env.HOST || '0.0.0.0',
  DB_PATH: process.env.DB_PATH || path.join(__dirname, 'data', 'phancong.db'),
  TRUST_PROXY: process.env.TRUST_PROXY === '1', // tin X-Real-IP khi đứng sau reverse proxy (nginx) trên cùng máy
  TZ: 'Asia/Ho_Chi_Minh',
  ADMIN: 'quan_tri', GUEST: 'khach',
  ADMIN_USER: 'quantri', GUEST_USER: 'khach',
  ADMIN_SESSION_HOURS: 6,   // quản trị: tối đa 6 giờ mỗi phiên
  ADMIN_IDLE_MINUTES: 15,   // và tự đăng xuất sau 15 phút không thao tác
  GUEST_HOURS: 12,          // khách (không ghi nhớ)
  GUEST_REMEMBER_DAYS: 30,  // khách (có ghi nhớ)
  MAX_FAILS: 5,             // số lần sai mật khẩu (theo IP + tên đăng nhập) trước khi tạm khóa
  MAX_FAILS_IP: 30,         // tổng số lần sai từ một IP
  LOCK_MINUTES: 15,
  KEEP_BACKUPS: 10
};
const CV = { DT: 'Đội trưởng', DP: 'Đội phó', CB: 'Cán bộ' };

/* ======================= CƠ SỞ DỮ LIỆU ======================= */
fs.mkdirSync(path.dirname(CFG.DB_PATH), { recursive: true });
const db = new DatabaseSync(CFG.DB_PATH);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  username TEXT PRIMARY KEY, vaiTro TEXT NOT NULL CHECK (vaiTro IN ('quan_tri','khach')),
  salt TEXT NOT NULL, hash TEXT NOT NULL, doiMatKhau INTEGER NOT NULL DEFAULT 0, taoLuc TEXT NOT NULL, dangNhapCuoi TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS phong_ban (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ten TEXT NOT NULL UNIQUE, viet_tat TEXT NOT NULL DEFAULT '', thu_tu INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS doi (
  id INTEGER PRIMARY KEY AUTOINCREMENT, phong_ban_id INTEGER NOT NULL REFERENCES phong_ban(id) ON DELETE RESTRICT,
  ten TEXT NOT NULL UNIQUE, thu_tu INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS can_bo (
  id INTEGER PRIMARY KEY AUTOINCREMENT, doi_id INTEGER NOT NULL REFERENCES doi(id) ON DELETE RESTRICT,
  ho_ten TEXT NOT NULL, chuc_vu TEXT NOT NULL DEFAULT 'CB' CHECK (chuc_vu IN ('DT','DP','CB')), thu_tu INTEGER NOT NULL DEFAULT 0,
  UNIQUE (doi_id, ho_ten)
);
CREATE TABLE IF NOT EXISTS chuyen_de (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ma TEXT NOT NULL UNIQUE, ten TEXT NOT NULL, linh_vuc TEXT NOT NULL DEFAULT '', ghi_chu TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS chuyen_de_doi (
  chuyen_de_id INTEGER NOT NULL REFERENCES chuyen_de(id) ON DELETE CASCADE, doi_id INTEGER NOT NULL REFERENCES doi(id) ON DELETE RESTRICT,
  chu_quan INTEGER NOT NULL DEFAULT 0, thu_tu INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (chuyen_de_id, doi_id)
);
CREATE TABLE IF NOT EXISTS phan_cong (
  chuyen_de_id INTEGER NOT NULL REFERENCES chuyen_de(id) ON DELETE CASCADE, can_bo_id INTEGER NOT NULL REFERENCES can_bo(id) ON DELETE CASCADE,
  vai_tro TEXT NOT NULL CHECK (vai_tro IN ('chu_tri','phoi_hop')), PRIMARY KEY (chuyen_de_id, can_bo_id)
);
CREATE INDEX IF NOT EXISTS idx_pc_cb ON phan_cong(can_bo_id);
CREATE INDEX IF NOT EXISTS idx_cdd_doi ON chuyen_de_doi(doi_id);
CREATE TABLE IF NOT EXISTS log (
  n INTEGER PRIMARY KEY AUTOINCREMENT, t TEXT NOT NULL, u TEXT NOT NULL, a TEXT NOT NULL, d TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS sessions (
  th TEXT PRIMARY KEY, username TEXT NOT NULL, h TEXT NOT NULL, created INTEGER NOT NULL, last INTEGER NOT NULL, ghiNho INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
`);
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
function tx(fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const r = fn(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; }
}

/* ======================= TIỆN ÍCH ======================= */
class UserError extends Error {}
class StaleError extends UserError {}
const fail = (m) => { throw new UserError(m); };
const dtf = new Intl.DateTimeFormat('sv-SE', { timeZone: CFG.TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
const now_ = () => dtf.format(new Date());
const text_ = (v, max) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
const log_ = (u, a, d) => { try { q.logInsert.run(now_(), u, a, String(d || '').slice(0, 2000)); } catch (e) { console.error(e); } };
const randStr = (len, chars) => Array.from({ length: len }, () => chars[crypto.randomInt(chars.length)]).join('');
const tempPassword_ = () => randStr(6, 'abcdefghjkmnpqrstuvwxyz') + randStr(4, '23456789');
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const safeEq = (a, b) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase().replace(/\s+/g, ' ').trim();
function lev(a, b) {
  const m = a.length, n = b.length; if (!m) return n; if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}
function suggest(name, candidates) {
  const n = norm(name); let best = null, bd = 99;
  for (const c of candidates) { const d = lev(n, norm(c)); if (d < bd) { bd = d; best = c; } }
  return best && bd <= Math.max(2, Math.floor(n.length * 0.25)) ? best : null;
}
const uniq = (fn, msg) => { try { return fn(); } catch (e) { if (/UNIQUE/i.test(String(e.message))) fail(msg); throw e; } };

function insertUser(username, vaiTro, pw, mustChange) {
  const salt = crypto.randomBytes(16).toString('hex');
  q.userInsert.run(username, vaiTro, salt, hashPw(pw, salt), mustChange ? 1 : 0, now_());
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
const curVer = () => Number((q.metaGet.get('ver') || { v: 0 }).v);
const bump = () => { q.metaSet.run('ver', String(curVer() + 1)); return curVer(); };
function checkVer(ver) {
  if (Number(ver) !== curVer()) throw new StaleError('Dữ liệu vừa được thay đổi ở nơi khác. Trang đã tải lại dữ liệu mới, vui lòng kiểm tra rồi làm lại.');
}

/* ======================= PHIÊN & ĐĂNG NHẬP ======================= */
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
function auth(token, opts) {
  opts = opts || {};
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new Error('AUTH');
  const th = sha(token), s = q.sesGet.get(th), t = Date.now();
  const u = s && q.userGet.get(s.username);
  if (!u || u.hash.slice(0, 16) !== s.h) { if (s) q.sesDel.run(th); throw new Error('AUTH'); }
  const lim = limits(u, s);
  if (t - s.last > lim.idle || t - s.created > lim.life) { q.sesDel.run(th); throw new Error('AUTH'); }
  q.sesTouch.run(t, th);
  if (u.doiMatKhau && !opts.allowMustChange) throw new Error('MUSTCHANGE');
  if (opts.admin && u.vaiTro !== CFG.ADMIN) fail('Bạn không có quyền thực hiện thao tác này.');
  return u;
}
const fails = new Map(); // khóa -> { n, until }
function failCount(k) { const f = fails.get(k); if (!f) return 0; if (Date.now() > f.until) { fails.delete(k); return 0; } return f.n; }
function failAdd(k) { fails.set(k, { n: failCount(k) + 1, until: Date.now() + CFG.LOCK_MINUTES * 60000 }); }

/* ======================= DỮ LIỆU ======================= */
function snapshot() {
  const pb = db.prepare('SELECT id, ten, viet_tat AS vt FROM phong_ban ORDER BY thu_tu, id').all();
  const doi = db.prepare('SELECT id, phong_ban_id AS pb, ten FROM doi ORDER BY thu_tu, id').all();
  const cb = db.prepare('SELECT id, doi_id AS doi, ho_ten AS ten, chuc_vu AS cv FROM can_bo ORDER BY thu_tu, id').all();
  const cd = db.prepare('SELECT id, ma, ten, linh_vuc AS lv, ghi_chu AS mota FROM chuyen_de ORDER BY ma, id').all();
  const byId = new Map(cd.map((c) => [c.id, Object.assign({}, c, { dois: [], pc: [] })]));
  for (const r of db.prepare('SELECT chuyen_de_id AS c, doi_id AS d FROM chuyen_de_doi ORDER BY chuyen_de_id, chu_quan DESC, thu_tu').all()) byId.get(r.c).dois.push(r.d);
  for (const r of db.prepare('SELECT chuyen_de_id AS c, can_bo_id AS b, vai_tro AS v FROM phan_cong ORDER BY chuyen_de_id, vai_tro, rowid').all()) byId.get(r.c).pc.push({ cb: r.b, vt: r.v === 'chu_tri' ? 'c' : 'p' });
  return { pb: pb.map((x) => Object.assign({}, x)), doi: doi.map((x) => Object.assign({}, x)), cb: cb.map((x) => Object.assign({}, x)), cd: [...byId.values()] };
}
const one = (sql, ...a) => db.prepare(sql).get(...a);
const cnt = (sql, ...a) => Number(one(sql, ...a).n);

/* ======================= NHẬP TỪ EXCEL ======================= */
function parseChucVu(s) {
  const n = norm(s);
  if (!n || n === 'can bo' || n === 'cb') return 'CB';
  if (n.includes('pho') || n === 'dp') return 'DP';
  if (n.includes('truong') || n === 'dt') return 'DT';
  return null;
}
function parseVaiTro(s) {
  const n = norm(s);
  if (n.startsWith('chu tri') || n === 'ct') return 'chu_tri';
  if (n.startsWith('phoi hop') || n === 'ph') return 'phoi_hop';
  return null;
}
function parseImport(d) {
  d = d || {};
  const errors = [], warnings = [];
  const err = (sheet, row, msg) => { if (errors.length < 300) errors.push({ sheet, row, msg }); };
  const warn = (sheet, row, msg) => { if (warnings.length < 300) warnings.push({ sheet, row, msg }); };
  const rows = (key) => (Array.isArray(d[key]) ? d[key].slice(1, 5001) : [])
    .map((r, i) => ({ r: i + 2, c: (Array.isArray(r) ? r : []).slice(0, 8).map((x) => text_(x, 600)) }))
    .filter((x) => x.c.some(Boolean));

  const pbs = new Map(), dois = new Map(); // theo tên đã chuẩn hóa
  for (const { r, c } of rows('coCau')) {
    const [tenP, vt, tenD] = c;
    if (!tenP) { err('Cơ cấu', r, 'Thiếu tên phòng.'); continue; }
    let p = pbs.get(norm(tenP));
    if (!p) { p = { ten: tenP, vt: vt || '', dois: [] }; pbs.set(norm(tenP), p); } else if (!p.vt && vt) p.vt = vt;
    if (!tenD) continue;
    const key = norm(tenD), ex = dois.get(key);
    if (ex) { err('Cơ cấu', r, 'Đội "' + tenD + '" bị trùng' + (ex.phong !== p ? ' (đã có trong ' + ex.phong.ten + '). Tên đội không được trùng giữa các phòng, vui lòng đặt tên khác nhau.' : '.')); continue; }
    const o = { ten: tenD, phong: p, cbs: new Map(), r }; dois.set(key, o); p.dois.push(o);
  }
  if (!pbs.size) err('Cơ cấu', 1, 'Trang tính "Cơ cấu" chưa có dữ liệu.');
  const doiNames = [...dois.values()].map((x) => x.ten);
  const findDoi = (sheet, r, name) => {
    const o = dois.get(norm(name));
    if (!o) { const s = suggest(name, doiNames); err(sheet, r, 'Không có đội "' + name + '" trong trang tính Cơ cấu.' + (s ? ' Có phải "' + s + '"?' : '')); }
    return o;
  };

  const cbList = [];
  for (const { r, c } of rows('canBo')) {
    const [ten, cvS, tenD] = c;
    if (!ten) { err('Cán bộ', r, 'Thiếu họ tên.'); continue; }
    if (!tenD) { err('Cán bộ', r, 'Thiếu đội của "' + ten + '".'); continue; }
    const cv = parseChucVu(cvS);
    if (!cv) { err('Cán bộ', r, 'Chức vụ "' + cvS + '" không hợp lệ (dùng: Đội trưởng, Đội phó hoặc Cán bộ).'); continue; }
    const o = findDoi('Cán bộ', r, tenD); if (!o) continue;
    const key = norm(ten);
    if (o.cbs.has(key)) { err('Cán bộ', r, '"' + ten + '" bị trùng trong ' + o.ten + '.'); continue; }
    const x = { ten, cv, doi: o }; o.cbs.set(key, x); cbList.push(x);
  }

  const cds = new Map();
  for (const { r, c } of rows('chuyenDe')) {
    const [ma, ten, lv, dsD, gc] = c;
    if (!ma) { err('Chuyên đề', r, 'Thiếu mã chuyên đề.'); continue; }
    if (!ten) { err('Chuyên đề', r, 'Thiếu tên chuyên đề (mã ' + ma + ').'); continue; }
    const key = norm(ma);
    if (cds.has(key)) { err('Chuyên đề', r, 'Mã "' + ma + '" bị trùng.'); continue; }
    const names = String(dsD || '').split(/[;\n]/).map((s) => text_(s, 200)).filter(Boolean);
    if (!names.length) { err('Chuyên đề', r, 'Chuyên đề ' + ma + ' chưa có đội phụ trách.'); continue; }
    const ds = [];
    for (const nm of names) { const o = findDoi('Chuyên đề', r, nm); if (o && !ds.includes(o)) ds.push(o); }
    if (ds.length !== new Set(names.map(norm)).size) continue; // đã báo lỗi ở trên
    cds.set(key, { ma, ten, lv, gc, dois: ds, pc: new Map(), r });
  }

  let nPc = 0;
  for (const { r, c } of rows('phanCong')) {
    const [ma, ten, tenD, vtS] = c;
    if (!ma && !ten) continue;
    const cd = cds.get(norm(ma));
    if (!cd) { const s = suggest(ma, [...cds.values()].map((x) => x.ma)); err('Phân công', r, 'Không có chuyên đề mã "' + ma + '".' + (s ? ' Có phải "' + s + '"?' : '')); continue; }
    if (!ten) { warn('Phân công', r, 'Chuyên đề ' + cd.ma + ' có dòng chưa ghi họ tên cán bộ.'); continue; }
    const vt = parseVaiTro(vtS);
    if (!vt) { err('Phân công', r, 'Vai trò "' + vtS + '" không hợp lệ (dùng: Chủ trì hoặc Phối hợp).'); continue; }
    let cands = cbList.filter((x) => norm(x.ten) === norm(ten));
    if (tenD) {
      const o = findDoi('Phân công', r, tenD); if (!o) continue;
      cands = cands.filter((x) => x.doi === o);
    }
    if (!cands.length) { const s = suggest(ten, cbList.map((x) => x.ten)); err('Phân công', r, 'Không có cán bộ "' + ten + '"' + (tenD ? ' trong ' + tenD : '') + '.' + (s ? ' Có phải "' + s + '"?' : '')); continue; }
    if (cands.length > 1) { err('Phân công', r, 'Có ' + cands.length + ' cán bộ tên "' + ten + '". Vui lòng ghi thêm cột Đội.'); continue; }
    if (cd.pc.has(cands[0])) { err('Phân công', r, '"' + ten + '" bị phân công trùng cho chuyên đề ' + cd.ma + '.'); continue; }
    cd.pc.set(cands[0], vt); nPc++;
  }

  for (const cd of cds.values()) {
    if (!cd.pc.size) warn('Chuyên đề', cd.r, cd.ma + ' chưa có cán bộ phụ trách.');
    else if (![...cd.pc.values()].includes('chu_tri')) warn('Chuyên đề', cd.r, cd.ma + ' chưa có cán bộ chủ trì.');
  }
  for (const o of dois.values()) if (!o.cbs.size) warn('Cơ cấu', o.r, o.ten + ' chưa có cán bộ.');
  for (const p of pbs.values()) if (!p.dois.length) warn('Cơ cấu', 1, p.ten + ' chưa có đội.');

  return {
    errors, warnings, model: { pbs: [...pbs.values()], cds: [...cds.values()] },
    stats: { phong: pbs.size, doi: dois.size, canBo: cbList.length, chuyenDe: cds.size, phanCong: nPc }
  };
}
function backupDir() { const d = path.join(path.dirname(CFG.DB_PATH), 'backup'); fs.mkdirSync(d, { recursive: true }); return d; }
function backupTo(file) { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); db.exec("VACUUM INTO '" + file.replace(/'/g, "''") + "'"); }
function pruneBackups() {
  const d = backupDir();
  const fs_ = fs.readdirSync(d).filter((f) => /^truoc-nhap-.*\.db$/.test(f)).sort();
  for (const f of fs_.slice(0, Math.max(0, fs_.length - CFG.KEEP_BACKUPS))) fs.rmSync(path.join(d, f), { force: true });
}

/* ======================= API ======================= */
const A = { admin: true };
const API = {
  apiLogin(ctx, username, password, ghiNho) {
    username = String(username || '').trim().toLowerCase();
    const k1 = ctx.ip + '|' + username, k2 = ctx.ip;
    if (failCount(k1) >= CFG.MAX_FAILS || failCount(k2) >= CFG.MAX_FAILS_IP) fail('Tài khoản tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau ' + CFG.LOCK_MINUTES + ' phút.');
    const u = username ? q.userGet.get(username) : null;
    // luôn băm một lần để thời gian phản hồi không lộ tên đăng nhập có tồn tại hay không
    const calc = hashPw(String(password || ''), u ? u.salt : 'x'.repeat(32));
    if (!u || !safeEq(calc, u.hash)) { failAdd(k1); failAdd(k2); log_(username || '?', 'Đăng nhập thất bại', ''); fail('Sai tên đăng nhập hoặc mật khẩu.'); }
    fails.delete(k1);
    db.prepare('UPDATE users SET dangNhapCuoi=? WHERE username=?').run(now_(), u.username);
    log_(u.username, 'Đăng nhập', '');
    return { token: newSession(u, !!ghiNho), mustChange: !!u.doiMatKhau, vaiTro: u.vaiTro, username: u.username };
  },
  apiLogout(ctx, token) { if (typeof token === 'string') q.sesDel.run(sha(token)); return true; },
  apiPing(ctx, token) { auth(token, { allowMustChange: true }); return true; },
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
    const me = auth(token, A);
    checkPolicy(newPw);
    const g = q.userGet.get(CFG.GUEST_USER);
    if (!g) fail('Chưa có tài khoản tra cứu.');
    setPassword(g, String(newPw), false);
    log_(me.username, 'Đổi mật khẩu tài khoản tra cứu', 'Mọi phiên của tài khoản tra cứu bị đăng xuất');
    return true;
  },
  apiTaiDuLieu(ctx, token) {
    const me = auth(token);
    return Object.assign({ me: { username: me.username, vaiTro: me.vaiTro }, ver: curVer() }, snapshot());
  },

  /* ---- phòng ban ---- */
  apiLuuPhong(ctx, token, ver, input) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver); input = input || {};
      const ten = text_(input.ten, 120); if (!ten) fail('Vui lòng nhập tên phòng.');
      const vt = text_(input.vt, 20) || ten.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 6);
      let id = Number(input.id);
      if (id) {
        if (!one('SELECT id FROM phong_ban WHERE id=?', id)) fail('Không tìm thấy phòng.');
        uniq(() => db.prepare('UPDATE phong_ban SET ten=?, viet_tat=? WHERE id=?').run(ten, vt, id), 'Đã có phòng tên "' + ten + '".');
        log_(me.username, 'Sửa phòng', ten);
      } else {
        const n = cnt('SELECT COUNT(*) n FROM phong_ban');
        id = Number(uniq(() => db.prepare('INSERT INTO phong_ban (ten, viet_tat, thu_tu) VALUES (?,?,?)').run(ten, vt, n + 1).lastInsertRowid, 'Đã có phòng tên "' + ten + '".'));
        log_(me.username, 'Thêm phòng', ten);
      }
      return { id, ver: bump() };
    });
  },
  apiXoaPhong(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver);
      const p = one('SELECT * FROM phong_ban WHERE id=?', Number(id)); if (!p) fail('Không tìm thấy phòng.');
      const n = cnt('SELECT COUNT(*) n FROM doi WHERE phong_ban_id=?', p.id);
      if (n) fail('Không xóa được: ' + p.ten + ' còn ' + n + ' đội. Vui lòng chuyển hoặc xóa các đội trước.');
      db.prepare('DELETE FROM phong_ban WHERE id=?').run(p.id);
      log_(me.username, 'Xóa phòng', p.ten);
      return { ver: bump() };
    });
  },

  /* ---- đội ---- */
  apiLuuDoi(ctx, token, ver, input) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver); input = input || {};
      const ten = text_(input.ten, 120); if (!ten) fail('Vui lòng nhập tên đội.');
      const pb = Number(input.pb); if (!one('SELECT id FROM phong_ban WHERE id=?', pb)) fail('Phòng không hợp lệ.');
      let id = Number(input.id);
      if (id) {
        if (!one('SELECT id FROM doi WHERE id=?', id)) fail('Không tìm thấy đội.');
        uniq(() => db.prepare('UPDATE doi SET ten=?, phong_ban_id=? WHERE id=?').run(ten, pb, id), 'Đã có đội tên "' + ten + '".');
        log_(me.username, 'Sửa đội', ten);
      } else {
        const n = cnt('SELECT COUNT(*) n FROM doi WHERE phong_ban_id=?', pb);
        id = Number(uniq(() => db.prepare('INSERT INTO doi (phong_ban_id, ten, thu_tu) VALUES (?,?,?)').run(pb, ten, n + 1).lastInsertRowid, 'Đã có đội tên "' + ten + '".'));
        log_(me.username, 'Thêm đội', ten);
      }
      return { id, ver: bump() };
    });
  },
  apiXoaDoi(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver);
      const d = one('SELECT * FROM doi WHERE id=?', Number(id)); if (!d) fail('Không tìm thấy đội.');
      const nc = cnt('SELECT COUNT(*) n FROM can_bo WHERE doi_id=?', d.id), nd = cnt('SELECT COUNT(*) n FROM chuyen_de_doi WHERE doi_id=?', d.id);
      if (nc || nd) fail('Không xóa được: ' + d.ten + ' còn ' + nc + ' cán bộ và ' + nd + ' chuyên đề. Vui lòng chuyển hoặc xóa trước.');
      db.prepare('DELETE FROM doi WHERE id=?').run(d.id);
      log_(me.username, 'Xóa đội', d.ten);
      return { ver: bump() };
    });
  },

  /* ---- cán bộ ---- */
  apiLuuCanBo(ctx, token, ver, input, cheDo) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver); input = input || {};
      const ten = text_(input.ten, 120); if (!ten) fail('Vui lòng nhập họ tên.');
      if (!CV[input.cv]) fail('Chức vụ không hợp lệ.');
      const doi = one('SELECT * FROM doi WHERE id=?', Number(input.doi)); if (!doi) fail('Đội không hợp lệ.');
      let id = Number(input.id);
      const dup = 'Đội ' + doi.ten + ' đã có cán bộ tên "' + ten + '".';
      if (id) {
        const cur = one('SELECT * FROM can_bo WHERE id=?', id); if (!cur) fail('Không tìm thấy cán bộ.');
        uniq(() => db.prepare('UPDATE can_bo SET ho_ten=?, chuc_vu=?, doi_id=? WHERE id=?').run(ten, input.cv, doi.id, id), dup);
        if (cur.doi_id !== doi.id) {
          if (cheDo === 'go') db.prepare('DELETE FROM phan_cong WHERE can_bo_id=?').run(id);
          log_(me.username, 'Chuyển cán bộ', ten + ': ' + one('SELECT ten FROM doi WHERE id=?', cur.doi_id).ten + ' → ' + doi.ten + (cheDo === 'go' ? ' (gỡ phân công)' : ''));
        } else log_(me.username, 'Sửa cán bộ', ten);
      } else {
        const n = cnt('SELECT COUNT(*) n FROM can_bo WHERE doi_id=?', doi.id);
        id = Number(uniq(() => db.prepare('INSERT INTO can_bo (doi_id, ho_ten, chuc_vu, thu_tu) VALUES (?,?,?,?)').run(doi.id, ten, input.cv, n + 1).lastInsertRowid, dup));
        log_(me.username, 'Thêm cán bộ', ten + ' (' + doi.ten + ')');
      }
      return { id, ver: bump() };
    });
  },
  apiXoaCanBo(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver);
      const c = one('SELECT * FROM can_bo WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy cán bộ.');
      const n = cnt('SELECT COUNT(*) n FROM phan_cong WHERE can_bo_id=?', c.id);
      db.prepare('DELETE FROM can_bo WHERE id=?').run(c.id);
      log_(me.username, 'Xóa cán bộ', c.ho_ten + (n ? ' (gỡ khỏi ' + n + ' chuyên đề)' : ''));
      return { ver: bump() };
    });
  },

  /* ---- chuyên đề ---- */
  apiLuuChuyenDe(ctx, token, ver, input) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver); input = input || {};
      const ma = text_(input.ma, 30), ten = text_(input.ten, 300);
      if (!ma) fail('Vui lòng nhập mã chuyên đề.');
      if (!ten) fail('Vui lòng nhập tên chuyên đề.');
      const lv = text_(input.lv, 100), mota = String(input.mota == null ? '' : input.mota).trim().slice(0, 2000);
      const dois = [...new Set((Array.isArray(input.dois) ? input.dois : []).map(Number))];
      if (!dois.length) fail('Vui lòng chọn đội chủ trì cho chuyên đề.');
      for (const d of dois) if (!one('SELECT id FROM doi WHERE id=?', d)) fail('Có đội không hợp lệ.');
      const pcs = Array.isArray(input.pc) ? input.pc : [], seen = new Set();
      for (const p of pcs) {
        const b = Number(p && p.cb);
        if (!one('SELECT id FROM can_bo WHERE id=?', b)) fail('Có cán bộ không hợp lệ.');
        if (seen.has(b)) fail('Một cán bộ không thể được phân công hai lần trong cùng một chuyên đề.');
        if (p.vt !== 'c' && p.vt !== 'p') fail('Vai trò không hợp lệ.');
        seen.add(b);
      }
      let id = Number(input.id);
      const dup = 'Mã "' + ma + '" đã được dùng cho chuyên đề khác.';
      if (id) {
        if (!one('SELECT id FROM chuyen_de WHERE id=?', id)) fail('Không tìm thấy chuyên đề.');
        uniq(() => db.prepare('UPDATE chuyen_de SET ma=?, ten=?, linh_vuc=?, ghi_chu=? WHERE id=?').run(ma, ten, lv, mota, id), dup);
        db.prepare('DELETE FROM chuyen_de_doi WHERE chuyen_de_id=?').run(id);
        db.prepare('DELETE FROM phan_cong WHERE chuyen_de_id=?').run(id);
      } else {
        id = Number(uniq(() => db.prepare('INSERT INTO chuyen_de (ma, ten, linh_vuc, ghi_chu) VALUES (?,?,?,?)').run(ma, ten, lv, mota).lastInsertRowid, dup));
      }
      dois.forEach((d, i) => db.prepare('INSERT INTO chuyen_de_doi (chuyen_de_id, doi_id, chu_quan, thu_tu) VALUES (?,?,?,?)').run(id, d, i === 0 ? 1 : 0, i));
      for (const p of pcs) db.prepare('INSERT INTO phan_cong (chuyen_de_id, can_bo_id, vai_tro) VALUES (?,?,?)').run(id, Number(p.cb), p.vt === 'c' ? 'chu_tri' : 'phoi_hop');
      log_(me.username, input.id ? 'Sửa chuyên đề' : 'Thêm chuyên đề', ma + ': ' + ten + ' (' + pcs.length + ' cán bộ)');
      return { id, ver: bump() };
    });
  },
  apiXoaChuyenDe(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver);
      const c = one('SELECT * FROM chuyen_de WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy chuyên đề.');
      db.prepare('DELETE FROM chuyen_de WHERE id=?').run(c.id);
      log_(me.username, 'Xóa chuyên đề', c.ma + ': ' + c.ten);
      return { ver: bump() };
    });
  },

  /* ---- nhập Excel, nhật ký, sao lưu ---- */
  apiKiemTraNhap(ctx, token, data) {
    auth(token, A);
    const r = parseImport(data);
    return { errors: r.errors, warnings: r.warnings, stats: r.stats };
  },
  apiGhiNhap(ctx, token, data) {
    const me = auth(token, A);
    const r = parseImport(data);
    if (r.errors.length) fail('File còn ' + r.errors.length + ' lỗi, chưa thể ghi. Vui lòng sửa file rồi kiểm tra lại.');
    const file = path.join(backupDir(), 'truoc-nhap-' + now_().replace(/[^0-9]/g, '') + '.db');
    if (!fs.existsSync(file)) backupTo(file);
    pruneBackups();
    return tx(() => {
      for (const t of ['phan_cong', 'chuyen_de_doi', 'chuyen_de', 'can_bo', 'doi', 'phong_ban']) db.exec('DELETE FROM ' + t);
      const ids = new Map(); let pt = 0;
      const insPb = db.prepare('INSERT INTO phong_ban (ten, viet_tat, thu_tu) VALUES (?,?,?)');
      const insDoi = db.prepare('INSERT INTO doi (phong_ban_id, ten, thu_tu) VALUES (?,?,?)');
      const insCb = db.prepare('INSERT INTO can_bo (doi_id, ho_ten, chuc_vu, thu_tu) VALUES (?,?,?,?)');
      for (const p of r.model.pbs) {
        const pid = Number(insPb.run(p.ten, p.vt || p.ten.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 6), ++pt).lastInsertRowid);
        let dt = 0;
        for (const o of p.dois) {
          const did = Number(insDoi.run(pid, o.ten, ++dt).lastInsertRowid); ids.set(o, did);
          let ct = 0; for (const c of o.cbs.values()) ids.set(c, Number(insCb.run(did, c.ten, c.cv, ++ct).lastInsertRowid));
        }
      }
      const insCd = db.prepare('INSERT INTO chuyen_de (ma, ten, linh_vuc, ghi_chu) VALUES (?,?,?,?)');
      const insCdd = db.prepare('INSERT INTO chuyen_de_doi (chuyen_de_id, doi_id, chu_quan, thu_tu) VALUES (?,?,?,?)');
      const insPc = db.prepare('INSERT INTO phan_cong (chuyen_de_id, can_bo_id, vai_tro) VALUES (?,?,?)');
      for (const c of r.model.cds) {
        const cid = Number(insCd.run(c.ma, c.ten, c.lv || '', c.gc || '').lastInsertRowid);
        c.dois.forEach((o, i) => insCdd.run(cid, ids.get(o), i === 0 ? 1 : 0, i));
        for (const [cbx, vt] of c.pc) insPc.run(cid, ids.get(cbx), vt);
      }
      const s = r.stats;
      log_(me.username, 'Nhập dữ liệu từ Excel', s.phong + ' phòng, ' + s.doi + ' đội, ' + s.canBo + ' cán bộ, ' + s.chuyenDe + ' chuyên đề, ' + s.phanCong + ' phân công');
      return { stats: s, warnings: r.warnings, ver: bump() };
    });
  },
  apiNhatKy(ctx, token) { auth(token, A); return q.logLast.all().map((x) => Object.assign({}, x)); },
  apiSaoLuu(ctx, token) {
    const me = auth(token, A);
    const file = path.join(backupDir(), 'tai-ve-' + crypto.randomBytes(6).toString('hex') + '.db');
    try { backupTo(file); return { ten: 'phancong-' + now_().slice(0, 10) + '.db', b64: fs.readFileSync(file).toString('base64') }; }
    finally { fs.rmSync(file, { force: true }); log_(me.username, 'Tải bản sao lưu', ''); }
  }
};

function runApi(fn, args, ctx) {
  try {
    return { ok: true, data: API[fn](ctx, ...args) };
  } catch (e) {
    if (e instanceof StaleError) return { ok: false, stale: true, error: e.message };
    if (e instanceof UserError) return { ok: false, error: e.message };
    if (e.message === 'AUTH') return { ok: false, auth: true, error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
    if (e.message === 'MUSTCHANGE') return { ok: false, mustChange: true, error: 'Bạn cần đổi mật khẩu trước khi tiếp tục.' };
    console.error(e);
    return { ok: false, error: 'Có lỗi phía máy chủ. Vui lòng thử lại sau ít phút.' };
  }
}

/* ======================= MÁY CHỦ HTTP ======================= */
const PUB = path.join(__dirname, 'public');
const HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
function send(res, code, body, type, extra) {
  res.writeHead(code, Object.assign({ 'Content-Type': type || 'application/json; charset=utf-8' }, HEADERS, extra));
  res.end(body);
}
function clientIp(req) {
  const peer = req.socket.remoteAddress || '?';
  const loop = peer === '127.0.0.1' || peer === '::1' || peer === '::ffff:127.0.0.1';
  const real = req.headers['x-real-ip'];
  return CFG.TRUST_PROXY && loop && typeof real === 'string' && real.trim() ? real.trim().slice(0, 64) : peer;
}
const server = http.createServer((req, res) => {
  const url = (req.url || '/').split('?')[0];
  if (req.method === 'GET' && (url === '/' || url === '/index.html')) return send(res, 200, fs.readFileSync(path.join(PUB, 'index.html')), 'text/html; charset=utf-8');
  if (req.method === 'GET' && url === '/healthz') return send(res, 200, '{"ok":true}');
  if (req.method === 'GET' && url === '/vendor/xlsx.full.min.js') return send(res, 200, fs.readFileSync(path.join(PUB, 'vendor', 'xlsx.full.min.js')), 'application/javascript; charset=utf-8', { 'Cache-Control': 'public, max-age=86400' });
  const m = req.method === 'POST' && url.match(/^\/api\/(\w+)$/);
  if (!m || !Object.prototype.hasOwnProperty.call(API, m[1])) return send(res, 404, '{"ok":false,"error":"Không tìm thấy."}');
  const chunks = []; let size = 0;
  req.on('data', (c) => { size += c.length; if (size > 5e6) { res.writeHead(413).end(); req.destroy(); } else chunks.push(c); });
  req.on('end', () => {
    let args;
    try { args = JSON.parse(Buffer.concat(chunks).toString('utf8') || '[]'); if (!Array.isArray(args)) throw 0; } catch (e) { return send(res, 400, '{"ok":false,"error":"Yêu cầu không hợp lệ."}'); }
    send(res, 200, JSON.stringify(runApi(m[1], args, { ip: clientIp(req) })));
  });
});

/* ======================= KHỞI ĐỘNG ======================= */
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

if (require.main === module) {
  if (process.argv.includes('--reset-admin')) { ensureUsers(true); process.exit(0); }
  ensureUsers(false);
  if (process.argv.includes('--khoi-tao')) process.exit(0);
  setInterval(() => q.sesPurge.run(Date.now() - CFG.GUEST_REMEMBER_DAYS * 86400000, Date.now() - CFG.GUEST_REMEMBER_DAYS * 86400000), 600000).unref();
  server.listen(CFG.PORT, CFG.HOST, () => console.log('Phân công chuyên đề đang chạy tại http://localhost:' + CFG.PORT + '  (dữ liệu: ' + CFG.DB_PATH + ')'));
}
module.exports = { server, db, CFG, API, runApi, ensureUsers, parseImport };
