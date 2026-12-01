// Kiểm thử Worker (B2 + KV + mã mời) với kho giả lập. node test-worker.mjs <worker/index.js>
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
const worker = (await import((process.argv[2] ? pathToFileURL(process.argv[2]).href : new URL('../worker/index.js', import.meta.url).href))).default;

export class FakeKV {
  m = new Map();
  async get(k, type) { if (!this.m.has(k)) return null; const v = this.m.get(k).v; return type === 'json' ? JSON.parse(v) : v; }
  async getWithMetadata(k) { const o = this.m.get(k); return { value: o ? o.v : null, metadata: o ? o.md : null }; }
  async put(k, v, opt) { this.m.set(k, { v, md: opt?.metadata ?? null }); }
  async delete(k) { this.m.delete(k); }
  async list({ prefix }) { return { keys: [...this.m].filter(([k]) => k.startsWith(prefix)).map(([name, o]) => ({ name, metadata: o.md })), list_complete: true }; }
}
export class FakeB2 {   // trả lời giống S3: Range → 206, không có → 404
  m = new Map();
  async get(key, h = {}) {
    const o = this.m.get(key); if (!o) return new Response('no', { status: 404 });
    const etag = '"' + o.body.length + '"';
    if (h['if-none-match'] === etag) return new Response(null, { status: 304, headers: { etag } });
    const r = /^bytes=(\d*)-(\d*)$/.exec(h.range || '');
    if (r) {
      const size = o.body.length; let s, e;
      if (r[1] === '') { s = size - +r[2]; e = size - 1; } else { s = +r[1]; e = r[2] === '' ? size - 1 : Math.min(+r[2], size - 1); }
      if (s >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
      return new Response(o.body.slice(s, e + 1), { status: 206, headers: { 'content-type': o.type, 'content-range': `bytes ${s}-${e}/${size}`, 'content-length': String(e - s + 1), etag } });
    }
    return new Response(o.body, { headers: { 'content-type': o.type, 'content-length': String(o.body.length), etag } });
  }
  async put(key, body, size, type) { const b = new Uint8Array(await new Response(body).arrayBuffer()); if (b.length !== size) throw new Error('size'); this.m.set(key, { body: b, type }); }
  async del(key) { this.m.delete(key); }
}

const sha = s => createHash('sha256').update(s).digest('hex');
const KEY_OWNER = 'chu-thu-vien-abcdef1234567890', KEY_FRIEND = 'ban-be-0987654321fedcba';
const env = { INDEX: new FakeKV(), TEST_STORE: new FakeB2(), ASSETS: { fetch: () => new Response('asset') },
              ACCESS_KEYS: JSON.stringify({ [sha(KEY_OWNER)]: { name: 'Đạt', owner: true }, [sha(KEY_FRIEND)]: { name: 'Minh' } }) };
const B = 'https://nhac.test';
const call = (method, path, body, headers = {}) => worker.fetch(new Request(B + path, { method, body, headers }), env);
const as = key => ({ cookie: 'nhac_key=' + encodeURIComponent(key) });

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log((cond ? 'OK  ' : 'FAIL') + ' ' + name + (extra !== '' ? ' → ' + extra : '')); };

const id = '11111111-2222-3333-4444-555555555555';
const audio = new Uint8Array(1000).map((_, i) => i % 256);
const meta = { title: 'Nàng Thơ', artist: 'Hoàng Dũng', album: '25', duration: 254.4, cover: true, coverSize: 50 };
const hdr = (key, extra = {}) => ({ ...as(key), 'content-type': 'audio/mpeg', 'content-length': '1000', 'x-meta': encodeURIComponent(JSON.stringify(meta)), ...extra });

check('Chưa đăng nhập bị từ chối', (await call('GET', '/api/library')).status === 401);
check('Mã sai bị từ chối', (await call('GET', '/api/me', null, as('sai-ma-0000000000000000'))).status === 401);
let r = await call('POST', '/api/login', JSON.stringify({ key: 'sai-ma-0000000000000000' }), { 'content-type': 'application/json' });
check('Đăng nhập mã sai → 401', r.status === 401);
r = await call('POST', '/api/login', JSON.stringify({ key: KEY_FRIEND }), { 'content-type': 'application/json' });
const sc = r.headers.get('set-cookie') || '';
check('Đăng nhập đúng → đặt cookie an toàn', r.status === 200 && sc.includes('HttpOnly') && sc.includes('Secure') && sc.includes('SameSite=Strict'), sc.slice(0, 40));
check('Trang app vẫn mở khi chưa đăng nhập', (await (await call('GET', '/')).text()) === 'asset');
check('Chặn yêu cầu ghi từ trang khác', (await call('PUT', '/api/songs/' + id, audio, hdr(KEY_OWNER, { origin: 'https://evil.example' }))).status === 403);
let j = await (await call('GET', '/api/me', null, as(KEY_FRIEND))).json();
check('/api/me trả tên', j.name === 'Minh' && !j.owner);

