'use strict';
// Giao diện chạy trong Node với DOM giả: vẽ mọi trang, mở mọi hộp thoại, kiểm tra nút thao tác, xuất Excel rồi nhập lại.
// Không thay được kiểm tra trên trình duyệt thật (bố cục, điện thoại, bản in): xem docs/07-kiem-thu.md mục 7.2.
const os = require('node:os'), path = require('node:path'), fs = require('node:fs'), vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { createApp } = require('../src/app');
const { parseImport } = require('../src/nhap-excel/doc-file');

test('index.html không có mã chạy nội tuyến (CSP script-src \'self\')', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
  assert.ok(!/<script>|<script(?![^>]*\bsrc=)[^>]*>|\son[a-z]+=|javascript:/i.test(html));
  for (const f of fs.readdirSync(path.join(__dirname, '..', 'public', 'js'))) {
    const s = fs.readFileSync(path.join(__dirname, '..', 'public', 'js', f), 'utf8');
    assert.ok(!/\son[a-z]+=["'`$]/.test(s), f + ' còn thuộc tính on…= trong HTML');
  }
});

test('app.css chỉ khai báo mã màu trong :root (đổi bảng màu chỉ cần sửa một chỗ)', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.css'), 'utf8');
  const body = css.replace(/^:root\{[^}]*\}/m, '').replace(/@media print\{[\s\S]*?\n\}/, '');
  const bad = body.split('\n').filter((l) => /#[0-9a-f]{3,8}\b|rgba?\(/i.test(l));
  assert.deepEqual(bad, []);
});

