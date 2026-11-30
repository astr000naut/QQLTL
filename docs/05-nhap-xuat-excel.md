# 5. Nhập và xuất Excel

## 5.1. Nguyên tắc

- File được đọc **trên trình duyệt** bằng SheetJS. Máy chủ chỉ nhận mảng các dòng ở dạng JSON, không nhận tệp `.xlsx`.
- Kiểm tra toàn bộ file trước khi ghi, không đụng tới dữ liệu.
- **Nhập là thay thế hoàn toàn**: mọi phòng, đội, cán bộ, chuyên đề, phân công hiện có bị xóa rồi ghi lại từ file. ID mới được cấp lại, nên đường dẫn cũ dạng `#cd-12` có thể trỏ sang mục khác.
- **Quá trình công tác được giữ theo mã cán bộ** (xem 5.4). Cán bộ hiện có mà không có trong file thì bị xóa cùng lịch sử. Người đã chuyển đi cần được giữ lại trong file, với trạng thái “Đã chuyển đi”.
- Muốn sửa hàng loạt: **Xuất toàn bộ dữ liệu** → sửa trong Excel → nhập lại.

## 5.2. Cấu trúc file (4 sheet)

Dòng 1 là tiêu đề và bị bỏ qua. Máy chủ đọc theo **vị trí cột**, không theo tên cột. Dòng trống bị bỏ qua. Mỗi sheet đọc tối đa 5.000 dòng, mỗi dòng tối đa 8 cột, mỗi ô tối đa 600 ký tự, khoảng trắng thừa bị gộp lại.

| Sheet (khóa JSON) | Cột A | Cột B | Cột C | Cột D | Cột E |
|---|---|---|---|---|---|
| **Cơ cấu** (`coCau`) | Phòng * | Tên viết tắt | Đội | | |
| **Cán bộ** (`canBo`) | Họ và tên * | Chức vụ | Đội * (để trống nếu đã chuyển đi) | Mã cán bộ | Trạng thái |
| **Chuyên đề** (`chuyenDe`) | Mã chuyên đề * | Tên chuyên đề * | Lĩnh vực | Đội phụ trách * (cách nhau `;` hoặc xuống dòng; đội đầu là đội chủ trì) | Ghi chú |
| **Phân công** (`phanCong`) | Mã chuyên đề * | Họ và tên * (có thể bỏ trống nếu ghi mã cán bộ) | Đội (chỉ cần khi trùng tên) | Vai trò * | Mã cán bộ |

Cột D, E của sheet Cán bộ và cột E của sheet Phân công là cột **thêm vào cuối** ở bản 2.1. Vì vậy file theo mẫu cũ (3 cột / 4 cột) vẫn nhập được: mọi cán bộ được tự cấp mã và coi là đang công tác.

Giá trị được chấp nhận (không phân biệt dấu và hoa thường):
- **Chức vụ**: để trống / `Cán bộ` / `CB` → Cán bộ; có chữ `phó` hoặc `DP` → Đội phó; có chữ `trưởng` hoặc `DT` → Đội trưởng.
- **Vai trò**: bắt đầu bằng `Chủ trì` hoặc `CT`; bắt đầu bằng `Phối hợp` hoặc `PH`.
- **Trạng thái**: để trống / `Đang công tác` → đang công tác; `Đã chuyển đi`, `Chuyển đi`, `Chuyển khỏi đơn vị`, `Nghỉ hưu`, `Thôi công tác`, `Thôi việc` (có thể thêm chữ `Đã` ở đầu) → đã chuyển khỏi đơn vị. Giá trị khác, ví dụ `Nghỉ phép`, bị báo lỗi.
- **Mã cán bộ**: tối đa 30 ký tự, chỉ gồm chữ, số và `. _ / -`; không phân biệt hoa thường. Bỏ trống thì hệ thống tự cấp `CBxxxx` (số tiếp theo, không trùng mã đã có trong file hay trong dữ liệu hiện tại) và cảnh báo một lần.

Trên giao diện, trình duyệt ánh xạ tên sheet sang khóa JSON. Tải file mẫu bằng nút *Tải file mẫu* (`mau-nhap-phan-cong.xlsx`).

## 5.3. Quy tắc kiểm tra (`parseImport` trong `src/nhap-excel/doc-file.js`)

Tên được so khớp sau khi chuẩn hóa (`norm`: bỏ dấu, chữ thường, gộp khoảng trắng). Vì vậy `Đội 1` và `doi  1` được coi là một.

### Lỗi (chặn ghi)
| Sheet | Lỗi |
|---|---|
| Cơ cấu | Thiếu tên phòng; đội trùng tên (kể cả ở phòng khác); sheet trống |
| Cán bộ | Thiếu họ tên; thiếu đội (với người đang công tác); chức vụ, trạng thái không hợp lệ; mã cán bộ sai định dạng hoặc trùng; đội không có trong Cơ cấu |
| Chuyên đề | Thiếu mã; thiếu tên; trùng mã; không có đội phụ trách; đội không có trong Cơ cấu |
| Phân công | Mã chuyên đề không tồn tại; vai trò không hợp lệ; không tìm thấy cán bộ (theo mã, hoặc theo họ tên + đội); **mã cán bộ không khớp họ tên**; **nhiều cán bộ trùng tên mà không ghi cột Đội / Mã cán bộ**; cán bộ đã chuyển đi; một người bị phân công trùng trong cùng chuyên đề |

