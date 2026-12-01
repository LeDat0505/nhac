// Kiểm thử API Khám phá (máy chủ chỉ trả ca sĩ tương tự từ Deezer). node test-discover.mjs <worker/index.js>
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { FakeKV, FakeB2 } from './fakes.mjs';
const worker = (await import((process.argv[2] ? pathToFileURL(process.argv[2]).href : new URL('../worker/index.js', import.meta.url).href))).default;

const calls = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, opt) => {
  const u = String(url);
  if (!u.startsWith('https://api.deezer.com/')) return realFetch(url, opt);
  calls.push(u);
  const p = new URL(u);
  if (p.pathname === '/search/artist') {
    const q = p.searchParams.get('q');
    if (q === 'Hoàng Dũng') return Response.json({ data: [{ id: 1, name: 'Hoang Dung' }] });
    if (q === 'Ai Đó Lạ') return Response.json({ data: [{ id: 99, name: 'Người Khác Hẳn' }] });
    return Response.json({ data: [] });
  }
  if (p.pathname === '/artist/1/related') return Response.json({ data: [{ id: 2, name: 'Da LAB' }, { id: 3, name: 'Amee' }] });
  return Response.json({ data: [] });
};

const sha = s => createHash('sha256').update(s).digest('hex');
const KEY = 'ban-1111111111111111111';
const env = { INDEX: new FakeKV(), TEST_STORE: new FakeB2(), ASSETS: { fetch: () => new Response('') }, ACCESS_KEYS: JSON.stringify({ [sha(KEY)]: { name: 'Minh' } }) };
const call = (m, p, body, h = {}) => worker.fetch(new Request('https://t.dev' + p, { method: m, body, headers: h }), env);
const as = { cookie: 'nhac_key=' + KEY, 'content-type': 'application/json' };
let pass = 0, fail = 0;
const check = (n, c, x = '') => { c ? pass++ : fail++; console.log((c ? 'OK  ' : 'FAIL') + ' ' + n + (x !== '' ? ' → ' + x : '')); };

check('Phải đăng nhập', (await call('POST', '/api/discover', JSON.stringify({ artists: ['Hoàng Dũng'] }), { 'content-type': 'application/json' })).status === 401);
let r = await call('POST', '/api/discover', JSON.stringify({ artists: ['Hoàng Dũng', 'Ai Đó Lạ', 'Không rõ ca sĩ', 'Hoàng Dũng'] }), as);
let j = await r.json();
const names = (j.artists || []).map(a => a.name);
check('Trả về danh sách ca sĩ', r.status === 200 && names.length > 0, names.join(', '));
check('Có chính ca sĩ bạn thích (own)', j.artists.some(a => a.name === 'Hoàng Dũng' && a.own));
check('Có ca sĩ tương tự + lý do', j.artists.some(a => a.name === 'Da LAB' && a.because === 'Hoàng Dũng' && !a.own));
check('Bỏ ca sĩ không khớp tên', !names.includes('Người Khác Hẳn'));
check('Bỏ "Không rõ ca sĩ" và tên trùng', calls.filter(u => u.includes('search/artist')).length === 2);
check('Máy chủ không gọi phần bài hát của Deezer', !calls.some(u => /\/top|\/search\?|\/track\//.test(u)));
const n = calls.length;
await call('POST', '/api/discover', JSON.stringify({ artists: ['Ai Đó Lạ', 'Hoàng Dũng'] }), as);
check('Lần sau dùng kết quả đã lưu', calls.length === n);
await call('POST', '/api/discover', JSON.stringify({ artists: ['Hoàng Dũng', 'Ai Đó Lạ'], refresh: true }), as);
check('"Làm mới" thì hỏi lại Deezer', calls.length > n);
j = await (await call('POST', '/api/discover', JSON.stringify({ artists: [] }), as)).json();
check('Không có ca sĩ → danh sách rỗng', j.artists.length === 0);
check('Đường nghe thử cũ báo cần tải lại app', (await call('GET', '/api/preview/201', null, as)).status === 410);

console.log(`\n${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
