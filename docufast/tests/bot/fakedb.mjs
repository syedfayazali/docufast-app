// Tiny in-memory stand-in for the Supabase client (only what the bot uses).
let seq = 1;
const like = (v, pat) => new RegExp('^' + String(pat).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$', 'i').test(String(v ?? ''));
const get = (row, col) => col.includes('->>') ? (row[col.split('->>')[0]] || {})[col.split('->>')[1]] : row[col];
export function fakeDb(tables = {}, rpcs = {}) {
  const T = (n) => (tables[n] ||= []);
  const db = {
    tables, log: [],
    rpc: async (name, args) => (rpcs[name] ? rpcs[name](args, db) : { data: null, error: null }),
    storage: { from: () => ({ upload: async () => ({ error: null }), createSignedUrl: async (p, s) => ({ data: { signedUrl: `https://files.test/${p}?for=${s}` }, error: null }) }) },
    from(name) {
      const q = { name, filters: [], op: 'select', ord: [], lim: null, single: null, head: false, values: null };
      const rows = () => {
        let r = T(name).filter((row) => q.filters.every((f) => f(row)));
        for (const [c, asc] of [...q.ord].reverse()) r = [...r].sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1));
        return q.lim ? r.slice(0, q.lim) : r;
      };
      const run = async () => {
        if (q.op === 'insert') {
          const list = [].concat(q.values).map((v) => ({ id: v.id || String(seq++), created_date: new Date().toISOString(), created_at: new Date().toISOString(), ...(name === 'payments' ? { total: 500, service_charge: 500, status: 'Pending' } : {}), ...(name === 'appointments' ? { reference: `APT-TEST-${seq}`, slot_end: v.slot_start } : {}), ...v }));
          if (name === 'wa_seen' && list.some((v) => T(name).some((r) => r.message_id === v.message_id))) return { error: { message: 'dup' } };
          if (name === 'wa_sessions' && list.some((v) => T(name).some((r) => r.phone === v.phone))) return { data: null, error: { message: 'duplicate key' } };
          // Like the database trigger: a check-first service starts as 'Checking' instead of 'Draft'.
          if (name === 'applications') list.forEach((v) => { if (T('services').find((s) => s.id === v.service_id)?.pay_after_review) v.status = 'Checking'; });
          T(name).push(...list);
          db.log.push(['insert', name, list]);
          return q.single ? { data: list[0], error: null } : { data: list, error: null };
        }
        if (q.op === 'update') { const r = rows(); r.forEach((row) => Object.assign(row, q.values)); db.log.push(['update', name, q.values]); return { data: q.single ? r[0] || null : r, error: null }; }
        if (q.op === 'upsert') {
          const key = q.onConflict || (name === 'wa_sessions' ? 'phone' : 'id');
          const v = q.values; const ex = T(name).find((r) => r[key] === v[key]);
          if (ex) Object.assign(ex, v); else T(name).push({ ...v });
          return { data: v, error: null };
        }
        const r = rows();
        if (q.head) return { count: r.length, data: null, error: null };
        if (q.single === 'maybe') return { data: r[0] || null, error: null };
        if (q.single === 'one') return r[0] ? { data: r[0], error: null } : { data: null, error: { message: 'no rows' } };
        return { data: r, error: null };
      };
      const b = {
        select(_c, o) { if (o?.head) q.head = true; return b; },
        insert(v) { q.op = 'insert'; q.values = v; return b; },
        update(v) { q.op = 'update'; q.values = v; return b; },
        upsert(v, o) { q.op = 'upsert'; q.values = v; q.onConflict = o?.onConflict; return b; },
        eq(c, v) { q.filters.push((r) => String(get(r, c)) === String(v)); return b; },
        in(c, v) { q.filters.push((r) => v.map(String).includes(String(get(r, c)))); return b; },
        ilike(c, p) { q.filters.push((r) => like(get(r, c), p)); return b; },
        gt(c, v) { q.filters.push((r) => String(get(r, c)) > String(v)); return b; },
        not(c, op, p) { q.filters.push((r) => !like(get(r, c), p)); return b; },
        or(expr) { const parts = expr.split(',').map((x) => x.split('.ilike.')); q.filters.push((r) => parts.some(([c, p]) => like(get(r, c), p))); return b; },
        order(c, o) { q.ord.push([c, o?.ascending !== false]); return b; },
        limit(n) { q.lim = n; return b; },
        maybeSingle() { q.single = 'maybe'; return run(); },
        single() { q.single = 'one'; return run(); },
        then(res, rej) { return run().then(res, rej); },
      };
      return b;
    },
  };
  return db;
}
