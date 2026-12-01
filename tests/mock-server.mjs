// Server thử: chạy code Worker thật với KV + B2 giả, phục vụ app ở http://localhost:8787
// node mock-server.mjs <worker/index.js> <thư mục docs>
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { FakeKV, FakeB2 } from './fakes.mjs';

import { fileURLToPath } from 'node:url';
const workerPath = process.argv[2] || fileURLToPath(new URL('../worker/index.js', import.meta.url));
const appDir = process.argv[3] || fileURLToPath(new URL('../docs/', import.meta.url));
const worker = (await import(pathToFileURL(workerPath).href)).default;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const ASSETS = { async fetch(req) {
  let p = decodeURIComponent(new URL(req.url).pathname); if (p.endsWith('/')) p += 'index.html';
  const file = normalize(join(appDir, p));
  if (!file.startsWith(normalize(appDir))) return new Response('no', { status: 403 });
  try { return new Response(await readFile(file), { headers: { 'content-type': TYPES[extname(file)] || 'application/octet-stream' } }); }
  catch { return new Response('not found', { status: 404 }); }
} };
const sha = s => createHash('sha256').update(s).digest('hex');
const env = { INDEX: new FakeKV(), TEST_STORE: new FakeB2(), ASSETS,
              ACCESS_KEYS: JSON.stringify({ [sha('ma-thu-chu-thu-vien-2026')]: { name: 'Đạt', owner: true } }) };

http.createServer(async (req, res) => {
  try {
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const chunks = []; if (hasBody) for await (const c of req) chunks.push(c);
    const request = new Request('http://localhost:8787' + req.url, { method: req.method, headers: req.headers, body: hasBody ? Buffer.concat(chunks) : undefined });
    const r = await worker.fetch(request, env);
    const buf = r.body ? Buffer.from(await r.arrayBuffer()) : null;
    const headers = Object.fromEntries(r.headers);
    if (headers['set-cookie']) headers['set-cookie'] = headers['set-cookie'].replace('; Secure', '');   // http thử nghiệm
    res.writeHead(r.status, headers); res.end(buf);
  } catch (e) { console.error(e); res.writeHead(500); res.end(String(e)); }
}).listen(8787, '127.0.0.1', () => console.log('ready'));
