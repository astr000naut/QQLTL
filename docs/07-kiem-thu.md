# 7. Kiểm thử

## 7.1. Kiểm thử tự động

```bash
cd app
node test.js        # hoặc: npm test
```
- Dùng DB tạm trong thư mục tạm của hệ điều hành và cổng ngẫu nhiên, **không đụng dữ liệu thật**.
- Kết thúc bằng dòng `Tất cả kiểm thử đều qua.` Nếu có lỗi, chương trình dừng ở bước hỏng và in chi tiết.
- Bước “ghi nhập thất bại giữa chừng” cố ý tạo lỗi, nên sẽ in ra một ngăn xếp `Error: mô phỏng lỗi đĩa`. Đây là hành vi đúng.

Các kịch bản đang có (lần chạy gần nhất 30/11/2026: tất cả đều qua):

| # | Kịch bản | Quy tắc liên quan |
|---|---|---|
| 1 | Đăng nhập lần đầu, bắt buộc đổi mật khẩu quản trị, chính sách mật khẩu | BR-08 |
| 1a | Nâng cấp DB 2.0 (tiến trình riêng): cấp mã theo id, giữ id và phân công, ghi “Bắt đầu theo dõi”, có sao lưu, chạy lần hai không nâng cấp lại | 3.5 |
| 2 | Khách bị chặn mọi thao tác ghi / quản trị | 1.3 |
| 3 | Kiểm tra nhập: file hợp lệ (theo mẫu cũ, chưa có mã), cảnh báo chuyên đề chưa có người, cảnh báo sẽ tự cấp mã | BR-04 |
| 4 | Kiểm tra nhập: bắt đủ các loại lỗi, không ghi khi còn lỗi | BR-06 |
| 5 | Ghi nhập, đọc lại đúng, có bản sao lưu trước khi ghi | BR-06 |
| 6 | Ghi nhập thất bại giữa chừng thì dữ liệu cũ còn nguyên | Toàn vẹn |
| 7 | Từ chối ghi khi trình duyệt giữ phiên bản dữ liệu cũ | BR-07 |
| 8 | Ràng buộc xóa phòng / đội | BR-05 |
| 9 | Chuyên đề nhiều đội, người ngoài đội, sửa chuyên đề | BR-02, BR-03 |
| 10 | Mã cán bộ: tự cấp, chặn trùng mã (không phân biệt hoa thường), chặn sai định dạng, cho phép trùng họ tên; thêm cán bộ ghi “Tiếp nhận” | BR-01, QT-03 |
| 10a | Điều chuyển, thay đổi chức vụ: ghi lịch sử (đội, phòng, chức vụ cũ/mới, số quyết định), kiểm tra ngày (sai, sau hôm nay, trước lần thay đổi gần nhất), giữ / gỡ phân công | QT-03a, BR-10, BR-11 |
| 11 | Xóa cán bộ (phân công và quá trình công tác xóa theo), xóa chuyên đề | BR-05 |
| 11a | Chuyển khỏi đơn vị (bắt buộc lý do, gỡ phân công, không phân công lại được), tiếp nhận trở lại, sửa / xóa dòng quá trình công tác | QT-03b–d, BR-12 |
| 11b | Nhập lại theo mã cán bộ: giữ lịch sử, đổi id đội cũ sang id mới; ghi điều chuyển / chuyển đi; cảnh báo người không có trong file; lỗi mã không khớp tên, trùng mã, trạng thái sai, phân công người đã chuyển đi | BR-13 |
| 12 | Nhật ký, sao lưu, đổi mật khẩu khách làm phiên khách cũ hết hiệu lực | BR-09, QT-11 |
| 13 | Thời hạn phiên: quản trị 15 phút nhàn rỗi; khách 12 giờ, hoặc 30 ngày nếu ghi nhớ | 1.7 |
| 14 | Tiêu đề bảo mật, tệp SheetJS, `/healthz` | 2.5 |

Chưa có kiểm thử tự động cho giao diện (`index.html`). Khi làm bản 2.1, giao diện được chạy thử trong Node với DOM giả: vẽ mọi trang, mở mọi hộp thoại, xuất Excel rồi nhập lại. Kịch bản này không lưu trong repo.

## 7.2. Kiểm tra thủ công trước khi triển khai

Chạy cục bộ: `cd app && PORT=3999 DB_PATH=/tmp/thu.db node server.js`, rồi mở `http://localhost:3999`.

- [ ] Đăng nhập `quantri` (đổi mật khẩu lần đầu) và `khach`
- [ ] Nhập file mẫu → thấy lỗi/cảnh báo, so sánh số lượng → xác nhận → ghi
- [ ] Tìm kiếm không dấu (ví dụ `nguyen van`) ra đúng kết quả
- [ ] Mở trang chuyên đề, cán bộ, đội, phòng, cơ cấu; lọc danh mục chuyên đề
- [ ] Thêm / sửa / xóa chuyên đề
- [ ] Thêm cán bộ: mã được gợi ý; gõ họ tên trùng người khác thì có cảnh báo
- [ ] Điều chuyển một cán bộ (thử cả giữ và gỡ phân công); đổi chức vụ; xem bảng “Quá trình công tác” và mục “Biến động cán bộ của đội”
- [ ] Chuyển khỏi đơn vị một cán bộ đang chủ trì chuyên đề: có báo trước chuyên đề mất người chủ trì; người đó hiện ở cuối trang Cơ cấu tổ chức và tìm thấy kèm nhãn; tiếp nhận trở lại
- [ ] Sửa ngày hiệu lực / số quyết định của một dòng quá trình công tác; ô ngày không cho chọn sau hôm nay
- [ ] Mở hai tab cùng sửa một mục → tab thứ hai nhận thông báo “Dữ liệu vừa được thay đổi…”
- [ ] Xuất Excel toàn bộ rồi nhập lại → số lượng không đổi, không có cảnh báo “thay đổi” hay “không có trong file”, quá trình công tác còn nguyên
- [ ] Xem bản in (Ctrl+P) và giao diện điện thoại (DevTools, chiều rộng 375 px)
- [ ] Tài khoản `khach` không thấy menu Quản trị; gõ thẳng `#nhap-du-lieu` thì báo không có quyền

## 7.3. Viết thêm kiểm thử

Trong `test.js` có sẵn các hàm trợ giúp:
- `ok(fn, …args)`: gọi API và khẳng định thành công, trả `data`.
- `bad(fn, /regex lỗi/, …args)`: khẳng định thất bại với thông báo khớp mẫu.
- `step('mô tả')`: in dấu ✓ sau mỗi nhóm.

Thêm khối mới **trước** dòng kiểm tra tiêu đề bảo mật ở cuối tệp, dùng token `A` (quản trị) hoặc `K` (khách) đã có.
