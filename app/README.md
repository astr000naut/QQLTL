# Phân công chuyên đề (Node.js + SQLite)

Tra cứu nhanh: **chuyên đề nào do ai phụ trách, thuộc đội nào, phòng nào**; một đội / một phòng / một cán bộ đang phụ trách những chuyên đề nào.
Cơ cấu: Phòng ban › Đội › Cán bộ. Một chuyên đề có thể do một hoặc nhiều đội phụ trách, có người **chủ trì** và **phối hợp** (kể cả người ngoài đội).

Không cần cài thư viện. Chỉ cần **Node.js ≥ 22.13**. Thư viện đọc/ghi Excel (SheetJS 0.20.3, Apache-2.0) đã đóng gói sẵn ở `public/vendor/`, nên chạy được trong mạng nội bộ không có Internet.

## Chạy
```bash
cd app
node server.js
```
Lần đầu chạy, màn hình in **2 tài khoản và mật khẩu tạm** (ghi lại ngay, chỉ hiện một lần):
- `quantri`: nhập liệu, sửa. Bắt buộc đổi mật khẩu ở lần đăng nhập đầu.
- `khach`: chỉ xem. Quản trị đặt mật khẩu cho khách ở mục **Tài khoản**; giữ đăng nhập tối đa 30 ngày nếu khách tích "Ghi nhớ".

Mở http://localhost:3000. Chưa có dữ liệu thì đăng nhập `quantri` → **Nhập Excel**.

## Nhập dữ liệu từ Excel
Tải file mẫu trong trang **Nhập Excel** (4 sheet):

| Sheet | Cột |
|---|---|
| Cơ cấu | Phòng · Viết tắt · Đội |
| Cán bộ | Họ tên · Chức vụ (Đội trưởng / Đội phó / Cán bộ) · Đội · Mã cán bộ (trống thì tự cấp) · Trạng thái (trống = đang công tác; “Đã chuyển đi”) |
| Chuyên đề | Mã · Tên · Lĩnh vực · Đội phụ trách (nhiều đội cách nhau bằng `;`, đội đầu là đội chủ quản) · Ghi chú |
| Phân công | Mã chuyên đề · Họ tên · Đội (chỉ cần khi trùng tên) · Vai trò (Chủ trì / Phối hợp) · Mã cán bộ (nếu ghi thì xác định theo mã) |

Hệ thống kiểm tra cả file trước (không đụng dữ liệu), báo lỗi theo từng dòng kèm gợi ý tên gần đúng, và chỉ cho ghi khi hết lỗi. Khi ghi, dữ liệu hiện tại bị **thay thế hoàn toàn**; một bản sao lưu được tự lưu vào `data/backup/` (giữ 10 bản gần nhất).
Quá trình công tác của cán bộ được giữ theo **mã cán bộ** khi nhập lại. Tên đội phải khác nhau giữa các phòng. Muốn cập nhật hàng loạt: **Xuất dữ liệu hiện có** → sửa trong Excel → nhập lại.

## Cấu hình (biến môi trường)
| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | 3000 | Cổng |
| `HOST` | 0.0.0.0 | Địa chỉ lắng nghe |
| `DB_PATH` | `data/phancong.db` | Vị trí file dữ liệu |
| `TRUST_PROXY` | (tắt) | `1` khi đứng sau nginx cùng máy, để ghi nhận IP thật |

Thời hạn phiên, số lần nhập sai cho phép: `src/config.js`.

## Việc thường gặp
- **Tạo lại tài khoản còn thiếu:** `node server.js --khoi-tao`
- **Quên mật khẩu quản trị:** `node server.js --reset-admin`
- **Sao lưu:** trang **Nhật ký** → *Tải bản sao lưu (.db)*. File chứa cả mật khẩu đã băm, hãy cất giữ cẩn thận.
- **Kiểm thử:** `node --test` (hoặc `npm test`; dùng DB tạm, không đụng dữ liệu thật). Kiểm tra cú pháp: `node scripts/kiem-tra.js`.

## Cấu trúc thư mục
| Đường dẫn | Nội dung |
|---|---|
| `server.js` | Điểm khởi động |
| `src/` | Mã máy chủ: `app.js` (lắp ráp), `config.js`, `db/` (CSDL, nâng cấp lược đồ), `auth.js`, `qua-trinh.js`, `nhap-excel/`, `api/`, `http.js` |
| `public/` | Giao diện: `index.html`, `app.css`, `js/`, `vendor/` |
| `test/` | Kiểm thử (`node:test`) |
| `scripts/kiem-tra.js` | Kiểm tra cú pháp |

Chi tiết: `docs/02-kien-truc.md`.

## Triển khai (systemd + nginx)
Giữ cấu hình hiện có, chỉ đổi `DB_PATH` sang file mới (không ghi đè file cũ), rồi chạy `--khoi-tao` một lần:
```
Environment=DB_PATH=/var/lib/qltl/phancong.db
```
Dữ liệu cũ (`qltl.db`) không được dùng nữa nhưng vẫn giữ nguyên, có thể quay lại bản cũ bằng cách trả `DB_PATH` và mã nguồn cũ.

## Bảo mật
- Phân quyền kiểm tra ở máy chủ: tài khoản khách không gọi được thao tác ghi dù sửa mã trên trình duyệt.
- Mật khẩu băm bằng scrypt; khóa tạm thời khi nhập sai nhiều lần; phiên quản trị tự hết hạn sau 15 phút không thao tác.
- Có `Content-Security-Policy`, `X-Robots-Tag: noindex`, `Cache-Control: no-store`. Nên chạy sau HTTPS (nginx).
