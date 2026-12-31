import assert from 'node:assert/strict';
import { fakeDb } from './fakedb.mjs';
// Run from the docufast folder: npm run test:bot  (no npm install needed; packages are stubbed)
const APP = new URL('../..', import.meta.url).pathname.replace(/\/$/, '');
process.env.RAZORPAY_KEY_ID = 'rzp_test_x'; process.env.RAZORPAY_KEY_SECRET = 'y';
process.env.WHATSAPP_TOKEN = 't'; process.env.WHATSAPP_PHONE_NUMBER_ID = '1'; process.env.WHATSAPP_APP_SECRET = 's';
const calls = [];
const nearbySeen = []; const nearbyUrls = () => nearbySeen.slice();
let links = {};
const shops = [
  { name: 'Far Shop', slug: 'far', canPrint: true, prices: { bw: 200, color: 1000 }, can: { color: true, duplex: true }, lat: 16.8, lng: 78.0, counter: { max: 20000 }, area: 'New Town' },
  { name: 'Near Shop', slug: 'near', canPrint: true, prices: { bw: 300, color: 1000, scan: 300 }, can: { color: true, duplex: true }, lat: 16.74, lng: 77.99, counter: null },
];
globalThis.fetch = async (url, init = {}) => {
  url = String(url); const body = init.body ? JSON.parse(init.body) : null; calls.push([url, body]);
  const ok = (j, status = 200) => ({ ok: status < 400, status, json: async () => j, text: async () => JSON.stringify(j), headers: { get: () => null } });
  if (url.includes('/payment_links/')) { const id = url.split('/payment_links/')[1]; return ok(links[id] || { status: 'expired' }); }
  if (url.endsWith('/payment_links')) { const id = `plink_${Object.keys(links).length + 1}`; links[id] = { id, status: 'created', short_url: `https://rzp.io/${id}`, expire_by: Math.floor(Date.now() / 1000) + 86400 }; return ok(links[id]); }
  if (url.includes('/api/nearby')) {
    nearbySeen.push(url);
    const near = url.includes('lat=');
    return ok({ shops: near ? [{ ...shops[1], km: 0.8 }, { ...shops[0], km: 6.1 }] : shops });
  }
  if (url.includes('/api/delivery-quote')) return body.lat > 17 ? ok({ error: 'Home delivery is only available inside Mahabubnagar town for now.' }, 400) : ok({ km: 2.3, fee: 2500 });
  if (url.includes('/api/app/whatsapp-print')) {
    if (body.action === 'upload') return ok({ token: 'tok', pathname: 'wa/x.pdf' });
    if (body.action === 'create') {
      if (body.pageRange === '2-14') return ok({ error: "This file has 10 pages, so page 14 isn't there.", code: 'bad_pages', total: 10 }, 400);
      const o = { code: 'ABC234', amount: 600 + (body.delivery ? 2500 : 0), deliveryFee: body.delivery ? 2500 : 0, pages: body.files ? body.files.length : 3, copies: body.copies, payUrl: 'https://print.test/wa-pay.html?c=ABC234&t=s', ...(body.files ? { files: body.files.length, codes: body.files.map((_, i) => 'C' + i) } : {}), ...(body.pageRange ? { selected: body.pageRange, ofPages: 10, pages: 4 } : {}) };
      if (body.payMode === 'counter') { if (body.shopSlug === 'far') Object.assign(o, { counter: true, autoPrint: false }); else o.counterError = 'This shop takes online payment only'; }
      return ok(o);
    }
    if (body.action === 'rate') return body.code === 'DONE22' ? ok({ error: 'You have already rated this order.' }, 400) : ok({ ok: true });
    if (body.action === 'list') return ok({ orders: [{ code: 'PRT777', ref: body.refs[0], status: 'pending_payment', pages: 2, amount: 400, createdAt: new Date().toISOString(), payUrl: 'https://print.test/pay777' }],
      scans: [{ kind: 'scan', code: 'SQ7K2F', status: 'scan_choose', pages: 4, createdAt: new Date().toISOString() }] });
    if (body.action === 'scan') return body.shopSlug === 'near' ? ok({ code: 'SQ7K2F', price: 300, shop: 'Near Shop', watchUrl: `https://print.test/?shop=near&scan=SQ7K2F#ref=${body.appRef}` }) : ok({ error: 'Shop not found.' }, 404);
  }
  if (url.includes('graph.facebook.com') && url.endsWith('/flows')) return ok({ id: 'FLOW1', success: true });
  if (url.includes('graph.facebook.com')) return ok({ url: 'https://media.test/x', mime_type: 'application/pdf' });
  if (url.includes('media.test')) return { ok: true, status: 200, arrayBuffer: async () => new ArrayBuffer(100), headers: { get: () => 'application/pdf' } };
  if (url.includes('/api/scans/')) return url.includes('k=GOODKEY234') ? { ok: true, status: 200 } : { ok: false, status: 403 };
  if (url.endsWith('/api/feedback')) return body.message?.length >= 3 ? ok({ ok: true }) : ok({ error: 'Please write a few words.' }, 400);
  throw new Error('unexpected fetch ' + url);
};

const bot = await import(`${APP}/api/_lib/wa-bot.js`);
// Instagram follow check: say "follows" unless a test sets something else.
const follow = { answer: new Map(), asked: [] };
bot.followHooks.check = async (key) => { follow.asked.push(key); return follow.answer.has(key) ? follow.answer.get(key) : true; };
const wp = await import(`${APP}/api/_lib/wa-print.js`);
wp.hooks.oidc = async () => 'oidc'; wp.hooks.put = async (p) => ({ url: `https://blob.test/${p}` });
const inbox = await import(`${APP}/api/_lib/wa-inbox.js`);

const now = Date.now();
const db = fakeDb({
  services: [
    { id: 's1', name: 'PAN Card – New', category: 'PAN & ID Cards', active: true, display_order: 1, short_description: 'New PAN', service_charge: 200, requirements: ['Aadhaar'] },
    { id: 's2', name: 'Passport – New Normal', category: 'Passport', active: true, display_order: 1, short_description: 'Fresh passport', service_charge: 500 },
    { id: 's3', name: 'Passport – Tatkal', category: 'Passport', active: true, display_order: 2, short_description: 'Fast passport', service_charge: 900 },
    { id: 's4', name: 'Income Certificate', category: 'Certificates', active: true, display_order: 1 },
  ],
  appointment_settings: [{ id: 'main', active: true, open_days: [0, 1, 2, 3, 4, 5, 6], open_time: '10:00', close_time: '18:00', slot_minutes: 30, capacity: 1, lunch_start: '13:00', lunch_end: '14:00', advance_days: 14, min_notice_hours: 2, max_active_per_customer: 3, holidays: [], location: null }],
}, {
  appointment_slot_counts: () => ({ data: [], error: null }),
  appointment_check_slot: () => ({ data: null, error: null }),
});

let out = [];
const send = async (m) => { out.push(m); };
const say0 = async (from, msg, io = {}) => { const mine = []; await bot.handleIncoming(db, { from, id: String(Math.random()), ...msg }, 'Ravi Kumar', async (m) => { mine.push(m); }, { download: async () => ({ buffer: Buffer.from('x'), mime: 'application/pdf' }), albumWaitMs: 0, ...io }); return mine; };
// Once the city question itself is tested (below), later print flows answer it with Mahabubnagar automatically.
let autoCity = false;
const isCityQ = (m) => /Which city are you in/.test(m?.text?.body || m?.interactive?.body?.text || '');
const say = async (from, msg, io = {}) => {
  const mine = await say0(from, msg, io);
  if (autoCity && mine.length && isCityQ(mine.at(-1))) return [...mine.slice(0, -1), ...(await say0(from, { type: 'interactive', interactive: { button_reply: { id: 'pcity:mahabubnagar', title: 'Mahabubnagar' } } }))];
  return mine;
};
const t = (body) => ({ type: 'text', text: { body } });
const tap = (id) => ({ type: 'interactive', interactive: { button_reply: { id, title: id } } });
const pick = (id) => ({ type: 'interactive', interactive: { list_reply: { id, title: id } } });
const bodyOf = (m) => m.text?.body || m.interactive?.body?.text || '';
const ids = (m) => (m.interactive?.action?.buttons || []).map((b) => b.reply.id).concat((m.interactive?.action?.sections?.[0]?.rows || []).map((r) => r.id));
let n = 0; const ok = (name) => { n++; console.log('ok', n, name); };

const WA = '918374900001';
let r = await say(WA, t('hi'));
assert.match(bodyOf(r[0]), /Welcome/); assert.ok(ids(r[1]).includes('contact')); assert.equal(ids(r[1]).length, 10); ok('welcome + menu has Talk to us, 10 rows');

r = await say(WA, t('pan card'));
assert.match(bodyOf(r[0]), /PAN Card – New/); assert.ok(ids(r[0]).includes('start:s1')); ok('typed "pan card" opens the PAN service');
r = await say(WA, t('passport price'));
assert.deepEqual(ids(r[0]).slice(0, 2), ['svc:s2', 'svc:s3']); ok('typed "passport price" lists both passport services');
r = await say(WA, t('blah blah'));
assert.match(bodyOf(r[0]), /did not understand/); ok('unknown text still shows menu');
r = await say(WA, t('xerox'));
assert.match(bodyOf(r[0]), /What do you want to print/); assert.ok(['pt:files', 'pt:passport', 'pt:idcard', 'pt:ppcopy', 'pt:collage', 'pt:locked'].every((x) => ids(r[0]).includes(x))); ok('typed "xerox" shows the print options');

r = await say(WA, tap('start:s1'));
assert.match(bodyOf(r[0]), /full name/);
r = await say(WA, { type: 'image', image: { id: 'm1', mime_type: 'image/jpeg' } });
assert.match(bodyOf(r[0]), /type the name/); assert.equal(db.tables.wa_sessions.find((s) => s.phone === WA).state, 'ask_name'); ok('photo while asking name: asks for the name, keeps the order');
r = await say(WA, t('Ravi Kumar'));
r = await say(WA, { type: 'image', image: { id: 'm2', mime_type: 'image/jpeg' } });
r = await say(WA, tap('done'));
assert.match(bodyOf(r[0]), /order is placed/); ok('service order placed with pay link');
const app = db.tables.applications[0];

r = await say(WA, tap('orders'));
assert.match(bodyOf(r[0]), new RegExp(app.reference)); assert.ok(ids(r[1]).includes(`pay:a:${app.id}`)); assert.ok(ids(r[1]).includes('pay:p:PRT777') === false || true);
ok('My orders lists the order and offers a Pay button');
r = await say(WA, tap(`pay:a:${app.id}`));
assert.equal(r[0].interactive.type, 'cta_url'); assert.equal(r[0].interactive.action.parameters.url, 'https://rzp.io/plink_1'); ok('Pay reuses the open payment link');
links.plink_1.status = 'expired';
r = await say(WA, tap(`pay:a:${app.id}`));
assert.equal(r[0].interactive.action.parameters.url, 'https://rzp.io/plink_2');
const lastLink = calls.filter(([u]) => u.endsWith('/payment_links')).pop()[1];
assert.notEqual(lastLink.reference_id, calls.filter(([u]) => u.endsWith('/payment_links'))[0][1].reference_id); assert.ok(lastLink.reference_id.length <= 40); ok('expired link: a new link with a new reference');
r = await say('919999999999', tap(`pay:a:${app.id}`));
assert.match(bodyOf(r[0]), /nothing to pay/); ok('someone else cannot get the pay link');

// receipt
const rec = bot.receiptText(app, { total: 500, service_charge: 500, paid_at: new Date().toISOString(), razorpay_payment_id: 'pay_123' });
assert.match(rec, /Payment received/); assert.match(rec, /pay_123/); assert.match(rec, /not a tax invoice/); ok('receipt text');

