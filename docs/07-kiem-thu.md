# 7. Kiểm thử

## 7.1. Kiểm thử tự động

```bash
cd app
node --test                  # hoặc: npm test   — chạy mọi tệp test/*.test.js
node scripts/kiem-tra.js     # hoặc: npm run check — cú pháp, 'use strict', cảnh báo dòng quá dài
```
- Dùng bộ kiểm thử có sẵn của Node (`node:test`), không cần cài gì thêm. Mỗi tệp chạy trong một tiến trình riêng, với DB tạm trong thư mục tạm của hệ điều hành và cổng ngẫu nhiên, **không đụng dữ liệu thật**.
- Chạy một tệp: `node --test test/don-vi.test.js`. Kết quả cuối có dòng `# pass N`, `# fail 0`.
- Bước “ghi nhập thất bại giữa chừng” cố ý tạo lỗi, nên sẽ in ra một ngăn xếp `Error: mô phỏng lỗi đĩa`. Đây là hành vi đúng.
- Có thể có cảnh báo `ExperimentalWarning: SQLite is an experimental feature`. Đây là cảnh báo của Node 22, không phải lỗi.
- Có sẵn mẫu GitHub Actions chạy hai lệnh trên mỗi lần đẩy mã lên: `docs/mau/github-actions-kiem-thu.yml`. **Chưa bật**, vì token dùng để push từ máy chủ không có quyền `workflow`. Muốn bật: trên GitHub chọn *Add file → Create new file*, đặt tên `.github/workflows/kiem-thu.yml` rồi dán nội dung mẫu vào; hoặc cấp quyền `workflow` cho token rồi `git mv` tệp mẫu vào `.github/workflows/`.

| Tệp | Loại | Nội dung |
|---|---|---|
| `test/don-vi.test.js` | Đơn vị | Hàm thuần: `norm`, `suggest`, mã cán bộ, đọc chức vụ / vai trò / trạng thái, `parseImport` (file hợp lệ, các lỗi chính) |
| `test/combo.test.js` | Đơn vị (DOM giả) | Ô chọn có tìm kiếm: ≤ 10 lựa chọn giữ nguyên, > 10 có ô tìm; tìm không dấu theo tên, mã, nơi công tác, chức danh; chọn bằng phím mũi tên / Enter phát `change`; Esc đóng |
| `test/nang-cap.test.js` | Nâng cấp CSDL | DB 2.0 → mới nhất: cấp mã theo id, giữ id và phân công (ngày bắt đầu để trống, có bảng lịch sử phân công), ghi “Bắt đầu theo dõi”, có sao lưu, chạy lần hai không nâng cấp lại; DB mới tinh không sao lưu | 
| `test/api.test.js` | Tích hợp qua HTTP | Kịch bản dài, **chạy tuần tự** (bước sau dùng dữ liệu của bước trước), xem bảng dưới |
| `test/giao-dien.test.js` | Giao diện | Chạy các tệp `public/js/` trong Node với DOM giả: vẽ mọi trang (kể cả sơ đồ tổ chức: đủ phòng, đội, cán bộ, không gồm người đã chuyển đi; mục “Đã từng phụ trách”, “Cán bộ từng phụ trách”; danh sách cán bộ chưa phân công ở trang chủ), mở mọi hộp thoại (kể cả phân công chuyên đề sau điều chuyển), xuất Excel rồi nhập lại; mọi nút `data-act` đều trỏ tới hàm có thật và có trong `ACTIONS`; `index.html` không có mã nội tuyến; `app.css` chỉ có mã màu trong `:root`; không có cột lưới / bề rộng tối thiểu cố định làm tràn màn hình 320 px, menu thả xuống thành bảng chọn ở đáy màn hình điện thoại |

Các bước của `test/api.test.js` (mỗi bước in một dòng `✓`):

| # | Kịch bản | Quy tắc liên quan |
|---|---|---|
| 1 | Đăng nhập lần đầu, bắt buộc đổi mật khẩu quản trị, chính sách mật khẩu | BR-08 |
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
| 10b | Phân công chuyên đề cho một cán bộ (lỗi: rỗng, vai trò sai, ngày sau hôm nay, đã phân công); sửa chuyên đề giữ ngày bắt đầu; đổi vai trò, bỏ người thì vào lịch sử phân công | QT-03e, BR-14 |
| 11 | Xóa cán bộ (phân công và quá trình công tác xóa theo), xóa chuyên đề (lịch sử phân công giữ lại, mất liên kết) | BR-05, BR-14 |
| 11a | Chuyển khỏi đơn vị (bắt buộc lý do, gỡ phân công vào lịch sử, không phân công lại được), tiếp nhận trở lại, sửa / xóa dòng quá trình công tác | QT-03b–d, BR-12 |
| 11b | Nhập lại theo mã cán bộ: giữ quá trình công tác, lịch sử phân công và ngày bắt đầu phân công, đổi id đội cũ sang id mới; ghi điều chuyển / chuyển đi; cảnh báo người không có trong file; lỗi mã không khớp tên, trùng mã, trạng thái sai, phân công người đã chuyển đi | BR-13 |
| 12 | Nhật ký, sao lưu, đổi mật khẩu khách làm phiên khách cũ hết hiệu lực | BR-09, QT-11 |
| 13 | Thời hạn phiên: quản trị 15 phút nhàn rỗi; khách 12 giờ, hoặc 30 ngày nếu ghi nhớ | 1.7 |
| 14 | Tiêu đề bảo mật (CSP không cho mã nội tuyến), tệp tĩnh (chặn đường dẫn ra ngoài `public/`), `/healthz` | 2.5 |

