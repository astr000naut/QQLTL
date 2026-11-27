/***********************************************************************
 * THEO DÕI HỒ SƠ – Mini web app (Google Apps Script + Google Sheets)
 * File: Code.gs  (phần xử lý phía máy chủ)
 * Cài đặt: xem file HUONG_DAN_CAI_DAT.md
 ***********************************************************************/

const CFG = {
  APP_NAME: 'Theo dõi hồ sơ',
  TZ: 'Asia/Ho_Chi_Minh',
  SHEET_RECORDS: 'HoSo',
  SHEET_USERS: 'NguoiDung',
  SHEET_LOG: 'NhatKy',
  SESSION_HOURS: 6,      // phiên đăng nhập tối đa (giờ, tối đa 6)
  IDLE_MINUTES: 15,      // tự đăng xuất khi không thao tác (phút)
  MAX_FAILS: 5,          // số lần nhập sai mật khẩu trước khi tạm khóa
  LOCK_MINUTES: 15,      // thời gian tạm khóa (phút)
  HASH_ROUNDS: 200,
  STATUSES: ['Chưa xử lý', 'Đang xử lý', 'Chờ duyệt', 'Hoàn thành', 'Tạm dừng'],
  PRIORITIES: ['Thấp', 'Trung bình', 'Cao'],
  ADMIN: 'quanly',
  MEMBER: 'thanhvien'
};

const REC_COLS = ['id', 'hoTen', 'chuyenDe', 'phuTrach', 'trangThai', 'uuTien', 'ngayNhan', 'hanXuLy', 'ghiChu', 'taoLuc', 'taoBoi', 'capNhatLuc', 'capNhatBoi'];
const REC_HEADERS = ['Mã hồ sơ', 'Họ và tên', 'Chuyên đề', 'Người phụ trách', 'Trạng thái', 'Ưu tiên', 'Ngày nhận', 'Hạn xử lý', 'Ghi chú', 'Tạo lúc', 'Tạo bởi', 'Cập nhật lúc', 'Cập nhật bởi'];
const USER_COLS = ['username', 'hoTen', 'vaiTro', 'chuyenDe', 'salt', 'hash', 'kichHoat', 'doiMatKhau', 'taoLuc', 'dangNhapCuoi'];
const USER_HEADERS = ['Tên đăng nhập', 'Họ tên', 'Vai trò', 'Chuyên đề phụ trách', 'Salt', 'Hash', 'Kích hoạt', 'Phải đổi MK', 'Tạo lúc', 'Đăng nhập cuối'];
const LOG_HEADERS = ['Thời gian', 'Người dùng', 'Hành động', 'Mã hồ sơ', 'Chi tiết'];
const LABEL = { trangThai: 'Trạng thái', phuTrach: 'Phụ trách', hanXuLy: 'Hạn', uuTien: 'Ưu tiên', ngayNhan: 'Ngày nhận' };
const PW_CHARS = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/* ======================= TRANG WEB ======================= */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle(CFG.APP_NAME)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, viewport-fit=cover');
}

/* ============ MENU TRONG GOOGLE SHEET ============ */

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Theo dõi hồ sơ')
    .addItem('1. Cài đặt lần đầu', 'setup')
    .addItem('2. Tạo dữ liệu mẫu (tùy chọn)', 'seedDemo')
    .addItem('Xem địa chỉ web app', 'showUrl')
    .addSeparator()
    .addItem('Đặt lại mật khẩu admin (quên mật khẩu)', 'resetAdmin')
    .addToUi();
}

/** Hiện thông báo trong Sheet (nếu đang mở), đồng thời ghi nhật ký thực thi. */
function notify_(title, msg) {
  Logger.log(title + '\n' + msg);
  try { SpreadsheetApp.getUi().alert(title, msg, SpreadsheetApp.getUi().ButtonSet.OK); } catch (e) {}
}

function showUrl() {
  const url = ScriptApp.getService().getUrl();
  notify_('Địa chỉ web app', url || 'Chưa triển khai. Vào Triển khai → Tùy chọn triển khai mới → Ứng dụng web, rồi mở lại mục này.');
}

