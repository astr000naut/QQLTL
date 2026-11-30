# Lịch sử thay đổi

Ghi mới nhất lên đầu. Mỗi mục gồm ngày, commit và các thay đổi người dùng nhìn thấy.

## [Chưa phát hành]
- Bổ sung bộ tài liệu dự án trong `docs/` và `README.md` ở thư mục gốc.

## 2.0.0 (29/11/2026): Phân công chuyên đề

### `5e6efd8`: Làm lại giao diện
- Đầu trang mới; gom chức năng quản trị vào menu **Quản trị**.
- Phiếu thông tin chuyên đề dạng bảng; danh sách 4 cột, dạng thẻ trên điện thoại.
- Trang đội: bảng chuyên đề và cán bộ; bảng chéo đưa vào phần tùy chọn, ký hiệu C/P.
- Biểu mẫu chuyên đề tách Đội chủ trì / Đội phối hợp, Cán bộ chủ trì / phối hợp.
- Hộp xác nhận khi xóa và khi đóng biểu mẫu chưa lưu.
- Trang nhập dữ liệu có so sánh số lượng và ô xác nhận trước khi ghi.
- Chuẩn hóa câu chữ phía máy chủ theo thuật ngữ hành chính.
- Đã triển khai lên `/opt/qltl`; mã giao diện cũ lưu ở `/var/lib/qltl/backup/truoc-giao-dien-moi-20261129173802/`.

### `e879a5b`: Giao diện tra cứu, sửa trực tiếp, nhập/xuất Excel, in
- Tra cứu không dấu; trang chuyên đề, cán bộ, đội (ma trận), phòng; sơ đồ tổ chức; danh mục chuyên đề có lọc.
- Quản trị sửa ngay trên các trang xem; chuyển đội hỏi giữ hay gỡ phân công; xóa 2 bước.
- Nhập Excel: kiểm tra trước, báo lỗi từng dòng, xác nhận 2 bước; xuất Excel từng trang; in.
- Nhật ký, sao lưu, đổi mật khẩu.
- Sửa `clientIp` / `TRUST_PROXY`; đường dẫn API tương đối để chạy được dưới `/qltl/`.

### `8de0365`: Schema mới, API, 2 tài khoản
- Thay mô hình hồ sơ bằng phòng ban › đội › cán bộ, chuyên đề (nhiều đội), phân công chủ trì/phối hợp.
- 2 tài khoản cố định `quantri` / `khach`.
- Kiểm tra nhập Excel phía máy chủ; đóng gói SheetJS 0.20.3.
- DB mới `phancong.db` (không migrate từ `qltl.db`).

## 1.x (27/11/2026): Theo dõi hồ sơ
- `9da3d46`: Ứng dụng Node.js + SQLite “Theo dõi hồ sơ”, kèm phiên bản Google Apps Script (`Code.gs`, `Index.html`).
- `f50ab11`: Commit khởi tạo.
