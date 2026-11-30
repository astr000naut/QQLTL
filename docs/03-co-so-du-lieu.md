# 3. Cơ sở dữ liệu

- Hệ quản trị: SQLite qua `node:sqlite` (`DatabaseSync`).
- Tệp: biến môi trường `DB_PATH`. Bản chạy thật dùng `/var/lib/qltl/phancong.db`; khi chạy thử mặc định là `app/data/phancong.db`.
- Chế độ: `journal_mode = WAL`, `synchronous = NORMAL`, `foreign_keys = ON`. Vì vậy cạnh tệp `.db` luôn có `-wal` và `-shm`; **không** sao chép riêng tệp `.db` khi dịch vụ đang chạy (xem [06](06-van-hanh.md)).
- Schema được tạo bằng `CREATE TABLE IF NOT EXISTS` ở đầu `server.js` mỗi lần khởi động; DB của bản cũ được nâng cấp tự động (xem 3.5).

## 3.1. Sơ đồ quan hệ

```mermaid
erDiagram
    phong_ban ||--o{ doi : "có (RESTRICT)"
    doi ||--o{ can_bo : "có (RESTRICT)"
    doi ||--o{ chuyen_de_doi : "phụ trách (RESTRICT)"
    chuyen_de ||--|{ chuyen_de_doi : "do (CASCADE)"
    chuyen_de ||--o{ phan_cong : "gồm (CASCADE)"
    can_bo ||--o{ phan_cong : "tham gia (CASCADE)"
    can_bo ||--o{ qua_trinh_cong_tac : "có (CASCADE)"
    doi |o--o{ qua_trinh_cong_tac : "tu_doi_id / den_doi_id (SET NULL)"

    phong_ban {
        int id PK
        text ten UK
        text viet_tat
        int thu_tu
    }
    doi {
        int id PK
        int phong_ban_id FK
        text ten UK
        int thu_tu
    }
    can_bo {
        int id PK
        text ma_cb UK
        int doi_id FK
        text ho_ten
        text chuc_vu
        text trang_thai
        int thu_tu
    }
    qua_trinh_cong_tac {
        int id PK
        int can_bo_id FK
        text ngay
        text loai
        int tu_doi_id FK
        int den_doi_id FK
        text so_quyet_dinh
        text ly_do
    }
    chuyen_de {
        int id PK
        text ma UK
        text ten
        text linh_vuc
        text ghi_chu
    }
    chuyen_de_doi {
        int chuyen_de_id PK
        int doi_id PK
        int chu_quan
        int thu_tu
    }
    phan_cong {
        int chuyen_de_id PK
        int can_bo_id PK
        text vai_tro
    }
```

Các bảng hệ thống `users`, `sessions`, `log`, `meta` không có khóa ngoại.

## 3.2. Bảng nghiệp vụ

### `phong_ban`
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | |
| `ten` | TEXT | NOT NULL, UNIQUE | Tên phòng (≤ 120 ký tự, cắt ở API) |
| `viet_tat` | TEXT | NOT NULL, mặc định `''` | Viết tắt (≤ 20 ký tự) |
| `thu_tu` | INTEGER | mặc định 0 | Thứ tự hiển thị; thêm mới = số phòng hiện có + 1 |

### `doi`
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `phong_ban_id` | INTEGER | FK → `phong_ban.id` ON DELETE RESTRICT | |
| `ten` | TEXT | NOT NULL, **UNIQUE toàn bảng** | Tên đội |
| `thu_tu` | INTEGER | | Thứ tự trong phòng |

### `can_bo`
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `ma_cb` | TEXT | NOT NULL, UNIQUE, `COLLATE NOCASE` | Mã cán bộ (≤ 30 ký tự: chữ, số, `. _ / -`). Tự cấp `CB0001`… nếu bỏ trống. |
| `doi_id` | INTEGER | FK → `doi.id` ON DELETE RESTRICT; **NULL khi đã chuyển đi** | Đội hiện tại |
| `ho_ten` | TEXT | NOT NULL (được trùng) | |
| `chuc_vu` | TEXT | CHECK IN (`DT`,`DP`,`CB`), mặc định `CB` | Chức vụ hiện tại (với người đã chuyển đi: chức vụ cuối cùng) |
| `trang_thai` | TEXT | CHECK IN (`dang_cong_tac`,`da_chuyen_di`) | |
| `thu_tu` | INTEGER | | Thứ tự trong đội |

Ràng buộc bảng: `CHECK ((trang_thai = 'dang_cong_tac') = (doi_id IS NOT NULL))`. Người đang công tác luôn có đội; người đã chuyển đi không có đội.

