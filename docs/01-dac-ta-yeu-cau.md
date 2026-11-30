# 1. Đặc tả yêu cầu

> Tài liệu này được viết lại từ mã nguồn phiên bản 2.0.0 (commit `5e6efd8`, 29/11/2026), bổ sung phần mã cán bộ và quá trình công tác của bản 2.1.0 (30/11/2026). Khi yêu cầu thay đổi, sửa tài liệu này trước rồi mới sửa mã.

## 1.1. Mục tiêu

Đơn vị cần một nơi duy nhất để trả lời nhanh các câu hỏi:

- Chuyên đề X do **đội nào** chủ trì, đội nào phối hợp? **Cán bộ nào** chủ trì, ai phối hợp?
- Đội Y / phòng Z đang phụ trách **những chuyên đề nào**?
- Cán bộ A đang tham gia **những chuyên đề nào**, với vai trò gì?
- Những chuyên đề nào **chưa có cán bộ chủ trì**?
- Cán bộ A đã công tác ở **những đội nào, từ ngày nào**, theo quyết định nào? Ai đã **chuyển khỏi đơn vị**?

Trước đây thông tin này nằm rải rác trong các file Excel. Hệ thống phải cho nhập lại từ Excel và xuất ra Excel.

## 1.2. Phạm vi

**Trong phạm vi:** quản lý cơ cấu phòng › đội › cán bộ (cán bộ có thể trực thuộc phòng, không ở đội nào); mã cán bộ; danh mục chức danh và kiêm nhiệm (lãnh đạo, phụ trách phòng, đội); quá trình công tác (tiếp nhận, điều chuyển, giao / thôi chức danh, chuyển khỏi đơn vị); danh mục chuyên đề; phân công đội và cán bộ cho chuyên đề; tra cứu, lọc, in; nhập/xuất Excel; nhật ký thao tác; sao lưu.

**Ngoài phạm vi:** hồ sơ nhân sự đầy đủ (ngày sinh, trình độ…); quyết định có hiệu lực trong tương lai; theo dõi tiến độ hay kết quả chuyên đề, quản lý văn bản, phân quyền theo từng phòng/đội, tài khoản riêng cho từng cán bộ.

## 1.3. Người dùng và quyền

Hệ thống chỉ có **2 tài khoản cố định**, được tạo tự động khi khởi động lần đầu:

| Tài khoản | Vai trò (`vaiTro`) | Quyền |
|---|---|---|
| `quantri` | `quan_tri`: quản trị viên | Xem; thêm, sửa, xóa mọi dữ liệu; nhập Excel; xem nhật ký; tải bản sao lưu; đổi mật khẩu của mình; đặt mật khẩu cho tài khoản `khach` |
| `khach` | `khach`: tài khoản tra cứu | Chỉ xem, tìm kiếm, in, xuất Excel. Không tự đổi được mật khẩu. |

Quyền được kiểm tra **ở máy chủ** cho từng lời gọi API; giao diện chỉ ẩn nút.

## 1.4. Đối tượng nghiệp vụ

```
Phòng ban ──< Đội ──< Cán bộ (đang công tác) ──< Quá trình công tác
                │         │
                │         └──< Phân công >── Chuyên đề
                └────< Chuyên đề–Đội >───────┘
Cán bộ đã chuyển khỏi đơn vị: không thuộc đội nào, không có phân công; vẫn giữ hồ sơ và quá trình công tác.
```