function resetAdmin() {
  const admins = readAll_(CFG.SHEET_USERS, USER_COLS).filter(function (u) { return u.vaiTro === CFG.ADMIN; });
  if (!admins.length) return notify_('Chưa có tài khoản quản lý', 'Hãy chạy "1. Cài đặt lần đầu" trước.');
  const u = admins[0], pw = tempPassword_();
  setPassword_(u, pw, true);
  CacheService.getScriptCache().remove('f_' + u.username);
  notify_('Đã đặt lại mật khẩu', 'Tên đăng nhập: ' + u.username + '\nMật khẩu tạm: ' + pw + '\n(Phải đổi ở lần đăng nhập đầu.)');
}

/** Tạo vài hồ sơ mẫu giao cho admin để xem thử giao diện. Chỉ chạy khi bảng hồ sơ còn trống. */
function seedDemo() {
  if (readAll_(CFG.SHEET_RECORDS, REC_COLS).length) return notify_('Không tạo mẫu', 'Bảng hồ sơ đã có dữ liệu.');
  const admin = readAll_(CFG.SHEET_USERS, USER_COLS).filter(function (u) { return u.vaiTro === CFG.ADMIN; })[0];
  if (!admin) return notify_('Chưa cài đặt', 'Hãy chạy "1. Cài đặt lần đầu" trước.');
  const day = function (n) { return Utilities.formatDate(new Date(Date.now() + n * 86400000), CFG.TZ, 'yyyy-MM-dd'); };
  const sample = [
    ['Nguyễn Văn An', 'Toán', 'Đang xử lý', 'Cao', -3], ['Trần Thị Bình', 'Ngữ văn', 'Chưa xử lý', 'Trung bình', 2],
    ['Lê Hoàng Cường', 'Tiếng Anh', 'Chờ duyệt', 'Thấp', 7], ['Phạm Thu Dung', 'Toán', 'Hoàn thành', 'Trung bình', -10],
    ['Đỗ Minh Em', 'Ngữ văn', 'Tạm dừng', 'Thấp', 14], ['Vũ Quốc Phong', 'Tiếng Anh', 'Chưa xử lý', 'Cao', -1]
  ];
  withLock_(function () {
    const ts = stamp_();
    sample.forEach(function (s) {
      const rec = { id: nextId_(), hoTen: s[0], chuyenDe: s[1], phuTrach: admin.username, trangThai: s[2], uuTien: s[3],
        ngayNhan: day(-14), hanXuLy: day(s[4]), ghiChu: 'Dữ liệu mẫu', taoLuc: ts, taoBoi: admin.username, capNhatLuc: ts, capNhatBoi: admin.username };
      appendValues_(sh_(CFG.SHEET_RECORDS), REC_COLS.map(function (c) { return cell_(rec[c]); }));
    });
  });
  notify_('Đã tạo dữ liệu mẫu', sample.length + ' hồ sơ đã được giao cho ' + admin.username + '. Tải lại web app để xem.');
}

/* ============ CHẠY MỘT LẦN: tạo bảng + tài khoản quản lý ============ */

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Hãy mở Apps Script từ trong Google Sheet (Tiện ích mở rộng → Apps Script).');
  const props = PropertiesService.getScriptProperties();
  props.setProperty('SS_ID', ss.getId());
  if (!props.getProperty('PEPPER')) props.setProperty('PEPPER', randomString_(48, PW_CHARS));

  ensureSheet_(ss, CFG.SHEET_RECORDS, REC_HEADERS);
  const us = ensureSheet_(ss, CFG.SHEET_USERS, USER_HEADERS);
  us.hideColumns(5, 2); // ẩn cột Salt, Hash
  ensureSheet_(ss, CFG.SHEET_LOG, LOG_HEADERS);

  const hasAdmin = readAll_(CFG.SHEET_USERS, USER_COLS).some(function (u) { return u.vaiTro === CFG.ADMIN; });
  if (hasAdmin) {
    notify_('Đã cài đặt', 'Đã có tài khoản quản lý, không tạo thêm. Nếu quên mật khẩu admin, dùng menu "Đặt lại mật khẩu admin".');
    return;
  }
  const pw = tempPassword_();
  insertUser_({ username: 'admin', hoTen: 'Quản trị viên', vaiTro: CFG.ADMIN, chuyenDe: '' }, pw);
  notify_('Tài khoản quản lý đầu tiên', 'Tên đăng nhập: admin\nMật khẩu tạm: ' + pw +
    '\n\nHãy ghi lại ngay. Bạn sẽ phải đổi mật khẩu ở lần đăng nhập đầu tiên.');
}