### `qua_trinh_cong_tac`: lịch sử công tác của cán bộ
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | INTEGER | PK | Thứ tự ghi |
| `can_bo_id` | INTEGER | FK → `can_bo` ON DELETE CASCADE | |
| `ngay` | TEXT | `YYYY-MM-DD`; **NULL với `khoi_tao`** | Ngày hiệu lực |
| `loai` | TEXT | CHECK IN (`khoi_tao`,`tiep_nhan`,`dieu_chuyen`,`chuc_vu`,`chuyen_di`) | Bắt đầu theo dõi / Tiếp nhận / Điều chuyển / Thay đổi chức vụ / Chuyển khỏi đơn vị |
| `tu_doi_id`, `den_doi_id` | INTEGER | FK → `doi` ON DELETE SET NULL | Đội cũ / đội mới (để tạo liên kết, lọc theo đội) |
| `tu_doi`, `tu_phong`, `tu_chuc_vu` | TEXT | mặc định `''` | Vị trí cũ, **chụp lại tên tại thời điểm ghi** |
| `den_doi`, `den_phong`, `den_chuc_vu` | TEXT | mặc định `''` | Vị trí mới |
| `so_quyet_dinh`, `ly_do`, `ghi_chu` | TEXT | ≤ 100 / 200 / 1000 ký tự | Lý do bắt buộc với `chuyen_di` |
| `nguoi_ghi`, `ghi_luc` | TEXT | | Tài khoản và thời điểm ghi (giờ VN) |

Chỉ mục: `idx_qt_cb(can_bo_id)`. Thứ tự hiển thị: dòng không có ngày trước, rồi theo `ngay`, `id`.

| Loại | Vị trí cũ | Vị trí mới | Sinh ra khi |
|---|---|---|---|
| `khoi_tao` | trống | đội, chức vụ lúc bắt đầu theo dõi | Nâng cấp DB cũ; nhập Excel lần đầu (người chưa có mã trong DB) |
| `tiep_nhan` | trống | đội, chức vụ | Thêm cán bộ; tiếp nhận trở lại; nhập Excel đổi “Đã chuyển đi” → đang công tác |
| `dieu_chuyen` | đội, chức vụ cũ | đội, chức vụ mới | Đổi đội (có thể kèm đổi chức vụ) |
| `chuc_vu` | chức vụ cũ | chức vụ mới (cùng đội) | Chỉ đổi chức vụ |
| `chuyen_di` | đội, chức vụ cuối | trống | Chuyển khỏi đơn vị |

### `chuyen_de`
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `ma` | TEXT | NOT NULL, UNIQUE | Mã (≤ 30 ký tự) |
| `ten` | TEXT | NOT NULL | Tên (≤ 300 ký tự) |
| `linh_vuc` | TEXT | mặc định `''` | Lĩnh vực (≤ 100 ký tự) |
| `ghi_chu` | TEXT | mặc định `''` | Ghi chú (≤ 2000 ký tự). Ở API/giao diện gọi là `mota`. |

### `chuyen_de_doi`: đội phụ trách chuyên đề
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `chuyen_de_id` | INTEGER | PK, FK → `chuyen_de` ON DELETE CASCADE | |
| `doi_id` | INTEGER | PK, FK → `doi` ON DELETE RESTRICT | |
| `chu_quan` | INTEGER | mặc định 0 | `1` = đội chủ trì (luôn là đội đầu tiên) |
| `thu_tu` | INTEGER | | Thứ tự 0, 1, 2… |

Chỉ mục: `idx_cdd_doi(doi_id)`.

### `phan_cong`: cán bộ phụ trách chuyên đề
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `chuyen_de_id` | INTEGER | PK, FK → `chuyen_de` ON DELETE CASCADE | |
| `can_bo_id` | INTEGER | PK, FK → `can_bo` ON DELETE CASCADE | |
| `vai_tro` | TEXT | CHECK IN (`chu_tri`,`phoi_hop`) | |

Chỉ mục: `idx_pc_cb(can_bo_id)`. Thứ tự hiển thị theo `rowid` (thứ tự thêm vào).

## 3.3. Bảng hệ thống