| Đối tượng | Thuộc tính | Ghi chú |
|---|---|---|
| **Phòng ban** | Tên (duy nhất), tên viết tắt, thứ tự | Viết tắt bỏ trống thì tự lấy chữ cái đầu mỗi từ (tối đa 6 ký tự). |
| **Đội** | Tên (**duy nhất toàn hệ thống**), phòng, thứ tự | Tên đội không được trùng kể cả giữa các phòng khác nhau. |
| **Cán bộ** | **Mã cán bộ** (duy nhất), họ tên, **nơi công tác** (một đội, hoặc trực thuộc một phòng), **trạng thái** (Đang công tác / Đã chuyển khỏi đơn vị), thứ tự | Mã cán bộ là căn cứ phân biệt người; họ tên được phép trùng, kể cả trong cùng một đội. Mã gợi ý khi thêm mới: `CB0001`, `CB0002`… |
| **Chuyên đề** | Mã (duy nhất), tên, lĩnh vực, ghi chú, **đơn vị chủ trì** (một phòng hoặc một đội), đơn vị phối hợp (phòng, đội) | Mã gợi ý mặc định khi thêm mới: `CĐ-01`, `CĐ-02`… |
| **Chuyên đề–Đội** | Chuyên đề, đội, cờ *chủ quản*, thứ tự | Mỗi chuyên đề có **ít nhất 1 đội**. Đội đầu tiên là **đội chủ trì**; các đội sau là **đội phối hợp**. |
| **Chức danh** | Tên, cấp (phòng / đội), cấp trưởng (có / không), thứ tự | Danh mục do quản trị viên nhập, sửa. Mặc định: Trưởng phòng, Phó Trưởng phòng, Phụ trách (cấp phòng); Đội trưởng, Đội phó, Phụ trách (cấp đội). |
| **Chức danh đang giữ** | Cán bộ, chức danh, phòng hoặc đội, từ ngày | Một cán bộ giữ được nhiều chức danh ở nhiều phòng, đội (**kiêm nhiệm**, kể cả đơn vị không phải nơi công tác); một phòng, đội có thể có nhiều người phụ trách. |
| **Phân công** | Chuyên đề, cán bộ, vai trò (Chủ trì / Phối hợp) | Mỗi cán bộ xuất hiện tối đa 1 lần trong một chuyên đề. Cán bộ có thể **ngoài** các đội phụ trách chuyên đề đó. Chỉ phân công cán bộ đang công tác. |
| **Quá trình công tác** | Cán bộ, ngày hiệu lực, loại thay đổi, vị trí cũ (đội, phòng, chức vụ), vị trí mới, số quyết định, lý do, ghi chú, người ghi, thời điểm ghi | Loại: *Bắt đầu theo dõi* (dữ liệu có từ trước, không rõ ngày), *Tiếp nhận*, *Điều chuyển*, *Giao chức danh*, *Thôi chức danh*, *Chuyển khỏi đơn vị* (và *Thay đổi chức vụ* ở dữ liệu trước bản 2.4). Tên đội, phòng được lưu theo thời điểm ghi, nên lịch sử không đổi khi đội bị đổi tên hay bị xóa. |

## 1.5. Chức năng

### Tra cứu (mọi tài khoản)
| Mã | Chức năng | Mô tả |
|---|---|---|
| TC-01 | Trang tra cứu | Ô tìm kiếm lớn, số liệu tổng (phòng, đội, cán bộ, chuyên đề), danh sách phòng. Quản trị viên thấy thêm ô “Cần lưu ý”: chuyên đề chưa có cán bộ chủ trì và cán bộ chưa được phân công chuyên đề (có nút Phân công). |
| TC-02 | Tìm kiếm nhanh | Tìm theo mã/tên chuyên đề, tên hoặc mã cán bộ (cả người đã chuyển đi, có nhãn riêng), đội, phòng; **không phân biệt dấu** và hoa thường; điều hướng bằng phím ↑ ↓ Enter. |
| TC-03 | Danh mục chuyên đề | Bảng có lọc theo từ khóa, phòng, đội, lĩnh vực, “chưa có chủ trì”; xuất Excel đúng danh sách đang lọc. |
| TC-04 | Phiếu chuyên đề | Mã, tên, lĩnh vực, đơn vị (phòng / đội) chủ trì, phối hợp, phòng, cán bộ chủ trì/phối hợp, ghi chú; cán bộ từng phụ trách. |
| TC-05 | Trang cán bộ | Mã cán bộ; danh sách chuyên đề được phân công (đếm chủ trì/phối hợp, ngày bắt đầu); **chuyên đề đã từng phụ trách** (vai trò, thời gian, lý do kết thúc); **chức danh đang giữ** (kể cả kiêm nhiệm); **quá trình công tác**; cán bộ cùng đội (hoặc cùng trực thuộc phòng). Cán bộ đã chuyển đi có trang riêng (ngày, lý do chuyển đi, chuyên đề đã từng phụ trách và quá trình công tác). |
| TC-06 | Trang đội | Lãnh đạo, phụ trách đội (kể cả người kiêm nhiệm); chuyên đề của đội, cán bộ của đội, cán bộ đội khác tham gia; **biến động cán bộ của đội** (ai chuyển đến, chuyển đi, đổi chức vụ); bảng chéo cán bộ × chuyên đề (ký hiệu C/P) để in. |
| TC-07 | Trang phòng | Lãnh đạo, phụ trách phòng (kể cả người kiêm nhiệm); các đội (lãnh đạo đội, số cán bộ, số chuyên đề); cán bộ trực thuộc phòng; chuyên đề của phòng (phòng trực tiếp và các đội), lọc theo đội. |
| TC-08 | Cơ cấu tổ chức | Sơ đồ phòng (lãnh đạo phòng, cán bộ trực thuộc) › đội › cán bộ (kèm mã cán bộ), có ô lọc theo tên hoặc mã; cuối trang là danh sách **cán bộ đã chuyển khỏi đơn vị**. |
| TC-08b | Sơ đồ tổ chức | Cây đơn vị › phòng › đội › cán bộ, hiện luôn danh sách cán bộ; chế độ Gọn, xem từng phòng, tô sáng khi tìm; đánh dấu phòng / đội chưa có lãnh đạo (không ai giữ chức danh cấp trưởng), người kiêm nhiệm hiện thêm ở đơn vị kiêm nhiệm, đội chưa chủ trì chuyên đề, cán bộ chưa được phân công. In khổ A4 ngang. |
| TC-09 | In | Mọi trang có bản in riêng (ẩn menu, có dòng “Ngày in”). Giao diện điện thoại hiển thị dạng thẻ. |

