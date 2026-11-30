# 2. Kiến trúc và thiết kế

## 2.1. Tổng quan

```
Trình duyệt ──HTTPS──▶ nginx (dngnguyen.online, /qltl/) ──HTTP──▶ node server.js (127.0.0.1:3010) ──▶ SQLite (/var/lib/qltl/phancong.db)
   │                                                              │
   └ index.html + app.css + js/*.js + vendor/xlsx.full.min.js     └ backup/ (cùng thư mục với DB)
```

Không dùng thư viện npm nào khi chạy, không có bước build: các tệp trong `app/` được chép thẳng lên máy chủ.

## 2.2. Cấu trúc thư mục `app/`

```
app/
├── server.js                 Điểm khởi động: đọc cờ dòng lệnh, gọi createApp(), mở cổng
├── src/                      Mã máy chủ (CommonJS)
│   ├── app.js                createApp(): lắp ráp các phần dưới đây, không có tác dụng phụ khi require
│   ├── config.js             CFG (từ biến môi trường), hằng số CV, DANG, DI
│   ├── util.js               Hàm thuần: UserError/StaleError/fail, norm, suggest, ngày giờ, mã cán bộ, băm mật khẩu
│   ├── db/
│   │   ├── index.js          openStore(): mở DB, chạy nâng cấp, tx/one/cnt, q.*, log_, curVer/bump/checkVer, sao lưu
│   │   └── migrations.js     Các bước nâng cấp lược đồ, đánh số theo PRAGMA user_version
│   ├── auth.js               Phiên, auth(), khóa tạm khi nhập sai, ensureUsers()
│   ├── qua-trinh.js          Quá trình công tác: at(), addQt(), ngay_(); endPc() chuyển phân công vào lịch sử
│   ├── nhap-excel/
│   │   ├── doc-file.js       parseImport() và các hàm đọc giá trị (hàm thuần)
│   │   └── ghi.js            importDiff(), writeImport(), diffWarnings()
│   ├── api/                  Mỗi tệp một nhóm hàm api*; index.js gom lại và có runApi()
│   │   ├── tai-khoan.js  du-lieu.js  co-cau.js  can-bo.js  chuyen-de.js  nhap-excel.js  he-thong.js
│   └── http.js               Máy chủ HTTP: tệp tĩnh trong public/, /healthz, POST /api/<tên>, tiêu đề bảo mật
├── public/                   Giao diện (tệp tĩnh)
│   ├── index.html            Khung trang
│   ├── app.css               Toàn bộ CSS (kể cả @media print, màn hình hẹp)
│   ├── js/                   JS thuần, nạp theo thứ tự trong index.html (xem 2.4)
│   └── vendor/xlsx.full.min.js  SheetJS 0.20.3 (Apache-2.0)
├── test/                     node:test — chạy bằng npm test
└── scripts/kiem-tra.js       Kiểm tra cú pháp và 'use strict' (npm run check)
```

### Cách các phần ghép với nhau

`createApp(over)` tạo một đối tượng `app` rồi lần lượt bổ sung từng phần. Mỗi phần là một hàm `create…(app)` lấy những gì nó cần từ các phần trước:

```
loadConfig → openStore (db, tx, q, log_, ver, sao lưu, nâng cấp lược đồ)
           → createAuth (auth, phiên, ensureUsers)
           → createQuaTrinh (at, addQt, ngay_, allMaCb)
           → createNhapExcel (importDiff, writeImport)
           → createApi (gom src/api/*.js) → createHttpServer
```

Vì không có biến toàn cục, kiểm thử tạo được nhiều ứng dụng với DB riêng trong cùng một tiến trình (`createApp({ DB_PATH })`), rồi gọi `app.close()` khi xong.