/* ======================= API: ĐĂNG NHẬP ======================= */

function apiLogin(username, password) {
  return run_(function () {
    username = String(username || '').trim().toLowerCase();
    const cache = CacheService.getScriptCache();
    const fk = 'f_' + username;
    const fails = Number(cache.get(fk) || 0);
    if (fails >= CFG.MAX_FAILS) fail_('Tài khoản tạm khóa do nhập sai nhiều lần. Thử lại sau ' + CFG.LOCK_MINUTES + ' phút.');

    const u = username ? findUser_(username) : null;
    const ok = !!u && isTrue_(u.kichHoat) && hash_(String(password || ''), u.salt) === u.hash;
    if (!ok) {
      cache.put(fk, String(fails + 1), CFG.LOCK_MINUTES * 60);
      log_(username || '?', 'Đăng nhập thất bại', '', '');
      fail_('Sai tên đăng nhập hoặc mật khẩu.');
    }
    cache.remove(fk);
    sh_(CFG.SHEET_USERS).getRange(u._row, USER_COLS.indexOf('dangNhapCuoi') + 1).setValue(now_());
    log_(u.username, 'Đăng nhập', '', '');
    return { token: newSession_(u), mustChange: isTrue_(u.doiMatKhau) };
  });
}

function apiLogout(token) {
  return run_(function () {
    if (typeof token === 'string') CacheService.getScriptCache().remove('s_' + token);
    return true;
  });
}

/** Giữ phiên sống khi người dùng vẫn đang thao tác trên trình duyệt (tìm kiếm, lọc… không gọi máy chủ). */
function apiPing(token) {
  return run_(function () { auth_(token, { allowMustChange: true }); return true; });
}

function apiChangePassword(token, oldPw, newPw) {
  return run_(function () {
    return withLock_(function () {
      const me = auth_(token, { allowMustChange: true });
      if (hash_(String(oldPw || ''), me.salt) !== me.hash) fail_('Mật khẩu hiện tại không đúng.');
      checkPolicy_(newPw);
      if (newPw === oldPw) fail_('Mật khẩu mới phải khác mật khẩu cũ.');
      setPassword_(me, newPw, false);
      CacheService.getScriptCache().remove('s_' + token);
      log_(me.username, 'Đổi mật khẩu', '', '');
      return { token: newSession_(me) };
    });
  });
}

/* ======================= API: DỮ LIỆU ======================= */

function apiBootstrap(token) {
  return run_(function () {
    const me = auth_(token);
    const admin = me.vaiTro === CFG.ADMIN;
    let recs = readAll_(CFG.SHEET_RECORDS, REC_COLS).map(strip_);
    if (!admin) recs = recs.filter(function (r) { return r.phuTrach === me.username; });
    const users = admin ? readAll_(CFG.SHEET_USERS, USER_COLS).map(publicUser_) : [publicUser_(me)];
    return {
      me: publicUser_(me), records: recs, users: users,
      statuses: CFG.STATUSES, priorities: CFG.PRIORITIES, idleMinutes: CFG.IDLE_MINUTES
    };
  });
}

