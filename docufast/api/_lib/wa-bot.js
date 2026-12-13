// The DocuFast WhatsApp assistant: what it says and does for each customer message.
// Customers can: pick English or Telugu, browse services, see prices and documents needed,
// place an order (name + document photos/PDFs), get a payment link, check their orders,
// or ask for a person. Every order lands in Admin › Orders like an app order (source = whatsapp).
// The same assistant answers Instagram DMs (api/instagram.js): there the customer is "ig:<id>" instead of
// a phone number, files are photos only, orders carry source = instagram, and a one-time "LINK 123456"
// code sent to this WhatsApp bot links the customer's WhatsApp (see instagram.js and migration 019).
import crypto from 'node:crypto';
import { sendMessage, text, buttons, listMenu, linkButton, downloadMedia } from './whatsapp.js';
import { razorpay, makeReceipt } from './core.js';
import { pushToAdmins } from './push.js';
import { sendBrevo, layout, inr, siteBase } from './mail.js';
import { PRINT_BASE, PRINT_MAX_BYTES, PRINT_TYPES, printableShops, uploadPrintFile, createPrintOrder, printRefFor, perPage, listPrintsForPhone } from './wa-print.js';
import { needsPassword, unlockPdf } from './pdf-unlock.js';
import { isIg, igId, igKey, newLinkCode, LINK_TTL_MS, LINK_WORDS, whatsappBotNumber, igLinkedPhone, sendInstagram } from './instagram.js';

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
const ORDER_ROWS = 8; // orders shown by "My orders"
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
    ordersMore: `(Showing your latest ${ORDER_ROWS} orders.)`,
    ordersPartial: 'Some of your orders could not be loaded just now. Please try *My orders* again in a minute.',
    ordersFail: 'Sorry, we could not load your orders right now. Please try again in a minute, or tap *Talk to our team*.',
    print: 'Print', parcel: 'Parcel', to: 'to', pages: (n) => `${n} page${n > 1 ? 's' : ''}`,
    printStatus: { unpaid: 'Not paid', counter: 'Pay at counter', printing: 'Printing', printed: 'Ready to collect', collected: 'Collected', refunded: 'Refunded', expired: 'Expired' },
    parcelStatus: { 'Pending payment': 'Not paid yet', Paid: 'Waiting for drop-off', Received: 'Received at DocuFast' },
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
    ordersMore: `(మీ చివరి ${ORDER_ROWS} ఆర్డర్లు చూపిస్తున్నాం.)`,
    ordersPartial: 'కొన్ని ఆర్డర్లు ఇప్పుడు లోడ్ కాలేదు. ఒక నిమిషం తర్వాత *నా ఆర్డర్లు* మళ్ళీ ప్రయత్నించండి.',
    ordersFail: 'క్షమించండి, మీ ఆర్డర్లు ఇప్పుడు లోడ్ కాలేదు. ఒక నిమిషం తర్వాత మళ్ళీ ప్రయత్నించండి, లేదా *మా టీమ్‌తో మాట్లాడండి* నొక్కండి.',
    print: 'ప్రింట్', parcel: 'పార్సెల్', to: '→', pages: (n) => `${n} పేజీలు`,
    printStatus: { unpaid: 'చెల్లించలేదు', counter: 'కౌంటర్‌లో చెల్లించండి', printing: 'ప్రింట్ అవుతోంది', printed: 'తీసుకెళ్లడానికి సిద్ధం', collected: 'తీసుకున్నారు', refunded: 'రీఫండ్ అయింది', expired: 'గడువు ముగిసింది' },
    parcelStatus: {},
    unknown: 'క్షమించండి, అర్థం కాలేదు. మా సేవలు చూడటానికి *మెనూ* నొక్కండి.',
    status: { Draft: 'చెల్లింపు కోసం వేచి ఉంది', Submitted: 'సమర్పించారు', 'Under Review': 'పరిశీలనలో ఉంది', 'Action Required': 'మీ చర్య అవసరం', Approved: 'ఆమోదించబడింది', Completed: 'పూర్తయింది', Rejected: 'తిరస్కరించబడింది', Cancelled: 'రద్దు చేయబడింది' },
  },
};

