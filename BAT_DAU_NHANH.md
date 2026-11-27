# Chạy thử trên Google Sheets thật (khoảng 10 phút)

1. **Tạo Sheet:** vào sheets.google.com → bảng tính trống → đặt tên bất kỳ.
2. **Mở Apps Script:** *Tiện ích mở rộng → Apps Script*.
3. **Dán code:**
   - File `Code.gs`: xóa nội dung cũ, dán toàn bộ `Code.gs`.
   - Bấm **＋ → HTML**, đặt tên đúng **`Index`**, dán toàn bộ `Index.html`.
   - (Tùy chọn) *Cài đặt dự án → Hiện tệp kê khai appsscript.json*, rồi dán `appsscript.json` để múi giờ và quyền truy cập được đặt sẵn.
   - Bấm 💾 Lưu.
4. **Cài đặt:** quay lại tab Google Sheet, tải lại trang (F5). Sẽ có menu mới **Theo dõi hồ sơ** → **1. Cài đặt lần đầu**. Lần đầu Google hỏi cấp quyền: *Nâng cao → Đi tới … (không an toàn) → Cho phép*. Một hộp thoại hiện **tên đăng nhập `admin` và mật khẩu tạm**, hãy ghi lại.
5. **(Tùy chọn) dữ liệu mẫu:** menu **Theo dõi hồ sơ → 2. Tạo dữ liệu mẫu**.
6. **Triển khai:** trong Apps Script, **Triển khai → Tùy chọn triển khai mới → ⚙ Ứng dụng web**. Thực thi dưới dạng **Tôi**, người có quyền truy cập **Bất kỳ ai** → Triển khai → sao chép URL `/exec`. (Quên URL? Menu **Xem địa chỉ web app**.)
7. **Dùng thử:**
   - Mở URL, đăng nhập `admin` + mật khẩu tạm, đặt mật khẩu mới.
   - Tab **Quản trị → Tài khoản → + Thêm tài khoản**, chọn vai trò *Thành viên*. App hiện mật khẩu tạm một lần, gửi cho người dùng thử.
   - Người dùng thử mở cùng URL, đăng nhập, đổi mật khẩu rồi dùng. Họ chỉ thấy hồ sơ được giao cho mình. Admin vào **Giao cho** để giao hồ sơ.

**Quên mật khẩu admin:** menu *Theo dõi hồ sơ → Đặt lại mật khẩu admin*.
**Sửa code sau này:** Lưu → *Triển khai → Quản lý các bản triển khai → ✏ → Phiên bản mới → Triển khai* (URL giữ nguyên).
**Không chia sẻ file Sheet** cho người dùng thử (họ sẽ đọc được toàn bộ dữ liệu), chỉ gửi URL web app.