function apiSaveRecord(token, input) {
  return run_(function () {
    return withLock_(function () {
      const me = auth_(token);
      const admin = me.vaiTro === CFG.ADMIN;
      input = input || {};
      const sheet = sh_(CFG.SHEET_RECORDS);
      const ts = stamp_();

      // ---- Tạo mới ----
      if (!input.id) {
        const data = cleanRecord_(input, true);
        const owner = (admin && input.phuTrach) ? checkAssignee_(input.phuTrach) : me.username;
        const rec = Object.assign({ id: '' }, data, {
          phuTrach: owner, taoLuc: ts, taoBoi: me.username, capNhatLuc: ts, capNhatBoi: me.username
        });
        if (!rec.ngayNhan) rec.ngayNhan = today_();
        checkDates_(rec);
        rec.id = nextId_(); // chỉ cấp mã khi dữ liệu đã hợp lệ
        appendValues_(sheet, REC_COLS.map(function (c) { return cell_(rec[c]); }));
        log_(me.username, 'Tạo hồ sơ', rec.id, 'Trạng thái: ' + rec.trangThai);
        return rec;
      }

      // ---- Cập nhật ----
      const row = findRow_(sheet, input.id);
      if (!row) fail_('Không tìm thấy hồ sơ (có thể đã bị xóa).');
      const cur = getObj_(sheet, row, REC_COLS);
      if (!admin && cur.phuTrach !== me.username) fail_('Bạn không có quyền sửa hồ sơ này.');
      if (input.capNhatLuc && input.capNhatLuc !== cur.capNhatLuc) {
        fail_('Hồ sơ vừa được người khác cập nhật. Dữ liệu đã được tải lại, vui lòng kiểm tra rồi sửa tiếp.');
      }
      const data = cleanRecord_(input, false);
      const next = Object.assign({}, cur, data, { capNhatLuc: ts, capNhatBoi: me.username });
      if (admin && input.phuTrach) next.phuTrach = checkAssignee_(input.phuTrach);
      checkDates_(next);

      const changes = Object.keys(LABEL).filter(function (c) { return cur[c] !== next[c]; })
        .map(function (c) { return LABEL[c] + ': ' + (cur[c] || '—') + ' → ' + (next[c] || '—'); });
      if (['hoTen', 'chuyenDe', 'ghiChu'].some(function (c) { return cur[c] !== next[c]; })) changes.push('Sửa thông tin');

      putObj_(sheet, row, REC_COLS, next);
      log_(me.username, 'Cập nhật hồ sơ', next.id, changes.join('; '));
      return strip_(next);
    });
  });
}

/**
 * Cập nhật hàng loạt: items = [{id, capNhatLuc}], changes = {trangThai?, phuTrach?}
 * Hồ sơ không có quyền / vừa bị người khác sửa sẽ được bỏ qua và báo lại.
 */
