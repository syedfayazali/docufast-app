// The DocuFast WhatsApp assistant: what it says and does for each customer message.
// Customers can: pick English or Telugu, browse services, see prices and documents needed,
// place an order (name + document photos/PDFs), get a payment link, check their orders,
// or ask for a person. Every order lands in Admin › Orders like an app order (source = whatsapp).
import crypto from 'node:crypto';
import { sendMessage, text, buttons, listMenu, linkButton, downloadMedia } from './whatsapp.js';
import { razorpay, makeReceipt } from './core.js';
import { pushToAdmins } from './push.js';
import { sendBrevo, layout, inr, siteBase } from './mail.js';

// Category order and Telugu names (the database keeps English names).
export const CATS = [
  ['Passport', 'పాస్‌పోర్ట్'],
  ['PAN & ID Cards', 'పాన్ & ఐడీ కార్డులు'],
  ['Certificates', 'సర్టిఫికెట్లు'],
  ['Property Documents', 'ఆస్తి పత్రాలు'],
  ['Legal Documents', 'లీగల్ డాక్యుమెంట్లు'],
  ['Attestation & Apostille', 'అటెస్టేషన్ & అపోస్టిల్'],
  ['Business Registrations', 'వ్యాపార రిజిస్ట్రేషన్లు'],
];

// Telugu on WhatsApp is on hold like in the app; set WHATSAPP_TELUGU=on in Vercel to offer it.
const TELUGU = () => process.env.WHATSAPP_TELUGU === 'on';
const MAX_FILES = 15;
const MAX_BYTES = 10 * 1024 * 1024;
const PAGE = 8; // services per list page (WhatsApp lists hold 10 rows; we keep room for "More" and "Back")