r = await call('PUT', '/api/songs/' + id, audio, hdr(KEY_FRIEND));
j = await r.json();
check('Tải bài lên', r.status === 200 && j.item?.title === 'Nàng Thơ' && j.item.by === 'Minh', r.status);
check('Tải trùng bị chặn', (await call('PUT', '/api/songs/' + id, audio, hdr(KEY_FRIEND))).status === 409);
check('Chặn file không phải âm thanh', (await call('PUT', '/api/songs/' + id.replace('1', '9'), audio, hdr(KEY_FRIEND, { 'content-type': 'text/html' }))).status === 415);
check('Chặn id lạ', (await call('PUT', '/api/songs/..%2F..%2Fx', audio, hdr(KEY_FRIEND))).status === 404);
r = await call('PUT', '/api/covers/' + id, new Uint8Array(50), { ...as(KEY_FRIEND), 'content-type': 'image/png', 'content-length': '50' });
check('Tải ảnh bìa', r.status === 200);

j = await (await call('GET', '/api/library', null, as(KEY_OWNER))).json();
check('Người khác thấy bài', j.items.length === 1 && j.items[0].artist === 'Hoàng Dũng' && j.items[0].cover && j.items[0].duration === 254);
check('Tính dung lượng cả ảnh bìa', j.totalBytes === 1050, j.totalBytes);

r = await call('GET', '/api/songs/' + id, null, { ...as(KEY_OWNER), range: 'bytes=100-199' });
const part = new Uint8Array(await r.arrayBuffer());
check('Phát theo đoạn (206)', r.status === 206 && r.headers.get('content-range') === 'bytes 100-199/1000' && part.length === 100 && part[0] === 100);
check('Range lạ bị bỏ qua (trả cả bài)', (await call('GET', '/api/songs/' + id, null, { ...as(KEY_OWNER), range: 'bytes=0-1,5-9' })).status === 200);
r = await call('GET', '/api/songs/' + id, null, as(KEY_OWNER));
const etag = r.headers.get('etag');
check('Tải cả bài', r.status === 200 && (await r.arrayBuffer()).byteLength === 1000 && r.headers.get('cache-control').startsWith('private'));
check('Đã có bản lưu → 304', (await call('GET', '/api/songs/' + id, null, { ...as(KEY_OWNER), 'if-none-match': etag })).status === 304);
check('Bài không tồn tại → 404', (await call('GET', '/api/songs/' + id.replace('5', '6'), null, as(KEY_OWNER))).status === 404);

// Quyền xóa
const id2 = '22222222-2222-3333-4444-555555555555';
await call('PUT', '/api/songs/' + id2, audio, hdr(KEY_OWNER));
check('Bạn bè KHÔNG xóa được bài của chủ', (await call('DELETE', '/api/songs/' + id2, null, as(KEY_FRIEND))).status === 403);
check('Người tải lên tự xóa được bài mình', (await call('DELETE', '/api/songs/' + id, null, as(KEY_FRIEND))).status === 200);
check('Xóa cả file nhạc lẫn ảnh bìa', !env.TEST_STORE.m.has('songs/' + id) && !env.TEST_STORE.m.has('covers/' + id));
check('Chủ thư viện xóa được mọi bài', (await call('DELETE', '/api/songs/' + id2, null, as(KEY_OWNER))).status === 200);
j = await (await call('GET', '/api/library', null, as(KEY_OWNER))).json();
check('Thư viện trống sau khi xóa', j.items.length === 0 && j.totalBytes === 0);

// Tên bài rất dài (tiếng Việt) vẫn vừa giới hạn 1 KB metadata của KV
const id3 = '33333333-2222-3333-4444-555555555555';
const long = 'Một bài hát có cái tên dài ơi là dài để thử giới hạn '.repeat(6);
r = await call('PUT', '/api/songs/' + id3, audio, hdr(KEY_OWNER, { 'x-meta': encodeURIComponent(JSON.stringify({ title: long, artist: long, album: long, albumArtist: long })) }));
const md = (await env.INDEX.getWithMetadata('song:' + id3)).metadata;
check('Thông tin dài được rút gọn ≤ 1 KB', r.status === 200 && new TextEncoder().encode(JSON.stringify(md)).length <= 1024, new TextEncoder().encode(JSON.stringify(md)).length);

r = await call('POST', '/api/logout', null, as(KEY_OWNER));
check('Đăng xuất xóa cookie', (r.headers.get('set-cookie') || '').includes('Max-Age=0'));

console.log(`\n${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
