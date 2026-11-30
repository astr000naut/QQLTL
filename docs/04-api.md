# 4. Danh mục API

## 4.1. Quy ước gọi

- Mọi hàm: `POST /api/<tênHàm>` với thân là **mảng JSON các tham số theo vị trí**, ví dụ `["quantri","MatKhau123",false]`.
- Phản hồi luôn có mã HTTP 200 (trừ khi yêu cầu sai định dạng hoặc quá lớn):

| Phản hồi | Ý nghĩa | Giao diện xử lý |
|---|---|---|
| `{"ok":true,"data":…}` | Thành công | |
| `{"ok":false,"error":"…"}` | Lỗi nghiệp vụ, thông báo tiếng Việt cho người dùng | Hiện thông báo |
| `{"ok":false,"auth":true,…}` | Token sai hoặc phiên hết hạn | Xóa token, về trang đăng nhập |
| `{"ok":false,"mustChange":true,…}` | Phải đổi mật khẩu trước | Chuyển tới `#doi-mat-khau` |
| `{"ok":false,"stale":true,…}` | `ver` đã cũ | Tải lại dữ liệu, đóng biểu mẫu |
| HTTP 400 / 404 / 413 | JSON không phải mảng / không có hàm / thân > 5 MB | |

- `token`: chuỗi 64 ký tự hex trả về từ `apiLogin`.
- `ver`: số nguyên lấy từ `apiTaiDuLieu` hoặc từ kết quả của lần ghi trước. Mọi API ghi dữ liệu nghiệp vụ đều trả `ver` mới.
- 🔒 = chỉ quản trị (`quan_tri`).

Gọi thử bằng dòng lệnh:
```bash
curl -s -X POST http://127.0.0.1:3010/api/apiLogin -d '["khach","<mật khẩu>",false]'
```

## 4.2. Tài khoản và phiên

| Hàm | Tham số | Trả về | Ghi chú |
|---|---|---|---|
| `apiLogin` | `username, password, ghiNho` | `{token, mustChange, vaiTro, username}` | `ghiNho` chỉ có tác dụng với `khach`. Bị khóa tạm sau nhiều lần sai. |
| `apiLogout` | `token` | `true` | Xóa phiên. |
| `apiPing` | `token` | `true` | Giữ phiên; được gọi cả khi đang bắt buộc đổi mật khẩu. |
| `apiChangePassword` | `token, oldPw, newPw` | `{token}` (token mới) | Chỉ quản trị. Đăng xuất mọi phiên cũ. |
| `apiDatMatKhauKhach` 🔒 | `token, newPw` | `true` | Đặt mật khẩu `khach`, đăng xuất mọi phiên khách. |

## 4.3. Đọc dữ liệu

### `apiTaiDuLieu(token)`
```json
{
  "me": {"username": "khach", "vaiTro": "khach"},
  "ver": 42,
  "pb":  [{"id": 1, "ten": "Phòng A", "vt": "PA"}],
  "doi": [{"id": 1, "pb": 1, "ten": "Đội 1"}],
  "cb":  [{"id": 1, "doi": 1, "ten": "Nguyễn Văn An", "cv": "DT"}],
  "cd":  [{"id": 1, "ma": "CĐ-01", "ten": "…", "lv": "Kinh tế", "mota": "",
           "dois": [1, 3], "pc": [{"cb": 1, "vt": "c"}, {"cb": 2, "vt": "p"}]}]
}
```
Thứ tự sắp xếp: phòng/đội/cán bộ theo `thu_tu, id`; chuyên đề theo `ma`. `dois[0]` là đội chủ trì.

## 4.4. Ghi dữ liệu nghiệp vụ 🔒

Tất cả chạy trong một giao dịch, kiểm tra `ver`, ghi nhật ký và trả `{id?, ver}`. Truyền `input.id` = 0 hoặc bỏ trống để **thêm mới**, truyền id để **sửa**.