const S = {
  en: {
    pickLang: 'Welcome to *DocuFast India* 👋\nWe help you with passports, PAN, certificates, property and legal documents, and business registrations.\n\nPlease choose your language.',
    menu: 'How can we help you today? Tap *Menu* and pick a service category.',
    menuBtn: 'Menu', cats: 'Service categories', myOrders: 'My orders', myOrdersD: 'Status of your orders',
    team: 'Talk to our team', teamD: 'A person will contact you', lang: 'Change language', langD: 'English / తెలుగు',
    pickSvc: (c) => `*${c}*\nPick a service to see the price and the documents needed.`,
    more: 'More services', moreD: 'See the next services', back: 'Back to categories', servicesBtn: 'Services',
    svc: (n, d, price, docs) => `*${n}*\n${d}\n\n💰 DocuFast charge: *${price}*\n(Any official fee is separate and is paid by you directly to the department.)\n\n📄 *Documents needed:*\n${docs}`,
    start: 'Start order', startHint: 'Tap *Start order* to begin, or *Menu* to go back.',
    askName: 'Great! Please type the *full name* of the person this order is for (as on Aadhaar).',
    badName: 'Please type a valid full name (2–60 letters).',
    askDocs: (docs) => `Thank you. Now send *photos or PDFs* of these documents, one by one:\n${docs}\n\nWhen you have sent everything, tap *Done*.`,
    gotFile: (n) => `✅ Received file ${n}. Send more, or tap *Done* when finished.`,
    done: 'Done', cancel: 'Cancel',
    needFile: 'Please send at least one photo or PDF of your documents first.',
    tooBig: 'This file is too large (max 10 MB). Please send a smaller photo or PDF.',
    tooMany: `You have sent the maximum of ${MAX_FILES} files. Tap *Done* to continue.`,
    notFile: 'Please send a photo or PDF, or tap *Done* when finished.',
    fileFail: 'Sorry, we could not save that file. Please send it again.',
    cancelled: 'Order cancelled. Send *menu* any time to start again.',
    placed: (ref, svc, amt) => `🎉 Your order is placed!\n\n*Reference:* ${ref}\n*Service:* ${svc}\n*Amount:* ${amt}\n\nPay securely with UPI, card or net banking using the button below. Our team starts work as soon as the payment is confirmed.`,
    pay: (amt) => `Pay ${amt}`,
    placedNoPay: (ref) => `🎉 Your order is placed! Reference: *${ref}*. Our team will contact you on this number shortly.`,
    orderFail: 'Sorry, something went wrong while placing your order. Please try again, or tap *Talk to our team*.',
    teamOk: 'Thank you! Someone from our team will contact you on this WhatsApp number soon (Mon–Sat, 10 am – 7 pm).',
    noOrders: 'We could not find any orders for this number yet. Send *menu* to place one.',
    orders: (rows) => `*Your recent orders:*\n${rows}\n\nFor full details, open the DocuFast app: ${siteBase()}`,
    unknown: 'Sorry, I did not understand that. Tap *Menu* to see our services.',
    paidNote: '(official fee paid by you to the department)',
    status: { Draft: 'Waiting for payment', Submitted: 'Submitted', 'Under Review': 'Under review', 'Action Required': 'Action needed from you', Approved: 'Approved', Completed: 'Completed', Rejected: 'Rejected', Cancelled: 'Cancelled' },
  },
  te: {
    pickLang: '*డాక్యుఫాస్ట్ ఇండియా*కు స్వాగతం 👋\nపాస్‌పోర్ట్, పాన్, సర్టిఫికెట్లు, ఆస్తి, లీగల్ డాక్యుమెంట్లు, వ్యాపార రిజిస్ట్రేషన్లలో మేము సహాయం చేస్తాం.\n\nదయచేసి మీ భాష ఎంచుకోండి.',
    menu: 'ఈ రోజు మీకు ఎలా సహాయం చేయగలం? *మెనూ* నొక్కి సేవ విభాగం ఎంచుకోండి.',
    menuBtn: 'మెనూ', cats: 'సేవల విభాగాలు', myOrders: 'నా ఆర్డర్లు', myOrdersD: 'మీ ఆర్డర్ల స్టేటస్',
    team: 'టీమ్‌తో మాట్లాడండి', teamD: 'మా వ్యక్తి మిమ్మల్ని సంప్రదిస్తారు', lang: 'భాష మార్చండి', langD: 'English / తెలుగు',
    pickSvc: (c) => `*${c}*\nధర, కావలసిన పత్రాలు చూడటానికి సేవను ఎంచుకోండి.`,
    more: 'మరిన్ని సేవలు', moreD: 'తర్వాతి సేవలు చూడండి', back: 'విభాగాలకు వెనక్కి', servicesBtn: 'సేవలు',
    svc: (n, d, price, docs) => `*${n}*\n${d}\n\n💰 డాక్యుఫాస్ట్ ఛార్జీ: *${price}*\n(ప్రభుత్వ ఫీజు ఏదైనా ఉంటే అది వేరు, మీరే నేరుగా శాఖకు చెల్లిస్తారు.)\n\n📄 *కావలసిన పత్రాలు:*\n${docs}`,
    start: 'ఆర్డర్ ప్రారంభించండి', startHint: 'ప్రారంభించడానికి *ఆర్డర్ ప్రారంభించండి* నొక్కండి, లేదా వెనక్కి వెళ్ళడానికి *మెనూ*.',
    askName: 'సరే! ఈ ఆర్డర్ ఎవరి కోసమో వారి *పూర్తి పేరు* టైప్ చేయండి (ఆధార్‌లో ఉన్నట్లు).',
    badName: 'దయచేసి సరైన పూర్తి పేరు టైప్ చేయండి (2–60 అక్షరాలు).',
    askDocs: (docs) => `ధన్యవాదాలు. ఇప్పుడు ఈ పత్రాల *ఫోటోలు లేదా PDFలు* ఒక్కొక్కటిగా పంపండి:\n${docs}\n\nఅన్నీ పంపిన తర్వాత *పూర్తయింది* నొక్కండి.`,
    gotFile: (n) => `✅ ఫైల్ ${n} అందింది. ఇంకా పంపండి, లేదా పూర్తయితే *పూర్తయింది* నొక్కండి.`,
    done: 'పూర్తయింది', cancel: 'రద్దు',
    needFile: 'దయచేసి ముందుగా మీ పత్రాల ఫోటో లేదా PDF కనీసం ఒకటి పంపండి.',
    tooBig: 'ఈ ఫైల్ చాలా పెద్దది (గరిష్టం 10 MB). చిన్న ఫోటో లేదా PDF పంపండి.',
    tooMany: `గరిష్టంగా ${MAX_FILES} ఫైళ్లు పంపారు. కొనసాగడానికి *పూర్తయింది* నొక్కండి.`,
    notFile: 'దయచేసి ఫోటో లేదా PDF పంపండి, లేదా పూర్తయితే *పూర్తయింది* నొక్కండి.',
    fileFail: 'క్షమించండి, ఆ ఫైల్ సేవ్ కాలేదు. దయచేసి మళ్ళీ పంపండి.',
    cancelled: 'ఆర్డర్ రద్దు చేశాం. మళ్ళీ ప్రారంభించడానికి ఎప్పుడైనా *menu* పంపండి.',
    placed: (ref, svc, amt) => `🎉 మీ ఆర్డర్ నమోదైంది!\n\n*రిఫరెన్స్:* ${ref}\n*సేవ:* ${svc}\n*మొత్తం:* ${amt}\n\nకింది బటన్‌తో UPI, కార్డ్ లేదా నెట్ బ్యాంకింగ్ ద్వారా సురక్షితంగా చెల్లించండి. చెల్లింపు నిర్ధారణ కాగానే మా టీమ్ పని ప్రారంభిస్తుంది.`,
    pay: (amt) => `${amt} చెల్లించండి`,
    placedNoPay: (ref) => `🎉 మీ ఆర్డర్ నమోదైంది! రిఫరెన్స్: *${ref}*. మా టీమ్ త్వరలో ఈ నంబర్‌కు సంప్రదిస్తుంది.`,
    orderFail: 'క్షమించండి, ఆర్డర్ నమోదు చేయడంలో సమస్య వచ్చింది. మళ్ళీ ప్రయత్నించండి, లేదా *మా టీమ్‌తో మాట్లాడండి* నొక్కండి.',
    teamOk: 'ధన్యవాదాలు! మా టీమ్ నుంచి ఒకరు త్వరలో ఈ వాట్సాప్ నంబర్‌కు సంప్రదిస్తారు (సోమ–శని, ఉదయం 10 – సాయంత్రం 7).',
    noOrders: 'ఈ నంబర్‌పై ఇంకా ఆర్డర్లు కనబడలేదు. ఆర్డర్ చేయడానికి *menu* పంపండి.',
    orders: (rows) => `*మీ ఇటీవలి ఆర్డర్లు:*\n${rows}\n\nపూర్తి వివరాలకు డాక్యుఫాస్ట్ యాప్ తెరవండి: ${siteBase()}`,
    unknown: 'క్షమించండి, అర్థం కాలేదు. మా సేవలు చూడటానికి *మెనూ* నొక్కండి.',
    status: { Draft: 'చెల్లింపు కోసం వేచి ఉంది', Submitted: 'సమర్పించారు', 'Under Review': 'పరిశీలనలో ఉంది', 'Action Required': 'మీ చర్య అవసరం', Approved: 'ఆమోదించబడింది', Completed: 'పూర్తయింది', Rejected: 'తిరస్కరించబడింది', Cancelled: 'రద్దు చేయబడింది' },
  },
};