function apiBulkUpdate(token, items, changes) {
  return run_(function () {
    return withLock_(function () {
      const me = auth_(token);
      const admin = me.vaiTro === CFG.ADMIN;
      items = Array.isArray(items) ? items.slice(0, 1000) : [];
      changes = changes || {};
      const ch = {};
      if (changes.trangThai !== undefined) {
        if (CFG.STATUSES.indexOf(changes.trangThai) < 0) fail_('Trạng thái không hợp lệ.');
        ch.trangThai = changes.trangThai;
      }
      if (changes.phuTrach !== undefined) {
        if (!admin) fail_('Chỉ quản lý được giao hồ sơ cho người khác.');
        ch.phuTrach = checkAssignee_(changes.phuTrach);
      }
      if (!Object.keys(ch).length || !items.length) fail_('Chưa chọn hồ sơ hoặc thay đổi.');

      const sheet = sh_(CFG.SHEET_RECORDS);
      const n = sheet.getLastRow() - 1;
      if (n < 1) fail_('Không có hồ sơ.');
      const values = sheet.getRange(2, 1, n, REC_COLS.length).getValues();
      const byId = {};
      values.forEach(function (r, i) { byId[norm_(r[0])] = i; });
      const ts = stamp_();
      const updated = [], skipped = [], touched = [];

      items.forEach(function (it) {
        const i = byId[String(it && it.id)];
        if (i === undefined) return skipped.push({ id: it && it.id, reason: 'không tồn tại' });
        const cur = {};
        REC_COLS.forEach(function (c, j) { cur[c] = norm_(values[i][j]); });
        if (!admin && cur.phuTrach !== me.username) return skipped.push({ id: cur.id, reason: 'không có quyền' });
        if (it.capNhatLuc && it.capNhatLuc !== cur.capNhatLuc) return skipped.push({ id: cur.id, reason: 'vừa được người khác sửa' });
        const next = Object.assign({}, cur, ch, { capNhatLuc: ts, capNhatBoi: me.username });
        REC_COLS.forEach(function (c, j) { values[i][j] = cell_(next[c]); });
        touched.push(i);
        updated.push(next);
      });

      if (updated.length) {
        // Chỉ ghi lại các cột thay đổi (Phụ trách, Trạng thái, Cập nhật lúc/bởi) trong khoảng dòng bị ảnh hưởng
        const lo = Math.min.apply(null, touched), hi = Math.max.apply(null, touched), cnt = hi - lo + 1;
        const colA = REC_COLS.indexOf('phuTrach'), colB = REC_COLS.indexOf('capNhatLuc');
        const slice = function (from, len) { return values.slice(lo, hi + 1).map(function (r) { return r.slice(from, from + len); }); };
        sheet.getRange(lo + 2, colA + 1, cnt, 2).setValues(slice(colA, 2)); // phuTrach, trangThai
        sheet.getRange(lo + 2, colB + 1, cnt, 2).setValues(slice(colB, 2)); // capNhatLuc, capNhatBoi
        const what = Object.keys(ch).map(function (c) { return LABEL[c] + ' → ' + ch[c]; }).join('; ');
        log_(me.username, 'Cập nhật hàng loạt', updated.length + ' hồ sơ',
          (what + ' | ' + updated.map(function (r) { return r.id; }).join(', ')).slice(0, 2000));
      }
      return { updated: updated, skipped: skipped };
    });
  });
}

function apiDeleteRecord(token, id) {
  return run_(function () {
    return withLock_(function () {
      const me = auth_(token, { admin: true });
      const sheet = sh_(CFG.SHEET_RECORDS);
      const row = findRow_(sheet, id);
      if (!row) fail_('Không tìm thấy hồ sơ.');
      sheet.deleteRow(row);
      log_(me.username, 'Xóa hồ sơ', String(id), '');
      return true;
    });
  });
}

/* ======================= API: QUẢN LÝ TÀI KHOẢN ======================= */

function apiSaveUser(token, input) {
  return run_(function () {
    return withLock_(function () {
      const me = auth_(token, { admin: true });
      input = input || {};
      const username = String(input.username || '').trim().toLowerCase();
      if (!/^[a-z0-9._]{3,30}$/.test(username)) {
        fail_('Tên đăng nhập 3–30 ký tự, chỉ gồm chữ thường không dấu, số, dấu chấm hoặc gạch dưới.');
      }
      const hoTen = text_(input.hoTen, 120);
      if (!hoTen) fail_('Vui lòng nhập họ tên.');
      const vaiTro = input.vaiTro === CFG.ADMIN ? CFG.ADMIN : CFG.MEMBER;
      const chuyenDe = text_(input.chuyenDe, 300);
      const active = input.kichHoat !== false;
      const existing = findUser_(username);

      if (input.isNew) {
        if (existing) fail_('Tên đăng nhập đã tồn tại.');
        const pw = tempPassword_();
        insertUser_({ username: username, hoTen: hoTen, vaiTro: vaiTro, chuyenDe: chuyenDe }, pw);
        log_(me.username, 'Tạo tài khoản', '', '@' + username + ' (' + vaiTro + ')');
        return { tempPassword: pw };
      }

      if (!existing) fail_('Không tìm thấy tài khoản.');
      if (existing.username === me.username && (vaiTro !== CFG.ADMIN || !active)) {
        fail_('Bạn không thể tự hạ quyền hoặc tự khóa tài khoản của chính mình.');
      }
      existing.hoTen = hoTen;
      existing.vaiTro = vaiTro;
      existing.chuyenDe = chuyenDe;
      existing.kichHoat = active ? 'TRUE' : 'FALSE';
      putObj_(sh_(CFG.SHEET_USERS), existing._row, USER_COLS, existing);
      log_(me.username, 'Sửa tài khoản', '', '@' + username + (active ? '' : ' (đã khóa)'));
      return { user: publicUser_(existing) };
    });
  });
}

