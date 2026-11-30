# 3. Cơ sở dữ liệu

- Hệ quản trị: SQLite qua `node:sqlite` (`DatabaseSync`).
- Tệp: biến môi trường `DB_PATH`. Bản chạy thật dùng `/var/lib/qltl/phancong.db`; khi chạy thử mặc định là `app/data/phancong.db`.
- Chế độ: `journal_mode = WAL`, `synchronous = NORMAL`, `foreign_keys = ON`. Vì vậy cạnh tệp `.db` luôn có `-wal` và `-shm`; **không** sao chép riêng tệp `.db` khi dịch vụ đang chạy (xem [06](06-van-hanh.md)).
- Lược đồ được tạo và nâng cấp bằng các bước đánh số trong `app/src/db/migrations.js`. Mỗi lần khởi động, bước nào chưa chạy thì chạy (xem 3.5). Số bước đã chạy lưu ở `PRAGMA user_version`; bản 2.1 là `2`, bản 2.3 là `3`, bản 2.4 là `4`.

## 3.1. Sơ đồ quan hệ

```mermaid
erDiagram
    phong_ban ||--o{ doi : "có (RESTRICT)"
    phong_ban ||--o{ can_bo : "nơi công tác (RESTRICT)"
    doi |o--o{ can_bo : "nơi công tác, có thể NULL (RESTRICT)"
    chuc_danh ||--o{ chuc_danh_can_bo : "là (RESTRICT)"
    can_bo ||--o{ chuc_danh_can_bo : "giữ (CASCADE)"
    phong_ban |o--o{ chuc_danh_can_bo : "tại (RESTRICT)"
    doi |o--o{ chuc_danh_can_bo : "tại (RESTRICT)"
    phong_ban |o--o{ chuyen_de_don_vi : "phụ trách (RESTRICT)"
    doi |o--o{ chuyen_de_don_vi : "phụ trách (RESTRICT)"
    chuyen_de ||--|{ chuyen_de_don_vi : "do (CASCADE)"
    chuyen_de ||--o{ phan_cong : "gồm (CASCADE)"
    can_bo ||--o{ phan_cong : "tham gia (CASCADE)"
    can_bo ||--o{ qua_trinh_cong_tac : "có (CASCADE)"
    can_bo ||--o{ lich_su_phan_cong : "đã từng phụ trách (CASCADE)"
    chuyen_de |o--o{ lich_su_phan_cong : "chuyen_de_id (SET NULL)"
    doi |o--o{ qua_trinh_cong_tac : "tu_doi_id / den_doi_id (SET NULL)"
    phong_ban |o--o{ qua_trinh_cong_tac : "tu_phong_id / den_phong_id (SET NULL)"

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
        int phong_ban_id FK
        int doi_id FK
        text ho_ten
        text trang_thai
        int thu_tu
    }
    chuc_danh {
        int id PK
        text ten
        text cap
        int truong
        int thu_tu
    }
    chuc_danh_can_bo {
        int id PK
        int can_bo_id FK
        int chuc_danh_id FK
        int phong_ban_id FK
        int doi_id FK
        text tu_ngay
    }
    qua_trinh_cong_tac {
        int id PK
        int can_bo_id FK
        text ngay
        text loai
        int tu_phong_id FK
        int tu_doi_id FK
        int den_phong_id FK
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
    chuyen_de_don_vi {
        int chuyen_de_id FK
        int phong_ban_id FK
        int doi_id FK
        int chu_tri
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
| `phong_ban_id` | INTEGER | FK → `phong_ban.id` ON DELETE RESTRICT; **NULL khi đã chuyển đi** | Phòng của nơi công tác (bản 2.4) |
| `doi_id` | INTEGER | FK → `doi.id` ON DELETE RESTRICT; **NULL khi trực thuộc phòng hoặc đã chuyển đi** | Đội hiện tại |
| `ho_ten` | TEXT | NOT NULL (được trùng) | |
| `trang_thai` | TEXT | CHECK IN (`dang_cong_tac`,`da_chuyen_di`) | |
| `thu_tu` | INTEGER | | Thứ tự trong đội / trong nhóm trực thuộc phòng |

Ràng buộc bảng: `CHECK ((trang_thai = 'dang_cong_tac') = (phong_ban_id IS NOT NULL))` và `CHECK (doi_id IS NULL OR phong_ban_id IS NOT NULL)`. **Nơi công tác** của người đang công tác là một đội (`doi_id` có giá trị) hoặc một phòng (cán bộ trực thuộc phòng, `doi_id` NULL). Khi có đội thì `phong_ban_id` phải là phòng của đội đó: API giữ điều này, kể cả khi đội được chuyển sang phòng khác (`apiLuuDoi` cập nhật `phong_ban_id` của cán bộ trong đội). Từ bản 2.4 bảng không còn cột `chuc_vu`; chức vụ chuyển sang `chuc_danh_can_bo`.

### `chuc_danh`: danh mục chức danh (bản 2.4)
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `ten` | TEXT | NOT NULL; UNIQUE (`cap`, `ten`) | Tên chức danh (≤ 80 ký tự), ví dụ *Trưởng phòng*, *Phụ trách* |
| `cap` | TEXT | CHECK IN (`phong`,`doi`) | Dùng cho phòng hay cho đội. Không đổi được khi đang có người giữ. |
| `truong` | INTEGER | mặc định 0 | `1` = cấp trưởng: đơn vị không có ai giữ chức danh cấp trưởng thì được cảnh báo trên sơ đồ |
| `thu_tu` | INTEGER | | Thứ tự hiển thị trong cùng cấp |

Dữ liệu ban đầu: cấp phòng *Trưởng phòng* (trưởng), *Phó Trưởng phòng*, *Phụ trách* (trưởng); cấp đội *Đội trưởng* (trưởng), *Đội phó*, *Phụ trách* (trưởng). Quản trị sửa được ở trang *Danh mục chức danh*. Nhập Excel **không** xóa danh mục.

### `chuc_danh_can_bo`: chức danh đang giữ (bản 2.4)
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `can_bo_id` | INTEGER | FK → `can_bo` ON DELETE CASCADE | |
| `chuc_danh_id` | INTEGER | FK → `chuc_danh` ON DELETE RESTRICT | |
| `phong_ban_id`, `doi_id` | INTEGER | FK ON DELETE RESTRICT; **đúng một cột có giá trị** (CHECK) | Đơn vị giữ chức danh; cấp của đơn vị phải khớp `chuc_danh.cap` (API kiểm tra) |
| `tu_ngay` | TEXT | có thể NULL | Ngày giao; NULL với đội trưởng / đội phó có từ trước bản 2.4 |

Chỉ mục: `idx_cdcb_cb`, `idx_cdcb_pb`, `idx_cdcb_doi`. Một cán bộ giữ được nhiều chức danh ở nhiều phòng, đội khác nhau (**kiêm nhiệm**, kể cả đơn vị không phải nơi công tác của mình); một đơn vị có thể có nhiều người giữ cùng một chức danh (ví dụ nhiều người *Phụ trách*). Không được giữ trùng cùng chức danh ở cùng đơn vị. Thôi chức danh thì xóa dòng và ghi `thoi_chuc_danh` vào quá trình công tác; chuyển khỏi đơn vị thì bỏ mọi chức danh.

### `qua_trinh_cong_tac`: lịch sử công tác của cán bộ
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | INTEGER | PK | Thứ tự ghi |
| `can_bo_id` | INTEGER | FK → `can_bo` ON DELETE CASCADE | |
| `ngay` | TEXT | `YYYY-MM-DD`; **NULL với `khoi_tao`** | Ngày hiệu lực |
| `loai` | TEXT | CHECK IN (`khoi_tao`,`tiep_nhan`,`dieu_chuyen`,`chuc_vu`,`chuyen_di`,`bo_nhiem`,`thoi_chuc_danh`) | Bắt đầu theo dõi / Tiếp nhận / Điều chuyển / Thay đổi chức vụ (chỉ còn ở dữ liệu trước 2.4) / Chuyển khỏi đơn vị / Giao chức danh / Thôi chức danh |
| `tu_doi_id`, `den_doi_id` | INTEGER | FK → `doi` ON DELETE SET NULL | Đội cũ / đội mới (để tạo liên kết, lọc theo đội) |
| `tu_phong_id`, `den_phong_id` | INTEGER | FK → `phong_ban` ON DELETE SET NULL | Phòng cũ / mới (bản 2.4; dòng cũ được điền theo tên phòng) |
| `tu_doi`, `tu_phong`, `tu_chuc_vu` | TEXT | mặc định `''` | Vị trí cũ, **chụp lại tên tại thời điểm ghi**. `tu_doi` trống nghĩa là trực thuộc phòng. Chức vụ lưu bằng tên (bản 2.4 đổi `DT`/`DP` cũ thành “Đội trưởng”/“Đội phó”, `CB` thành trống). |
| `den_doi`, `den_phong`, `den_chuc_vu` | TEXT | mặc định `''` | Vị trí mới |
| `so_quyet_dinh`, `ly_do`, `ghi_chu` | TEXT | ≤ 100 / 200 / 1000 ký tự | Lý do bắt buộc với `chuyen_di` |
| `nguoi_ghi`, `ghi_luc` | TEXT | | Tài khoản và thời điểm ghi (giờ VN) |

Chỉ mục: `idx_qt_cb(can_bo_id)`. Thứ tự hiển thị: dòng không có ngày trước, rồi theo `ngay`, `id`.

| Loại | Vị trí cũ | Vị trí mới | Sinh ra khi |
|---|---|---|---|
| `khoi_tao` | trống | nơi công tác, chức vụ lúc bắt đầu theo dõi | Nâng cấp DB cũ; nhập Excel lần đầu (người chưa có mã trong DB) |
| `tiep_nhan` | trống | nơi công tác | Thêm cán bộ; tiếp nhận trở lại; nhập Excel đổi “Đã chuyển đi” → đang công tác |
| `dieu_chuyen` | nơi công tác cũ | nơi công tác mới | Đổi đội, hoặc giữa đội và trực thuộc phòng |
| `chuc_vu` | chức vụ cũ | chức vụ mới (cùng đội) | Chỉ có trong dữ liệu trước bản 2.4 |
| `chuyen_di` | nơi công tác cuối; `tu_chuc_vu` = các chức danh đang giữ (“Đội trưởng Đội 1; Phụ trách Phòng B”) | trống | Chuyển khỏi đơn vị |
| `bo_nhiem` | trống | đơn vị, `den_chuc_vu` = tên chức danh | Giao chức danh (kể cả kiêm nhiệm); thêm cán bộ có chức danh; nhập Excel có chức danh mới |
| `thoi_chuc_danh` | đơn vị, `tu_chuc_vu` = tên chức danh | trống | Thôi chức danh; điều chuyển có chọn thôi chức danh; nhập Excel bỏ chức danh |

### `chuyen_de`
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | INTEGER | PK | |
| `ma` | TEXT | NOT NULL, UNIQUE | Mã (≤ 30 ký tự) |
| `ten` | TEXT | NOT NULL | Tên (≤ 300 ký tự) |
| `linh_vuc` | TEXT | mặc định `''` | Lĩnh vực (≤ 100 ký tự) |
| `ghi_chu` | TEXT | mặc định `''` | Ghi chú (≤ 2000 ký tự). Ở API/giao diện gọi là `mota`. |

### `chuyen_de_don_vi`: đơn vị (phòng hoặc đội) phụ trách chuyên đề (bản 2.4, thay `chuyen_de_doi`)
| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `chuyen_de_id` | INTEGER | FK → `chuyen_de` ON DELETE CASCADE | |
| `phong_ban_id`, `doi_id` | INTEGER | FK ON DELETE RESTRICT; **đúng một cột có giá trị** (CHECK) | Phòng (chuyên đề cấp phòng) hoặc đội |
| `chu_tri` | INTEGER | mặc định 0 | `1` = đơn vị chủ trì (luôn là đơn vị đầu tiên; mỗi chuyên đề đúng một) |
| `thu_tu` | INTEGER | | Thứ tự 0, 1, 2… |

Chỉ mục: `idx_cddv_cd`, `idx_cddv_pb`, `idx_cddv_doi`. API không cho trùng đơn vị trong cùng một chuyên đề.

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
| `can_bo.ma_cb`, `phong_ban_id`, `doi_id`, `ho_ten`, `trang_thai` | `cb[].ma`, `pb`, `doi` (null khi trực thuộc phòng / đã chuyển đi), `ten`, `tt` |
| `chuc_danh` | `chd[]` = `{id, ten, cap, tr}`, xếp cấp phòng trước, theo `thu_tu` |
| `chuc_danh_can_bo` | `kn[]` = `{id, cb, chd, dv, tu}`; `dv` là khóa đơn vị `'p3'` (phòng id 3) / `'d5'` (đội id 5) |
| `qua_trinh_cong_tac` | `qt[]` = `{id, cb, ngay, loai, tu:{pid, doi, ten, pb, cv}, den:{…}, qd, lyDo, gc, luc}`; `pid` id phòng, `doi` id đội, `ten` tên đội, `pb` tên phòng |
| `chuyen_de.linh_vuc`, `ghi_chu` | `cd[].lv`, `mota` |
| `chuyen_de_don_vi` | `cd[].dv` = mảng khóa đơn vị `'p…'` / `'d…'`, đơn vị chủ trì đứng đầu |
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
| 4 | Bản 2.4: cán bộ trực thuộc phòng, danh mục chức danh, kiêm nhiệm, chuyên đề của phòng (chi tiết bên dưới). |

### Bước 2: nâng cấp 2.0 → 2.1 (mã cán bộ, trạng thái, quá trình công tác)
1. Nếu bảng `can_bo` chưa có cột `ma_cb`:
   - tạo `can_bo_moi` theo lược đồ mới;
   - chép dữ liệu, **giữ nguyên `id`** (nên `phan_cong` không phải đổi); mã cán bộ = `printf('CB%04d', id)`; trạng thái `dang_cong_tac`;
   - `DROP TABLE can_bo`, rồi đổi tên `can_bo_moi` thành `can_bo`.

   Nếu đã có cột `ma_cb` (DB do mã 2.1 lúc chưa phát hành tạo ra) thì bỏ qua phần này.
2. Tạo bảng `qua_trinh_cong_tac` và chỉ mục `idx_qt_cb`.
3. Nếu vừa dựng lại bảng và có cán bộ: mỗi người được ghi một dòng `khoi_tao` (không có ngày, ghi chú “Có từ trước khi bổ sung quá trình công tác”), và nhật ký có dòng “Nâng cấp dữ liệu”.

Lý do phải dựng lại bảng là bỏ ràng buộc UNIQUE (`doi_id`, `ho_ten`) cũ: SQLite không xóa được ràng buộc bằng `ALTER TABLE`. Kiểm thử ở `test/nang-cap.test.js`: dựng một DB theo lược đồ 2.0, chạy nâng cấp hai lần rồi kiểm tra kết quả; ngoài ra kiểm tra DB mới tinh.

### Bước 4: nâng cấp 2.3 → 2.4 (phòng, chức danh, kiêm nhiệm)
1. Tạo `chuc_danh` với 6 chức danh mặc định; tạo `chuc_danh_can_bo`. Mỗi cán bộ đang công tác có `chuc_vu` = `DT` / `DP` được giao chức danh *Đội trưởng* / *Đội phó* tại đội của mình, `tu_ngay` NULL.
2. Dựng lại `can_bo` (giữ `id`): thêm `phong_ban_id` lấy theo đội, bỏ `chuc_vu`, đổi ràng buộc CHECK như mục 3.2.
3. Tạo `chuyen_de_don_vi`, chép từ `chuyen_de_doi` (`chu_quan` → `chu_tri`), rồi xóa `chuyen_de_doi`.
4. Dựng lại `qua_trinh_cong_tac` (giữ `id`): thêm hai loại mới và `tu_phong_id` / `den_phong_id` (điền theo tên phòng); đổi chức vụ dạng mã sang tên.
5. Giữ bộ đếm AUTOINCREMENT của hai bảng dựng lại.

Thử trên bản sao DB thật (31 cán bộ): 20 đội trưởng / đội phó được chuyển thành chức danh, không lỗi khóa ngoại.

### Quy trình khi đổi lược đồ lần sau
1. **Thêm** một phần tử `{ v: 5, ten, up(db, { now }) { … } }` vào cuối `MIGRATIONS`. Không sửa bước đã phát hành, vì DB thật đã chạy nó rồi.
2. Bước phải tự chứa: chỉ dùng SQL và hằng số trong `migrations.js`, không gọi hàm nghiệp vụ (vì các hàm đó còn thay đổi về sau). Muốn thêm cột thì dùng `ALTER TABLE … ADD COLUMN`. Muốn đổi ràng buộc thì dựng lại bảng như bước 2.
3. Thêm kiểm thử vào `test/nang-cap.test.js` với DB ở bước trước.
4. Thử trên bản sao DB thật trước (xem [06](06-van-hanh.md#64-cập-nhật-mã-nguồn-triển-khai-bản-mới)).
5. Cập nhật mục 3.2–3.4 và bảng các bước ở trên.

Lịch sử: bản 1.x (“Theo dõi hồ sơ”) dùng tệp `qltl.db` với mô hình hồ sơ. Bản 2.0 dùng **tệp mới** `phancong.db` thay vì migrate. Tệp cũ hiện không còn trên máy chủ.
