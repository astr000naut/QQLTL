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
  "cb":  [{"id": 1, "ma": "CB0001", "doi": 1, "ten": "Nguyễn Văn An", "cv": "DT", "tt": "dang_cong_tac"},
          {"id": 7, "ma": "CB0007", "doi": null, "ten": "Lê Văn Cường", "cv": "DP", "tt": "da_chuyen_di"}],
  "cd":  [{"id": 1, "ma": "CĐ-01", "ten": "…", "lv": "Kinh tế", "mota": "",
           "dois": [1, 3], "pc": [{"cb": 1, "vt": "c"}, {"cb": 2, "vt": "p"}]}],
  "qt":  [{"id": 5, "cb": 7, "ngay": "2025-08-01", "loai": "chuyen_di",
           "tu":  {"doi": 2, "ten": "Đội 2", "pb": "Phòng A", "cv": "DP"},
           "den": {"doi": null, "ten": "", "pb": "", "cv": ""},
           "qd": "99/QĐ", "lyDo": "Nghỉ hưu", "gc": "", "luc": "2026-11-30 09:15:00"}]
}
```
- `cb` gồm cả cán bộ đã chuyển khỏi đơn vị (`tt = "da_chuyen_di"`, `doi = null`); giao diện tách riêng hai nhóm.
- `ls`: lịch sử phân công (các lượt phụ trách đã kết thúc), mới nhất trước: `{id, cb, cd, ma, ten, vt, tu, den, lyDo}`. `cd` là null nếu chuyên đề đã bị xóa; `ma`, `ten` là mã, tên chuyên đề lúc kết thúc; `tu = ""` nếu không rõ ngày bắt đầu. `cd[].pc[].tu` là ngày bắt đầu của phân công đang có.
- `qt`: quá trình công tác của mọi cán bộ, sắp theo cán bộ rồi theo ngày (dòng `khoi_tao` có `ngay = ""` đứng đầu). `tu.ten`, `tu.pb` là tên đội, phòng **tại thời điểm ghi**; `tu.doi` là id đội (null nếu đội đã bị xóa). Ý nghĩa `loai` xem [03](03-co-so-du-lieu.md#qua_trinh_cong_tac-lịch-sử-công-tác-của-cán-bộ). Tài khoản `khach` cũng đọc được.
Thứ tự sắp xếp: phòng/đội/cán bộ theo `thu_tu, id`; chuyên đề theo `ma`. `dois[0]` là đội chủ trì.

## 4.4. Ghi dữ liệu nghiệp vụ 🔒

Tất cả chạy trong một giao dịch, kiểm tra `ver`, ghi nhật ký và trả `{id?, ver}`. Truyền `input.id` = 0 hoặc bỏ trống để **thêm mới**, truyền id để **sửa**.

| Hàm | Tham số | `input` | Lỗi nghiệp vụ chính |
|---|---|---|---|
| `apiLuuPhong` | `token, ver, input` | `{id?, ten, vt?}` | Thiếu tên; trùng tên |
| `apiXoaPhong` | `token, ver, id` | | Phòng còn đội |
| `apiLuuDoi` | `token, ver, input` | `{id?, ten, pb}` | Thiếu tên; phòng không hợp lệ; trùng tên đội |
| `apiXoaDoi` | `token, ver, id` | | Đội còn cán bộ hoặc chuyên đề |
| `apiLuuCanBo` | `token, ver, input` | Thêm: `{ma?, ten, cv: 'DT'\|'DP'\|'CB', doi, ngay?, soQd?, ghiChu?}`. Sửa: `{id, ma, ten}` | Trùng mã; mã sai định dạng; ngày sai. Thêm mới: bỏ trống `ma` thì tự cấp; ghi dòng `tiep_nhan`; trả `{id, ma, ver}`. Sửa **chỉ đổi mã và họ tên**; `cv`, `doi` bị bỏ qua. |
| `apiDieuChuyenCanBo` | `token, ver, id, input, cheDo` | `{doi, cv, ngay?, soQd?, ghiChu?}` | Đội, chức vụ trùng hiện tại; ngày sai. Đang công tác: đổi đội → `dieu_chuyen`, chỉ đổi chức vụ → `chuc_vu`; `cheDo = 'go'` gỡ mọi phân công khi đổi đội, giá trị khác thì giữ. Đã chuyển đi: tiếp nhận trở lại (`tiep_nhan`). |
| `apiChuyenDiCanBo` | `token, ver, id, input` | `{lyDo, ngay?, soQd?, ghiChu?}` | Thiếu lý do; đã chuyển đi rồi. Gỡ **mọi** phân công, `doi_id = NULL`, ghi dòng `chuyen_di`. |
| `apiPhanCongCanBo` | `token, ver, id, list, ngay?` | `list = [{cd, vt: 'c'\|'p'}]` | Danh sách rỗng; chuyên đề / vai trò không hợp lệ; chuyên đề chọn hai lần hoặc đã được phân công; cán bộ đã chuyển đi; ngày sai. Thêm phân công với ngày bắt đầu `ngay` (mặc định hôm nay). Giao diện gọi sau khi điều chuyển / tiếp nhận. |
| `apiXoaCanBo` | `token, ver, id` | | Phân công, quá trình công tác và lịch sử phân công bị xóa theo. Chỉ dùng khi nhập nhầm. |
| `apiSuaQuaTrinh` | `token, ver, idDòng, input` | `{ngay, soQd, lyDo, ghiChu}` | Ngày sai; thiếu lý do (dòng `chuyen_di`). Dòng `khoi_tao` không có ngày nên `ngay` bị bỏ qua. Không đổi đội, chức vụ hiện tại. |
| `apiXoaQuaTrinh` | `token, ver, idDòng` | | Chỉ xóa dòng lịch sử. |
| `apiLuuChuyenDe` | `token, ver, input` | `{id?, ma, ten, lv?, mota?, dois: [idĐộiChủTrì, …], pc: [{cb, vt: 'c'\|'p'}]}` | Thiếu mã/tên; chưa có đội; đội/cán bộ không hợp lệ; cán bộ đã chuyển khỏi đơn vị; cán bộ bị lặp; trùng mã |
| `apiXoaChuyenDe` | `token, ver, id` | | |

**Ngày hiệu lực** (`ngay`, dạng `YYYY-MM-DD`): bỏ trống thì lấy ngày hôm nay (giờ Việt Nam). Không được sau hôm nay; với điều chuyển và chuyển đi thì không được trước ngày của lần thay đổi gần nhất của cán bộ đó.

`apiLuuChuyenDe` khi sửa sẽ **xóa rồi ghi lại toàn bộ** `chuyen_de_doi` và `phan_cong` của chuyên đề đó; giao diện luôn gửi danh sách đầy đủ. Người giữ nguyên vai trò được giữ ngày bắt đầu; người bị bỏ hoặc đổi vai trò thì lượt cũ được chuyển vào `lich_su_phan_cong` (“Gỡ khỏi chuyên đề” / “Đổi vai trò”).

**Lịch sử phân công** (bản 2.3): gỡ phân công khi điều chuyển (`cheDo = 'go'`), chuyển khỏi đơn vị, sửa hoặc xóa chuyên đề đều chép lượt phân công sang `lich_su_phan_cong` trước khi xóa. Ngày kết thúc là ngày hiệu lực (điều chuyển, chuyển đi) hoặc ngày thao tác.

## 4.5. Nhập Excel, nhật ký, sao lưu 🔒

| Hàm | Tham số | Trả về | Ghi chú |
|---|---|---|---|
| `apiKiemTraNhap` | `token, data` | `{errors, warnings, stats}` | Không ghi gì. Cấu trúc `data` xem ở [05](05-nhap-xuat-excel.md). Khi không còn lỗi, `warnings` có thêm phần so sánh với dữ liệu hiện tại: ai thay đổi đội/chức vụ/trạng thái, ai không có trong file. |
| `apiGhiNhap` | `token, data` | `{stats, warnings, ver}` | Kiểm tra lại; còn lỗi thì từ chối. Sao lưu `truoc-nhap-<thời gian>.db` → xóa 7 bảng nghiệp vụ → ghi mới, giữ quá trình công tác theo mã cán bộ. **Không** kiểm tra `ver`. |
| `apiNhatKy` | `token` | `[{t, u, a, d}]` | 300 dòng mới nhất. |
| `apiSaoLuu` | `token` | `{ten, b64}` | Tệp SQLite mã hóa base64; giao diện đổi thành tệp tải về. |

`errors`/`warnings`: `[{sheet, row, msg}]`, tối đa 300 mục mỗi loại (`row` có thể rỗng với cảnh báo chung). `stats`: `{phong, doi, canBo, canBoDi, chuyenDe, phanCong}`. `canBo` đếm người đang công tác, `canBoDi` đếm người đã chuyển đi.

## 4.6. Đường dẫn khác

| Phương thức | Đường dẫn | Nội dung |
|---|---|---|
| GET | `/`, `/index.html` | Giao diện |
| GET | `/app.css`, `/js/*.js` | CSS, JS của giao diện (luôn tải mới) |
| GET | `/vendor/xlsx.full.min.js` | SheetJS (cache 1 ngày) |

Chỉ phục vụ tệp trong `public/` có đuôi `.html .js .css .svg .png .ico`; đường dẫn ra ngoài thư mục hoặc tới tệp ẩn trả 404.
| GET | `/healthz` | `{"ok":true}` để kiểm tra dịch vụ còn sống |

## 4.7. Thêm một API mới

1. Thêm hàm `apiTenMoi(ctx, token, …)` vào tệp nhóm phù hợp trong `app/src/api/`. Nếu là nhóm mới, tạo tệp mới theo mẫu `module.exports = ({ db, tx, auth, … }) => ({ apiTenMoi(ctx, token) { … } })` và thêm vào `GROUPS` trong `src/api/index.js`. Tham số đầu luôn là `ctx` (`{ip}`), do máy chủ truyền vào. Hai nhóm trùng tên hàm thì máy chủ báo lỗi ngay khi khởi động.
2. Gọi `auth(token, ADMIN_ONLY)` nếu chỉ dành cho quản trị. Với thao tác ghi: bọc trong `tx()`, gọi `checkVer(ver)`, ghi nhật ký bằng `log_()` và trả `ver: bump()`.
3. Báo lỗi cho người dùng bằng `fail('…')`. Ngoại lệ khác sẽ trả về thông báo chung “Có lỗi phía máy chủ” và được in ra log của dịch vụ.
4. Gọi từ giao diện bằng `api('apiTenMoi', token, …)`.
5. Thêm kiểm thử, cập nhật tài liệu này.