### Quản trị (chỉ `quantri`)
| Mã | Chức năng | Mô tả |
|---|---|---|
| QT-01 | Thêm/sửa/xóa phòng | Không xóa được phòng còn đội, cán bộ trực thuộc, chuyên đề hoặc người giữ chức danh của phòng. |
| QT-02 | Thêm/sửa/xóa đội | Không xóa được đội còn cán bộ, chuyên đề hoặc người giữ chức danh của đội. Chuyển đội sang phòng khác thì cán bộ của đội chuyển theo. |
| QT-03 | Thêm/sửa/xóa cán bộ | Thêm: mã (gợi ý sẵn), họ tên, nơi công tác (đội, hoặc phòng nếu trực thuộc phòng), chức danh tại nơi đó (không bắt buộc), ngày tiếp nhận, số quyết định; ghi dòng *Tiếp nhận*. Sửa: chỉ mã và họ tên. Khi gõ họ tên trùng người đã có, hiện cảnh báo kèm mã của người đó. Xóa chỉ dùng khi nhập nhầm: xóa luôn phân công và quá trình công tác. |
| QT-03a | Điều chuyển | Chọn nơi công tác mới (đội hoặc trực thuộc phòng), ngày hiệu lực, số quyết định, ghi chú; cùng lúc chọn các chức danh đang giữ cần thôi (mặc định: chức danh ở nơi cũ) và chức danh giao tại nơi mới. Khi sang nơi khác, hỏi *giữ* hay *gỡ* các phân công hiện có, và báo trước chuyên đề nào sẽ mất cán bộ chủ trì nếu gỡ. Ghi dòng *Điều chuyển* (và *Thôi chức danh*, *Giao chức danh*). Sau đó mở ngay hộp thoại phân công chuyên đề (QT-03e). |
| QT-03f | Giao / thôi chức danh | Giao chức danh ở bất kỳ phòng, đội nào (kiêm nhiệm), từ ngày, số quyết định; mở từ trang cán bộ hoặc từ trang phòng / đội (chọn cán bộ). Thôi chức danh: ngày, số quyết định. Ghi *Giao chức danh* / *Thôi chức danh*. |
| QT-03g | Danh mục chức danh | Thêm, sửa (tên, cấp phòng / đội, cấp trưởng, thứ tự), xóa chức danh không còn ai giữ. Không đổi cấp khi đang có người giữ. |
| QT-03b | Chuyển khỏi đơn vị | Lý do (bắt buộc; gợi ý: nghỉ hưu, chuyển công tác ra ngoài đơn vị, thôi việc), ngày hiệu lực, số quyết định, ghi chú. Cán bộ bị gỡ khỏi **mọi** chuyên đề (có báo trước) và mọi chức danh, rời khỏi đơn vị nhưng vẫn giữ hồ sơ. Ghi dòng *Chuyển khỏi đơn vị*. |
| QT-03c | Tiếp nhận trở lại | Với cán bộ đã chuyển đi: chọn nơi công tác, chức danh (không bắt buộc), ngày hiệu lực. Ghi dòng *Tiếp nhận*. |
| QT-03e | Phân công chuyên đề cho một cán bộ | Chọn nhiều chuyên đề (ưu tiên chuyên đề của đội / phòng cán bộ, có thể mở thêm chuyên đề đơn vị khác), vai trò từng chuyên đề, ngày bắt đầu. Tự mở sau khi điều chuyển sang đội khác hoặc tiếp nhận trở lại; bấm “Để sau” để bỏ qua. |
| QT-03d | Sửa / xóa dòng quá trình công tác | Sửa ngày hiệu lực, số quyết định, lý do, ghi chú. Xóa dòng ghi nhầm. Không làm thay đổi đội, chức vụ, trạng thái hiện tại. |
| QT-04 | Thêm/sửa/xóa chuyên đề | Biểu mẫu tách: Đơn vị chủ trì (phòng hoặc đội, bắt buộc), Đơn vị phối hợp, Cán bộ chủ trì, Cán bộ phối hợp. |
| QT-05 | Sửa ngay trên trang xem | Các nút Thêm/Sửa/Xóa hiện ngay trên trang phòng, đội, cán bộ, chuyên đề. |
| QT-06 | Xác nhận | Hộp xác nhận khi xóa; cảnh báo khi đóng biểu mẫu còn thay đổi chưa lưu. |
| QT-07 | Nhập dữ liệu từ Excel | Tải file mẫu → chọn file → hệ thống kiểm tra toàn bộ → hiện lỗi/cảnh báo theo dòng và so sánh số lượng cũ/mới → tích ô xác nhận → ghi. **Thay thế toàn bộ** dữ liệu. Chi tiết: [05](05-nhap-xuat-excel.md). |
| QT-08 | Xuất toàn bộ dữ liệu | Xuất đúng định dạng file mẫu để sửa rồi nhập lại; kèm trang tính *Quá trình công tác* (chỉ để đọc). |
| QT-09 | Nhật ký hệ thống | 300 thao tác gần nhất (thời gian, tài khoản, hành động, chi tiết). |
| QT-10 | Tải bản sao lưu | Tải file `.db` (SQLite) của toàn bộ dữ liệu. |
| QT-11 | Quản lý tài khoản | Đổi mật khẩu quản trị; đặt mật khẩu cho `khach` (làm mọi phiên `khach` đang mở bị đăng xuất). |