function apiResetPassword(token, username) {
  return run_(function () {
    return withLock_(function () {
      const me = auth_(token, { admin: true });
      const u = findUser_(String(username || '').toLowerCase());
      if (!u) fail_('Không tìm thấy tài khoản.');
      const pw = tempPassword_();
      setPassword_(u, pw, true);
      CacheService.getScriptCache().remove('f_' + u.username);
      log_(me.username, 'Đặt lại mật khẩu', '', '@' + u.username);
      return { tempPassword: pw };
    });
  });
}

function apiGetLog(token) {
  return run_(function () {
    auth_(token, { admin: true });
    const s = sh_(CFG.SHEET_LOG);
    const last = s.getLastRow();
    if (last < 2) return [];
    const n = Math.min(300, last - 1);
    return s.getRange(last - n + 1, 1, n, 5).getValues().reverse().map(function (r) {
      return { t: norm_(r[0]), u: norm_(r[1]), a: norm_(r[2]), id: norm_(r[3]), d: norm_(r[4]) };
    });
  });
}

/* ======================= BẢO MẬT ======================= */

function auth_(token, opts) {
  opts = opts || {};
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new Error('AUTH');
  const cache = CacheService.getScriptCache();
  const key = 's_' + token;
  const raw = cache.get(key);
  if (!raw) throw new Error('AUTH');
  const sess = JSON.parse(raw);
  const user = findUser_(sess.u);
  // Tài khoản bị khóa hoặc mật khẩu đã đổi/đặt lại => phiên cũ mất hiệu lực
  if (!user || !isTrue_(user.kichHoat) || user.hash.slice(0, 16) !== sess.h) {
    cache.remove(key);
    throw new Error('AUTH');
  }
  // Hết phiên nếu không thao tác quá IDLE_MINUTES (kiểm tra ở máy chủ, không chỉ ở trình duyệt)
  const nowMs = Date.now();
  if (sess.t && nowMs - sess.t > (CFG.IDLE_MINUTES + 1) * 60000) {
    cache.remove(key);
    throw new Error('AUTH');
  }
  sess.t = nowMs;
  cache.put(key, JSON.stringify(sess), CFG.SESSION_HOURS * 3600);
  if (isTrue_(user.doiMatKhau) && !opts.allowMustChange) throw new Error('MUSTCHANGE');
  if (opts.admin && user.vaiTro !== CFG.ADMIN) fail_('Bạn không có quyền thực hiện thao tác này.');
  return user;
}

function newSession_(user) {
  const token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').toLowerCase();
  CacheService.getScriptCache().put('s_' + token, JSON.stringify({ u: user.username, h: user.hash.slice(0, 16), t: Date.now() }),
    CFG.SESSION_HOURS * 3600);
  return token;
}

function pepper_() {
  const p = PropertiesService.getScriptProperties().getProperty('PEPPER');
  if (!p) fail_('Hệ thống chưa được cài đặt (chưa chạy hàm setup).');
  return p;
}

function hash_(pw, salt) {
  const key = pepper_();
  let h = salt + ':' + pw;
  for (let i = 0; i < CFG.HASH_ROUNDS; i++) {
    h = Utilities.base64Encode(Utilities.computeHmacSha256Signature(h + salt, key, Utilities.Charset.UTF_8));
  }
  return h;
}

function setPassword_(u, pw, mustChange) {
  u.salt = randomString_(24, PW_CHARS);
  u.hash = hash_(pw, u.salt);
  u.doiMatKhau = mustChange ? 'TRUE' : 'FALSE';
  putObj_(sh_(CFG.SHEET_USERS), u._row, USER_COLS, u);
}

function checkPolicy_(pw) {
  pw = String(pw || '');
  if (pw.length < 8 || pw.length > 100 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    fail_('Mật khẩu cần ít nhất 8 ký tự, gồm cả chữ và số.');
  }
}

