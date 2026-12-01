// Chạy toàn bộ kiểm thử máy chủ: node tests/run-all.mjs
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dir = fileURLToPath(new URL('.', import.meta.url));
let failed = 0;
for (const f of readdirSync(dir).filter(f => /^test-.*\.mjs$/.test(f)).sort()) {
  const r = spawnSync(process.execPath, [dir + f], { encoding: 'utf8' });
  const last = (r.stdout.trim().split('\n').pop() || '').trim();
  console.log(`${r.status === 0 ? 'OK  ' : 'FAIL'} ${f}: ${last}`);
  if (r.status !== 0) { failed++; console.log(r.stdout.split('\n').filter(l => l.startsWith('FAIL')).join('\n'), r.stderr); }
}
process.exit(failed ? 1 : 0);
