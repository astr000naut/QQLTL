# 1. Đặc tả yêu cầu

> Tài liệu này được viết lại từ mã nguồn phiên bản 2.0.0 (commit `5e6efd8`, 29/11/2026). Khi yêu cầu thay đổi, sửa tài liệu này trước rồi mới sửa mã.

## 1.1. Mục tiêu

Đơn vị cần một nơi duy nhất để trả lời nhanh các câu hỏi:

- Chuyên đề X do **đội nào** chủ trì, đội nào phối hợp? **Cán bộ nào** chủ trì, ai phối hợp?
- Đội Y / phòng Z đang phụ trách **những chuyên đề nào**?
- Cán bộ A đang tham gia **những chuyên đề nào**, với vai trò gì?
- Những chuyên đề nào **chưa có cán bộ chủ trì**?

Trước đây thông tin này nằm rải rác trong các file Excel. Hệ thống phải cho nhập lại từ Excel và xuất ra Excel.

## 1.2. Phạm vi

**Trong phạm vi:** quản lý cơ cấu phòng › đội › cán bộ; danh mục chuyên đề; phân công đội và cán bộ cho chuyên đề; tra cứu, lọc, in; nhập/xuất Excel; nhật ký thao tác; sao lưu.

**Ngoài phạm vi:** theo dõi tiến độ hay kết quả chuyên đề, quản lý văn bản, phân quyền theo từng phòng/đội, tài khoản riêng cho từng cán bộ.

## 1.3. Người dùng và quyền

Hệ thống chỉ có **2 tài khoản cố định**, được tạo tự động khi khởi động lần đầu:

| Tài khoản | Vai trò (`vaiTro`) | Quyền |
|---|---|---|
| `quantri` | `quan_tri`: quản trị viên | Xem; thêm, sửa, xóa mọi dữ liệu; nhập Excel; xem nhật ký; tải bản sao lưu; đổi mật khẩu của mình; đặt mật khẩu cho tài khoản `khach` |
| `khach` | `khach`: tài khoản tra cứu | Chỉ xem, tìm kiếm, in, xuất Excel. Không tự đổi được mật khẩu. |

Quyền được kiểm tra **ở máy chủ** cho từng lời gọi API; giao diện chỉ ẩn nút.

## 1.4. Đối tượng nghiệp vụ

```
Phòng ban ──< Đội ──< Cán bộ
                │         │
                │         └──< Phân công >── Chuyên đề
                └────< Chuyên đề–Đội >───────┘
```

| Đối tượng | Thuộc tính | Ghi chú |
|---|---|---|
| **Phòng ban** | Tên (duy nhất), tên viết tắt, thứ tự | Viết tắt bỏ trống thì tự lấy chữ cái đầu mỗi từ (tối đa 6 ký tự). |
| **Đội** | Tên (**duy nhất toàn hệ thống**), phòng, thứ tự | Tên đội không được trùng kể cả giữa các phòng khác nhau. |
| **Cán bộ** | Họ tên, chức vụ (Đội trưởng / Đội phó / Cán bộ), đội, thứ tự | Họ tên chỉ cần duy nhất **trong một đội**; hai đội có thể có người trùng tên. |
| **Chuyên đề** | Mã (duy nhất), tên, lĩnh vực, ghi chú | Mã gợi ý mặc định khi thêm mới: `CĐ-01`, `CĐ-02`… |
| **Chuyên đề–Đội** | Chuyên đề, đội, cờ *chủ quản*, thứ tự | Mỗi chuyên đề có **ít nhất 1 đội**. Đội đầu tiên là **đội chủ trì**; các đội sau là **đội phối hợp**. |
| **Phân công** | Chuyên đề, cán bộ, vai trò (Chủ trì / Phối hợp) | Mỗi cán bộ xuất hiện tối đa 1 lần trong một chuyên đề. Cán bộ có thể **ngoài** các đội phụ trách chuyên đề đó. |

## 1.5. Chức năng

### Tra cứu (mọi tài khoản)
| Mã | Chức năng | Mô tả |
|---|---|---|
| TC-01 | Trang tra cứu | Ô tìm kiếm lớn, số liệu tổng (phòng, đội, cán bộ, chuyên đề), danh sách phòng. Quản trị viên thấy thêm cảnh báo các chuyên đề chưa có cán bộ chủ trì. |
| TC-02 | Tìm kiếm nhanh | Tìm theo mã/tên chuyên đề, tên cán bộ, đội, phòng; **không phân biệt dấu** và hoa thường; điều hướng bằng phím ↑ ↓ Enter. |
| TC-03 | Danh mục chuyên đề | Bảng có lọc theo từ khóa, phòng, đội, lĩnh vực, “chưa có chủ trì”; xuất Excel đúng danh sách đang lọc. |
| TC-04 | Phiếu chuyên đề | Mã, tên, lĩnh vực, đội chủ trì/phối hợp, phòng, cán bộ chủ trì/phối hợp, ghi chú. |
| TC-05 | Trang cán bộ | Danh sách chuyên đề được phân công (đếm chủ trì/phối hợp), cán bộ cùng đội. |
| TC-06 | Trang đội | Chuyên đề của đội, cán bộ của đội, cán bộ đội khác tham gia; bảng chéo cán bộ × chuyên đề (ký hiệu C/P) để in. |
| TC-07 | Trang phòng | Các đội (đội trưởng, số cán bộ, số chuyên đề), chuyên đề của phòng, lọc theo đội. |
| TC-08 | Cơ cấu tổ chức | Sơ đồ phòng › đội › cán bộ, có ô lọc. |
| TC-09 | In | Mọi trang có bản in riêng (ẩn menu, có dòng “Ngày in”). Giao diện điện thoại hiển thị dạng thẻ. |