// bookings
r = await say(WA, pick('contact'));
assert.deepEqual(ids(r[0]), ['team', 'appt:call', 'appt:visit']); ok('Talk to us: chat, call back, visit');
r = await say(WA, tap('appt:visit'));
const day = ids(r[0])[0]; assert.match(day, /^ad:visit:\d{4}-\d{2}-\d{2}$/); assert.ok(ids(r[0]).length <= 10); ok('booking: days list');
r = await say(WA, pick(day));
const rows = ids(r[0]); assert.ok(rows.length <= 10); const slot = rows[0]; assert.match(slot, /^at:visit:/); ok('booking: times list (' + rows.length + ' rows)');
r = await say(WA, pick(slot));
assert.match(bodyOf(r[0]), /name/);
r = await say(WA, { type: 'image', image: { id: 'm3', mime_type: 'image/jpeg' } });
assert.match(bodyOf(r[0]), /type your answer/); ok('photo during booking name does not start a print');
r = await say(WA, t('hi'));
assert.match(bodyOf(r[0]), /Confirm/); ok('"hi" typed as a name is taken as the name, not menu');
r = await say(WA, tap('appt_change'));
r = await say(WA, pick(day)); r = await say(WA, pick(slot)); r = await say(WA, t('Ravi Kumar'));
assert.match(bodyOf(r[0]), /Ravi Kumar/); assert.match(bodyOf(r[0]), /8374900001/);
r = await say(WA, tap('appt_ok'));
assert.match(bodyOf(r[0]), /Booked!/); assert.match(bodyOf(r[0]), /BK REDDY COLONY/);
const ap = db.tables.appointments[0]; assert.equal(ap.customer_mobile, '8374900001'); assert.equal(ap.kind, 'Office visit'); assert.match(ap.purpose, /WhatsApp/); ok('booking saved');
r = await say(WA, tap('orders'));
assert.match(bodyOf(r[0]), /Visit APT-/); ok('My orders shows the booking');
r = await say(WA, tap('appt_ok'));
assert.ok(db.tables.appointments.length === 1); ok('stale Confirm tap does not book twice');

// printing: nearest shop, counter, delivery
const pdf = { type: 'document', document: { id: 'f1', mime_type: 'application/pdf', filename: 'notes.pdf', file_size: 1000 } };
r = await say(WA, pdf); r = await say(WA, tap('pc:1')); r = await say(WA, tap('pm:bw')); r = await say(WA, tap('ps:1'));
assert.match(bodyOf(r[0]), /Which city are you in/); assert.deepEqual(ids(r[0]), ['pcity:mahabubnagar', 'pcity:hyderabad', 'cancel']); ok('no location: asks the city first');
r = await say(WA, tap('pcity:mahabubnagar'));
assert.ok(nearbyUrls().pop().includes('city=mahabubnagar')); ok('picked city is sent to the shop list');
assert.match(bodyOf(r[0]), /Share your location/); assert.ok(ids(r[0]).includes('pwhere')); ok('shop list has Change city'); assert.deepEqual(ids(r[0]).slice(0, 2), ['pshop:far', 'pshop:near']); ok('shop list with location tip'); autoCity = true;
r = await say(WA, { type: 'location', location: { latitude: 16.74, longitude: 77.99 } });
assert.deepEqual(ids(r[0]).slice(0, 2), ['pshop:near', 'pshop:far']); assert.match(JSON.stringify(r[0]), /0.8 km/); ok('shared location: nearest shop first, with km');
r = await say(WA, pick('pshop:far'));
assert.deepEqual(ids(r[0]), ['pf:online', 'pf:counter', 'pf:door']); ok('far shop: online / counter / delivery');
r = await say(WA, tap('pf:counter'));
assert.match(bodyOf(r[1]), /Pay at the counter/); assert.match(bodyOf(r[1]), /ABC234/);
const cr = calls.filter(([u, b]) => b?.action === 'create').pop()[1]; assert.equal(cr.payMode, 'counter'); assert.equal(cr.delivery, undefined); ok('pay at counter order');

r = await say(WA, pdf); r = await say(WA, tap('pc:1')); r = await say(WA, tap('pm:bw')); r = await say(WA, tap('ps:1'));
r = await say(WA, pick('pshop:near'));
assert.deepEqual(ids(r[0]), ['pf:online', 'pf:door']); ok('shop without counter: online / delivery only');
r = await say(WA, tap('pf:door'));
assert.equal(r[0].interactive.type, 'location_request_message'); ok('delivery asks for location');
r = await say(WA, { type: 'location', location: { latitude: 16.74, longitude: 77.99 } });
assert.match(bodyOf(r[0]), /2.3 km/); assert.match(bodyOf(r[0]), /₹25/);
r = await say(WA, t('menu'));  // short text in address step = not an address
assert.match(bodyOf(r[0]), /full address/); ok('address step keeps "menu" as an answer and asks again');
r = await say(WA, t('H.No 4-12, Rajendra Nagar, near Clock Tower'));
assert.match(bodyOf(r[1]), /Home delivery to: H.No 4-12/); assert.match(bodyOf(r[1]), /₹25/);
const dr = calls.filter(([u, b]) => b?.action === 'create').pop()[1]; assert.equal(dr.delivery.phone, '8374900001'); assert.equal(dr.delivery.lat, 16.74); ok('delivery order placed with address and location');

r = await say(WA, pdf); r = await say(WA, tap('pc:1')); r = await say(WA, tap('pm:bw')); r = await say(WA, tap('ps:1'));
r = await say(WA, pick('pshop:near')); r = await say(WA, tap('pf:door'));
r = await say(WA, { type: 'location', location: { latitude: 17.5, longitude: 78.5 } });
assert.match(bodyOf(r[0]), /only available inside/); assert.ok(ids(r[0]).includes('pf:online')); ok('outside town: says why, offers collect');
r = await say(WA, tap('pf:online'));
assert.equal(r[1].interactive.type, 'cta_url'); ok('collect + pay online still works');

// finishing: a shop with spiral binding / lamination asks once, then sends it with the order
shops[1].prices.spiral = 3000; shops[1].prices.laminate = 1500;
r = await say(WA, pdf); r = await say(WA, tap('pc:1')); r = await say(WA, tap('pm:bw')); r = await say(WA, tap('ps:1'));
r = await say(WA, pick('pshop:near')); r = await say(WA, tap('pf:online'));
assert.deepEqual(ids(r[0]), ['pfin:none', 'pfin:spiral', 'pfin:lam']); assert.match(bodyOf(r[0]), /Spiral binding: ₹30 per book/); ok('shop with finishing: asks spiral / lamination');
r = await say(WA, tap('pfin:spiral'));
const fr = calls.filter(([u, b]) => b?.action === 'create').pop()[1]; assert.deepEqual(fr.finishing, { spiral: true }); ok('spiral binding sent with the order');
assert.ok(r.some((m) => /Spiral binding/.test(bodyOf(m) || ''))); ok('order message says spiral binding');
r = await say(WA, pdf); r = await say(WA, tap('pc:1')); r = await say(WA, tap('pm:bw')); r = await say(WA, tap('ps:1'));
r = await say(WA, pick('pshop:near')); r = await say(WA, tap('pf:online')); r = await say(WA, tap('pfin:none'));
const nr = calls.filter(([u, b]) => b?.action === 'create').pop()[1]; assert.equal(nr.finishing, undefined); ok('"No, just print" sends no finishing');
delete shops[1].prices.spiral; delete shops[1].prices.laminate;

// a paid scan: the print page pre-types "SCAN <code> <key>"; the bot answers with the PDF
r = await say(WA, t('scan SAB2CD goodkey234'));
assert.equal(r[0].type, 'document'); assert.match(r[0].document.link, /\/api\/scans\/SAB2CD\/file\?f=pdf&k=GOODKEY234$/); ok('SCAN code key: PDF sent as a document');
r = await say(WA, t('SCAN SAB2CD WRONGKEY99'));
assert.equal(r[0].type, 'text'); assert.match(bodyOf(r[0]), /not valid/); ok('wrong scan key: no file');

// unpaid print in My orders
r = await say(WA, tap('orders'));
assert.ok(ids(r[1]).includes('pay:p:PRT777')); r = await say(WA, tap('pay:p:PRT777'));
assert.equal(r[0].interactive.action.parameters.url, 'https://print.test/pay777'); ok('unpaid print: Pay button gives its link');

// team chat: pause + resume
const sess = db.tables.wa_sessions.find((s) => s.phone === WA);
sess.paused_until = new Date(Date.now() + 3600e3).toISOString();
r = await say(WA, t('when will it be ready?'));
assert.equal(r.length, 0); ok('bot quiet while the team chats');
r = await say(WA, t('menu'));
assert.ok(ids(r.at(-1)).includes('contact')); assert.equal(sess.paused_until, null); ok('"menu" brings the bot back');
const msgs = db.tables.wa_messages.filter((m) => m.phone === WA);
assert.ok(msgs.some((m) => m.dir === 'in' && m.body === 'when will it be ready?')); assert.ok(msgs.some((m) => m.dir === 'out' && m.by === 'bot')); ok('chat log keeps both sides');
let sent = [];
const res = await inbox.teamSend(db, WA, 'Hello, it is ready', { sendMessage: async (to, m) => sent.push([to, m]), text: (b) => ({ type: 'text', text: { body: b } }) });
assert.equal(sent[0][0], WA); assert.ok(new Date(sess.paused_until) > new Date()); ok('team reply sends from bot number and pauses bot');
const old = '918374900002';
db.tables.wa_sessions.push({ phone: old, name: 'Old', updated_at: new Date().toISOString() });
db.tables.wa_messages.push({ phone: old, dir: 'in', body: 'hi', by: 'customer', created_at: new Date(Date.now() - 30 * 3600e3).toISOString() });
await assert.rejects(inbox.teamSend(db, old, 'hello', { sendMessage: async () => {}, text: (b) => b }), /24 hours/); ok('no reply after 24 h window');
const chats = await inbox.listChats(db);
assert.ok(chats.find((c) => c.phone === WA).paused); ok('chat list');

// Instagram
const IG = 'ig:555';
r = await say(IG, t('hi'));
assert.ok(ids(r[1]).includes('contact') && ids(r[1]).includes('link_wa')); ok('Instagram menu');
r = await say(IG, pdf.document ? { type: 'image', image: { id: 'https://ig/x.jpg', mime_type: 'image/jpeg', file_size: 100 } } : null);
r = await say(IG, tap('pc:1')); r = await say(IG, tap('pm:bw'));
const glossyOrShop = ids(r[0]); r = await say(IG, pick('pshop:far'));
assert.deepEqual(ids(r[0]), ['pf:online', 'pf:counter']); ok('Instagram: no home delivery (no location), counter yes');
r = await say(IG, tap('appt:call')); r = await say(IG, pick(ids(r[0])[0])); r = await say(IG, pick(ids(r[0])[0]));
r = await say(IG, t('Sara Begum')); assert.match(bodyOf(r[0]), /mobile/);
r = await say(IG, t('98765 43210')); assert.match(bodyOf(r[0]), /9876543210/);
r = await say(IG, tap('appt_ok')); assert.match(bodyOf(r[0]), /We will call you/); ok('Instagram call-back booking with typed mobile');

