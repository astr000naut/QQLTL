# 3. Cơ sở dữ liệu

- Hệ quản trị: SQLite qua `node:sqlite` (`DatabaseSync`).
- Tệp: biến môi trường `DB_PATH`. Bản chạy thật dùng `/var/lib/qltl/phancong.db`; khi chạy thử mặc định là `app/data/phancong.db`.
- Chế độ: `journal_mode = WAL`, `synchronous = NORMAL`, `foreign_keys = ON`. Vì vậy cạnh tệp `.db` luôn có `-wal` và `-shm`; **không** sao chép riêng tệp `.db` khi dịch vụ đang chạy (xem [06](06-van-hanh.md)).
- Lược đồ được tạo và nâng cấp bằng các bước đánh số trong `app/src/db/migrations.js`. Mỗi lần khởi động, bước nào chưa chạy thì chạy (xem 3.5). Số bước đã chạy lưu ở `PRAGMA user_version`; bản 2.1 là `2`.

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
    can_bo ||--o{ lich_su_phan_cong : "đã từng phụ trách (CASCADE)"
    chuyen_de |o--o{ lich_su_phan_cong : "chuyen_de_id (SET NULL)"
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
        text tu_ngay
    }
    lich_su_phan_cong {
        int id PK
        int can_bo_id FK
        int chuyen_de_id FK
        text cd_ma
        text cd_ten
        text vai_tro
        text tu_ngay
        text den_ngay
        text ly_do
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
| `tu_ngay` | TEXT | có thể NULL | Ngày bắt đầu phụ trách `YYYY-MM-DD` (bản 2.3). NULL với phân công có từ trước bản 2.3. Sửa chuyên đề mà giữ nguyên người và vai trò thì giữ ngày cũ. |

Chỉ mục: `idx_pc_cb(can_bo_id)`. Thứ tự hiển thị theo `rowid` (thứ tự thêm vào).

### `lich_su_phan_cong`: các lượt phụ trách chuyên đề đã kết thúc (bản 2.3)
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | INTEGER | PK, AUTOINCREMENT | |
| `can_bo_id` | INTEGER | NOT NULL, FK → `can_bo` ON DELETE CASCADE | Xóa cán bộ (nhập nhầm) thì xóa theo |
| `chuyen_de_id` | INTEGER | FK → `chuyen_de` ON DELETE SET NULL | NULL khi chuyên đề đã bị xóa |
| `cd_ma`, `cd_ten` | TEXT | NOT NULL | Mã, tên chuyên đề **tại thời điểm kết thúc** (vẫn đọc được khi chuyên đề bị xóa) |
| `vai_tro` | TEXT | CHECK IN (`chu_tri`,`phoi_hop`) | |
| `tu_ngay` | TEXT | có thể NULL | Lấy từ `phan_cong.tu_ngay`; NULL nếu không rõ hoặc sau ngày kết thúc |
| `den_ngay` | TEXT | NOT NULL | Ngày kết thúc: ngày hiệu lực của điều chuyển / chuyển đi; ngày thao tác với các trường hợp khác |
| `ly_do` | TEXT | | “Điều chuyển sang <đội>”, “Chuyển khỏi đơn vị: <lý do>”, “Gỡ khỏi chuyên đề”, “Đổi vai trò”, “Chuyên đề bị xóa”, “Cập nhật từ file Excel” |
| `nguoi_ghi`, `ghi_luc` | TEXT | | Tài khoản và thời điểm ghi |

Chỉ mục: `idx_lspc_cb(can_bo_id)`, `idx_lspc_cd(chuyen_de_id)`. Mọi chỗ gỡ phân công đều đi qua `endPc()` trong `src/qua-trinh.js` (chép sang bảng này rồi mới xóa khỏi `phan_cong`); riêng xóa cán bộ thì không ghi lịch sử.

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
| `phan_cong` | `cd[].pc` = `[{cb, vt, tu}]`, `vt`: `'c'` chủ trì / `'p'` phối hợp; `tu`: ngày bắt đầu (`''` nếu không rõ) |
| `lich_su_phan_cong` | `ls[]` = `{id, cb, cd (null nếu đã xóa), ma, ten, vt, tu, den, lyDo}`, mới nhất trước |

## 3.5. Thay đổi schema (migration)

Các bước nâng cấp nằm trong mảng `MIGRATIONS` của `app/src/db/migrations.js`. Mỗi bước có số `v` tăng dần. Khi mở DB, `openStore()` gọi `migrate()`, hàm này:
1. đọc `PRAGMA user_version` (DB mới tinh và DB tạo bởi bản 2.0 đều là `0`);
2. nếu còn bước chưa chạy **và** DB đã có bảng: sao lưu ra `backup/truoc-nang-cap-<thời gian>.db`, rồi in ra màn hình các bước đã chạy và đường dẫn bản sao lưu;
3. đặt `PRAGMA foreign_keys = OFF`, rồi chạy từng bước **trong một giao dịch riêng**: `up(db)`, sau đó `PRAGMA foreign_key_check` (có lỗi thì hủy bước), sau đó `PRAGMA user_version = v`;
4. bật lại `foreign_keys`.

DB mới tinh cũng chạy lần lượt từ bước 1. Vì vậy lược đồ hiện hành là kết quả chạy hết các bước, không có định nghĩa bảng nào nằm ngoài `migrations.js`.

| Bước | Nội dung |
|---|---|
| 1 | Lược đồ 2.0: `users, phong_ban, doi, can_bo` (bản cũ), `chuyen_de, chuyen_de_doi, phan_cong, log, sessions, meta`, chỉ mục. Mọi lệnh đều `IF NOT EXISTS`, nên DB của bản 2.0 chạy lại bước này không thay đổi gì. |
| 2 | Bản 2.1: mã cán bộ, trạng thái, quá trình công tác (chi tiết bên dưới). |
| 3 | Bản 2.3: `ALTER TABLE phan_cong ADD COLUMN tu_ngay` (bỏ qua nếu đã có), tạo bảng `lich_su_phan_cong` và hai chỉ mục. Không đổi dữ liệu có sẵn. |

### Bước 2: nâng cấp 2.0 → 2.1 (mã cán bộ, trạng thái, quá trình công tác)
1. Nếu bảng `can_bo` chưa có cột `ma_cb`:
   - tạo `can_bo_moi` theo lược đồ mới;
   - chép dữ liệu, **giữ nguyên `id`** (nên `phan_cong` không phải đổi); mã cán bộ = `printf('CB%04d', id)`; trạng thái `dang_cong_tac`;
   - `DROP TABLE can_bo`, rồi đổi tên `can_bo_moi` thành `can_bo`.

   Nếu đã có cột `ma_cb` (DB do mã 2.1 lúc chưa phát hành tạo ra) thì bỏ qua phần này.
2. Tạo bảng `qua_trinh_cong_tac` và chỉ mục `idx_qt_cb`.
3. Nếu vừa dựng lại bảng và có cán bộ: mỗi người được ghi một dòng `khoi_tao` (không có ngày, ghi chú “Có từ trước khi bổ sung quá trình công tác”), và nhật ký có dòng “Nâng cấp dữ liệu”.

Lý do phải dựng lại bảng là bỏ ràng buộc UNIQUE (`doi_id`, `ho_ten`) cũ: SQLite không xóa được ràng buộc bằng `ALTER TABLE`. Kiểm thử ở `test/nang-cap.test.js`: dựng một DB theo lược đồ 2.0, chạy nâng cấp hai lần rồi kiểm tra kết quả; ngoài ra kiểm tra DB mới tinh.

### Quy trình khi đổi lược đồ lần sau
1. **Thêm** một phần tử `{ v: 4, ten, up(db, { now }) { … } }` vào cuối `MIGRATIONS`. Không sửa bước đã phát hành, vì DB thật đã chạy nó rồi.
2. Bước phải tự chứa: chỉ dùng SQL và hằng số trong `migrations.js`, không gọi hàm nghiệp vụ (vì các hàm đó còn thay đổi về sau). Muốn thêm cột thì dùng `ALTER TABLE … ADD COLUMN`. Muốn đổi ràng buộc thì dựng lại bảng như bước 2.
3. Thêm kiểm thử vào `test/nang-cap.test.js` với DB ở bước trước.
4. Thử trên bản sao DB thật trước (xem [06](06-van-hanh.md#64-cập-nhật-mã-nguồn-triển-khai-bản-mới)).
5. Cập nhật mục 3.2–3.4 và bảng các bước ở trên.

Lịch sử: bản 1.x (“Theo dõi hồ sơ”) dùng tệp `qltl.db` với mô hình hồ sơ. Bản 2.0 dùng **tệp mới** `phancong.db` thay vì migrate. Tệp cũ hiện không còn trên máy chủ.