### Quản trị (chỉ `quantri`)
| Mã | Chức năng | Mô tả |
|---|---|---|
| QT-01 | Thêm/sửa/xóa phòng | Không xóa được phòng còn đội. |
| QT-02 | Thêm/sửa/xóa đội | Không xóa được đội còn cán bộ hoặc còn chuyên đề. |
| QT-03 | Thêm/sửa/xóa cán bộ | Khi **chuyển đội**, hỏi *giữ* hay *gỡ* các phân công hiện có. Xóa cán bộ thì các phân công của người đó bị xóa theo. |
| QT-04 | Thêm/sửa/xóa chuyên đề | Biểu mẫu tách: Đội chủ trì (bắt buộc), Đội phối hợp, Cán bộ chủ trì, Cán bộ phối hợp. |
| QT-05 | Sửa ngay trên trang xem | Các nút Thêm/Sửa/Xóa hiện ngay trên trang phòng, đội, cán bộ, chuyên đề. |
| QT-06 | Xác nhận | Hộp xác nhận khi xóa; cảnh báo khi đóng biểu mẫu còn thay đổi chưa lưu. |
| QT-07 | Nhập dữ liệu từ Excel | Tải file mẫu → chọn file → hệ thống kiểm tra toàn bộ → hiện lỗi/cảnh báo theo dòng và so sánh số lượng cũ/mới → tích ô xác nhận → ghi. **Thay thế toàn bộ** dữ liệu. Chi tiết: [05](05-nhap-xuat-excel.md). |
| QT-08 | Xuất toàn bộ dữ liệu | Xuất đúng định dạng file mẫu để sửa rồi nhập lại. |
| QT-09 | Nhật ký hệ thống | 300 thao tác gần nhất (thời gian, tài khoản, hành động, chi tiết). |
| QT-10 | Tải bản sao lưu | Tải file `.db` (SQLite) của toàn bộ dữ liệu. |
| QT-11 | Quản lý tài khoản | Đổi mật khẩu quản trị; đặt mật khẩu cho `khach` (làm mọi phiên `khach` đang mở bị đăng xuất). |

## 1.6. Quy tắc nghiệp vụ

| Mã | Quy tắc |
|---|---|
| BR-01 | Tên phòng duy nhất; tên đội duy nhất trong toàn hệ thống; mã chuyên đề duy nhất; (đội, họ tên cán bộ) duy nhất. |
| BR-02 | Chuyên đề phải có ít nhất một đội; đội đầu tiên là đội chủ trì (`chu_quan = 1`). |
| BR-03 | Một cán bộ không được phân công hai lần trong cùng chuyên đề. |
| BR-04 | Chuyên đề không có cán bộ chủ trì vẫn được lưu, nhưng bị cảnh báo (trang tra cứu, bộ lọc, khi nhập Excel). |
| BR-05 | Xóa phòng/đội chỉ khi đã trống (ràng buộc `RESTRICT`). Xóa cán bộ/chuyên đề thì xóa luôn phân công liên quan (`CASCADE`). |
| BR-06 | Nhập Excel chỉ ghi khi **không còn lỗi**; cảnh báo không chặn ghi. Trước khi ghi luôn tạo bản sao lưu. |
| BR-07 | Mọi thao tác ghi kèm số phiên bản dữ liệu (`ver`). Nếu dữ liệu đã bị thay đổi ở nơi khác, thao tác bị từ chối và trang tự tải lại (chống ghi đè lẫn nhau). |
| BR-08 | Mật khẩu: 8–100 ký tự, có cả chữ và số; mật khẩu mới phải khác mật khẩu cũ. |
| BR-09 | Mọi thao tác ghi, đăng nhập (kể cả thất bại), đổi mật khẩu, nhập Excel, tải sao lưu đều được ghi nhật ký. |

## 1.7. Yêu cầu phi chức năng

| Nhóm | Yêu cầu |
|---|---|
| Triển khai | Chạy trong mạng nội bộ không có Internet: không cần `npm install`; thư viện Excel (SheetJS 0.20.3) đóng gói sẵn. |
| Bảo mật | Mật khẩu băm scrypt + salt riêng; tạm khóa 15 phút sau 5 lần sai (theo IP + tên đăng nhập) hoặc 30 lần sai (theo IP); phiên quản trị hết hạn sau 15 phút không thao tác (tối đa 6 giờ); phiên khách 12 giờ, hoặc 30 ngày nếu tích “Ghi nhớ”; có CSP, chặn nhúng khung, `noindex`, không lưu bộ nhớ đệm. |
| Toàn vẹn | Mỗi thao tác ghi là một giao dịch SQLite; nhập Excel lỗi giữa chừng thì dữ liệu cũ còn nguyên. |
| Quy mô | Dự kiến vài trăm chuyên đề và cán bộ. Mỗi lần tải trang, máy chủ gửi toàn bộ dữ liệu về trình duyệt. Mỗi sheet Excel nhận tối đa 5.000 dòng. |
| Ngôn ngữ | Toàn bộ giao diện, thông báo lỗi và nhật ký bằng tiếng Việt, dùng thuật ngữ hành chính. |
| Thiết bị | Máy tính, điện thoại (bảng chuyển thành thẻ), bản in khổ A4. |