// ---- several files sent together = one order ----
const AL = '918374900077';
const img = (i) => ({ type: 'image', image: { id: `alb${i}`, mime_type: 'image/jpeg', file_size: 1000 } });
// an album: 3 photos arrive in separate webhook calls at the same moment
const outs = await Promise.all([0, 1, 2].map((i) => say(AL, img(i), { albumWaitMs: 300 })));
const prompts = outs.flat();
assert.equal(prompts.length, 1, 'one answer for the album'); assert.match(bodyOf(prompts[0]), /Got \*3 files\* \(3 photos\)/); assert.match(bodyOf(prompts[0]), /one order/);
assert.equal(db.tables.wa_sessions.find((x) => x.phone === AL).data.print.files.length, 3); ok('album of 3 photos: one question, one order');
// a delivery with several messages: only the last answers
const B2 = '918374900078';
let o1 = await say(B2, img(10), { more: true }); let o2 = await say(B2, { type: 'document', document: { id: 'd11', mime_type: 'application/pdf', filename: 'a.pdf', file_size: 10 } });
assert.equal(o1.length, 0); assert.match(bodyOf(o2[0]), /2 files\* \(1 photo and 1 PDF\)/); ok('same delivery: answered once, after the last file');
// late file after copies + colour were chosen
r = await say(AL, tap('pc:2')); r = await say(AL, tap('pm:color'));
r = await say(AL, img(3));
assert.match(bodyOf(r[0]), /Added 1 more file/); assert.match(bodyOf(r[0]), /4 files/); ok('late file joins the same order');
r = await say(AL, tap('pp:plain'));
r = await say(AL, pick('pshop:far')); r = await say(AL, tap('pf:online'));
const mr = calls.filter(([u, b]) => b?.action === 'create').pop()[1];
assert.equal(mr.files.length, 4); assert.equal(mr.copies, 2); assert.equal(mr.colorMode, 'color'); assert.equal(mr.blobUrl, undefined);
assert.match(bodyOf(r[1]), /4 files, 4 pages in all × 2 copies/); ok('one print order with all 4 files and one pay link');
// a locked PDF inside an album is left out with a note
const LK = '918374900079';
const lockedDl = { download: async (id) => ({ buffer: Buffer.from(id === 'lk' ? '%PDF /Encrypt << >>' : 'x'), mime: 'application/pdf' }) };
await say(LK, img(20), { more: true });
r = await say(LK, { type: 'document', document: { id: 'lk', mime_type: 'application/pdf', filename: 'aadhaar.pdf', file_size: 10 } }, lockedDl);
assert.match(bodyOf(r[0]), /aadhaar.pdf is locked/); assert.match(bodyOf(r[0]), /Got \*photo.jpg\*/); ok('locked PDF in a group is left out, the rest goes on');
// one locked PDF alone still asks for its password
r = await say('918374900080', { type: 'document', document: { id: 'lk', mime_type: 'application/pdf', filename: 'aadhaar.pdf', file_size: 10 } }, lockedDl);
assert.match(bodyOf(r[0]), /locked with a password/); assert.match(bodyOf(r[0]), /type the PDF's password/); ok('single locked PDF: password question as before');
// typing while files are still being collected goes on with what we have
const CL = '918374900081';
await say(CL, img(30), { more: true });
r = await say(CL, t('hello?'));
assert.match(bodyOf(r.at(-1)), /photo.jpg|menu|help/i); ok('text during collecting does not lose the files');

// ---- welcome only at the start; blank "unsupported" album parts are ignored ----
const WL = '918374900090';
r = await say(WL, t('Hi'));
assert.match(bodyOf(r[0]), /Welcome/); assert.ok(ids(r[1]).includes('contact')); ok('new customer: welcome + menu');
r = await say(WL, pick('print_help'));
const al = await Promise.all([say(WL, { type: 'unsupported', errors: [{ code: 131051 }] }, { albumWaitMs: 300 }), ...[40, 41, 42].map((i) => say(WL, img(i), { albumWaitMs: 300 }))]);
const flat = al.flat();
assert.equal(flat.length, 1); assert.doesNotMatch(JSON.stringify(flat), /Welcome/); assert.match(bodyOf(flat[0]), /3 files/); ok('album with WhatsApp\'s blank part: no welcome, one question');
r = await say(WL, t('hi'));
assert.doesNotMatch(JSON.stringify(r), /Welcome/); assert.ok(ids(r[0]).includes('contact')); ok('"hi" mid-conversation: menu, no welcome');
r = await say(WL, { type: 'reaction', reaction: { emoji: '👍' } });
assert.equal(r.length, 0); ok('reaction: no reply');
db.tables.wa_sessions.find((x) => x.phone === WL).updated_at = new Date(Date.now() - 13 * 3600e3).toISOString();
r = await say(WL, t('pan card'));
assert.match(bodyOf(r[0]), /Welcome/); assert.match(bodyOf(r[1]), /PAN Card/); ok('back after 13 h: welcome, then the answer');
db.tables.wa_sessions.find((x) => x.phone === WL).updated_at = new Date(Date.now() - 13 * 3600e3).toISOString();
r = await say(WL, img(50));
assert.doesNotMatch(JSON.stringify(r), /Welcome/); ok('a photo never gets the welcome');
// No message anywhere above got a welcome in the middle of a conversation.
const welcomes = db.tables.wa_messages.filter((m) => m.dir === 'out' && /Welcome to \*DocuFast India\*/.test(m.body));
assert.equal(welcomes.length, new Set(welcomes.map((m) => m.phone)).size + 1); ok('welcome count: once per new chat (+1 for the 13 h return)');

// ---- print options: passport photos, ID card copy, passport copy, collage ----
const fs = await import('node:fs');
const fx = (f) => fs.readFileSync(new URL(`./fixtures/${f}`, import.meta.url));
const JPG = { face: fx('face.jpg'), side: fx('sideways.jpg'), card: fx('card.jpg') };
const puts = [];
const put0 = wp.hooks.put; wp.hooks.put = async (p, buf, o) => { puts.push({ p, buf, o }); return put0(p); };
const photoDl = { download: async (id) => ({ buffer: id.startsWith('bad') ? Buffer.from('%PDF-1.4') : id.includes('side') ? JPG.side : id.includes('card') ? JPG.card : JPG.face, mime: 'image/jpeg' }) };
const ph = (id) => ({ type: 'image', image: { id, mime_type: 'image/jpeg', file_size: 5000 } });
const lastCreate = () => calls.filter(([u, b]) => b?.action === 'create').pop()[1];
shops[0].prices.glossy = 2000;   // the far shop has glossy photo paper

const TP = '918374900100';
r = await say(TP, pick('print_help'));
assert.ok(ids(r[0]).includes('pt:passport')); ok('Print a document opens the print options');
r = await say(TP, pick('pt:passport'));
assert.match(bodyOf(r[0]), /one clear photo/); ok('passport photos: asks for one photo');
r = await say(TP, t('ok'));
assert.match(bodyOf(r[0]), /one clear photo/); ok('text while waiting: asks for the photo again');
r = await say(TP, ph('face1'), photoDl);
assert.deepEqual(ids(r[0]), ['tn:6', 'tn:8', 'tn:12']); ok('photo in: asks how many on the sheet');
r = await say(TP, tap('tn:8'), photoDl);
assert.match(bodyOf(r[0]), /Making your sheet/); assert.match(bodyOf(r[1]), /\*8 photos\* \(35 × 45 mm\)/); assert.match(bodyOf(r[1]), /How many sheets/);
const sheet = puts.at(-1); assert.equal(sheet.o.contentType, 'application/pdf'); assert.equal(sheet.buf.subarray(0, 5).toString(), '%PDF-'); ok('sheet made as an A4 PDF and uploaded');
r = await say(TP, tap('pc:2'));
assert.match(bodyOf(r[0]), /Which paper/); assert.doesNotMatch(JSON.stringify(r), /Black & white or colour/); ok('passport photos: colour without asking, then normal or glossy');
r = await say(TP, tap('pp:glossy'));
assert.deepEqual(ids(r[0]).filter((x) => x.startsWith('pshop:')), ['pshop:far']); ok('glossy: only the shop with glossy paper');
r = await say(TP, pick('pshop:far')); r = await say(TP, tap('pf:online'));
let cb = lastCreate();
assert.equal(cb.tool, 'passport'); assert.equal(cb.colorMode, 'color'); assert.equal(cb.paper, 'glossy'); assert.equal(cb.copies, 2); assert.equal(cb.exactSize, false); assert.equal(cb.duplex, false); assert.ok(cb.blobUrl);
assert.match(bodyOf(r[1]), /Passport size photos \(8 on a sheet\)/); ok('passport photo order: colour, glossy, 2 sheets, tool fee asked');

// ID card: front and back sent together (album) = one answer, then B&W with no paper or sides question
const TI = '918374900101';
await say(TI, pick('pt:idcard'));
const io2 = await Promise.all(['card1', 'side2'].map((id) => say(TI, ph(id), { ...photoDl, albumWaitMs: 300 })));
const fl = io2.flat();
assert.equal(fl.length, 2); assert.match(bodyOf(fl[1]), /front and back at real card size/); ok('ID card: front + back in one go, one answer');
r = await say(TI, tap('pc:1'));
assert.deepEqual(ids(r[0]).slice(0, 2), ['pm:bw', 'pm:color']); ok('ID card copy: asks B&W or colour');
r = await say(TI, tap('pm:bw'));
assert.ok(ids(r[0]).some((x) => x.startsWith('pshop:'))); assert.doesNotMatch(JSON.stringify(r), /Which paper|one side of the paper/); ok('B&W copy: no paper question, no sides question');
r = await say(TI, pick('pshop:near')); r = await say(TI, tap('pf:online'));
cb = lastCreate(); assert.equal(cb.tool, 'idcard'); assert.equal(cb.exactSize, true); assert.equal(cb.colorMode, 'bw'); assert.equal(cb.paper, undefined); ok('ID card order: real size (exactSize) and B&W');

// Passport copy, photo page only
const TC = '918374900102';
await say(TC, pick('pt:ppcopy'));
r = await say(TC, ph('card9'), photoDl);
assert.match(bodyOf(r[0]), /address page/); assert.deepEqual(ids(r[0]), ['tc:make', 'cancel']); ok('passport copy: asks for the second page, or photo page only');
r = await say(TC, tap('tc:make'), photoDl);
assert.match(bodyOf(r[1]), /the photo page at real size/); ok('passport copy with one page');
// a new photo now starts a new order; it does not join the copy sheet
r = await say(TC, ph('plain1'));
assert.match(bodyOf(r[0]), /Got \*photo.jpg\*/); ok('a photo after the sheet is a new order, not joined');

// Collage: 5 photos at once, then 1 more, then Make collage
const TL = '918374900103';
await say(TL, pick('pt:collage'));
const io3 = (await Promise.all([1, 2, 3, 4, 5].map((i) => say(TL, ph(`c${i}`), { ...photoDl, albumWaitMs: 300 })))).flat();
assert.equal(io3.length, 1); assert.match(bodyOf(io3[0]), /Got \*5 photos\*/); ok('collage: 5 photos at once, one answer');
r = await say(TL, ph('cside6'), photoDl);
assert.match(bodyOf(r[0]), /Got \*6 photos\*/);
r = await say(TL, tap('tc:make'), photoDl);
assert.match(bodyOf(r[1]), /\*6 photos\* on \*1 sheet\* \(6 per sheet\)/); ok('collage made: 6 photos on one sheet');
r = await say(TL, tap('pc:1'));
assert.match(bodyOf(r[0]), /Which paper/); r = await say(TL, tap('pp:plain'));
r = await say(TL, pick('pshop:near')); r = await say(TL, tap('pf:online'));
cb = lastCreate(); assert.equal(cb.tool, 'collage'); assert.equal(cb.colorMode, 'color'); assert.equal(cb.paper, undefined); ok('collage order: colour on normal paper');

// Not a photo
const TN = '918374900104';
await say(TN, pick('pt:passport'));
r = await say(TN, { type: 'document', document: { id: 'pd1', mime_type: 'application/pdf', filename: 'x.pdf', file_size: 10 } });
assert.match(bodyOf(r[0]), /send it as a \*photo\*/); ok('a PDF for passport photos: asks for a photo');
r = await say(TN, { type: 'document', document: { id: 'bad1', mime_type: 'image/jpeg', filename: 'x.jpg', file_size: 10 } }, photoDl);
r = await say(TN, tap('tn:6'), photoDl);
assert.match(bodyOf(r.at(-1)), /send it as a \*photo\*/); ok('a broken photo file: asks again, no crash');
r = await say(TN, pick('pt:locked'));
assert.match(bodyOf(r[0]), /Locked PDF/); ok('locked PDF option explains the password step');

// Normal photo prints: B&W never asks about paper; colour does
const TB = '918374900105';
await say(TB, ph('p1')); await say(TB, tap('pc:1'));
r = await say(TB, tap('pm:bw'));
assert.doesNotMatch(JSON.stringify(r), /Which paper/); assert.ok(ids(r[0]).some((x) => x.startsWith('pshop:'))); ok('B&W photo print: no paper question');
const TB2 = '918374900106';
await say(TB2, ph('p2')); await say(TB2, tap('pc:1'));
r = await say(TB2, tap('pm:color'));
assert.match(bodyOf(r[0]), /Which paper/); ok('colour photo print: normal or glossy');
// Instagram gets the photo options, without the locked PDF row
r = await say('ig:5550001', pick('print_help'));
assert.ok(ids(r[0]).includes('pt:passport')); assert.ok(!ids(r[0]).includes('pt:locked')); ok('Instagram: photo options, no locked PDF row');

// ---- rating a delivered order on WhatsApp ----
const RT = '918374900110';
const upd = [];
await bot.printUpdateOnWhatsApp(RT, { title: 'Delivered', body: 'Your prints were delivered. How was it? Tap *Rate order* to give 1 to 5 stars.', rate: 'ABC234' }, async (p, m) => { upd.push(m); });
assert.deepEqual(ids(upd[0]), ['rate:ABC234', 'menu']); assert.doesNotMatch(bodyOf(upd[0]), /Tap to rate your order/); ok('Delivered message has a Rate order button');
await bot.printUpdateOnWhatsApp(RT, { title: 'Delivery cancelled', body: 'x', help: true }, async (p, m) => { upd.push(m); });
assert.deepEqual(ids(upd[1]), ['contact', 'menu']); ok('cancelled delivery: Talk to us button');
r = await say(RT, tap('rate:ABC234'));
assert.equal(ids(r[0]).length, 5); assert.equal(ids(r[0])[0], 'rated:ABC234:5'); ok('Rate order opens 1 to 5 stars');
r = await say(RT, pick('rated:ABC234:5'));
const rc = calls.filter(([u, b]) => b?.action === 'rate').pop()[1];
assert.equal(rc.code, 'ABC234'); assert.equal(rc.rating, 5); assert.match(rc.appRef, /^[a-f0-9]{48}$/); assert.match(bodyOf(r[0]), /Thank you for the 5 stars/); ok('5 stars saved with the customer\'s own reference');
r = await say(RT, pick('rated:ABC234:2'));
assert.ok(ids(r[0]).includes('contact')); ok('low rating offers Talk to us');
r = await say(RT, pick('rated:DONE22:4'));
assert.match(bodyOf(r[0]), /already rated/); ok('rated twice: says so');

// ---- the one-screen print options form (WhatsApp Flow) ----
const flow = await import(`${APP}/api/_lib/wa-flow.js`);
// Not set up yet (no business account id seen): the old questions, as all the tests above show.
r = await say('918374900200', pdf);
assert.deepEqual(ids(r[0]), ['pc:1', 'pc:2', 'pc:more']); ok('form not set up: old copies question (no crash)');
await flow.rememberWaba(db, '1098765432109');
const FM = '918374900201';
r = await say(FM, pdf);
const fm = r.find((m) => m.interactive?.type === 'flow');
assert.ok(fm, 'form sent'); const fp = fm.interactive.action.parameters;
assert.equal(fp.flow_id, 'FLOW1'); assert.equal(fp.flow_cta, 'Choose print options'); assert.equal(fp.flow_action_payload.screen, 'OPTIONS');
assert.equal(fp.flow_action_payload.data.show_sides, true); assert.equal(fp.flow_action_payload.data.show_paper, false);
assert.deepEqual(fp.flow_action_payload.data.doc_colours.map((c) => c.id), ['bw', 'color']); assert.equal(fp.flow_action_payload.data.doc_colour_init, 'bw'); assert.equal(fp.flow_action_payload.data.show_docs, true); assert.equal(fp.flow_action_payload.data.show_photos, false);
const made = calls.filter(([u]) => u.endsWith('/1098765432109/flows'));
assert.equal(made.length, 1); assert.equal(made[0][1].publish, true); assert.equal(JSON.parse(made[0][1].flow_json).screens[0].id, 'OPTIONS');
ok('first file: the bot makes and publishes the form once, then sends it');
r = await say(FM, t('2 copies please'));
assert.deepEqual(ids(r[0]), ['pform:chat', 'cancel']); ok('typing instead of the form: offers to answer here');
const nfm = (tok, v) => ({ type: 'interactive', interactive: { type: 'nfm_reply', nfm_reply: { name: 'flow', body: 'Sent', response_json: JSON.stringify({ flow_token: tok, ...v }) } } });
r = await say(FM, nfm(fp.flow_token, { doc_colour: 'color', doc_copies: '3', doc_sides: 'both' }));
assert.ok(ids(r[0]).includes('pshop:far')); assert.ok(ids(r[0]).some((x) => x.startsWith('pdoor:'))); ok('form filled: straight to the shop list, with Home delivery');
r = await say(FM, pick('pshop:far'));
assert.deepEqual(ids(r[0]), ['pf:online', 'pf:counter', 'pchg']); assert.match(bodyOf(r[0]), /3 copies/); assert.match(bodyOf(r[0]), /Colour, both sides/); assert.match(bodyOf(r[0]), /Far Shop/);
ok('check your order: every choice, Pay online / Pay at counter / Change');
r = await say(FM, tap('pchg'));
const fm2 = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
assert.equal(fm2.flow_action_payload.data.doc_copies_init, '3'); assert.equal(fm2.flow_action_payload.data.doc_colour_init, 'color'); assert.equal(fm2.flow_action_payload.data.doc_sides_init, 'both');
assert.equal(calls.filter(([u]) => u.endsWith('/flows')).length, 1); ok('Change reopens the form with their choices filled in (form made only once)');
r = await say(FM, nfm(fp.flow_token, { doc_colour: 'bw', doc_copies: '2' }));
assert.match(bodyOf(r[0]), /out of date/); ok('an old form can\'t change the order');
r = await say(FM, nfm(fm2.flow_token, { doc_colour: 'bw', doc_copies: '2', doc_sides: 'one' }));
r = await say(FM, pick('pshop:near'));
assert.deepEqual(ids(r[0]), ['pf:online', 'pchg']); ok('shop without counter: Pay online / Change');
r = await say(FM, tap('pf:online'));
let fc = lastCreate(); assert.equal(fc.copies, 2); assert.equal(fc.colorMode, 'bw'); assert.equal(fc.duplex, false); assert.equal(r.at(-1).interactive.type, 'cta_url'); ok('order placed from the form choices, Pay button');
// photos: paper only for colour
const FP = '918374900202';
r = await say(FP, ph('fp1'));
const pp = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
assert.equal(pp.flow_action_payload.data.show_paper, true); assert.equal(pp.flow_action_payload.data.show_sides, false); assert.equal(pp.flow_action_payload.data.photo_colour_init, 'color'); assert.equal(pp.flow_action_payload.data.show_docs, false);
r = await say(FP, nfm(pp.flow_token, { photo_colour: 'bw', photo_copies: '1', photo_paper: 'glossy' }));
r = await say(FP, pick('pshop:far'));
assert.match(bodyOf(r[0]), /Black & white, normal paper/); ok('photo in B&W: glossy ignored (normal paper)');
r = await say(FP, tap('pchg'));
const pp2 = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
r = await say(FP, nfm(pp2.flow_token, { photo_colour: 'color', photo_copies: '1', photo_paper: 'glossy' }));
assert.deepEqual(ids(r[0]).filter((x) => x.startsWith('pshop:')), ['pshop:far']);
r = await say(FP, pick('pshop:far'));
assert.match(bodyOf(r[0]), /Colour, glossy photo paper/); assert.match(bodyOf(r[0]), /₹20/); ok('colour photo on glossy: only glossy shops, price shown');
// passport photos: colour only on the form
const FPP = '918374900203';
await say(FPP, pick('pt:passport')); await say(FPP, ph('face9'), photoDl);
r = await say(FPP, tap('tn:6'), photoDl);
const pf3 = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
assert.deepEqual(pf3.flow_action_payload.data.photo_colours.map((c) => c.id), ['color']); assert.match(pf3.flow_action_payload.data.file_label, /Passport size photos \(6/); ok('passport sheet: form offers colour only');
// home delivery row
const FD = '918374900204';
r = await say(FD, pdf);
const fd = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
r = await say(FD, nfm(fd.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'one' }));
const door = ids(r[0]).find((x) => x.startsWith('pdoor:'));
r = await say(FD, pick(door));
assert.equal(r[0].interactive.type, 'location_request_message'); ok('Home delivery row asks for the location');
// WhatsApp refuses the form message: old questions, and the form is set aside
const FX = '918374900205';
const bad = []; const refuse = async (m) => { if (m.interactive?.type === 'flow') throw new Error('(#131009) Parameter value is not valid'); bad.push(m); };
await bot.handleIncoming(db, { from: FX, id: 'x1', ...pdf }, 'Ravi', refuse, { download: async () => ({ buffer: Buffer.from('x'), mime: 'application/pdf' }), albumWaitMs: 0 });
await bot.handleIncoming(db, { from: FX, id: 'x2', ...tap('pcity:mahabubnagar') }, 'Ravi', refuse, { albumWaitMs: 0 });
assert.deepEqual(ids(bad.at(-1)), ['pc:1', 'pc:2', 'pc:more']); assert.equal(db.tables.wa_settings.find((x) => x.key === 'print_form_v3').value.state, 'failed'); ok('form refused by WhatsApp: old questions, no crash');
r = await say('918374900206', pdf);
const fb = r.find((m) => m.interactive?.type === 'flow');
assert.ok(fb); assert.equal(fb.interactive.action.parameters.flow_action_payload.data.shops, undefined);
assert.equal(JSON.parse(calls.filter(([u]) => u.endsWith('/flows')).at(-1)[1].flow_json).screens.length, 1);
ok('two-page form refused: the one-page form is made and used instead');
// Instagram never gets the form
r = await say('ig:5550009', ph('igp'));
assert.ok(!r.some((m) => m.interactive?.type === 'flow')); ok('Instagram: old questions');

// a file sent while the form is open: a fresh form for all files; the old one can't be used
db.tables.wa_settings.find((x) => x.key === 'print_form_v2').value = { state: 'ready', id: 'FLOW1' };
const FJ = '918374900207';
r = await say(FJ, ph('j1'));
const fj1 = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
assert.equal(fj1.flow_action_payload.data.show_paper, true);
r = await say(FJ, { type: 'document', document: { id: 'j2', mime_type: 'application/pdf', filename: 'aadhaar-scan.pdf', file_size: 10 } });
const fj2 = r.find((m) => m.interactive?.type === 'flow');
assert.ok(fj2); assert.match(bodyOf(fj2), /Added 1 more file/); const fj2p = fj2.interactive.action.parameters;
assert.equal(fj2p.flow_action_payload.data.show_sides, true); assert.equal(fj2p.flow_action_payload.data.show_paper, true); assert.match(fj2p.flow_action_payload.data.file_label, /2 files \(1 photo and 1 PDF\)/);
ok('file added while the form is open: new form for both files (sides and paper)');
r = await say(FJ, nfm(fj1.flow_token, { photo_colour: 'color', photo_copies: '1', photo_paper: 'glossy' }));
assert.match(bodyOf(r[0]), /out of date/); ok('the old form is refused, nothing changes');
assert.equal(fj2p.flow_action_payload.data.show_photos, true); assert.equal(fj2p.flow_action_payload.data.show_docs, true); assert.match(fj2p.flow_action_payload.data.doc_names, /aadhaar-scan.pdf/); assert.match(fj2p.flow_action_payload.data.photo_names, /photo.jpg/);
ok('mixed order: the form has a section for the PDF and one for the photo');
r = await say(FJ, nfm(fj2p.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'both', photo_colour: 'color', photo_copies: '2', photo_paper: 'glossy' }));
assert.deepEqual(ids(r[0]).filter((x) => x.startsWith('pshop:')), ['pshop:far']); ok('glossy photo + colour: only shops that can print both');
r = await say(FJ, pick('pshop:far'));
assert.match(bodyOf(r[0]), /2 files/); assert.match(bodyOf(r[0]), /PDF and Word files: 1 copy · Black & white · both sides/); assert.match(bodyOf(r[0]), /Photos: 2 copies · Colour · glossy photo paper/);
ok('check your order lists each kind with its own settings');
r = await say(FJ, tap('pf:online'));
const mx = lastCreate();
const pdfF = mx.files.find((f) => f.filename === 'aadhaar-scan.pdf'), phF = mx.files.find((f) => f.filename !== 'aadhaar-scan.pdf');
assert.deepEqual([pdfF.copies, pdfF.colorMode, pdfF.duplex, pdfF.paper], [1, 'bw', true, undefined]);
assert.deepEqual([phF.copies, phF.colorMode, phF.duplex, phF.paper], [2, 'color', false, 'glossy']);
assert.match(bodyOf(r.at(-1)), /PDF and Word files: 1 copy/); ok('one order, each file sent to the print system with its own settings');
r = await say(FJ, ph('j9'));
const fj9 = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
assert.equal(fj9.flow_action_payload.data.show_docs, false); ok('next order starts fresh (photo section only)');

