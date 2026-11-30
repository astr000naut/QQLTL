# 2. Kiến trúc và thiết kế

## 2.1. Tổng quan

```
Trình duyệt ──HTTPS──▶ nginx (dngnguyen.online, /qltl/) ──HTTP──▶ node server.js (127.0.0.1:3010) ──▶ SQLite (/var/lib/qltl/phancong.db)
   │                                                              │
   └ index.html (SPA một file) + vendor/xlsx.full.min.js          └ backup/ (cùng thư mục với DB)
```

| Thành phần | Tệp | Vai trò |
|---|---|---|
| Máy chủ | `app/server.js` (~850 dòng) | HTTP server thuần `node:http`; tạo schema SQLite; xác thực; toàn bộ API; kiểm tra và ghi dữ liệu nhập Excel; sao lưu. |
| Giao diện | `app/public/index.html` (~1.180 dòng) | SPA một tệp gồm HTML, CSS và JS thuần (không framework). Định tuyến bằng `#hash`. Đọc/ghi Excel ngay trên trình duyệt. |
| Thư viện Excel | `app/public/vendor/xlsx.full.min.js` | SheetJS 0.20.3 (Apache-2.0), phục vụ cục bộ. |
| Kiểm thử | `app/test.js` | Kiểm thử tích hợp qua HTTP với DB tạm. |

## 2.2. Cấu trúc `server.js`

Tệp chia khối bằng các dòng chú thích `/* ===== … ===== */`:

1. **Cấu hình `CFG`**: cổng, đường dẫn DB, thời hạn phiên, giới hạn đăng nhập sai, số bản sao lưu giữ lại. Hằng số trạng thái `DANG`/`DI` và `CAN_BO_DDL` (định nghĩa bảng `can_bo`, dùng chung cho tạo mới và nâng cấp).
2. **Cơ sở dữ liệu**: `CREATE TABLE IF NOT EXISTS …` chạy mỗi lần khởi động (không có công cụ migration riêng, xem [03](03-co-so-du-lieu.md)); câu lệnh chuẩn bị sẵn `q.*`; hàm `tx()` bọc giao dịch `BEGIN IMMEDIATE`.
3. **Tiện ích**: `UserError` (lỗi hiển thị cho người dùng), `StaleError` (lệch phiên bản), `norm()` (bỏ dấu, chữ thường), `lev()`/`suggest()` (gợi ý tên gần đúng), băm mật khẩu, `curVer/bump/checkVer`.
4. **Phiên & đăng nhập**: `newSession`, `auth(token, {admin, allowMustChange})`, bộ đếm đăng nhập sai `fails` (giữ trong bộ nhớ).
5. **Dữ liệu**: `snapshot()` trả toàn bộ dữ liệu ở dạng gọn. Các tiện ích quá trình công tác: `ngay_()` kiểm tra ngày hiệu lực, `at()` chụp vị trí (đội, phòng, chức vụ), `addQt()` ghi một dòng, `nextMaCb()` cấp mã.
6. **Nhập Excel**: `parseImport()` kiểm tra và dựng mô hình trong bộ nhớ; `importDiff()` so sánh cán bộ theo mã với dữ liệu hiện tại; sao lưu (`VACUUM INTO`) và dọn bản cũ.
6a. **Nâng cấp dữ liệu**: `migrate()` chạy ngay khi nạp mô-đun (xem [03 §3.5](03-co-so-du-lieu.md#35-thay-đổi-schema-migration)).
7. **API**: đối tượng `API` gồm các hàm `api*`; `runApi()` chuyển ngoại lệ thành JSON.
8. **Máy chủ HTTP**: phục vụ tệp tĩnh, `/healthz`, `POST /api/<tên>`; tiêu đề bảo mật; `clientIp()`.
9. **Khởi động**: `ensureUsers()` tạo 2 tài khoản; các cờ dòng lệnh `--khoi-tao`, `--reset-admin`; dọn phiên hết hạn mỗi 10 phút.

`module.exports` xuất `server, db, CFG, API, runApi, ensureUsers, parseImport` để phục vụ kiểm thử.

## 2.3. Luồng xử lý chính

### Đăng nhập
```
apiLogin(user, pw, ghiNho)
 ├ kiểm tra khóa tạm (fails theo ip|user và theo ip)
 ├ luôn băm scrypt một lần (kể cả user không tồn tại, để không lộ tên đăng nhập qua thời gian phản hồi)
 ├ sai → tăng bộ đếm, ghi nhật ký "Đăng nhập thất bại"
 └ đúng → tạo token 32 byte ngẫu nhiên; DB chỉ lưu sha256(token) và 16 ký tự đầu của hash mật khẩu
          → trả {token, mustChange, vaiTro}
```
- Token lưu ở `localStorage` nếu khách tích “Ghi nhớ”, ngược lại ở `sessionStorage` (khóa `pc-token`).
- Khi đổi mật khẩu, mọi phiên cũ của tài khoản đó bị xóa. Ngoài ra, phiên lưu 16 ký tự đầu của hash mật khẩu nên tự mất hiệu lực khi mật khẩu đổi.
- `quantri` mới tạo hoặc vừa reset có `doiMatKhau = 1`: mọi API trừ `apiPing`/`apiChangePassword` trả `mustChange`.
- Giao diện gọi `apiPing` khi có thao tác (tối đa 1 lần/phút) để giữ phiên và phát hiện phiên hết hạn.

### Đọc dữ liệu
Sau khi đăng nhập, giao diện gọi `apiTaiDuLieu` một lần. Máy chủ trả **toàn bộ** phòng, đội, cán bộ, chuyên đề cùng `ver`. Mọi trang tra cứu, tìm kiếm, lọc, xuất Excel đều tính trên trình duyệt từ dữ liệu này (các biến `PB, DOI, CB, CD`).

### Ghi dữ liệu (khóa lạc quan)
```
Trình duyệt: api('apiLuuX', token, ver, input)
Máy chủ:     tx( auth(admin) → checkVer(ver) → kiểm tra hợp lệ → ghi → log_ → bump() ) → {id, ver mới}
Trình duyệt: reload() (gọi lại apiTaiDuLieu) → toast → điều hướng
```
`ver` nằm trong bảng `meta` và tăng 1 sau mỗi lần ghi. Nếu `ver` của trình duyệt cũ hơn, máy chủ trả `{stale:true}`; giao diện tự tải lại dữ liệu, đóng biểu mẫu và báo người dùng làm lại.

### Nhập Excel
Xem chi tiết ở [05](05-nhap-xuat-excel.md). Tóm tắt: trình duyệt đọc file `.xlsx` bằng SheetJS → gửi mảng các dòng lên `apiKiemTraNhap` → hiển thị lỗi/cảnh báo → người dùng xác nhận → `apiGhiNhap` (kiểm tra lại → sao lưu → xóa sạch → ghi mới trong một giao dịch).

## 2.4. Giao diện (SPA)

### Định tuyến (`route()`)
| Hash | Trang | Quyền |
|---|---|---|
| `#dang-nhap` | Đăng nhập | Chưa đăng nhập |
| `#doi-mat-khau` | Bắt buộc đổi mật khẩu | Quản trị lần đầu |
| `#tong-quan` (mặc định) | Tra cứu | Mọi tài khoản |
| `#chuyen-de` | Danh mục chuyên đề có lọc | Mọi tài khoản |
| `#co-cau` (bí danh `#so-do`) | Cơ cấu tổ chức | Mọi tài khoản |
| `#cd-<id>`, `#cb-<id>`, `#doi-<id>`, `#pb-<id>` | Phiếu chuyên đề / cán bộ / đội / phòng | Mọi tài khoản |
| `#nhap-du-lieu` (bí danh `#nhap-excel`) | Nhập dữ liệu từ Excel | Quản trị |
| `#nhat-ky` | Nhật ký hệ thống | Quản trị |
| `#tai-khoan` | Quản lý tài khoản | Quản trị |

Mỗi trang là một hàm `V['<hash>']` trả về chuỗi HTML; `bindView()` gắn sự kiện sau khi vẽ.

### Các khối mã trong `index.html`
`Trạng thái` → `Gọi máy chủ` (`api()` xử lý chung các trường hợp `auth`/`mustChange`/`stale`) → `Truy vấn dữ liệu` (hàm tra cứu `cd(), cb(), doi(), pb(), leadsOf(), noLead()`…) → `Mảnh HTML dùng chung` → `Tìm kiếm` → `Excel` → `Các trang` → `Điều hướng` → `Hộp thoại` (`openModal`, `confirmBox`, kiểm tra thay đổi chưa lưu) → các biểu mẫu `editCd/editCb/editDoi/editPb`, cùng `moveCb` (điều chuyển / tiếp nhận lại), `leaveCb` (chuyển khỏi đơn vị), `editQt` (sửa dòng quá trình công tác) → `Khởi động`.

Trạng thái cán bộ trên trình duyệt có hai mảng: `CB` chỉ gồm người đang công tác (dùng cho mọi danh sách, số liệu, ô chọn), `CBX` gồm cả người đã chuyển đi (dùng cho `cb(id)`, tìm kiếm, xuất toàn bộ). `QT` là quá trình công tác. Trang cán bộ đã chuyển đi do `goneCbView()` vẽ.

### Quy ước giao diện
- Mọi chuỗi từ dữ liệu đều qua `esc()` trước khi chèn HTML.
- Tìm kiếm dùng `norm()` giống máy chủ (bỏ dấu, `đ → d`).
- CSS có `@media print` cho bản in và giao diện thẻ cho màn hình hẹp.

## 2.5. Bảo mật

| Nguy cơ | Biện pháp | Vị trí |
|---|---|---|
| Đoán mật khẩu | scrypt (32 byte, salt 16 byte); khóa tạm 15 phút sau 5 lần sai (ip+user) / 30 lần sai (ip) | `apiLogin`, `CFG.MAX_FAILS*` |
| Dò tên đăng nhập | Luôn băm một lần dù user không tồn tại; thông báo lỗi chung | `apiLogin` |
| Lộ token từ DB | DB chỉ lưu `sha256(token)` | `newSession`, `auth` |
| Leo thang quyền | `auth(token, {admin:true})` trong mọi API ghi | `API.*` |
| XSS | `esc()` ở giao diện; CSP `default-src 'self'` | `index.html`, `HEADERS` |
| Clickjacking | `X-Frame-Options: DENY`, `frame-ancestors 'none'` | `HEADERS` |
| Bị máy tìm kiếm lập chỉ mục | `X-Robots-Tag: noindex, nofollow` | `HEADERS` |
| Giả mạo IP | Chỉ tin `X-Real-IP` khi `TRUST_PROXY=1` **và** kết nối đến từ loopback | `clientIp()` |
| Gửi dữ liệu quá lớn | Giới hạn thân yêu cầu 5 MB (nginx giới hạn 2 MB) | `server` |
| Ghi đè lẫn nhau | Khóa lạc quan `ver` | `checkVer` |
| Mất dữ liệu khi nhập | Sao lưu `VACUUM INTO` trước khi ghi; ghi trong một giao dịch | `apiGhiNhap` |

Hạn chế đã biết (cũng ghi ở [09](09-ton-dong.md)): bộ đếm đăng nhập sai nằm trong bộ nhớ nên bị xóa khi khởi động lại; CSP còn cho phép `'unsafe-inline'` vì JS/CSS viết liền trong `index.html`.