## 1.6. Quy tắc nghiệp vụ

| Mã | Quy tắc |
|---|---|
| BR-01 | Tên phòng duy nhất; tên đội duy nhất trong toàn hệ thống; mã chuyên đề duy nhất; **mã cán bộ duy nhất** (không phân biệt hoa thường; chỉ gồm chữ, số và `. _ / -`). Họ tên cán bộ được trùng. |
| BR-02 | Chuyên đề phải có đúng một đơn vị chủ trì (một phòng hoặc một đội, là đơn vị đầu tiên); đơn vị phối hợp có thể là phòng hoặc đội. |
| BR-03 | Một cán bộ không được phân công hai lần trong cùng chuyên đề. |
| BR-04 | Chuyên đề không có cán bộ chủ trì vẫn được lưu, nhưng bị cảnh báo (trang tra cứu, bộ lọc, khi nhập Excel). |
| BR-05 | Xóa phòng/đội chỉ khi đã trống (ràng buộc `RESTRICT`). Xóa cán bộ/chuyên đề thì xóa luôn phân công liên quan (`CASCADE`). |
| BR-06 | Nhập Excel chỉ ghi khi **không còn lỗi**; cảnh báo không chặn ghi. Trước khi ghi luôn tạo bản sao lưu. |
| BR-07 | Mọi thao tác ghi kèm số phiên bản dữ liệu (`ver`). Nếu dữ liệu đã bị thay đổi ở nơi khác, thao tác bị từ chối và trang tự tải lại (chống ghi đè lẫn nhau). |
| BR-08 | Mật khẩu: 8–100 ký tự, có cả chữ và số; mật khẩu mới phải khác mật khẩu cũ. |
| BR-09 | Mọi thao tác ghi, đăng nhập (kể cả thất bại), đổi mật khẩu, nhập Excel, tải sao lưu đều được ghi nhật ký. |
| BR-10 | Mọi thay đổi nơi công tác, chức danh, trạng thái của cán bộ đều đi qua chức năng điều chuyển / giao, thôi chức danh / chuyển khỏi đơn vị (hoặc nhập Excel) và được ghi vào quá trình công tác. Không sửa trực tiếp trong biểu mẫu sửa thông tin. |
| BR-15 | Mỗi cán bộ đang công tác có đúng một **nơi công tác**: một đội, hoặc trực thuộc một phòng. Chức danh là phần riêng: giữ được nhiều chức danh ở nhiều đơn vị; chức danh cấp phòng chỉ giao ở phòng, cấp đội chỉ giao ở đội; không giữ trùng cùng chức danh ở cùng đơn vị. Số cán bộ của phòng / đội chỉ đếm theo nơi công tác (không đếm trùng người kiêm nhiệm). |
| BR-11 | Ngày hiệu lực không được sau ngày hôm nay (thay đổi có hiệu lực ngay khi lưu); với điều chuyển, chuyển đi thì không được trước ngày của lần thay đổi gần nhất của cán bộ đó; ngày thôi chức danh không được trước ngày giao. |
| BR-12 | Cán bộ đã chuyển khỏi đơn vị không thuộc phòng, đội nào, không giữ chức danh và không được phân công chuyên đề. Đội không còn cán bộ đang công tác thì xóa được, kể cả khi lịch sử còn nhắc đến đội đó. |
| BR-14 | Khi cán bộ thôi phụ trách một chuyên đề (gỡ khi điều chuyển, chuyển khỏi đơn vị, bị bỏ hoặc đổi vai trò khi sửa chuyên đề, chuyên đề bị xóa, nhập lại Excel), lượt phân công được lưu vào lịch sử phân công kèm thời gian và lý do. Chỉ xóa cán bộ (nhập nhầm) mới xóa lịch sử. |
| BR-13 | Khi nhập Excel, cán bộ được nối với dữ liệu cũ **theo mã cán bộ**: người có mã trùng được giữ quá trình công tác; nếu đội, chức vụ hoặc trạng thái khác trước thì hệ thống ghi thêm một dòng, với ngày hiệu lực là ngày nhập. |

