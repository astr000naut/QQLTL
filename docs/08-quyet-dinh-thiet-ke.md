# 8. Quyết định thiết kế

Ghi lại *vì sao* hệ thống được làm như hiện tại, để người sau không phải đoán. Khi có quyết định mới, thêm một mục theo cùng mẫu (Bối cảnh – Quyết định – Hệ quả).

## QĐ-01. Node.js thuần + SQLite, không dùng thư viện npm
- **Bối cảnh:** máy chủ nội bộ có thể không có Internet; ít người bảo trì.
- **Quyết định:** chỉ dùng mô-đun có sẵn của Node (`node:http`, `node:sqlite`, `node:crypto`). SheetJS đóng gói sẵn trong `public/vendor/`.
- **Hệ quả:** không cần `npm install`, không lo lỗ hổng từ thư viện phụ thuộc; triển khai chỉ là chép tệp. Đổi lại phải tự viết định tuyến và xác thực, và cần Node ≥ 22.13.

## QĐ-02. Chuyển từ Google Apps Script (bản 1.x) sang máy chủ riêng
- **Bối cảnh:** bản đầu “Theo dõi hồ sơ” chạy trên Google Sheets + Apps Script (các tệp `Code.gs`, `Index.html` ở thư mục gốc).
- **Quyết định:** viết lại thành ứng dụng Node + SQLite chạy trên máy chủ của đơn vị (commit `9da3d46`), sau đó đổi hẳn nghiệp vụ sang phân công chuyên đề (commit `8de0365`).
- **Hệ quả:** dữ liệu do đơn vị tự giữ, không phụ thuộc tài khoản Google. Các tệp Apps Script chỉ còn để tham khảo.

## QĐ-03. Chỉ 2 tài khoản cố định (quản trị / tra cứu)
- **Bối cảnh:** người dùng cần tra cứu nhanh, không muốn quản lý tài khoản cho từng cán bộ; chỉ một người nhập liệu.
- **Quyết định:** một tài khoản `quantri` (ghi) và một tài khoản `khach` dùng chung (chỉ đọc).
- **Hệ quả:** đơn giản; nhưng nhật ký không phân biệt được *ai* trong số những người dùng chung tài khoản. Muốn phân quyền theo người thì phải đổi schema `users` và `auth()`.

## QĐ-04. Tải toàn bộ dữ liệu về trình duyệt
- **Quyết định:** `apiTaiDuLieu` trả toàn bộ dữ liệu; tìm kiếm, lọc, thống kê, xuất Excel đều làm trên trình duyệt.
- **Hệ quả:** mọi thao tác tra cứu có phản hồi tức thì và API rất ít hàm. Cách này phù hợp quy mô vài nghìn bản ghi; nếu lớn hơn nhiều cần chuyển sang truy vấn phía máy chủ.

## QĐ-05. Khóa lạc quan bằng một số phiên bản toàn cục
- **Quyết định:** bảng `meta.ver` tăng sau mỗi lần ghi; mọi API ghi nhận `ver` và từ chối nếu lệch.
- **Hệ quả:** không bao giờ ghi đè dữ liệu người khác vừa sửa. Do số phiên bản là toàn cục, sửa hai mục *khác nhau* cùng lúc cũng bị từ chối, nhưng chấp nhận được vì thường chỉ có một quản trị viên.

## QĐ-06. Nhập Excel thay thế toàn bộ, kiểm tra hai lần
- **Bối cảnh:** dữ liệu gốc của đơn vị nằm trong Excel; nhập kiểu “gộp” dễ để lại bản ghi thừa và khó giải thích.
- **Quyết định:** kiểm tra toàn bộ file trước (không ghi), báo lỗi theo dòng kèm gợi ý; ghi thì xóa sạch rồi ghi lại trong một giao dịch, có sao lưu ngay trước đó.
- **Hệ quả:** kết quả luôn đúng bằng nội dung file. ID thay đổi sau mỗi lần nhập. Quy trình sửa hàng loạt là xuất → sửa → nhập lại.

## QĐ-07. Tên đội duy nhất toàn hệ thống
- **Bối cảnh:** sheet Cán bộ, Chuyên đề và Phân công chỉ ghi tên đội, không ghi tên phòng.
- **Quyết định:** ràng buộc `UNIQUE` trên `doi.ten`.
- **Hệ quả:** file Excel ngắn gọn, không nhập nhằng. Các đơn vị có đội trùng tên ở hai phòng phải đặt tên phân biệt (ví dụ “Đội 1 – NV1”).

## QĐ-08. Đội chủ trì = đội đầu tiên
- **Quyết định:** không có cột vai trò riêng cho đội; `chuyen_de_doi.chu_quan = 1` cho đội ở vị trí đầu, trong Excel là đội ghi đầu tiên.
- **Hệ quả:** nhập liệu đơn giản (một ô, cách nhau bằng `;`). Giao diện tách thành ô “Đội chủ trì” và “Đội phối hợp” cho dễ hiểu.

## QĐ-09. Cán bộ phối hợp có thể ngoài đội phụ trách
- **Quyết định:** `phan_cong` không ràng buộc cán bộ phải thuộc đội phụ trách chuyên đề.
- **Hệ quả:** phản ánh đúng thực tế điều động chéo; trang đội có mục “Cán bộ đội khác tham gia”.

## QĐ-10. Dữ liệu triển khai mới dùng tệp DB mới
- **Quyết định:** khi lên bản 2.0, đổi `DB_PATH` sang `phancong.db` thay vì migrate `qltl.db`.
- **Hệ quả:** lúc chuyển đổi có thể quay lại bản cũ (hiện tệp `qltl.db` không còn trên máy chủ). Chưa có cơ chế migration cho các thay đổi schema sau này (xem [03 §3.5](03-co-so-du-lieu.md#35-thay-đổi-schema-migration)).