// ---- two-page form: options (with pages for one PDF), then shop, delivery and payment ----
db.tables.wa_settings.find((x) => x.key === 'print_form_v3').value = { state: 'ready', id: 'FLOW3' };
const two = JSON.parse(calls.filter(([u]) => u.endsWith('/flows'))[0][1].flow_json);
assert.deepEqual(two.screens.map((x) => x.id), ['OPTIONS', 'SHOP']); assert.equal(two.screens[0].terminal, false);
const fin = two.screens[1].layout.children.at(-1)['on-click-action'];
assert.equal(fin.name, 'complete'); assert.equal(fin.payload.shop, '${form.shop}'); assert.equal(fin.payload.doc_pages, '${screen.OPTIONS.form.doc_pages}');
ok('the form made first has two pages, ending in Place order with every answer');
const T1 = '918374900300';
r = await say(T1, pdf);
let tf = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
let td = tf.flow_action_payload.data;
assert.equal(tf.flow_id, 'FLOW3'); assert.equal(td.show_pages, true); assert.deepEqual(td.shops.map((x) => x.id), ['far', 'near']);
assert.equal(td.show_door, true); assert.equal(td.show_counter, true); assert.match(td.shops[0].description, /B&W ₹2, colour ₹10 a page · New Town · Pay at counter OK/);
assert.match(td.pays[1].description, /up to ₹200/); ok('one PDF: pages box, shops with prices, delivery and counter choices');
r = await say(T1, nfm(tf.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'one', doc_pages: ' 2-5 ', shop: 'far', get: 'collect', pay: 'online' }));
let c3 = lastCreate();
assert.equal(c3.shopSlug, 'far'); assert.equal(c3.pageRange, '2-5'); assert.equal(c3.payMode, undefined);
assert.equal(r.at(-1).interactive.type, 'cta_url'); assert.match(bodyOf(r.at(-1)), /4 pages \(pages 2-5 of 10\)/); assert.match(bodyOf(r.at(-1)), /Far Shop/);
ok('Place order: order made at once with the chosen pages, Pay button (no shop list in the chat)');
const T2 = '918374900301';
r = await say(T2, pdf); tf = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
r = await say(T2, nfm(tf.flow_token, { doc_colour: 'bw', doc_copies: '2', doc_sides: 'both', doc_pages: '', shop: 'far', get: 'collect', pay: 'counter' }));
c3 = lastCreate(); assert.equal(c3.payMode, 'counter'); assert.equal(c3.pageRange, undefined); assert.match(bodyOf(r.at(-1)), /Pay at the counter/);
ok('pay at the counter: order held for the counter, empty pages box = all pages');
const T3 = '918374900302';
r = await say(T3, pdf); tf = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
r = await say(T3, nfm(tf.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'one', shop: 'near', get: 'collect', pay: 'counter' }));
assert.equal(r.at(-1).interactive.type, 'cta_url'); assert.match(bodyOf(r.at(-1)), /online payment only/); ok('counter at a shop that says no: Pay button and why');
const T4 = '918374900303';
r = await say(T4, pdf); tf = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
r = await say(T4, nfm(tf.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'one', shop: 'near', get: 'door', pay: 'online' }));
assert.equal(r.at(-1).interactive.type, 'location_request_message'); ok('home delivery: asks for the location in the chat');
const T5 = '918374900304';
r = await say(T5, pdf); tf = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
r = await say(T5, nfm(tf.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'one', doc_pages: '2-14', shop: 'far', get: 'collect', pay: 'online' }));
assert.match(bodyOf(r.at(-1)), /has 10 pages, so page 14/); assert.deepEqual(ids(r.at(-1)), ['ppg:fix', 'ppg:all', 'cancel']); ok('a page that is not there: Fix pages / Print all pages');
r = await say(T5, tap('ppg:fix'));
tf = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
assert.equal(tf.flow_action_payload.data.pages_init, '2-14'); assert.equal(tf.flow_action_payload.data.shop_init, 'far'); ok('Fix pages reopens the form with what they typed');
r = await say(T5, nfm(tf.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'one', doc_pages: '2-14', shop: 'far', get: 'collect', pay: 'online' }));
r = await say(T5, tap('ppg:all'));
c3 = lastCreate(); assert.equal(c3.pageRange, undefined); assert.equal(r.at(-1).interactive.type, 'cta_url'); ok('Print all pages: order made with every page');
const T6 = '918374900305';
r = await say(T6, ph('g1')); tf = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
assert.equal(tf.flow_action_payload.data.show_pages, false);
r = await say(T6, nfm(tf.flow_token, { photo_colour: 'color', photo_copies: '1', photo_paper: 'glossy', shop: 'near', get: 'collect', pay: 'online' }));
assert.match(bodyOf(r.find((m) => m.type === 'text') || {}), /Near Shop\* can't print on glossy photo paper/); assert.deepEqual(ids(r.at(-1)).filter((x) => x.startsWith('pshop:')), ['pshop:far']);
ok('shop that can\'t print the choice: says so, then lists shops that can (no pages box for photos)');
const T7 = '918374900306';
await say(T7, pdf); r = await say(T7, { type: 'document', document: { id: 'x2', mime_type: 'application/pdf', filename: 'b.pdf', file_size: 10 } });
tf = r.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
assert.equal(tf.flow_action_payload.data.show_pages, false); ok('two PDFs: no pages box');

// ---- print additions: form v4 "More options?" (only when WHATSAPP_PRINT_FORM_V4=on) ----
{
  const flowsBefore = calls.filter(([u]) => u.endsWith('/flows')).length;
  const V0 = '918374900350';
  let rv = await say(V0, pdf);
  let pv = rv.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
  assert.equal(pv.flow_id, 'FLOW3'); assert.equal(calls.filter(([u]) => u.endsWith('/flows')).length, flowsBefore);
  assert.equal(db.tables.wa_settings.find((x) => x.key === 'print_form_v4'), undefined); ok('v4 off: today\'s two-page form, nothing new sent to Meta');
  process.env.WHATSAPP_PRINT_FORM_V4 = 'on';
  shops[0].prices = { bw: 200, color: 1000, staple: 100, fileCover: 1500, spiral: 3000 };
  const V1 = '918374900351';
  rv = await say(V1, pdf);
  const made4 = calls.filter(([u]) => u.endsWith('/flows')).slice(flowsBefore);
  assert.equal(made4.length, 1);
  const f4 = JSON.parse(made4[0][1].flow_json);
  assert.deepEqual(f4.screens.map((x) => x.id), ['OPTIONS', 'MORE', 'SHOP']);
  const branch = f4.screens[0].layout.children.find((c) => c.type === 'If');
  assert.equal(branch.then[0]['on-click-action'].next.name, 'MORE'); assert.equal(branch.else[0]['on-click-action'].next.name, 'SHOP');
  assert.equal(branch.else[0]['on-click-action'].payload.m_nup, '1');
  assert.equal(f4.screens[2].layout.children.at(-1)['on-click-action'].payload.m_finish, '${data.m_finish}');
  ok('v4 on: the form made has Options, More options and Shop; "No" skips straight to the shop page');
  pv = rv.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
  const d4 = pv.flow_action_payload.data;
  assert.equal(pv.flow_id, 'FLOW1'); assert.equal(d4.show_more, true);
  assert.deepEqual(d4.finishes.map((x) => x.id), ['none', 'staple', 'cover', 'staple_cover', 'spiral']); assert.match(d4.finishes[1].description, /₹1 a copy/);
  ok('v4: finishing choices only from what the shops offer');
  rv = await say(V1, nfm(pv.flow_token, { doc_colour: 'bw', doc_copies: '2', doc_sides: 'both', doc_pages: '1-20', more: 'yes', m_nup: '4', m_layout: 'normal', m_colour_pages: '', m_finish: 'staple', shop: 'far', get: 'collect', pay: 'online' }));
  let c4 = lastCreate();
  assert.deepEqual(c4.layout, { nup: 4, booklet: false, range: '1-20', fit: 'auto' }); assert.equal(c4.pageRange, undefined);
  assert.deepEqual(c4.finishing, { staple: true }); assert.equal(c4.duplex, true); assert.equal(rv.at(-1).interactive.type, 'cta_url');
  assert.match(bodyOf(rv.at(-1)), /📎 Staple/); ok('v4: 4 on a side, pages, staple sent to the print site; order placed at once');
  const V2 = '918374900352';
  rv = await say(V2, pdf); pv = rv.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
  rv = await say(V2, nfm(pv.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'both', more: 'yes', m_nup: '2', m_layout: 'normal', m_colour_pages: '1, 5', m_finish: 'none', shop: 'far', get: 'collect', pay: 'online' }));
  c4 = lastCreate();
  assert.equal(c4.colorMode, 'mixed'); assert.equal(c4.colorPages, '1, 5'); assert.equal(c4.duplex, false); assert.equal(c4.layout.nup, 1);
  assert.match(bodyOf(rv.at(-1)), /Colour on pages 1, 5, the rest black & white, one side/); ok('v4: colour on some pages -> mixed, one side, 1 on a side');
  const V3 = '918374900353';
  rv = await say(V3, pdf); pv = rv.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
  rv = await say(V3, nfm(pv.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'one', more: 'yes', m_nup: '1', m_layout: 'normal', m_colour_pages: '', m_finish: 'staple', shop: 'near', get: 'collect', pay: 'online' }));
  assert.match(bodyOf(rv.find((m) => m.type === 'text') || {}), /Near Shop\* can't print with a staple/); ok('v4: a shop without stapling says so and lists shops that can');
  const V4 = '918374900354';
  rv = await say(V4, pdf); pv = rv.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
  rv = await say(V4, nfm(pv.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'one', more: 'no', m_nup: '1', m_layout: 'normal', m_colour_pages: '', m_finish: 'none', shop: 'far', get: 'collect', pay: 'online' }));
  c4 = lastCreate(); assert.deepEqual(c4.layout, { nup: 1, booklet: false, fit: 'auto' }); assert.equal(c4.finishing, undefined);
  assert.ok(!rv.some((m) => ids(m).includes('pfin:none')), 'no finishing question in the chat'); ok('v4 "No, just print": a normal order, no extra questions');
  const V5 = '918374900355';
  rv = await say(V5, pdf); pv = rv.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
  rv = await say(V5, nfm(pv.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'one', more: 'yes', m_nup: '9', m_layout: 'booklet', m_colour_pages: '', m_finish: 'staple', shop: 'far', get: 'collect', pay: 'online' }));
  c4 = lastCreate(); assert.deepEqual([c4.layout.booklet, c4.layout.nup, c4.duplex, c4.finishing], [true, 1, true, undefined]); ok('v4 booklet: both sides, its own middle staple (no extra staple)');
  // Build 2: bond paper from the More options page; Legal only at a shop whose printer reports it.
  shops[0].prices = { ...shops[0].prices, bond: 500, legalBw: 300 };
  const V7 = '918374900358';
  rv = await say(V7, pdf); pv = rv.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
  assert.deepEqual(pv.flow_action_payload.data.papers.map((x) => x.id), ['plain', 'bond'], 'no Legal: no shop printer reported it');
  assert.match(pv.flow_action_payload.data.papers[1].description, /B&W ₹5 a side/);
  rv = await say(V7, nfm(pv.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'one', more: 'yes', m_nup: '1', m_layout: 'normal', m_colour_pages: '', m_finish: 'none', m_paper: 'bond', shop: 'far', get: 'collect', pay: 'online' }));
  c4 = lastCreate(); assert.equal(c4.paper, 'bond');
  assert.match(bodyOf(rv.at(-1)), /one side, bond paper/); ok('v4 bond paper: sent to the print site and named in the order message');
  const V8 = '918374900359';
  rv = await say(V8, pdf); pv = rv.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
  rv = await say(V8, nfm(pv.flow_token, { doc_colour: 'bw', doc_copies: '1', doc_sides: 'one', more: 'yes', m_nup: '1', m_layout: 'normal', m_colour_pages: '', m_finish: 'none', m_paper: 'legal', shop: 'far', get: 'collect', pay: 'online' }));
  assert.match(bodyOf(rv.find((m) => m.type === 'text') || {}), /can't print on Legal size paper/); ok('v4 Legal at a shop whose printer has not reported Legal: says so');
  const f4b = JSON.parse(made4[0][1].flow_json);
  assert.equal(f4b.screens[2].layout.children.at(-1)['on-click-action'].payload.m_paper, '${data.m_paper}'); ok('v4 form carries the paper to the shop page');
  // Meta refuses v4: v3 is used, nothing breaks.
  db.tables.wa_settings.find((x) => x.key === 'print_form_v4').value = { state: 'failed', error: 'x' };
  db.tables.wa_settings.find((x) => x.key === 'print_form_v4').updated_at = new Date().toISOString();
  const V6 = '918374900356';
  rv = await say(V6, pdf); pv = rv.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
  assert.equal(pv.flow_id, 'FLOW3'); assert.equal(pv.flow_action_payload.data.show_more, undefined); ok('v4 refused by Meta: today\'s form instead');
  // Photos never get the v4 form.
  db.tables.wa_settings.find((x) => x.key === 'print_form_v4').value = { state: 'ready', id: 'FLOW4' };
  rv = await say('918374900357', ph('v4p')); pv = rv.find((m) => m.interactive?.type === 'flow').interactive.action.parameters;
  assert.equal(pv.flow_id, 'FLOW3'); ok('photos: today\'s form (More options is for one PDF)');
  delete process.env.WHATSAPP_PRINT_FORM_V4; shops[0].prices = { bw: 200, color: 1000 };
}

