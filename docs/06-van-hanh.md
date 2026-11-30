# 6. Vận hành và triển khai

## 6.1. Môi trường đang chạy

| Mục | Giá trị |
|---|---|
| Địa chỉ | `https://dngnguyen.online/qltl/` |
| Máy chủ web | nginx, `/etc/nginx/sites-available/dngnguyen.online`: `location /qltl/ → proxy_pass http://127.0.0.1:3010/`, gửi `X-Real-IP`, `client_max_body_size 2m`; chứng chỉ Let's Encrypt (Certbot) |
| Dịch vụ | systemd `qltl`, tệp `/etc/systemd/system/qltl.service`, chạy bằng user `qltl` |
| Mã nguồn đang chạy | `/opt/qltl/` (`server.js`, `src/`, `public/`, `package.json`, `README.md`), chủ sở hữu `root` |
| Dữ liệu | `/var/lib/qltl/phancong.db` (+ `-wal`, `-shm`), chủ sở hữu `qltl`, quyền thư mục `700` |
| Sao lưu | `/var/lib/qltl/backup/` |
| Node.js | `/usr/bin/node`, v22.22 (yêu cầu ≥ 22.13) |
| Mã nguồn gốc (git) | `/root/QQLTL` (thư mục `app/`) |

Biến môi trường trong unit: `HOST=127.0.0.1`, `PORT=3010`, `DB_PATH=/var/lib/qltl/phancong.db`, `TRUST_PROXY=1`. Unit có `ProtectSystem=strict`, `ProtectHome=true`, `NoNewPrivileges`, `PrivateTmp`; chỉ ghi được vào `/var/lib/qltl`. `Restart=always` sau 5 giây.

Các thông số còn lại (thời hạn phiên, số lần nhập sai, số bản sao lưu) nằm ở `loadConfig()` trong `src/config.js`.

## 6.2. Sao lưu

**Tự động:** trước mỗi lần nhập Excel, hệ thống tạo `backup/truoc-nhap-*.db` và giữ 10 bản mới nhất.

**Thủ công qua giao diện:** *Quản trị → Tải bản sao lưu dữ liệu*. Tệp chứa cả hash mật khẩu, cần cất giữ cẩn thận.

**Thủ công trên máy chủ** (an toàn khi dịch vụ đang chạy):
```bash
# máy chủ chưa cài sqlite3, nên dùng chính Node (giống cách hệ thống tự sao lưu)
F=/var/lib/qltl/backup/thu-cong-$(date +%Y%m%d%H%M%S).db
sudo -u qltl node -e "new (require('node:sqlite').DatabaseSync)('/var/lib/qltl/phancong.db').exec(\"VACUUM INTO '$F'\")"
ls -l "$F"
```
Không dùng `cp phancong.db` khi dịch vụ đang chạy, vì dữ liệu mới nhất có thể còn nằm trong tệp `-wal`.

Nên định kỳ chép thư mục `/var/lib/qltl/backup/` ra ngoài máy chủ. Hiện **chưa có** lịch sao lưu tự động (xem [09](09-ton-dong.md)).

## 6.3. Khôi phục từ bản sao lưu

```bash
sudo systemctl stop qltl
cd /var/lib/qltl
sudo mv phancong.db phancong.db.hong-$(date +%Y%m%d%H%M%S)      # giữ lại bản hiện tại
sudo rm -f phancong.db-wal phancong.db-shm
sudo cp backup/truoc-nhap-YYYYMMDDHHMMSS.db phancong.db
sudo chown qltl:qltl phancong.db && sudo chmod 644 phancong.db
sudo systemctl start qltl
curl -s http://127.0.0.1:3010/healthz
```
Sau khi khôi phục, tài khoản và mật khẩu trở về trạng thái lúc sao lưu. Mọi phiên đăng nhập đang mở hết hiệu lực.

## 6.4. Cập nhật mã nguồn (triển khai bản mới)

Hiện triển khai bằng cách chép tay từ `/root/QQLTL/app` sang `/opt/qltl`.

```bash
cd /root/QQLTL/app
node scripts/kiem-tra.js && node --test       # 1. Kiểm tra cú pháp, kiểm thử phải qua hết (máy chủ không có npm)
git status                                     # 2. Đã commit chưa
STAMP=$(date +%Y%m%d%H%M%S)                    # 3. Lưu lại mã đang chạy
sudo mkdir -p /var/lib/qltl/backup/ma-truoc-$STAMP
sudo cp -a /opt/qltl/. /var/lib/qltl/backup/ma-truoc-$STAMP/
sudo rm -rf /opt/qltl/src /opt/qltl/public     # 4. Chép mã mới (không chép test/, scripts/, data/)
sudo cp -r server.js package.json README.md src public /opt/qltl/
sudo systemctl restart qltl                    # 5. Khởi động lại
systemctl status qltl --no-pager
curl -s http://127.0.0.1:3010/healthz          # 6. Kiểm tra: {"ok":true}
journalctl -u qltl -n 30 --no-pager
```
Bước 4 xóa `src/` và `public/` cũ trước khi chép để không sót tệp đã bị bỏ ở bản mới. Mở trang web, đăng nhập và kiểm tra nhanh vài trang; nhớ tải lại trang (Ctrl+F5) để trình duyệt lấy CSS/JS mới. Nếu có lỗi: `sudo rm -rf /opt/qltl/src /opt/qltl/public && sudo cp -a /var/lib/qltl/backup/ma-truoc-$STAMP/. /opt/qltl/` rồi khởi động lại dịch vụ.

