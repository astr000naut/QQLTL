'use strict';
// Kiểm tra cú pháp mọi tệp JavaScript của dự án (không cần cài thư viện): node scripts/kiem-tra.js
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const DIRS = ['server.js', 'src', 'public/js', 'test', 'scripts'];
const MAX_LINE = 240; // dòng dài hơn mức này bị báo để tách cho dễ đọc
const files = [];
const walk = (p) => {
  if (fs.statSync(p).isDirectory()) for (const f of fs.readdirSync(p)) walk(path.join(p, f));
  else if (p.endsWith('.js')) files.push(p);
};
for (const d of DIRS) if (fs.existsSync(path.join(ROOT, d))) walk(path.join(ROOT, d));

let bad = 0, long = 0;
for (const f of files) {
  const rel = path.relative(ROOT, f);
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); } catch (e) {
    bad++;
    console.error('✗ ' + rel + '\n' + e.stderr.toString());
  }
  const src = fs.readFileSync(f, 'utf8');
  if (!/^'use strict';/.test(src)) { bad++; console.error('✗ ' + rel + ": thiếu 'use strict' ở dòng đầu"); }
  src.split('\n').forEach((l, i) => { if (l.length > MAX_LINE) { long++; if (long <= 20) console.warn('! ' + rel + ':' + (i + 1) + ' dài ' + l.length + ' ký tự'); } });
}
console.log(files.length + ' tệp, ' + bad + ' lỗi, ' + long + ' dòng dài hơn ' + MAX_LINE + ' ký tự (chỉ cảnh báo).');
process.exit(bad ? 1 : 0);