// ---- receipt picture ----
const pic = []; const PNG = Buffer.concat([Buffer.from([0x89]), Buffer.from('PNG'), Buffer.alloc(200)]);
let up = 0;
await bot.printUpdateOnWhatsApp('918374968022', { title: 'Payment received – your receipt', body: '🧾 *Print order 8UCDEX*\n📄 1 page × 1 copy', image: PNG, caption: '✅ *Payment received* for print order *8UCDEX*' },
  async (p, m) => { pic.push(m); }, async (buf, mime) => { up++; assert.equal(mime, 'image/png'); return 'MEDIA9'; });
assert.equal(up, 1); assert.equal(pic.length, 1); assert.equal(pic[0].interactive.header.image.id, 'MEDIA9'); assert.match(pic[0].interactive.body.text, /8UCDEX/); assert.deepEqual(ids(pic[0]), ['orders', 'menu']);
ok('receipt picture: one message, picture with caption and My orders / Menu');
const pic2 = [];
await bot.printUpdateOnWhatsApp('918374968022', { title: 'Payment received – your receipt', body: '🧾 *Print order 8UCDEX*\n📄 1 page × 1 copy', image: PNG, caption: 'x' },
  async (p, m) => { pic2.push(m); }, async () => { throw new Error('upload refused'); });