const MENU_WORDS = /^(hi+|hello|hey|hai|menu|start|0|namaste|namaskaram|salam|assalamualaikum|మెనూ|నమస్కారం|హాయ్)\b/i;
const phone10 = (wa) => String(wa).replace(/\D/g, '').slice(-10);
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const field = (row, f, lang) => (lang === 'te' && row?.[`${f}_te`]) || row?.[f] || '';
const safeName = (s) => String(s || 'file').replace(/[^\w.\-]+/g, '_').slice(-60);
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

// ---------- sessions (one row per WhatsApp number) ----------
async function loadSession(admin, wa) {
  const { data } = await admin.from('wa_sessions').select('*').eq('phone', wa).maybeSingle();
  return data || { phone: wa, lang: null, state: 'start', data: {} };
}
async function saveSession(admin, s) {
  await admin.from('wa_sessions').upsert({ phone: s.phone, lang: s.lang, state: s.state, data: s.data || {}, name: s.name || null, updated_at: new Date().toISOString() });
}

// ---------- screens ----------
const langPicker = () => buttons(S.en.pickLang + '\n\n' + S.te.pickLang.split('\n\n').pop(), [
  { id: 'lang_en', title: 'English' }, { id: 'lang_te', title: 'తెలుగు' },
]);

function mainMenu(lang) {
  const L = S[lang];
  return listMenu(L.menu, L.menuBtn, [
    ...CATS.map(([en, te], i) => ({ id: `cat:${i}:0`, title: lang === 'te' ? te : en })),
    { id: 'orders', title: L.myOrders, description: L.myOrdersD },
    { id: 'team', title: L.team, description: L.teamD },
    ...(TELUGU() ? [{ id: 'lang', title: L.lang, description: L.langD }] : []),
  ], L.cats);
}

