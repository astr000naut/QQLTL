# 9. Việc tồn đọng và hạn chế đã biết

Cập nhật lần cuối: 30/11/2026. Khi xử lý xong một mục, đánh dấu ✅ kèm commit, hoặc xóa mục đó và ghi vào [CHANGELOG](CHANGELOG.md).

| # | Mức | Vấn đề | Đề xuất |
|---|---|---|---|
| 1 | Cao | **Chưa có sao lưu định kỳ.** Bản sao lưu chỉ được tạo khi nhập Excel hoặc khi tải thủ công, và đều nằm trên cùng máy chủ. | Thêm systemd timer chạy lệnh sao lưu ở [06 §6.2](06-van-hanh.md#62-sao-lưu) hằng ngày và chép ra máy khác. |
| 2 | Cao | `/root/qltl-tai-khoan-mau.tsv` chứa mật khẩu tạm ở dạng chữ thường. | Xóa nếu không còn dùng. |
| 3 | Trung bình | Nginx giới hạn 2 MB, máy chủ Node cho phép 5 MB. File Excel lớn sẽ bị nginx trả 413 mà giao diện không giải thích rõ. | Đặt `client_max_body_size 5m` cho `/qltl/`, hoặc hạ giới hạn ở `server.js` cho khớp. |
| 4 | Trung bình | Triển khai bằng tay (chép tệp), dễ sót hoặc lệch so với git. | Viết script `deploy.sh` theo các bước ở [06 §6.4](06-van-hanh.md#64-cập-nhật-mã-nguồn-triển-khai-bản-mới). |
| 5 | Trung bình | Chưa có cơ chế migration schema. | Dùng khóa `meta.schema` và chạy `ALTER TABLE` có điều kiện (xem [03 §3.5](03-co-so-du-lieu.md#35-thay-đổi-schema-migration)). |
| 6 | Thấp | Bảng `log` không bao giờ được dọn. | Xóa bản ghi cũ hơn N năm, hoặc giữ nguyên nếu cần lưu vết lâu dài. |
| 7 | Thấp | Bộ đếm đăng nhập sai nằm trong bộ nhớ, mất khi khởi động lại. | Chấp nhận được, hoặc lưu vào SQLite. |
| 8 | Thấp | Thư mục `backup/` có các thư mục sao lưu mã thủ công (`truoc-giao-dien-moi-*`) không được dọn tự động. | Dọn thủ công định kỳ. |
| 9 | Thấp | Các tệp Apps Script cũ (`Code.gs`, `Index.html`, `HUONG_DAN_CAI_DAT.md`, `BAT_DAU_NHANH.md`, `appsscript.json`) ở thư mục gốc dễ gây nhầm. | Chuyển vào `legacy/` (thao tác bằng `git mv`, không mất lịch sử). |
| 10 | Thấp | Chưa có kiểm thử tự động cho giao diện. | Dùng danh sách kiểm tra thủ công ở [07 §7.2](07-kiem-thu.md#72-kiểm-tra-thủ-công-trước-khi-triển-khai); có thể thêm Playwright sau. |
| 11 | Thấp | Tài khoản `khach` dùng chung, nên nhật ký không biết ai đã xem. | Chỉ xử lý nếu có yêu cầu (xem QĐ-03). |
| 12 | Thấp | `app/README.md` ghi sao lưu nằm ở `data/backup/`; trên máy chủ thật, thư mục này là `/var/lib/qltl/backup/` (cùng thư mục với `DB_PATH`). | Đã ghi rõ ở [06](06-van-hanh.md). |