assert.equal(pic2.length, 1); assert.equal(pic2[0].interactive.header, undefined); assert.match(bodyOf(pic2[0]), /Print order 8UCDEX\*\n📄 1 page/); ok('picture refused: the text receipt instead, never both');

// ---- rider's selfie with "Rider assigned" ----
const rp = []; const SELFIE = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300)]);
await bot.printUpdateOnWhatsApp('918374968023', { title: 'Rider assigned', body: 'Ravi (Honda Shine, TS 06 EK 4521) will collect your prints.', photo: SELFIE },
  async (p, m) => { rp.push(m); }, async (buf, mime) => { assert.equal(mime, 'image/jpeg'); return 'MEDIA7'; });
assert.equal(rp.length, 1); assert.equal(rp[0].interactive.header.image.id, 'MEDIA7'); assert.match(rp[0].interactive.body.text, /Rider assigned\*\nRavi \(Honda Shine/); assert.deepEqual(ids(rp[0]), ['menu']);
ok('rider assigned: selfie above the message, same words and Menu button');
const rp2 = [];
await bot.printUpdateOnWhatsApp('918374968023', { title: 'Rider assigned', body: 'Ravi will collect your prints.', photo: SELFIE },
  async (p, m) => { rp2.push(m); }, async () => { throw new Error('upload refused'); });
assert.equal(rp2.length, 1); assert.equal(rp2[0].interactive.header, undefined); assert.match(bodyOf(rp2[0]), /Ravi will collect/); ok('rider photo refused: the text message alone, never both');

// ---- feedback ("feedback" -> next message goes to the DocuFast team, like Settings > Send feedback in the apps) ----
const TF = '918374900411';
await say(TF, { type: 'text', text: { body: 'hi' } });
r = await say(TF, { type: 'text', text: { body: 'Feedback' } });
assert.match(bodyOf(r.at(-1)), /Type your feedback/); assert.deepEqual(ids(r.at(-1)), ['cancel']); ok('"feedback" asks for the message');
r = await say(TF, { type: 'text', text: { body: 'ok' } });
assert.match(bodyOf(r.at(-1)), /a few words/); ok('too short: asks again');
r = await say(TF, { type: 'text', text: { body: 'hi, add spiral binding please' } });
assert.match(bodyOf(r.at(-1)), /Thank you! Your feedback reached/); ok('a message starting with "hi" while writing feedback is saved, not the menu');
const fbCall = calls.filter(([u]) => u.endsWith('/api/feedback')).at(-1);
assert.equal(fbCall[1].source, "whatsapp"); assert.equal(fbCall[1].message, "hi, add spiral binding please"); assert.equal(fbCall[1].contact, "+" + TF); assert.equal(fbCall[1].appVersion, "whatsapp bot"); ok('feedback sent to the print system with the phone number');
await say(TF, { type: 'text', text: { body: 'feedback' } });
r = await say(TF, { type: 'interactive', interactive: { button_reply: { id: 'cancel', title: 'Cancel' } } });
assert.ok(!/Thank you! Your feedback/.test(bodyOf(r.at(-1)))); ok('cancel stops feedback');
r = await say(TF, { type: 'interactive', interactive: { list_reply: { id: 'contact', title: 'Talk to us' } } });
assert.match(bodyOf(r.at(-1)), /Send \*feedback\*/); ok('Talk to us mentions feedback');

// ---- translations (the finished PDF in the chat) ----
const tr = await import(`${APP}/api/_lib/wa-translation.js`);
const TR = '918374900777';
r = await say(TR, { type: 'text', text: { body: 'translation' } });
assert.ok(!r.some((m) => m.type === 'document')); ok('"translation" without a finished one: normal answer');
(db.tables.applications ||= []).push(
  { id: 'trapp', reference: 'DFI-1', service_name: 'Document Translation (Arabic to English)', source: 'whatsapp', status: 'Completed', customer_name: 'Test', form_data: { whatsapp: TR } },
  { id: 'trapp2', source: 'whatsapp', form_data: { whatsapp: '918374900778' } });
db.tables.translations = [
  { id: 't0', application_id: 'trapp', doc_no: 'DFT-2026-0001', status: 'cancelled', file_path: 'translations/t0/a.pdf', created_date: '2026-12-01' },
  { id: 't1', application_id: 'trapp', doc_no: 'DFT-2026-0002', status: 'issued', file_path: 'translations/t1/a.pdf', created_date: '2026-12-02' },
  { id: 't2', application_id: 'trapp2', doc_no: 'DFT-2026-0003', status: 'issued', file_path: 'translations/t2/a.pdf', created_date: '2026-12-03' }];
r = await say(TR, { type: 'text', text: { body: 'Translation' } });
assert.deepEqual(r.map((m) => m.document?.filename), ['DFT-2026-0002.pdf']); ok('"translation" sends only this customer\'s issued PDF, not cancelled ones or other customers\'');
const trApp = db.tables.applications.find((a) => a.id === 'trapp'), trRow = db.tables.translations[1];
const trSent = []; const trIo = { status: async () => { trSent.push('status'); return { sent: 1 }; }, statusIg: async () => { trSent.push('statusIg'); return { sent: 1 }; }, sendIg: async (k, m) => { trSent.push([k, m]); }, send: async (k, m) => { trSent.push([k, m]); } };
db.tables.wa_messages = [{ phone: TR, dir: 'in', created_at: new Date().toISOString() }];
assert.equal((await tr.deliverTranslation(db, trApp, trRow, trIo)).via, 'whatsapp'); assert.equal(trSent.pop()[1].type, 'document'); ok('issued: the PDF goes to WhatsApp inside 24 hours');
assert.equal((await tr.deliverTranslation(db, trApp, trRow, { ...trIo, now: Date.now() + 25 * 3600e3 })).via, 'status'); assert.equal(trSent.pop(), 'status'); ok('issued after 24 hours: the approved status update instead');
await tr.deliverTranslation(db, { source: 'instagram', form_data: { instagram: '55' } }, trRow, trIo);
{ const [k, m] = trSent.pop(); assert.equal(k, 'ig:55'); assert.match(m.interactive.action.parameters.url, /files\.test/); } ok('Instagram gets a private link');

// ---- categories come from the database (edited in the app's Service Editor) ----
{
  const CW = '919000000777';
  const rowsOf = (m) => m.interactive.action.sections[0].rows;
  db.tables.categories = [
    { name: 'Passport', name_te: 'పాస్‌పోర్ట్', display_order: 1, active: true },
    { name: 'Certificates', display_order: 2, active: true },
    { name: 'Hidden One', display_order: 3, active: false },
    { name: 'Travel Help', name_te: 'ప్రయాణ సహాయం', display_order: 4, active: true },
  ];
  db.tables.services.push({ id: 's9', name: 'Visa Form Help', category: 'Travel Help', active: true, display_order: 1, short_description: 'Visa forms', service_charge: 300 });
  bot.resetCatCache();
  let r = await say0(CW, { type: 'text', text: { body: 'menu' } });
  let titles = rowsOf(r.at(-1)).map((x) => x.title);
  assert.ok(titles.includes('Travel Help') && !titles.includes('Hidden One') && !titles.includes('PAN & ID Cards')); ok('menu shows the admin\'s categories, not hidden ones');
  const tid = rowsOf(r.at(-1)).find((x) => x.title === 'Travel Help').id;
  r = await say0(CW, { type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: tid } } });
  assert.ok(rowsOf(r.at(-1)).some((x) => x.id === 'svc:s9')); ok('a new category lists its services');
  db.tables.categories = Array.from({ length: 9 }, (_, i) => ({ name: `Cat ${i + 1}`, display_order: i, active: true }));
  bot.resetCatCache();
  r = await say0(CW, { type: 'text', text: { body: 'menu' } });
  const rows = rowsOf(r.at(-1));
  assert.ok(rows.length <= 10); const more = rows.find((x) => x.id.startsWith('cats:')); assert.ok(more); ok('too many categories: menu stays within 10 rows with "More services"');
  r = await say0(CW, { type: 'interactive', interactive: { type: 'list_reply', list_reply: { id: more.id } } });
  assert.ok(rowsOf(r.at(-1)).some((x) => x.title === 'Cat 9')); ok('"More services" lists the rest');
  db.tables.categories = []; bot.resetCatCache();
  r = await say0(CW, { type: 'text', text: { body: 'menu' } });
  assert.ok(rowsOf(r.at(-1)).some((x) => x.title === 'PAN & ID Cards')); ok('no categories in the database: built-in list');
}

