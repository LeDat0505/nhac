// Kiểm thử: app gửi link ảnh → máy chủ tải và lưu lên B2. node test-art.mjs <worker/index.js>
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { FakeKV, FakeB2 } from './fakes.mjs';
const mod = await import((process.argv[2] ? pathToFileURL(process.argv[2]).href : new URL('../worker/index.js', import.meta.url).href));
const worker = mod.default, { scoreArt } = mod;

const JPG = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 1, 2, 3, 4]);
const fetched = [];
const realFetch = globalThis.fetch;
const resp = (body, type, url) => { const r = new Response(body, { headers: { 'content-type': type } }); Object.defineProperty(r, 'url', { value: url }); return r; };
globalThis.fetch = async (url, opt) => {
  const u = String(url);
  const h = new URL(u).hostname;
  if (!/mzstatic\.com$|coverartarchive\.org$|archive\.org$|evil\.example$/.test(h)) return realFetch(url, opt);
  fetched.push(u);
  if (u.includes('?final=')) return resp(JPG, 'image/jpeg', 'https://' + new URL(u).searchParams.get('final') + '/x.jpg');
  if (u.includes('/redirect-evil')) return resp(JPG, 'image/jpeg', 'https://evil.example/x.jpg');
  if (u.includes('/html')) return resp('<html>', 'text/html', u);
  if (u.includes('/huge')) return resp(new Uint8Array(4 * 1024 * 1024), 'image/jpeg', u);
  return resp(JPG, 'image/jpeg', u);
};

const sha = s => createHash('sha256').update(s).digest('hex');
const KEY = 'ban-1111111111111111111';
const env = { INDEX: new FakeKV(), TEST_STORE: new FakeB2(), ASSETS: { fetch: () => new Response('') }, ACCESS_KEYS: JSON.stringify({ [sha(KEY)]: { name: 'Minh' } }) };
const call = (m, p, body, h = {}) => worker.fetch(new Request('https://t.dev' + p, { method: m, body, headers: h }), env);
const as = { cookie: 'nhac_key=' + KEY, 'content-type': 'application/json' };
let pass = 0, fail = 0;
const check = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'OK  ' : 'FAIL') + ' ' + n + (x !== '' ? ' → ' + x : '')); };
const put = (id, m) => call('PUT', '/api/songs/' + id, new Uint8Array(10), { ...as, 'content-type': 'audio/mpeg', 'content-length': '10', 'x-meta': encodeURIComponent(JSON.stringify(m)) });
const art = (id, url) => call('POST', '/api/art/' + id, JSON.stringify({ url }), as);

check('Chấm điểm: đúng tên + ca sĩ', scoreArt({ trackName: 'Nàng Thơ', artistName: 'Hoàng Dũng', trackTimeMillis: 254000 }, { title: 'Nang Tho', artist: 'hoang dung', duration: 254 }) > 0);
check('Chấm điểm: sai ca sĩ → loại', scoreArt({ trackName: 'Lạ Lùng', artistName: 'Người Khác' }, { title: 'Lạ Lùng', artist: 'Vũ.' }) === 0);
check('Chấm điểm: không rõ ca sĩ, đúng thời lượng → nhận', scoreArt({ trackName: 'Bài A', artistName: 'X', trackTimeMillis: 100000 }, { title: 'Bài A', artist: 'Không rõ ca sĩ', duration: 101 }) > 0);
check('Chấm điểm: không rõ ca sĩ, lệch thời lượng → loại', scoreArt({ trackName: 'Bài A', artistName: 'X', trackTimeMillis: 100000 }, { title: 'Bài A', artist: 'Không rõ ca sĩ', duration: 160 }) === 0);

const A = 'aaaaaaaa-1111-2222-3333-444444444444', B = 'bbbbbbbb-1111-2222-3333-444444444444', C = 'cccccccc-1111-2222-3333-444444444444', D = 'dddddddd-1111-2222-3333-444444444444';
await put(A, { title: 'Nàng Thơ', artist: 'Hoàng Dũng', duration: 254 });
await put(B, { title: 'Fashion Killa', artist: 'A$AP Rocky', duration: 236 });
await put(C, { title: 'Có Bìa', artist: 'Ai', cover: true, coverSize: 50 });
await put(D, { title: 'Khác', artist: 'Ai' });

check('Phải đăng nhập', (await call('POST', '/api/art/' + A, JSON.stringify({ url: 'https://is1-ssl.mzstatic.com/a.jpg' }), { 'content-type': 'application/json' })).status === 401);
let r = await art(A, 'https://is1-ssl.mzstatic.com/image/thumb/x/600x600bb.jpg'); let j = await r.json();
check('Lưu ảnh từ iTunes', r.status === 200 && j.cover && env.TEST_STORE.m.has('covers/' + A));
const lib = await (await call('GET', '/api/library', null, as)).json();
check('Thư viện báo có bìa + tính dung lượng', lib.items.find(i => i.id === A).coverSize === JPG.length);
r = await art(B, 'https://coverartarchive.org/release/abc/front-500'); j = await r.json();
check('Lưu ảnh từ Cover Art Archive', r.status === 200 && j.cover);
const n = fetched.length;
j = await (await art(C, 'https://is1-ssl.mzstatic.com/z.jpg')).json();
check('Bài đã có bìa → giữ nguyên, không tải', j.cover && fetched.length === n);
await put('99999999-1111-2222-3333-444444444444', { title: 'G', artist: 'H' }); r = await art('99999999-1111-2222-3333-444444444444', 'https://coverartarchive.org/release/abc/front-500?final=dn711102.ca.archive.org'); check('Cho phép máy chủ con của archive.org', r.status === 200, r.status);
await put('ffffffff-1111-2222-3333-444444444444', { title: 'X', artist: 'Y' });
check('Chặn tên miền giả dạng archive.org', (await art('ffffffff-1111-2222-3333-444444444444', 'https://archive.org.evil.example/x.jpg')).status === 400);
check('Chặn nguồn ảnh lạ', (await art(D, 'https://evil.example/x.jpg')).status === 400);
check('Chặn http (không mã hóa)', (await art(D, 'http://is1-ssl.mzstatic.com/x.jpg')).status === 400);
check('Chặn chuyển hướng sang trang lạ', (await art(D, 'https://is1-ssl.mzstatic.com/redirect-evil')).status === 400);
check('Chặn nội dung không phải ảnh', (await art(D, 'https://is1-ssl.mzstatic.com/html')).status === 422);
check('Chặn ảnh quá lớn', (await art(D, 'https://is1-ssl.mzstatic.com/huge')).status === 422);
check('Không có link → báo không có', (await (await art(D, '')).json()).none === true);
check('Bài không tồn tại → 404', (await art('eeeeeeee-1111-2222-3333-444444444444', 'https://is1-ssl.mzstatic.com/a.jpg')).status === 404);

console.log(`\n${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
