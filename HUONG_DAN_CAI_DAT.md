# Hướng dẫn cài đặt web app "Theo dõi hồ sơ"

Cần chuẩn bị: một tài khoản Google (nên là tài khoản của trường hoặc của trưởng nhóm, **có bật xác minh 2 bước**) và 2 file `Code.gs`, `Index.html`. Thời gian cài đặt khoảng 15 phút.

---

## Bước 1. Tạo Google Sheet
1. Vào sheets.google.com và tạo một bảng tính trống. Đặt tên, ví dụ *Theo dõi hồ sơ – nội bộ*.
2. **Không chia sẻ** file này cho thành viên trong nhóm (xem phần Bảo mật bên dưới).

## Bước 2. Dán mã nguồn
1. Trong Sheet, chọn **Tiện ích mở rộng → Apps Script**.
2. Ở file `Mã.gs` (hoặc `Code.gs`), xóa toàn bộ nội dung có sẵn rồi dán nội dung file **Code.gs**.
3. Bấm dấu **＋** cạnh mục *Tệp* → **HTML**, đặt tên đúng là **`Index`** (không gõ phần `.html`). Xóa nội dung có sẵn rồi dán nội dung file **Index.html**.
4. Bấm biểu tượng 💾 để **Lưu**.

## Bước 3. Chạy cài đặt lần đầu
1. Trên thanh công cụ, chọn hàm **`setup`** rồi bấm **▶ Chạy**.
2. Google sẽ hỏi cấp quyền. Chọn tài khoản của bạn. Nếu hiện "Google chưa xác minh ứng dụng này", bấm **Nâng cao → Đi tới … (không an toàn)** → **Cho phép**. Đây là mã của chính bạn nên an toàn.
3. Mở **Nhật ký thực thi** ở phía dưới, bạn sẽ thấy:
   ```
   Tên đăng nhập: admin
   Mật khẩu tạm:  xxxxxx1234
   ```
   Ghi lại mật khẩu tạm này. Sheet lúc này đã có 3 trang tính: **HoSo**, **NguoiDung**, **NhatKy**.

## Bước 4. Triển khai thành web app
1. Bấm **Triển khai → Tùy chọn triển khai mới**.
2. Bấm biểu tượng ⚙ → chọn **Ứng dụng web**.
3. Điền như sau:
   - **Thực thi dưới dạng:** *Tôi* (chỉ tài khoản của bạn đọc và ghi vào Sheet)
   - **Người có quyền truy cập:** *Bất kỳ ai*
4. Bấm **Triển khai** rồi sao chép **URL ứng dụng web** (kết thúc bằng `/exec`).

> "Bất kỳ ai" nghĩa là ai có đường link thì **thấy được trang đăng nhập**, còn dữ liệu chỉ hiện sau khi đăng nhập đúng tài khoản. Thành viên không cần tài khoản Google.

## Bước 5. Đăng nhập và tạo tài khoản cho nhóm
1. Mở URL vừa sao chép, đăng nhập bằng `admin` và mật khẩu tạm, rồi **đặt mật khẩu mới**.
2. Vào tab **Tài khoản → + Thêm tài khoản** để tạo tài khoản cho từng người:
   - *Thành viên*: chỉ thấy và sửa hồ sơ mình phụ trách.
   - *Quản lý*: thấy tất cả, giao việc, xóa hồ sơ, quản lý tài khoản, xem nhật ký.
3. Mỗi lần tạo tài khoản, app hiện **mật khẩu tạm một lần**. Hãy gửi riêng cho từng người (gặp trực tiếp hoặc nhắn riêng), không gửi vào nhóm chat chung.
4. Gửi URL cho cả nhóm. Trên điện thoại, mở link rồi chọn **Thêm vào màn hình chính** để dùng như một ứng dụng.

---

## Cách dùng hằng ngày
| Việc | Thao tác |
|---|---|
| Thêm hồ sơ | Nút **＋ Thêm** (điện thoại) hoặc **＋ Thêm hồ sơ** (máy tính). Chỉ bắt buộc họ tên và chuyên đề |
| Tìm nhanh | Gõ vào ô tìm kiếm, không cần dấu (gõ "nguyen van an" vẫn ra "Nguyễn Văn An") |
| Lọc nhanh | Bấm các nút: **Chưa xong**, **Quá hạn**, **Sắp đến hạn**, hoặc từng trạng thái. Số bên cạnh là số hồ sơ |
| Lọc thêm | Nút **Lọc**: theo chuyên đề, người phụ trách, cách sắp xếp |
| Đổi trạng thái | Bấm vào nhãn trạng thái ngay trên dòng rồi chọn trạng thái mới |
| Cập nhật nhiều hồ sơ | Bấm **Chọn**, tích các dòng (hoặc **Chọn cả …**) rồi chọn **Đổi trạng thái** hoặc **Giao cho** |
| Sửa chi tiết | Bấm vào dòng hồ sơ |
| Theo dõi tiến độ | Tab **Tổng quan**. Bấm vào ô số liệu, chuyên đề hoặc tên người để mở danh sách tương ứng |
| Ai đã sửa gì | **Quản trị → Nhật ký** |
| Quên mật khẩu | **Quản trị → Tài khoản → Đặt lại mật khẩu** |
| Người nghỉ việc | **Sửa → Khóa tài khoản**. Sau đó lọc theo người đó, **Chọn cả** rồi **Giao cho** người khác |