function randomString_(len, chars) {
  let out = '';
  while (out.length < len) {
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,
      Utilities.getUuid() + Math.random() + Date.now());
    for (let i = 0; i < bytes.length && out.length < len; i++) out += chars.charAt((bytes[i] + 256) % chars.length);
  }
  return out;
}

function tempPassword_() {
  return randomString_(6, 'abcdefghjkmnpqrstuvwxyz') + randomString_(4, '23456789');
}

function insertUser_(u, pw) {
  const salt = randomString_(24, PW_CHARS);
  const obj = {
    username: u.username, hoTen: u.hoTen, vaiTro: u.vaiTro, chuyenDe: u.chuyenDe || '',
    salt: salt, hash: hash_(pw, salt), kichHoat: 'TRUE', doiMatKhau: 'TRUE', taoLuc: now_(), dangNhapCuoi: ''
  };
  appendValues_(sh_(CFG.SHEET_USERS), USER_COLS.map(function (c) { return cell_(obj[c]); }));
}

function publicUser_(u) {
  return {
    username: u.username, hoTen: u.hoTen, vaiTro: u.vaiTro, chuyenDe: u.chuyenDe,
    kichHoat: isTrue_(u.kichHoat), dangNhapCuoi: u.dangNhapCuoi
  };
}

/* ======================= KIỂM TRA DỮ LIỆU ======================= */

function cleanRecord_(i, isCreate) {
  const o = {};
  if (isCreate || i.hoTen !== undefined) {
    o.hoTen = text_(i.hoTen, 120);
    if (!o.hoTen) fail_('Vui lòng nhập họ và tên.');
  }
  if (isCreate || i.chuyenDe !== undefined) {
    o.chuyenDe = text_(i.chuyenDe, 200);
    if (!o.chuyenDe) fail_('Vui lòng nhập tên chuyên đề.');
  }
  if (isCreate || i.trangThai !== undefined) {
    o.trangThai = i.trangThai || CFG.STATUSES[0];
    if (CFG.STATUSES.indexOf(o.trangThai) < 0) fail_('Trạng thái không hợp lệ.');
  }
  if (isCreate || i.uuTien !== undefined) {
    o.uuTien = i.uuTien || CFG.PRIORITIES[1];
    if (CFG.PRIORITIES.indexOf(o.uuTien) < 0) fail_('Mức ưu tiên không hợp lệ.');
  }
  ['ngayNhan', 'hanXuLy'].forEach(function (k) {
    if (isCreate || i[k] !== undefined) {
      const v = String(i[k] || '').trim();
      if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) fail_('Ngày không hợp lệ.');
      o[k] = v;
    }
  });
  if (isCreate || i.ghiChu !== undefined) o.ghiChu = String(i.ghiChu == null ? '' : i.ghiChu).trim().slice(0, 2000);
  return o;
}

function checkDates_(r) {
  if (r.ngayNhan && r.hanXuLy && r.hanXuLy < r.ngayNhan) fail_('Hạn xử lý phải sau ngày nhận.');
}

function checkAssignee_(username) {
  const u = findUser_(String(username).toLowerCase());
  if (!u || !isTrue_(u.kichHoat)) fail_('Người phụ trách không hợp lệ hoặc đã bị khóa.');
  return u.username;
}

function nextId_() {
  const p = PropertiesService.getScriptProperties();
  const n = Number(p.getProperty('SEQ') || 0) + 1;
  p.setProperty('SEQ', String(n));
  return 'HS-' + String(n).padStart(4, '0');
}

/* ======================= TIỆN ÍCH SHEET ======================= */

