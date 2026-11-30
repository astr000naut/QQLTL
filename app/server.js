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
const DANG = 'dang_cong_tac', DI = 'da_chuyen_di'; // trạng thái cán bộ
// Cán bộ đang công tác luôn thuộc một đội; cán bộ đã chuyển khỏi đơn vị không thuộc đội nào (đội cũ lưu ở quá trình công tác).
const CAN_BO_DDL = (name) => `CREATE TABLE ${name} (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ma_cb TEXT NOT NULL UNIQUE COLLATE NOCASE,
  doi_id INTEGER REFERENCES doi(id) ON DELETE RESTRICT,
  ho_ten TEXT NOT NULL, chuc_vu TEXT NOT NULL DEFAULT 'CB' CHECK (chuc_vu IN ('DT','DP','CB')),
  trang_thai TEXT NOT NULL DEFAULT '${DANG}' CHECK (trang_thai IN ('${DANG}','${DI}')),
  thu_tu INTEGER NOT NULL DEFAULT 0,
  CHECK ((trang_thai = '${DANG}') = (doi_id IS NOT NULL))
)`;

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
${CAN_BO_DDL('IF NOT EXISTS can_bo')};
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
CREATE TABLE IF NOT EXISTS qua_trinh_cong_tac (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  can_bo_id INTEGER NOT NULL REFERENCES can_bo(id) ON DELETE CASCADE,
  ngay TEXT,  -- ngày hiệu lực YYYY-MM-DD; NULL với dòng 'khoi_tao' (không rõ ngày)
  loai TEXT NOT NULL CHECK (loai IN ('khoi_tao','tiep_nhan','dieu_chuyen','chuc_vu','chuyen_di')),
  tu_doi_id INTEGER REFERENCES doi(id) ON DELETE SET NULL, tu_doi TEXT NOT NULL DEFAULT '', tu_phong TEXT NOT NULL DEFAULT '', tu_chuc_vu TEXT NOT NULL DEFAULT '',
  den_doi_id INTEGER REFERENCES doi(id) ON DELETE SET NULL, den_doi TEXT NOT NULL DEFAULT '', den_phong TEXT NOT NULL DEFAULT '', den_chuc_vu TEXT NOT NULL DEFAULT '',
  so_quyet_dinh TEXT NOT NULL DEFAULT '', ly_do TEXT NOT NULL DEFAULT '', ghi_chu TEXT NOT NULL DEFAULT '',
  nguoi_ghi TEXT NOT NULL DEFAULT '', ghi_luc TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_qt_cb ON qua_trinh_cong_tac(can_bo_id);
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
  const cb = db.prepare('SELECT id, ma_cb AS ma, doi_id AS doi, ho_ten AS ten, chuc_vu AS cv, trang_thai AS tt FROM can_bo ORDER BY thu_tu, id').all();
  const qt = db.prepare('SELECT * FROM qua_trinh_cong_tac ORDER BY can_bo_id, ngay IS NOT NULL, ngay, id').all().map((r) => ({
    id: r.id, cb: r.can_bo_id, ngay: r.ngay || '', loai: r.loai,
    tu: { doi: r.tu_doi_id, ten: r.tu_doi, pb: r.tu_phong, cv: r.tu_chuc_vu },
    den: { doi: r.den_doi_id, ten: r.den_doi, pb: r.den_phong, cv: r.den_chuc_vu },
    qd: r.so_quyet_dinh, lyDo: r.ly_do, gc: r.ghi_chu, luc: r.ghi_luc
  }));
  const cd = db.prepare('SELECT id, ma, ten, linh_vuc AS lv, ghi_chu AS mota FROM chuyen_de ORDER BY ma, id').all();
  const byId = new Map(cd.map((c) => [c.id, Object.assign({}, c, { dois: [], pc: [] })]));
  for (const r of db.prepare('SELECT chuyen_de_id AS c, doi_id AS d FROM chuyen_de_doi ORDER BY chuyen_de_id, chu_quan DESC, thu_tu').all()) byId.get(r.c).dois.push(r.d);
  for (const r of db.prepare('SELECT chuyen_de_id AS c, can_bo_id AS b, vai_tro AS v FROM phan_cong ORDER BY chuyen_de_id, vai_tro, rowid').all()) byId.get(r.c).pc.push({ cb: r.b, vt: r.v === 'chu_tri' ? 'c' : 'p' });
  return { pb: pb.map((x) => Object.assign({}, x)), doi: doi.map((x) => Object.assign({}, x)), cb: cb.map((x) => Object.assign({}, x)), cd: [...byId.values()], qt };
}
const one = (sql, ...a) => db.prepare(sql).get(...a);
const cnt = (sql, ...a) => Number(one(sql, ...a).n);