| Hàm | Tham số | `input` | Lỗi nghiệp vụ chính |
|---|---|---|---|
| `apiLuuPhong` | `token, ver, input` | `{id?, ten, vt?}` | Thiếu tên; trùng tên |
| `apiXoaPhong` | `token, ver, id` | | Phòng còn đội |
| `apiLuuDoi` | `token, ver, input` | `{id?, ten, pb}` | Thiếu tên; phòng không hợp lệ; trùng tên đội |
| `apiXoaDoi` | `token, ver, id` | | Đội còn cán bộ hoặc chuyên đề |
| `apiLuuCanBo` | `token, ver, input, cheDo` | `{id?, ten, cv: 'DT'\|'DP'\|'CB', doi}` | Trùng tên trong đội. Khi đổi đội: `cheDo = 'go'` gỡ mọi phân công của cán bộ, giá trị khác thì giữ nguyên. |
| `apiXoaCanBo` | `token, ver, id` | | Phân công của cán bộ bị xóa theo |
| `apiLuuChuyenDe` | `token, ver, input` | `{id?, ma, ten, lv?, mota?, dois: [idĐộiChủTrì, …], pc: [{cb, vt: 'c'\|'p'}]}` | Thiếu mã/tên; chưa có đội; đội/cán bộ không hợp lệ; cán bộ bị lặp; trùng mã |
| `apiXoaChuyenDe` | `token, ver, id` | | |

`apiLuuChuyenDe` khi sửa sẽ **xóa rồi ghi lại toàn bộ** `chuyen_de_doi` và `phan_cong` của chuyên đề đó; giao diện luôn gửi danh sách đầy đủ.

## 4.5. Nhập Excel, nhật ký, sao lưu 🔒

| Hàm | Tham số | Trả về | Ghi chú |
|---|---|---|---|
| `apiKiemTraNhap` | `token, data` | `{errors, warnings, stats}` | Không ghi gì. Cấu trúc `data` xem ở [05](05-nhap-xuat-excel.md). |
| `apiGhiNhap` | `token, data` | `{stats, warnings, ver}` | Kiểm tra lại; còn lỗi thì từ chối. Sao lưu `truoc-nhap-<thời gian>.db` → xóa 6 bảng nghiệp vụ → ghi mới. **Không** kiểm tra `ver`. |
| `apiNhatKy` | `token` | `[{t, u, a, d}]` | 300 dòng mới nhất. |
| `apiSaoLuu` | `token` | `{ten, b64}` | Tệp SQLite mã hóa base64; giao diện đổi thành tệp tải về. |

`errors`/`warnings`: `[{sheet, row, msg}]`, tối đa 300 mục mỗi loại. `stats`: `{phong, doi, canBo, chuyenDe, phanCong}`.

## 4.6. Đường dẫn khác

| Phương thức | Đường dẫn | Nội dung |
|---|---|---|
| GET | `/`, `/index.html` | Giao diện |
| GET | `/vendor/xlsx.full.min.js` | SheetJS (cache 1 ngày) |
| GET | `/healthz` | `{"ok":true}` để kiểm tra dịch vụ còn sống |

## 4.7. Thêm một API mới

1. Thêm hàm `apiTenMoi(ctx, token, …)` vào đối tượng `API` trong `server.js`. Tham số đầu luôn là `ctx` (`{ip}`), do máy chủ truyền vào.
2. Gọi `auth(token, A)` nếu chỉ dành cho quản trị. Với thao tác ghi: bọc trong `tx()`, gọi `checkVer(ver)`, ghi nhật ký bằng `log_()` và trả `ver: bump()`.
3. Báo lỗi cho người dùng bằng `fail('…')`. Ngoại lệ khác sẽ trả về thông báo chung “Có lỗi phía máy chủ” và được in ra log của dịch vụ.
4. Gọi từ giao diện bằng `api('apiTenMoi', token, …)`.
5. Thêm kiểm thử, cập nhật tài liệu này.
