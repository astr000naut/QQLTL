# Theo dõi hồ sơ (Node.js + SQLite)

Không cần cài thư viện. Chỉ cần **Node.js ≥ 22.13** (đã kiểm tra với Node 24).

## Chạy
```bash
cd app
node server.js
```
Lần đầu chạy, màn hình hiện **tên đăng nhập `admin` và mật khẩu tạm**, hãy ghi lại. Mở http://localhost:3000, đăng nhập và đặt mật khẩu mới.

Tạo user dùng thử: **Quản trị → Tài khoản → + Thêm tài khoản**. App hiện mật khẩu tạm một lần để bạn gửi cho họ. Họ phải đổi mật khẩu ở lần đăng nhập đầu và chỉ thấy hồ sơ được giao cho mình.

Cho người khác trong mạng LAN dùng: gửi `http://<IP-máy-bạn>:3000`. Muốn chỉ máy mình dùng được: `HOST=127.0.0.1 node server.js`.

## Cấu hình (biến môi trường)
| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `PORT` | 3000 | Cổng |
| `HOST` | 0.0.0.0 | Địa chỉ lắng nghe |
| `DB_PATH` | `data/qltl.db` | Vị trí file dữ liệu |

Danh sách trạng thái, thời gian tự đăng xuất, số lần nhập sai: khối `CFG` đầu `server.js`.

## Việc thường gặp
- **Quên mật khẩu admin:** `node server.js --reset-admin`
- **Sao lưu:** tắt máy chủ rồi chép thư mục `data/` (gồm `qltl.db`, `-wal`, `-shm`). Hoặc `sqlite3 data/qltl.db ".backup bak.db"` nếu có sqlite3.
- **Kiểm thử:** `node test.js` (dùng DB tạm, không đụng dữ liệu thật)

## Lưu ý bảo mật khi dùng ngoài máy cá nhân
- App chạy HTTP thường. Khi đưa ra Internet hoặc dùng qua Wi-Fi không tin cậy, hãy đặt sau reverse proxy có HTTPS (Caddy, nginx, Cloudflare Tunnel). Nếu không, mật khẩu đi qua mạng dưới dạng chữ rõ.
- Mật khẩu băm bằng scrypt có salt riêng. Phiên đăng nhập lưu ở máy chủ, tự hết sau 15 phút không thao tác hoặc 6 giờ. Khóa tạm 15 phút sau 5 lần sai, tính theo cặp IP + tên đăng nhập nên người ngoài không khóa được tài khoản của bạn từ máy khác.
- Nếu đứng sau reverse proxy, mọi người dùng sẽ có chung IP trong mắt máy chủ (giới hạn 30 lần sai cho cả IP đó). Cần báo tôi để thêm hỗ trợ `X-Forwarded-For`.