/* ---- mã cán bộ, quá trình công tác ---- */
const today_ = () => now_().slice(0, 10);
const dmy = (s) => (s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '');
const MA_RE = /^[\p{L}\p{N}][\p{L}\p{N}._/-]*$/u;
function nextMaCb(used) {
  let n = 0;
  for (const c of used) { const m = /^CB(\d+)$/i.exec(c); if (m) n = Math.max(n, Number(m[1])); }
  return 'CB' + String(n + 1).padStart(4, '0');
}
const allMaCb = () => db.prepare('SELECT ma_cb AS m FROM can_bo').all().map((r) => r.m);
function maCb_(v) {
  const s = text_(v, 30);
  if (s && !MA_RE.test(s)) fail('Mã cán bộ chỉ gồm chữ, số và các ký tự . _ / -, không có khoảng trắng.');
  return s;
}
// Ngày hiệu lực: mặc định hôm nay; không sau hôm nay; không trước lần thay đổi gần nhất của cán bộ (nếu truyền canBoId).
function ngay_(v, canBoId) {
  const s = String(v == null ? '' : v).trim() || today_();
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const d = m && new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  if (!d || d.getUTCDate() !== +m[3] || d.getUTCMonth() !== +m[2] - 1 || +m[1] < 1950) fail('Ngày hiệu lực không hợp lệ.');
  if (s > today_()) fail('Ngày hiệu lực không được sau ngày hôm nay, vì thay đổi có hiệu lực ngay khi lưu.');
  if (canBoId) {
    const l = one('SELECT MAX(ngay) AS m FROM qua_trinh_cong_tac WHERE can_bo_id=?', canBoId).m;
    if (l && s < l) fail('Ngày hiệu lực không được trước ngày của lần thay đổi gần nhất (' + dmy(l) + ').');
  }
  return s;
}
// Vị trí công tác tại thời điểm ghi: giữ cả id đội lẫn tên đội, tên phòng (để lịch sử không đổi khi đội bị đổi tên hoặc xóa).
const NOWHERE = { id: null, doi: '', phong: '', cv: '' };
function at(doiId, cv) {
  const r = doiId ? one('SELECT d.ten AS d, p.ten AS p FROM doi d JOIN phong_ban p ON p.id = d.phong_ban_id WHERE d.id=?', doiId) : null;
  return r ? { id: doiId, doi: r.d, phong: r.p, cv: cv || '' } : Object.assign({}, NOWHERE, { cv: cv || '' });
}
const QT_COLS = 'can_bo_id, ngay, loai, tu_doi_id, tu_doi, tu_phong, tu_chuc_vu, den_doi_id, den_doi, den_phong, den_chuc_vu, so_quyet_dinh, ly_do, ghi_chu, nguoi_ghi, ghi_luc';
function addQt(cbId, loai, ngay, tu, den, m, user, luc) {
  db.prepare('INSERT INTO qua_trinh_cong_tac (' + QT_COLS + ') VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(
    cbId, ngay || null, loai, tu.id, tu.doi, tu.phong, tu.cv, den.id, den.doi, den.phong, den.cv,
    (m && m.soQd) || '', (m && m.lyDo) || '', (m && m.ghiChu) || '', user || '', luc || now_());
}
const qtMeta = (input) => ({ soQd: text_(input.soQd, 100), lyDo: text_(input.lyDo, 200), ghiChu: String(input.ghiChu == null ? '' : input.ghiChu).trim().slice(0, 1000) });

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
function parseTrangThai(s) {
  const n = norm(s);
  if (!n || n === 'dang cong tac' || n === 'dang') return DANG;
  if (/^(da )?(chuyen di|chuyen khoi( don vi)?|nghi huu|thoi cong tac|thoi viec)$/.test(n)) return DI;
  return null;
}
function parseImport(d, opts) {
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
    const o = { ten: tenD, phong: p, cbs: [], r }; dois.set(key, o); p.dois.push(o);
  }
  if (!pbs.size) err('Cơ cấu', 1, 'Trang tính "Cơ cấu" chưa có dữ liệu.');
  const doiNames = [...dois.values()].map((x) => x.ten);
  const findDoi = (sheet, r, name) => {
    const o = dois.get(norm(name));
    if (!o) { const s = suggest(name, doiNames); err(sheet, r, 'Không có đội "' + name + '" trong trang tính Cơ cấu.' + (s ? ' Có phải "' + s + '"?' : '')); }
    return o;
  };

  const cbList = [], byMa = new Map(), noMa = [];
  for (const { r, c } of rows('canBo')) {
    const [ten, cvS, tenD, ma, ttS] = c;
    if (!ten) { err('Cán bộ', r, 'Thiếu họ tên.'); continue; }
    const tt = parseTrangThai(ttS);
    if (!tt) { err('Cán bộ', r, 'Trạng thái "' + ttS + '" không hợp lệ (để trống nếu đang công tác, hoặc ghi "Đã chuyển đi").'); continue; }
    if (tt === DANG && !tenD) { err('Cán bộ', r, 'Thiếu đội của "' + ten + '".'); continue; }
    const cv = parseChucVu(cvS);
    if (!cv) { err('Cán bộ', r, 'Chức vụ "' + cvS + '" không hợp lệ (dùng: Đội trưởng, Đội phó hoặc Cán bộ).'); continue; }
    if (ma && !MA_RE.test(ma)) { err('Cán bộ', r, 'Mã cán bộ "' + ma + '" chỉ được gồm chữ, số và các ký tự . _ / -, không có khoảng trắng.'); continue; }
    if (ma && byMa.has(norm(ma))) { err('Cán bộ', r, 'Mã cán bộ "' + ma + '" bị trùng (đã dùng cho ' + byMa.get(norm(ma)).ten + ', dòng ' + byMa.get(norm(ma)).r + ').'); continue; }
    let o = null;
    if (tt === DANG) { o = findDoi('Cán bộ', r, tenD); if (!o) continue; }
    const x = { ma, ten, cv, tt, doi: o, r };
    if (ma) byMa.set(norm(ma), x); else noMa.push(x);
    if (o) {
      const same = o.cbs.filter((y) => norm(y.ten) === norm(ten));
      if (same.length) warn('Cán bộ', r, '"' + ten + '" trùng họ tên với cán bộ ở dòng ' + same.map((y) => y.r).join(', ') + ' trong cùng ' + o.ten + '. Nếu là một người, vui lòng xóa bớt dòng; nếu là hai người, vui lòng ghi mã cán bộ khác nhau.');
      o.cbs.push(x);
    }
    cbList.push(x);
  }
  // cán bộ chưa có mã: tự cấp mã CBxxxx, tránh mọi mã đã có trong file và trong dữ liệu hiện tại
  if (noMa.length) {
    const used = [...byMa.values()].map((x) => x.ma).concat((opts && opts.reserved) || []);
    for (const x of noMa) { x.ma = nextMaCb(used); used.push(x.ma); byMa.set(norm(x.ma), x); }
    warn('Cán bộ', noMa[0].r, noMa.length + ' cán bộ chưa có mã cán bộ. Hệ thống sẽ tự cấp mã (' + noMa[0].ma + (noMa.length > 1 ? ' … ' + noMa[noMa.length - 1].ma : '') + '). Nên ghi mã cho từng người để tránh nhầm lẫn khi trùng họ tên.');
  }
  const active = cbList.filter((x) => x.tt === DANG);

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
    const [ma, ten, tenD, vtS, maCb] = c;
    if (!ma && !ten && !maCb) continue;
    const cd = cds.get(norm(ma));
    if (!cd) { const s = suggest(ma, [...cds.values()].map((x) => x.ma)); err('Phân công', r, 'Không có chuyên đề mã "' + ma + '".' + (s ? ' Có phải "' + s + '"?' : '')); continue; }
    if (!ten && !maCb) { warn('Phân công', r, 'Chuyên đề ' + cd.ma + ' có dòng chưa ghi họ tên cán bộ.'); continue; }
    const vt = parseVaiTro(vtS);
    if (!vt) { err('Phân công', r, 'Vai trò "' + vtS + '" không hợp lệ (dùng: Chủ trì hoặc Phối hợp).'); continue; }
    let x;
    if (maCb) { // có mã cán bộ: xác định theo mã, họ tên (nếu ghi) phải khớp
      x = byMa.get(norm(maCb));
      if (!x) { const s = suggest(maCb, [...byMa.values()].map((y) => y.ma)); err('Phân công', r, 'Không có cán bộ mã "' + maCb + '" trong trang tính Cán bộ.' + (s ? ' Có phải "' + s + '"?' : '')); continue; }
      if (ten && norm(ten) !== norm(x.ten)) { err('Phân công', r, 'Mã cán bộ "' + maCb + '" là của "' + x.ten + '", không khớp họ tên "' + ten + '".'); continue; }
      if (x.tt !== DANG) { err('Phân công', r, '"' + x.ten + '" (' + x.ma + ') đã chuyển khỏi đơn vị, không thể phân công.'); continue; }
    } else {
      let cands = active.filter((y) => norm(y.ten) === norm(ten));
      if (tenD) {
        const o = findDoi('Phân công', r, tenD); if (!o) continue;
        cands = cands.filter((y) => y.doi === o);
      }
      if (!cands.length) {
        const gone = cbList.find((y) => y.tt !== DANG && norm(y.ten) === norm(ten));
        if (gone) { err('Phân công', r, '"' + ten + '" (' + gone.ma + ') đã chuyển khỏi đơn vị, không thể phân công.'); continue; }
        const s = suggest(ten, active.map((y) => y.ten)); err('Phân công', r, 'Không có cán bộ "' + ten + '"' + (tenD ? ' trong ' + tenD : '') + '.' + (s ? ' Có phải "' + s + '"?' : '')); continue;
      }
      if (cands.length > 1) { err('Phân công', r, 'Có ' + cands.length + ' cán bộ tên "' + ten + '"' + (tenD ? ' trong ' + tenD : '') + ' (mã ' + cands.map((y) => y.ma).join(', ') + '). Vui lòng ghi ' + (tenD ? '' : 'cột Đội hoặc ') + 'cột Mã cán bộ.'); continue; }
      x = cands[0];
    }
    if (cd.pc.has(x)) { err('Phân công', r, '"' + x.ten + '" bị phân công trùng cho chuyên đề ' + cd.ma + '.'); continue; }
    cd.pc.set(x, vt); nPc++;
  }

  for (const cd of cds.values()) {
    if (!cd.pc.size) warn('Chuyên đề', cd.r, cd.ma + ' chưa có cán bộ phụ trách.');
    else if (![...cd.pc.values()].includes('chu_tri')) warn('Chuyên đề', cd.r, cd.ma + ' chưa có cán bộ chủ trì.');
  }
  for (const o of dois.values()) if (!o.cbs.length) warn('Cơ cấu', o.r, o.ten + ' chưa có cán bộ.');
  for (const p of pbs.values()) if (!p.dois.length) warn('Cơ cấu', 1, p.ten + ' chưa có đội.');

  return {
    errors, warnings, model: { pbs: [...pbs.values()], cds: [...cds.values()], gone: cbList.filter((x) => x.tt !== DANG), cbs: cbList },
    stats: { phong: pbs.size, doi: dois.size, canBo: active.length, canBoDi: cbList.length - active.length, chuyenDe: cds.size, phanCong: nPc }
  };
}
// So sánh cán bộ trong file với dữ liệu hiện tại theo mã cán bộ: ai thay đổi đội/chức vụ/trạng thái, ai không còn trong file.
function importDiff(model) {
  const cur = new Map(db.prepare('SELECT c.id, c.ma_cb, c.ho_ten, c.chuc_vu, c.trang_thai, c.doi_id, d.ten AS doi, p.ten AS phong FROM can_bo c LEFT JOIN doi d ON d.id = c.doi_id LEFT JOIN phong_ban p ON p.id = d.phong_ban_id').all().map((x) => [norm(x.ma_cb), x]));
  const changed = [], seen = new Set();
  for (const x of model.cbs) {
    const o = cur.get(norm(x.ma)); if (!o) continue;
    seen.add(o.id);
    const loai = o.trang_thai === DANG && x.tt !== DANG ? 'chuyen_di'
      : o.trang_thai !== DANG && x.tt === DANG ? 'tiep_nhan'
      : x.tt !== DANG ? null
      : norm(o.doi) !== norm(x.doi.ten) ? 'dieu_chuyen'
      : o.chuc_vu !== x.cv ? 'chuc_vu' : null;
    if (loai) changed.push({ x, o, loai });
  }
  const missing = [...cur.values()].filter((o) => !seen.has(o.id));
  return { changed, missing, cur };
}
function diffWarnings(diff) {
  const w = [];
  if (diff.changed.length) w.push({ sheet: 'Cán bộ', row: diff.changed[0].x.r, msg: diff.changed.length + ' cán bộ thay đổi đội, chức vụ hoặc trạng thái so với dữ liệu hiện tại (' + diff.changed.slice(0, 5).map((c) => c.x.ten + ' – ' + c.x.ma).join('; ') + (diff.changed.length > 5 ? '; …' : '') + '). Khi ghi, hệ thống ghi nhận vào quá trình công tác với ngày hiệu lực là hôm nay.' });
  if (diff.missing.length) w.push({ sheet: 'Cán bộ', row: '', msg: diff.missing.length + ' cán bộ hiện có không có trong file (theo mã cán bộ: ' + diff.missing.slice(0, 5).map((o) => o.ho_ten + ' – ' + o.ma_cb).join('; ') + (diff.missing.length > 5 ? '; …' : '') + '). Khi ghi, các cán bộ này bị xóa cùng quá trình công tác. Nếu cán bộ đã chuyển đi, vui lòng giữ dòng và ghi trạng thái "Đã chuyển đi".' });
  return w;
}
function backupDir() { const d = path.join(path.dirname(CFG.DB_PATH), 'backup'); fs.mkdirSync(d, { recursive: true }); return d; }
function backupTo(file) { db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); db.exec("VACUUM INTO '" + file.replace(/'/g, "''") + "'"); }
function pruneBackups() {
  const d = backupDir();
  const fs_ = fs.readdirSync(d).filter((f) => /^truoc-nhap-.*\.db$/.test(f)).sort();
  for (const f of fs_.slice(0, Math.max(0, fs_.length - CFG.KEEP_BACKUPS))) fs.rmSync(path.join(d, f), { force: true });
}

/* ======================= NÂNG CẤP DỮ LIỆU ======================= */
// Phiên bản 2.0 lưu can_bo không có mã cán bộ, trạng thái, và chặn trùng họ tên trong một đội.
// Khi gặp DB cũ: sao lưu, dựng lại bảng can_bo (giữ nguyên id nên phân công không đổi), cấp mã CB0001…, ghi dòng "Bắt đầu theo dõi".
function migrate() {
  const cols = db.prepare('PRAGMA table_info(can_bo)').all().map((c) => c.name);
  if (cols.includes('ma_cb')) return;
  const n = cnt('SELECT COUNT(*) n FROM can_bo');
  if (n) backupTo(path.join(backupDir(), 'truoc-nang-cap-' + now_().replace(/[^0-9]/g, '') + '.db'));
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    tx(() => {
      db.exec(CAN_BO_DDL('can_bo_moi'));
      db.exec(`INSERT INTO can_bo_moi (id, ma_cb, doi_id, ho_ten, chuc_vu, trang_thai, thu_tu)
               SELECT id, printf('CB%04d', id), doi_id, ho_ten, chuc_vu, '${DANG}', thu_tu FROM can_bo`);
      db.exec('DROP TABLE can_bo');
      db.exec('ALTER TABLE can_bo_moi RENAME TO can_bo');
      const bad = db.prepare('PRAGMA foreign_key_check').all();
      if (bad.length) throw new Error('Nâng cấp dữ liệu lỗi khóa ngoại: ' + JSON.stringify(bad.slice(0, 5)));
      for (const c of db.prepare('SELECT id, doi_id, chuc_vu FROM can_bo').all()) addQt(c.id, 'khoi_tao', null, NOWHERE, at(c.doi_id, c.chuc_vu), { ghiChu: 'Có từ trước khi bổ sung quá trình công tác' }, 'he_thong');
      log_('he_thong', 'Nâng cấp dữ liệu', 'Bổ sung mã cán bộ (cấp tự động CB0001…), trạng thái và quá trình công tác cho ' + n + ' cán bộ');
    });
  } finally { db.exec('PRAGMA foreign_keys = ON'); }
  if (n) console.log('Đã nâng cấp dữ liệu: cấp mã cho ' + n + ' cán bộ (bản sao lưu trước nâng cấp nằm trong thư mục backup).');
}
migrate();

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
  // Thêm cán bộ: {ma?, ten, cv, doi, ngay?, soQd?, ghiChu?} – ghi "Tiếp nhận" vào quá trình công tác.
  // Sửa cán bộ: {id, ma, ten} – chỉ sửa mã và họ tên; đổi đội/chức vụ dùng apiDieuChuyenCanBo để có lịch sử.
  apiLuuCanBo(ctx, token, ver, input) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver); input = input || {};
      const ten = text_(input.ten, 120); if (!ten) fail('Vui lòng nhập họ tên.');
      let ma = maCb_(input.ma), id = Number(input.id);
      const dup = () => 'Mã cán bộ "' + ma + '" đã được dùng cho cán bộ khác.';
      if (id) {
        const cur = one('SELECT * FROM can_bo WHERE id=?', id); if (!cur) fail('Không tìm thấy cán bộ.');
        if (!ma) fail('Vui lòng nhập mã cán bộ.');
        uniq(() => db.prepare('UPDATE can_bo SET ma_cb=?, ho_ten=? WHERE id=?').run(ma, ten, id), dup());
        const ch = [cur.ma_cb !== ma ? 'mã ' + cur.ma_cb + ' → ' + ma : '', cur.ho_ten !== ten ? 'họ tên ' + cur.ho_ten + ' → ' + ten : ''].filter(Boolean);
        log_(me.username, 'Sửa cán bộ', ten + ' (' + ma + ')' + (ch.length ? ': ' + ch.join('; ') : ''));
      } else {
        if (!CV[input.cv]) fail('Chức vụ không hợp lệ.');
        const doi = one('SELECT * FROM doi WHERE id=?', Number(input.doi)); if (!doi) fail('Đội không hợp lệ.');
        const ngay = ngay_(input.ngay);
        if (!ma) ma = nextMaCb(allMaCb());
        const n = cnt('SELECT COUNT(*) n FROM can_bo WHERE doi_id=?', doi.id);
        id = Number(uniq(() => db.prepare('INSERT INTO can_bo (ma_cb, doi_id, ho_ten, chuc_vu, thu_tu) VALUES (?,?,?,?,?)').run(ma, doi.id, ten, input.cv, n + 1).lastInsertRowid, dup()));
        addQt(id, 'tiep_nhan', ngay, NOWHERE, at(doi.id, input.cv), qtMeta(input), me.username);
        log_(me.username, 'Thêm cán bộ', ten + ' (' + ma + ', ' + doi.ten + ')');
      }
      return { id, ma, ver: bump() };
    });
  },
  // Điều chuyển đội và/hoặc thay đổi chức vụ cán bộ đang công tác; với cán bộ đã chuyển đi thì là tiếp nhận trở lại.
  // input: {doi, cv, ngay, soQd?, ghiChu?}; cheDo = 'go' để gỡ mọi phân công khi chuyển sang đội khác.
  apiDieuChuyenCanBo(ctx, token, ver, id, input, cheDo) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver); input = input || {};
      const c = one('SELECT * FROM can_bo WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy cán bộ.');
      if (!CV[input.cv]) fail('Chức vụ không hợp lệ.');
      const doi = one('SELECT * FROM doi WHERE id=?', Number(input.doi)); if (!doi) fail('Vui lòng chọn đội.');
      const ngay = ngay_(input.ngay, c.id), m = qtMeta(input);
      const den = at(doi.id, input.cv);
      let loai, note = '';
      if (c.trang_thai !== DANG) loai = 'tiep_nhan';
      else if (c.doi_id !== doi.id) {
        loai = 'dieu_chuyen';
        if (cheDo === 'go') {
          const n = db.prepare('DELETE FROM phan_cong WHERE can_bo_id=?').run(c.id).changes;
          if (n) note = ' (gỡ khỏi ' + n + ' chuyên đề)';
        }
      } else if (c.chuc_vu !== input.cv) loai = 'chuc_vu';
      else fail('Đội và chức vụ mới trùng với hiện tại. Vui lòng chọn đội hoặc chức vụ khác.');
      const tu = c.trang_thai === DANG ? at(c.doi_id, c.chuc_vu) : NOWHERE;
      addQt(c.id, loai, ngay, tu, den, m, me.username);
      db.prepare('UPDATE can_bo SET doi_id=?, chuc_vu=?, trang_thai=? WHERE id=?').run(doi.id, input.cv, DANG, c.id);
      const label = { tiep_nhan: 'Tiếp nhận lại cán bộ', dieu_chuyen: 'Điều chuyển cán bộ', chuc_vu: 'Thay đổi chức vụ' }[loai];
      log_(me.username, label, c.ho_ten + ' (' + c.ma_cb + '): ' + (tu.doi ? tu.doi + ', ' + CV[tu.cv] + ' → ' : '') + den.doi + ', ' + CV[den.cv] + ', hiệu lực ' + dmy(ngay) + (m.soQd ? ', QĐ ' + m.soQd : '') + note);
      return { ver: bump() };
    });
  },
  // Cán bộ chuyển khỏi đơn vị (nghỉ hưu, chuyển công tác nơi khác…): giữ hồ sơ và lịch sử, gỡ mọi phân công.
  apiChuyenDiCanBo(ctx, token, ver, id, input) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver); input = input || {};
      const c = one('SELECT * FROM can_bo WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy cán bộ.');
      if (c.trang_thai !== DANG) fail('Cán bộ này đã chuyển khỏi đơn vị.');
      const ngay = ngay_(input.ngay, c.id), m = qtMeta(input);
      if (!m.lyDo) fail('Vui lòng nhập lý do (ví dụ: nghỉ hưu, chuyển công tác).');
      const tu = at(c.doi_id, c.chuc_vu);
      const n = db.prepare('DELETE FROM phan_cong WHERE can_bo_id=?').run(c.id).changes;
      addQt(c.id, 'chuyen_di', ngay, tu, NOWHERE, m, me.username);
      db.prepare('UPDATE can_bo SET doi_id=NULL, trang_thai=? WHERE id=?').run(DI, c.id);
      log_(me.username, 'Cán bộ chuyển khỏi đơn vị', c.ho_ten + ' (' + c.ma_cb + '), ' + tu.doi + ': ' + m.lyDo + ', hiệu lực ' + dmy(ngay) + (m.soQd ? ', QĐ ' + m.soQd : '') + (n ? ' (gỡ khỏi ' + n + ' chuyên đề)' : ''));
      return { ver: bump() };
    });
  },
  apiXoaCanBo(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver);
      const c = one('SELECT * FROM can_bo WHERE id=?', Number(id)); if (!c) fail('Không tìm thấy cán bộ.');
      const n = cnt('SELECT COUNT(*) n FROM phan_cong WHERE can_bo_id=?', c.id);
      db.prepare('DELETE FROM can_bo WHERE id=?').run(c.id);
      log_(me.username, 'Xóa cán bộ', c.ho_ten + ' (' + c.ma_cb + ')' + (n ? ' (gỡ khỏi ' + n + ' chuyên đề)' : ''));
      return { ver: bump() };
    });
  },
  // Sửa ngày hiệu lực, số quyết định, lý do, ghi chú của một dòng quá trình công tác (không đổi đội/chức vụ).
  apiSuaQuaTrinh(ctx, token, ver, id, input) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver); input = input || {};
      const r = one('SELECT * FROM qua_trinh_cong_tac WHERE id=?', Number(id)); if (!r) fail('Không tìm thấy dòng quá trình công tác.');
      const ngay = r.loai === 'khoi_tao' ? null : ngay_(input.ngay), m = qtMeta(input);
      if (r.loai === 'chuyen_di' && !m.lyDo) fail('Vui lòng nhập lý do.');
      db.prepare('UPDATE qua_trinh_cong_tac SET ngay=?, so_quyet_dinh=?, ly_do=?, ghi_chu=? WHERE id=?').run(ngay, m.soQd, m.lyDo, m.ghiChu, r.id);
      const c = one('SELECT ho_ten, ma_cb FROM can_bo WHERE id=?', r.can_bo_id);
      log_(me.username, 'Sửa quá trình công tác', c.ho_ten + ' (' + c.ma_cb + ')' + (ngay ? ', ngày ' + dmy(ngay) : ''));
      return { ver: bump() };
    });
  },
  // Xóa dòng ghi sai; không thay đổi đội, chức vụ, trạng thái hiện tại của cán bộ.
  apiXoaQuaTrinh(ctx, token, ver, id) {
    return tx(() => {
      const me = auth(token, A); checkVer(ver);
      const r = one('SELECT * FROM qua_trinh_cong_tac WHERE id=?', Number(id)); if (!r) fail('Không tìm thấy dòng quá trình công tác.');
      db.prepare('DELETE FROM qua_trinh_cong_tac WHERE id=?').run(r.id);
      const c = one('SELECT ho_ten, ma_cb FROM can_bo WHERE id=?', r.can_bo_id);
      log_(me.username, 'Xóa dòng quá trình công tác', c.ho_ten + ' (' + c.ma_cb + ')' + (r.ngay ? ', ngày ' + dmy(r.ngay) : ''));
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
        const x = one('SELECT ho_ten, trang_thai FROM can_bo WHERE id=?', b);
        if (!x) fail('Có cán bộ không hợp lệ.');
        if (x.trang_thai !== DANG) fail(x.ho_ten + ' đã chuyển khỏi đơn vị, không thể phân công.');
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
    const r = parseImport(data, { reserved: allMaCb() });
    const warnings = r.errors.length ? r.warnings : diffWarnings(importDiff(r.model)).concat(r.warnings);
    return { errors: r.errors, warnings: warnings.slice(0, 300), stats: r.stats };
  },
  apiGhiNhap(ctx, token, data) {
    const me = auth(token, A);
    const r = parseImport(data, { reserved: allMaCb() });
    if (r.errors.length) fail('File còn ' + r.errors.length + ' lỗi, chưa thể ghi. Vui lòng sửa file rồi kiểm tra lại.');
    const file = path.join(backupDir(), 'truoc-nhap-' + now_().replace(/[^0-9]/g, '') + '.db');
    if (!fs.existsSync(file)) backupTo(file);
    pruneBackups();
    return tx(() => {
      // Giữ quá trình công tác của cán bộ có mã trùng với dữ liệu hiện tại (mã cán bộ là khóa nối giữa hai lần nhập).
      const diff = importDiff(r.model);
      const oldDoi = new Map(db.prepare('SELECT id, ten FROM doi').all().map((x) => [x.id, norm(x.ten)]));
      const oldQt = new Map();
      for (const q_ of db.prepare('SELECT * FROM qua_trinh_cong_tac ORDER BY id').all()) {
        if (!oldQt.has(q_.can_bo_id)) oldQt.set(q_.can_bo_id, []);
        oldQt.get(q_.can_bo_id).push(q_);
      }
      for (const t of ['phan_cong', 'qua_trinh_cong_tac', 'chuyen_de_doi', 'chuyen_de', 'can_bo', 'doi', 'phong_ban']) db.exec('DELETE FROM ' + t);
      const ids = new Map(); let pt = 0;
      const insPb = db.prepare('INSERT INTO phong_ban (ten, viet_tat, thu_tu) VALUES (?,?,?)');
      const insDoi = db.prepare('INSERT INTO doi (phong_ban_id, ten, thu_tu) VALUES (?,?,?)');
      const insCb = db.prepare('INSERT INTO can_bo (ma_cb, doi_id, ho_ten, chuc_vu, trang_thai, thu_tu) VALUES (?,?,?,?,?,?)');
      const newDoi = new Map();
      for (const p of r.model.pbs) {
        const pid = Number(insPb.run(p.ten, p.vt || p.ten.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 6), ++pt).lastInsertRowid);
        let dt = 0;
        for (const o of p.dois) {
          const did = Number(insDoi.run(pid, o.ten, ++dt).lastInsertRowid); ids.set(o, did); newDoi.set(norm(o.ten), did);
          let ct = 0; for (const c of o.cbs) ids.set(c, Number(insCb.run(c.ma, did, c.ten, c.cv, DANG, ++ct).lastInsertRowid));
        }
      }
      let gt = 0; for (const c of r.model.gone) ids.set(c, Number(insCb.run(c.ma, null, c.ten, c.cv, DI, ++gt).lastInsertRowid));
      // chép lại lịch sử cũ: id đội cũ được đổi sang id đội mới cùng tên (không còn đội cùng tên thì để trống, vẫn giữ tên)
      const remap = (oid) => (oid && oldDoi.has(oid) ? newDoi.get(oldDoi.get(oid)) || null : null);
      const insOld = db.prepare('INSERT INTO qua_trinh_cong_tac (' + QT_COLS + ') VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
      const changed = new Map(diff.changed.map((c) => [c.x, c]));
      let nMoved = 0;
      for (const c of r.model.cbs) {
        const nid = ids.get(c), o = diff.cur.get(norm(c.ma));
        if (!o) { if (c.tt === DANG) addQt(nid, 'khoi_tao', null, NOWHERE, at(ids.get(c.doi), c.cv), { ghiChu: 'Nhập từ file Excel' }, me.username); continue; }
        for (const h of oldQt.get(o.id) || []) insOld.run(nid, h.ngay, h.loai, remap(h.tu_doi_id), h.tu_doi, h.tu_phong, h.tu_chuc_vu, remap(h.den_doi_id), h.den_doi, h.den_phong, h.den_chuc_vu, h.so_quyet_dinh, h.ly_do, h.ghi_chu, h.nguoi_ghi, h.ghi_luc);
        const ch = changed.get(c); if (!ch) continue;
        const tu = o.trang_thai === DANG ? { id: newDoi.get(norm(o.doi)) || null, doi: o.doi || '', phong: o.phong || '', cv: o.chuc_vu } : NOWHERE;
        const den = c.tt === DANG ? at(ids.get(c.doi), c.cv) : NOWHERE;
        addQt(nid, ch.loai, today_(), tu, den, { lyDo: ch.loai === 'chuyen_di' ? 'Cập nhật từ file Excel' : '', ghiChu: 'Cập nhật từ file Excel' }, me.username);
        nMoved++;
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
      log_(me.username, 'Nhập dữ liệu từ Excel', s.phong + ' phòng, ' + s.doi + ' đội, ' + s.canBo + ' cán bộ đang công tác, ' + s.canBoDi + ' cán bộ đã chuyển đi, ' + s.chuyenDe + ' chuyên đề, ' + s.phanCong + ' phân công'
        + (nMoved ? '; ghi nhận ' + nMoved + ' thay đổi vào quá trình công tác' : '') + (diff.missing.length ? '; xóa ' + diff.missing.length + ' cán bộ không có trong file' : ''));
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
