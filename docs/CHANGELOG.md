# Lịch sử thay đổi

Ghi mới nhất lên đầu. Mỗi mục gồm ngày, commit và các thay đổi người dùng nhìn thấy.

## [Chưa phát hành]

### 2.4.2: Sửa ô chọn bị lệch
- Hai ô chọn đặt cạnh nhau trong hộp thoại không còn lệch: ô nhập, ô chọn, ô tìm của combobox cùng cao 40 px.
- *Đơn vị phối hợp* (hộp thoại chuyên đề): danh sách đơn vị đã chọn chuyển xuống dưới ô chọn, ẩn khi chưa chọn, nên ô ngang hàng với *Đơn vị chủ trì*.

### 2.4.1: Ô chọn có tìm kiếm
- **Mọi ô chọn có hơn 10 lựa chọn** (cán bộ, phòng, đội, đơn vị chủ trì / phối hợp, nơi công tác, bộ lọc trang Chuyên đề…) có ô tìm: gõ vài chữ không cần dấu, không cần đúng thứ tự (ví dụ `hung doi truong`); dùng phím ↑ ↓ và Enter để chọn, Esc để đóng. Ô ít lựa chọn vẫn là ô chọn bình thường.
- **Tìm cán bộ** theo họ tên, mã cán bộ, nơi công tác, chức danh đang giữ (kể cả kiêm nhiệm): ở hộp thoại *Giao chức danh* và ô thêm cán bộ chủ trì / phối hợp của chuyên đề.

### 2.4.0: Cán bộ trực thuộc phòng, lãnh đạo phòng, chức danh và kiêm nhiệm, chuyên đề của phòng
- **Cán bộ trực thuộc phòng:** nơi công tác của cán bộ là một đội, hoặc trực tiếp một phòng (không ở đội nào). Trang phòng, Cơ cấu tổ chức, Sơ đồ tổ chức có nhóm *Cán bộ trực thuộc phòng*.
- **Danh mục chức danh** (Quản trị › *Danh mục chức danh*): thêm, sửa, xóa chức danh cấp phòng / cấp đội, đánh dấu cấp trưởng. Mặc định: Trưởng phòng, Phó Trưởng phòng, Phụ trách; Đội trưởng, Đội phó, Phụ trách.
- **Giao / thôi chức danh, kiêm nhiệm:** một cán bộ giữ được nhiều chức danh ở nhiều phòng, đội (ví dụ thuộc Đội Kinh tế, là Phó Trưởng phòng NV1, kiêm Phụ trách Phòng NV2); một phòng, đội có nhiều người phụ trách. Mỗi lần giao, thôi đều ghi vào quá trình công tác (ngày, số quyết định).
  - Trang cán bộ: mục *Chức danh đang giữ*, nút *Giao chức danh, kiêm nhiệm*, *Thôi chức danh*.
  - Trang phòng, trang đội: mục *Lãnh đạo, phụ trách* (kể cả người kiêm nhiệm từ nơi khác), nút giao chức danh.
  - *Điều chuyển* (thay cho “Điều chuyển, thay đổi chức vụ”): chọn đội hoặc phòng mới, chọn chức danh cần thôi và chức danh giao tại nơi mới trong cùng một lần.
  - Sơ đồ tổ chức: chức danh hiện dạng viết tắt (TP, PTP, ĐT, ĐP, PT…); người kiêm nhiệm hiện thêm ở đơn vị kiêm nhiệm; cảnh báo phòng / đội chưa có lãnh đạo.
- **Chuyên đề của phòng:** đơn vị chủ trì là một phòng hoặc một đội; đơn vị phối hợp chọn được cả phòng lẫn đội. Trang phòng lọc được chuyên đề *Phòng trực tiếp*.
- **Excel:** sheet Cán bộ thêm cột *Phòng* (cán bộ trực thuộc phòng), cột Chức vụ nhận mọi chức danh trong danh mục; thêm sheet *Kiêm nhiệm* (không bắt buộc); sheet Chuyên đề ghi được tên phòng. Nhập lại giữ chức danh và ngày giao theo mã cán bộ, ghi giao / thôi chức danh khi có thay đổi. File theo mẫu cũ vẫn nhập được.
- Nâng cấp dữ liệu tự động (bước 4), có sao lưu `truoc-nang-cap-*.db`: đội trưởng, đội phó hiện có chuyển thành chức danh tại đội; chuyên đề giữ nguyên đội chủ trì / phối hợp.
- API: thêm `apiGiaoChucDanh`, `apiThoiChucDanh`, `apiLuuChucDanh`, `apiXoaChucDanh`. `apiLuuCanBo` / `apiDieuChuyenCanBo` nhận `noi` (`'p…'` / `'d…'`), `chucDanh`, `thoi`; `apiLuuChuyenDe` nhận `dv`. `apiTaiDuLieu`: `cb[].pb`, `chd`, `kn`, `cd[].dv` (thay `cb[].cv`, `cd[].dois`).

