'use strict';
// Máy chủ HTTP: phục vụ tệp tĩnh trong public/ và chuyển POST /api/<tên> sang hàm API.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"
};
/** Chỉ phục vụ các loại tệp này. */
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function send(res, code, body, type, extra) {
  res.writeHead(code, Object.assign({ 'Content-Type': type || 'application/json; charset=utf-8' }, HEADERS, extra));
  res.end(body);
}
const notFound = (res) => send(res, 404, '{"ok":false,"error":"Không tìm thấy."}');

function clientIp(req, trustProxy) {
  const peer = req.socket.remoteAddress || '?';
  const loop = peer === '127.0.0.1' || peer === '::1' || peer === '::ffff:127.0.0.1';
  const real = req.headers['x-real-ip'];
  return trustProxy && loop && typeof real === 'string' && real.trim() ? real.trim().slice(0, 64) : peer;
}

/** Tệp tĩnh: không cho ra ngoài thư mục public/, không phục vụ tệp ẩn hay loại tệp lạ. */
function serveStatic(res, root, url) {
  let rel;
  try { rel = decodeURIComponent(url === '/' ? '/index.html' : url); } catch (e) { return notFound(res); }
  const file = path.join(root, rel);
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type || !file.startsWith(root + path.sep) || /[\\/]\./.test(rel)) return notFound(res);
  let body;
  try { body = fs.readFileSync(file); } catch (e) { return notFound(res); }
  // thư viện bên thứ ba ít đổi: cho trình duyệt giữ 1 ngày; mã của ứng dụng luôn tải mới
  send(res, 200, body, type, rel.startsWith('/vendor/') ? { 'Cache-Control': 'public, max-age=86400' } : undefined);
}

/**
 * @param {{CFG: object, API: object, runApi: (fn: string, args: any[], ctx: {ip: string}) => object}} app
 */
function createHttpServer({ CFG, API, runApi }) {
  const root = path.resolve(CFG.PUBLIC_DIR);
  return http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];
    if (req.method === 'GET' && url === '/healthz') return send(res, 200, '{"ok":true}');
    if (req.method === 'GET') return serveStatic(res, root, url);
    const m = req.method === 'POST' && url.match(/^\/api\/(\w+)$/);
    if (!m || !Object.prototype.hasOwnProperty.call(API, m[1])) return notFound(res);
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > CFG.MAX_BODY) { res.writeHead(413).end(); req.destroy(); } else chunks.push(c);
    });
    req.on('end', () => {
      let args;
      try {
        args = JSON.parse(Buffer.concat(chunks).toString('utf8') || '[]');
        if (!Array.isArray(args)) throw new Error('not array');
      } catch (e) {
        return send(res, 400, '{"ok":false,"error":"Yêu cầu không hợp lệ."}');
      }
      send(res, 200, JSON.stringify(runApi(m[1], args, { ip: clientIp(req, CFG.TRUST_PROXY) })));
    });
  });
}

module.exports = { createHttpServer };
