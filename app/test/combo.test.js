'use strict';
// Ô chọn có tìm kiếm (public/js/combo.js) chạy trên DOM giả tối thiểu: gắn khi > 10 lựa chọn, lọc không dấu, chọn bằng bàn phím.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const assert = require('node:assert/strict');
const { test } = require('node:test');

function el(tag, props = {}) {
  const e = { tagName: tag.toUpperCase(), nodeType: 1, children: [], dataset: {}, attrs: {}, listeners: {}, hidden: false, disabled: false, value: '', innerHTML: '',
    classList: { set: new Set(), toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); }, contains(c) { return this.set.has(c); } },
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); }, dispatchEvent(ev) { (this.listeners[ev.type] || []).forEach((f) => f(ev)); return true; },
    append(...n) { this.children.push(...n); }, after(n) { this.next = n; }, querySelector: () => null, querySelectorAll: () => [], ...props };
  return e;
}
function select(groups) {
  const s = el('select', { id: 'g_cb' });
  for (const [label, opts] of groups) {
    const mk = ([v, t, kw]) => el('option', { value: v, textContent: t, disabled: false, dataset: kw ? { s: kw } : {} });
    if (label) s.children.push(el('optgroup', { label, children: opts.map(mk) })); else s.children.push(...opts.map(mk));
  }
  Object.defineProperty(s, 'options', { get() { return s.children.flatMap((n) => (n.tagName === 'OPTGROUP' ? n.children : [n])); } });
  Object.defineProperty(s, 'selectedIndex', { get() { return s.options.findIndex((o) => o.value === s.value); } });
  return s;
}

function load() {
  let focused = null;
  const document = { createElement: (t) => el(t), querySelector: () => null, get activeElement() { return focused; } };
  const sb = { document, Event: function (type) { this.type = type; }, MutationObserver: function () { this.observe = () => {}; } };
  vm.createContext(sb);
  const PUB = path.join(__dirname, '..', 'public', 'js');
  vm.runInContext(['core.js', 'combo.js'].map((f) => fs.readFileSync(path.join(PUB, f), 'utf8')).join('\n;\n') + '\n;globalThis.__=(x)=>eval(x);', sb);
  return sb;
}
const key = (inp, k) => inp.dispatchEvent({ type: 'keydown', key: k, preventDefault() {}, stopPropagation() {} });
const opts = (list) => [...list.innerHTML.matchAll(/<span>([^<]*)<\/span>/g)].map((m) => m[1]);

test('ô chọn ≤ 10 lựa chọn giữ nguyên, > 10 lựa chọn có ô tìm', () => {
  const sb = load();
  const few = select([['', [['', '— Chọn —'], ...Array.from({ length: 10 }, (_, i) => [String(i + 1), 'Mục ' + (i + 1)])]]]);
  sb.__('comboAttach')(few);
  assert.equal(few.next.hidden, true); assert.ok(!few.classList.contains('combo-src'));
  const many = select([['', [['', '— Chọn —'], ...Array.from({ length: 11 }, (_, i) => [String(i + 1), 'Mục ' + (i + 1)])]]]);
  sb.__('comboAttach')(many);
  assert.equal(many.next.hidden, false); assert.ok(many.classList.contains('combo-src'));
});

test('tìm cán bộ theo tên không dấu, mã, nơi công tác, chức danh; chọn bằng bàn phím phát sự kiện change', () => {
  const sb = load();
  const people = Array.from({ length: 12 }, (_, i) => [String(i + 1), `Cán bộ ${i + 1} (CB${String(i + 1).padStart(4, '0')}) – Đội ${i % 3}`, '']);
  people[4] = ['5', 'Nguyễn Văn Hùng (CB0005) – Đội 1', 'Nguyễn Văn Hùng CB0005 Đội 1 Đội trưởng Đội 1 Phó Trưởng phòng Phòng Hành chính'];
  const s = select([['', [['', '— Chọn cán bộ —']]], ['Phòng Hành chính', people]]);
  sb.__('comboAttach')(s);
  const [inp, list] = s.next.children;
  const changes = []; s.addEventListener('change', () => changes.push(s.value));
  inp.dispatchEvent({ type: 'focus' });
  assert.equal(list.hidden, false); assert.equal(opts(list).length, 13, 'đủ 12 người và dòng để trống'); assert.match(list.innerHTML, /class="grp">Phòng Hành chính/);
  for (const q of ['nguyen hung', 'cb0005', 'pho truong phong', 'HÙNG đội trưởng']) {
    inp.value = q; inp.dispatchEvent({ type: 'input' });
    assert.deepEqual(opts(list), ['Nguyễn Văn Hùng (CB0005) – Đội 1'], q);
  }
  inp.value = 'khong ai'; inp.dispatchEvent({ type: 'input' }); assert.match(list.innerHTML, /Không tìm thấy/);
  inp.value = 'cb001'; inp.dispatchEvent({ type: 'input' }); assert.equal(opts(list).length, 3);
  key(inp, 'ArrowDown'); key(inp, 'Enter');
  assert.equal(s.value, '11'); assert.deepEqual(changes, ['11']); assert.equal(list.hidden, true);
  assert.equal(inp.value, 'Cán bộ 11 (CB0011) – Đội 1');
  inp.dispatchEvent({ type: 'focus' }); key(inp, 'Escape'); assert.equal(list.hidden, true); assert.equal(s.value, '11');
});