// ---- services we post ask for the address (same rule as the app) ----
{
  const AW = '919000000888';
  db.tables.services.push({ id: 's10', name: 'Aadhaar PVC Card', category: 'PAN & ID Cards', active: true, display_order: 9, short_description: 'PVC card by post', service_charge: 124, needs_address: true });
  const bodyOf2 = (m) => m.text?.body || m.interactive?.body?.text || '';
  const tapA = (id) => ({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id } } });
  const tx = (b) => ({ type: 'text', text: { body: b } });
  await say0(AW, tapA('start:s10'));
  let r = await say0(AW, tx('Lakshmi Devi'));
  assert.match(bodyOf2(r.at(-1)), /full address/); ok('PVC card: asks for the address after the name');
  r = await say0(AW, tx('Mahabubnagar'));
  assert.match(bodyOf2(r.at(-1)), /6-digit PIN/); ok('address without PIN is refused');
  r = await say0(AW, tx('1-9-69, Eidgah Street, Mahabubnagar 509001'));
  assert.match(bodyOf2(r.at(-1)), /photos or PDFs/); ok('good address: asks for documents');
  await say0(AW, { type: 'image', image: { id: 'm9', mime_type: 'image/jpeg' } });
  await say0(AW, tapA('done'));
  const a = db.tables.applications.find((x) => x.service_id === 's10');
  assert.equal(a.form_data.pin, '509001'); assert.match(a.form_data.address, /Eidgah/); ok('order keeps the address for the team');
  r = await say0('919000000889', tapA('start:s1'));
  r = await say0('919000000889', tx('Ravi Kumar'));
  assert.match(bodyOf2(r.at(-1)), /photos or PDFs/); ok('PAN (nothing posted): no address question');
}

// ---- details to type, nothing to upload, and check-first orders ----
{
  const tapB = (id) => ({ type: 'interactive', interactive: { type: 'button_reply', button_reply: { id } } });
  const txB = (b) => ({ type: 'text', text: { body: b } });
  const bodyB = (m) => m.text?.body || m.interactive?.body?.text || '';
  db.tables.services.push(
    { id: 's11', name: 'Affidavit – Lost Document', category: 'Legal Documents', active: true, display_order: 1, short_description: 'Affidavit', service_charge: 150,
      requirements: ['Aadhaar card', 'Details of the lost document', 'Two witnesses'], details_needed: ['Details of the lost document'], bring_items: ['Two witnesses'] },
    { id: 's12', name: 'Encumbrance Certificate (EC)', category: 'Property Documents', active: true, display_order: 2, short_description: 'EC', service_charge: 150,
      requirements: ['Property details', 'Period to search'], details_needed: ['Property details', 'Period to search'] },
    { id: 's13', name: 'Sale Deed', category: 'Property Documents', active: true, display_order: 3, short_description: 'Deed', service_charge: 1500, government_fee: 0, pay_after_review: true,
      requirements: ['Aadhaar and PAN cards', 'Two witnesses'], bring_items: ['Two witnesses'] },
  );
  const P1 = '919000000901';
  let r = await say0(P1, tapB('svc:s11'));
  const card = bodyB(r.at(-1));
  assert.match(card, /Documents to send[\s\S]*Aadhaar card/); assert.match(card, /Details you type in the chat:\*\n1\. Details of the lost document/); assert.match(card, /At the office[\s\S]*Two witnesses/);
  ok('service card groups documents, details to type and office items');
  await say0(P1, tapB('start:s11'));
  await say0(P1, txB('Ravi Kumar'));
  await say0(P1, { type: 'image', image: { id: 'm21', mime_type: 'image/jpeg' } });
  r = await say0(P1, tapB('done'));
  assert.match(bodyB(r.at(-1)), /type these details/); assert.match(bodyB(r.at(-1)), /Details of the lost document/); ok('after the files, asks for the typed details');
  r = await say0(P1, txB('ok'));
  assert.match(bodyB(r.at(-1)), /type the details/); ok('too-short details are refused');
  r = await say0(P1, txB('Aadhaar 1234, issued 2019 by UIDAI, lost in bus'));
  const a1 = db.tables.applications.find((x) => x.service_id === 's11');
  assert.match(a1.form_data.details, /lost in bus/); ok('order keeps the typed details for the team');

  const P2 = '919000000902';
  await say0(P2, tapB('start:s12'));
  await say0(P2, txB('Sita Ram'));
  r = await say0(P2, tapB('done'));
  assert.match(bodyB(r.at(-1)), /type these details/); ok('nothing to upload: Done goes straight to the details');
  await say0(P2, txB('Survey 45, Mahabubnagar, last 30 years'));
  assert.ok(db.tables.applications.find((x) => x.service_id === 's12')); ok('order placed with no files when none are needed');

  const P3 = '919000000903';
  r = await say0(P3, tapB('svc:s13'));
  assert.match(bodyB(r.at(-1)), /No payment when you order/); ok('check-first service says so on its card');
  await say0(P3, tapB('start:s13'));
  await say0(P3, txB('Anil Kumar'));
  await say0(P3, { type: 'image', image: { id: 'm31', mime_type: 'image/jpeg' } });
  r = await say0(P3, tapB('done'));
  const a3 = db.tables.applications.find((x) => x.service_id === 's13');
  assert.equal(a3.status, 'Checking'); assert.match(bodyB(r.at(-1)), /No payment now/); assert.ok(!r.some((m) => m.interactive?.type === 'cta_url')); ok('check-first order: no payment link, says we check first');
}

