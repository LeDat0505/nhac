// Kiểm thử API lời bài hát với LRCLIB giả lập. node test-lyrics.mjs <worker/index.js>
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { FakeKV, FakeB2 } from './fakes.mjs';
const worker = (await import((process.argv[2] ? pathToFileURL(process.argv[2]).href : new URL('../worker/index.js', import.meta.url).href))).default;

let lrclibCalls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opt) => {
  const u = String(url);
  if (!u.startsWith('https://lrclib.net/')) return realFetch(url, opt);
  lrclibCalls.push({ u, ua: opt?.headers?.['user-agent'] });
  const p = new URL(u);
  const t = p.searchParams.get('track_name');
  if (p.pathname.endsWith('/get')) {
    if (t === 'Nàng Thơ') return Response.json({ trackName: t, duration: 254, syncedLyrics: '[00:01.00]dong mot\n[00:05.50]dong hai', plainLyrics: 'dong mot\ndong hai' });
    return Response.json({ message: 'not found' }, { status: 404 });
  }
  if (t === 'Lạ Lùng') return Response.json([
    { duration: 300, syncedLyrics: '[00:00.00]ban khac', plainLyrics: 'x' },
    { duration: 181, syncedLyrics: null, plainLyrics: 'loi thuong dung ban' },
  ]);
  if (t === 'Xa Lắc') return Response.json([{ duration: 400, plainLyrics: 'qua xa' }]);
  return Response.json([]);
};

const sha = s => createHash('sha256').update(s).digest('hex');
const OWNER = 'chu-0000000000000000000', FRIEND = 'ban-1111111111111111111';
const env = { INDEX: new FakeKV(), TEST_STORE: new FakeB2(), ASSETS: { fetch: () => new Response('') },
              ACCESS_KEYS: JSON.stringify({ [sha(OWNER)]: { name: 'Đạt', owner: true }, [sha(FRIEND)]: { name: 'Minh' } }) };
const call = (m, p, body, h = {}) => worker.fetch(new Request('https://t.dev' + p, { method: m, body, headers: h }), env);
const as = k => ({ cookie: 'nhac_key=' + k });
let pass = 0, fail = 0;
const check = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'OK  ' : 'FAIL') + ' ' + n + (x !== '' ? ' → ' + x : '')); };

const ids = ['a', 'b', 'c', 'd'].map(c => c.repeat(8) + '-1111-2222-3333-444444444444');
const songs = [['Nàng Thơ', 'Hoàng Dũng', 254], ['Lạ Lùng', 'Vũ.', 181], ['Xa Lắc', 'Ai Đó', 200], ['Không Có', 'Ai', 100]];
for (const [i, [title, artist, duration]] of songs.entries())
  await call('PUT', '/api/songs/' + ids[i], new Uint8Array(10), { ...as(FRIEND), 'content-type': 'audio/mpeg', 'content-length': '10',
    'x-meta': encodeURIComponent(JSON.stringify({ title, artist, duration })) });

let j = await (await call('GET', '/api/lyrics/' + ids[0], null, as(OWNER))).json();
check('Tìm thấy lời chạy theo nhạc (get)', j.synced && j.lrc.startsWith('[00:01.00]') && j.src === 'lrclib');
check('Gửi User-Agent riêng cho LRCLIB', lrclibCalls[0]?.ua?.startsWith('nhac-app'));
const before = lrclibCalls.length;
j = await (await call('GET', '/api/lyrics/' + ids[0], null, as(FRIEND))).json();
check('Lần sau lấy từ bộ nhớ chung, không gọi LRCLIB', lrclibCalls.length === before && j.synced);
j = await (await call('GET', '/api/lyrics/' + ids[1], null, as(OWNER))).json();
check('Chọn đúng phiên bản theo thời lượng (search)', j.lrc === 'loi thuong dung ban' && !j.synced);
j = await (await call('GET', '/api/lyrics/' + ids[2], null, as(OWNER))).json();
check('Lệch thời lượng quá 5 giây → không nhận bừa', j.none === true);
j = await (await call('GET', '/api/lyrics/' + ids[3], null, as(OWNER))).json();
check('Không có lời → ghi nhớ "chưa có"', j.none === true);
check('Chưa đăng nhập không xem được lời', (await call('GET', '/api/lyrics/' + ids[0])).status === 401);

let r = await call('PUT', '/api/lyrics/' + ids[3], JSON.stringify({ lrc: '[00:02.00]tu nhap' }), { ...as(OWNER), 'content-type': 'application/json' });
j = await r.json();
check('Chủ thư viện tự nhập lời', r.status === 200 && j.synced && j.src === 'user');
r = await call('PUT', '/api/lyrics/' + ids[3], JSON.stringify({ lrc: 'sua bay' }), { ...as('ban-sai-000000000000000'), 'content-type': 'application/json' });
check('Mã sai không sửa được lời', r.status === 401);
// bài của Minh: Minh sửa được, người khác (không phải chủ) thì không
const id5 = 'eeeeeeee-1111-2222-3333-444444444444';
await call('PUT', '/api/songs/' + id5, new Uint8Array(10), { ...as(OWNER), 'content-type': 'audio/mpeg', 'content-length': '10', 'x-meta': encodeURIComponent('{"title":"Cua Chu"}') });
r = await call('PUT', '/api/lyrics/' + id5, JSON.stringify({ lrc: 'x' }), { ...as(FRIEND), 'content-type': 'application/json' });
check('Bạn bè không sửa được lời bài của người khác', r.status === 403);
r = await call('PUT', '/api/lyrics/' + ids[0], JSON.stringify({ lrc: '[00:00.10]tu file', src: 'file' }), { ...as(FRIEND), 'content-type': 'application/json' });
check('Người tải lên gửi lời có sẵn trong file', r.status === 200 && (await r.json()).src === 'file');
r = await call('PUT', '/api/lyrics/' + ids[0], JSON.stringify({ lrc: 'x'.repeat(70000) }), { ...as(FRIEND), 'content-type': 'application/json' });
check('Lời quá dài bị chặn', r.status === 413);
await call('DELETE', '/api/songs/' + ids[0], null, as(OWNER));
check('Xóa bài thì xóa luôn lời', (await env.INDEX.get('lyr:' + ids[0])) === null);

console.log(`\n${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
