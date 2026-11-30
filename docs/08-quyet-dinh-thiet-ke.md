# 8. Quyết định thiết kế

Ghi lại *vì sao* hệ thống được làm như hiện tại, để người sau không phải đoán. Khi có quyết định mới, thêm một mục theo cùng mẫu (Bối cảnh – Quyết định – Hệ quả).

## QĐ-01. Node.js thuần + SQLite, không dùng thư viện npm
- **Bối cảnh:** máy chủ nội bộ có thể không có Internet; ít người bảo trì.
- **Quyết định:** chỉ dùng mô-đun có sẵn của Node (`node:http`, `node:sqlite`, `node:crypto`). SheetJS đóng gói sẵn trong `public/vendor/`.
- **Hệ quả:** không cần `npm install`, không lo lỗ hổng từ thư viện phụ thuộc; triển khai chỉ là chép tệp. Đổi lại phải tự viết định tuyến và xác thực, và cần Node ≥ 22.13.

## QĐ-02. Chuyển từ Google Apps Script (bản 1.x) sang máy chủ riêng
- **Bối cảnh:** bản đầu “Theo dõi hồ sơ” chạy trên Google Sheets + Apps Script (các tệp `Code.gs`, `Index.html`, nay ở `legacy/`).
- **Quyết định:** viết lại thành ứng dụng Node + SQLite chạy trên máy chủ của đơn vị (commit `9da3d46`), sau đó đổi hẳn nghiệp vụ sang phân công chuyên đề (commit `8de0365`).
- **Hệ quả:** dữ liệu do đơn vị tự giữ, không phụ thuộc tài khoản Google. Các tệp Apps Script chỉ còn để tham khảo.

## QĐ-03. Chỉ 2 tài khoản cố định (quản trị / tra cứu)
- **Bối cảnh:** người dùng cần tra cứu nhanh, không muốn quản lý tài khoản cho từng cán bộ; chỉ một người nhập liệu.
- **Quyết định:** một tài khoản `quantri` (ghi) và một tài khoản `khach` dùng chung (chỉ đọc).
- **Hệ quả:** đơn giản; nhưng nhật ký không phân biệt được *ai* trong số những người dùng chung tài khoản. Muốn phân quyền theo người thì phải đổi schema `users` và `auth()`.

## QĐ-04. Tải toàn bộ dữ liệu về trình duyệt
- **Quyết định:** `apiTaiDuLieu` trả toàn bộ dữ liệu; tìm kiếm, lọc, thống kê, xuất Excel đều làm trên trình duyệt.
- **Hệ quả:** mọi thao tác tra cứu có phản hồi tức thì và API rất ít hàm. Cách này phù hợp quy mô vài nghìn bản ghi; nếu lớn hơn nhiều cần chuyển sang truy vấn phía máy chủ.

## QĐ-05. Khóa lạc quan bằng một số phiên bản toàn cục
- **Quyết định:** bảng `meta.ver` tăng sau mỗi lần ghi; mọi API ghi nhận `ver` và từ chối nếu lệch.
- **Hệ quả:** không bao giờ ghi đè dữ liệu người khác vừa sửa. Do số phiên bản là toàn cục, sửa hai mục *khác nhau* cùng lúc cũng bị từ chối, nhưng chấp nhận được vì thường chỉ có một quản trị viên.

## QĐ-06. Nhập Excel thay thế toàn bộ, kiểm tra hai lần
- **Bối cảnh:** dữ liệu gốc của đơn vị nằm trong Excel; nhập kiểu “gộp” dễ để lại bản ghi thừa và khó giải thích.
- **Quyết định:** kiểm tra toàn bộ file trước (không ghi), báo lỗi theo dòng kèm gợi ý; ghi thì xóa sạch rồi ghi lại trong một giao dịch, có sao lưu ngay trước đó.
- **Hệ quả:** kết quả luôn đúng bằng nội dung file. ID thay đổi sau mỗi lần nhập. Quy trình sửa hàng loạt là xuất → sửa → nhập lại.

## QĐ-07. Tên đội duy nhất toàn hệ thống
- **Bối cảnh:** sheet Cán bộ, Chuyên đề và Phân công chỉ ghi tên đội, không ghi tên phòng.
- **Quyết định:** ràng buộc `UNIQUE` trên `doi.ten`.
- **Hệ quả:** file Excel ngắn gọn, không nhập nhằng. Các đơn vị có đội trùng tên ở hai phòng phải đặt tên phân biệt (ví dụ “Đội 1 – NV1”).