### 2.3.1: Sửa giao diện trên điện thoại
- **Menu thả xuống không còn tràn ra ngoài màn hình:** nút *Cập nhật* trên các trang, menu *Quản trị*, menu tài khoản mở thành bảng chọn ở đáy màn hình; chạm ra ngoài để đóng. Trên máy tính, menu tự mở sang phải khi nút nằm sát mép trái.
- **Đầu trang không che nội dung:** cuộn xuống thì đầu trang ẩn, cuộn lên thì hiện lại; khi trang tự cuộn tới một mục, mục đó không bị đầu trang che.
- **Hộp thoại** chiếm toàn màn hình, tiêu đề và nút Lưu / Hủy luôn hiện; không tự bật bàn phím khi mở; khi chọn cán bộ chủ trì / phối hợp, ô tìm tự đưa lên đầu để danh sách gợi ý không bị bàn phím che; thông báo ngắn không đè lên nút Lưu.
- **Không còn tràn ngang:** danh sách kết quả của ô tìm đầu trang; ô chọn phòng / đội / lĩnh vực khi tên dài; ô ngày trên iPhone; nút chọn phòng ở Sơ đồ tổ chức; các lưới thẻ (trang chủ, ô “Cần lưu ý”, trang tài khoản) ở màn hình 320 px.
- Ô tìm đầu trang dùng cỡ chữ 16 px để iPhone không tự phóng to khi chạm vào.
- Thanh điều hướng: mục đang xem luôn thấy, mép phải mờ đi khi còn mục bị khuất.
- Hộp thoại phân công đưa ô vai trò xuống dưới tên chuyên đề; bảng chéo giữ cột tên cán bộ khi vuốt ngang.
- Không đổi máy chủ, API hay CSDL.

### 2.3.0: Lịch sử phân công chuyên đề, phân công ngay sau điều chuyển
- **Lịch sử phân công:** khi cán bộ thôi phụ trách một chuyên đề (gỡ khi điều chuyển, chuyển khỏi đơn vị, bị bỏ hoặc đổi vai trò khi sửa chuyên đề, chuyên đề bị xóa, nhập lại Excel), lượt phân công được lưu lại với vai trò, thời gian phụ trách (từ ngày – đến ngày) và lý do kết thúc.
  - Trang cán bộ (kể cả người đã chuyển khỏi đơn vị) có mục **“Đã từng phụ trách”**; trang chuyên đề có mục **“Cán bộ từng phụ trách”**.
  - Mỗi phân công đang có lưu **ngày bắt đầu**, hiện dưới vai trò trên trang cán bộ. Phân công có từ trước bản 2.3 không rõ ngày bắt đầu.
- **Phân công chuyên đề cho một cán bộ** (nút mới trên trang cán bộ): chọn nhiều chuyên đề, vai trò từng chuyên đề, ngày bắt đầu; chuyên đề của đội cán bộ đứng đầu, có thể mở thêm chuyên đề của đội khác.
  - Sau khi **điều chuyển** sang đội khác hoặc **tiếp nhận trở lại**, hộp thoại này tự mở để phân công ngay (bấm “Để sau” nếu chưa phân công).
- **Trang chủ** (quản trị): ô “Cần lưu ý” có thêm danh sách **cán bộ chưa được phân công chuyên đề**, kèm nút Phân công.
- Nâng cấp dữ liệu tự động (bước 3): thêm cột `phan_cong.tu_ngay`, bảng `lich_su_phan_cong`; có sao lưu `truoc-nang-cap-*.db`. Không đổi dữ liệu hiện có.
- API: thêm `apiPhanCongCanBo`; `apiTaiDuLieu` trả thêm `cd[].pc[].tu`, `ls`.