// What changes on Instagram (English only): photos instead of PDFs, a typed mobile number, replies in the chat.
const IG = {
  printRow: { id: 'print_help', title: 'Print a photo', description: 'Send a photo, collect the prints at a shop' },
  linkRow: { id: 'link_wa', title: 'Updates on WhatsApp', description: 'Link your WhatsApp for order updates' },
  teamD: 'A person will reply in this chat',
  menu: 'How can we help you today? Pick an option below.',
  unknown: 'Sorry, I did not understand that. Pick an option below.',
  printHelp: () => `🖨️ *Print a photo*\nSend the photo you want printed, right here in this chat. Max 20 MB.\n\nInstagram can't send PDF or Word files. To print one, upload it on our print site: ${PRINT_BASE}\n\nYou choose copies, colour and a shop, pay online, and collect the prints at the shop.`,
  badType: () => `Sorry, here we can print *photos* (JPG/PNG). For a PDF or Word file, upload it on our print site: ${PRINT_BASE}`,
  askMobile: 'Thank you. Please type the *10-digit mobile number* our team can call about this order.',
  badMobile: 'Please type a valid 10-digit mobile number, like 9876543210.',
  askDocs: (docs) => `Thank you. Now send *photos* of these documents, one by one:\n${docs}\n\nWhen you have sent everything, tap *Done*.`,
  needFile: 'Please send at least one photo of your documents first.',
  tooBig: 'This photo is too large (max 10 MB). Please send a smaller photo.',
  notFile: 'Please send a photo of your documents, or tap *Done* when finished.',
  teamOk: 'Thank you! Someone from our team will reply here in this chat soon (Mon–Sat, 10 am – 7 pm).',
  placedNoPay: (ref) => `🎉 Your order is placed! Reference: *${ref}*. Our team will call you on the number you gave shortly.`,
  noOrders: 'We could not find any orders from this Instagram account yet. Send *menu* to place one.',
  linkOffer: (code) => `📲 *Get order updates on WhatsApp*\nInstagram lets us message you only within 24 hours of your last message. To hear from us later (payment received, ready to collect), tap the button below and send the message that opens in WhatsApp.\n\nYour code: ${code} (works for 2 days).`,
  linkBtn: 'Link WhatsApp',
  linkNoBot: 'Sorry, WhatsApp linking is not available right now. Please try again later.',
  linkedAlready: (last4) => `Your WhatsApp number ending ${last4} is already linked ✅. To link a different number, tap the button below.`,
};
// Sent on WhatsApp when a customer links their Instagram.
const LINK = {
  ok: '✅ Linked! Your Instagram orders now show in *My orders* here, and their updates will also come to this WhatsApp chat.',
  bad: 'Sorry, that code is wrong or has expired. Open our Instagram chat and tap *Updates on WhatsApp* to get a new code.',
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

function mainMenu(lang, ig = false) {
  const L = S[lang];
  const rows = [
    ig ? IG.printRow : { id: 'print_help', title: 'Print a document', description: 'Send a PDF or photo, collect the prints at a shop' },
    ...CATS.map(([en, te], i) => ({ id: `cat:${i}:0`, title: lang === 'te' ? te : en })),
    { id: 'orders', title: L.myOrders, description: L.myOrdersD },
    { id: 'team', title: L.team, description: ig ? IG.teamD : L.teamD },
    ...(ig ? [IG.linkRow] : []),
    ...(TELUGU() && !ig ? [{ id: 'lang', title: L.lang, description: L.langD }] : []),
  ];
  const m = listMenu(ig ? IG.menu : L.menu, L.menuBtn, rows, L.cats);
  // WhatsApp lists hold 10 rows; Instagram shows up to 13 quick replies, so it gets them all.
  if (ig) m.interactive.action.sections[0].rows = rows;
  return m;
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
async function saveFile(admin, wa, media, download = downloadMedia) {
  const { buffer, mime } = await download(media.id);
  if (buffer.length > MAX_BYTES) return { tooBig: true };
  const base = media.filename ? safeName(media.filename) : `document.${EXT[mime] || 'bin'}`;
  const path = isIg(wa) ? `instagram/${igId(wa).replace(/\W/g, '')}/${crypto.randomUUID()}-${base}`
    : `whatsapp/${phone10(wa)}/${crypto.randomUUID()}-${base}`;
  const { error } = await admin.storage.from('private-files').upload(path, buffer, { contentType: mime, upsert: false });
  if (error) throw error;
  return { path, label: base };
}

async function placeOrder(admin, s) {
  const svc = await getService(admin, s.data.service_id);
  if (!svc) throw new Error('Service no longer available');
  const ref = `DFI-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
  const files = s.data.files || [];
  const ig = isIg(s.phone);
  const where = ig ? 'Instagram' : 'WhatsApp';
  // On Instagram the customer typed their mobile number (Instagram never shares one).
  const mobile = ig ? s.data.mobile : phone10(s.phone);
  const docPaths = Object.fromEntries(files.map((f, i) => [`${where} file ${i + 1} (${f.label})`, f.path]));
  const { data: app, error } = await admin.from('applications').insert({
    reference: ref, service_id: svc.id, service_name: svc.name, customer_name: s.data.name,
    customer_mobile: mobile, status: 'Draft', source: ig ? 'instagram' : 'whatsapp',
    form_data: ig
      ? { fullName: s.data.name, mobile, instagram: igId(s.phone), language: s.lang, _doc_paths: docPaths }
      : { fullName: s.data.name, mobile: phone10(s.phone), whatsapp: s.phone, language: s.lang, _doc_paths: docPaths },
    documents: Object.keys(docPaths), notes: `Order placed on ${where}`,
  }).select().single();
  if (error) throw error;
  const { data: pay, error: pErr } = await admin.from('payments').insert({
    reference: `PAY-${Date.now().toString().slice(-6)}`, application_id: app.id, application_ref: ref,
    customer_name: s.data.name, service_name: svc.name, status: 'Pending',
  }).select().single();
  if (pErr) throw pErr;

  // Tell the owner straight away (best effort).
  pushToAdmins(admin, { title: `New ${where} order`, body: `${s.data.name} · ${svc.name} · ${files.length} file(s)`, url: `/admin-orders/${app.id}`, tag: `wa-${app.id}` }).catch(() => {});

  let link = null;
  const amount = Math.round(Number(pay.total) * 100);
  if (amount >= 100) {
    link = await razorpay('/payment_links', {
      method: 'POST',
      body: JSON.stringify({
        amount, currency: 'INR', accept_partial: false,
        reference_id: makeReceipt(pay.id),
        description: `${svc.name} – ${ref}`.slice(0, 2048),
        customer: { name: s.data.name, contact: `+91${mobile}` },
        notify: { sms: false, email: false }, reminder_enable: false,
        expire_by: Math.floor(Date.now() / 1000) + 7 * 24 * 3600,
        notes: { payment_row_id: pay.id, application_id: app.id, source: ig ? 'instagram' : 'whatsapp' },
      }),
    });
    await admin.from('payments').update({ razorpay_link_id: link.id }).eq('id', pay.id);
  }
  return { app, pay, svc, link };
}

async function notifyTeam(admin, s, lastText) {
  const who = s.name || 'A customer';
  if (isIg(s.phone)) {
    // Instagram: answer from the Instagram app's inbox (a person replying there has 7 days).
    await pushToAdmins(admin, { title: 'Instagram: customer wants to talk', body: `${who} · reply in the Instagram inbox`, url: '/admin-orders', tag: `ig-team-${igId(s.phone)}` }).catch(() => {});
    if (process.env.MAIL_ADMIN_COPY) {
      await sendBrevo({
        to: process.env.MAIL_ADMIN_COPY, subject: `Instagram: please reply to ${who}`, tags: ['staff', 'instagram'],
        mail: layout({ staff: true, badge: 'Instagram', tone: 'brand', title: 'A customer asked to talk to the team',
          lines: [`Please reply to ${who} in the DocuFast India Instagram inbox.`, lastText ? `Last message: "${String(lastText).slice(0, 300)}"` : ''].filter(Boolean),
          button: { url: 'https://www.instagram.com/direct/inbox/', label: 'Open Instagram inbox' } }),
      }).catch(() => {});
    }
    return;
  }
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

// "My orders": everything this WhatsApp number ordered, like the app's My Orders page:
// document applications, prints (placed here on WhatsApp) and parcels, newest first.
const printState = (o) => (o.collectedAt ? 'collected'
  : ({ pending_payment: 'unpaid', on_hold: 'counter', paid: 'printing', printed: 'printed', refunded: 'refunded', expired: 'expired' }[o.status] || 'printing'));
const rows = (q) => q.then(({ data, error }) => { if (error) throw error; return data || []; });

const failed = (what) => (e) => { console.error(`[wa-orders] ${what}`, e?.status || '', e?.message || e); return null; };
const orderLines = (L, apps, prints, ships) => [
  ...(apps || []).map((a) => ({ key: a.reference, at: a.created_date, line: `• ${a.reference} – ${a.service_name}: *${L.status[a.status] || a.status}*` })),
  ...(prints || []).filter((o) => !o.isTest).map((o) => ({ key: `print:${o.code}`, at: o.createdAt,
    line: `• 🖨️ ${L.print} ${o.code}${o.pages ? ` (${L.pages(o.pages)})` : ''}: *${L.printStatus[printState(o)]}*` })),
  ...(ships || []).map((p) => ({ key: `ship:${p.reference}`, at: p.created_date,
    line: `• 📦 ${L.parcel} ${p.reference}${p.receiver_pin ? ` ${L.to} ${p.receiver_pin}` : ''}: *${L.parcelStatus[p.status] || p.status}*` })),
];

/** Everything one WhatsApp number ordered. lists = [apps, prints, ships]; null = that source failed. */
async function phoneOrders(admin, wa) {
  const p10 = phone10(wa);
  // Match the last 10 digits, so numbers saved as 0XXXXXXXXXX or +91XXXXXXXXXX are found too.
  const like = `%${p10}`;
  return p10.length < 10 ? [[], [], []] : Promise.all([
    rows(admin.from('applications').select('reference,service_name,status,created_date')
      .ilike('customer_mobile', like).order('created_date', { ascending: false }).limit(ORDER_ROWS)).catch(failed('applications')),
    listPrintsForPhone(admin, wa).catch(failed('prints')),
    rows(admin.from('shipments').select('reference,status,receiver_pin,created_date')
      .ilike('sender_phone', like).order('created_date', { ascending: false }).limit(ORDER_ROWS)).catch(failed('shipments')),
  ]);
}

/** Everything one Instagram customer ("ig:<id>") ordered on Instagram: [apps, prints]. */
async function instagramOrders(admin, key) {
  return Promise.all([
    rows(admin.from('applications').select('reference,service_name,status,created_date')
      .eq('source', 'instagram').eq('form_data->>instagram', igId(key)).order('created_date', { ascending: false }).limit(ORDER_ROWS)).catch(failed('ig applications')),
    listPrintsForPhone(admin, key).catch(failed('ig prints')),
  ]);
}

/** The Instagram accounts linked to a WhatsApp number (none if the link table isn't there yet). */
async function linkedIgKeys(admin, wa) {
  try {
    const { data, error } = await admin.from('ig_links').select('ig').eq('phone', String(wa));
    if (error) return [];
    return (data || []).map((r) => igKey(r.ig));
  } catch { return []; }
}

async function myOrders(admin, wa, lang) {
  const L = S[lang];
  const ig = isIg(wa);
  // Instagram: its own orders, plus the linked WhatsApp number's. WhatsApp: its own, plus any linked Instagram's.
  const linkedPhone = ig ? await igLinkedPhone(admin, wa).catch(() => null) : null;
  const [mine, others] = await Promise.all([
    ig ? instagramOrders(admin, wa) : phoneOrders(admin, wa),
    ig ? (linkedPhone ? phoneOrders(admin, linkedPhone).then((l) => [l]) : [])
      : linkedIgKeys(admin, wa).then((keys) => Promise.all(keys.map((k) => instagramOrders(admin, k)))),
  ]);
  const seen = new Set();
  const all = [mine, ...others]
    .flatMap(([apps, prints, ships]) => orderLines(L, apps, prints, ships))
    .filter((r) => (seen.has(r.key) ? false : seen.add(r.key)))
    .sort((x, y) => new Date(y.at) - new Date(x.at));
  // A failed source only counts for the customer's own orders (a linked account's failure stays quiet).
  const partial = (ig ? [mine, ...others] : [mine]).some((l) => l.some((r) => r === null));
  if (!all.length) return text(partial ? L.ordersFail : (ig ? IG.noOrders : L.noOrders));
  const shown = all.slice(0, ORDER_ROWS).map((r) => r.line);
  if (all.length > ORDER_ROWS) shown.push(L.ordersMore);
  return text(L.orders(shown.join('\n')) + (partial ? `\n\n${L.ordersPartial}` : ''));
}

// ---------- the conversation ----------
/** The main menu with another message on top (e.g. "Sorry, I did not understand that"). */
function menuWith(body, lang, ig) {
  const L = S[lang];
  const rows = mainMenu(lang, ig).interactive.action.sections[0].rows;
  const m = listMenu(body, L.menuBtn, rows, L.cats);
  if (ig) m.interactive.action.sections[0].rows = rows;
  return m;
}

/** WhatsApp: "LINK 123456" sent from the customer's own WhatsApp links their Instagram (see instagram.js). */
async function linkFromWhatsApp(admin, wa, code) {
  try {
    const { data } = await admin.from('ig_links').select('ig, code_expires').eq('code', code).maybeSingle();
    if (!data || !data.code_expires || new Date(data.code_expires) < new Date()) return buttons(LINK.bad, [{ id: 'menu', title: S.en.menuBtn }]);
    const { error } = await admin.from('ig_links').update({ phone: String(wa), code: null, code_expires: null, linked_at: new Date().toISOString() }).eq('ig', data.ig);
    if (error) throw error;
    return buttons(LINK.ok, [{ id: 'orders', title: S.en.myOrders }, { id: 'menu', title: S.en.menuBtn }]);
  } catch (e) {
    console.error('[ig-link]', e?.message || e);
    return buttons(LINK.bad, [{ id: 'menu', title: S.en.menuBtn }]);
  }
}

/** Instagram: a fresh code and the "Link WhatsApp" button (wa.me link with "LINK 123456" typed in). */
async function linkOffer(admin, key) {
  const number = await whatsappBotNumber();
  if (!number) return text(IG.linkNoBot);
  let code = null;
  for (let i = 0; i < 3 && !code; i++) {
    const c = newLinkCode();
    const { error } = await admin.from('ig_links').upsert({ ig: igId(key), code: c, code_expires: new Date(Date.now() + LINK_TTL_MS).toISOString() }, { onConflict: 'ig' });
    if (!error) code = c;
    else if (!/duplicate|unique/i.test(error.message || '')) { console.error('[ig-link] code', error.message); break; }
  }
  if (!code) return text(IG.linkNoBot);
  return linkButton(IG.linkOffer(code), IG.linkBtn, `https://wa.me/${number}?text=${encodeURIComponent(`LINK ${code}`)}`);
}

/**
 * Handle one incoming WhatsApp message (or an Instagram one, turned into WhatsApp's shape by instagram.js).
 * send(msgObject) defaults to the real WhatsApp API. io.download fetches a customer's file (default WhatsApp).
 */
export async function handleIncoming(admin, msg, contactName, send = (m) => sendMessage(msg.from, m), io = {}) {
  const wa = msg.from;
  const ig = isIg(wa);
  const download = io.download || downloadMedia;
  const s = await loadSession(admin, wa);
  if (contactName && !s.name) s.name = contactName;
  s.data = s.data || {};

  const reply = msg.interactive?.button_reply?.id || msg.interactive?.list_reply?.id || msg.button?.payload || null;
  const body = msg.type === 'text' ? String(msg.text?.body || '').trim() : '';
  const media = msg.type === 'image' ? msg.image : msg.type === 'document' ? msg.document : null;

  // WhatsApp: a customer linking their Instagram ("LINK 123456").
  const linkCode = !ig && body ? LINK_WORDS.exec(body)?.[1] : null;
  if (linkCode) return send(await linkFromWhatsApp(admin, wa, linkCode));

  // English only while Telugu is on hold (Instagram is English only).
  if ((!TELUGU() || ig) && s.lang !== 'en') { s.lang = 'en'; if (s.state === 'start') s.state = 'menu'; }
  if ((!TELUGU() || ig) && !s.data.welcomed && s.state === 'menu' && !reply && !media) {
    s.data.welcomed = true;
    await saveSession(admin, s);
    await send(text('Welcome to *DocuFast India* 👋\nWe help you with passports, PAN, certificates, property and legal documents, and business registrations.'));
    return send(mainMenu('en', ig));
  }

  // Language first.
  if (TELUGU() && !ig && (reply === 'lang_en' || reply === 'lang_te')) {
    s.lang = reply === 'lang_te' ? 'te' : 'en';
    s.state = 'menu';
    await saveSession(admin, s);
    return send(mainMenu(s.lang));
  }
  if (TELUGU() && !ig && (!s.lang || reply === 'lang' || /^(language|భాష)$/i.test(body))) {
    s.state = 'start';
    await saveSession(admin, s);
    return send(langPicker());
  }
  const lang = s.lang;
  const L = S[lang];

  // Global commands.
  if (reply === 'menu' || (body && MENU_WORDS.test(body) && s.state !== 'ask_name' && s.state !== 'ask_mobile' && !(s.state === 'print_copies' && /^\d+$/.test(body)) && !(s.state === 'print_password' && !/^(menu|hi|hello)$/i.test(body)))) {
    s.state = 'menu'; s.data = {};
    await saveSession(admin, s);
    return send(mainMenu(lang, ig));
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
    return send(buttons(ig ? IG.teamOk : L.teamOk, [{ id: 'menu', title: L.menuBtn }]));
  }
  if (reply === 'orders') return send(await myOrders(admin, wa, lang));
  if (ig && reply === 'link_wa') {
    const linked = await igLinkedPhone(admin, wa).catch(() => null);
    if (linked) await send(text(IG.linkedAlready(String(linked).slice(-4))));
    return send(await linkOffer(admin, wa));
  }

  if (reply?.startsWith('cat:')) {
    const [, i, p] = reply.split(':');
    s.state = 'menu'; await saveSession(admin, s);
    return send(await categoryMenu(admin, lang, Number(i) || 0, Number(p) || 0));
  }
  if (reply?.startsWith('svc:')) {
    const svc = await getService(admin, reply.slice(4));
    if (!svc) return send(mainMenu(lang, ig));
    return send(serviceCard(svc, lang));
  }
  if (reply?.startsWith('start:')) {
    const svc = await getService(admin, reply.slice(6));
    if (!svc) return send(mainMenu(lang, ig));
    s.state = 'ask_name'; s.data = { service_id: svc.id, files: [] };
    await saveSession(admin, s);
    return send(text(L.askName));
  }

  // ---------- printing ----------
  if (reply === 'print_help') return send(text(ig ? IG.printHelp() : P.help));
  if (await handlePrint(admin, s, { reply, body, media }, send, download)) return;

  // Step: name.
  if (s.state === 'ask_name') {
    const name = body.replace(/\s+/g, ' ');
    if (!name || name.length < 2 || name.length > 60 || /\d{4,}/.test(name)) return send(text(L.badName));
    s.data.name = name; s.name = s.name || name;
    if (ig) {
      // Instagram never shares a phone number: ask for one the team can call.
      s.state = 'ask_mobile';
      await saveSession(admin, s);
      return send(text(IG.askMobile));
    }
    s.state = 'docs';
    await saveSession(admin, s);
    const svc = await getService(admin, s.data.service_id);
    return send(docsButtons(lang, L.askDocs(svc ? docList(svc, lang) : '')));
  }

  // Step (Instagram): mobile number.
  if (s.state === 'ask_mobile') {
    const digits = body.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) return send(text(IG.badMobile));
    s.data.mobile = digits;
    s.state = 'docs';
    await saveSession(admin, s);
    const svc = await getService(admin, s.data.service_id);
    return send(docsButtons(lang, IG.askDocs(svc ? docList(svc, lang) : '')));
  }

  // Step: documents.
  if (s.state === 'docs') {
    if (media) {
      const files = s.data.files || [];
      if (files.length >= MAX_FILES) return send(docsButtons(lang, L.tooMany));
      try {
        const saved = await saveFile(admin, wa, media, download);
        if (saved.tooBig) return send(docsButtons(lang, ig ? IG.tooBig : L.tooBig));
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
      if (!(s.data.files || []).length) return send(docsButtons(lang, ig ? IG.needFile : L.needFile));
      try {
        const { app, pay, svc, link } = await placeOrder(admin, s);
        s.state = 'menu'; s.data = { last_order: app.id };
        await saveSession(admin, s);
        const amt = rupees(pay.total);
        if (link?.short_url) await send(linkButton(L.placed(app.reference, field(svc, 'name', lang), amt), L.pay(amt), link.short_url));
        else await send(text(ig ? IG.placedNoPay(app.reference) : L.placedNoPay(app.reference)));
        // Instagram: offer WhatsApp updates, unless already linked.
        if (ig) {
          try {
            if (!(await igLinkedPhone(admin, wa))) await send(await linkOffer(admin, wa));
          } catch (e) { console.error('[ig-link] offer', e?.message); }
        }
        return;
      } catch (e) {
        console.error('[wa-order]', e);
        return send(buttons(L.orderFail, [{ id: 'done', title: L.done }, { id: 'team', title: L.team }]));
      }
    }
    return send(docsButtons(lang, ig ? IG.notFile : L.notFile));
  }

  // Anything else: remember it (for the team) and show the menu.
  if (body) { s.data.last_text = body.slice(0, 500); await saveSession(admin, s); }
  if (s.state === 'start') { s.state = 'menu'; await saveSession(admin, s); return send(mainMenu(lang, ig)); }
  return send(menuWith(ig ? IG.unknown : L.unknown, lang, ig));
}

// ---------- printing on WhatsApp ----------
// Customer sends a PDF / Word file / photo -> copies -> B&W or colour -> one or both sides -> shop
// -> the print system makes the order and we send its pay link. After payment the print system
// puts it in the shop's print queue and messages back here (api/print-push.js) when it is printed.
const P = {
  help: '🖨️ *Print a document*\nSend the *PDF, Word (.docx) file or photo* you want printed, right here in this chat. Max 20 MB.\n\nYou choose copies, colour and a shop, pay online, and collect the prints at the shop.',
  got: (n) => `📄 Got *${n}*.\nHow many copies do you want printed?`,
  copiesOther: 'Type the number of copies (1–100).',
  badCopies: 'Please type a number from 1 to 100.',
  color: 'Black & white or colour?',
  sides: 'Print on one side of the paper, or both sides?',
  shop: (rows) => `Where do you want to collect your prints?\n\n${rows}`,
  noShop: 'Sorry, no DocuFast print shop is taking orders right now (shops are closed or the printer is off). Please try again later.',
  noColorShop: 'Sorry, the shops open right now print *black & white only*. Do you want it in black & white?',
  noDuplexShop: 'Sorry, the shops open right now print on *one side only*. Do you want it printed on one side?',
  badType: 'Sorry, we can print *PDF*, *Word (.docx)* files and *photos* (JPG/PNG). Please send one of those.',
  tooBig: 'This file is too large to print from WhatsApp (max 20 MB). Please send a smaller file.',
  working: '⏳ Counting the pages and preparing your order…',
  fail: 'Sorry, we could not place your print order. Please try again, or tap *Talk to our team*.',
  locked: 'This PDF is locked with a password, so we can\'t print it from WhatsApp yet.\n\nPlease open it on your phone with its password, save/print it as a new PDF, and send that file here. Or tap *Talk to our team* and we\'ll help.\n\n_e-Aadhaar password = first 4 letters of your name in CAPITALS + birth year, e.g. RAVI1998._',
  askPassword: (name) => `🔒 *${name}* is locked with a password.\n\nPlease *type the PDF's password* here and we'll unlock it for printing. We use it only once and never save it.\n\n_e-Aadhaar password = first 4 letters of your name in CAPITALS + birth year, e.g. RAVI1998._`,
  wrongPassword: (left) => `❌ That password didn't open the file. Check the CAPITAL letters and try again (${left} ${left === 1 ? 'try' : 'tries'} left).`,
  unlocked: '✅ Unlocked. How many copies do you want printed?',
  tooManyTries: 'Sorry, the password didn\'t work 3 times. Please check the password and send the PDF again, or open it on your phone, save it as a new PDF and send that. Or tap *Talk to our team*.',
  paper: (from) => `Which paper?\n\n• *Normal paper*\n• *Glossy photo paper*${from ? ` (from ${from} per page)` : ''}: shiny photo finish`,
  placed: (o, shop, c) => `🧾 *Print order ${o.code}*\n\n📄 ${o.pages} page${o.pages > 1 ? 's' : ''} × ${c.copies} cop${c.copies > 1 ? 'ies' : 'y'}\n🎨 ${c.colorMode === 'color' ? 'Colour' : 'Black & white'}, ${c.duplex ? 'both sides' : 'one side'}${c.paper === 'glossy' ? ', glossy photo paper' : ''}\n🏪 Collect at: *${shop}*\n💰 Total: *${perPage(o.amount)}*\n\nPay with the button below (UPI, card or net banking) within 2 hours. As soon as you pay, your file goes to the shop's printer and we message you when it is ready. Your file is deleted after printing.`,
  pay: (amt) => `Pay ${amt}`,
};
const MAX_COPIES = 100;
const printFlow = (st) => typeof st === 'string' && st.startsWith('print_');

async function askShop(s, send) {
  let all = [];
  try { all = await printableShops(); } catch (e) { console.error('[wa-print] shops', e); }
  // Only shops whose printer can do what the customer chose (colour, both sides).
  const wantColor = s.data.print.colorMode === 'color', wantDuplex = !!s.data.print.duplex;
  const wantGlossy = s.data.print.paper === 'glossy';
  const shops = all.filter((sh) => (!wantColor || sh.can?.color !== false) && (!wantDuplex || sh.can?.duplex !== false) && (!wantGlossy || sh.prices?.glossy));
  if (all.length && !shops.length) {
    // Shops are open, but none can print this: offer the choice they can.
    if (wantColor && all.some((sh) => sh.can?.color !== false) === false) {
      s.state = 'print_color'; s.data.print.colorMode = null;
      return { state: s, msg: buttons(P.noColorShop, [{ id: 'pm:bw', title: 'Black & white' }, { id: 'cancel', title: 'Cancel' }]) };
    }
    s.state = 'print_sides'; s.data.print.duplex = null;
    return { state: s, msg: buttons(P.noDuplexShop, [{ id: 'ps:1', title: 'One side' }, { id: 'cancel', title: 'Cancel' }]) };
  }
  if (!shops.length) {
    s.state = 'menu'; s.data = {};
    return { state: s, msg: buttons(P.noShop, [{ id: 'team', title: S.en.team }, { id: 'menu', title: S.en.menuBtn }]) };
  }
  const isColor = s.data.print.colorMode === 'color';
  const rows = shops.slice(0, 9).map((sh) => {
    const pr = sh.prices || {};
    const glossyPick = s.data.print.paper === 'glossy';
    const price = glossyPick ? pr.glossy : isColor ? pr.color : pr.bw;
    return { id: `pshop:${sh.slug}`, title: sh.name, description: [`${glossyPick ? 'Glossy' : isColor ? 'Colour' : 'B&W'} ${perPage(price)}/page`, sh.area || sh.city || ''].filter(Boolean).join(' · ') };
  });
  s.state = 'print_shop';
  s.data.print.shops = Object.fromEntries(shops.slice(0, 9).map((sh) => [sh.slug, sh.name]));
  return { state: s, msg: listMenu(P.shop(isIg(s.phone) ? 'Pick a shop below.' : 'Tap *Shops* and pick one.'), 'Shops', [...rows, { id: 'cancel', title: 'Cancel' }], 'Print shops') };
}

/** True when the message belonged to a print order (and was answered). */
async function handlePrint(admin, s, { reply, body, media }, send, download = downloadMedia) {
  const save = () => saveSession(admin, s);
  const out = async (m) => { await send(m); return true; };
  // A file outside a service order starts a print order (even in the middle of another print order).
  if (media && s.state !== 'docs') {
    const mime = String(media.mime_type || '').split(';')[0];
    if (!PRINT_TYPES[mime]) return out(text(isIg(s.phone) ? IG.badType() : P.badType));
    if (Number(media.file_size) > PRINT_MAX_BYTES) return out(text(P.tooBig));
    const name = media.filename ? safeName(media.filename) : `photo.${PRINT_TYPES[mime]}`;
    s.data = { print: { media_id: media.id, mime, filename: name, image: mime.startsWith('image/') } };
    // A PDF that needs a password: ask for it now, before any other question.
    if (mime === 'application/pdf') {
      try {
        const { buffer } = await download(media.id);
        if (await needsPassword(buffer)) {
          s.state = 'print_password'; s.data.print.tries = 0; await save();
          return out(buttons(P.askPassword(name), [{ id: 'cancel', title: 'Cancel' }]));
        }
      } catch (e) { console.error('[wa-print] lock check', e?.message); }
    }
    s.state = 'print_copies';
    await save();
    return out(buttons(P.got(name), [{ id: 'pc:1', title: '1 copy' }, { id: 'pc:2', title: '2 copies' }, { id: 'pc:more', title: 'More copies' }]));
  }
  if (!printFlow(s.state) || !s.data?.print) return false;
  const pr = s.data.print;

  if (s.state === 'print_password') {
    if (!body) return out(buttons(P.askPassword(pr.filename), [{ id: 'cancel', title: 'Cancel' }]));
    let r;
    try {
      const { buffer } = await download(pr.media_id);
      r = await unlockPdf(buffer, body);   // the password lives only in this call
    } catch (e) { console.error('[wa-print] unlock', e?.message); r = { ok: false, error: 'download' }; }
    if (r.ok) {
      try {
        pr.blob_url = await uploadPrintFile(r.buffer, pr.filename, 'application/pdf');
      } catch (e) {
        console.error('[wa-print] unlocked upload', e?.message);
        s.state = 'menu'; s.data = {}; await save();
        return out(buttons(P.fail, [{ id: 'team', title: S.en.team }, { id: 'menu', title: S.en.menuBtn }]));
      }
      delete pr.tries; s.state = 'print_copies'; await save();
      return out(buttons(P.unlocked, [{ id: 'pc:1', title: '1 copy' }, { id: 'pc:2', title: '2 copies' }, { id: 'pc:more', title: 'More copies' }]));
    }
    if (!r.needsPassword) {
      s.state = 'menu'; s.data = {}; await save();
      return out(buttons(P.locked, [{ id: 'team', title: S.en.team }, { id: 'menu', title: S.en.menuBtn }]));
    }
    pr.tries = (pr.tries || 0) + 1;
    if (pr.tries >= 3) {
      s.state = 'menu'; s.data = {}; await save();
      return out(buttons(P.tooManyTries, [{ id: 'team', title: S.en.team }, { id: 'menu', title: S.en.menuBtn }]));
    }
    await save();
    return out(buttons(P.wrongPassword(3 - pr.tries), [{ id: 'cancel', title: 'Cancel' }]));
  }
  if (s.state === 'print_copies') {
    if (reply === 'pc:more') return out(text(P.copiesOther));
    const n = reply?.startsWith('pc:') ? Number(reply.slice(3)) : Number(body);
    if (!Number.isInteger(n) || n < 1 || n > MAX_COPIES) return out(text(P.badCopies));
    pr.copies = n; s.state = 'print_color'; await save();
    return out(buttons(P.color, [{ id: 'pm:bw', title: 'Black & white' }, { id: 'pm:color', title: 'Colour' }, { id: 'cancel', title: 'Cancel' }]));
  }
  if (s.state === 'print_color') {
    if (reply !== 'pm:bw' && reply !== 'pm:color') return out(buttons(P.color, [{ id: 'pm:bw', title: 'Black & white' }, { id: 'pm:color', title: 'Colour' }, { id: 'cancel', title: 'Cancel' }]));
    if (reply === 'pm:color') {
      // Say it now if no open shop can print colour (instead of after the next question).
      const open = await printableShops().catch(() => []);
      if (open.length && !open.some((sh) => sh.can?.color !== false)) return out(buttons(P.noColorShop, [{ id: 'pm:bw', title: 'Black & white' }, { id: 'cancel', title: 'Cancel' }]));
    }
    pr.colorMode = reply === 'pm:color' ? 'color' : 'bw';
    if (pr.image) {
      pr.duplex = false;
      // Photos: offer glossy photo paper when an open shop has it.
      const open = await printableShops().catch(() => []);
      const glossy = open.filter((sh) => sh.prices?.glossy && (pr.colorMode !== 'color' || sh.can?.color !== false));
      if (glossy.length) {
        s.state = 'print_paper'; await save();
        const from = Math.min(...glossy.map((sh) => sh.prices.glossy));
        return out(buttons(P.paper(perPage(from)), [{ id: 'pp:plain', title: 'Normal paper' }, { id: 'pp:glossy', title: 'Glossy photo paper' }, { id: 'cancel', title: 'Cancel' }]));
      }
      const r = await askShop(s, send); await save(); return out(r.msg);
    }
    s.state = 'print_sides'; await save();
    return out(buttons(P.sides, [{ id: 'ps:1', title: 'One side' }, { id: 'ps:2', title: 'Both sides' }, { id: 'cancel', title: 'Cancel' }]));
  }
  if (s.state === 'print_paper') {
    if (reply !== 'pp:plain' && reply !== 'pp:glossy') return out(buttons(P.paper(''), [{ id: 'pp:plain', title: 'Normal paper' }, { id: 'pp:glossy', title: 'Glossy photo paper' }, { id: 'cancel', title: 'Cancel' }]));
    pr.paper = reply === 'pp:glossy' ? 'glossy' : null;
    const r = await askShop(s, send); await save(); return out(r.msg);
  }
  if (s.state === 'print_sides') {
    if (reply !== 'ps:1' && reply !== 'ps:2') return out(buttons(P.sides, [{ id: 'ps:1', title: 'One side' }, { id: 'ps:2', title: 'Both sides' }, { id: 'cancel', title: 'Cancel' }]));
    if (reply === 'ps:2') {
      const open = await printableShops().catch(() => []);
      const fits = (sh) => sh.can?.duplex !== false && (pr.colorMode !== 'color' || sh.can?.color !== false);
      if (open.length && !open.some(fits)) return out(buttons(P.noDuplexShop, [{ id: 'ps:1', title: 'One side' }, { id: 'cancel', title: 'Cancel' }]));
    }
    pr.duplex = reply === 'ps:2';
    const r = await askShop(s, send); await save(); return out(r.msg);
  }
  if (s.state === 'print_shop') {
    const slug = reply?.startsWith('pshop:') ? reply.slice(6) : null;
    if (!slug || !pr.shops?.[slug]) { const r = await askShop(s, send); await save(); return out(r.msg); }
    await send(text(P.working));
    try {
      let blobUrl = pr.blob_url || null;   // already uploaded (a PDF the customer unlocked with its password)
      if (!blobUrl) {
        const { buffer, mime } = await download(pr.media_id);
        if (buffer.length > PRINT_MAX_BYTES) { s.state = 'menu'; s.data = {}; await save(); return out(text(P.tooBig)); }
        blobUrl = await uploadPrintFile(buffer, pr.filename, PRINT_TYPES[mime] ? mime : pr.mime);
      }
      const appRef = await printRefFor(admin, s.phone);
      const o = await createPrintOrder({ blobUrl, filename: pr.filename, copies: pr.copies, colorMode: pr.colorMode, duplex: !!pr.duplex, shopSlug: slug, appRef, paper: pr.paper === 'glossy' ? 'glossy' : undefined });
      const shop = pr.shops[slug];
      s.state = 'menu'; s.data = { last_print: o.code };
      await save();
      return out(linkButton(P.placed(o, shop, pr), P.pay(perPage(o.amount)), o.payUrl));
    } catch (e) {
      console.error('[wa-print] order', e?.status, e?.message);
      if (e?.code === 'pdf_password' || /password/i.test(String(e?.message || ''))) {
        // Trying again with the same locked file can never work: ask for an unlocked copy instead.
        s.state = 'menu'; s.data = {}; await save();
        return out(buttons(P.locked, [{ id: 'team', title: S.en.team }, { id: 'menu', title: S.en.menuBtn }]));
      }
      const msg = e?.userFacing ? `Sorry: ${e.message}` : P.fail;
      return out(buttons(msg, [{ id: `pshop:${slug}`, title: 'Try again' }, { id: 'team', title: S.en.team }, { id: 'cancel', title: 'Cancel' }]));
    }
  }
  return false;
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

export const _test = { S, IG, phone10, docList, mainMenu, MENU_WORDS, myOrders, linkFromWhatsApp, linkOffer };

/** A print order update (paid, printed, rider…) for a WhatsApp customer. Inside WhatsApp's 24-hour
 *  window a normal message is free; outside it Meta only allows an approved template, so we fall
 *  back to the order_update template. */
export async function printUpdateOnWhatsApp(phone, { title, body }, send = sendMessage) {
  try {
    await send(phone, buttons(`*${title}*\n${body}`, [{ id: 'menu', title: S.en.menuBtn }]));
    return { sent: 1 };
  } catch (e) {
    try {
      const { template } = await import('./whatsapp.js');
      const code = (String(body).match(/\b[A-HJ-NP-Z2-9]{6}\b/) || [''])[0] || '-';
      await send(phone, template(process.env.WHATSAPP_STATUS_TEMPLATE || 'order_update', 'en', ['Customer', code, 'Printing', title]));
      return { sent: 1, template: true };
    } catch (e2) {
      console.error('[wa-print] update failed', e?.message, e2?.message);
      return { sent: 0, reason: 'whatsapp-failed' };
    }
  }
}

// ---------- updates for Instagram customers ----------
// Instagram lets us message a customer only within 24 hours of their last message. So we try Instagram
// first; if Meta refuses, the update goes to the WhatsApp number the customer linked (if any).

/** Any order update to an Instagram customer ("ig:<id>"): Instagram first, then their linked WhatsApp. */
export async function updateInstagramCustomer(admin, key, msg, { viaWhatsApp } = {}) {
  try {
    await sendInstagram(key, msg);
    return { sent: 1, via: 'instagram' };
  } catch (e) {
    console.warn('[ig-update] instagram', e?.status || '', e?.message);
    const phone = await igLinkedPhone(admin, key).catch(() => null);
    if (!phone || !viaWhatsApp) return { sent: 0, reason: phone ? 'instagram-failed' : 'not-linked' };
    try { return { ...(await viaWhatsApp(phone)), via: 'whatsapp' }; } catch (e2) {
      console.error('[ig-update] whatsapp', e2?.message);
      return { sent: 0, reason: 'whatsapp-failed' };
    }
  }
}

/** A print order update (paid, printed…) for a print placed on Instagram. */
export const printUpdateOnInstagram = (admin, key, { title, body }) => updateInstagramCustomer(admin, key,
  buttons(`*${title}*\n${body}`, [{ id: 'menu', title: S.en.menuBtn }]),
  { viaWhatsApp: (phone) => printUpdateOnWhatsApp(phone, { title, body }) });

/** A document order's new status, for an order placed on Instagram. */
export const statusUpdateOnInstagram = (admin, app) => updateInstagramCustomer(admin, igKey(app.form_data?.instagram),
  buttons(`Hello ${app.customer_name || 'there'}, your DocuFast order ${app.reference} for ${app.service_name} is now: *${S.en.status[app.status] || app.status}*.`, [{ id: 'orders', title: S.en.myOrders }, { id: 'menu', title: S.en.menuBtn }]),
  { viaWhatsApp: (phone) => sendStatusUpdate({ ...app, form_data: { ...app.form_data, whatsapp: phone, language: 'en' } }) });

/** "Payment received" for a document order placed on Instagram. */
export const paymentOnInstagram = (admin, app, total) => updateInstagramCustomer(admin, igKey(app.form_data?.instagram),
  text(`✅ Payment of ₹${total} received (${app.reference}). Your ${app.service_name} order is now with our team for review. We will update you at every step.`),
  { viaWhatsApp: (phone) => sendMessage(phone, text(`✅ Payment of ₹${total} received (${app.reference}). Your ${app.service_name} order is now with our team for review. We will update you at every step.`)).then(() => ({ sent: 1 })) });
