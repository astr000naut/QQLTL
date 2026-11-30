'use strict';
/**
 * Các bước nâng cấp lược đồ CSDL, đánh số tăng dần. Số của bước đã chạy lưu ở `PRAGMA user_version`.
 *
 * Quy tắc khi thêm bước mới:
 * - Chỉ THÊM bước mới vào cuối danh sách; không sửa bước đã phát hành (DB thật đã chạy nó rồi).
 * - Mỗi bước chạy trong một giao dịch, với `foreign_keys = OFF` (để dựng lại bảng theo 12 bước của SQLite);
 *   sau mỗi bước có `PRAGMA foreign_key_check`, lỗi thì hủy cả bước.
 * - Bước phải tự chứa: chỉ dùng SQL và hằng số trong tệp này, không gọi hàm nghiệp vụ (vì hàm nghiệp vụ sẽ thay đổi theo thời gian).
 * - DB mới tinh cũng chạy lần lượt từ bước 1, nên lược đồ hiện hành = kết quả chạy hết các bước.
 */
const DANG = 'dang_cong_tac', DI = 'da_chuyen_di';

// Bảng cán bộ từ 2.1: có mã cán bộ, trạng thái; cán bộ đang công tác luôn thuộc một đội,
// cán bộ đã chuyển khỏi đơn vị không thuộc đội nào (đội cũ lưu ở quá trình công tác).
const CAN_BO_V2 = (name) => `CREATE TABLE ${name} (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ma_cb TEXT NOT NULL UNIQUE COLLATE NOCASE,
  doi_id INTEGER REFERENCES doi(id) ON DELETE RESTRICT,
  ho_ten TEXT NOT NULL, chuc_vu TEXT NOT NULL DEFAULT 'CB' CHECK (chuc_vu IN ('DT','DP','CB')),
  trang_thai TEXT NOT NULL DEFAULT '${DANG}' CHECK (trang_thai IN ('${DANG}','${DI}')),
  thu_tu INTEGER NOT NULL DEFAULT 0,
  CHECK ((trang_thai = '${DANG}') = (doi_id IS NOT NULL))
)`;