### 2.2.0: Bảng màu theo nhận diện Công an nhân dân, sơ đồ tổ chức dạng cây
- **Bảng màu mới:** nền trắng ngà, thanh tiêu đề đỏ viền vàng, nút và liên kết xanh ô liu, vàng đánh dấu đội trưởng / đội phó / chủ trì. Cảnh báo đổi sang cam gạch (khác màu đỏ nhận diện) và luôn kèm chữ. Mọi cặp chữ/nền đạt tương phản WCAG AA. Không dùng công an hiệu.
- Mọi mã màu chỉ khai báo trong `:root` của `app.css` (có kiểm thử); đổi bảng màu chỉ cần sửa một chỗ.
- **Trang Sơ đồ tổ chức** (`#so-do`, trên thanh menu): cây đơn vị → phòng → đội → cán bộ, hiện luôn danh sách cán bộ.
  - Mỗi đội: số cán bộ, số chuyên đề (chủ trì); cán bộ xếp lưới nhiều cột, ĐT/ĐP lên đầu, kèm mã và số chuyên đề.
  - Dùng được với đơn vị đông người: chế độ *Gọn* (chỉ họ tên), xem riêng từng phòng, ô tìm tô sáng cán bộ / đội / phòng trên sơ đồ.
  - Đánh dấu điểm cần chú ý: đội chưa có đội trưởng, đội chưa chủ trì chuyên đề nào, cán bộ chưa được phân công (viền đứt). Có tùy chọn chỉ làm nổi các điểm này.
  - Màn hình hẹp chuyển thành cây dọc; bản in khổ A4 ngang.
- `#so-do` không còn là bí danh của `#co-cau`. Không đổi máy chủ, API hay CSDL.

### 2.1.0: Mã cán bộ, quá trình công tác, cán bộ chuyển khỏi đơn vị
- **Mã cán bộ** duy nhất cho từng người; họ tên được trùng, kể cả trong cùng đội. Tìm kiếm, cơ cấu tổ chức, ô chọn cán bộ đều hiện và tìm được theo mã.
- **Quá trình công tác**: ghi tiếp nhận, điều chuyển, thay đổi chức vụ, chuyển khỏi đơn vị, kèm ngày hiệu lực, số quyết định, lý do, ghi chú. Hiện trên trang cán bộ; trang đội có mục “Biến động cán bộ của đội”. Sửa / xóa được từng dòng.
- Tách chức năng trên trang cán bộ: *Sửa thông tin* (mã, họ tên), *Điều chuyển, thay đổi chức vụ*, *Chuyển khỏi đơn vị*, *Tiếp nhận trở lại*.
- **Cán bộ chuyển khỏi đơn vị** được giữ hồ sơ (danh sách riêng ở cuối trang Cơ cấu tổ chức), bị gỡ khỏi mọi chuyên đề, có báo trước chuyên đề nào sẽ mất người chủ trì.
- Excel: sheet Cán bộ thêm cột *Mã cán bộ*, *Trạng thái*; sheet Phân công thêm cột *Mã cán bộ*. File theo mẫu cũ vẫn nhập được. Nhập lại giữ quá trình công tác theo mã và tự ghi các thay đổi. File xuất toàn bộ có thêm sheet *Quá trình công tác*.
- **Nâng cấp dữ liệu tự động** khi khởi động: cấp mã `CB0001`… theo id, ghi “Bắt đầu theo dõi”, sao lưu `truoc-nang-cap-*.db` trước khi nâng cấp.
- API: `apiLuuCanBo` bỏ tham số `cheDo`, chỉ sửa mã và họ tên. Thêm `apiDieuChuyenCanBo`, `apiChuyenDiCanBo`, `apiSuaQuaTrinh`, `apiXoaQuaTrinh`. `apiTaiDuLieu` trả thêm `cb[].ma`, `cb[].tt`, `qt`.

### Tái cấu trúc mã nguồn (không đổi chức năng)
- Máy chủ chia thành module trong `app/src/` (cấu hình, CSDL, xác thực, quá trình công tác, nhập Excel, API theo nhóm, HTTP). `server.js` chỉ còn là điểm khởi động; `createApp()` không có tác dụng phụ khi `require`.
- Nâng cấp lược đồ theo bước đánh số, lưu ở `PRAGMA user_version` (`src/db/migrations.js`).
- Giao diện tách thành `index.html`, `app.css` và `public/js/*.js`. Bỏ `onclick` trong HTML, CSP đổi thành `script-src 'self'`.
- Máy chủ phục vụ mọi tệp tĩnh trong `public/`, chặn đường dẫn ra ngoài thư mục.
- Kiểm thử chuyển sang `node:test` trong `app/test/`: thêm kiểm thử đơn vị, kiểm thử giao diện với DOM giả. Thêm `scripts/kiem-tra.js`, `.editorconfig`, mẫu GitHub Actions (`docs/mau/`, chưa bật).
- Tệp Apps Script cũ chuyển vào `legacy/`.
- **Triển khai:** phải chép thêm thư mục `src/` (xem [06 §6.4](06-van-hanh.md#64-cập-nhật-mã-nguồn-triển-khai-bản-mới)).

### Tài liệu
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