test('app.css: giao diện điện thoại không tràn ngang, menu không ra ngoài mép màn hình', () => {
  const css = fs.readFileSync(path.join(__dirname, '..', 'public', 'app.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  // cột lưới tối thiểu cố định ≥ 200px sẽ tràn trên màn hình 320px: phải viết minmax(min(Npx,100%),…)
  const fixed = [...css.matchAll(/minmax\((\d+)px/g)].filter((m) => +m[1] >= 200).map((m) => m[0]);
  assert.deepEqual(fixed, []);
  assert.ok(!/[{;]min-width:\s*3\d\dpx/.test(css.replace(/\.t-pb\{[^}]*\}/, '')), 'không đặt min-width ≥ 300px cố định');
  const phone = css.slice(css.indexOf('@media(max-width:720px){\n  .bar'));
  assert.match(phone, /details\.menu > \.mlist[^{]*\{position:fixed;left:8px;right:8px/, 'menu thả xuống thành bảng chọn ở đáy màn hình');
  assert.match(phone, /\.hsearch input\[type=search\]\{font-size:16px\}/, 'ô tìm ≥ 16px để iOS không tự phóng to');
  assert.match(css, /\.modal > footer\{position:sticky;bottom:0/, 'nút Lưu / Hủy của hộp thoại luôn hiện trên điện thoại');
});

test('vẽ trang, hộp thoại, xuất / nhập lại Excel', () => {
  const app = createApp({ DB_PATH: path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'pc-ui-')), 't.db') });
  const { API, ensureUsers } = app;
  const ctx = { ip: '127.0.0.1' };
  let logged = ''; const o = console.log; console.log = (s) => { logged += s; }; ensureUsers(false); console.log = o;
  const pw = /quantri\s+mật khẩu tạm: (\S+)/.exec(logged)[1];
  let A = API.apiLogin(ctx, 'quantri', pw).token; A = API.apiChangePassword(ctx, A, pw, 'MatKhau123').token;
  const S = {
    coCau: [['P','V','Đ'], ['Phòng A', 'PA', 'Đội 1'], ['Phòng A', '', 'Đội 2'], ['Phòng B', 'PB', 'Đội 3']],
    canBo: [['H','C','Đ','M','T'], ['Nguyễn Văn An', 'Đội trưởng', 'Đội 1', 'A01', ''], ['Trần Thị Bình', 'Cán bộ', 'Đội 1', '', ''], ['Nguyễn Văn An', 'Cán bộ', 'Đội 3', 'A02', ''], ['Lê Cũ', 'Cán bộ', '', 'X9', 'Đã chuyển đi']],
    chuyenDe: [['M','T','L','Đ','G'], ['CĐ-01', 'Một <b>x</b>', 'Kinh tế', 'Đội 1; Đội 3', ''], ['CĐ-02', 'Hai', '', 'Đội 2', '']],
    phanCong: [['M','H','Đ','V','MC'], ['CĐ-01', 'Nguyễn Văn An', '', 'Chủ trì', 'A01'], ['CĐ-01', 'Nguyễn Văn An', 'Đội 3', 'Phối hợp', ''], ['CĐ-02', 'Trần Thị Bình', '', 'Chủ trì', '']]
  };
  let r = API.apiGhiNhap(ctx, A, S);
  let d = API.apiTaiDuLieu(ctx, A);
  const id = (n) => d.doi.find((x) => x.ten === n).id, who = (ma) => d.cb.find((c) => c.ma === ma);
  API.apiDieuChuyenCanBo(ctx, A, d.ver, who('CB0001').id, { doi: id('Đội 2'), cv: 'DP', ngay: '2025-05-01', soQd: '1/QĐ' }, 'giu'); d = API.apiTaiDuLieu(ctx, A);
  API.apiChuyenDiCanBo(ctx, A, d.ver, who('A02').id, { ngay: '2025-06-01', lyDo: 'Nghỉ hưu' }); d = API.apiTaiDuLieu(ctx, A);
  const moi = API.apiLuuCanBo(ctx, A, d.ver, { ma: 'M01', ten: 'Võ Văn Mới', cv: 'CB', doi: id('Đội 3') }).id; d = API.apiTaiDuLieu(ctx, A);

  // DOM giả
  const els = new Map();
  function fake() { const e = { innerHTML: '', value: '', textContent: '', hidden: false, checked: false, disabled: false, style: {}, dataset: {}, options: [], isConnected: true,
    classList: { toggle() {}, add() {}, remove() {} }, addEventListener() {}, removeEventListener() {}, focus() {}, scrollIntoView() {}, append() {}, remove() {}, click() {}, setAttribute() {},
    querySelectorAll: () => [], querySelector: () => fake(), getBoundingClientRect: () => ({}), closest: () => null, matches: () => false }; return e; }
  const document = { querySelector: (s) => { if (!els.has(s)) els.set(s, fake()); return els.get(s); }, querySelectorAll: () => [], addEventListener() {}, createElement: () => fake(), body: fake(), get activeElement() { return fake(); }, title: '' };
  let saved = [];
  const XLSX = { utils: { book_new: () => ({ s: [] }), aoa_to_sheet: (rows) => ({ rows }), book_append_sheet: (wb, ws, n) => wb.s.push([n, ws.rows]) }, writeFile: (wb, f) => saved.push([f, wb.s]) };
  const store = {}; const ls = { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; }, removeItem: (k) => { delete store[k]; } };
  const sandbox = { document, XLSX, localStorage: ls, sessionStorage: ls, location: { hash: '#tong-quan' }, history: { replaceState() {} }, window: { scrollTo() {}, print() {} },
    addEventListener() {}, innerWidth: 1200, setTimeout: (f) => 0, fetch: async () => ({ json: async () => ({ ok: true, data: d }) }), console, Date, Intl, URL, Blob: function () {}, atob, Uint8Array, Promise };
  sandbox.window = Object.assign(sandbox.window, sandbox);
  vm.createContext(sandbox);
  const PUB = path.join(__dirname, '..', 'public'), html = fs.readFileSync(path.join(PUB, 'index.html'), 'utf8');
  // chạy các tệp js/ theo đúng thứ tự trong index.html, bỏ dòng tự khởi động cuối main.js
  const files = [...html.matchAll(/<script src="(js\/[^"]+)"><\/script>/g)].map((m) => m[1]);
  assert.ok(files.length >= 5 && files.at(-1) === 'js/main.js', files.join());
  const js = files.map((f) => fs.readFileSync(path.join(PUB, f), 'utf8')).join('\n;\n').replace(/\(async\(\)=>\{ await boot\(\);[^\n]*\n/, '');
  vm.runInContext(js + '\n;globalThis.__=(x)=>eval(x);', sandbox);
  const ev = (x) => sandbox.__(x);
  ev('token="t"'); sandbox.__D = d; ev('D=__D; index()');
  const pages = ['tong-quan', 'chuyen-de', 'co-cau', 'so-do', 'nhap-du-lieu', 'nhat-ky', 'tai-khoan'];
  for (const p of pages) { const h = ev(`V['${p}']('')`); assert.ok(h.length > 100 && !/undefined/.test(h), p); }
  // sơ đồ tổ chức: đủ phòng, đội, mọi cán bộ đang công tác (không có người đã chuyển đi), đánh dấu điểm cần chú ý
  const sd = ev(`V['so-do']()`);
  assert.equal((sd.match(/class="t-pb"/g) || []).length, d.pb.length);
  assert.equal((sd.match(/class="t-doi"/g) || []).length, d.doi.length);
  assert.equal((sd.match(/class="t-cb[ "]/g) || []).length, d.cb.filter((c) => c.tt !== 'da_chuyen_di').length);
  assert.ok(!sd.includes('href="#cb-' + who('A02').id + '"'), 'sơ đồ không gồm cán bộ đã chuyển đi');
  assert.match(sd, /Chưa có đội trưởng/); assert.match(sd, /Chưa chủ trì chuyên đề nào/);
  ev(`sdPb=${d.pb[0].id}`); const sd1 = ev('sdTree()'); ev('sdPb=0');
  assert.equal((sd1.match(/class="t-pb"/g) || []).length, 1); assert.match(sd1, /t-pbs one/);
  for (const c of d.cb) { const h = ev(`V['cb'](${c.id})`); assert.match(h, /Quá trình công tác/); assert.ok(!/undefined/.test(h), 'cb ' + c.ma + ' có "undefined"'); }
  for (const o of d.doi) { const h = ev(`V['doi'](${o.id})`); assert.ok(!/undefined/.test(h), 'doi ' + o.ten); }
  for (const p of d.pb) ev(`V['pb'](${p.id})`);
  for (const c of d.cd) ev(`V['cd'](${c.id})`);
  const cc = ev(`V['co-cau']()`); assert.match(cc, /Cán bộ đã chuyển khỏi đơn vị \(2\)/); assert.match(cc, /Nghỉ hưu/);
  const gone = ev(`V['cb'](${who('A02').id})`); assert.match(gone, /Tiếp nhận trở lại/); assert.match(gone, /Chuyển đi ngày 01\/06\/2025/);
  assert.match(gone, /Đã từng phụ trách 1 lượt chuyên đề.*CĐ-01.*Phối hợp.*01\/06\/2025.*Chuyển khỏi đơn vị: Nghỉ hưu/s, 'hồ sơ người đã chuyển đi phải còn chuyên đề từng phụ trách');
  assert.match(ev(`V['cd'](${d.cd[0].id})`), /Cán bộ từng phụ trách \(1\)/);
  const home = ev(`V['tong-quan']()`); assert.match(home, /1 cán bộ chưa được phân công chuyên đề/); assert.match(home, new RegExp('data-act="assignCb" data-args="\\[' + moi + '\\]"'));
  assert.match(ev(`V['cb'](${moi})`), /Phân công ngay/);
  const act = ev(`V['cb'](${who('CB0001').id})`); assert.match(act, /Điều chuyển/); assert.match(act, /1\/QĐ/); assert.match(act, /Đội 1.*→.*Đội 2/s);
  assert.match(ev(`V['doi'](${id('Đội 2')})`), /Biến động cán bộ của đội \(1\)/);
  const sr = ev(`resultsHtml(search('nguyen van an'))`); assert.match(sr, /A01/); assert.match(sr, /Đã chuyển khỏi đơn vị/);
  assert.match(ev(`resultsHtml(search('a01'))`), /Nguyễn Văn An/);
  assert.ok(!/&lt;b&gt;x/.test('') && ev(`V['cd'](${d.cd[0].id})`).includes('&lt;b&gt;'), 'phải thoát HTML');
  // hộp thoại
  for (const f of [`editCb(0)`, `editCb(${who('A01').id})`, `editCb(${who('A02').id})`, `moveCb(${who('A01').id})`, `moveCb(${who('A02').id})`, `leaveCb(${who('A01').id})`, ...d.qt.map((q) => `editQt(${q.id})`)]) {
    ev(f); const b = document.querySelector('#modalRoot').innerHTML; assert.ok(b.includes('modal') && !/undefined/.test(b), f + ': ' + b.slice(0, 300));
  }
  ev(`assignCb(${moi},{ngay:'2025-07-01',after:1})`); const am = document.querySelector('#modalRoot').innerHTML;
  assert.match(am, /Chuyên đề của Đội 3.*CĐ-01/s); assert.match(am, /Hiện cả chuyên đề của đội khác \(1\)/); assert.match(am, />Để sau</); assert.match(am, /value="2025-07-01"/);
  ev(`assignCb(${who('A01').id})`); assert.match(document.querySelector('#modalRoot').innerHTML, />Hủy</);
  ev(`leaveCb(${who('A01').id})`); assert.match(document.querySelector('#modalRoot').innerHTML, /không còn cán bộ chủ trì.*CĐ-01/s);
  ev(`editCb(0)`); assert.match(document.querySelector('#modalRoot').innerHTML, /value="CB0002"|value="CB0003"/);
  // xuất Excel rồi nhập lại: không lỗi, số lượng giữ nguyên, không ai bị coi là thay đổi
  ev('exportAll()'); const [file, sheets] = saved.pop();
  assert.deepEqual(sheets.map((x) => x[0]), ['Cơ cấu', 'Cán bộ', 'Chuyên đề', 'Phân công', 'Quá trình công tác']);
  const key = { 'Cơ cấu': 'coCau', 'Cán bộ': 'canBo', 'Chuyên đề': 'chuyenDe', 'Phân công': 'phanCong' }, data = {};
  sheets.forEach(([n, rows]) => { if (key[n]) data[key[n]] = rows; });
  const chk = API.apiKiemTraNhap(ctx, A, data);
  assert.deepEqual(chk.errors, []); assert.ok(!chk.warnings.some((w) => /thay đổi|không có trong file|chưa có mã/.test(w.msg)), JSON.stringify(chk.warnings));
  assert.deepEqual([chk.stats.canBo, chk.stats.canBoDi, chk.stats.phanCong], [d.cb.filter((c) => c.tt === 'dang_cong_tac').length, 2, 2]);
  const qtRows = sheets[4][1]; assert.equal(qtRows.length - 1, d.qt.length);
  ev('exportTemplate()'); const tpl = saved.pop()[1], td = {}; tpl.forEach(([n, rows]) => { if (key[n]) td[key[n]] = rows; });
  const pt = parseImport(td); assert.deepEqual(pt.errors, []); assert.equal(pt.stats.canBoDi, 1);
  ev(`exportCds([${d.cd.map((c) => c.id)}],'x')`); const rep = saved.pop()[1][0][1]; assert.ok(rep.some((row) => /Nguyễn Văn An \(A01\)/.test(row.join('|'))), JSON.stringify(rep));

  // mọi nút data-act trong các trang đều trỏ tới thao tác được phép và là hàm có thật
  const allowed = ev('ACTIONS');
  const pagesHtml = [...['tong-quan', 'chuyen-de', 'co-cau', 'nhap-du-lieu'].map((p) => ev(`V['${p}']('')`)),
    ...d.cb.map((c) => ev(`V['cb'](${c.id})`)), ...d.doi.map((x) => ev(`V['doi'](${x.id})`)), ...d.pb.map((x) => ev(`V['pb'](${x.id})`)), ...d.cd.map((x) => ev(`V['cd'](${x.id})`))].join('');
  const used = new Set([...pagesHtml.matchAll(/data-act="(\w+)"/g)].map((m) => m[1]));
  assert.ok(used.size >= 8, [...used].join());
  for (const n of used) {
    assert.ok(allowed.includes(n), n + ' chưa có trong ACTIONS');
    if (n !== 'print') assert.equal(ev(`typeof ${n}`), 'function', n);
  }
  assert.match(ev(`V['cb'](${who('CB0001').id})`), /data-act="moveCb" data-args="\[\d+\]"/);
  app.close();
});