Kiểm thử giao diện trong Node không thay được việc xem trên trình duyệt thật (bố cục, điện thoại, bản in): xem 7.2.

## 7.2. Kiểm tra thủ công trước khi triển khai

Chạy cục bộ: `cd app && PORT=3999 DB_PATH=/tmp/thu.db node server.js`, rồi mở `http://localhost:3999`.

- [ ] Đăng nhập `quantri` (đổi mật khẩu lần đầu) và `khach`
- [ ] Nhập file mẫu → thấy lỗi/cảnh báo, so sánh số lượng → xác nhận → ghi
- [ ] Tìm kiếm không dấu (ví dụ `nguyen van`) ra đúng kết quả
- [ ] Mở trang chuyên đề, cán bộ, đội, phòng, cơ cấu; lọc danh mục chuyên đề
- [ ] Thêm / sửa / xóa chuyên đề
- [ ] Thêm cán bộ: mã được gợi ý; gõ họ tên trùng người khác thì có cảnh báo
- [ ] Điều chuyển một cán bộ (thử cả giữ và gỡ phân công); đổi chức vụ; xem bảng “Quá trình công tác” và mục “Biến động cán bộ của đội”
- [ ] Sau khi điều chuyển sang đội khác, hộp thoại “Phân công chuyên đề” tự mở; thử “Để sau” và thử phân công; nếu đã gỡ phân công thì trang cán bộ có mục “Đã từng phụ trách”
- [ ] Trang chủ (quản trị) có danh sách cán bộ chưa được phân công, nút Phân công mở đúng hộp thoại
- [ ] Chuyển khỏi đơn vị một cán bộ đang chủ trì chuyên đề: có báo trước chuyên đề mất người chủ trì; người đó hiện ở cuối trang Cơ cấu tổ chức và tìm thấy kèm nhãn; tiếp nhận trở lại
- [ ] Sửa ngày hiệu lực / số quyết định của một dòng quá trình công tác; ô ngày không cho chọn sau hôm nay
- [ ] Mở hai tab cùng sửa một mục → tab thứ hai nhận thông báo “Dữ liệu vừa được thay đổi…”
- [ ] Xuất Excel toàn bộ rồi nhập lại → số lượng không đổi, không có cảnh báo “thay đổi” hay “không có trong file”, quá trình công tác còn nguyên
- [ ] Xem bản in (Ctrl+P)
- [ ] Giao diện điện thoại (máy thật hoặc DevTools, chiều rộng 320 px và 375 px), không trang nào bị cuộn ngang:
  - cuộn xuống thì đầu trang ẩn, cuộn lên thì hiện lại; bấm “Cán bộ đã chuyển khỏi đơn vị” không bị đầu trang che
  - thanh điều hướng vuốt ngang được, mục đang xem luôn thấy, mép phải mờ khi còn mục khuất
  - nút *Cập nhật*, menu *Quản trị*, menu tài khoản mở thành bảng chọn ở đáy màn hình, chạm ra ngoài thì đóng
  - ô tìm ở đầu trang: chạm vào không bị phóng to (iOS), danh sách kết quả không tràn mép phải
  - Danh mục chuyên đề: ô chọn phòng / đội / lĩnh vực không tràn khi tên dài; Sơ đồ tổ chức: nút chọn phòng xuống dòng
  - hộp thoại chiếm toàn màn hình, tiêu đề và nút Lưu / Hủy luôn hiện khi cuộn; ô ngày (iOS) không tràn; chọn cán bộ chủ trì / phối hợp: danh sách gợi ý không bị bàn phím che
  - bảng chéo ở trang đội: cột tên cán bộ đứng yên khi vuốt ngang
- [ ] Sơ đồ tổ chức: đủ phòng, đội, cán bộ; bấm thử chế độ Gọn, nút từng phòng, ô tìm (tô sáng), “chỉ làm nổi điểm cần chú ý”; thu nhỏ cửa sổ thì thành cây dọc; Ctrl+P ra khổ A4 ngang
- [ ] Tài khoản `khach` không thấy menu Quản trị; gõ thẳng `#nhap-du-lieu` thì báo không có quyền

## 7.3. Viết thêm kiểm thử

- **Hàm thuần** (trong `src/util.js`, `src/nhap-excel/doc-file.js`): thêm `test('…', () => { … })` vào `test/don-vi.test.js`.
- **Nâng cấp CSDL**: mỗi bước mới trong `migrations.js` cần một bài trong `test/nang-cap.test.js`, dựng DB ở bước trước rồi gọi `createApp({ DB_PATH })`.
- **API**: thêm khối mới vào `test/api.test.js`, **trước** khối kiểm tra tiêu đề bảo mật ở cuối, dùng token `A` (quản trị) hoặc `K` (khách) đã có. Hàm trợ giúp:
  - `ok(fn, …args)`: gọi API và khẳng định thành công, trả `data`.
  - `bad(fn, /regex lỗi/, …args)`: khẳng định thất bại với thông báo khớp mẫu.
  - `step('mô tả')`: in dấu ✓ sau mỗi nhóm.
- Muốn một kịch bản API **độc lập** (không phụ thuộc dữ liệu của kịch bản dài): tạo tệp `test/<tên>.test.js` mới với `createApp()` riêng, như `test/giao-dien.test.js`.