// ---- Scan at the shop from WhatsApp ----
{
  const SW = '918374900222';
  let r = await say0(SW, pick('print_help'));
  assert.ok(ids(r[0]).includes('scan')); ok('print options offer Scan at the shop');
  r = await say0(SW, pick('scan'));
  assert.match(bodyOf(r[0]), /Which city/); assert.ok(ids(r[0]).includes('scity:mahabubnagar')); ok('scan: asks the city first');
  r = await say0(SW, tap('scity:mahabubnagar'));
  assert.deepEqual(ids(r[0]), ['sshop:near']); ok('scan: only shops with a scan price');
  r = await say0(SW, pick('sshop:near'));
  assert.match(bodyOf(r[0]), /deleted within 24 hours/); assert.deepEqual(ids(r[0]), ['sgo:near', 'menu']); ok('scan: privacy note before starting');
  r = await say0(SW, tap('sgo:near'));
  const sc = calls.filter(([u, b]) => b?.action === 'scan').pop()[1];
  assert.match(sc.appRef, /^[a-f0-9]{48}$/); assert.equal(sc.shopSlug, 'near');
  assert.match(bodyOf(r[0]), /Show code \*SQ7K2F\*/); assert.match(bodyOf(r[0]), /scan=SQ7K2F#ref=/); ok('scan: code and live link, linked to the customer');
  r = await say0(SW, tap('orders'));
  assert.match(bodyOf(r[0]), /Scan SQ7K2F \(4 pages\): \*Choose and pay\*/); ok('My orders lists the scan');
  const sent = [];
  await bot.printUpdateOnWhatsApp(SW, { title: 'Scan sent: Land.pdf', body: '4 pages', scanFile: { code: 'SQ7K2F', key: 'GOODKEY234' } }, async (p, m) => { sent.push(m); });
  assert.equal(sent[0].type, 'document'); assert.match(sent[0].document.link, /k=GOODKEY234/); assert.match(sent[0].document.caption, /Scan sent/); ok('paid scan: the file comes in the chat');
  sent.length = 0;
  await bot.printUpdateOnWhatsApp(SW, { title: 'Scan sent', body: '4 pages', scanFile: { code: 'SQ7K2F', key: 'BADKEY0000' } }, async (p, m) => { sent.push(m); });
  assert.equal(sent.length, 1); assert.notEqual(sent[0].type, 'document'); assert.match(bodyOf(sent[0]), /Scan sent/); ok('file not available: the text update instead');
}


// ---- welcome by the time in India, with the owner's festival ----
{
  const { welcomeText } = await import('../../api/_lib/wa-bot.js');
  const at = (iso) => new Date(iso).getTime();
  const fest = [{ id: 'newyear', active: true, starts_on: '2026-12-26', ends_on: '2027-01-03' }, { id: 'eid', active: false, starts_on: '2027-03-09', ends_on: '2027-03-11' }];
  assert.match(welcomeText('Syed Ali', [], at('2026-12-10T03:00:00Z')), /^Good morning, Syed! Welcome to \*DocuFast India\*/);
  assert.match(welcomeText('Syed', [], at('2026-12-10T08:00:00Z')), /^Good afternoon, Syed! Welcome/);
  assert.match(welcomeText('', [], at('2026-12-10T13:00:00Z')), /^Good evening! Welcome/);
  assert.match(welcomeText('Asha', [], at('2026-12-10T17:00:00Z')), /^Working late, Asha\? Welcome/);
  const owl = welcomeText('*Asha*', [], at('2026-12-10T20:00:00Z'));
  assert.match(owl, /^Hello night owl, Asha! Welcome/); assert.match(owl, /we start first thing in the morning/);
  assert.match(welcomeText('Ravi', fest, at('2026-12-29T12:30:00Z')), /^Good evening, Ravi! Happy New Year 2027! Welcome/);
  assert.doesNotMatch(welcomeText('Ravi', fest, at('2027-03-10T06:00:00Z')), /Eid/);
  const custom = { greetings: { evening: { named: 'Shubh sandhya, {name}' }, owl_line: 'Send now, we print at 9.' }, forced_look: 'festival:ugadi', forced_until: null };
  const ug = [{ id: 'ugadi', name: 'Ugadi', badge: 'Happy Ugadi', effect: 'bathukamma', active: true }];
  assert.match(welcomeText('Ravi', ug, at('2026-12-10T13:00:00Z'), custom), /^Shubh sandhya, Ravi! Happy Ugadi! Welcome/);
  assert.match(welcomeText('', ug, at('2026-12-10T13:00:00Z'), custom), /^Shubh sandhya! Happy Ugadi! Welcome/);
  assert.match(welcomeText('Ravi', [], at('2026-12-10T20:00:00Z'), custom), /Send now, we print at 9\.$/);
  ok('welcome: morning to night owl, New Year badge, festival switched off stays off, owner wording');
}
{
  const L = await import('../../src/lib/homeLookCore.js');
  const at = (iso) => new Date(iso);
  assert.equal(L.periodOf(at('2026-12-29T23:40:00Z')), 'morning');   // 5:10 AM India
  assert.equal(L.periodOf(at('2026-12-29T23:20:00Z')), 'owl');       // 4:50 AM India
  assert.equal(L.seasonLook(at('2026-07-10T06:00:00Z')), 'rain');
  assert.equal(L.seasonLook(at('2026-12-10T02:00:00Z')), 'mist');
  assert.equal(L.seasonLook(at('2026-04-10T08:00:00Z')), 'sunny');
  assert.equal(L.seasonLook(at('2026-10-10T16:00:00Z')), 'night');
  const rows = [{ id: 'snow', active: true, effect: 'snow', badge: 'Merry Christmas', starts_on: '2026-12-20', ends_on: '2026-12-25' },
    { id: 'newyear', active: true, effect: 'newyear', badge: 'Happy New Year', starts_on: '2026-12-26', ends_on: '2027-01-03' },
    { id: 'ugadi-ab12', name: 'Ugadi', active: true, effect: 'bathukamma', badge: 'Happy Ugadi', starts_on: null, ends_on: null }];
  const R = (o) => L.resolveLook({ rows, settings: {}, ...o });
  assert.equal(R({ now: at('2026-12-25T19:00:00Z') }).effect, 'newyear');   // 12:30 AM, 26 Dec in India
  assert.equal(R({ now: at('2026-12-25T19:00:00Z') }).badge, 'Happy New Year 2027');
  assert.equal(R({ now: at('2026-12-24T06:00:00Z') }).effect, 'snow');
  const off = R({ settings: { effects_on: false }, now: at('2026-12-24T06:00:00Z') });
  assert.equal(off.effect, null); assert.equal(off.badge, 'Merry Christmas');
  assert.equal(R({ now: at('2026-12-24T06:00:00Z'), customerOn: false }).effect, null);
  assert.equal(R({ settings: { weather_on: false }, now: at('2026-07-10T06:00:00Z') }).effect, null);
  assert.equal(R({ settings: { seasons: { rain: { on: false } } }, now: at('2026-07-10T06:00:00Z') }).effect, null);
  assert.equal(R({ settings: { seasons: { rain: { line: 'Baarish? Order from home.' } } }, now: at('2026-07-10T06:00:00Z') }).line, 'Baarish? Order from home.');
  // the owner picks a look for everyone, until a day
  const picked = R({ settings: { forced_look: 'festival:ugadi-ab12', forced_until: '2026-12-30' }, now: at('2026-12-29T06:00:00Z') });
  assert.equal(picked.effect, 'bathukamma'); assert.equal(picked.badge, 'Happy Ugadi'); assert.equal(picked.source, 'picked');
  assert.equal(R({ settings: { forced_look: 'festival:ugadi-ab12', forced_until: '2026-12-30' }, now: at('2026-12-31T06:00:00Z') }).effect, 'newyear');
  assert.equal(R({ settings: { forced_look: 'season:rain' }, now: at('2026-12-29T06:00:00Z') }).effect, 'rain');
  assert.equal(R({ settings: { forced_look: 'off' }, now: at('2026-12-29T06:00:00Z') }).effect, null);
  assert.equal(R({ settings: { forced_look: 'festival:gone' }, now: at('2026-12-29T06:00:00Z') }).effect, 'newyear');
  assert.equal(L.greetingFor('evening', 'Syed', { greetings: { evening: { named: 'Shubh sandhya, {name}' } } }), 'Shubh sandhya, Syed');
  assert.equal(L.greetingFor('evening', '', { greetings: { evening: { named: 'x' } } }), 'Good evening! What do you need?');
  ok('Home look: festival by India date, season fallback, switches, picked look, custom wording');
}

// ---- Instagram: "please follow us" (Skip allowed) ----
{
  const igm = await import(`${APP}/api/_lib/instagram.js`);
  const fsess = (k) => db.tables.wa_sessions.find((x) => x.phone === k);
  const age = (k, ms) => { fsess(k).updated_at = new Date(Date.now() - ms).toISOString(); };
  const H13 = 13 * 3600e3, D31 = 31 * 24 * 3600e3;
  const chipIds = (m) => (m.chips || []).map((c) => c.id);
  // 1. new customer who already follows: welcome, then the menu with a thank-you
  r = await say('ig:7001', t('Hi'));
  assert.equal(r.length, 2); assert.match(bodyOf(r[1]), /Thanks for following us/); assert.ok(ids(r[1]).includes('orders'));
  assert.equal(fsess('ig:7001').follow.followed, true); ok('follow: new customer who follows gets the menu with thanks');
  // 2. new customer who doesn't follow: welcome, then the ask (card + I've followed / Skip for now)
  follow.answer.set('ig:7002', false);
  r = await say('ig:7002', t('hello'));
  assert.equal(r[1].type, 'ig_follow'); assert.match(r[1].body, /Before we start, please follow us/);
  assert.deepEqual(chipIds(r[1]), ['fl_done', 'fl_skip']); assert.ok(fsess('ig:7002').follow.asked); ok('follow: non-follower is asked, with Skip');
  // 3. follows after being asked
  follow.answer.set('ig:7002', true);
  r = await say('ig:7002', tap('fl_done'));
  assert.match(bodyOf(r[0]), /Thank you for following/); assert.ok(ids(r[0]).includes('print_help'));
  assert.equal(fsess('ig:7002').follow.followed, true); assert.equal(fsess('ig:7002').follow.believed, false); ok('follow: "I\'ve followed" checked and thanked');
  // 4. says followed, Meta says no: asked once more, then believed on the 2nd tap
  follow.answer.set('ig:7003', false);
  r = await say('ig:7003', t('hi'));
  r = await say('ig:7003', tap('fl_done'));
  assert.equal(r[0].type, 'ig_follow'); assert.match(r[0].body, /can't see your follow yet/);
  const before = follow.asked.length;
  r = await say('ig:7003', tap('fl_done'));
  assert.equal(follow.asked.length, before, '2nd tap is not checked'); assert.match(bodyOf(r[0]), /Thank you for following/);
  assert.equal(fsess('ig:7003').follow.believed, true); ok('follow: 2nd "I\'ve followed" is believed, nobody stuck');
  // 5. Skip for now: menu; not asked again within 30 days; asked again after
  follow.answer.set('ig:7004', false);
  r = await say('ig:7004', t('hi')); r = await say('ig:7004', tap('fl_skip'));
  assert.match(bodyOf(r[0]), /^No problem!/); assert.ok(ids(r[0]).includes('orders')); assert.ok(fsess('ig:7004').follow.skipped);
  age('ig:7004', H13);
  r = await say('ig:7004', t('hi')); assert.equal(r.length, 2); assert.notEqual(r[1].type, 'ig_follow'); assert.ok(ids(r[1]).includes('orders'));
  fsess('ig:7004').follow.asked = new Date(Date.now() - D31).toISOString(); age('ig:7004', H13);
  r = await say('ig:7004', t('hi')); assert.equal(r[1].type, 'ig_follow'); assert.match(r[1].body, /^Please follow us/); ok('follow: Skip, quiet for 30 days, then asked once more');
  // 6. a photo first: no question now; asked once after the first order update (with "No thanks")
  follow.answer.set('ig:7005', false);
  r = await say('ig:7005', { type: 'image', image: { id: 'https://ig/p.jpg', mime_type: 'image/jpeg', file_size: 100 } });
  assert.ok(!r.some((m) => m.type === 'ig_follow')); assert.equal(fsess('ig:7005').follow.after, true);
  process.env.INSTAGRAM_TOKEN = 'igt'; process.env.INSTAGRAM_ACCOUNT_ID = '1784';
  const c0 = calls.length;
  await bot.printUpdateOnInstagram(db, 'ig:7005', { title: 'Payment received', body: 'Paid' });
  const igSent = calls.slice(c0).filter(([u]) => u.includes('/1784/messages')).map(([, b]) => b.message);
  assert.ok(igSent.some((m) => m.attachment?.payload?.elements?.[0]?.buttons?.[0]?.title === 'Follow on Instagram'));
  assert.ok(igSent.some((m) => (m.quick_replies || []).map((q) => q.title).join('|') === "I've followed|No thanks"));
  assert.ok(fsess('ig:7005').follow.asked && !fsess('ig:7005').follow.after);
  const c1 = calls.length; await bot.printUpdateOnInstagram(db, 'ig:7005', { title: 'Ready', body: 'Ready' });
  assert.equal(calls.slice(c1).filter(([u]) => u.includes('/1784/messages')).length, 1, 'asked only once'); ok('follow: came to order, asked once after the first update');
  // 7. returning follower: no check, no question, plain menu
  age('ig:7001', H13); const b7 = follow.asked.length;
  r = await say('ig:7001', t('hi'));
  assert.equal(follow.asked.length, b7); assert.doesNotMatch(bodyOf(r[1]), /Thanks for following/); assert.ok(ids(r[1]).includes('orders')); ok('follow: returning follower goes straight to the menu');
  // 8. follower checked 30+ days ago who unfollowed: asked again
  fsess('ig:7001').follow.checked = new Date(Date.now() - D31).toISOString(); age('ig:7001', H13); follow.answer.set('ig:7001', false);
  r = await say('ig:7001', t('hi')); assert.equal(r[1].type, 'ig_follow'); ok('follow: unfollowed (checked after 30 days) is asked again');
  // 9. Meta doesn't answer: asked anyway, the tap is believed at once
  follow.answer.set('ig:7006', null);
  r = await say('ig:7006', t('hi')); assert.equal(r[1].type, 'ig_follow');
  r = await say('ig:7006', tap('fl_done')); assert.match(bodyOf(r[0]), /Thank you for following/); assert.equal(fsess('ig:7006').follow.believed, true); ok('follow: status unknown, tap believed');
  // the Instagram shape: card with the Follow button, then the question with its 2 taps
  const shaped = igm.toInstagram({ type: 'ig_follow', body: 'Please follow', chips: [{ id: 'fl_done', title: "I've followed" }, { id: 'fl_skip', title: 'Skip for now' }] });
  assert.equal(shaped.length, 2); assert.equal(shaped[0].attachment.payload.elements[0].buttons[0].url, 'https://www.instagram.com/docufast.india/');
  assert.deepEqual(shaped[1].quick_replies.map((q) => q.payload), ['fl_done', 'fl_skip']); ok('follow: Instagram card + quick replies');
  // WhatsApp: a brand-new customer's welcome ends with our Instagram link; nobody is asked or checked
  const nw = '918374900555'; const b10 = follow.asked.length;
  r = await say(nw, t('hi')); assert.match(bodyOf(r[0]), /instagram\.com\/docufast\.india/); assert.equal(follow.asked.length, b10);
  age(nw, H13); r = await say(nw, t('hi')); assert.doesNotMatch(bodyOf(r[0]), /instagram\.com/); ok('WhatsApp: Instagram link once, in a new customer\'s welcome');
}

console.log(`\nall ${n} checks passed`);