### Quy ước mã máy chủ
- Mỗi tệp bắt đầu bằng `'use strict';` và một dòng chú thích nói tệp làm gì. `npm run check` kiểm tra cú pháp và quy ước này.
- Lỗi cho người dùng: `fail('…')`. Mọi lỗi khác được ghi ra log và trả thông báo chung.
- Mọi thao tác ghi: `tx(() => { auth(token, ADMIN_ONLY); checkVer(ver); …; log_(…); return { ver: bump() }; })`.
- Hàm thuần (không đụng DB) đặt ở `util.js` hoặc `nhap-excel/doc-file.js` để kiểm thử đơn vị được.
- Tên: hàm API `api` + động từ tiếng Việt không dấu (`apiLuuCanBo`); tên bảng và cột dạng `snake_case` tiếng Việt không dấu. Riêng bảng `users` dùng camelCase vì có từ bản đầu; không đổi để tránh nâng cấp dữ liệu chỉ vì tên.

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
| `#co-cau` | Cơ cấu tổ chức | Mọi tài khoản |
| `#so-do` | Sơ đồ tổ chức (cây) | Mọi tài khoản |
| `#cd-<id>`, `#cb-<id>`, `#doi-<id>`, `#pb-<id>` | Phiếu chuyên đề / cán bộ / đội / phòng | Mọi tài khoản |
| `#nhap-du-lieu` (bí danh `#nhap-excel`) | Nhập dữ liệu từ Excel | Quản trị |
| `#nhat-ky` | Nhật ký hệ thống | Quản trị |
| `#tai-khoan` | Quản lý tài khoản | Quản trị |

Mỗi trang là một hàm `V['<hash>']` trả về chuỗi HTML; `bindView()` gắn sự kiện sau khi vẽ.

### Các tệp JS của giao diện
Các tệp trong `public/js/` là script thường (không phải ES module), dùng chung phạm vi toàn cục và nạp theo thứ tự:

| Tệp | Nội dung |
|---|---|
| `core.js` | Trạng thái (`D, PB, DOI, CB, CBX, CD, QT`), `api()` xử lý chung các trường hợp `auth`/`mustChange`/`stale`, hàm tra cứu `cd(), cb(), doi(), pb(), leadsOf(), noLead()`… |
| `ui.js` | Mảnh HTML dùng chung, `act()`, `actions()`, tìm kiếm |
| `combo.js` | Ô chọn có tìm kiếm dùng chung: tự gắn cho mọi `<select>` có hơn 10 lựa chọn (giữ `<select>` gốc ẩn đi, phát `input` / `change` như cũ); tìm không dấu theo chữ hiển thị, tên nhóm và từ khóa `data-s` |
| `excel.js` | Tải file mẫu, xuất toàn bộ, xuất danh sách |
| `views.js` | Các trang `V['<hash>']` |
| `so-do.js` | Trang sơ đồ tổ chức dạng cây: `V['so-do']`, `sdTree()`, `bindSoDo()` (lọc phòng, chế độ Gọn, tô sáng khi tìm) |
| `router.js` | `route()`, `bindView()`, sự kiện toàn trang, danh sách `ACTIONS` |
| `modals.js` | `openModal`, `confirmBox`, kiểm tra thay đổi chưa lưu; biểu mẫu `editCd/editCb/editDoi/editPb`, `moveCb` (điều chuyển / tiếp nhận lại), `leaveCb` (chuyển khỏi đơn vị), `assignCb` (phân công chuyên đề cho một cán bộ, tự mở sau điều chuyển), `editQt` (sửa dòng quá trình công tác) |
| `main.js` | `boot()` và khởi động |

**Nút bấm không dùng `onclick` trong HTML** (CSP chặn mã nội tuyến). Thay vào đó viết `${act('editCb', c.id)}`, tức `data-act="editCb" data-args="[5]"`. Một bộ bắt sự kiện chung trong `router.js` gọi hàm cùng tên, nếu tên đó có trong `ACTIONS`. Muốn thêm nút mới: viết hàm bằng `function tên(){…}` (để nằm trên `globalThis`) và thêm tên vào `ACTIONS`. Kiểm thử `test/giao-dien.test.js` bắt lỗi khi quên một trong hai việc này. Các sự kiện khác (input, change…) gắn trong `bindView()` hoặc khi mở hộp thoại.