**Bản mới có thay đổi schema** (ví dụ 2.0 → 2.1): dữ liệu được nâng cấp tự động khi dịch vụ khởi động lại. Thứ tự làm:
1. Thử trước trên bản sao DB thật. Lệnh dưới đây in số cán bộ, phân công, số dòng quá trình công tác và kết quả kiểm tra toàn vẹn, rồi xóa bản sao:
   ```bash
   T=$(mktemp -d) && sudo chown qltl "$T"
   sudo -u qltl node -e "new (require('node:sqlite').DatabaseSync)('/var/lib/qltl/phancong.db',{readOnly:true}).exec(\"VACUUM INTO '$T/p.db'\")"
   cd /root/QQLTL/app && node -e "const {db,close}=require('./src/app').createApp({DB_PATH:'$T/p.db'});const c=t=>db.prepare('SELECT COUNT(*) n FROM '+t).get().n;console.log(c('can_bo'),c('phan_cong'),c('qua_trinh_cong_tac'),db.prepare('PRAGMA user_version').get(),db.prepare('PRAGMA integrity_check').get());close()"
   rm -rf "$T"
   ```
   Số cán bộ và số phân công phải bằng số trước khi nâng cấp.
2. Tải bản sao lưu dữ liệu từ giao diện.
3. Triển khai như trên.
4. Đọc `journalctl -u qltl -n 30`: phải có dòng “Đã nâng cấp dữ liệu…”. Bản sao lưu tự động nằm ở `/var/lib/qltl/backup/truoc-nang-cap-*.db`.

Nếu phải quay về mã cũ sau khi đã nâng cấp: mã cũ không làm việc đúng với DB mới (ví dụ không thêm được cán bộ vì thiếu mã). Khi đó phải khôi phục cả `truoc-nang-cap-*.db` (theo 6.3) cùng với mã cũ. Mọi thay đổi sau khi nâng cấp sẽ mất.

Kiểm tra bản đang chạy có khớp git không: `cd /root/QQLTL/app && for x in server.js src public; do diff -r $x /opt/qltl/$x; done` (không in gì là khớp).

## 6.5. Việc quản trị thường gặp

| Việc | Lệnh |
|---|---|
| Xem trạng thái / log | `systemctl status qltl`, `journalctl -u qltl -f` |
| Khởi động lại | `sudo systemctl restart qltl` |
| **Quên mật khẩu `quantri`** | `cd /opt/qltl && sudo -u qltl DB_PATH=/var/lib/qltl/phancong.db node server.js --reset-admin`. Mật khẩu tạm in ra màn hình; phải đổi ở lần đăng nhập đầu. |
| Tạo lại tài khoản bị thiếu | Như trên nhưng dùng `--khoi-tao` |
| Quên mật khẩu `khach` | Đăng nhập `quantri` → *Quản lý tài khoản* → đặt mật khẩu mới |
| Tài khoản bị khóa tạm do nhập sai | Đợi 15 phút, hoặc khởi động lại dịch vụ (bộ đếm nằm trong bộ nhớ) |
| Xem nhật ký thao tác | Giao diện *Nhật ký hệ thống*, hoặc `sudo -u qltl node -e "console.table(new (require('node:sqlite').DatabaseSync)('/var/lib/qltl/phancong.db').prepare('SELECT * FROM log ORDER BY n DESC LIMIT 50').all())"` |

Lưu ý: chạy `--reset-admin` với đúng `DB_PATH` thật. Nếu thiếu biến này, lệnh sẽ tạo một DB mới trống ở `/opt/qltl/data/` (và lỗi do không có quyền ghi).

## 6.6. Xử lý sự cố

| Hiện tượng | Kiểm tra |
|---|---|
| Trang báo 502 Bad Gateway | `systemctl status qltl`; `journalctl -u qltl -n 50`. Thường do lỗi cú pháp sau khi cập nhật mã → khôi phục mã cũ. |
| “Có lỗi phía máy chủ” | Xem `journalctl -u qltl`, nơi in đầy đủ ngoại lệ. |
| Nhập Excel báo lỗi 413 | File vượt 2 MB ở nginx → tăng `client_max_body_size`, `nginx -t && systemctl reload nginx`. |
| “Dữ liệu vừa được thay đổi ở nơi khác” | Bình thường khi có hai nơi cùng sửa; làm lại thao tác. |
| Nhật ký ghi IP là `127.0.0.1` | Kiểm tra `TRUST_PROXY=1` và nginx có gửi `X-Real-IP`. |
| Không xuất/nhập được Excel | Trình duyệt không tải được `/qltl/vendor/xlsx.full.min.js`, tải lại trang. |
| `database is locked` | Có tiến trình khác (ví dụ lệnh `node -e` đang mở DB) giữ khóa ghi, hãy đóng nó. |

## 6.7. Dữ liệu cũ và tệp liên quan

- Tệp dữ liệu bản 1.x (`qltl.db`) không còn trên máy chủ (kiểm tra ngày 30/11/2026).
- `/var/lib/qltl/backup/truoc-giao-dien-moi-20261129173802/`: mã giao diện cũ, lưu trước khi triển khai commit `5e6efd8`.
- `/root/qltl-tai-khoan-mau.tsv`: danh sách tài khoản mẫu kèm **mật khẩu tạm ở dạng chữ thường**, nằm ngoài repo. Nên xóa khi không còn cần.