const MIGRATIONS = [
  {
    v: 1,
    ten: 'Lược đồ 2.0: tài khoản, phòng ban, đội, cán bộ, chuyên đề, phân công',
    // Mọi lệnh đều IF NOT EXISTS: DB tạo bởi bản 2.0 (user_version = 0) chạy lại bước này không đổi gì.
    up(db) {
      db.exec(`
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
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
    }
  },
  {
    v: 2,
    ten: 'Bản 2.1: mã cán bộ, trạng thái, quá trình công tác',
    // Dựng lại bảng can_bo (giữ nguyên id nên phân công không đổi), cấp mã CB0001… theo id,
    // bỏ ràng buộc trùng họ tên trong đội, ghi dòng "Bắt đầu theo dõi" cho người đã có.
    up(db, { now }) {
      const cols = db.prepare('PRAGMA table_info(can_bo)').all().map((c) => c.name);
      let n = 0;
      if (!cols.includes('ma_cb')) { // DB do mã 2.1 chưa phát hành tạo ra đã có sẵn cột này
        n = Number(db.prepare('SELECT COUNT(*) AS n FROM can_bo').get().n);
        db.exec(CAN_BO_V2('can_bo_moi'));
        db.exec(`INSERT INTO can_bo_moi (id, ma_cb, doi_id, ho_ten, chuc_vu, trang_thai, thu_tu)
                 SELECT id, printf('CB%04d', id), doi_id, ho_ten, chuc_vu, '${DANG}', thu_tu FROM can_bo`);
        db.exec('DROP TABLE can_bo');
        db.exec('ALTER TABLE can_bo_moi RENAME TO can_bo');
      }
      db.exec(`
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
CREATE INDEX IF NOT EXISTS idx_qt_cb ON qua_trinh_cong_tac(can_bo_id);`);
      if (n) {
        db.prepare(`INSERT INTO qua_trinh_cong_tac (can_bo_id, ngay, loai, den_doi_id, den_doi, den_phong, den_chuc_vu, ghi_chu, nguoi_ghi, ghi_luc)
          SELECT c.id, NULL, 'khoi_tao', c.doi_id, d.ten, p.ten, c.chuc_vu, 'Có từ trước khi bổ sung quá trình công tác', 'he_thong', ?
          FROM can_bo c JOIN doi d ON d.id = c.doi_id JOIN phong_ban p ON p.id = d.phong_ban_id ORDER BY c.id`).run(now);
        db.prepare('INSERT INTO log (t, u, a, d) VALUES (?,?,?,?)').run(now, 'he_thong', 'Nâng cấp dữ liệu',
          'Bổ sung mã cán bộ (cấp tự động CB0001…), trạng thái và quá trình công tác cho ' + n + ' cán bộ');
      }
      return n ? 'cấp mã cho ' + n + ' cán bộ' : '';
    }
  },
  {
    v: 3,
    ten: 'Bản 2.3: ngày bắt đầu phân công, lịch sử phân công chuyên đề',
    // phan_cong.tu_ngay: ngày bắt đầu phụ trách (NULL với phân công có từ trước bản 2.3).
    // lich_su_phan_cong: các lượt phân công đã kết thúc; giữ mã, tên chuyên đề để vẫn đọc được khi chuyên đề bị xóa.
    up(db) {
      const cols = db.prepare('PRAGMA table_info(phan_cong)').all().map((c) => c.name);
      if (!cols.includes('tu_ngay')) db.exec('ALTER TABLE phan_cong ADD COLUMN tu_ngay TEXT');
      db.exec(`
CREATE TABLE IF NOT EXISTS lich_su_phan_cong (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  can_bo_id INTEGER NOT NULL REFERENCES can_bo(id) ON DELETE CASCADE,
  chuyen_de_id INTEGER REFERENCES chuyen_de(id) ON DELETE SET NULL,
  cd_ma TEXT NOT NULL, cd_ten TEXT NOT NULL,
  vai_tro TEXT NOT NULL CHECK (vai_tro IN ('chu_tri','phoi_hop')),
  tu_ngay TEXT,            -- NULL: không rõ (phân công có từ trước bản 2.3)
  den_ngay TEXT NOT NULL,  -- ngày kết thúc phụ trách
  ly_do TEXT NOT NULL DEFAULT '', nguoi_ghi TEXT NOT NULL DEFAULT '', ghi_luc TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_lspc_cb ON lich_su_phan_cong(can_bo_id);
CREATE INDEX IF NOT EXISTS idx_lspc_cd ON lich_su_phan_cong(chuyen_de_id);`);
      return '';
    }
  }
];

/**
 * Chạy các bước chưa chạy. Nếu DB đã có dữ liệu thì sao lưu trước bằng `backup()`.
 * @returns {string[]} mô tả các bước đã chạy (rỗng nếu không có gì).
 */
function migrate(db, { tx, now, backup }) {
  const cur = Number(db.prepare('PRAGMA user_version').get().user_version);
  const pending = MIGRATIONS.filter((m) => m.v > cur);
  if (!pending.length) return [];
  const hasTables = db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").get().n > 0;
  if (hasTables) backup();
  const done = [];
  db.exec('PRAGMA foreign_keys = OFF');
  try {
    for (const m of pending) {
      tx(() => {
        const note = m.up(db, { now: now() });
        const bad = db.prepare('PRAGMA foreign_key_check').all();
        if (bad.length) throw new Error('Nâng cấp dữ liệu bước ' + m.v + ' lỗi khóa ngoại: ' + JSON.stringify(bad.slice(0, 5)));
        db.exec('PRAGMA user_version = ' + m.v);
        done.push(m.v + '. ' + m.ten + (note ? ' (' + note + ')' : ''));
      });
    }
  } finally {
    db.exec('PRAGMA foreign_keys = ON');
  }
  return done;
}

module.exports = { MIGRATIONS, migrate, LATEST: MIGRATIONS[MIGRATIONS.length - 1].v };