Trạng thái cán bộ trên trình duyệt có hai mảng: `CB` chỉ gồm người đang công tác (dùng cho mọi danh sách, số liệu, ô chọn), `CBX` gồm cả người đã chuyển đi (dùng cho `cb(id)`, tìm kiếm, xuất toàn bộ). `QT` là quá trình công tác. Trang cán bộ đã chuyển đi do `goneCbView()` vẽ.

### Quy ước giao diện
- Mọi chuỗi từ dữ liệu đều qua `esc()` trước khi chèn HTML.
- Tìm kiếm dùng `norm()` giống máy chủ (bỏ dấu, `đ → d`).
- CSS có `@media print` cho bản in và giao diện thẻ cho màn hình hẹp.
- **Màu chỉ khai báo trong `:root` của `app.css`**, phần còn lại dùng `var(--…)` (kiểm thử bắt lỗi). Vai trò: `--brand` đỏ (thanh tiêu đề, tên trang, phòng), `--gold` vàng (viền, điểm nhấn), `--primary` xanh ô liu (nút, liên kết, mục đang chọn), `--lead` (đội trưởng, chủ trì), `--warn` cam gạch (lỗi, xóa, cảnh báo, luôn kèm chữ). Xem [QĐ-16](08-quyet-dinh-thiet-ke.md).

## 2.5. Bảo mật

| Nguy cơ | Biện pháp | Vị trí |
|---|---|---|
| Đoán mật khẩu | scrypt (32 byte, salt 16 byte); khóa tạm 15 phút sau 5 lần sai (ip+user) / 30 lần sai (ip) | `apiLogin`, `CFG.MAX_FAILS*` |
| Dò tên đăng nhập | Luôn băm một lần dù user không tồn tại; thông báo lỗi chung | `apiLogin` |
| Lộ token từ DB | DB chỉ lưu `sha256(token)` | `newSession`, `auth` |
| Leo thang quyền | `auth(token, {admin:true})` trong mọi API ghi | `API.*` |
| XSS | `esc()` ở giao diện; CSP `script-src 'self'` (không có mã nội tuyến, không `onclick` trong HTML) | `public/js/*`, `src/http.js` |
| Clickjacking | `X-Frame-Options: DENY`, `frame-ancestors 'none'` | `HEADERS` |
| Bị máy tìm kiếm lập chỉ mục | `X-Robots-Tag: noindex, nofollow` | `HEADERS` |
| Giả mạo IP | Chỉ tin `X-Real-IP` khi `TRUST_PROXY=1` **và** kết nối đến từ loopback | `clientIp()` |
| Gửi dữ liệu quá lớn | Giới hạn thân yêu cầu 5 MB (nginx giới hạn 2 MB) | `CFG.MAX_BODY` |
| Đọc tệp ngoài thư mục giao diện | Chỉ phục vụ tệp trong `public/`, chỉ các đuôi cho phép, không tệp ẩn | `serveStatic()` |
| Ghi đè lẫn nhau | Khóa lạc quan `ver` | `checkVer` |
| Mất dữ liệu khi nhập | Sao lưu `VACUUM INTO` trước khi ghi; ghi trong một giao dịch | `apiGhiNhap` |

Hạn chế đã biết (cũng ghi ở [09](09-ton-dong.md)): bộ đếm đăng nhập sai nằm trong bộ nhớ nên bị xóa khi khởi động lại; CSP còn cho phép `style-src 'unsafe-inline'` vì giao diện dùng nhiều thuộc tính `style="…"`. Rủi ro của phần này thấp hơn nhiều so với mã nội tuyến.
