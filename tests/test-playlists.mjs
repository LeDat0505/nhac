// Kiểm thử API playlist chung. node test-playlists.mjs <worker/index.js>
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { FakeKV, FakeB2 } from './fakes.mjs';
const worker = (await import((process.argv[2] ? pathToFileURL(process.argv[2]).href : new URL('../worker/index.js', import.meta.url).href))).default;

const sha = s => createHash('sha256').update(s).digest('hex');
const OWNER = 'chu-thu-vien-abcdef1234567890', A = 'ban-a-1111111111111111', B = 'ban-b-2222222222222222';
const env = { INDEX: new FakeKV(), TEST_STORE: new FakeB2(), ASSETS: { fetch: () => new Response('') },
  ACCESS_KEYS: JSON.stringify({ [sha(OWNER)]: { name: 'Đạt', owner: true }, [sha(A)]: { name: 'Minh' }, [sha(B)]: { name: 'Lan' } }) };
const call = (m, p, body, key) => worker.fetch(new Request('https://t.dev/api/' + p, { method: m, body: body && JSON.stringify(body),
  headers: { 'content-type': 'application/json', ...(key ? { cookie: 'nhac_key=' + key } : {}) } }), env);
let pass = 0, fail = 0;
const check = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'OK  ' : 'FAIL') + ' ' + n + (x !== '' ? ' → ' + x : '')); };

const P = 'aaaaaaaa-1111-2222-3333-444444444444', S1 = '11111111-1111-2222-3333-444444444444', S2 = '22222222-1111-2222-3333-444444444444';
check('Phải đăng nhập', (await call('GET', 'playlists')).status === 401);
check('Danh sách trống ban đầu', (await (await call('GET', 'playlists', null, A)).json()).items.length === 0);
let r = await call('PUT', 'playlists/' + P, { name: '  Nhạc   chill ', items: [S1, S2, S1] }, A); let j = await r.json();
check('Tạo playlist', r.status === 200 && j.item.name === 'Nhạc chill' && j.item.by === 'Minh', JSON.stringify(j));
check('Bỏ bài trùng', j.item.items.length === 2);
j = await (await call('GET', 'playlists', null, B)).json();
check('Người khác thấy playlist', j.items.length === 1 && j.items[0].id === P && j.items[0].items[1] === S2);
r = await call('PUT', 'playlists/' + P, { name: 'Nhạc chill', items: [S2] }, B); j = await r.json();
check('Bạn khác sửa được, giữ người tạo', r.status === 200 && j.item.by === 'Minh' && j.item.editedBy === 'Lan' && j.item.items.length === 1);
// Ảnh bìa playlist
const IMG = 'data:image/jpeg;base64,' + 'A'.repeat(4000);
r = await call('PUT', 'playlists/' + P, { name: 'Nhạc chill', items: [S2], cover: IMG }, B); j = await r.json();
check('Đặt ảnh bìa', r.status === 200 && j.item.cover === IMG);
r = await call('PUT', 'playlists/' + P, { name: 'Nhạc chill', items: [S1, S2] }, A); j = await r.json();
check('App bản cũ (không gửi ảnh) vẫn giữ ảnh', r.status === 200 && j.item.cover === IMG && j.item.items.length === 2);
check('Người khác thấy ảnh bìa', (await (await call('GET', 'playlists', null, OWNER)).json()).items[0].cover === IMG);
check('Ảnh không phải data URL → 400', (await call('PUT', 'playlists/' + P, { name: 'x', items: [], cover: 'https://evil.example/a.jpg' }, A)).status === 400);
check('Ảnh quá lớn → 400', (await call('PUT', 'playlists/' + P, { name: 'x', items: [], cover: 'data:image/jpeg;base64,' + 'A'.repeat(300000) }, A)).status === 400);
r = await call('PUT', 'playlists/' + P, { name: 'Nhạc chill', items: [S2], cover: null }, A); j = await r.json();
check('Bỏ ảnh bìa', r.status === 200 && !('cover' in j.item));
check('Thiếu tên → 400', (await call('PUT', 'playlists/' + P, { name: ' ', items: [] }, A)).status === 400);
check('Id bài lạ → 400', (await call('PUT', 'playlists/' + P, { name: 'x', items: ['../x'] }, A)).status === 400);
check('Id playlist lạ → 404', (await call('PUT', 'playlists/abc', { name: 'x', items: [] }, A)).status === 404);
check('Chặn gửi từ trang khác', (await worker.fetch(new Request('https://t.dev/api/playlists/' + P, { method: 'DELETE', headers: { cookie: 'nhac_key=' + A, origin: 'https://evil.example' } }), env)).status === 403);
check('Người không tạo không xóa được', (await call('DELETE', 'playlists/' + P, null, B)).status === 403);
check('Người tạo xóa được', (await call('DELETE', 'playlists/' + P, null, A)).status === 200);
await call('PUT', 'playlists/' + P, { name: 'Lại', items: [] }, B);
check('Chủ thư viện xóa được mọi playlist', (await call('DELETE', 'playlists/' + P, null, OWNER)).status === 200);
check('Đã xóa hết', (await (await call('GET', 'playlists', null, A)).json()).items.length === 0);

console.log(`\n${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
