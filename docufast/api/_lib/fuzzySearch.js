// Forgiving search for services: "passports", "pasport", "aadhar", "certif" all find the right service.
// Each typed word matches a word in the service when it is the same word, a plural/singular of it,
// the start of it (3+ letters), or one or two letters off (by word length).
// Shared by the app and the WhatsApp/Instagram bots (api/_lib/fuzzySearch.js is a copy).

const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
export const words = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

// Plural -> singular, so "passports", "certificates", "licences", "properties" meet their service.
export function stem(w) {
  if (w.length > 4 && w.endsWith("ies")) return w.slice(0, -3) + "y";
  if (w.length > 4 && /(ches|shes|sses|xes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

// Letters changed, added, dropped or swapped (Damerau–Levenshtein), stopping early past `max`.
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  const prev2 = new Array(b.length + 1).fill(0);
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    for (let j = 0; j <= b.length; j++) prev2[j] = prev[j];
    prev = cur;
  }
  return prev[b.length];
}

const allowed = (len) => (len <= 3 ? 0 : len <= 6 ? 1 : 2);

/** How well one typed word matches one word of the text: 0 (no) … 4 (exact). */
export function wordScore(q, t) {
  if (q === t) return 4;
  const qs = stem(q), ts = stem(t);
  if (qs === ts) return 3.8;
  if (q.length >= 3 && (t.startsWith(q) || t.startsWith(qs))) return 3.5;            // "certif" -> certificate
  if (t.length >= 4 && q.length > t.length && qs.startsWith(t)) return 3;           // "passportss"
  const max = allowed(Math.min(qs.length, ts.length));
  if (max && editDistance(qs, ts, max) <= max) return 3 - editDistance(qs, ts, max) * 0.5; // "pasport", "aadhar"
  // Letters left out while typing fast: "pasprt" -> passport.
  if (q.length >= 4 && q.length >= t.length * 0.7 && q[0] === t[0]) {
    let i = 0; for (const c of t) if (c === q[i]) i++;
    if (i === q.length) return 2;
  }
  // A typo in the part typed so far: "certifcat" -> certificate.
  if (q.length >= 5 && t.length > q.length) {
    const d = editDistance(qs, ts.slice(0, qs.length), allowed(qs.length));
    if (d <= allowed(qs.length)) return 2.2 - d * 0.3;
  }
  return 0;
}

/**
 * Rank items for a typed query.
 * fields(item) -> [[text, weight], ...] (weight 1 = normal, bigger for the name).
 * Returns { items, fuzzy } — fuzzy is true when nothing matched every word and the closest ones are shown.
 */
export function fuzzyFilter(list, query, fields) {
  const qw = words(query);
  if (!qw.length) return { items: list, fuzzy: false };
  const scored = [];
  for (const item of list) {
    // Each text word, plus two words written together ("pancard", "birthcertificate").
    const parts = fields(item).map(([text, w]) => { const tw = words(text); return [[...tw, ...tw.slice(1).map((x, i) => tw[i] + x)], w || 1]; });
    let total = 0, hit = 0;
    for (const q of qw) {
      let best = 0;
      for (const [tw, w] of parts) for (const t of tw) { const s = wordScore(q, t) * w; if (s > best) best = s; }
      if (best > 0) hit++;
      total += best;
    }
    if (hit) scored.push({ item, total, all: hit === qw.length });
  }
  const full = scored.filter((s) => s.all);
  const use = full.length ? full : scored.filter((s) => s.total >= 2.5);
  use.sort((a, b) => b.total - a.total);
  return { items: use.map((s) => s.item), fuzzy: !full.length && use.length > 0 };
}

/** What a service is searched by: the name counts most, the description least. */
export const serviceFields = (s) => [[s.name, 2], [s.name_te, 2], [s.category, 1.2], [s.short_description, 0.6], [s.short_description_te, 0.6]];
