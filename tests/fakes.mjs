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