## QĐ-08. Đơn vị chủ trì = đơn vị đầu tiên
- **Quyết định:** không có cột vai trò riêng cho đơn vị; `chu_tri = 1` cho đơn vị ở vị trí đầu (bản 2.0–2.3: `chuyen_de_doi.chu_quan`; từ 2.4: `chuyen_de_don_vi.chu_tri`, đơn vị là phòng hoặc đội), trong Excel là đơn vị ghi đầu tiên.
- **Hệ quả:** nhập liệu đơn giản (một ô, cách nhau bằng `;`). Giao diện tách thành ô “Đơn vị chủ trì” và “Đơn vị phối hợp” cho dễ hiểu.

## QĐ-09. Cán bộ phối hợp có thể ngoài đội phụ trách
- **Quyết định:** `phan_cong` không ràng buộc cán bộ phải thuộc đội phụ trách chuyên đề.
- **Hệ quả:** phản ánh đúng thực tế điều động chéo; trang đội có mục “Cán bộ đội khác tham gia”.

## QĐ-10. Dữ liệu triển khai mới dùng tệp DB mới
- **Quyết định:** khi lên bản 2.0, đổi `DB_PATH` sang `phancong.db` thay vì migrate `qltl.db`.
- **Hệ quả:** lúc chuyển đổi có thể quay lại bản cũ (hiện tệp `qltl.db` không còn trên máy chủ). Chưa có cơ chế migration cho các thay đổi schema sau này (xem [03 §3.5](03-co-so-du-lieu.md#35-thay-đổi-schema-migration)).

## QĐ-09. Mã cán bộ là căn cứ phân biệt người; họ tên được trùng (bản 2.1)
- **Bối cảnh:** bản 2.0 phân biệt cán bộ bằng (đội, họ tên). Hai người trùng tên trong một đội không nhập được. Khi một người chuyển đội thì không còn khóa ổn định để nối dữ liệu giữa các lần nhập Excel.
- **Quyết định:** thêm `can_bo.ma_cb` (UNIQUE, không phân biệt hoa thường) và bỏ UNIQUE (`doi_id`, `ho_ten`). Mã do đơn vị tự đặt; bỏ trống thì tự cấp `CB0001`… DB cũ được cấp mã theo `id`.
- **Hệ quả:** nhập Excel nối được với dữ liệu cũ theo mã, nên giữ được lịch sử. Sheet Phân công có thể ghi mã thay cho tên + đội. Các cột mới đặt **cuối** sheet để file theo mẫu cũ vẫn nhập được.

## QĐ-10. Quá trình công tác lưu theo sự kiện, chụp lại tên đội, phòng (bản 2.1)
- **Bối cảnh:** cần biết cán bộ đã ở đội nào, từ ngày nào, theo quyết định nào. Đội có thể bị đổi tên, bị xóa, hoặc bị cấp id mới sau mỗi lần nhập Excel.
- **Quyết định:** bảng `qua_trinh_cong_tac`. Mỗi dòng là một sự kiện (tiếp nhận / điều chuyển / thay đổi chức vụ / chuyển khỏi đơn vị), lưu vị trí cũ và mới bằng **cả id lẫn tên** đội, phòng tại thời điểm ghi. Trạng thái hiện tại vẫn nằm ở `can_bo` (`doi_id`, `chuc_vu`, `trang_thai`) để mọi truy vấn cũ không đổi.
- **Hệ quả:**
  - Lịch sử không bị sai khi đội đổi tên hay bị xóa (`ON DELETE SET NULL`, tên vẫn còn).
  - Dữ liệu có từ trước được ghi một dòng “Bắt đầu theo dõi” **không có ngày**. Như vậy không đoán ngày, và vẫn ghi lùi được các điều chuyển xảy ra trước ngày nâng cấp.
  - Sửa / xóa một dòng lịch sử không làm thay đổi trạng thái hiện tại. Đây là lựa chọn có chủ ý: thao tác đơn giản, đổi lại người dùng phải tự giữ cho lịch sử khớp với trạng thái hiện tại.

## QĐ-11. “Chuyển khỏi đơn vị” thay cho xóa cán bộ (bản 2.1)
- **Bối cảnh:** xóa cán bộ làm mất cả phân công lẫn lịch sử, trong khi người nghỉ hưu hay chuyển đi vẫn cần tra cứu lại.
- **Quyết định:** trạng thái `da_chuyen_di` với `doi_id = NULL`, được ràng buộc bằng `CHECK`. Khi chuyển đi, bắt buộc gỡ mọi phân công. Cán bộ đã chuyển đi không được phân công lại, nhưng có thể *tiếp nhận trở lại*. Chức năng xóa vẫn còn, chỉ dùng khi nhập nhầm.
- **Hệ quả:**
  - Mọi danh sách, số liệu tính theo đội tự loại người đã chuyển đi, vì họ không còn đội.
  - Xóa đội không bị chặn bởi người đã rời đội.
  - Người đã chuyển đi chỉ thấy ở mục riêng trên trang Cơ cấu tổ chức, trong tìm kiếm (có nhãn), và trong file xuất toàn bộ.

## QĐ-12. Ngày hiệu lực không được sau hôm nay (bản 2.1)
- **Quyết định:** thay đổi có hiệu lực ngay khi lưu, nên ngày hiệu lực ≤ hôm nay và ≥ ngày của lần thay đổi gần nhất.
- **Hệ quả:** trạng thái hiện tại luôn khớp với dòng lịch sử mới nhất, không cần tác vụ chạy nền để áp dụng quyết định đến hạn. Đổi lại, quyết định ban hành trước phải chờ đến ngày hiệu lực mới ghi (mục 16 ở [09](09-ton-dong.md)).

## QĐ-13. Chia mã thành module nhưng không thêm bước build hay thư viện (bản 2.1)
- **Bối cảnh:** `server.js` (56 KB) và `index.html` (104 KB) chứa toàn bộ mã nên khó đọc, khó review và dễ xung đột khi hai người cùng sửa.
- **Quyết định:**
  - Máy chủ chia thành module CommonJS trong `app/src/`, lắp ráp bằng `createApp()` (xem [02 §2.2](02-kien-truc.md#22-cấu-trúc-thư-mục-app)).
  - Giao diện chia thành `index.html`, `app.css` và 7 script thường trong `public/js/`.
  - Không dùng ES module ở giao diện: các tệp dùng chung phạm vi toàn cục như trước, nên việc tách chỉ là dời mã, không phải viết lại.
- **Hệ quả:**
  - Vẫn chép thẳng lên máy chủ, không cần `npm install` hay bundler. Triển khai phải chép thêm `src/` (xem [06 §6.4](06-van-hanh.md#64-cập-nhật-mã-nguồn-triển-khai-bản-mới)).
  - Biến toàn cục ở giao diện vẫn còn. Nếu giao diện lớn thêm nhiều, có thể chuyển sang ES module (trình duyệt hỗ trợ sẵn, cũng không cần build).
  - Không dùng ESLint/Prettier vì máy chủ không có npm và mạng. Thay vào đó có `scripts/kiem-tra.js` kiểm tra cú pháp, `'use strict'` và cảnh báo dòng quá dài. Nếu sau này có môi trường phát triển có npm, có thể thêm hai công cụ này vào `devDependencies` mà không ảnh hưởng bản chạy thật.

## QĐ-14. Nâng cấp lược đồ theo bước đánh số, lưu ở `PRAGMA user_version` (bản 2.1)
- **Bối cảnh:** bước nâng cấp đầu tiên nhận ra DB cũ bằng cách xem bảng đã có cột `ma_cb` chưa. Cách này không dùng lại được cho các lần sau.
- **Quyết định:** danh sách bước `MIGRATIONS` trong `src/db/migrations.js`, số bước đã chạy lưu ở `user_version`. DB mới tinh cũng chạy từ bước 1. Bước 1 là lược đồ 2.0, viết hoàn toàn bằng `IF NOT EXISTS` nên DB 2.0 (có `user_version = 0`) chạy lại an toàn.
- **Hệ quả:** chỉ có một nơi định nghĩa lược đồ. Bước đã phát hành không được sửa, và mỗi bước phải tự chứa (không gọi hàm nghiệp vụ).

## QĐ-15. Không có mã chạy nội tuyến ở giao diện (bản 2.1)
- **Bối cảnh:** `onclick="…"` trong HTML buộc CSP phải cho phép `'unsafe-inline'`. Khi đó, chỉ cần quên `esc()` ở một chỗ là kẻ tấn công chạy được mã.
- **Quyết định:** nút bấm dùng `data-act` / `data-args` và một bộ bắt sự kiện chung, chỉ gọi các hàm trong danh sách `ACTIONS`. CSP đổi thành `script-src 'self'`.
- **Hệ quả:** thêm nút mới phải thêm tên hàm vào `ACTIONS` (có kiểm thử bắt lỗi khi quên). `style-src` vẫn cho phép `'unsafe-inline'` vì giao diện dùng thuộc tính `style`.

## QĐ-16. Bảng màu theo nhận diện Công an nhân dân, không dùng công an hiệu (bản 2.2)
- **Bối cảnh:** đơn vị muốn giao diện mang màu sắc của ngành (trắng, đỏ, xanh ô liu, vàng) nhưng vẫn dễ nhìn khi tra cứu lâu.
- **Quyết định:** nền trắng ngà, chữ không đen tuyền; đỏ chỉ dùng cho mảng nhận diện (thanh tiêu đề, tên trang, phòng), xanh ô liu cho thao tác, vàng cho điểm nhấn và chức vụ lãnh đạo. Màu cảnh báo là cam gạch để không lẫn với đỏ nhận diện, và luôn có chữ đi kèm. Không đưa công an hiệu vào giao diện (việc sử dụng có quy định riêng).
- **Hệ quả:** mọi mã màu nằm trong `:root`, có kiểm thử. Mọi cặp chữ/nền đã kiểm tra tương phản WCAG AA (≥ 4.5:1).

## QĐ-17. Sơ đồ tổ chức vẽ bằng HTML/CSS, không dùng thư viện (bản 2.2)
- **Bối cảnh:** cần sơ đồ dạng cây hiện đến từng cán bộ, kể cả khi đội rất đông.
- **Quyết định:** cấp phòng xếp ngang (đường nối bằng CSS), đội xếp dọc trong cột phòng, cán bộ xếp lưới tự giãn trong thẻ đội. Không dùng thư viện vẽ đồ thị (máy chủ không có npm, CSP chỉ cho script cùng nguồn). Dữ liệu lấy từ `apiTaiDuLieu` sẵn có.
- **Hệ quả:** không đổi máy chủ. Nhiều phòng thì cuộn ngang trong khung sơ đồ; màn hình hẹp tự chuyển thành cây dọc.

## QĐ-18. Lịch sử phân công là bảng riêng, chỉ ghi lượt đã kết thúc (bản 2.3)
- **Bối cảnh:** khi gỡ phân công (điều chuyển, chuyển đi, sửa chuyên đề), dòng `phan_cong` bị xóa hẳn, nên không còn biết cán bộ từng phụ trách chuyên đề nào, nhất là người đã nghỉ.
- **Quyết định:** thêm cột `phan_cong.tu_ngay` và bảng `lich_su_phan_cong` chỉ chứa các lượt **đã kết thúc**. Phân công đang có vẫn nằm ở `phan_cong`, nên mọi truy vấn cũ giữ nguyên. Lịch sử lưu kèm mã, tên chuyên đề để còn đọc được khi chuyên đề bị xóa. Mọi chỗ gỡ phân công đi qua một hàm `endPc()`. Đổi vai trò được tính là kết thúc lượt cũ, bắt đầu lượt mới.
- **Hệ quả:** phân công có từ trước 2.3 không rõ ngày bắt đầu. Chỉ xóa cán bộ (dùng khi nhập nhầm) mới xóa lịch sử. Nhập lại Excel giữ lịch sử theo mã cán bộ và mã chuyên đề. Lịch sử chưa sửa / xóa được trên giao diện (chưa có nhu cầu).

## QĐ-19. Tách nơi công tác và chức danh; chức danh là danh mục sửa được (bản 2.4)
- **Bối cảnh:** cần có lãnh đạo phòng (Trưởng phòng, Phó Trưởng phòng, Phụ trách…), cán bộ trực thuộc phòng không ở đội nào, một người kiêm nhiệm nhiều phòng / đội, một phòng có nhiều người phụ trách; tên chức danh do đơn vị tự đặt.
- **Quyết định:** mỗi cán bộ có đúng một **nơi công tác** (`can_bo.phong_ban_id` + `doi_id` có thể NULL), dùng để đếm quân số và xếp vào cơ cấu. **Chức danh** là quan hệ riêng `chuc_danh_can_bo` (cán bộ × chức danh × phòng hoặc đội), giữ được nhiều dòng ở bất kỳ đơn vị nào; tên chức danh lấy từ danh mục `chuc_danh` theo cấp phòng / đội, có cờ *cấp trưởng* để cảnh báo đơn vị chưa có lãnh đạo. Bỏ cột `chuc_vu` cố định (`DT`/`DP`/`CB`). Giao, thôi chức danh ghi vào quá trình công tác như điều chuyển. Đơn vị dùng khóa chuỗi `'p…'` / `'d…'` ở API và giao diện.
- **Hệ quả:** không đếm trùng người kiêm nhiệm; người kiêm nhiệm hiện ở cả nơi công tác lẫn đơn vị kiêm nhiệm (có nhãn). Đổi tên chức danh không làm đổi quá trình công tác (lưu tên tại thời điểm ghi). Chưa làm cấp lãnh đạo đơn vị (trên phòng).