Cách xác định cán bộ ở sheet Phân công: có **Mã cán bộ** thì dùng mã (họ tên nếu ghi phải khớp). Không có mã thì tìm theo họ tên trong số người đang công tác, lọc thêm theo cột Đội nếu có; còn từ hai người trở lên thì báo lỗi kèm danh sách mã để chọn.

Khi không tìm thấy tên, hệ thống gợi ý tên gần nhất (khoảng cách Levenshtein ≤ max(2, 25% độ dài)): *“Có phải "Đội 1"?”*.

### Cảnh báo (không chặn ghi)
- Chuyên đề chưa có cán bộ, hoặc có cán bộ nhưng chưa có ai chủ trì.
- Cán bộ chưa có mã (sẽ tự cấp). Hai dòng trùng họ tên trong cùng đội (có thể là ghi lặp một người).
- So với dữ liệu hiện tại: những ai đổi đội, chức vụ hoặc trạng thái (sẽ ghi vào quá trình công tác); những ai không có trong file (sẽ bị xóa cùng lịch sử).
- Đội chưa có cán bộ; phòng chưa có đội.
- Dòng phân công có mã nhưng chưa ghi họ tên.

## 5.4. Quy trình ghi (`apiGhiNhap`, `writeImport` trong `src/nhap-excel/ghi.js`)

1. Kiểm tra lại toàn bộ (không tin kết quả kiểm tra ở bước trước).
2. Sao lưu vào `<thư mục DB>/backup/truoc-nhap-YYYYMMDDHHMMSS.db` bằng `VACUUM INTO`. Chỉ giữ 10 bản `truoc-nhap-*.db` mới nhất (`CFG.KEEP_BACKUPS`).
3. Trong **một giao dịch**:
   - đọc quá trình công tác hiện có và so sánh cán bộ theo mã (`importDiff`);
   - đọc phân công và lịch sử phân công hiện có, khóa theo (mã cán bộ, mã chuyên đề);
   - xóa `lich_su_phan_cong, phan_cong, qua_trinh_cong_tac, chuyen_de_doi, chuyen_de, can_bo, doi, phong_ban`, rồi ghi lại theo thứ tự trong file (thứ tự dòng trở thành `thu_tu`);
   - chép lại quá trình công tác cho người có mã trùng. Id đội cũ trong lịch sử được đổi sang id đội mới **cùng tên**; nếu không còn đội cùng tên thì để trống id, vẫn giữ tên;
   - người có thay đổi được ghi thêm một dòng: đổi đội → *Điều chuyển*; chỉ đổi chức vụ → *Thay đổi chức vụ*; đang công tác → “Đã chuyển đi” → *Chuyển khỏi đơn vị*; ngược lại → *Tiếp nhận*. Ngày hiệu lực là hôm nay, ghi chú “Cập nhật từ file Excel”. Nếu cần đúng ngày theo quyết định, sửa lại dòng đó trên trang cán bộ;
   - người mới (mã chưa có trong dữ liệu) đang công tác được ghi dòng *Bắt đầu theo dõi*;
   - phân công trong file trùng cán bộ, chuyên đề và vai trò với phân công cũ thì **giữ ngày bắt đầu**; phân công mới lấy ngày nhập;
   - chép lại lịch sử phân công cho người có mã trùng (liên kết lại chuyên đề theo mã; chuyên đề không còn thì để trống liên kết, vẫn giữ mã, tên). Phân công cũ không còn trong file (hoặc đổi vai trò) được ghi vào lịch sử với lý do “Cập nhật từ file Excel”.
4. Ghi nhật ký kèm số lượng (đang công tác / đã chuyển đi, số thay đổi đã ghi, số người bị xóa), tăng `ver`.

Nếu lỗi ở bước 3, giao dịch bị hủy và dữ liệu cũ còn nguyên (có kiểm thử cho trường hợp này).

## 5.5. Xuất Excel (trên trình duyệt)

| Nút | Tệp | Nội dung |
|---|---|---|
| Tải file mẫu | `mau-nhap-phan-cong.xlsx` | 4 sheet có dữ liệu ví dụ |
| Xuất toàn bộ dữ liệu (quản trị) | `phan-cong-toan-bo-YYYY-MM-DD.xlsx` | 4 sheet đúng định dạng nhập (gồm cả người đã chuyển đi, có mã cán bộ), dùng để sửa rồi nhập lại. Thêm sheet **Quá trình công tác** chỉ để đọc; sheet này bị bỏ qua khi nhập. |
| Xuất Excel ở các trang danh sách | `<tên trang>-YYYY-MM-DD.xlsx` | 1 sheet “Chuyên đề” dạng báo cáo: mã, tên, lĩnh vực, đội chủ trì, đội phối hợp, phòng, cán bộ chủ trì, cán bộ phối hợp, ghi chú. Người trùng họ tên được ghi kèm mã, ví dụ `Nguyễn Văn An (CB0004)`. Đây là định dạng để đọc, **không dùng để nhập lại**. |

## 5.6. Giới hạn kích thước

Nginx đang đặt `client_max_body_size 2m` cho `/qltl/`; máy chủ Node cho phép 5 MB. File có vài nghìn dòng vẫn nằm trong giới hạn. Nếu nhập báo lỗi 413, tăng giới hạn trong cấu hình nginx (xem [09](09-ton-dong.md)).