async function categoryMenu(admin, lang, idx, page) {
  const L = S[lang];
  const [en, te] = CATS[idx] || CATS[0];
  const { data: rows } = await admin.from('services').select('id,name,name_te,short_description,short_description_te,display_order')
    .eq('category', en).eq('active', true).order('display_order').order('name');
  const all = rows || [];
  const slice = all.slice(page * PAGE, page * PAGE + PAGE);
  // Row titles hold 24 characters; a longer name is shown in full as the row's description.
  const items = slice.map((s) => {
    const name = field(s, 'name', lang);
    return { id: `svc:${s.id}`, title: name, description: name.length > 24 ? name : field(s, 'short_description', lang) };
  });
  if ((page + 1) * PAGE < all.length) items.push({ id: `cat:${idx}:${page + 1}`, title: L.more, description: L.moreD });
  items.push({ id: 'menu', title: L.back });
  return listMenu(L.pickSvc(lang === 'te' ? te : en), L.servicesBtn, items, lang === 'te' ? te : en);
}

async function getService(admin, id) {
  const { data } = await admin.from('services').select('*').eq('id', id).eq('active', true).maybeSingle();
  return data;
}
const docList = (svc, lang) => {
  const req = (lang === 'te' && Array.isArray(svc.requirements_te) && svc.requirements_te.length ? svc.requirements_te : svc.requirements) || [];
  return (req.length ? req : ['ID proof', 'Address proof', 'Photograph']).map((r, i) => `${i + 1}. ${r}`).join('\n');
};

function serviceCard(svc, lang) {
  const L = S[lang];
  const price = Number(svc.service_charge || 0) + Number(svc.other_charges || 0);
  return buttons(
    L.svc(field(svc, 'name', lang), field(svc, 'short_description', lang), rupees(price), docList(svc, lang)) + '\n\n' + L.startHint,
    [{ id: `start:${svc.id}`, title: L.start }, { id: 'team', title: L.team }, { id: 'menu', title: L.menuBtn }],
  );
}
const docsButtons = (lang, body) => buttons(body, [{ id: 'done', title: S[lang].done }, { id: 'cancel', title: S[lang].cancel }]);

// ---------- actions ----------
async function saveFile(admin, wa, media) {
  const { buffer, mime } = await downloadMedia(media.id);
  if (buffer.length > MAX_BYTES) return { tooBig: true };
  const base = media.filename ? safeName(media.filename) : `document.${EXT[mime] || 'bin'}`;
  const path = `whatsapp/${phone10(wa)}/${crypto.randomUUID()}-${base}`;
  const { error } = await admin.storage.from('private-files').upload(path, buffer, { contentType: mime, upsert: false });
  if (error) throw error;
  return { path, label: base };
}

async function placeOrder(admin, s) {
  const svc = await getService(admin, s.data.service_id);
  if (!svc) throw new Error('Service no longer available');
  const ref = `DFI-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
  const files = s.data.files || [];
  const docPaths = Object.fromEntries(files.map((f, i) => [`WhatsApp file ${i + 1} (${f.label})`, f.path]));
  const { data: app, error } = await admin.from('applications').insert({
    reference: ref, service_id: svc.id, service_name: svc.name, customer_name: s.data.name,
    customer_mobile: phone10(s.phone), status: 'Draft', source: 'whatsapp',
    form_data: { fullName: s.data.name, mobile: phone10(s.phone), whatsapp: s.phone, language: s.lang, _doc_paths: docPaths },
    documents: Object.keys(docPaths), notes: 'Order placed on WhatsApp',
  }).select().single();
  if (error) throw error;
  const { data: pay, error: pErr } = await admin.from('payments').insert({
    reference: `PAY-${Date.now().toString().slice(-6)}`, application_id: app.id, application_ref: ref,
    customer_name: s.data.name, service_name: svc.name, status: 'Pending',
  }).select().single();
  if (pErr) throw pErr;

  // Tell the owner straight away (best effort).
  pushToAdmins(admin, { title: 'New WhatsApp order', body: `${s.data.name} · ${svc.name} · ${files.length} file(s)`, url: `/admin-orders/${app.id}`, tag: `wa-${app.id}` }).catch(() => {});

  let link = null;
  const amount = Math.round(Number(pay.total) * 100);
  if (amount >= 100) {
    link = await razorpay('/payment_links', {
      method: 'POST',
      body: JSON.stringify({
        amount, currency: 'INR', accept_partial: false,
        reference_id: makeReceipt(pay.id),
        description: `${svc.name} – ${ref}`.slice(0, 2048),
        customer: { name: s.data.name, contact: `+91${phone10(s.phone)}` },
        notify: { sms: false, email: false }, reminder_enable: false,
        expire_by: Math.floor(Date.now() / 1000) + 7 * 24 * 3600,
        notes: { payment_row_id: pay.id, application_id: app.id, source: 'whatsapp' },
      }),
    });
    await admin.from('payments').update({ razorpay_link_id: link.id }).eq('id', pay.id);
  }
  return { app, pay, svc, link };
}

async function notifyTeam(admin, s, lastText) {
  const who = s.name || 'A customer';
  await pushToAdmins(admin, { title: 'WhatsApp: customer wants to talk', body: `${who} · +${s.phone}`, url: '/admin-orders', tag: `wa-team-${s.phone}` }).catch(() => {});
  if (process.env.MAIL_ADMIN_COPY) {
    await sendBrevo({
      to: process.env.MAIL_ADMIN_COPY, subject: `WhatsApp: please contact ${who} (+${s.phone})`, tags: ['staff', 'whatsapp'],
      mail: layout({ staff: true, badge: 'WhatsApp', tone: 'brand', title: 'A customer asked to talk to the team',
        lines: [`Please contact ${who} on WhatsApp at +${s.phone}.`, lastText ? `Last message: "${String(lastText).slice(0, 300)}"` : ''].filter(Boolean),
        button: { url: `https://wa.me/${s.phone}`, label: 'Open WhatsApp chat' } }),
    }).catch(() => {});
  }
}

