# 9. Việc tồn đọng và hạn chế đã biết

Cập nhật lần cuối: 30/11/2026. Khi xử lý xong một mục, đánh dấu ✅ kèm commit, hoặc xóa mục đó và ghi vào [CHANGELOG](CHANGELOG.md).

| # | Mức | Vấn đề | Đề xuất |
|---|---|---|---|
| 1 | Cao | **Chưa có sao lưu định kỳ.** Bản sao lưu chỉ được tạo khi nhập Excel hoặc khi tải thủ công, và đều nằm trên cùng máy chủ. | Thêm systemd timer chạy lệnh sao lưu ở [06 §6.2](06-van-hanh.md#62-sao-lưu) hằng ngày và chép ra máy khác. |
| 2 | Cao | `/root/qltl-tai-khoan-mau.tsv` chứa mật khẩu tạm ở dạng chữ thường. | Xóa nếu không còn dùng. |
| 3 | Trung bình | Nginx giới hạn 2 MB, máy chủ Node cho phép 5 MB. File Excel lớn sẽ bị nginx trả 413 mà giao diện không giải thích rõ. | Đặt `client_max_body_size 5m` cho `/qltl/`, hoặc hạ `MAX_BODY` ở `src/config.js` cho khớp. |
| 4 | Trung bình | Triển khai bằng tay (chép tệp), dễ sót hoặc lệch so với git. | Viết script `deploy.sh` theo các bước ở [06 §6.4](06-van-hanh.md#64-cập-nhật-mã-nguồn-triển-khai-bản-mới). |
| 5 | ✅ | Chưa có cơ chế migration schema. | Đã có các bước nâng cấp đánh số theo `user_version` (bản 2.1, xem [03 §3.5](03-co-so-du-lieu.md#35-thay-đổi-schema-migration)). |
| 6 | Thấp | Bảng `log` không bao giờ được dọn. | Xóa bản ghi cũ hơn N năm, hoặc giữ nguyên nếu cần lưu vết lâu dài. |
| 7 | Thấp | Bộ đếm đăng nhập sai nằm trong bộ nhớ, mất khi khởi động lại. | Chấp nhận được, hoặc lưu vào SQLite. |
| 8 | Thấp | Thư mục `backup/` có các thư mục sao lưu mã thủ công (`truoc-giao-dien-moi-*`) không được dọn tự động. | Dọn thủ công định kỳ. |
| 9 | ✅ | Các tệp Apps Script cũ ở thư mục gốc dễ gây nhầm. | Đã chuyển vào `legacy/`. |
| 10 | Thấp | Kiểm thử giao diện chỉ chạy trong Node với DOM giả (`test/giao-dien.test.js`), chưa kiểm tra trên trình duyệt thật. | Dùng danh sách kiểm tra thủ công ở [07 §7.2](07-kiem-thu.md#72-kiểm-tra-thủ-công-trước-khi-triển-khai); có thể thêm Playwright khi có môi trường có trình duyệt. |
| 13 | Trung bình | Điều chuyển chỉ cho chọn **giữ hết** hoặc **gỡ hết** phân công; chưa chọn được cho từng chuyên đề, chưa giao lại cho người khác ngay trong hộp thoại. (Bản 2.3 đã lưu lịch sử phân công và mở hộp thoại phân công ở đội mới sau khi điều chuyển.) | Thêm bảng “bàn giao” trong hộp thoại điều chuyển / chuyển đi. |
| 21 | Thấp | Lịch sử phân công chưa sửa / xóa được trên giao diện, chưa có trong file Excel xuất toàn bộ. | Thêm khi có nhu cầu (QĐ-18). |
| 14 | Thấp | Chưa chuyển được nhiều cán bộ cùng lúc (ngoài cách nhập Excel). | Thêm chức năng chuyển hàng loạt nếu thường xuyên tổ chức lại đội. |
| 15 | Thấp | Chưa ghi được quá trình công tác **trước khi** dùng hệ thống (ví dụ các đội đã qua từ năm 2015). Dữ liệu có từ trước chỉ có một dòng “Bắt đầu theo dõi” không rõ ngày. | Thêm chức năng “Thêm dòng quá trình công tác” nhập tay nếu cần. |
| 16 | Thấp | Ngày hiệu lực không được sau hôm nay, nên quyết định ban hành trước phải chờ đến ngày hiệu lực mới ghi. | Chỉ xử lý nếu có yêu cầu: cần cơ chế “thay đổi chờ hiệu lực”. |
| 17 | Thấp | Khi nhập Excel, thay đổi đội/chức vụ được ghi với ngày hiệu lực là ngày nhập, không phải ngày theo quyết định. | Sửa ngày ở trang cán bộ; hoặc thêm cột ngày hiệu lực vào sheet Cán bộ. |
| 11 | Thấp | Tài khoản `khach` dùng chung, nên nhật ký không biết ai đã xem. | Chỉ xử lý nếu có yêu cầu (xem QĐ-03). |
| 12 | Thấp | `app/README.md` ghi sao lưu nằm ở `data/backup/`; trên máy chủ thật, thư mục này là `/var/lib/qltl/backup/` (cùng thư mục với `DB_PATH`). | Đã ghi rõ ở [06](06-van-hanh.md). |
| 18 | Thấp | Còn khoảng 40 dòng dài hơn 240 ký tự, phần lớn là mẫu HTML trong `public/js/` (`npm run check` liệt kê). Chưa có công cụ tự định dạng. | Tách dần khi sửa tới; hoặc dùng Prettier khi có môi trường có npm (QĐ-13). |
| 19 | Thấp | `test/api.test.js` là một kịch bản dài chạy tuần tự: hỏng một bước thì các bước sau không chạy. | Khi thêm kịch bản mới, viết thành tệp riêng với `createApp()` riêng (xem [07 §7.3](07-kiem-thu.md#73-viết-thêm-kiểm-thử)). |
| 20 | Thấp | Giao diện vẫn dùng biến toàn cục giữa các tệp `public/js/` (script thường, không phải module). | Chuyển sang ES module nếu giao diện lớn thêm nhiều (QĐ-13). |
