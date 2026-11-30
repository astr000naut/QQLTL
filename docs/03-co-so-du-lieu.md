# 3. Cơ sở dữ liệu

- Hệ quản trị: SQLite qua `node:sqlite` (`DatabaseSync`).
- Tệp: biến môi trường `DB_PATH`. Bản chạy thật dùng `/var/lib/qltl/phancong.db`; khi chạy thử mặc định là `app/data/phancong.db`.
- Chế độ: `journal_mode = WAL`, `synchronous = NORMAL`, `foreign_keys = ON`. Vì vậy cạnh tệp `.db` luôn có `-wal` và `-shm`; **không** sao chép riêng tệp `.db` khi dịch vụ đang chạy (xem [06](06-van-hanh.md)).
- Schema được tạo bằng `CREATE TABLE IF NOT EXISTS` ở đầu `server.js` mỗi lần khởi động.

## 3.1. Sơ đồ quan hệ

```mermaid
erDiagram
    phong_ban ||--o{ doi : "có (RESTRICT)"
    doi ||--o{ can_bo : "có (RESTRICT)"
    doi ||--o{ chuyen_de_doi : "phụ trách (RESTRICT)"
    chuyen_de ||--|{ chuyen_de_doi : "do (CASCADE)"
    chuyen_de ||--o{ phan_cong : "gồm (CASCADE)"
    can_bo ||--o{ phan_cong : "tham gia (CASCADE)"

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
        int doi_id FK
        text ho_ten
        text chuc_vu
        int thu_tu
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
| `doi_id` | INTEGER | FK → `doi.id` ON DELETE RESTRICT | |
| `ho_ten` | TEXT | NOT NULL; UNIQUE (`doi_id`, `ho_ten`) | |
| `chuc_vu` | TEXT | CHECK IN (`DT`,`DP`,`CB`), mặc định `CB` | Đội trưởng / Đội phó / Cán bộ |
| `thu_tu` | INTEGER | | Thứ tự trong đội |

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

## 3.4. Ánh xạ tên giữa DB và API

`snapshot()` đổi tên cột cho gọn khi gửi xuống trình duyệt:

| DB | API (`apiTaiDuLieu`) |
|---|---|
| `phong_ban.viet_tat` | `pb[].vt` |
| `doi.phong_ban_id` | `doi[].pb` |
| `can_bo.doi_id`, `ho_ten`, `chuc_vu` | `cb[].doi`, `ten`, `cv` |
| `chuyen_de.linh_vuc`, `ghi_chu` | `cd[].lv`, `mota` |
| `chuyen_de_doi` | `cd[].dois` = mảng id đội, đội chủ trì đứng đầu |
| `phan_cong` | `cd[].pc` = `[{cb, vt}]`, `vt`: `'c'` chủ trì / `'p'` phối hợp |

## 3.5. Thay đổi schema (migration)

Chưa có cơ chế migration. `CREATE TABLE IF NOT EXISTS` **không** thêm cột vào bảng đã có. Khi cần đổi schema:

1. Tải bản sao lưu (hoặc làm theo [06 – Sao lưu](06-van-hanh.md#62-sao-lưu)).
2. Viết lệnh `ALTER TABLE …` chạy có điều kiện trong `server.js`, đọc phiên bản schema từ `meta` (ví dụ khóa `schema`), và tăng phiên bản sau khi chạy.
3. Thêm trường hợp kiểm thử trong `test.js`.
4. Cập nhật tài liệu này.

Lịch sử: bản 1.x (“Theo dõi hồ sơ”) dùng tệp `qltl.db` với mô hình hồ sơ. Bản 2.0 dùng **tệp mới** `phancong.db` thay vì migrate. Tệp cũ hiện không còn trên máy chủ.