async function myOrders(admin, wa, lang) {
  const L = S[lang];
  const { data } = await admin.from('applications').select('reference,service_name,status,created_date')
    .eq('customer_mobile', phone10(wa)).order('created_date', { ascending: false }).limit(5);
  if (!data?.length) return text(L.noOrders);
  return text(L.orders(data.map((a) => `• ${a.reference} – ${a.service_name}: *${L.status[a.status] || a.status}*`).join('\n')));
}

// ---------- the conversation ----------
/** Handle one incoming WhatsApp message. send(msgObject) defaults to the real API. */
export async function handleIncoming(admin, msg, contactName, send = (m) => sendMessage(msg.from, m)) {
  const wa = msg.from;
  const s = await loadSession(admin, wa);
  if (contactName && !s.name) s.name = contactName;
  s.data = s.data || {};

  const reply = msg.interactive?.button_reply?.id || msg.interactive?.list_reply?.id || msg.button?.payload || null;
  const body = msg.type === 'text' ? String(msg.text?.body || '').trim() : '';
  const media = msg.type === 'image' ? msg.image : msg.type === 'document' ? msg.document : null;

  // English only while Telugu is on hold.
  if (!TELUGU() && s.lang !== 'en') { s.lang = 'en'; if (s.state === 'start') s.state = 'menu'; }
  if (!TELUGU() && !s.data.welcomed && s.state === 'menu' && !reply) {
    s.data.welcomed = true;
    await saveSession(admin, s);
    await send(text('Welcome to *DocuFast India* 👋\nWe help you with passports, PAN, certificates, property and legal documents, and business registrations.'));
    return send(mainMenu('en'));
  }

  // Language first.
  if (TELUGU() && (reply === 'lang_en' || reply === 'lang_te')) {
    s.lang = reply === 'lang_te' ? 'te' : 'en';
    s.state = 'menu';
    await saveSession(admin, s);
    return send(mainMenu(s.lang));
  }
  if (TELUGU() && (!s.lang || reply === 'lang' || /^(language|భాష)$/i.test(body))) {
    s.state = 'start';
    await saveSession(admin, s);
    return send(langPicker());
  }
  const lang = s.lang;
  const L = S[lang];

  // Global commands.
  if (reply === 'menu' || (body && MENU_WORDS.test(body) && s.state !== 'ask_name')) {
    s.state = 'menu'; s.data = {};
    await saveSession(admin, s);
    return send(mainMenu(lang));
  }
  if (reply === 'cancel' || /^(cancel|రద్దు)$/i.test(body)) {
    s.state = 'menu'; s.data = {};
    await saveSession(admin, s);
    return send(buttons(L.cancelled, [{ id: 'menu', title: L.menuBtn }]));
  }
  if (reply === 'team') {
    await notifyTeam(admin, s, s.data.last_text);
    s.state = 'menu';
    await saveSession(admin, s);
    return send(buttons(L.teamOk, [{ id: 'menu', title: L.menuBtn }]));
  }
  if (reply === 'orders') return send(await myOrders(admin, wa, lang));

  if (reply?.startsWith('cat:')) {
    const [, i, p] = reply.split(':');
    s.state = 'menu'; await saveSession(admin, s);
    return send(await categoryMenu(admin, lang, Number(i) || 0, Number(p) || 0));
  }
  if (reply?.startsWith('svc:')) {
    const svc = await getService(admin, reply.slice(4));
    if (!svc) return send(mainMenu(lang));
    return send(serviceCard(svc, lang));
  }
  if (reply?.startsWith('start:')) {
    const svc = await getService(admin, reply.slice(6));
    if (!svc) return send(mainMenu(lang));
    s.state = 'ask_name'; s.data = { service_id: svc.id, files: [] };
    await saveSession(admin, s);
    return send(text(L.askName));
  }

  // Step: name.
  if (s.state === 'ask_name') {
    const name = body.replace(/\s+/g, ' ');
    if (!name || name.length < 2 || name.length > 60 || /\d{4,}/.test(name)) return send(text(L.badName));
    s.data.name = name; s.name = s.name || name;
    s.state = 'docs';
    await saveSession(admin, s);
    const svc = await getService(admin, s.data.service_id);
    return send(docsButtons(lang, L.askDocs(svc ? docList(svc, lang) : '')));
  }

  // Step: documents.
  if (s.state === 'docs') {
    if (media) {
      const files = s.data.files || [];
      if (files.length >= MAX_FILES) return send(docsButtons(lang, L.tooMany));
      try {
        const saved = await saveFile(admin, wa, media);
        if (saved.tooBig) return send(docsButtons(lang, L.tooBig));
        files.push(saved);
        s.data.files = files;
        await saveSession(admin, s);
        return send(docsButtons(lang, L.gotFile(files.length)));
      } catch (e) {
        console.error('[wa-file]', e);
        return send(docsButtons(lang, L.fileFail));
      }
    }
    if (reply === 'done' || /^(done|పూర్తయింది|ok)$/i.test(body)) {
      if (!(s.data.files || []).length) return send(docsButtons(lang, L.needFile));
      try {
        const { app, pay, svc, link } = await placeOrder(admin, s);
        s.state = 'menu'; s.data = { last_order: app.id };
        await saveSession(admin, s);
        const amt = rupees(pay.total);
        if (link?.short_url) return send(linkButton(L.placed(app.reference, field(svc, 'name', lang), amt), L.pay(amt), link.short_url));
        return send(text(L.placedNoPay(app.reference)));
      } catch (e) {
        console.error('[wa-order]', e);
        return send(buttons(L.orderFail, [{ id: 'done', title: L.done }, { id: 'team', title: L.team }]));
      }
    }
    return send(docsButtons(lang, L.notFile));
  }

  // Anything else: remember it (for the team) and show the menu.
  if (body) { s.data.last_text = body.slice(0, 500); await saveSession(admin, s); }
  if (s.state === 'start') { s.state = 'menu'; await saveSession(admin, s); return send(mainMenu(lang)); }
  return send(listMenu(L.unknown, L.menuBtn, mainMenu(lang).interactive.action.sections[0].rows, L.cats));
}

// ---------- status updates we send (need an approved template) ----------
/** Tell a WhatsApp customer their order status changed. Template body example:
 *  "Hello {{1}}, your DocuFast order {{2}} for {{3}} is now: {{4}}. Reply MENU for options." */
export async function sendStatusUpdate(app, send = sendMessage) {
  const wa = app?.form_data?.whatsapp || (app?.customer_mobile ? `91${phone10(app.customer_mobile)}` : null);
  if (!wa) return { sent: 0, reason: 'no-number' };
  const lang = app?.form_data?.language === 'te' ? 'te' : 'en';
  const name = process.env.WHATSAPP_STATUS_TEMPLATE || 'order_update';
  const { template } = await import('./whatsapp.js');
  // One template name, approved in two languages (English "en" and Telugu "te").
  await send(wa, template(name, lang, [
    app.customer_name || 'Customer', app.reference, app.service_name, S[lang].status[app.status] || app.status,
  ]));
  return { sent: 1 };
}

export const _test = { S, phone10, docList, mainMenu, MENU_WORDS };
