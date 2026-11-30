'use strict';
// Cấu hình và hằng số nghiệp vụ dùng chung.
const path = require('node:path');

const TZ = 'Asia/Ho_Chi_Minh';
/** Chức vụ trong đội. */
const CV = { DT: 'Đội trưởng', DP: 'Đội phó', CB: 'Cán bộ' };
/** Trạng thái cán bộ. */
const DANG = 'dang_cong_tac', DI = 'da_chuyen_di';

/**
 * Cấu hình chạy: lấy từ biến môi trường, `over` ghi đè (dùng cho kiểm thử).
 * @param {object} [over] ví dụ `{ DB_PATH: "/tmp/thu.db" }`
 */
function loadConfig(over) {
  const env = process.env;
  return Object.assign({
    PORT: Number(env.PORT || 3000),
    HOST: env.HOST || '0.0.0.0',
    DB_PATH: env.DB_PATH || path.join(__dirname, '..', 'data', 'phancong.db'),
    TRUST_PROXY: env.TRUST_PROXY === '1', // tin X-Real-IP khi đứng sau reverse proxy (nginx) trên cùng máy
    PUBLIC_DIR: path.join(__dirname, '..', 'public'),
    ADMIN: 'quan_tri', GUEST: 'khach',
    ADMIN_USER: 'quantri', GUEST_USER: 'khach',
    ADMIN_SESSION_HOURS: 6,   // quản trị: tối đa 6 giờ mỗi phiên
    ADMIN_IDLE_MINUTES: 15,   // và tự đăng xuất sau 15 phút không thao tác
    GUEST_HOURS: 12,          // khách (không ghi nhớ)
    GUEST_REMEMBER_DAYS: 30,  // khách (có ghi nhớ)
    MAX_FAILS: 5,             // số lần sai mật khẩu (theo IP + tên đăng nhập) trước khi tạm khóa
    MAX_FAILS_IP: 30,         // tổng số lần sai từ một IP
    LOCK_MINUTES: 15,
    KEEP_BACKUPS: 10,
    MAX_BODY: 5e6             // byte
  }, over);
}

module.exports = { TZ, CV, DANG, DI, loadConfig };
