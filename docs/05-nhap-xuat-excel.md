# 5. Nhập và xuất Excel

## 5.1. Nguyên tắc

- File được đọc **trên trình duyệt** bằng SheetJS. Máy chủ chỉ nhận mảng các dòng ở dạng JSON, không nhận tệp `.xlsx`.
- Kiểm tra toàn bộ file trước khi ghi, không đụng tới dữ liệu.
- **Nhập là thay thế hoàn toàn**: mọi phòng, đội, cán bộ, chuyên đề, phân công hiện có bị xóa rồi ghi lại từ file. ID mới được cấp lại, nên đường dẫn cũ dạng `#cd-12` có thể trỏ sang mục khác.
- Muốn sửa hàng loạt: **Xuất toàn bộ dữ liệu** → sửa trong Excel → nhập lại.

## 5.2. Cấu trúc file (4 sheet)

Dòng 1 là tiêu đề và bị bỏ qua. Máy chủ đọc theo **vị trí cột**, không theo tên cột. Dòng trống bị bỏ qua. Mỗi sheet đọc tối đa 5.000 dòng, mỗi dòng tối đa 8 cột, mỗi ô tối đa 600 ký tự, khoảng trắng thừa bị gộp lại.

| Sheet (khóa JSON) | Cột A | Cột B | Cột C | Cột D | Cột E |
|---|---|---|---|---|---|
| **Cơ cấu** (`coCau`) | Phòng * | Tên viết tắt | Đội | | |
| **Cán bộ** (`canBo`) | Họ và tên * | Chức vụ | Đội * | | |
| **Chuyên đề** (`chuyenDe`) | Mã chuyên đề * | Tên chuyên đề * | Lĩnh vực | Đội phụ trách * (cách nhau `;` hoặc xuống dòng; đội đầu là đội chủ trì) | Ghi chú |
| **Phân công** (`phanCong`) | Mã chuyên đề * | Họ và tên * | Đội (chỉ cần khi trùng tên) | Vai trò * | |

Giá trị được chấp nhận (không phân biệt dấu và hoa thường):
- **Chức vụ**: để trống / `Cán bộ` / `CB` → Cán bộ; có chữ `phó` hoặc `DP` → Đội phó; có chữ `trưởng` hoặc `DT` → Đội trưởng.
- **Vai trò**: bắt đầu bằng `Chủ trì` hoặc `CT`; bắt đầu bằng `Phối hợp` hoặc `PH`.

Trên giao diện, trình duyệt ánh xạ tên sheet sang khóa JSON. Tải file mẫu bằng nút *Tải file mẫu* (`mau-nhap-phan-cong.xlsx`).

## 5.3. Quy tắc kiểm tra (`parseImport` trong `server.js`)

Tên được so khớp sau khi chuẩn hóa (`norm`: bỏ dấu, chữ thường, gộp khoảng trắng). Vì vậy `Đội 1` và `doi  1` được coi là một.

### Lỗi (chặn ghi)
| Sheet | Lỗi |
|---|---|
| Cơ cấu | Thiếu tên phòng; đội trùng tên (kể cả ở phòng khác); sheet trống |
| Cán bộ | Thiếu họ tên; thiếu đội; chức vụ không hợp lệ; đội không có trong Cơ cấu; trùng tên trong cùng đội |
| Chuyên đề | Thiếu mã; thiếu tên; trùng mã; không có đội phụ trách; đội không có trong Cơ cấu |
| Phân công | Mã chuyên đề không tồn tại; vai trò không hợp lệ; không tìm thấy cán bộ; **nhiều cán bộ trùng tên mà không ghi cột Đội**; một người bị phân công trùng trong cùng chuyên đề |

Khi không tìm thấy tên, hệ thống gợi ý tên gần nhất (khoảng cách Levenshtein ≤ max(2, 25% độ dài)): *“Có phải "Đội 1"?”*.

### Cảnh báo (không chặn ghi)
- Chuyên đề chưa có cán bộ, hoặc có cán bộ nhưng chưa có ai chủ trì.
- Đội chưa có cán bộ; phòng chưa có đội.
- Dòng phân công có mã nhưng chưa ghi họ tên.

## 5.4. Quy trình ghi (`apiGhiNhap`)

1. Kiểm tra lại toàn bộ (không tin kết quả kiểm tra ở bước trước).
2. Sao lưu vào `<thư mục DB>/backup/truoc-nhap-YYYYMMDDHHMMSS.db` bằng `VACUUM INTO`. Chỉ giữ 10 bản `truoc-nhap-*.db` mới nhất (`CFG.KEEP_BACKUPS`).
3. Trong **một giao dịch**: xóa `phan_cong, chuyen_de_doi, chuyen_de, can_bo, doi, phong_ban` rồi ghi lại theo thứ tự trong file. Thứ tự dòng trong file trở thành `thu_tu`.
4. Ghi nhật ký kèm số lượng, tăng `ver`.

Nếu lỗi ở bước 3, giao dịch bị hủy và dữ liệu cũ còn nguyên (có kiểm thử cho trường hợp này).

## 5.5. Xuất Excel (trên trình duyệt)

| Nút | Tệp | Nội dung |
|---|---|---|
| Tải file mẫu | `mau-nhap-phan-cong.xlsx` | 4 sheet có dữ liệu ví dụ |
| Xuất toàn bộ dữ liệu (quản trị) | `phan-cong-toan-bo-YYYY-MM-DD.xlsx` | 4 sheet đúng định dạng nhập, dùng để sửa rồi nhập lại |
| Xuất Excel ở các trang danh sách | `<tên trang>-YYYY-MM-DD.xlsx` | 1 sheet “Chuyên đề” dạng báo cáo: mã, tên, lĩnh vực, đội chủ trì, đội phối hợp, phòng, cán bộ chủ trì, cán bộ phối hợp, ghi chú. Đây là định dạng để đọc, **không dùng để nhập lại**. |

## 5.6. Giới hạn kích thước

Nginx đang đặt `client_max_body_size 2m` cho `/qltl/`; máy chủ Node cho phép 5 MB. File có vài nghìn dòng vẫn nằm trong giới hạn. Nếu nhập báo lỗi 413, tăng giới hạn trong cấu hình nginx (xem [09](09-ton-dong.md)).