Danh sách hiện 50 hồ sơ mỗi đợt và tự tải tiếp khi bạn cuộn xuống. Trên máy tính: phím **/** để tìm kiếm, phím **N** để thêm hồ sơ, bấm tiêu đề cột để sắp xếp.

Quản lý cũng có thể mở trực tiếp Google Sheet để xem, lọc, in hoặc xuất Excel.
**Không sửa tay** các cột *Mã hồ sơ*, *Người phụ trách* (phải đúng tên đăng nhập), *Cập nhật lúc*, Salt/Hash, và không xóa dòng tiêu đề.

## Khi cần sửa mã sau này
Sửa mã → Lưu → **Triển khai → Quản lý các bản triển khai → ✏ Chỉnh sửa → Phiên bản: Phiên bản mới → Triển khai**. Làm như vậy thì URL giữ nguyên.
Một số thông số có thể đổi ở đầu file `Code.gs` (khối `CFG`): danh sách trạng thái, thời gian tự đăng xuất, số lần nhập sai trước khi khóa tài khoản.

---

## Các lớp bảo mật đã có
- **Mật khẩu được mã hóa một chiều** (HMAC-SHA256, có salt riêng cho từng người và một khóa bí mật lưu ngoài Sheet). Người mở được Sheet cũng không xem được mật khẩu.
- **Phân quyền thực hiện trên máy chủ**: thành viên không nhận được dữ liệu của người khác, kể cả khi can thiệp vào trình duyệt.
- **Tạm khóa 15 phút** sau 5 lần nhập sai mật khẩu.
- **Phiên đăng nhập**: tối đa 6 giờ, tự đăng xuất sau 15 phút không thao tác, mất khi đóng tab. Đổi hoặc đặt lại mật khẩu, khóa tài khoản đều làm phiên cũ mất hiệu lực ngay.
- **Chặn chèn công thức độc hại** vào Sheet. **Nhật ký** không ghi họ tên trong hồ sơ.
- **Chống ghi đè**: nếu hai người cùng sửa một hồ sơ, người lưu sau được báo để tải lại. Khi cập nhật hàng loạt, các hồ sơ vừa bị người khác sửa sẽ được bỏ qua và báo lại.

## Việc bạn cần tự làm
1. **Chỉ chủ tài khoản (và người quản lý) có quyền mở file Sheet và dự án Apps Script.** Nếu chia sẻ Sheet cho thành viên, họ sẽ xem được toàn bộ họ tên.
2. Bật **xác minh 2 bước** cho tài khoản Google sở hữu Sheet.
3. Định kỳ **sao lưu**: *Tệp → Tạo bản sao*, hoặc dùng *Lịch sử phiên bản* của Sheet.
4. Không dùng app này cho hồ sơ có **nội dung mật theo quy định của Nhà nước**.
5. Khi kết thúc công việc hoặc xóa dữ liệu, xóa cả các bản sao lưu.

## Nếu bạn đã cài bản cũ
Dán lại cả `Code.gs` và `Index.html`, rồi **Triển khai → Quản lý các bản triển khai → ✏ Chỉnh sửa → Phiên bản mới → Triển khai**. Không cần chạy lại `setup`. Dữ liệu và tài khoản giữ nguyên.

## Giới hạn cần biết
- Khóa tạm thời sau 5 lần nhập sai tính theo **tên đăng nhập** (Apps Script không biết địa chỉ IP), nên người biết tên đăng nhập có thể cố ý làm người khác bị khóa 15 phút. Hãy đặt tên đăng nhập khó đoán cho tài khoản quản lý.
- Mỗi thao tác lưu mất khoảng 1–3 giây (giới hạn của Apps Script). Tìm kiếm và lọc chạy ngay trên máy nên không phải chờ. Phù hợp với vài chục người dùng và khoảng 5.000–10.000 hồ sơ; nhiều hơn nữa thì nên lưu trữ bớt hồ sơ cũ sang một Sheet khác.
- Nếu dùng tài khoản Gmail cá nhân để triển khai, đầu trang sẽ có dòng thông báo của Google "ứng dụng do người dùng khác tạo". Đây là điều bình thường.