| Bảng | Cột | Ghi chú |
|---|---|---|
| `users` | `username` PK, `vaiTro` (`quan_tri`/`khach`), `salt`, `hash` (scrypt hex), `doiMatKhau` (0/1), `taoLuc`, `dangNhapCuoi` | Chỉ có 2 dòng: `quantri`, `khach`. |
| `sessions` | `th` PK = sha256(token), `username`, `h` = 16 ký tự đầu của `users.hash`, `created`, `last` (ms epoch), `ghiNho` | Dọn phiên quá 30 ngày mỗi 10 phút. |
| `log` | `n` PK, `t` (giờ VN, `YYYY-MM-DD HH:MM:SS`), `u` (tài khoản), `a` (hành động), `d` (chi tiết ≤ 2000 ký tự) | **Không tự dọn**; giao diện chỉ hiện 300 dòng cuối. |
| `meta` | `k` PK, `v` | Hiện chỉ có `ver`: phiên bản dữ liệu dùng cho khóa lạc quan. |

Nhật ký do hệ thống tự ghi (ví dụ khi nâng cấp dữ liệu) dùng tài khoản `he_thong`.

## 3.4. Ánh xạ tên giữa DB và API

`snapshot()` đổi tên cột cho gọn khi gửi xuống trình duyệt:

| DB | API (`apiTaiDuLieu`) |
|---|---|
| `phong_ban.viet_tat` | `pb[].vt` |
| `doi.phong_ban_id` | `doi[].pb` |
| `can_bo.ma_cb`, `doi_id`, `ho_ten`, `chuc_vu`, `trang_thai` | `cb[].ma`, `doi` (null khi đã chuyển đi), `ten`, `cv`, `tt` |
| `qua_trinh_cong_tac` | `qt[]` = `{id, cb, ngay, loai, tu:{doi, ten, pb, cv}, den:{…}, qd, lyDo, gc, luc}` |
| `chuyen_de.linh_vuc`, `ghi_chu` | `cd[].lv`, `mota` |
| `chuyen_de_doi` | `cd[].dois` = mảng id đội, đội chủ trì đứng đầu |
| `phan_cong` | `cd[].pc` = `[{cb, vt}]`, `vt`: `'c'` chủ trì / `'p'` phối hợp |

## 3.5. Thay đổi schema (migration)

Không dùng công cụ migration riêng. Mỗi lần khởi động, `server.js` chạy `CREATE TABLE IF NOT EXISTS …` rồi gọi `migrate()`. `CREATE TABLE IF NOT EXISTS` **không** thêm cột vào bảng đã có, nên mỗi lần đổi schema phải viết thêm một bước trong `migrate()`. Bước đó cần:
- tự nhận ra DB cũ (ví dụ bằng `PRAGMA table_info`) để chạy lại nhiều lần vẫn an toàn;
- sao lưu trước khi sửa;
- chạy trong một giao dịch.

### Nâng cấp 2.0 → 2.1 (mã cán bộ, trạng thái, quá trình công tác)
Chạy khi bảng `can_bo` chưa có cột `ma_cb`:
1. Nếu có cán bộ: sao lưu ra `backup/truoc-nang-cap-<thời gian>.db`.
2. `PRAGMA foreign_keys = OFF`, rồi trong một giao dịch:
   - tạo `can_bo_moi` theo schema mới;
   - chép dữ liệu, **giữ nguyên `id`** (nên `phan_cong` không phải đổi); mã cán bộ = `printf('CB%04d', id)`; trạng thái `dang_cong_tac`;
   - `DROP TABLE can_bo`, rồi đổi tên `can_bo_moi` thành `can_bo`;
   - kiểm tra `PRAGMA foreign_key_check`; có lỗi thì hủy giao dịch.
3. Mỗi cán bộ được ghi một dòng `khoi_tao` (không có ngày, ghi chú “Có từ trước khi bổ sung quá trình công tác”), và nhật ký có dòng “Nâng cấp dữ liệu”.
4. Bật lại `foreign_keys`.

Bỏ ràng buộc UNIQUE (`doi_id`, `ho_ten`) cũ là lý do phải dựng lại bảng: SQLite không xóa được ràng buộc bằng `ALTER TABLE`. Kiểm thử `testMigration` trong `test.js` dựng một DB theo schema 2.0, chạy nâng cấp hai lần rồi kiểm tra kết quả.

### Quy trình khi đổi schema lần sau
1. Thêm bước mới vào `migrate()` theo các nguyên tắc trên.
2. Thêm kiểm thử với DB theo schema cũ.
3. Thử trên bản sao DB thật trước (xem [06](06-van-hanh.md#64-cập-nhật-mã-nguồn-triển-khai-bản-mới)).
4. Cập nhật tài liệu này.

Lịch sử: bản 1.x (“Theo dõi hồ sơ”) dùng tệp `qltl.db` với mô hình hồ sơ. Bản 2.0 dùng **tệp mới** `phancong.db` thay vì migrate. Tệp cũ hiện không còn trên máy chủ.