## 1.7. Yêu cầu phi chức năng

| Nhóm | Yêu cầu |
|---|---|
| Triển khai | Chạy trong mạng nội bộ không có Internet: không cần `npm install`; thư viện Excel (SheetJS 0.20.3) đóng gói sẵn. |
| Bảo mật | Mật khẩu băm scrypt + salt riêng; tạm khóa 15 phút sau 5 lần sai (theo IP + tên đăng nhập) hoặc 30 lần sai (theo IP); phiên quản trị hết hạn sau 15 phút không thao tác (tối đa 6 giờ); phiên khách 12 giờ, hoặc 30 ngày nếu tích “Ghi nhớ”; có CSP, chặn nhúng khung, `noindex`, không lưu bộ nhớ đệm. |
| Toàn vẹn | Mỗi thao tác ghi là một giao dịch SQLite; nhập Excel lỗi giữa chừng thì dữ liệu cũ còn nguyên. |
| Quy mô | Dự kiến vài trăm chuyên đề và cán bộ. Mỗi lần tải trang, máy chủ gửi toàn bộ dữ liệu về trình duyệt. Mỗi sheet Excel nhận tối đa 5.000 dòng. |
| Ngôn ngữ | Toàn bộ giao diện, thông báo lỗi và nhật ký bằng tiếng Việt, dùng thuật ngữ hành chính. |
| Thiết bị | Máy tính, điện thoại (bảng chuyển thành thẻ), bản in khổ A4. |
