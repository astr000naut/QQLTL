# QQLTL – Phân công chuyên đề

Web app nội bộ để tra cứu **chuyên đề nào do ai phụ trách, thuộc đội nào, phòng nào**, và ngược lại: một phòng, đội hay cán bộ đang phụ trách những chuyên đề nào.

- Công nghệ: Node.js ≥ 22.13 (dùng `node:sqlite` có sẵn) và SQLite. Không phụ thuộc thư viện npm nào.
- Bản đang chạy: `https://dngnguyen.online/qltl/` (nginx → `127.0.0.1:3010`, dịch vụ systemd `qltl`).

## Cấu trúc thư mục

| Đường dẫn | Nội dung |
|---|---|
| `app/` | **Mã nguồn hiện hành** (máy chủ, giao diện, kiểm thử). Xem `app/README.md` để chạy nhanh. |
| `docs/` | **Bộ tài liệu dự án** (đặc tả, thiết kế, vận hành). |
| `Code.gs`, `Index.html`, `appsscript.json`, `HUONG_DAN_CAI_DAT.md`, `BAT_DAU_NHANH.md` | ⚠️ **Phiên bản cũ “Theo dõi hồ sơ”** chạy trên Google Apps Script. Không còn dùng; chỉ giữ để tham khảo. |

## Bộ tài liệu

| # | Tài liệu | Dành cho |
|---|---|---|
| 1 | [Đặc tả yêu cầu](docs/01-dac-ta-yeu-cau.md): mục tiêu, người dùng, chức năng, quy tắc nghiệp vụ | Mọi người |
| 2 | [Kiến trúc & thiết kế](docs/02-kien-truc.md): thành phần, luồng xử lý, giao diện, bảo mật | Lập trình |
| 3 | [Cơ sở dữ liệu](docs/03-co-so-du-lieu.md): sơ đồ quan hệ, các bảng, ràng buộc | Lập trình |
| 4 | [Danh mục API](docs/04-api.md): cách gọi, từng hàm, mã lỗi | Lập trình |
| 5 | [Nhập/xuất Excel](docs/05-nhap-xuat-excel.md): cấu trúc file, quy tắc kiểm tra | Quản trị, lập trình |
| 6 | [Vận hành & triển khai](docs/06-van-hanh.md): cập nhật mã, sao lưu, khôi phục, sự cố | Quản trị hệ thống |
| 7 | [Kiểm thử](docs/07-kiem-thu.md): kịch bản kiểm thử tự động, kiểm tra thủ công | Lập trình |
| 8 | [Quyết định thiết kế](docs/08-quyet-dinh-thiet-ke.md): vì sao chọn cách làm hiện tại | Lập trình |
| 9 | [Lịch sử thay đổi](docs/CHANGELOG.md) và [Việc tồn đọng](docs/09-ton-dong.md) | Mọi người |

## Quy ước cập nhật tài liệu

Mỗi lần sửa mã, cập nhật tài liệu tương ứng **trong cùng commit**:

- Thêm/sửa bảng hoặc cột → `docs/03-co-so-du-lieu.md`
- Thêm/sửa hàm `api*` → `docs/04-api.md`
- Đổi cột Excel hoặc quy tắc kiểm tra → `docs/05-nhap-xuat-excel.md`
- Đổi cách triển khai hoặc cấu hình → `docs/06-van-hanh.md`
- Mọi thay đổi người dùng nhìn thấy → thêm một dòng vào `docs/CHANGELOG.md`
