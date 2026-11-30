'use strict';
/**
 * Gom các nhóm API. Mỗi hàm `apiTen(ctx, ...thamSố)`: `ctx = {ip}` do máy chủ truyền, các tham số còn lại
 * là mảng JSON trình duyệt gửi lên `POST /api/apiTen`. Danh mục và quy ước: docs/04-api.md.
 */
const { UserError, StaleError } = require('../util');
const { AUTH, MUSTCHANGE } = require('../auth');

const GROUPS = [
  require('./tai-khoan'),
  require('./du-lieu'),
  require('./co-cau'),
  require('./can-bo'),
  require('./chuc-danh'),
  require('./chuyen-de'),
  require('./nhap-excel'),
  require('./he-thong')
];

function createApi(app) {
  const API = Object.create(null);
  for (const make of GROUPS) {
    for (const [name, fn] of Object.entries(make(app))) {
      if (API[name]) throw new Error('Trùng tên API: ' + name);
      API[name] = fn;
    }
  }
  return API;
}

/** Gọi một API, đổi ngoại lệ thành phản hồi `{ok:false, ...}`. */
function runApi(API, fn, args, ctx) {
  try {
    return { ok: true, data: API[fn](ctx, ...args) };
  } catch (e) {
    if (e instanceof StaleError) return { ok: false, stale: true, error: e.message };
    if (e instanceof UserError) return { ok: false, error: e.message };
    if (e.message === AUTH) return { ok: false, auth: true, error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' };
    if (e.message === MUSTCHANGE) return { ok: false, mustChange: true, error: 'Bạn cần đổi mật khẩu trước khi tiếp tục.' };
    console.error(e);
    return { ok: false, error: 'Có lỗi phía máy chủ. Vui lòng thử lại sau ít phút.' };
  }
}

module.exports = { createApi, runApi };