function ss_() {
  const id = PropertiesService.getScriptProperties().getProperty('SS_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
}

function sh_(name) {
  const s = ss_().getSheetByName(name);
  if (!s) fail_('Hệ thống chưa được cài đặt (chưa chạy hàm setup).');
  return s;
}

function ensureSheet_(ss, name, headers) {
  let s = ss.getSheetByName(name);
  if (!s) s = ss.insertSheet(name);
  s.getRange(1, 1, s.getMaxRows(), headers.length).setNumberFormat('@'); // lưu dạng văn bản
  s.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#e8eefc');
  s.setFrozenRows(1);
  return s;
}

function readAll_(name, cols) {
  const s = sh_(name);
  const n = s.getLastRow() - 1;
  if (n < 1) return [];
  return s.getRange(2, 1, n, cols.length).getValues().map(function (r, i) {
    const o = { _row: i + 2 };
    cols.forEach(function (c, j) { o[c] = norm_(r[j]); });
    return o;
  }).filter(function (o) { return o[cols[0]] !== ''; });
}

function findRow_(sheet, key) {
  if (!key) return 0;
  const last = sheet.getLastRow();
  if (last < 2) return 0;
  const hit = sheet.getRange(2, 1, last - 1, 1).createTextFinder(String(key))
    .matchEntireCell(true).matchCase(false).findNext();
  return hit ? hit.getRow() : 0;
}

function findUser_(username) {
  const s = sh_(CFG.SHEET_USERS);
  const row = findRow_(s, String(username || '').toLowerCase());
  return row ? getObj_(s, row, USER_COLS) : null;
}

function getObj_(sheet, row, cols) {
  const v = sheet.getRange(row, 1, 1, cols.length).getValues()[0];
  const o = { _row: row };
  cols.forEach(function (c, i) { o[c] = norm_(v[i]); });
  return o;
}

function putObj_(sheet, row, cols, o) {
  sheet.getRange(row, 1, 1, cols.length).setValues([cols.map(function (c) { return cell_(o[c]); })]);
}

function appendValues_(sheet, values) {
  const r = sheet.getLastRow() + 1;
  if (r > sheet.getMaxRows()) {
    sheet.insertRowsAfter(sheet.getMaxRows(), 200);
    sheet.getRange(r, 1, 200, sheet.getMaxColumns()).setNumberFormat('@');
  }
  sheet.getRange(r, 1, 1, values.length).setValues([values]);
  return r;
}

function log_(user, action, id, detail) {
  try {
    sh_(CFG.SHEET_LOG).appendRow([now_(), user, action, id, detail].map(cell_));
  } catch (e) {
    console.error(e);
  }
}

/* ======================= TIỆN ÍCH CHUNG ======================= */

function run_(fn) {
  try {
    return { ok: true, data: fn() };
  } catch (e) {
    const msg = String((e && e.message) || e);
    if (msg === 'AUTH') return { ok: false, auth: true, error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
    if (msg === 'MUSTCHANGE') return { ok: false, mustChange: true, error: 'Bạn cần đổi mật khẩu trước khi tiếp tục.' };
    if (msg.indexOf('USER:') === 0) return { ok: false, error: msg.slice(5) };
    console.error(e);
    return { ok: false, error: 'Có lỗi phía máy chủ. Vui lòng thử lại sau ít phút.' };
  }
}

function fail_(m) { throw new Error('USER:' + m); }

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) fail_('Hệ thống đang bận, vui lòng thử lại.');
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Chặn công thức độc hại khi ghi vào Sheet (=, +, -, @ ở đầu). */
function cell_(v) {
  let s = (v === null || v === undefined) ? '' : String(v);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function norm_(v) {
  if (v instanceof Date) {
    const hasTime = v.getHours() || v.getMinutes() || v.getSeconds();
    return Utilities.formatDate(v, CFG.TZ, hasTime ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
  }
  const s = (v === null || v === undefined) ? '' : String(v);
  // Ô định dạng văn bản giữ nguyên dấu ' do cell_() thêm vào, nên bỏ đi khi đọc ra.
  return /^'[=+\-@]/.test(s) ? s.slice(1) : s;
}

function text_(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }
function isTrue_(v) { return String(v).toUpperCase() === 'TRUE'; }
function strip_(o) { const c = Object.assign({}, o); delete c._row; return c; }
function now_() { return Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss'); }
/** Mốc thời gian có mili giây, dùng để phát hiện hai người cùng sửa một hồ sơ. */
function stamp_() { return Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd HH:mm:ss.SSS'); }
function today_() { return Utilities.formatDate(new Date(), CFG.TZ, 'yyyy-MM-dd'); }
