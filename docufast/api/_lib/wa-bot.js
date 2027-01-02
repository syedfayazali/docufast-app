// The DocuFast WhatsApp assistant: what it says and does for each customer message.
// Customers can: pick English or Telugu, browse services, see prices and documents needed,
// place an order (name + document photos/PDFs), get a payment link, check their orders,
// or ask for a person. Every order lands in Admin › Orders like an app order (source = whatsapp).
// The same assistant answers Instagram DMs (api/instagram.js): there the customer is "ig:<id>" instead of
// a phone number, files are photos only, orders carry source = instagram, and a one-time "LINK 123456"
// code sent to this WhatsApp bot links the customer's WhatsApp (see instagram.js and migration 019).
import crypto from 'node:crypto';
import { SHARE_TEXT } from '../../src/lib/shareRate.js';
import { fuzzyFilter, serviceFields } from './fuzzySearch.js';
import { sendMessage, text, buttons, listMenu, linkButton, downloadMedia, uploadMedia } from './whatsapp.js';
import { razorpay, makeReceipt, rateLimit } from './core.js';
import { pushToAdmins } from './push.js';
import { sendBrevo, layout, inr, siteBase } from './mail.js';
import { PRINT_BASE, PRINT_MAX_BYTES, PRINT_TYPES, printableShops, shopCities, uploadPrintFile, createPrintOrder, ratePrintOrder, printRefFor, perPage, listPrintsForPhone, deliveryQuote, sendFeedback, startScanAt } from './wa-print.js';
import { jpegInfo, passportSheet, copySheet, collageSheets, collagePer } from './wa-sheet.js';
import { printFormId, formMessage, formAnswer, markFormBroken, opt, optD, FORM_KEY, FORM_KEY_V2, FORM_KEY_V4, v4On } from './wa-flow.js';
import { KINDS, loadSettings, openDays, book, upcomingFor, fmtFull, slotInstant } from './wa-appt.js';
import { summarize, logMessage, isPaused, setPause } from './wa-inbox.js';
import { TRANSLATION_WORDS, myTranslations } from './wa-translation.js';
import { businessInfo } from '../../src/lib/businessInfo.js';
import { periodOf, resolveLook, greetingFor, owlLine } from '../../src/lib/homeLookCore.js';
import { needsPassword, unlockPdf } from './pdf-unlock.js';
import { isIg, igId, igKey, newLinkCode, LINK_TTL_MS, LINK_WORDS, whatsappBotNumber, igLinkedPhone, sendInstagram, igFollows, IG_PROFILE_URL } from './instagram.js';

// Built-in categories, used only if the database can't be read.
// The real list (order, Telugu name, hidden ones) is the categories table, edited in the app's Service Editor.
export const CATS = [
  ['Passport', 'పాస్‌పోర్ట్'],
  ['PAN & ID Cards', 'పాన్ & ఐడీ కార్డులు'],
  ['Certificates', 'సర్టిఫికెట్లు'],
  ['Property Documents', 'ఆస్తి పత్రాలు'],
  ['Legal Documents', 'లీగల్ డాక్యుమెంట్లు'],
  ['Abroad & NRI Services', 'విదేశీ & NRI సేవలు'],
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
    svc: (n, d, price, docs, gov, later) => `*${n}*\n${d}\n\n💰 DocuFast charge: *${price}*\n${gov ? `(Official fee about ${gov} is separate and is paid by you directly to the department.)` : '(Any official fee is separate and is paid by you directly to the department. We tell you the exact amount first.)'}${later ? '\n✅ No payment when you order: we check your documents first, then send you the payment link.' : ''}\n\n${docs}`,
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
    placedCheck: (ref, svc) => `🎉 Your order is received!\n\n*Reference:* ${ref}\n*Service:* ${svc}\n\nNo payment now. Our team checks your documents and details first, then sends you the payment link here.`,
    askDetails: (list) => `Thank you. Now please *type these details* in one message:\n${list}\n\n(Please do not send passwords or bank PINs.)`,
    badDetails: 'Please type the details in one message (at least a few words).',
    payAsk: (ref, svc, amt) => `✅ Your documents are checked.\n\n*Reference:* ${ref}\n*Service:* ${svc}\n*Amount:* ${amt}\n\nPay securely with the button below. Our team starts work as soon as the payment is confirmed.`,
    docsHead: '📄 *Documents to send (photo or PDF):*', typeHead: '✍️ *Details you type in the chat:*', officeHead: '🏢 *At the office (nothing to send):*',
    orderFail: 'Sorry, something went wrong while placing your order. Please try again, or tap *Talk to our team*.',
    teamOk: 'Thank you! Someone from our team will reply here in this chat soon (Mon–Sat, 10 am – 7 pm).',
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
    status: { Draft: 'Waiting for payment', Checking: 'Being checked by our team', Submitted: 'Submitted', 'Under Review': 'Under review', 'Action Required': 'Action needed from you', Approved: 'Approved', Completed: 'Completed', Rejected: 'Rejected', Cancelled: 'Cancelled' },
  },
  te: {
    pickLang: '*డాక్యుఫాస్ట్ ఇండియా*కు స్వాగతం 👋\nపాస్‌పోర్ట్, పాన్, సర్టిఫికెట్లు, ఆస్తి, లీగల్ డాక్యుమెంట్లు, వ్యాపార రిజిస్ట్రేషన్లలో మేము సహాయం చేస్తాం.\n\nదయచేసి మీ భాష ఎంచుకోండి.',
    menu: 'ఈ రోజు మీకు ఎలా సహాయం చేయగలం? *మెనూ* నొక్కి సేవ విభాగం ఎంచుకోండి.',
    menuBtn: 'మెనూ', cats: 'సేవల విభాగాలు', myOrders: 'నా ఆర్డర్లు', myOrdersD: 'మీ ఆర్డర్ల స్టేటస్',
    team: 'టీమ్‌తో మాట్లాడండి', teamD: 'మా వ్యక్తి మిమ్మల్ని సంప్రదిస్తారు', lang: 'భాష మార్చండి', langD: 'English / తెలుగు',
    pickSvc: (c) => `*${c}*\nధర, కావలసిన పత్రాలు చూడటానికి సేవను ఎంచుకోండి.`,
    more: 'మరిన్ని సేవలు', moreD: 'తర్వాతి సేవలు చూడండి', back: 'విభాగాలకు వెనక్కి', servicesBtn: 'సేవలు',
    svc: (n, d, price, docs, gov, later) => `*${n}*\n${d}\n\n💰 డాక్యుఫాస్ట్ ఛార్జీ: *${price}*\n${gov ? `(ప్రభుత్వ ఫీజు సుమారు ${gov} వేరు, మీరే నేరుగా శాఖకు చెల్లిస్తారు.)` : '(ప్రభుత్వ ఫీజు ఏదైనా ఉంటే అది వేరు, మీరే నేరుగా శాఖకు చెల్లిస్తారు. ఖచ్చితమైన మొత్తం ముందే చెబుతాం.)'}${later ? '\n✅ ఆర్డర్ చేసేటప్పుడు చెల్లింపు లేదు: ముందు మీ పత్రాలు పరిశీలించి, తర్వాత చెల్లింపు లింక్ పంపుతాం.' : ''}\n\n${docs}`,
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
    placedCheck: (ref, svc) => `🎉 మీ ఆర్డర్ అందింది!\n\n*రిఫరెన్స్:* ${ref}\n*సేవ:* ${svc}\n\nఇప్పుడు చెల్లింపు అవసరం లేదు. మా టీమ్ ముందు మీ పత్రాలు, వివరాలు పరిశీలించి, తర్వాత ఇక్కడే చెల్లింపు లింక్ పంపుతుంది.`,
    askDetails: (list) => `ధన్యవాదాలు. ఇప్పుడు ఈ *వివరాలను ఒకే మెసేజ్‌లో టైప్ చేయండి*:\n${list}\n\n(పాస్‌వర్డ్‌లు, బ్యాంక్ PINలు పంపకండి.)`,
    badDetails: 'దయచేసి వివరాలను ఒకే మెసేజ్‌లో టైప్ చేయండి (కొన్ని పదాలైనా).',
    payAsk: (ref, svc, amt) => `✅ మీ పత్రాల పరిశీలన పూర్తయింది.\n\n*రిఫరెన్స్:* ${ref}\n*సేవ:* ${svc}\n*మొత్తం:* ${amt}\n\nకింది బటన్‌తో సురక్షితంగా చెల్లించండి. చెల్లింపు నిర్ధారణ కాగానే మా టీమ్ పని ప్రారంభిస్తుంది.`,
    docsHead: '📄 *పంపాల్సిన పత్రాలు (ఫోటో లేదా PDF):*', typeHead: '✍️ *చాట్‌లో టైప్ చేయాల్సిన వివరాలు:*', officeHead: '🏢 *ఆఫీసులో (పంపాల్సిన అవసరం లేదు):*',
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
    status: { Draft: 'చెల్లింపు కోసం వేచి ఉంది', Checking: 'మా టీమ్ పరిశీలిస్తోంది', Submitted: 'సమర్పించారు', 'Under Review': 'పరిశీలనలో ఉంది', 'Action Required': 'మీ చర్య అవసరం', Approved: 'ఆమోదించబడింది', Completed: 'పూర్తయింది', Rejected: 'తిరస్కరించబడింది', Cancelled: 'రద్దు చేయబడింది' },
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
  // The follow step (Skip allowed): asked at the start of a chat, or once after a customer's first order.
  followAsk: "Before we start, please follow us on Instagram 🙏\nYou'll see our offers, new services and shop updates first. Tap Follow on Instagram above, then tap I've followed.",
  followAskAgain: "Please follow us on Instagram 🙏 You'll see our offers and new services first. Tap Follow on Instagram above, then tap I've followed.",
  followAfter: "One more thing: follow us on Instagram to see our offers and new services first 🙏 Tap Follow on Instagram above.",
  followNotYet: "We can't see your follow yet. Please open our profile with the button above, tap Follow, then tap I've followed again.",
  followThanks: 'Thank you for following! 🎉',
  followedHi: 'Thanks for following us 💙',
  followSkip: 'No problem!',
  linkedAlready: (last4) => `Your WhatsApp number ending ${last4} is already linked ✅. To link a different number, tap the button below.`,
};
// Sent on WhatsApp when a customer links their Instagram.
const LINK = {
  ok: '✅ Linked! Your Instagram orders now show in *My orders* here, and their updates will also come to this WhatsApp chat.',
  bad: 'Sorry, that code is wrong or has expired. Open our Instagram chat and tap *Updates on WhatsApp* to get a new code.',
  tooMany: 'Too many tries with a code. Please wait an hour, then open our Instagram chat and tap *Updates on WhatsApp* to get a new code.',
};

// Newer screens (English; Telugu is on hold).
const N = {
  askAddress: '📮 We post this to you. Please type your *full address* with house no., street, area and the *6-digit PIN code*.',
  badAddress: 'Please type the full address with the 6-digit PIN code, e.g. 1-9-69, Eidgah Street, Mahabubnagar 509001.',
  moreCats: 'More services',
  moreCatsD: 'All other service categories',
  moreCatsAsk: 'Pick a category:',
  contactRow: { id: 'contact', title: 'Talk to us', description: 'Chat with our team, get a call back or book a visit' },
  contact: 'How would you like to reach us?\n\n• *Chat with team*: a person replies in this chat\n• *Call me back*: pick a time and we call you\n• *Book a visit*: pick a time to come to our office\n\nIdeas or problems with DocuFast? Send *feedback*.',
  feedbackAsk: 'We would love to hear from you! Type your feedback in one message: problems, ideas, anything. It goes straight to the DocuFast team.\n\nSend *cancel* to stop.',
  feedbackShort: 'Please write a few words, or send *cancel*.',
  feedbackThanks: 'Thank you! Your feedback reached the DocuFast team. 🙏',
  feedbackFail: 'Sorry, we could not save that just now. Please try again in a minute, or tap Talk to us.',
  chatTeam: 'Chat with team', callBack: 'Call me back', visit: 'Book a visit',
  apptClosed: 'Sorry, booking is closed right now. Tap *Chat with team* and we will help you.',
  apptNoDays: 'Sorry, there are no free times in the next days. Tap *Chat with team* and we will fit you in.',
  apptDays: (kind) => `${kind === 'call' ? '📞 *Call me back*' : '🏢 *Book a visit*'}\nPick a day. Tap *Days* to see the dates with free times.`,
  apptSlots: (day) => `*${day}*\nPick a time.`,
  later: 'Later times', laterD: 'See the later times this day', otherDay: 'Another day',
  apptName: (kind) => `Please type the *name* of the person ${kind === 'call' ? 'we should ask for' : 'coming to the office'}.`,
  apptConfirm: (kind, when, name, mobile) => `${kind === 'call' ? '📞 *Call back*' : '🏢 *Office visit*'}\n🗓️ ${when}\n👤 ${name}\n📱 ${mobile}\n\nTap *Confirm* to book this time.`,
  confirm: 'Confirm', change: 'Change time',
  apptBooked: (a, kind, where, note) => `✅ *Booked!* Reference: *${a.reference}*\n🗓️ ${fmtFull(a.slot_start)}\n\n${kind === 'call' ? 'We will call you at this time on the number you gave.' : `Please come to our office${where ? `: ${where}` : ''}. Bring your original documents.`}${note ? `\n\n${note}` : ''}\n\nTo change or cancel, tap *Talk to us*.`,
  apptFail: 'Sorry, we could not book that time. Please pick another, or tap *Chat with team*.',
  visitLine: (a) => `• 📅 ${a.kind === 'Phone callback' ? 'Call back' : 'Visit'} ${a.reference}: *${fmtFull(a.slot_start)}*`,
  payPrompt: (n) => `You have ${n} unpaid order${n > 1 ? 's' : ''}. Tap one to get its payment link.`,
  payApp: (ref) => `Pay ${ref}`, payPrint: (code) => `Pay print ${code}`,
  payNow: (what, amt) => `💳 *${what}*\nAmount: *${amt}*\n\nPay securely with UPI, card or net banking using the button below.`,
  payGone: 'This order is already paid, cancelled or expired, so there is nothing to pay. Tap *My orders* to see its status.',
  payFail: 'Sorry, we could not make the payment link right now. Please try again in a minute, or tap *Talk to us*.',
  typeNameFirst: 'Please *type the name* first. You can send your documents right after that.',
  typeMobileFirst: 'Please *type the mobile number* first. You can send your documents right after that.',
  typeFirst: 'Please type your answer first. To start over, send *menu*.',
  found: (q) => `Here is what matches "${q}". Pick one to see the price and documents.`,
  resumed: 'Our assistant is back. How can we help?',
  // printing: how to get the prints, nearest shop, delivery
  locTip: '📍 Share your location (📎 › Location) to see the nearest shop first.',
  fulfil: (shop, counterMax) => `🏪 *${shop}*\nHow do you want to pay and get your prints?\n\n• *Pay online*: pay now, collect at the shop${counterMax ? `\n• *Pay at counter*: pay at the shop when you collect (orders up to ${counterMax})` : ''}`,
  fulfilDoor: '\n• *Home delivery*: pay now, we bring it to you (fee by distance, Mahabubnagar town only)',
  payOnline: 'Pay online', payCounter: 'Pay at counter', homeDelivery: 'Home delivery',
  askLoc: '📍 Please share the *delivery location*: tap the button below (or 📎 › Location). We use it only to work out the delivery fee and route.',
  sendLoc: 'Send location',
  locOk: (km, fee) => `🚚 About *${km} km* from the shop. Delivery fee: *${fee}*.\n\nNow type the *full delivery address* (house no., street, area, landmark).`,
  badAddr: 'Please type the full address with a landmark (at least 8 letters).',
  noDoor: (why) => `${why}\n\nYou can pay online and collect at the shop instead.`,
  locWhere: 'Thanks for the location. To print, first send the file you want printed. Tap *Menu* for our services.',
  counterPlaced: (o, shop, c, auto) => `🧾 *Print order ${o.code}*\n\n📄 ${o.files > 1 ? `${o.files} files, ${o.pages} pages in all` : `${o.pages} ${/on one side|Booklet/.test(c.picked || '') ? 'printed side' : 'page'}${o.pages > 1 ? 's' : ''}${c.picked ? ` (${c.picked})` : ''}`}${c.lines ? `\n${c.lines}` : ` × ${c.copies} cop${c.copies > 1 ? 'ies' : 'y'}\n🎨 ${c.colourPages ? `Colour on pages ${c.colourPages}, the rest black & white` : c.colorMode === 'color' ? 'Colour' : 'Black & white'}, ${c.duplex ? 'both sides' : 'one side'}${c.paper === 'glossy' ? ', glossy photo paper' : c.paper === 'bond' ? ', bond paper' : c.paper === 'legal' ? ', Legal size paper' : c.paper === 'a3' ? ', A3 paper' : ''}`}${finishLines(c.finishing)}\n🏪 Collect at: *${shop}*\n💰 Pay at the counter: *${perPage(o.amount)}*\n\n${auto ? 'Your file has gone to the shop\'s printer.' : 'Your file prints when you reach the shop.'} Show the code *${o.code}* at the counter. Your file is deleted after printing.${o.readyNote ? `\n\n⏰ ${o.readyNote}` : ''}`,
  counterNo: (why) => `${why}\nPlease pay online with the button below.`,
  doorPlaced: (addr, fee) => `\n🚚 Home delivery to: ${addr} (delivery ${fee} included). A DocuFast delivery executive brings it after printing; we message you on the way.`,
};
const SEARCH_ALIAS = { aadhar: 'aadhaar', adhar: 'aadhaar', aadar: 'aadhaar', pancard: 'pan', passprt: 'passport', pasport: 'passport', certificat: 'certificate', udyog: 'udyam', msme: 'udyam', rent: 'rental', agreement: 'agreement', affadavit: 'affidavit', afidavit: 'affidavit', notary: 'notary', apostile: 'apostille', attestion: 'attestation' };
const SEARCH_STOP = new Set(['the', 'for', 'and', 'how', 'much', 'price', 'cost', 'want', 'need', 'apply', 'please', 'what', 'charges', 'charge', 'fee', 'fees', 'kya', 'hai', 'chahiye', 'mujhe', 'mera', 'meri', 'karna', 'can', 'you', 'get', 'help', 'with', 'about', 'details', 'info', 'sir', 'madam', 'bhai', 'anna', 'hello', 'service', 'services', 'documents', 'document', 'required']);

// Steps where the customer types an answer (a greeting word there is an answer, not "menu").
const TEXT_STATES = ['ask_name', 'ask_mobile', 'ask_address', 'appt_name', 'appt_mobile', 'print_dl_addr', 'feedback_text'];
const WELCOME = 'Welcome to *DocuFast India* 👋\nWe help you with passports, PAN, certificates, property and legal documents, and business registrations.';
const WELCOME_GAP_MS = 12 * 3600 * 1000;   // a customer quiet this long gets the welcome again
// A brand-new WhatsApp customer's welcome ends with our Instagram (WhatsApp can't see follows, so a link, once).
const WA_IG_LINE = `\n\n📸 Follow us on Instagram for offers and new services: ${IG_PROFILE_URL}`;

// ---------- Instagram: "please follow us" (with Skip) ----------
// Kept in wa_sessions.follow (migration 032), which "menu" and orders never clear:
//   { asked, followed, checked, taps, skipped, after }  (times as ISO strings)
const FOLLOW_AGAIN_MS = 30 * 24 * 3600 * 1000;    // a customer who skipped is asked again after 30 days
const FOLLOW_RECHECK_MS = 30 * 24 * 3600 * 1000;  // a follower is checked again after 30 days (unfollowed?)
/** The follow check, swappable in tests. */
export const followHooks = { check: (key) => igFollows(key) };
const followDue = (f, now = Date.now()) => !f.followed && (!f.asked || now - Date.parse(f.asked) > FOLLOW_AGAIN_MS);
const followAskMsg = (body, after = false) => ({ type: 'ig_follow', body,
  chips: [{ id: 'fl_done', title: "I've followed" }, { id: 'fl_skip', title: after ? 'No thanks' : 'Skip for now' }] });
/** Saves only the follow column, so a missing column (migration not applied) never breaks the chat. */
async function saveFollow(admin, key, f) {
  try {
    const { error } = await admin.from('wa_sessions').update({ follow: f }).eq('phone', key);
    if (error) console.warn('[ig-follow] save', error.message);
  } catch (e) { console.warn('[ig-follow] save', e?.message); }
}
/** "I've followed" or "Skip for now". A second "I've followed", or one we can't check, is believed. */
async function followTap(admin, s, reply) {
  const f = { ...(s.follow || {}) };
  const now = new Date().toISOString();
  delete f.after;
  if (reply === 'fl_skip') {
    f.skipped = now; f.asked = f.asked || now;
    s.follow = f; await saveFollow(admin, s.phone, f);
    return menuWith(`${IG.followSkip} ${IG.menu}`, 'en', true);
  }
  const follows = f.taps ? null : await followHooks.check(s.phone).catch(() => null);
  if (follows === false) {
    f.taps = (f.taps || 0) + 1;
    s.follow = f; await saveFollow(admin, s.phone, f);
    return followAskMsg(IG.followNotYet);
  }
  Object.assign(f, { followed: true, checked: now, believed: follows !== true });
  s.follow = f; await saveFollow(admin, s.phone, f);
  return menuWith(`${IG.followThanks}\n${IG.menu}`, 'en', true);
}
/** After an Instagram customer's order update: the follow question, once, for one who came straight to order. */
async function followAfterOrder(admin, key) {
  const { data } = await admin.from('wa_sessions').select('follow').eq('phone', key).maybeSingle();
  const f = data?.follow || {};
  if (!f.after || f.followed || f.asked) return;
  const m = followAskMsg(IG.followAfter, true);
  await sendInstagram(key, m);
  logMessage(admin, key, 'out', summarize(m), 'bot');
  const nf = { ...f, asked: new Date().toISOString(), taps: 0 };
  delete nf.after;
  await saveFollow(admin, key, nf);
}
// The welcome opens like the app's Home screen: the greeting for the time in India and the festival badge,
// both as set in Admin › Home looks, and the night owl line after midnight.
let lookCache = { at: 0, rows: [], settings: {} };
async function homeLooks(admin, now = Date.now()) {
  if (now - lookCache.at < 10 * 60 * 1000) return lookCache;
  try {
    const [a, b] = await Promise.all([admin.from('home_looks').select('*'), admin.from('home_look_settings').select('*').eq('id', 'main').maybeSingle()]);
    lookCache = { at: now, rows: a.error ? lookCache.rows : (a.data || []), settings: (b && !b.error && b.data) || lookCache.settings };
  } catch { lookCache.at = now; }
  return lookCache;
}
export const resetFestCache = () => { lookCache = { at: 0, rows: [], settings: {} }; };
export function welcomeText(name, rows = [], now = Date.now(), settings = {}) {
  const when = new Date(now);
  const p = periodOf(when);
  const first = String(name || '').trim().split(/\s+/)[0].replace(/[*_~`]/g, '').slice(0, 20);
  // The signed-in wording, with the name taken out when WhatsApp gives none ("Good evening, {name}" -> "Good evening").
  let hello = first ? greetingFor(p, first, settings) : greetingFor(p, '{name}', settings).replace(/[,\s]*\{name\}/g, '').trim();
  if (!/[!?.]$/.test(hello)) hello += '!';
  const { badge } = resolveLook({ rows, settings, now: when });
  const festLine = badge ? `${badge}${/[!?.]$/.test(badge) ? '' : '!'} ` : '';
  return `${hello} ${festLine}${WELCOME}${p === 'owl' ? `\n\n${owlLine(settings)}` : ''}`;
}
const MENU_WORDS = /^(hi+|hello|hey|hai|menu|start|0|namaste|namaskaram|salam|assalamualaikum|మెనూ|నమస్కారం|హాయ్)\b/i;
const phone10 = (wa) => String(wa).replace(/\D/g, '').slice(-10);
const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const field = (row, f, lang) => (lang === 'te' && row?.[`${f}_te`]) || row?.[f] || '';
const safeName = (s) => String(s || 'file').replace(/[^\w.\-]+/g, '_').slice(-60);
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' };

// ---------- categories (from the database, cached for a minute) ----------
let catCache = { at: 0, list: CATS };
export const catList = () => catCache.list;
export async function loadCats(admin, now = Date.now()) {
  if (now - catCache.at < 60_000) return catCache.list;
  try {
    const { data, error } = await admin.from('categories').select('name,name_te,display_order,active');
    if (error) throw error;
    const rows = (data || []).filter((c) => c.active !== false && c.name)
      .sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0));
    const te = Object.fromEntries(CATS);
    if (rows.length) catCache = { at: now, list: rows.map((c) => [c.name, c.name_te || te[c.name] || c.name]) };
    else catCache = { at: now, list: CATS };
  } catch { catCache = { at: now - 50_000, list: catCache.list }; } // try again in 10 seconds
  return catCache.list;
}
export const resetCatCache = () => { catCache = { at: 0, list: CATS }; };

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
  const cats = catList();
  const tail = [
    { id: 'orders', title: L.myOrders, description: L.myOrdersD },
    ...(ig ? [] : [{ id: 'updates', title: 'Jobs & scholarships', description: 'New jobs, exams and scholarships' }]),
    N.contactRow,
    ...(ig ? [IG.linkRow] : []),
    ...(TELUGU() && !ig ? [{ id: 'lang', title: L.lang, description: L.langD }] : []),
  ];
  // WhatsApp lists hold 10 rows (Instagram 13): if there are more categories, the last one becomes "More services".
  const room = (ig ? 13 : 10) - 1 - tail.length;
  const catRow = ([en, te], i) => ({ id: `cat:${i}:0`, title: (lang === 'te' ? te : en).slice(0, 24) });
  const shown = cats.length <= room ? cats.map(catRow)
    : [...cats.slice(0, room - 1).map(catRow), { id: `cats:${room - 1}`, title: N.moreCats, description: N.moreCatsD }];
  const rows = [
    ig ? IG.printRow : { id: 'print_help', title: 'Print a document', description: 'Send a PDF or photo, collect the prints at a shop' },
    ...shown,
    ...tail,
  ];
  const m = listMenu(ig ? IG.menu : L.menu, L.menuBtn, rows, L.cats);
  // WhatsApp lists hold 10 rows; Instagram shows up to 13 quick replies, so it gets them all.
  if (ig) m.interactive.action.sections[0].rows = rows;
  return m;
}

async function categoryMenu(admin, lang, idx, page) {
  const L = S[lang];
  const cats = catList();
  const [en, te] = cats[idx] || cats[0];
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

/** The categories that did not fit on the main menu. */
function moreCatsMenu(lang, from) {
  const L = S[lang];
  const rows = catList().map(([en, te], i) => ({ id: `cat:${i}:0`, title: (lang === 'te' ? te : en).slice(0, 24), description: (lang === 'te' ? te : en).length > 24 ? (lang === 'te' ? te : en) : undefined }))
    .slice(from, from + 9);
  rows.push({ id: 'menu', title: L.back });
  return listMenu(N.moreCatsAsk, L.servicesBtn, rows, N.moreCats);
}

async function getService(admin, id) {
  const { data } = await admin.from('services').select('*').eq('id', id).eq('active', true).maybeSingle();
  return data;
}
// A service's requirement lines in three groups (the same split as the app): documents to send,
// details to type, and things for the office. Telugu lines sit at the same position in requirements_te.
const norm = (x) => String(x || '').trim().toLowerCase();
function reqGroups(svc, lang) {
  const en = Array.isArray(svc?.requirements) && svc.requirements.length ? svc.requirements : ['ID proof', 'Address proof', 'Photograph'];
  const te = lang === 'te' && Array.isArray(svc?.requirements_te) ? svc.requirements_te : [];
  const typed = new Set((svc?.details_needed || []).map(norm));
  const office = new Set((svc?.bring_items || []).map(norm));
  const g = { upload: [], type: [], office: [] };
  en.forEach((r, i) => (typed.has(norm(r)) ? g.type : office.has(norm(r)) ? g.office : g.upload).push(te[i] || r));
  return g;
}
const numbered = (rows) => rows.map((r, i) => `${i + 1}. ${r}`).join('\n');
const docList = (svc, lang) => {
  const L = S[lang] || S.en;
  const g = reqGroups(svc, lang);
  return [
    g.upload.length ? `${L.docsHead}\n${numbered(g.upload)}` : '',
    g.type.length ? `${L.typeHead}\n${numbered(g.type)}` : '',
    g.office.length ? `${L.officeHead}\n${numbered(g.office)}` : '',
  ].filter(Boolean).join('\n\n');
};

function serviceCard(svc, lang) {
  const L = S[lang];
  const price = Number(svc.service_charge || 0) + Number(svc.other_charges || 0);
  return buttons(
    L.svc(field(svc, 'name', lang), field(svc, 'short_description', lang), rupees(price), docList(svc, lang), Number(svc.government_fee) > 0 ? rupees(svc.government_fee) : '', !!svc.pay_after_review) + '\n\n' + L.startHint,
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
  const addr = s.data.address ? { address: s.data.address, pin: s.data.pin } : {};
  const details = s.data.details ? { details: s.data.details } : {};
  const { data: app, error } = await admin.from('applications').insert({
    reference: ref, service_id: svc.id, service_name: svc.name, customer_name: s.data.name,
    customer_mobile: mobile, status: 'Draft', source: ig ? 'instagram' : 'whatsapp',
    form_data: ig
      ? { fullName: s.data.name, mobile, instagram: igId(s.phone), language: s.lang, ...addr, ...details, _doc_paths: docPaths }
      : { fullName: s.data.name, mobile: phone10(s.phone), whatsapp: s.phone, language: s.lang, ...addr, ...details, _doc_paths: docPaths },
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

  // High-value services: our team checks first and sends the payment link later (Ask for payment in Orders).
  if (app.status === 'Checking') return { app, pay, svc, link: null, checking: true };
  const link = await makePayLink(admin, pay, { app, name: s.data.name, mobile, source: ig ? 'instagram' : 'whatsapp' });
  return { app, pay, svc, link };
}

/** A Razorpay payment link for a payments row (null when the amount is under ₹1). again = a fresh link for an old order. */
async function makePayLink(admin, pay, { app, name, mobile, source, again = false }) {
  const amount = Math.round(Number(pay.total) * 100);
  if (amount < 100) return null;
  // Razorpay wants a new reference for every link, so a second link for the same order gets a suffix.
  const refId = again ? `${makeReceipt(pay.id).slice(0, 33)}_${Date.now().toString(36).slice(-6)}` : makeReceipt(pay.id);
  const link = await razorpay('/payment_links', {
    method: 'POST',
    body: JSON.stringify({
      amount, currency: 'INR', accept_partial: false,
      reference_id: refId,
      description: `${app.service_name} – ${app.reference}`.slice(0, 2048),
      customer: { name: name || app.customer_name || 'Customer', ...(/^\d{10}$/.test(String(mobile || '')) ? { contact: `+91${mobile}` } : {}) },
      notify: { sms: false, email: false }, reminder_enable: false,
      expire_by: Math.floor(Date.now() / 1000) + 7 * 24 * 3600,
      notes: { payment_row_id: pay.id, application_id: app.id, source },
    }),
  });
  await admin.from('payments').update({ razorpay_link_id: link.id }).eq('id', pay.id);
  return link;
}

/** The link to pay an unpaid order again: its own link if still open, else a new one. */
async function payLinkFor(admin, app, wa) {
  const { data: pay } = await admin.from('payments').select('*').eq('application_id', app.id).order('created_date', { ascending: false }).limit(1).maybeSingle();
  if (!pay || pay.status !== 'Pending' || app.status !== 'Draft') return { gone: true };
  if (pay.razorpay_link_id) {
    try {
      const old = await razorpay(`/payment_links/${encodeURIComponent(pay.razorpay_link_id)}`);
      if (old?.status === 'paid') return { gone: true };
      if (old?.status === 'created' && old.short_url && (!old.expire_by || old.expire_by * 1000 > Date.now() + 30 * 60 * 1000)) return { pay, url: old.short_url };
    } catch (e) { console.warn('[wa-pay] old link', e?.message); }
  }
  const ig = isIg(wa);
  const link = await makePayLink(admin, pay, { app, mobile: ig ? app.customer_mobile : phone10(wa), source: ig ? 'instagram' : 'whatsapp', again: true });
  return link?.short_url ? { pay, url: link.short_url } : { gone: true };
}

async function notifyTeam(admin, s, lastText) {
  const who = s.name || 'A customer';
  if (isIg(s.phone)) {
    // Instagram: answer from the Instagram app's inbox (a person replying there has 7 days).
    await pushToAdmins(admin, { title: 'Instagram: customer wants to talk', body: `${who} · reply in the Instagram inbox`, url: '/admin-orders', tag: `ig-team-${igId(s.phone)}` }).catch(() => {});
    if (process.env.MAIL_ADMIN_COPY) {
      await sendBrevo({
        to: process.env.MAIL_ADMIN_COPY, subject: `Instagram: please reply to ${who}`, tags: ['staff', 'instagram'],
        template: 'staff_instagram', vars: { who },
        mail: layout({ staff: true, badge: 'Instagram', tone: 'brand', title: 'A customer asked to talk to the team',
          message: lastText ? String(lastText).slice(0, 300) : '', messageTitle: 'Last message',
          lines: [`Please reply to ${who} in the DocuFast India Instagram inbox.`, lastText ? `Last message: "${String(lastText).slice(0, 300)}"` : ''].filter(Boolean),
          button: { url: 'https://www.instagram.com/direct/inbox/', label: 'Open Instagram inbox' } }),
      }).catch(() => {});
    }
    return;
  }
  const chatUrl = `/admin-whatsapp-chats?phone=${encodeURIComponent(s.phone)}`;
  await pushToAdmins(admin, { title: 'WhatsApp: customer wants to talk', body: `${who} · +${s.phone} · reply from the bot number`, url: chatUrl, tag: `wa-team-${s.phone}` }).catch(() => {});
  if (process.env.MAIL_ADMIN_COPY) {
    await sendBrevo({
      to: process.env.MAIL_ADMIN_COPY, subject: `WhatsApp: please contact ${who} (+${s.phone})`, tags: ['staff', 'whatsapp'],
      template: 'staff_whatsapp', vars: { who, phone: s.phone },
      mail: layout({ staff: true, badge: 'WhatsApp', tone: 'brand', title: 'A customer asked to talk to the team',
        message: lastText ? String(lastText).slice(0, 300) : '', messageTitle: 'Last message',
        lines: [`${who} (+${s.phone}) asked to talk to a person. Reply from the DocuFast WhatsApp number in Admin › WhatsApp chats (the bot goes quiet while you chat).`, lastText ? `Last message: "${String(lastText).slice(0, 300)}"` : ''].filter(Boolean),
        button: { url: `${siteBase()}${chatUrl}`, label: 'Open the chat' } }),
    }).catch(() => {});
  }
}

// "My orders": everything this WhatsApp number ordered, like the app's My Orders page:
// document applications, prints (placed here on WhatsApp) and parcels, newest first.
const printState = (o) => (o.collectedAt ? 'collected'
  : ({ pending_payment: 'unpaid', on_hold: 'counter', paid: 'printing', printed: 'printed', refunded: 'refunded', expired: 'expired' }[o.status] || 'printing'));
const rows = (q) => q.then(({ data, error }) => { if (error) throw error; return data || []; });

const failed = (what) => (e) => { console.error(`[wa-orders] ${what}`, e?.status || '', e?.message || e); return null; };
const SCAN_STATUS = { scan_waiting: 'Show the code at the counter', scan_scanning: 'Scanning', scan_choose: 'Choose and pay', scan_counter: 'Pay at counter', scan_sent: 'Sent' };
// Counter bills sent by doorstep delivery: status from the scans, with the customer's tracking link.
const DELIVERY_STATUS = { pending: 'Packed, waiting to go out', out: 'Out for delivery', delivered: 'Delivered', returned: 'Returned, will be sent again' };
const trackLink = (d) => `${siteBase()}/track/${encodeURIComponent(d.invoice_number)}?k=${d.track_key}`;
const orderLines = (L, apps, prints, ships, dels) => [
  ...(apps || []).map((a) => ({ key: a.reference, at: a.created_date, line: `• ${a.reference} – ${a.service_name}: *${L.status[a.status] || a.status}*` })),
  ...(prints || []).filter((o) => !o.isTest).map((o) => ({ key: `print:${o.code}`, at: o.createdAt,
    line: `• 🖨️ ${L.print} ${o.code}${o.pages ? ` (${L.pages(o.pages)})` : ''}: *${L.printStatus[printState(o)]}*` })),
  ...((prints && prints.scans) || []).map((x) => ({ key: `scan:${x.code}`, at: x.createdAt,
    line: `• 📄 Scan ${x.code}${x.pages ? ` (${L.pages(x.pages)})` : ''}: *${SCAN_STATUS[x.status] || 'Scan'}*` })),
  ...(ships || []).map((p) => ({ key: `ship:${p.reference}`, at: p.created_date,
    line: `• 📦 ${L.parcel} ${p.reference}${p.receiver_pin ? ` ${L.to} ${p.receiver_pin}` : ''}: *${L.parcelStatus[p.status] || p.status}*` })),
  ...(dels || []).map((d) => ({ key: `del:${d.invoice_number}`, at: d.created_date,
    line: `• 🚚 Delivery ${d.invoice_number}: *${DELIVERY_STATUS[d.delivery_status] || d.delivery_status}*\n   Track: ${trackLink(d)}` })),
];

/** Everything one WhatsApp number ordered. lists = [apps, prints, ships, deliveries]; null = that source failed. */
async function phoneOrders(admin, wa) {
  const p10 = phone10(wa);
  // Match the last 10 digits, so numbers saved as 0XXXXXXXXXX or +91XXXXXXXXXX are found too.
  const like = `%${p10}`;
  return p10.length < 10 ? [[], [], [], []] : Promise.all([
    rows(admin.from('applications').select('id,reference,service_name,status,created_date')
      .ilike('customer_mobile', like).order('created_date', { ascending: false }).limit(ORDER_ROWS)).catch(failed('applications')),
    listPrintsForPhone(admin, wa).catch(failed('prints')),
    rows(admin.from('shipments').select('reference,status,receiver_pin,created_date')
      .ilike('sender_phone', like).order('created_date', { ascending: false }).limit(ORDER_ROWS)).catch(failed('shipments')),
    rows(admin.from('biz_invoices').select('invoice_number,delivery_status,track_key,created_date')
      .ilike('customer_phone', like).not('delivery_status', 'is', null).neq('status', 'cancelled')
      .order('created_date', { ascending: false }).limit(ORDER_ROWS)).catch(failed('deliveries')),
  ]);
}

/** Everything one Instagram customer ("ig:<id>") ordered on Instagram: [apps, prints]. */
async function instagramOrders(admin, key) {
  return Promise.all([
    rows(admin.from('applications').select('id,reference,service_name,status,created_date')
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

/** "My orders": a list of messages (the orders, then a "pay" prompt when something is unpaid). */
async function myOrders(admin, wa, lang) {
  const L = S[lang];
  const ig = isIg(wa);
  // Instagram: its own orders, plus the linked WhatsApp number's. WhatsApp: its own, plus any linked Instagram's.
  const linkedPhone = ig ? await igLinkedPhone(admin, wa).catch(() => null) : null;
  const visitMobile = ig ? (linkedPhone ? phone10(linkedPhone) : null) : phone10(wa);
  const [mine, others, visits] = await Promise.all([
    ig ? instagramOrders(admin, wa) : phoneOrders(admin, wa),
    ig ? (linkedPhone ? phoneOrders(admin, linkedPhone).then((l) => [l]) : [])
      : linkedIgKeys(admin, wa).then((keys) => Promise.all(keys.map((k) => instagramOrders(admin, k)))),
    visitMobile ? upcomingFor(admin, visitMobile).catch(failed('appointments')) : [],
  ]);
  const seen = new Set();
  const all = [mine, ...others]
    .flatMap(([apps, prints, ships, dels]) => orderLines(L, apps, prints, ships, dels))
    .filter((r) => (seen.has(r.key) ? false : seen.add(r.key)))
    .sort((x, y) => new Date(y.at) - new Date(x.at));
  const visitLines = (visits || []).map(N.visitLine);
  // A failed source only counts for the customer's own orders (a linked account's failure stays quiet).
  const partial = (ig ? [mine, ...others] : [mine]).some((l) => l.some((r) => r === null));
  if (!all.length && !visitLines.length) return [text(partial ? L.ordersFail : (ig ? IG.noOrders : L.noOrders))];
  const shown = all.slice(0, ORDER_ROWS).map((r) => r.line);
  if (all.length > ORDER_ROWS) shown.push(L.ordersMore);
  const out = [text(L.orders([...visitLines, ...shown].join('\n')) + (partial ? `\n\n${L.ordersPartial}` : ''))];

  // Unpaid orders: one tap gets a payment link (newest first, three at most).
  const unpaid = [];
  const shownKeys = new Set(all.slice(0, ORDER_ROWS).map((r) => r.key));
  for (const [apps, prints] of [mine, ...others]) {
    for (const a of apps || []) if (a.status === 'Draft' && a.id && shownKeys.has(a.reference)) unpaid.push({ at: a.created_date, id: `pay:a:${a.id}`, title: N.payApp(a.reference) });
    for (const o of prints || []) if (o.status === 'pending_payment' && o.payUrl && !o.isTest && shownKeys.has(`print:${o.code}`)) unpaid.push({ at: o.createdAt, id: `pay:p:${o.code}`, title: N.payPrint(o.code) });
  }
  const uniq = [...new Map(unpaid.map((u) => [u.id, u])).values()].sort((x, y) => new Date(y.at) - new Date(x.at)).slice(0, 3);
  if (uniq.length) out.push(buttons(N.payPrompt(uniq.length), uniq.map(({ id, title }) => ({ id, title }))));
  return out;
}

/** The customer tapped "Pay …" under My orders. */
async function payAgain(admin, wa, id) {
  const [, kind, key] = id.split(':');
  const ig = isIg(wa);
  try {
    if (kind === 'a') {
      const { data: app } = await admin.from('applications').select('*').eq('id', key).maybeSingle();
      // Only the customer's own order (same number, or same Instagram account, or its linked WhatsApp).
      const linked = ig ? await igLinkedPhone(admin, wa).catch(() => null) : null;
      const mineApp = app && (ig
        ? (app.source === 'instagram' && app.form_data?.instagram === igId(wa)) || (linked && phone10(app.customer_mobile) === phone10(linked))
        : phone10(app.customer_mobile) === phone10(wa) || (!!app.form_data?.instagram && (await linkedIgKeys(admin, wa)).includes(igKey(app.form_data.instagram))));
      if (!mineApp) return text(N.payGone);
      const r = await payLinkFor(admin, app, wa);
      if (r.gone) return buttons(N.payGone, [{ id: 'orders', title: S.en.myOrders }, { id: 'menu', title: S.en.menuBtn }]);
      return linkButton(N.payNow(`${app.service_name} (${app.reference})`, rupees(r.pay.total)), S.en.pay(rupees(r.pay.total)), r.url);
    }
    if (kind === 'p') {
      const keys = [wa, ...(ig ? [] : await linkedIgKeys(admin, wa))];
      if (ig) { const linked = await igLinkedPhone(admin, wa).catch(() => null); if (linked) keys.push(linked); }
      const lists = await Promise.all(keys.map((k) => listPrintsForPhone(admin, k).catch(() => [])));
      const o = lists.flat().find((x) => x.code === key);
      if (!o || o.status !== 'pending_payment' || !o.payUrl) return buttons(N.payGone, [{ id: 'orders', title: S.en.myOrders }, { id: 'menu', title: S.en.menuBtn }]);
      return linkButton(N.payNow(`Print order ${o.code}`, perPage(o.amount)), P.pay(perPage(o.amount)), o.payUrl);
    }
  } catch (e) {
    console.error('[wa-pay] again', e?.message || e);
    return buttons(N.payFail, [{ id: 'contact', title: 'Talk to us' }, { id: 'menu', title: S.en.menuBtn }]);
  }
  return text(N.payGone);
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
    // At most 5 tries per WhatsApp number per hour, so nobody can guess someone else's 6-digit code.
    if (!(await rateLimit(admin, `iglink:${wa}`, 5, 3600))) return buttons(LINK.tooMany, [{ id: 'menu', title: S.en.menuBtn }]);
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
export async function handleIncoming(admin, msg, contactName, rawSend = (m) => sendMessage(msg.from, m), io = {}) {
  await loadCats(admin);
  const wa = msg.from;
  const ig = isIg(wa);
  const download = io.download || downloadMedia;
  // Every message in and out goes into the chat log the team reads (Admin › WhatsApp chats).
  const send = async (m) => { const r = await rawSend(m); logMessage(admin, wa, 'out', summarize(m), 'bot'); return r; };
  const s = await loadSession(admin, wa);
  if (contactName && !s.name) s.name = contactName;
  s.data = s.data || {};

  const reply = msg.interactive?.button_reply?.id || msg.interactive?.list_reply?.id || msg.button?.payload || null;
  const body = msg.type === 'text' ? String(msg.text?.body || '').trim() : '';
  const media = msg.type === 'image' ? msg.image : msg.type === 'document' ? msg.document : null;
  const loc = msg.type === 'location' && msg.location ? { lat: Number(msg.location.latitude), lng: Number(msg.location.longitude) } : null;
  const form = ig ? null : formAnswer(msg);   // the filled print options form
  await logMessage(admin, wa, 'in', summarize(msg), 'customer');

  // Nothing to answer: WhatsApp's "unsupported" part that comes with an album or HD photos, reactions,
  // system notices. Kept in the chat log only, so the bot never greets or answers these.
  if (msg.type === 'reaction' || msg.type === 'system' || msg.type === 'ephemeral' || (!ig && (msg.type === 'unsupported' || msg.type === 'unknown'))) return;

  // The team is chatting with this customer: the bot stays quiet (the team gets a ping instead).
  // "menu" from the customer brings the bot back.
  if (isPaused(s)) {
    if (reply === 'menu' || /^menu$/i.test(body)) {
      await setPause(admin, wa, null).catch(() => {});
      s.paused_until = null;
    } else {
      pushToAdmins(admin, { title: `${ig ? 'Instagram' : 'WhatsApp'}: new message`, body: `${s.name || 'Customer'}: ${summarize(msg).slice(0, 120)}`,
        url: ig ? '/admin-whatsapp' : `/admin-whatsapp-chats?phone=${encodeURIComponent(wa)}`, tag: `wa-chat-${wa}` }).catch(() => {});
      await saveSession(admin, s).catch(() => {});   // keeps the chat at the top of the team's list
      return;
    }
  }

  // WhatsApp: a customer linking their Instagram ("LINK 123456").
  const linkCode = !ig && body ? LINK_WORDS.exec(body)?.[1] : null;
  if (linkCode) return send(await linkFromWhatsApp(admin, wa, linkCode));

  // English only while Telugu is on hold (Instagram is English only).
  if ((!TELUGU() || ig) && s.lang !== 'en') { s.lang = 'en'; if (s.state === 'start') s.state = 'menu'; }
  // The welcome goes only at the start of a conversation: a typed message from a new customer, or from one
  // who hasn't written for 12 hours. Never in the middle of a chat (it no longer depends on s.data, which
  // every order and "menu" clears).
  const lastSeen = s.updated_at ? new Date(s.updated_at).getTime() : 0;
  const greeted = (!TELUGU() || ig) && !!body && !reply && Date.now() - lastSeen > WELCOME_GAP_MS && !TEXT_STATES.includes(s.state);
  if (greeted) { const hl = await homeLooks(admin); await send(text(welcomeText(s.name, hl.rows, Date.now(), hl.settings) + (!ig && !s.updated_at ? WA_IG_LINE : ''))); }

  // Instagram: "please follow us" (Skip allowed). Asked when a chat starts with a greeting; a customer who
  // came straight to order (a photo, a question, a button) is asked once after their first order update.
  if (ig && (reply === 'fl_done' || reply === 'fl_skip')) return send(await followTap(admin, s, reply));
  if (ig) {
    const f = s.follow || {};
    const hello = greeted && MENU_WORDS.test(body);
    if (hello && (followDue(f) || (f.followed && (!f.checked || Date.now() - Date.parse(f.checked) > FOLLOW_RECHECK_MS)))) {
      const follows = await followHooks.check(wa).catch(() => null);
      const nf = { ...f, checked: new Date().toISOString() };
      delete nf.after;
      if (follows === true) nf.followed = true;
      if (follows === false) nf.followed = false;   // never followed, or unfollowed since
      s.state = 'menu'; s.data = {}; s.follow = nf;
      await saveSession(admin, s);
      if (followDue(nf)) {
        const again = !!f.asked;
        nf.asked = new Date().toISOString(); nf.taps = 0;
        await saveFollow(admin, wa, nf);
        return send(followAskMsg(again ? IG.followAskAgain : IG.followAsk));
      }
      await saveFollow(admin, wa, nf);
      return send(follows === true && !f.followed ? menuWith(`${IG.followedHi}\n${IG.menu}`, s.lang, true) : mainMenu(s.lang, true));
    }
    if (!hello && !f.asked && !f.followed && !f.after) {
      s.follow = { ...f, after: true };
      await saveSession(admin, s);
      await saveFollow(admin, wa, s.follow);
    }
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
  if (reply === 'menu' || (body && MENU_WORDS.test(body) && !TEXT_STATES.includes(s.state) && !(s.state === 'print_copies' && /^\d+$/.test(body)) && !(s.state === 'print_password' && !/^(menu|hi|hello)$/i.test(body)))) {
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
  // "translation": sends the customer's finished translation again (no finished one: normal service search).
  if (body && TRANSLATION_WORDS.test(body) && !TEXT_STATES.includes(s.state)) {
    const list = await myTranslations(admin, wa);
    if (list) { for (const m of list) await send(m); return; }
  }
  // Feedback, same as Settings > Send feedback in the apps: the next message goes to the DocuFast team.
  if (reply === 'feedback' || /^feed ?back$/i.test(body)) {
    s.state = 'feedback_text'; await saveSession(admin, s);
    return send(buttons(N.feedbackAsk, [{ id: 'cancel', title: L.cancel }]));
  }
  if (s.state === 'feedback_text' && !reply && !media) {
    if (body.length < 3) return send(buttons(N.feedbackShort, [{ id: 'cancel', title: L.cancel }]));
    const ok = await sendFeedback({ message: body, name: s.name || null, contact: ig ? null : (s.phone ? '+' + String(s.phone).replace(/^\+/, '') : null), via: ig ? 'instagram' : 'whatsapp' });
    s.state = 'menu'; await saveSession(admin, s);
    return send(buttons(ok ? N.feedbackThanks : N.feedbackFail, [{ id: 'menu', title: L.menuBtn }, ...(ok ? [] : [{ id: 'contact', title: 'Talk to us' }])]));
  }
  // "share": the same message as Share DocuFast in the app, ready to forward (2.6).
  if (/^(share|share (the )?app|share docufast)$/i.test(String(body || '').trim())) {
    return send(text(SHARE_TEXT));
  }
  if (reply === 'orders') { for (const m of await myOrders(admin, wa, lang)) await send(m); return; }
  // A paid scan from a shop: the customer sends "SCAN <code> <key>" (pre-typed by the print page) and gets the PDF.
  const scanAsk = !ig && /^SCAN\s+(S[A-Z0-9]{5})\s+([A-Z0-9]{10})$/i.exec(String(body || '').trim());
  if (scanAsk) return send(await scanFile(scanAsk[1].toUpperCase(), scanAsk[2].toUpperCase()));
  // Jobs, scholarships, exams and schemes: the same live list as Updates in the app.
  if (reply === 'updates' || (!TEXT_STATES.includes(s.state) && /^(jobs?|updates?|scholarships?|exams?|schemes?|notifications?)$/i.test(body || ''))) {
    return send(await openUpdates(admin, lang));
  }
  if (reply?.startsWith('pay:')) return send(await payAgain(admin, wa, reply));
  if (reply?.startsWith('rate:') || reply?.startsWith('rated:')) return send(await rateOrder(admin, s.phone, reply));
  if (reply === 'contact') {
    return send(buttons(N.contact, [{ id: 'team', title: N.chatTeam }, { id: 'appt:call', title: N.callBack }, { id: 'appt:visit', title: N.visit }]));
  }
  if (reply === 'appt:visit' || reply === 'appt:call' || reply?.startsWith('ad:') || reply?.startsWith('at:') || reply === 'appt_ok' || reply === 'appt_change') {
    return send(await handleAppt(admin, s, reply));
  }
  // A photo or file while we wait for a typed answer: ask for the answer (don't start a print order by mistake).
  if (media && TEXT_STATES.includes(s.state)) {
    return send(buttons(s.state === 'ask_name' ? N.typeNameFirst : s.state === 'ask_mobile' ? N.typeMobileFirst : N.typeFirst, [{ id: 'cancel', title: L.cancel }]));
  }
  if (ig && reply === 'link_wa') {
    const linked = await igLinkedPhone(admin, wa).catch(() => null);
    if (linked) await send(text(IG.linkedAlready(String(linked).slice(-4))));
    return send(await linkOffer(admin, wa));
  }

  if (reply?.startsWith('cats:')) {
    return send(moreCatsMenu(lang, Number(reply.slice(5)) || 0));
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
  if (reply === 'print_help') return send(printOptions(ig));
  if (!ig && (reply === 'scan' || reply?.startsWith('scity:') || reply?.startsWith('sshop:') || reply?.startsWith('sgo:'))) return send(await scanAtShop(admin, s, reply));
  if (await handleTool(admin, s, { reply, body, media, more: !!io.more, wait: io.albumWaitMs }, send, download)) return;
  if (await handlePrint(admin, s, { reply, body, media, loc, form, more: !!io.more, wait: io.albumWaitMs }, send, download)) return;

  // Booking: name, then (Instagram) mobile.
  if (s.state === 'appt_name' || s.state === 'appt_mobile') return send(await handleAppt(admin, s, null, body));

  // A shared location outside a print order.
  if (loc) return send(buttons(N.locWhere, [{ id: 'print_help', title: 'Print a document' }, { id: 'menu', title: L.menuBtn }]));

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
    const svc = await getService(admin, s.data.service_id);
    if (svc?.needs_address) { s.state = 'ask_address'; await saveSession(admin, s); return send(text(N.askAddress)); }
    s.state = 'docs';
    await saveSession(admin, s);
    return send(docsButtons(lang, L.askDocs(svc ? docList(svc, lang) : '')));
  }

  // Step (Instagram): mobile number.
  if (s.state === 'ask_mobile') {
    const digits = body.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) return send(text(IG.badMobile));
    s.data.mobile = digits;
    const svc = await getService(admin, s.data.service_id);
    if (svc?.needs_address) { s.state = 'ask_address'; await saveSession(admin, s); return send(text(N.askAddress)); }
    s.state = 'docs';
    await saveSession(admin, s);
    return send(docsButtons(lang, IG.askDocs(svc ? docList(svc, lang) : '')));
  }

  // Step (services we post): delivery address.
  if (s.state === 'ask_address') {
    const addr = body.replace(/\s+/g, ' ').trim();
    const pin = (addr.match(/\b(\d{6})\b/) || [])[1];
    if (addr.length < 12 || addr.length > 300 || !pin) return send(text(N.badAddress));
    s.data.address = addr; s.data.pin = pin;
    s.state = 'docs';
    await saveSession(admin, s);
    const svc = await getService(admin, s.data.service_id);
    return send(docsButtons(lang, (ig ? IG : L).askDocs(svc ? docList(svc, lang) : '')));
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
      const svc0 = await getService(admin, s.data.service_id);
      const groups = reqGroups(svc0, lang);
      // A file is needed only when the service has documents to send.
      if (!(s.data.files || []).length && groups.upload.length) return send(docsButtons(lang, ig ? IG.needFile : L.needFile));
      // Details to type (wording, numbers, property details): ask for them before placing the order.
      if (groups.type.length && !s.data.details) {
        s.state = 'ask_details';
        await saveSession(admin, s);
        return send(text(L.askDetails(numbered(groups.type))));
      }
      return finishOrder();
    }
    return send(docsButtons(lang, ig ? IG.notFile : L.notFile));
  }

  // Step: details the customer types (one message).
  if (s.state === 'ask_details') {
    const typed = body.replace(/[ \t]+/g, ' ').trim();
    if (typed.length < 3) return send(text(L.badDetails));
    s.data.details = typed.slice(0, 2000);
    await saveSession(admin, s);
    return finishOrder();
  }

  async function finishOrder() {
    {
      try {
        const { app, pay, svc, link, checking } = await placeOrder(admin, s);
        s.state = 'menu'; s.data = { last_order: app.id };
        await saveSession(admin, s);
        const amt = rupees(pay.total);
        if (checking) await send(text(L.placedCheck(app.reference, field(svc, 'name', lang))));
        else if (link?.short_url) await send(linkButton(L.placed(app.reference, field(svc, 'name', lang), amt), L.pay(amt), link.short_url));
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
  }

  // Anything else: remember it (for the team), look for a matching service, else show the menu.
  if (body) { s.data.last_text = body.slice(0, 500); await saveSession(admin, s); }
  if (s.state === 'start') { s.state = 'menu'; await saveSession(admin, s); return send(mainMenu(lang, ig)); }
  if (body && s.state === 'menu') {
    const found = await typedAnswer(admin, body, lang, ig);
    if (found?.orders) { for (const m of await myOrders(admin, wa, lang)) await send(m); return; }
    if (found) return send(found);
  }
  // Just greeted: show the menu plainly rather than "Sorry, I did not understand".
  return send(greeted ? mainMenu(lang, ig) : menuWith(ig ? IG.unknown : L.unknown, lang, ig));
}

// ---------- booking an office visit or a call back ----------
const dayRows = (kind, days) => days.map((d) => ({ id: `ad:${kind}:${d.ymd}`, title: d.label, description: `${d.slots.length} time${d.slots.length > 1 ? 's' : ''} free` }));
const SLOTS_PER_PAGE = 8;

/** Every booking step. reply = a tapped button / list row, body = typed text (name, mobile). Returns the message to send. */
async function handleAppt(admin, s, reply, body = '') {
  const ig = isIg(s.phone);
  const save = () => saveSession(admin, s);
  const teamBtns = [{ id: 'team', title: N.chatTeam }, { id: 'menu', title: S.en.menuBtn }];
  const settings = await loadSettings(admin).catch(() => null);
  if (!settings?.active) { s.state = 'menu'; s.data = {}; await save(); return buttons(N.apptClosed, teamBtns); }

  // 1. Pick a day.
  if (reply === 'appt:visit' || reply === 'appt:call' || reply === 'appt_change') {
    const kind = reply === 'appt_change' ? (KINDS[s.data.appt?.kind] ? s.data.appt.kind : 'visit') : reply.slice(5);
    const days = await openDays(admin, settings);
    s.state = 'menu'; s.data = { appt: { kind } }; await save();
    if (!days.length) return buttons(N.apptNoDays, teamBtns);
    return listMenu(N.apptDays(kind), 'Days', [...dayRows(kind, days), { id: 'menu', title: 'Back to menu' }], 'Days with free times');
  }
  // 2. Pick a time on that day (8 at a time).
  if (reply?.startsWith('ad:')) {
    const [, kind, ymd, pg] = reply.split(':');
    if (!KINDS[kind]) return mainMenu('en', ig);
    const page = Math.max(0, Number(pg) || 0);
    const days = await openDays(admin, settings, 99);
    const day = days.find((d) => d.ymd === ymd);
    if (!day) return days.length ? listMenu(`Sorry, that day is full now.\n\n${N.apptDays(kind)}`, 'Days', [...dayRows(kind, days.slice(0, 9)), { id: 'menu', title: 'Back to menu' }], 'Days with free times') : buttons(N.apptNoDays, teamBtns);
    const slice = day.slots.slice(page * SLOTS_PER_PAGE, page * SLOTS_PER_PAGE + SLOTS_PER_PAGE);
    const rows = slice.map((sl) => ({ id: `at:${kind}:${ymd}:${sl.minutes}`, title: sl.label }));
    if ((page + 1) * SLOTS_PER_PAGE < day.slots.length) rows.push({ id: `ad:${kind}:${ymd}:${page + 1}`, title: N.later, description: N.laterD });
    rows.push({ id: `appt:${kind}`, title: N.otherDay });
    return listMenu(N.apptSlots(day.label), 'Times', rows, 'Free times');
  }
  // 3. Time picked: ask the name.
  if (reply?.startsWith('at:')) {
    const [, kind, ymd, min] = reply.split(':');
    if (!KINDS[kind] || !/^\d{4}-\d{2}-\d{2}$/.test(ymd || '') || !/^\d{1,4}$/.test(min || '')) return mainMenu('en', ig);
    s.state = 'appt_name'; s.data = { appt: { kind, ymd, minutes: Number(min) } }; await save();
    return buttons(N.apptName(kind), [{ id: 'cancel', title: S.en.cancel }]);
  }
  const a = s.data.appt || {};
  const confirmMsg = () => buttons(N.apptConfirm(a.kind, fmtFull(slotInstant(a.ymd, a.minutes)), a.name, a.mobile),
    [{ id: 'appt_ok', title: N.confirm }, { id: 'appt_change', title: N.change }, { id: 'cancel', title: S.en.cancel }]);
  // 4. Name (and on Instagram, a mobile number), then confirm.
  if (s.state === 'appt_name') {
    const name = String(body || '').replace(/\s+/g, ' ').trim();
    if (!name || name.length < 2 || name.length > 60 || /\d{4,}/.test(name)) return text(S.en.badName);
    a.name = name; s.name = s.name || name;
    if (ig) { s.state = 'appt_mobile'; s.data.appt = a; await save(); return text('Thank you. Please type the *10-digit mobile number* we can call about this booking.'); }
    a.mobile = phone10(s.phone);
    s.state = 'appt_confirm'; s.data.appt = a; await save();
    return confirmMsg();
  }
  if (s.state === 'appt_mobile') {
    const digits = String(body || '').replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '');
    if (!/^[6-9]\d{9}$/.test(digits)) return text(IG.badMobile);
    a.mobile = digits;
    s.state = 'appt_confirm'; s.data.appt = a; await save();
    return confirmMsg();
  }
  // 5. Confirm: the database checks the time again and saves it.
  if (reply === 'appt_ok') {
    if (s.state !== 'appt_confirm' || !a.name || !a.mobile || !KINDS[a.kind]) return mainMenu('en', ig);
    try {
      const { appt, settings: st } = await book(admin, { kind: a.kind, ymd: a.ymd, minutes: a.minutes, name: a.name, mobile: a.mobile, channel: ig ? 'instagram' : 'whatsapp' });
      s.state = 'menu'; s.data = {}; await save();
      pushToAdmins(admin, { title: `New ${KINDS[a.kind].toLowerCase()} (${ig ? 'Instagram' : 'WhatsApp'})`, body: `${a.name} · ${fmtFull(appt.slot_start)}`, url: '/admin-appointments', tag: `appt-${appt.id}` }).catch(() => {});
      return buttons(N.apptBooked(appt, a.kind, st.location || businessInfo.address, st.note), [{ id: 'orders', title: S.en.myOrders }, { id: 'menu', title: S.en.menuBtn }]);
    } catch (e) {
      if (e?.userFacing) return buttons(`Sorry: ${e.message}`, [{ id: `appt:${a.kind}`, title: 'Pick another time' }, { id: 'team', title: N.chatTeam }, { id: 'cancel', title: S.en.cancel }]);
      console.error('[wa-appt] book', e?.message || e);
      return buttons(N.apptFail, [{ id: `appt:${a.kind}`, title: 'Pick another time' }, { id: 'team', title: N.chatTeam }]);
    }
  }
  return mainMenu('en', ig);
}

// ---------- typed questions ("pan card", "passport price", "xerox") ----------
async function searchServices(admin, q) {
  const words = [...new Set(String(q).toLowerCase().replace(/[^a-z0-9\s]+/g, ' ').split(/\s+/)
    .map((w) => SEARCH_ALIAS[w] || w).filter((w) => w.length >= 3 && !SEARCH_STOP.has(w)))].slice(0, 5);
  if (!words.length) return [];
  // All live services (a few dozen rows), then the same forgiving match as the app's search box:
  // "passports", "pasport", "aadhar", "pancard" still find the service.
  const { data, error } = await admin.from('services').select('id,name,name_te,category,short_description,display_order').eq('active', true);
  if (error) { console.error('[wa-search]', error.message); return []; }
  const rows = (data || []).sort((a, b) => (a.display_order ?? 999) - (b.display_order ?? 999) || a.name.localeCompare(b.name));
  return fuzzyFilter(rows, words.join(' '), serviceFields).items.slice(0, 9);
}

/** A reply for typed text, or null. */
async function typedAnswer(admin, body, lang, ig) {
  const t = body.toLowerCase();
  if (/\b(xerox|print|prints|printout|print out|zerox|photocopy|copies|passport size|passport photos?|collage|id card copy|aadhaar copy)\b/.test(t)) return printOptions(ig);
  if (/\b(my orders?|order status|status|track|tracking)\b/.test(t)) return { orders: true };
  if (/\b(appointment|book a visit|visit|call me|callback|call back)\b/.test(t)) return buttons(N.contact, [{ id: 'team', title: N.chatTeam }, { id: 'appt:call', title: N.callBack }, { id: 'appt:visit', title: N.visit }]);
  const found = await searchServices(admin, body).catch(() => []);
  if (found.length === 1) { const svc = await getService(admin, found[0].id); if (svc) return serviceCard(svc, lang); }
  if (!found.length) return null;
  const rows = found.map((r) => ({ id: `svc:${r.id}`, title: r.name, description: r.name.length > 24 ? r.name : (r.short_description || r.category || '') }));
  const m = listMenu(N.found(body.slice(0, 40)), S[lang].servicesBtn, [...rows, { id: 'menu', title: S[lang].back }], 'Matching services');
  return m;
}

// ---------- printing on WhatsApp ----------
// Customer sends a PDF / Word file / photo -> copies -> B&W or colour -> one or both sides -> shop
// -> the print system makes the order and we send its pay link. After payment the print system
// puts it in the shop's print queue and messages back here (api/print-push.js) when it is printed.
const P = {
  help: '🖨️ *Print a document*\nSend the *PDF, Word (.docx) file or photo* you want printed, right here in this chat. Max 20 MB.\n\nYou choose copies, colour and a shop, pay online, and collect the prints at the shop.',
  got: (n) => `📄 Got *${n}*.\nHow many copies do you want printed?`,
  gotMany: (files) => `📄 Got *${files.length} files* (${describeFiles(files)}).\nThey will be printed as *one order* with one payment.\n\nHow many copies of each file?`,
  added: (n, total) => `➕ Added ${n > 0 ? `${n} more file${n > 1 ? 's' : ''}` : 'that file'}. This order now has *${total} files*; your choices apply to all of them.`,
  lockedLeftOut: (names) => `🔒 ${names.join(', ')} ${names.length > 1 ? 'are' : 'is'} locked with a password, so ${names.length > 1 ? 'they were' : 'it was'} left out of this order. Send ${names.length > 1 ? 'each one' : 'it'} on its own afterwards and we'll ask for the password.\n\n`,
  formOne: (n) => `📄 Got *${n}*.\nTap *Choose print options* to pick colour, copies and the rest in one form.`,
  formMany: (files) => `📄 Got *${files.length} files* (${describeFiles(files)}).\nThey will be printed as *one order* with one payment. Tap *Choose print options* to pick colour, copies and the rest in one form.`,
  formWait: 'Tap *Choose print options* in the message above to pick colour and copies. Or answer here, one question at a time.',
  shopCant: (shop, what) => `*${shop}* can't print ${what} right now. Please pick another shop:`,
  badPages: (why) => `${why}\n\nTap *Fix pages* to type the pages again, or *Print all pages*.`,
  formOld: 'That form was for an earlier order. Send your file again to start a new print order.',
  formStale: 'That form is out of date because the order changed. Please use the newest *Choose print options* button below it.',
  finishAsk: (fp) => `Do you want it bound or laminated after printing?\n\n${fp.spiral ? `📘 Spiral binding: ${perPage(fp.spiral)} per book (one book per copy)\n` : ''}${fp.laminate ? `✨ Lamination: ${perPage(fp.laminate)} per sheet\n` : ''}\nYou see the exact total with the Pay button.`,
  noSpiral: 'This file is one sheet, so it can\'t be spiral bound. We are printing it without binding.',
  check: (pr, shop, price, lines) => `🧾 *Check your order*\n\n📄 ${pr.label || (pr.files?.length > 1 ? `${pr.files.length} files (${describeFiles(pr.files)})` : pr.filename)}\n${lines || `🔢 ${pr.copies} cop${pr.copies > 1 ? 'ies' : 'y'}\n🎨 ${pr.colorMode === 'color' ? 'Colour' : 'Black & white'}${pr.image ? (pr.paper === 'glossy' ? ', glossy photo paper' : ', normal paper') : pr.tool ? '' : pr.duplex ? ', both sides' : ', one side'}`}\n🏪 Collect at *${shop}*\n💰 ${price ? `${price} a page. ` : ''}You see the exact total with the Pay button.`,
  copiesOther: 'Type the number of copies (1–100).',
  badCopies: 'Please type a number from 1 to 100.',
  color: 'Black & white or colour?',
  sides: 'Print on one side of the paper, or both sides?',
  shop: (rows) => `Where do you want to collect your prints?\n\n${rows}`,
  gotFile: (n) => (n > 1 ? `✅ Got your ${n} files.\n\n` : '✅ Got your file.\n\n'),
  where: (ig) => ig ? '📍 *Which city are you in?*\nWe show only the print shops in your city. Tap your city below.'
    : '📍 *Which city are you in?*\nWe show only the print shops in your city. Tap your city below, or share your location (📎 › Location) to see the nearest shops.',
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
  placed: (o, shop, c) => `🧾 *Print order ${o.code}*\n\n${c.label ? `🖼️ ${c.label}\n` : ''}📄 ${o.files > 1 ? `${o.files} files, ${o.pages} pages in all` : `${o.pages} ${/on one side|Booklet/.test(c.picked || '') ? 'printed side' : 'page'}${o.pages > 1 ? 's' : ''}${c.picked ? ` (${c.picked})` : ''}`}${c.lines ? `\n${c.lines}` : ` × ${c.copies} cop${c.copies > 1 ? 'ies' : 'y'}\n🎨 ${c.colourPages ? `Colour on pages ${c.colourPages}, the rest black & white` : c.colorMode === 'color' ? 'Colour' : 'Black & white'}, ${c.duplex ? 'both sides' : 'one side'}${c.paper === 'glossy' ? ', glossy photo paper' : c.paper === 'bond' ? ', bond paper' : c.paper === 'legal' ? ', Legal size paper' : c.paper === 'a3' ? ', A3 paper' : ''}`}${finishLines(c.finishing)}\n🏪 Collect at: *${shop}*\n💰 Total: *${perPage(o.amount)}*\n\nPay with the button below (UPI, card or net banking) within 2 hours. As soon as you pay, your file goes to the shop's printer and we message you when it is ready. Your file is deleted after printing.${o.readyNote ? `\n\n⏰ ${o.readyNote}` : ''}`,
  pay: (amt) => `Pay ${amt}`,
};
const MAX_COPIES = 100;
const MAX_PRINT_FILES = 10;                 // same limit as the print site's multi-file order
const ALBUM_WAIT_MS = 4000;                 // how long to wait for the rest of an album
const JOIN_MS = 10 * 60 * 1000;             // a file within 10 min joins the order still being set up
const copiesBtns = [{ id: 'pc:1', title: '1 copy' }, { id: 'pc:2', title: '2 copies' }, { id: 'pc:more', title: 'More copies' }];

/** What the files are, in a few words: "3 photos", "2 PDFs and 1 photo". */
function describeFiles(files) {
  const n = { photo: 0, PDF: 0, 'Word file': 0 };
  for (const f of files) n[f.image ? 'photo' : f.mime === 'application/pdf' ? 'PDF' : 'Word file']++;
  const parts = Object.entries(n).filter(([, c]) => c).map(([k, c]) => `${c} ${k}${c > 1 ? 's' : ''}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0];
}

/**
 * Adds one file to the customer's print order being set up, safely when several files of an album
 * arrive at the same moment (each in its own webhook call): the session row is only written if nobody
 * changed it since we read it (compare-and-swap on updated_at), else we read again and retry.
 */
async function addPrintFile(admin, s, file) {
  for (let i = 0; i < 8; i++) {
    const { data: row } = await admin.from('wa_sessions').select('*').eq('phone', s.phone).maybeSingle();
    const cur = row || { phone: s.phone, lang: s.lang || 'en', state: 'menu', data: {} };
    const pr0 = cur.data?.print;
    const joining = !!(pr0 && Array.isArray(pr0.files) && !pr0.tool && printFlow(cur.state) && cur.state !== 'print_password' && cur.state !== 'print_retry'
      && pr0.files.length < MAX_PRINT_FILES && Date.now() - (pr0.files.at(-1)?.at || 0) < JOIN_MS
      && !pr0.files.some((f) => f.media_id === file.media_id));
    const data = joining ? { ...cur.data, print: { ...pr0, files: [...pr0.files, file] } } : { print: { files: [file] } };
    const state = joining ? cur.state : 'print_collect';
    // A stamp with random microseconds, never equal to the one we read, so two writers in the same
    // millisecond can't both match it.
    let stamp;
    do { stamp = `${new Date().toISOString().slice(0, 23)}${String(crypto.randomInt(0, 1000)).padStart(3, '0')}Z`; } while (row && new Date(stamp).getTime() === new Date(row.updated_at).getTime() && stamp.slice(20, 26) === String(row.updated_at).slice(20, 26));
    const upd = { state, data, updated_at: stamp, ...(s.name && !cur.name ? { name: s.name } : {}) };
    if (!row) {
      const { error } = await admin.from('wa_sessions').insert({ phone: s.phone, lang: cur.lang, ...upd });
      if (!error) { Object.assign(s, upd); return; }
      continue;
    }
    const { data: hit, error } = await admin.from('wa_sessions').update(upd).eq('phone', s.phone).eq('updated_at', row.updated_at).select('phone');
    if (!error && hit?.length) { Object.assign(s, upd); return; }
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
  }
  // Could not get a clean write (very busy): keep this file on its own.
  s.state = 'print_collect'; s.data = { print: { files: [file] } };
  await saveSession(admin, s);
}

/** All files are in: ask the next question (or the PDF password when it's a single locked PDF). */
async function filesReady(s, save, admin, send) {
  const pr = s.data.print;
  let files = pr.files || [];
  const locked = files.filter((f) => f.locked);
  // Keep the single-file fields the rest of the flow uses (first file).
  const mirror = (f) => Object.assign(pr, { media_id: f.media_id, mime: f.mime, filename: f.filename });
  if (files.length === 1 && locked.length === 1) {
    mirror(files[0]); pr.image = false;
    s.state = 'print_password'; pr.tries = 0; await save();
    return buttons(P.askPassword(files[0].filename), [{ id: 'cancel', title: 'Cancel' }]);
  }
  let note = '';
  if (locked.length) {
    files = files.filter((f) => !f.locked);
    note = P.lockedLeftOut(locked.map((f) => f.filename));
    if (!files.length) { s.state = 'menu'; s.data = {}; await save(); return buttons(note, [{ id: 'contact', title: 'Talk to us' }, { id: 'menu', title: S.en.menuBtn }]); }
  }
  pr.files = files; mirror(files[0]);
  pr.image = files.every((f) => f.image);
  if (!pr.image) { /* a PDF/Word file among photos: normal paper only */ if (pr.paper === 'glossy') pr.paper = null; }
  const before = pr.prompted || 0;
  pr.prompted = files.length;
  // Still choosing copies (or just starting): the full question.
  if (s.state === 'print_collect' || s.state === 'print_copies') {
    const fallback = buttons(note + (files.length > 1 ? P.gotMany(files) : P.got(files[0].filename)), copiesBtns);
    if (!admin) { s.state = 'print_copies'; await save(); return fallback; }
    const intro = note + (files.length > 1 ? P.formMany(files) : P.formOne(files[0].filename));
    await offerForm(admin, s, send, save, intro, fallback);
    return null;
  }
  // The form is open: send a fresh one that fits all the files now (sides for documents, paper for photos).
  // The older form then can't be used, so the order is never printed with choices made for fewer files.
  if (s.state === 'print_form' && admin) {
    const fallback = buttons(note + P.added(files.length - before, files.length) + '\n\nHow many copies of each file?', copiesBtns);
    await offerForm(admin, s, send, save, note + P.added(files.length - before, files.length) + '\n\nTap *Choose print options* below to pick them for all the files.', fallback);
    return null;
  }
  // Later steps already answered: just say the order grew; the same choices apply to every file.
  await save();
  return text(note + P.added(files.length - before, files.length));
}
const printFlow = (st) => typeof st === 'string' && st.startsWith('print_');

// Where the customer is: their shared location, else the city they picked (null = not asked yet).
const whereOf = (pr) => pr?.loc || (pr?.city ? { city: pr.city } : null);

/** Asks which city the customer is in (or to share their location), so only shops there are offered. */
async function askWhere(s) {
  const ig = isIg(s.phone);
  s.state = 'print_where';
  const cities = (await shopCities()).slice(0, 2);
  return { state: s, msg: buttons(P.where(ig), [...cities.map((c) => ({ id: `pcity:${c.id}`, title: c.name.slice(0, 20) })), { id: 'cancel', title: 'Cancel' }]) };
}

async function askShop(s, send) {
  const pr = s.data.print;
  const ig = isIg(s.phone);
  // Shops are shown only for the customer's city: ask where they are first.
  if (!whereOf(pr)) return askWhere(s);
  let all = [];
  try { all = await printableShops(whereOf(pr)); } catch (e) { console.error('[wa-print] shops', e); }
  // Only shops whose printer can do what the customer chose (colour, both sides).
  const wantColor = pr.colorMode === 'color', wantDuplex = !!pr.duplex;
  const wantGlossy = pr.paper === 'glossy';
  const shops = all.filter((sh) => (!wantColor || sh.can?.color !== false) && (!wantDuplex || sh.can?.duplex !== false) && (!wantGlossy || sh.prices?.glossy));
  if (all.length && !shops.length) {
    // Shops are open, but none can print this: offer the choice they can.
    if (wantColor && all.some((sh) => sh.can?.color !== false) === false) {
      s.state = 'print_color'; pr.colorMode = null; delete pr.groups; pr.mixed = false;
      return { state: s, msg: buttons(P.noColorShop, [{ id: 'pm:bw', title: 'Black & white' }, { id: 'cancel', title: 'Cancel' }]) };
    }
    s.state = 'print_sides'; pr.duplex = null; delete pr.groups; pr.mixed = false;
    return { state: s, msg: buttons(P.noDuplexShop, [{ id: 'ps:1', title: 'One side' }, { id: 'cancel', title: 'Cancel' }]) };
  }
  if (!shops.length) {
    const city = all.area?.city || (pr.city ? pr.city.replace(/^./, (c) => c.toUpperCase()) : null);
    s.state = 'menu'; s.data = {};
    return { state: s, msg: buttons(P.noShop + (city ? `\n\n(Shops in ${city}.)` : ''), [{ id: 'contact', title: 'Talk to us' }, { id: 'menu', title: S.en.menuBtn }]) };
  }
  const isColor = pr.colorMode === 'color';
  const doorShop = pr.form && !ig ? shops.slice(0, 8).find((sh) => Number.isFinite(Number(sh.lat)) && Number.isFinite(Number(sh.lng)) && sh.lat !== null) : null;
  const pick = shops.slice(0, doorShop ? 7 : 8);   // list: shops + Home delivery + Change city + Cancel (WhatsApp allows 10 rows)
  const rows = pick.map((sh) => {
    const p = sh.prices || {};
    const price = wantGlossy ? p.glossy : isColor ? p.color : p.bw;
    // A shop that is closed, on a break or busy but still takes orders says so: "Busy till 4:30 PM".
    const later = !sh.canPrint && sh.status?.short ? `${sh.status.short}${sh.status.opensAt ? ' till ' + new Date(new Date(sh.status.opensAt).getTime() + 30000).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).toUpperCase() : ''}` : '';
    return { id: `pshop:${sh.slug}`, title: sh.name, description: [later, `${wantGlossy ? 'Glossy' : isColor ? 'Colour' : 'B&W'} ${perPage(price)}/page`, Number.isFinite(sh.km) ? `${sh.km} km` : '', sh.area || sh.city || ''].filter(Boolean).join(' · ').slice(0, 72) };
  });
  s.state = 'print_shop';
  pr.shops = Object.fromEntries(pick.map((sh) => [sh.slug, sh.name]));
  // What each shop offers besides paying online: pay at the counter (up to its limit), doorstep delivery (WhatsApp only: needs a location).
  pr.info = Object.fromEntries(pick.map((sh) => [sh.slug, {
    counter: sh.counter && Number(sh.counter.max) > 0 ? Number(sh.counter.max) : null,
    door: !ig && Number.isFinite(Number(sh.lat)) && Number.isFinite(Number(sh.lng)) && sh.lat !== null,
  }]));
  pr.prices = Object.fromEntries(pick.map((sh) => [sh.slug, sh.prices || {}]));
  if (doorShop) rows.push({ id: `pdoor:${doorShop.slug}`, title: 'Home delivery', description: `Printed at ${doorShop.name}, brought to you. Fee by distance.` });
  rows.push({ id: 'pwhere', title: 'Change city', description: 'Pick another city or share your location' });
  const tip = !ig && !pr.loc ? `\n\n${N.locTip}` : '';
  const area = all.area?.mode === 'nearest' && all.area.note ? `${all.area.note}\n\n` : all.area?.city ? `📍 Shops in *${all.area.city}*\n\n` : '';
  return { state: s, msg: listMenu(area + P.shop((ig ? 'Pick a shop below.' : 'Tap *Shops* and pick one.') + tip), 'Shops', [...rows, { id: 'cancel', title: 'Cancel' }], pr.loc ? 'Nearest shops' : 'Print shops') };
}

/** How to pay / get the prints, when the shop offers more than "pay online, collect". */
function fulfilChoice(pr, slug) {
  const info = pr.info?.[slug] || {};
  const body = N.fulfil(pr.shops[slug], info.counter ? perPage(info.counter) : null) + (info.door ? N.fulfilDoor : '');
  return buttons(body, [
    { id: 'pf:online', title: N.payOnline },
    ...(info.counter ? [{ id: 'pf:counter', title: N.payCounter }] : []),
    ...(info.door ? [{ id: 'pf:door', title: N.homeDelivery }] : []),
  ]);
}

const locationRequest = (body) => ({ type: 'interactive', interactive: { type: 'location_request_message', body: { text: body }, action: { name: 'send_location' } } });

// ---------- the one-screen print options form (WhatsApp only) ----------
/** Sends the print options form; if it can't be used right now, asks the old way (fallback message). Never throws. */
async function offerForm(admin, s, send, save, intro, fallback) {
  const pr = s.data.print;
  const old = async () => {
    s.state = 'print_copies'; delete pr.formToken; delete pr.formOpts;
    await save(); await send(fallback); return true;
  };
  try {
    if (isIg(s.phone) || process.env.WHATSAPP_PRINT_FORM === 'off') return await old();
    const w = whereOf(pr);
    if (!w && await printFormId(admin, FORM_KEY)) {
      // The form's second page lists shops: ask the customer's city first (one tap), then send the form with that city's shops.
      pr.whereNext = { intro, fallback };
      const r = await askWhere(s);
      r.msg.interactive.body.text = P.gotFile(pr.files?.length || 1) + r.msg.interactive.body.text;
      await save(); await send(r.msg); return true;
    }
    const open = await printableShops(w).catch(() => []);
    // Two pages (options, then shop and payment) when shops are open; else, or if that form can't be made, one page.
    // Shops on the form only when we know the customer's city: otherwise the one-page form, and the chat asks the city.
    const top = w ? open.slice(0, 8) : [];
    // v4 (with "More options?") for one plain PDF, only once switched on; if it can't be used, v3, then v2, then questions.
    const files0 = pr.files || [];
    const onePdf = files0.length === 1 && !pr.tool && files0[0].mime === 'application/pdf';
    let key = FORM_KEY, id = null;
    if (top.length && onePdf && v4On()) { id = await printFormId(admin, FORM_KEY_V4); if (id) key = FORM_KEY_V4; }
    if (!id && top.length) { key = FORM_KEY; id = await printFormId(admin, FORM_KEY); }
    if (!id) { key = FORM_KEY_V2; id = await printFormId(admin, FORM_KEY_V2); }
    if (!id) return await old();
    const two = key === FORM_KEY || key === FORM_KEY_V4;
    const canColor = !open.length || open.some((sh) => sh.can?.color !== false);
    const glossy = open.some((sh) => sh.prices?.glossy && sh.can?.color !== false);
    const colours = pr.forceColour ? [opt('color', 'Colour')] : canColor ? [opt('bw', 'Black & white'), opt('color', 'Colour')] : [opt('bw', 'Black & white')];
    const ids = colours.map((c) => c.id);
    const files = pr.files || [];
    const kinds = new Set(files.map((f) => fileKind(pr, f)));
    const hasDoc = kinds.has('doc'), hasPhoto = kinds.has('photo');
    const names = (k) => (pr.tool ? pr.label : files.filter((f) => fileKind(pr, f) === k).map((f) => f.filename).join(', ')).slice(0, 120) || ' ';
    const g = pr.groups || {};
    const colourOr = (v, dflt) => (ids.includes(v) ? v : ids.includes(dflt) ? dflt : ids[0]);
    const data = {
      file_label: pr.label || (files.length > 1 ? `${files.length} files (${describeFiles(files)})` : pr.filename || 'Your file'),
      show_docs: hasDoc, doc_title: pr.tool ? pr.label : 'PDF and Word files', doc_names: pr.tool ? 'One A4 sheet, real size' : names('doc'),
      doc_colours: colours, doc_colour_init: colourOr(g.doc?.colorMode, 'bw'), doc_copies_init: String(g.doc?.copies || pr.copies || 1),
      show_sides: hasDoc && !pr.tool, doc_sides_init: g.doc?.duplex ? 'both' : 'one',
      show_photos: hasPhoto, photo_names: names('photo'),
      photo_colours: colours, photo_colour_init: colourOr(g.photo?.colorMode, 'color'), photo_copies_init: String(g.photo?.copies || pr.copies || 1),
      show_paper: hasPhoto && glossy, papers: [opt('normal', 'Normal paper'), opt('glossy', 'Glossy photo paper')], photo_paper_init: g.photo?.paper === 'glossy' ? 'glossy' : 'normal',
    };
    let pages = false;
    if (two) {
      const ig = isIg(s.phone);
      const hasXY = (sh) => !ig && Number.isFinite(Number(sh.lat)) && Number.isFinite(Number(sh.lng)) && sh.lat !== null;
      const counterMax = (sh) => (sh.counter && Number(sh.counter.max) > 0 ? Number(sh.counter.max) : null);
      // "Pages to print" only for one plain PDF (not a sheet the bot made).
      pages = files.length === 1 && !pr.tool && files[0].mime === 'application/pdf';
      const line = (sh) => {
        const p = sh.prices || {};
        const price = [p.bw ? `B&W ${perPage(p.bw)}` : '', p.color && sh.can?.color !== false ? `colour ${perPage(p.color)}` : ''].filter(Boolean).join(', ');
        return [price && `${price} a page`, Number.isFinite(sh.km) ? `${sh.km} km` : (sh.area || sh.city || ''), counterMax(sh) ? 'Pay at counter OK' : '']
          .filter(Boolean).join(' · ').slice(0, 280) || ' ';
      };
      pr.formShops = Object.fromEntries(top.map((sh) => [sh.slug, {
        name: sh.name, counter: counterMax(sh), door: hasXY(sh), color: sh.can?.color !== false, duplex: sh.can?.duplex !== false,
        glossy: !!sh.prices?.glossy, prices: sh.prices || {}, papers: Array.isArray(sh.can?.papers) ? sh.can.papers : [],
      }]));
      const maxCounter = Math.max(0, ...top.map((sh) => counterMax(sh) || 0));
      Object.assign(data, {
        show_pages: pages, pages_hint: 'Leave empty to print every page. Example: 2-5 or 1, 3, 7', pages_init: pages ? String(pr.pageRange || '') : '',
        shops: top.map((sh) => optD(sh.slug, String(sh.name).slice(0, 30), line(sh))),
        shop_init: pr.formShops[pr.slug] ? pr.slug : top[0].slug,
        show_door: top.some(hasXY),
        gets: [optD('collect', 'Collect at the shop', 'Pick up your prints at the shop'), optD('door', 'Home delivery', 'Mahabubnagar town only. Fee by distance. Pay online.')],
        show_counter: maxCounter > 0,
        pays: [optD('online', 'Pay online now', 'UPI, card or net banking'), optD('counter', 'Pay at the counter', `When you collect. Only at shops marked Pay at counter OK, up to ${perPage(maxCounter)}.`)],
      });
      if (key === FORM_KEY_V4) Object.assign(data, moreOptionsData(top, canColor));
    }
    const token = `pf.${crypto.randomBytes(6).toString('hex')}`;
    pr.formToken = token; pr.formOpts = { doc: hasDoc, photo: hasPhoto, colours: ids, sides: data.show_sides, glossy, two, pages, key, v4: key === FORM_KEY_V4 };
    s.state = 'print_form'; await save();
    try { await send(formMessage(id, token, intro, data)); }
    catch (e1) {
      // Meta's guide shows the form's data both as an object and as text: try the other way once.
      try { await send(formMessage(id, token, intro, JSON.stringify(data))); }
      catch (e2) {
        console.error('[wa-flow] form not sent', e1?.message, e2?.message);
        await markFormBroken(admin, e2?.message, key);
        return await old();
      }
    }
    return true;
  } catch (e) {
    console.error('[wa-flow] form', e?.message);
    return old().catch(() => true);
  }
}

/** Finishing lines for the order message. */
function finishLines(f) {
  if (!f) return '';
  return [f.staple && '📎 Staple', f.cover && '📁 File cover', f.spiral && '📘 Spiral binding', f.hard && '📕 Hard binding', f.laminate && '✨ Lamination'].filter(Boolean).map((x) => '\n' + x).join('');
}
/** The choices on the v4 form's "More options" page, from what the listed shops offer (a shop that can't do
 *  the pick is caught when the customer chooses it, like colour today). */
const FINISHES = [
  ['staple', 'Staple', (p) => p.staple, (p) => `${perPage(p.staple)} a copy`],
  ['cover', 'File cover', (p) => p.fileCover, (p) => `${perPage(p.fileCover)} a copy`],
  ['staple_cover', 'Staple and file cover', (p) => p.staple && p.fileCover, (p) => `${perPage(p.staple + p.fileCover)} a copy`],
  ['spiral', 'Spiral binding', (p) => p.spiral, (p) => `${perPage(p.spiral)} a book`],
  ['hard', 'Hard binding', (p) => p.hardBind, (p) => `${perPage(p.hardBind)} a book, takes longer`],
  ['lam', 'Lamination', (p) => p.laminate, (p) => `${perPage(p.laminate)} a sheet`],
];
function moreOptionsData(shops, canColor) {
  const first = (test) => shops.map((sh) => sh.prices || {}).find(test);
  const finishes = [optD('none', 'No finishing', 'Just print')];
  for (const [id, title, has, price] of FINISHES) { const p = first(has); if (p) finishes.push(optD(id, title, shops.length > 1 ? `From ${price(p)} at some shops` : price(p))); }
  return {
    show_more: true,
    nups: [opt('1', '1 (normal)'), opt('2', '2 on one side'), opt('4', '4 on one side'), opt('6', '6 on one side'), opt('9', '9 on one side, small text'), opt('16', '16 on one side, slides only')],
    show_layout: shops.some((sh) => sh.can?.duplex !== false),
    layouts: [optD('normal', 'Normal', 'Pages in order'), optD('booklet', 'Booklet', 'Folded A5, both sides, stapled in the middle')],
    show_colour_pages: canColor,
    finishes,
    ...paperChoices(shops),
  };
}
// Bond, Legal and A3 (print additions build 2): offered where a listed shop has a price, and for Legal and A3
// where that shop's printer reports the size. Prices are per printed side.
const PAPERS = [
  ['bond', 'Bond paper', 'Thick A4 for agreements and certificates', ['bond', 'bondColor']],
  ['legal', 'Legal size', 'Longer than A4 (8.5 x 14 in)', ['legalBw', 'legalColor']],
  ['a3', 'A3 size', 'Twice A4, for charts and drawings', ['a3Bw', 'a3Color']],
];
function paperChoices(shops) {
  const papers = [optD('plain', 'Normal A4', 'Standard sheet')];
  for (const [id, title, what, [kb, kc]] of PAPERS) {
    const sh = shops.find((x) => (x.prices?.[kb] || x.prices?.[kc]) && (id === 'bond' || (x.can?.papers || []).includes(id)));
    if (!sh) continue;
    const p = sh.prices;
    papers.push(optD(id, title, `${what}. ${p[kb] ? `B&W ${perPage(p[kb])}` : ''}${p[kb] && p[kc] ? ', ' : ''}${p[kc] ? `colour ${perPage(p[kc])}` : ''} a side`.slice(0, 72)));
  }
  return { show_paper: papers.length > 1, papers };
}
const FINISH_OF = { staple: { staple: true }, cover: { cover: true }, staple_cover: { staple: true, cover: true }, spiral: { spiral: true }, hard: { hard: true }, lam: { laminate: true } };

/** Documents or photos: which section of the form a file belongs to. */
const fileKind = (pr, f) => (pr.tool ? (pr.image ? 'photo' : 'doc') : f.image ? 'photo' : 'doc');

/** The filled form: settings for each kind of file (documents, photos), plus the order-wide summary the rest
 *  of the flow uses (shop filters, single-file orders). */
function applyForm(pr, f) {
  const o = pr.formOpts || {};
  const num = (v) => { const n = parseInt(String(v || '1'), 10); return Number.isInteger(n) && n >= 1 && n <= MAX_COPIES ? n : 1; };
  const cols = o.colours?.length ? o.colours : ['bw', 'color'];
  const col = (v) => (cols.includes(v) ? v : cols[0]);
  pr.groups = {};
  if (o.doc || !o.photo) pr.groups.doc = { copies: num(f.doc_copies), colorMode: col(f.doc_colour), duplex: !!o.sides && f.doc_sides === 'both', paper: null };
  if (o.photo) {
    const c = col(f.photo_colour);
    pr.groups.photo = { copies: num(f.photo_copies), colorMode: c, duplex: false, paper: c === 'color' && o.glossy && f.photo_paper === 'glossy' ? 'glossy' : null };
  }
  const gs = Object.values(pr.groups);
  pr.mixed = gs.length > 1;
  pr.copies = pr.mixed ? Math.max(...gs.map((x) => x.copies)) : gs[0].copies;
  pr.colorMode = gs.some((x) => x.colorMode === 'color') ? 'color' : 'bw';
  pr.duplex = !!pr.groups.doc?.duplex;
  pr.paper = pr.groups.photo?.paper || null;
  pr.pageRange = o.pages ? String(f.doc_pages || '').replace(/\s+/g, ' ').trim().slice(0, 60) : '';
  pr.form = true;
  // v4 "More options" (missing or odd answers mean a normal print).
  delete pr.layout; delete pr.colorPages;
  if (o.v4) {
    const nup = [1, 2, 4, 6, 9, 16].includes(Number(f.m_nup)) ? Number(f.m_nup) : 1;
    const booklet = f.m_layout === 'booklet';
    const colourPages = String(f.m_colour_pages || '').replace(/\s+/g, ' ').trim().slice(0, 60);
    pr.layout = { nup: booklet ? 1 : nup, booklet };
    if (colourPages && pr.colorMode === 'bw' && o.colours?.includes('color')) { pr.colorPages = colourPages; pr.duplex = false; pr.layout.nup = 1; pr.layout.booklet = false; }
    if (pr.layout.booklet) pr.duplex = true;
    pr.finishing = FINISH_OF[f.m_finish] ? { ...FINISH_OF[f.m_finish] } : null;
    if (pr.layout.booklet && pr.finishing) { delete pr.finishing.staple; delete pr.finishing.spiral; delete pr.finishing.hard; if (!Object.keys(pr.finishing).length) pr.finishing = null; }
    pr.finishAsked = true;   // finishing was on the form: don't ask again in the chat
    // Bond, Legal or A3 (documents only; glossy stays with photos).
    if (['bond', 'legal', 'a3'].includes(f.m_paper) && !pr.groups.photo) pr.paper = f.m_paper;
  }
}

/** Page 2 of the form (shop, collect or home delivery, how to pay): check the shop can do it, then place the order. */
async function formOrder(admin, s, f, send, download, save, out) {
  const pr = s.data.print;
  const all = pr.formShops || {};
  const sh = all[f.shop];
  // Same shape the chat's shop list keeps, so "Try again", home delivery and the rest work unchanged.
  pr.shops = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.name]));
  pr.info = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, { counter: v.counter, door: v.door }]));
  pr.prices = Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.prices]));
  const fp = sh.prices || {}, fz = pr.finishing || {};
  const what = (pr.colorMode === 'color' || pr.colorPages) && !sh.color ? 'in colour' : pr.layout?.booklet && !sh.duplex ? 'as a booklet (it needs both sides)' : pr.duplex && !sh.duplex ? 'on both sides' : pr.paper === 'glossy' && !sh.glossy ? 'on glossy photo paper'
    : pr.paper === 'bond' && !(pr.colorMode === 'color' ? fp.bondColor : fp.bond) ? (pr.colorMode === 'color' ? 'in colour on bond paper' : 'on bond paper')
    : pr.paper === 'legal' && !((pr.colorMode === 'color' ? fp.legalColor : fp.legalBw) && (sh.papers || []).includes('legal')) ? 'on Legal size paper'
    : pr.paper === 'a3' && !((pr.colorMode === 'color' ? fp.a3Color : fp.a3Bw) && (sh.papers || []).includes('a3')) ? 'on A3 paper'
    : fz.staple && !fp.staple ? 'with a staple' : fz.cover && !fp.fileCover ? 'with a file cover' : fz.spiral && !fp.spiral ? 'with spiral binding' : fz.hard && !fp.hardBind ? 'with hard binding' : fz.laminate && !fp.laminate ? 'with lamination' : null;
  if (what) {
    const r = await askShop(s, send); await save();
    if (s.state === 'print_shop') await send(text(P.shopCant(sh.name, what)));
    return out(r.msg);
  }
  pr.slug = f.shop; s.state = 'print_fulfil';
  const info = pr.info[f.shop];
  if (f.get === 'door') {
    if (!info.door) {
      await save();
      return out(buttons(N.noDoor(`${sh.name} doesn't do home delivery yet.`), [{ id: 'pf:online', title: N.payOnline }, ...(info.counter ? [{ id: 'pf:counter', title: N.payCounter }] : []), { id: 'cancel', title: 'Cancel' }]));
    }
    await save();
    return handlePrint(admin, s, { reply: 'pf:door' }, send, download);
  }
  await save();
  // Pay at the counter: the print system checks the shop's own rules; if it says no, the order is payable online.
  return placePrint(admin, s, f.pay === 'counter' ? 'counter' : 'online', send, download, save, out);
}

/** The settings of a mixed order, one line for each kind of file. */
function mixedLines(pr) {
  return [pr.groups.doc && `• PDF and Word files: ${groupLine(pr, 'doc', pr.groups.doc)}`, pr.groups.photo && `• Photos: ${groupLine(pr, 'photo', pr.groups.photo)}`].filter(Boolean).join('\n');
}

/** One line of settings: "2 copies · Colour · glossy photo paper". */
function groupLine(pr, kind, g) {
  const extra = kind === 'photo' ? (g.paper === 'glossy' ? ' · glossy photo paper' : ' · normal paper')
    : pr.tool ? '' : g.duplex ? ' · both sides' : ' · one side';
  return `${g.copies} cop${g.copies > 1 ? 'ies' : 'y'} · ${g.colorMode === 'color' ? 'Colour' : 'Black & white'}${extra}`;
}

/** "Check your order" after the shop is picked (form orders): pay online, pay at the counter, or change. */
function checkMessage(pr, slug) {
  const info = pr.info?.[slug] || {};
  const p = pr.prices?.[slug] || {};
  const price = pr.paper === 'glossy' ? p.glossy : pr.colorMode === 'color' ? p.color : p.bw;
  return buttons(P.check(pr, pr.shops[slug], price && !pr.mixed ? perPage(price) : null, pr.mixed ? mixedLines(pr) : null), [
    { id: 'pf:online', title: N.payOnline },
    ...(info.counter ? [{ id: 'pf:counter', title: N.payCounter }] : []),
    { id: 'pchg', title: 'Change options' },
  ]);
}

/** Uploads the file and makes the print order. mode: 'online' | 'counter' | 'door'. */
async function placePrint(admin, s, mode, send, download, save, out) {
  const pr = s.data.print;
  const slug = pr.slug;
  // Finishing (spiral binding / lamination): asked once, for one document, when the chosen shop offers it.
  const fp = pr.prices?.[slug] || {};
  if (!pr.finishAsked && !pr.tool && !pr.image && !((pr.files || []).length > 1) && (fp.spiral || fp.laminate)) {
    pr.finishAsked = true; pr.finishMode = mode; s.state = 'print_finish'; await save();
    return out(buttons(P.finishAsk(fp), [{ id: 'pfin:none', title: 'No, just print' },
      ...(fp.spiral ? [{ id: 'pfin:spiral', title: 'Spiral binding' }] : []), ...(fp.laminate ? [{ id: 'pfin:lam', title: 'Lamination' }] : [])]));
  }
  await send(text(P.working));
  try {
    const many = (pr.files || []).length > 1;
    let blobUrl = pr.blob_url || null;   // already uploaded (a PDF the customer unlocked with its password)
    if (many) {
      // Several files: each goes to the print system once (kept for a "Try again").
      for (const f of pr.files) {
        if (f.blob_url) continue;
        const { buffer, mime } = await download(f.media_id);
        if (buffer.length > PRINT_MAX_BYTES) { s.state = 'menu'; s.data = {}; await save(); return out(text(`${f.filename}: ${P.tooBig}`)); }
        f.blob_url = await uploadPrintFile(buffer, f.filename, PRINT_TYPES[mime] ? mime : f.mime);
      }
    } else if (!blobUrl) {
      const { buffer, mime } = await download(pr.media_id);
      if (buffer.length > PRINT_MAX_BYTES) { s.state = 'menu'; s.data = {}; await save(); return out(text(P.tooBig)); }
      blobUrl = await uploadPrintFile(buffer, pr.filename, PRINT_TYPES[mime] ? mime : pr.mime);
      pr.blob_url = blobUrl;   // a "Try again" doesn't upload the file twice
    }
    const appRef = await printRefFor(admin, s.phone);
    const o = await createPrintOrder({
      ...(many ? { files: pr.files.map((f) => {
        // Each file with the settings of its kind (documents or photos) when the form set them.
        const g = pr.groups?.[fileKind(pr, f)];
        return { blobUrl: f.blob_url, filename: f.filename, ...(g ? { copies: g.copies, colorMode: g.colorMode, duplex: !!g.duplex, ...(g.paper ? { paper: g.paper } : {}) } : {}) };
      }) } : { blobUrl, filename: pr.filename }),
      copies: pr.copies, colorMode: pr.colorMode, duplex: !!pr.duplex, shopSlug: slug, appRef,
      paper: ['glossy', 'bond', 'legal', 'a3'].includes(pr.paper) ? pr.paper : undefined,
      ...(pr.finishing ? { finishing: pr.finishing } : {}),
      ...(pr.tool ? { tool: pr.tool, exactSize: !!pr.exact } : {}),
      // v4 form: the print site arranges the pages (pages to print, pages on one side, booklet, colour pages).
      ...(!many && !pr.tool && pr.layout ? { layout: { ...pr.layout, range: pr.pageRange || undefined, fit: 'auto' } } : !many && !pr.tool && pr.pageRange ? { pageRange: pr.pageRange } : {}),
      ...(!many && !pr.tool && pr.colorPages ? { colorMode: 'mixed', colorPages: pr.colorPages, duplex: false } : {}),
      ...(mode === 'counter' ? { payMode: 'counter' } : {}),
      ...(mode === 'door' ? { delivery: { name: s.name && s.name.length >= 2 ? s.name.slice(0, 60) : 'WhatsApp customer', phone: phone10(s.phone), address: pr.addr, lat: pr.loc.lat, lng: pr.loc.lng } } : {}),
    });
    const shop = pr.shops[slug];
    const copy = { colourPages: pr.colorPages || null, copies: pr.copies, colorMode: pr.colorMode, duplex: pr.duplex, paper: pr.paper, finishing: pr.finishing || null, label: pr.label, lines: pr.mixed && pr.groups ? mixedLines(pr) : null,
      picked: o.layoutWords || (o.selected ? `pages ${o.selected} of ${o.ofPages}` : null) };
    s.state = 'menu'; s.data = { last_print: o.code };
    await save();
    if (mode === 'counter' && o.counter) return out(buttons(N.counterPlaced(o, shop, copy, !!o.autoPrint), [{ id: 'orders', title: S.en.myOrders }, { id: 'menu', title: S.en.menuBtn }]));
    if (mode === 'counter') return out(linkButton(`${N.counterNo(o.counterError || 'This shop takes online payment only.')}\n\n${P.placed(o, shop, copy)}`, P.pay(perPage(o.amount)), o.payUrl));
    if (mode === 'door') return out(linkButton(P.placed(o, shop, copy).replace('🏪 Collect at:', '🏪 Printed at:') + N.doorPlaced(pr.addr, perPage(o.deliveryFee || 0)), P.pay(perPage(o.amount)), o.payUrl));
    return out(linkButton(P.placed(o, shop, copy), P.pay(perPage(o.amount)), o.payUrl));
  } catch (e) {
    console.error('[wa-print] order', e?.status, e?.message);
    if (e?.code === 'bad_pages') {
      // A page the file doesn't have: type them again in the form, or print every page.
      s.state = 'print_pages'; pr.lastMode = mode; await save();
      return out(buttons(P.badPages(e.message), [{ id: 'ppg:fix', title: 'Fix pages' }, { id: 'ppg:all', title: 'Print all pages' }, { id: 'cancel', title: 'Cancel' }]));
    }
    if (pr.finishing && /spiral binding needs/i.test(String(e?.message || ''))) {
      // A one-sheet file can't be spiral bound: print it without binding instead.
      pr.finishing = null; await save();
      await send(text(P.noSpiral));
      return placePrint(admin, s, mode, send, download, save, out);
    }
    if (e?.code === 'pdf_password' || /password/i.test(String(e?.message || ''))) {
      // Trying again with the same locked file can never work: ask for an unlocked copy instead.
      s.state = 'menu'; s.data = {}; await save();
      return out(buttons(P.locked, [{ id: 'contact', title: 'Talk to us' }, { id: 'menu', title: S.en.menuBtn }]));
    }
    s.state = 'print_retry'; await save();
    const msg = e?.userFacing ? `Sorry: ${e.message}` : P.fail;
    return out(buttons(msg, [{ id: `pagain:${mode}`, title: 'Try again' }, { id: 'contact', title: 'Talk to us' }, { id: 'cancel', title: 'Cancel' }]));
  }
}

/** After colour is known: glossy paper (colour photos only), one/both sides (documents only), then the shop. */
async function afterColour(s, send, save, out) {
  const pr = s.data.print;
  if (pr.colorMode !== 'color' || !pr.image) pr.paper = null;   // B&W and documents: always normal paper
  if (pr.image || pr.tool) {
    pr.duplex = false;   // photos and one-sheet copies print on one side
    // Normal or glossy is asked only for photos printed in colour, and only when an open shop has glossy paper.
    if (pr.image && pr.colorMode === 'color') {
      const open = await printableShops(whereOf(pr)).catch(() => []);
      const glossy = open.filter((sh) => sh.prices?.glossy && sh.can?.color !== false);
      if (glossy.length) {
        s.state = 'print_paper'; await save();
        const from = Math.min(...glossy.map((sh) => sh.prices.glossy));
        return out(buttons(P.paper(perPage(from)), [{ id: 'pp:plain', title: 'Normal paper' }, { id: 'pp:glossy', title: 'Glossy photo paper' }, { id: 'cancel', title: 'Cancel' }]));
      }
    }
    const r = await askShop(s, send); await save(); return out(r.msg);
  }
  s.state = 'print_sides'; await save();
  return out(buttons(P.sides, [{ id: 'ps:1', title: 'One side' }, { id: 'ps:2', title: 'Both sides' }, { id: 'cancel', title: 'Cancel' }]));
}

// ---------- print options: the print site's tools, on WhatsApp ----------
// Passport size photos, ID card copy, passport copy and photo collage. The customer sends photos, the bot
// makes the A4 sheet (wa-sheet.js, same layouts as the print site), and it goes into the normal print
// order (copies, paper, shop, pay). Locked PDFs need no tool: sending one asks for its password.
const TOOLS = {
  passport: { label: 'Passport size photos', max: 1, photo: true, file: 'passport-photos.pdf' },
  idcard: { label: 'ID card copy', max: 2, photo: false, exact: true, file: 'id-card-copy.pdf' },
  ppcopy: { label: 'Passport copy', max: 2, photo: false, exact: true, file: 'passport-copy.pdf' },
  collage: { label: 'Photo collage', max: 18, photo: true, file: 'photo-collage.pdf' },
};
const TOOL_STATES = ['tool_photos', 'tool_count'];
const T = {
  menu: '🖨️ *What do you want to print?*\nPick one below. You choose copies and a shop, pay online or at the shop, and collect your prints.',
  ask: {
    passport: '📸 *Passport size photos*\nSend *one clear photo* of the face: looking straight at the camera, plain light background, good light.\n\nWe crop it to 35 × 45 mm and put 6, 8 or 12 on one sheet, with cut lines.',
    idcard: '🪪 *ID card copy*\nSend a photo of the *front* of the card first, then the *back*.\n\nTip: use WhatsApp\'s crop tool so only the card shows. We print it at real card size, both sides on one sheet.',
    ppcopy: '🛂 *Passport copy*\nSend a photo of the *photo page* first, then the *address page*.\n\nTip: crop each photo to just the page. We print both at real size on one sheet.',
    collage: '🖼️ *Photo collage*\nSend *2 to 18 photos*. You can pick them all at once. We put up to 9 on each A4 sheet.\n\nTap *Make collage* when they are all in.',
  },
  locked: '🔒 *Locked PDF*\nSend the locked PDF here (e-Aadhaar, bank statement and so on). We\'ll ask for its password, unlock it only to print it, and never save the password.\n\n_e-Aadhaar password = first 4 letters of your name in CAPITALS + birth year, e.g. RAVI1998._',
  notPhoto: 'Please send it as a *photo* (📎 › Gallery), not as a file. This option works with photos only.',
  count: 'Got the photo. How many passport photos do you want on the sheet?',
  second: { idcard: 'Got the front. Now send the *back* of the card.', ppcopy: 'Got the photo page. Now send the *address page*.' },
  firstOnly: { idcard: 'Front only', ppcopy: 'Photo page only' },
  more: (n, max) => `Got *${n} photo${n > 1 ? 's' : ''}*. Send more (up to ${max}), or tap *Make collage*.`,
  extra: (max) => `Only the first ${max} photo${max > 1 ? 's are' : ' is'} used for this. `,
  making: '⏳ Making your sheet…',
  fail: 'Sorry, we could not make the sheet just now. Tap *Try again*, or send the photo again.',
  tooBig: 'These photos make a sheet that is too large to print from WhatsApp. Please send fewer photos.',
  ready: {
    passport: (t) => `✅ Your passport photo sheet is ready: *${t.count} photos* (35 × 45 mm) on one A4 sheet, with cut lines.\n\nHow many sheets do you want printed?`,
    idcard: (t) => `✅ Your ID card copy is ready: ${t.photos.length > 1 ? 'front and back' : 'the front'} at real card size on one A4 sheet.\n\nHow many copies do you want printed?`,
    ppcopy: (t) => `✅ Your passport copy is ready: ${t.photos.length > 1 ? 'both pages' : 'the photo page'} at real size on one A4 sheet.\n\nHow many copies do you want printed?`,
    collage: (t, sheets, per) => `✅ Your collage is ready: *${t.photos.length} photos* on *${sheets} sheet${sheets > 1 ? 's' : ''}* (${per} per sheet).\n\nHow many copies of ${sheets > 1 ? 'each sheet' : 'it'}?`,
  },
};
const sheetBtns = [{ id: 'pc:1', title: '1 copy' }, { id: 'pc:2', title: '2 copies' }, { id: 'pc:more', title: 'More copies' }];

/** The list a customer sees for "Print a document". */
// ---------- "Scan at the shop" (same as the Scan tile on the print page) ----------
// City -> a shop that scans -> the privacy note -> a code to show at the counter and a link to watch the
// pages arrive. The print system then messages here as it goes (started, pages ready to pay, the file).
const SC = {
  where: 'Which city are you in? We show the shops there that scan.',
  pick: (city) => `Shops in ${city} that scan your papers. Pick the one you will go to.`,
  none: 'No shop near you scans papers yet. You can still print from your phone.',
  note: (shop, price) => `*Scan at ${shop}* (${price} per page)\n\nThe shop scans your papers and each page comes to you. Only you and the shop see the pages, and they are deleted within 24 hours. You pay only for the pages you keep.`,
  started: (o) => `🖨️ Show code *${o.code}* at the counter of ${o.shop}. ${perPage(o.price)} per page.\n\nWatch your pages arrive, delete any that are not clear, then pick PDF or photos and pay:\n${o.watchUrl}\n\nWe will message you here as the shop scans.`,
  fail: 'Could not start the scan right now. Please try again in a minute.',
};
async function scanAtShop(admin, s, reply) {
  const menuBtn = { id: 'menu', title: S.en.menuBtn };
  if (reply === 'scan' || reply.startsWith('scity:')) {
    let city = reply.startsWith('scity:') ? reply.slice(6).slice(0, 40) : null;
    if (!city) {
      const cities = (await shopCities()).slice(0, 2);
      return buttons(SC.where, [...cities.map((c) => ({ id: `scity:${c.id}`, title: c.name.slice(0, 20) })), menuBtn]);
    }
    let shops = [];   // shops that scan, and are open now (scanning needs someone at the counter)
    try { shops = (await printableShops({ city })).filter((sh) => Number(sh.prices?.scan) > 0 && !['closed', 'holiday', 'break'].includes(sh.status?.state)); } catch (e) { console.error('[wa-scan] shops', e?.message); }
    if (!shops.length) return buttons(SC.none, [{ id: 'print_help', title: 'Print a document' }, menuBtn]);
    const name = city.replace(/^./, (c) => c.toUpperCase());
    return listMenu(SC.pick(name), 'Pick a shop', shops.slice(0, 9).map((sh) => ({
      id: `sshop:${sh.slug}`.slice(0, 200), title: sh.name.slice(0, 24),
      description: [`Scan ${perPage(sh.prices.scan)}/page`, sh.area || sh.city || ''].filter(Boolean).join(' · ').slice(0, 72),
    })), 'Shops');
  }
  if (reply.startsWith('sshop:')) {
    const slug = reply.slice(6).slice(0, 80);
    let sh = null;
    try { sh = (await printableShops(null)).find((x) => x.slug === slug && Number(x.prices?.scan) > 0); } catch { /* below */ }
    if (!sh) return buttons(SC.none, [menuBtn]);
    return buttons(SC.note(sh.name, perPage(sh.prices.scan)), [{ id: `sgo:${slug}`.slice(0, 256), title: 'Agree & start' }, menuBtn]);
  }
  // sgo: the customer agreed to the privacy note above.
  try {
    const ref = await printRefFor(admin, s.phone);
    const o = await startScanAt(reply.slice(4).slice(0, 80), ref);
    return buttons(SC.started(o), [{ id: 'orders', title: S.en.myOrders }, menuBtn]);
  } catch (e) {
    console.error('[wa-scan] start', e?.status || '', e?.message);
    return buttons(e?.userFacing ? e.message : SC.fail, [menuBtn]);
  }
}

function printOptions(ig) {
  const rows = [
    { id: 'pt:files', title: ig ? 'Print photos' : 'Print files or photos', description: ig ? 'Photos printed as they are' : 'PDF, Word file or photos, printed as they are' },
    { id: 'pt:passport', title: 'Passport size photos', description: '6, 8 or 12 photos on one sheet, ready to cut' },
    { id: 'pt:idcard', title: 'ID card copy', description: 'Aadhaar, PAN and others: front and back, real size' },
    { id: 'pt:ppcopy', title: 'Passport copy', description: 'Photo page and address page, real size' },
    { id: 'pt:collage', title: 'Photo collage', description: '2 to 18 photos, up to 9 on a sheet' },
    ...(ig ? [] : [{ id: 'pt:locked', title: 'Locked PDF (password)', description: 'e-Aadhaar and other PDFs with a password' }]),
    ...(ig ? [] : [{ id: 'scan', title: 'Scan at the shop', description: 'The shop scans your papers, you get a PDF' }]),
    { id: 'menu', title: S.en.menuBtn },
  ];
  return listMenu(T.menu, 'Print options', rows, 'Print options');
}

/** Adds a photo to the sheet being made, safely when an album's photos arrive at the same moment
 *  (compare-and-swap on updated_at, like addPrintFile). Returns false when no sheet is being made any more. */
async function addToolPhoto(admin, s, mediaId) {
  for (let i = 0; i < 8; i++) {
    const { data: row } = await admin.from('wa_sessions').select('*').eq('phone', s.phone).maybeSingle();
    const t0 = row?.data?.tool;
    if (!row || !TOOL_STATES.includes(row.state) || !t0 || !TOOLS[t0.kind]) return false;
    const K = TOOLS[t0.kind];
    let photos = t0.photos || [], extra = t0.extra || 0;
    if (!photos.includes(mediaId)) {
      if (K.max === 1) photos = [mediaId];                       // passport: the newest photo is the one
      else if (photos.length < K.max) photos = [...photos, mediaId];
      else extra++;
    }
    const data = { ...row.data, tool: { ...t0, photos, extra, last: mediaId } };
    let stamp;
    do { stamp = `${new Date().toISOString().slice(0, 23)}${String(crypto.randomInt(0, 1000)).padStart(3, '0')}Z`; } while (new Date(stamp).getTime() === new Date(row.updated_at).getTime() && stamp.slice(20, 26) === String(row.updated_at).slice(20, 26));
    const upd = { state: 'tool_photos', data, updated_at: stamp };
    const { data: hit, error } = await admin.from('wa_sessions').update(upd).eq('phone', s.phone).eq('updated_at', row.updated_at).select('phone');
    if (!error && hit?.length) { Object.assign(s, upd); return true; }
    await new Promise((r) => setTimeout(r, 40 + Math.random() * 120));
  }
  return false;
}

/** Makes the sheet from the photos and moves on to the normal print order (copies first). */
async function buildSheet(admin, s, send, download, save, out) {
  const t = s.data.tool, K = TOOLS[t.kind];
  await send(text(T.making));
  try {
    const bufs = await Promise.all(t.photos.map(async (id) => (await download(id)).buffer));
    if (bufs.some((b) => !jpegInfo(b))) return out(buttons(T.notPhoto, [{ id: 'cancel', title: 'Cancel' }]));
    let pdf, sheets = 1, per = 0;
    if (t.kind === 'passport') pdf = passportSheet(bufs[0], t.count);
    else if (t.kind === 'collage') { per = bufs.length > 9 ? 9 : collagePer(bufs.length); ({ pdf, sheets } = collageSheets(bufs, per)); }
    else pdf = copySheet(t.kind === 'idcard' ? 'idcard' : 'passport', bufs);
    if (pdf.length > PRINT_MAX_BYTES) return out(buttons(T.tooBig, [{ id: 'cancel', title: 'Cancel' }]));
    const url = await uploadPrintFile(pdf, K.file, 'application/pdf');
    const msg = T.ready[t.kind](t, sheets, per);
    s.state = 'print_copies';
    s.data = { print: {
      files: [{ blob_url: url, filename: K.file, mime: 'application/pdf', image: false, at: Date.now() }],
      blob_url: url, filename: K.file, mime: 'application/pdf', prompted: 1,
      image: K.photo, forceColour: K.photo, tool: t.kind, exact: !!K.exact,
      label: t.kind === 'passport' ? `Passport size photos (${t.count} on a sheet)` : t.kind === 'collage' ? `Photo collage (${t.photos.length} photos)` : K.label,
    } };
    await offerForm(admin, s, send, save, `${msg.split('\n\n')[0]}\n\nTap *Choose print options* to pick ${K.photo ? 'copies and paper' : 'colour and copies'}.`, buttons(msg, sheetBtns));
    return true;
  } catch (e) {
    console.error('[wa-tool] sheet', t.kind, e?.message);
    return out(buttons(T.fail, [{ id: 'tc:make', title: 'Try again' }, { id: 'contact', title: 'Talk to us' }, { id: 'cancel', title: 'Cancel' }]));
  }
}

/** What to ask once the photos so far are in. */
async function toolNext(admin, s, send, download, save, out) {
  const t = s.data.tool, K = TOOLS[t.kind];
  const note = t.extra ? T.extra(K.max) : '';
  if (t.extra) t.extra = 0;
  if (t.kind === 'passport') {
    s.state = 'tool_count'; await save();
    return out(buttons(T.count, [{ id: 'tn:6', title: '6 photos' }, { id: 'tn:8', title: '8 photos' }, { id: 'tn:12', title: '12 photos' }]));
  }
  if (t.photos.length >= K.max) {
    if (note) await send(text(note.trim()));
    return buildSheet(admin, s, send, download, save, out);
  }
  await save();
  if (t.kind === 'collage') return out(buttons(T.more(t.photos.length, K.max), [{ id: 'tc:make', title: 'Make collage' }, { id: 'cancel', title: 'Cancel' }]));
  return out(buttons(T.second[t.kind], [{ id: 'tc:make', title: T.firstOnly[t.kind] }, { id: 'cancel', title: 'Cancel' }]));
}

// ---------- rating a print order (after delivery) ----------
const STARS = [[5, 'Excellent'], [4, 'Good'], [3, 'Okay'], [2, 'Poor'], [1, 'Very bad']];
async function rateOrder(admin, phone, reply) {
  const [kind, code, n] = reply.split(':');
  if (!/^[A-Z0-9]{4,16}$/.test(code || '')) return mainMenu('en', isIg(phone));
  if (kind === 'rate') {
    return listMenu(`⭐ *Rate order ${code}*\nHow were your prints and the delivery?`, 'Rate',
      STARS.map(([k, w]) => ({ id: `rated:${code}:${k}`, title: `${'⭐'.repeat(k)} ${w}` })), 'Your rating');
  }
  const stars = Number(n);
  if (![1, 2, 3, 4, 5].includes(stars)) return mainMenu('en', isIg(phone));
  try {
    await ratePrintOrder(code, await printRefFor(admin, phone), stars);
  } catch (e) {
    if (!e?.userFacing) console.error('[wa-print] rate', e?.status, e?.message);
    return buttons(e?.userFacing ? `Sorry: ${e.message}` : 'Sorry, we could not save your rating just now. Please try again in a minute.', [{ id: 'menu', title: S.en.menuBtn }]);
  }
  return buttons(stars >= 4 ? `🙏 Thank you for the ${stars} stars! See you again at DocuFast.`
    : `🙏 Thank you for rating. We're sorry it wasn't better. Tap *Talk to us* and tell us what went wrong, and we'll make it right.`,
    stars >= 4 ? [{ id: 'menu', title: S.en.menuBtn }] : [{ id: 'contact', title: 'Talk to us' }, { id: 'menu', title: S.en.menuBtn }]);
}

/** True when the message was about a print option (and was answered). */
async function handleTool(admin, s, { reply, body, media, more = false, wait }, send, download = downloadMedia) {
  const ig = isIg(s.phone);
  const save = () => saveSession(admin, s);
  const out = async (m) => { await send(m); return true; };
  if (reply?.startsWith('pt:')) {
    const k = reply.slice(3);
    if (k === 'files') return out(text(ig ? IG.printHelp() : P.help));
    if (k === 'locked') return out(text(T.locked));
    if (!TOOLS[k]) return out(printOptions(ig));
    s.state = 'tool_photos'; s.data = { tool: { kind: k, photos: [] } }; await save();
    return out(buttons(T.ask[k], [{ id: 'cancel', title: 'Cancel' }]));
  }
  if (!TOOL_STATES.includes(s.state) || !TOOLS[s.data?.tool?.kind]) return false;
  const t = s.data.tool;
  if (media) {
    const mime = String(media.mime_type || '').split(';')[0];
    if (mime !== 'image/jpeg' && mime !== 'image/jpg') return out(buttons(T.notPhoto, [{ id: 'cancel', title: 'Cancel' }]));
    if (Number(media.file_size) > PRINT_MAX_BYTES) return out(text(P.tooBig));
    if (!(await addToolPhoto(admin, s, media.id))) return false;
    if (more) return true;   // more photos follow in this same delivery: the last one answers
    await new Promise((r) => setTimeout(r, wait ?? ALBUM_WAIT_MS));
    const fresh = await loadSession(admin, s.phone);
    if (!TOOL_STATES.includes(fresh.state) || fresh.data?.tool?.last !== media.id) return true;
    Object.assign(s, { state: fresh.state, data: fresh.data || {} });
    return toolNext(admin, s, send, download, save, out);
  }
  if (s.state === 'tool_count') {
    const n = reply?.startsWith('tn:') ? Number(reply.slice(3)) : Number(body);
    if (![6, 8, 12].includes(n)) return out(buttons(T.count, [{ id: 'tn:6', title: '6 photos' }, { id: 'tn:8', title: '8 photos' }, { id: 'tn:12', title: '12 photos' }]));
    t.count = n;
    return buildSheet(admin, s, send, download, save, out);
  }
  if (reply === 'tc:make' && t.photos?.length) return buildSheet(admin, s, send, download, save, out);
  // Anything else while we wait for photos: say again what we need.
  if (!t.photos?.length) return out(buttons(T.ask[t.kind], [{ id: 'cancel', title: 'Cancel' }]));
  return toolNext(admin, s, send, download, save, out);
}

/** True when the message belonged to a print order (and was answered). */
async function handlePrint(admin, s, { reply, body, media, loc, form, more = false, wait }, send, download = downloadMedia) {
  const save = () => saveSession(admin, s);
  const out = async (m) => { await send(m); return true; };
  // A filled print options form.
  if (form) {
    const pr0 = s.data?.print;
    if (s.state === 'print_form' && pr0?.formToken && form.flow_token !== pr0.formToken) return out(text(P.formStale));
    if (s.state !== 'print_form' || !pr0 || !pr0.formToken || form.flow_token !== pr0.formToken) return out(buttons(P.formOld, [{ id: 'print_help', title: 'Print a document' }, { id: 'menu', title: S.en.menuBtn }]));
    applyForm(pr0, form);
    delete pr0.formToken;
    if (form.shop && pr0.formShops?.[form.shop]) return formOrder(admin, s, form, send, download, save, out);
    const r = await askShop(s, send); await save(); return out(r.msg);
  }
  // A file outside a service order starts a print order. Files sent together (an album, or several
  // within a few minutes before the order is placed) join ONE order: the bot answers once, after the last one.
  if (media && s.state !== 'docs') {
    const mime = String(media.mime_type || '').split(';')[0];
    if (!PRINT_TYPES[mime]) return out(text(isIg(s.phone) ? IG.badType() : P.badType));
    if (Number(media.file_size) > PRINT_MAX_BYTES) return out(text(P.tooBig));
    const name = media.filename ? safeName(media.filename) : `photo.${PRINT_TYPES[mime]}`;
    let locked = false;
    if (mime === 'application/pdf') {
      try { const { buffer } = await download(media.id); locked = await needsPassword(buffer); } catch (e) { console.error('[wa-print] lock check', e?.message); }
    }
    await addPrintFile(admin, s, { media_id: media.id, mime, filename: name, image: mime.startsWith('image/'), locked, at: Date.now() });
    if (more) return true;   // more files follow in this same delivery: the last one answers
    // Other files of an album arrive in separate deliveries a moment apart: wait, then only the newest answers.
    await new Promise((r) => setTimeout(r, wait ?? ALBUM_WAIT_MS));
    const fresh = await loadSession(admin, s.phone);
    if (fresh.data?.print?.files?.at(-1)?.media_id !== media.id) return true;
    Object.assign(s, { state: fresh.state, data: fresh.data || {}, name: fresh.name || s.name });
    { const m = await filesReady(s, save, admin, send); if (m) await send(m); return true; }
  }
  if (!printFlow(s.state) || !s.data?.print) return false;
  const pr = s.data.print;
  // The customer wrote while we waited for the rest of their files: go on with what we have.
  if (s.state === 'print_collect') { const m = await filesReady(s, save, admin, send); if (m) await send(m); return true; }
  if (s.state === 'print_form') {
    if (reply === 'pform:chat') {
      s.state = 'print_copies'; delete pr.formToken; await save();
      return out(buttons(pr.files?.length > 1 ? P.gotMany(pr.files) : P.got(pr.label || pr.filename), copiesBtns));
    }
    return out(buttons(P.formWait, [{ id: 'pform:chat', title: 'Answer here' }, { id: 'cancel', title: 'Cancel' }]));
  }

  if (s.state === 'print_pages') {
    if (reply === 'ppg:all') { pr.pageRange = ''; s.state = 'print_fulfil'; return placePrint(admin, s, pr.lastMode || 'online', send, download, save, out); }
    if (reply === 'ppg:fix') {
      await offerForm(admin, s, send, save, 'Type the pages again and tap *Place order*.', buttons(P.got(pr.label || pr.filename), copiesBtns));
      return true;
    }
    return out(buttons(P.badPages('Please choose:'), [{ id: 'ppg:fix', title: 'Fix pages' }, { id: 'ppg:all', title: 'Print all pages' }, { id: 'cancel', title: 'Cancel' }]));
  }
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
      delete pr.tries; s.state = 'print_copies';
      await offerForm(admin, s, send, save, '✅ Unlocked. Tap *Choose print options* to pick colour, copies and the rest on one screen.', buttons(P.unlocked, [{ id: 'pc:1', title: '1 copy' }, { id: 'pc:2', title: '2 copies' }, { id: 'pc:more', title: 'More copies' }]));
      return true;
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
    pr.copies = n;
    // Passport photos and collages are colour photo prints (as on the print site): no B&W question.
    if (pr.forceColour) { pr.colorMode = 'color'; return afterColour(s, send, save, out); }
    s.state = 'print_color'; await save();
    return out(buttons(P.color, [{ id: 'pm:bw', title: 'Black & white' }, { id: 'pm:color', title: 'Colour' }, { id: 'cancel', title: 'Cancel' }]));
  }
  if (s.state === 'print_color') {
    if (reply !== 'pm:bw' && reply !== 'pm:color') return out(buttons(P.color, [{ id: 'pm:bw', title: 'Black & white' }, { id: 'pm:color', title: 'Colour' }, { id: 'cancel', title: 'Cancel' }]));
    if (reply === 'pm:color') {
      // Say it now if no open shop can print colour (instead of after the next question).
      const open = await printableShops(whereOf(pr)).catch(() => []);
      if (open.length && !open.some((sh) => sh.can?.color !== false)) return out(buttons(P.noColorShop, [{ id: 'pm:bw', title: 'Black & white' }, { id: 'cancel', title: 'Cancel' }]));
    }
    pr.colorMode = reply === 'pm:color' ? 'color' : 'bw';
    return afterColour(s, send, save, out);
  }
  if (s.state === 'print_paper') {
    if (reply !== 'pp:plain' && reply !== 'pp:glossy') return out(buttons(P.paper(''), [{ id: 'pp:plain', title: 'Normal paper' }, { id: 'pp:glossy', title: 'Glossy photo paper' }, { id: 'cancel', title: 'Cancel' }]));
    pr.paper = reply === 'pp:glossy' ? 'glossy' : null;
    const r = await askShop(s, send); await save(); return out(r.msg);
  }
  if (s.state === 'print_sides') {
    if (reply !== 'ps:1' && reply !== 'ps:2') return out(buttons(P.sides, [{ id: 'ps:1', title: 'One side' }, { id: 'ps:2', title: 'Both sides' }, { id: 'cancel', title: 'Cancel' }]));
    if (reply === 'ps:2') {
      const open = await printableShops(whereOf(pr)).catch(() => []);
      const fits = (sh) => sh.can?.duplex !== false && (pr.colorMode !== 'color' || sh.can?.color !== false);
      if (open.length && !open.some(fits)) return out(buttons(P.noDuplexShop, [{ id: 'ps:1', title: 'One side' }, { id: 'cancel', title: 'Cancel' }]));
    }
    pr.duplex = reply === 'ps:2';
    const r = await askShop(s, send); await save(); return out(r.msg);
  }
  if (s.state === 'print_where') {
    // The customer tells us where they are: a shared location (nearest shops) or a city.
    if (loc) { pr.loc = loc; pr.city = null; }
    else if (reply?.startsWith('pcity:')) { pr.city = reply.slice(6).slice(0, 40); pr.loc = null; }
    else { const r = await askWhere(s); await save(); return out(r.msg); }
    if (pr.whereNext) {   // asked before the print options form: send the form now, with the shops of this area
      const { intro, fallback } = pr.whereNext; delete pr.whereNext;
      s.state = 'print_form';
      await offerForm(admin, s, send, save, intro, fallback);
      return true;
    }
    const r = await askShop(s, send); await save(); return out(r.msg);
  }
  if (s.state === 'print_shop') {
    // A shared location here: show the nearest shops first.
    if (loc) { pr.loc = loc; pr.city = null; const r = await askShop(s, send); await save(); return out(r.msg); }
    if (reply === 'pwhere') { const r = await askWhere(s); await save(); return out(r.msg); }
    if (reply?.startsWith('pdoor:') && pr.shops?.[reply.slice(6)]) {
      pr.slug = reply.slice(6); s.state = 'print_fulfil';
      return handlePrint(admin, s, { reply: 'pf:door' }, send, download);
    }
    const slug = reply?.startsWith('pshop:') ? reply.slice(6) : null;
    if (!slug || !pr.shops?.[slug]) { const r = await askShop(s, send); await save(); return out(r.msg); }
    pr.slug = slug;
    if (pr.form) { s.state = 'print_fulfil'; await save(); return out(checkMessage(pr, slug)); }
    const info = pr.info?.[slug] || {};
    if (info.counter || info.door) { s.state = 'print_fulfil'; await save(); return out(fulfilChoice(pr, slug)); }
    return placePrint(admin, s, 'online', send, download, save, out);
  }
  if (s.state === 'print_finish') {
    const fp = pr.prices?.[pr.slug] || {};
    if (!reply?.startsWith('pfin:')) return out(buttons(P.finishAsk(fp), [{ id: 'pfin:none', title: 'No, just print' }, ...(fp.spiral ? [{ id: 'pfin:spiral', title: 'Spiral binding' }] : []), ...(fp.laminate ? [{ id: 'pfin:lam', title: 'Lamination' }] : [])]));
    pr.finishing = reply === 'pfin:spiral' ? { spiral: true } : reply === 'pfin:lam' ? { laminate: true } : null;
    s.state = 'print_fulfil'; await save();
    return placePrint(admin, s, pr.finishMode || 'online', send, download, save, out);
  }
  if (s.state === 'print_fulfil' || s.state === 'print_dl_loc' || s.state === 'print_dl_addr' || s.state === 'print_retry') {
    if (!pr.slug || !pr.shops?.[pr.slug]) { const r = await askShop(s, send); await save(); return out(r.msg); }
    const info = pr.info?.[pr.slug] || {};
    if (reply?.startsWith('pagain:')) {
      const mode = reply.slice(7);
      if (mode === 'door' && !(pr.addr && pr.loc)) return out(fulfilChoice(pr, pr.slug));
      return placePrint(admin, s, ['online', 'counter', 'door'].includes(mode) ? mode : 'online', send, download, save, out);
    }
    if (reply === 'pchg' && pr.form) {
      await offerForm(admin, s, send, save, 'Change your print options and tap *Continue*.', buttons(pr.files?.length > 1 ? P.gotMany(pr.files) : P.got(pr.label || pr.filename), copiesBtns));
      return true;
    }
    if (reply === 'pf:online') return placePrint(admin, s, 'online', send, download, save, out);
    if (reply === 'pf:counter' && info.counter) return placePrint(admin, s, 'counter', send, download, save, out);
    if ((reply === 'pf:door' && info.door) || (loc && s.state !== 'print_retry')) {
      if (loc) pr.loc = loc;
      if (!pr.loc) {
        s.state = 'print_dl_loc'; await save();
        return out(locationRequest(N.askLoc));
      }
      try {
        const q = await deliveryQuote(pr.slug, pr.loc);
        pr.dl = q; s.state = 'print_dl_addr'; await save();
        return out(buttons(N.locOk(q.km, perPage(q.fee)), [{ id: 'pf:online', title: 'Collect instead' }, { id: 'cancel', title: 'Cancel' }]));
      } catch (e) {
        if (!e?.userFacing) console.error('[wa-print] delivery quote', e?.message);
        s.state = 'print_fulfil'; await save();
        return out(buttons(N.noDoor(e?.userFacing ? e.message : 'Sorry, we could not work out the delivery fee right now.'), [{ id: 'pf:online', title: N.payOnline }, ...(info.counter ? [{ id: 'pf:counter', title: N.payCounter }] : []), { id: 'cancel', title: 'Cancel' }]));
      }
    }
    if (s.state === 'print_dl_loc') return out(locationRequest(N.askLoc));
    if (s.state === 'print_dl_addr') {
      const addr = String(body || '').replace(/\s+/g, ' ').trim();
      if (addr.length < 8 || addr.length > 300) return out(buttons(N.badAddr, [{ id: 'pf:online', title: 'Collect instead' }, { id: 'cancel', title: 'Cancel' }]));
      pr.addr = addr;
      return placePrint(admin, s, 'door', send, download, save, out);
    }
    return out(pr.form && s.state === 'print_fulfil' ? checkMessage(pr, pr.slug) : fulfilChoice(pr, pr.slug));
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

/** Check-first orders: the team found the documents in order, so send the payment link in the chat.
 *  A normal message works inside WhatsApp's 24-hour window; outside it, the status template goes instead. */
export async function sendPayRequest(admin, app, send = sendMessage) {
  const wa = app?.form_data?.whatsapp || (app?.customer_mobile ? `91${phone10(app.customer_mobile)}` : null);
  if (!wa) return { sent: 0, reason: 'no-number' };
  const lang = app?.form_data?.language === 'te' ? 'te' : 'en';
  const got = await payLinkFor(admin, app, wa);
  if (got?.url) {
    try {
      await send(wa, linkButton(S[lang].payAsk(app.reference, app.service_name, rupees(got.pay.total)), S[lang].pay(rupees(got.pay.total)), got.url));
      return { sent: 1 };
    } catch (e) { console.warn('[wa-payask] message failed, using template', e?.message); }
  }
  return sendStatusUpdate(app, send);
}

export const _test = { S, IG, phone10, docList, reqGroups, mainMenu, MENU_WORDS, myOrders, linkFromWhatsApp, linkOffer };

/** A print order update (paid, printed, rider…) for a WhatsApp customer. Inside WhatsApp's 24-hour
 *  window a normal message is free; outside it Meta only allows an approved template, so we fall
 *  back to the order_update template. */
/** The chat message for a print update: Rate order after a delivery, Talk to us when something went wrong. */
function printUpdateMsg({ title, body, rate, help }) {
  return buttons(`*${title}*\n${body}`, [
    ...(rate ? [{ id: `rate:${rate}`, title: 'Rate order' }] : help ? [{ id: 'contact', title: 'Talk to us' }] : []),
    { id: 'menu', title: S.en.menuBtn },
  ]);
}

export async function printUpdateOnWhatsApp(phone, msg, send = sendMessage, upload = uploadMedia, fetchImpl = fetch) {
  const { title, body } = msg;
  if (msg.scanFile) {
    // A scan was paid: the file itself, with the message as its caption. If it can't go, the text below does.
    try {
      const doc = await scanFile(msg.scanFile.code, msg.scanFile.key, fetchImpl);
      if (doc.type === 'document') {
        doc.document.caption = `*${title}*\n${body}`.slice(0, 1024);
        await send(phone, doc);
        return { sent: 1, document: true };
      }
    } catch (e) { console.warn('[wa-scan] file not sent, sending text', e?.message); }
  }
  if (msg.image) {
    // The receipt picture with a short caption and the usual buttons, as one message. If WhatsApp won't take
    // the picture, the text receipt below goes instead (never both).
    try {
      const id = await upload(msg.image, 'image/png', 'docufast-receipt.png');
      await send(phone, { type: 'interactive', interactive: {
        type: 'button', header: { type: 'image', image: { id } }, body: { text: String(msg.caption || title).slice(0, 1024) },
        action: { buttons: [{ type: 'reply', reply: { id: 'orders', title: S.en.myOrders } }, { type: 'reply', reply: { id: 'menu', title: S.en.menuBtn } }] },
      } });
      return { sent: 1, image: true };
    } catch (e) { console.warn('[wa-print] receipt picture not sent, sending text', e?.message); }
  } else if (msg.photo) {
    // The rider's selfie above the "Rider assigned" message, so the customer knows who comes to the door.
    // Same words and buttons as the text message; if WhatsApp won't take the picture, the text goes alone.
    try {
      const id = await upload(msg.photo, 'image/jpeg', 'docufast-rider.jpg');
      const m = printUpdateMsg(msg);
      m.interactive.header = { type: 'image', image: { id } };
      await send(phone, m);
      return { sent: 1, image: true };
    } catch (e) { console.warn('[wa-print] rider photo not sent, sending text', e?.message); }
  }
  try {
    await send(phone, printUpdateMsg(msg));
    return { sent: 1 };
  } catch (e) {
    try {
      const { template } = await import('./whatsapp.js');
      const code = (String(body).match(/\b[A-HJ-NP-Z2-9]{6,8}\b/) || [''])[0] || '-';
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
    await followAfterOrder(admin, key).catch((e) => console.warn('[ig-follow] after order', e?.message));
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
export const printUpdateOnInstagram = (admin, key, msg) => updateInstagramCustomer(admin, key,
  printUpdateMsg(msg), { viaWhatsApp: (phone) => printUpdateOnWhatsApp(phone, msg) });

/** A document order's new status, for an order placed on Instagram. */
export const statusUpdateOnInstagram = (admin, app) => updateInstagramCustomer(admin, igKey(app.form_data?.instagram),
  buttons(`Hello ${app.customer_name || 'there'}, your DocuFast order ${app.reference} for ${app.service_name} is now: *${S.en.status[app.status] || app.status}*.`, [{ id: 'orders', title: S.en.myOrders }, { id: 'menu', title: S.en.menuBtn }]),
  { viaWhatsApp: (phone) => sendStatusUpdate({ ...app, form_data: { ...app.form_data, whatsapp: phone, language: 'en' } }) });

/** The payment receipt sent in the chat when a document order is paid (WhatsApp and Instagram). */
export function receiptText(app, pay, lang = 'en') {
  const when = new Date(pay.paid_at || Date.now()).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' });
  const rows = [
    `*Order:* ${app.reference}`,
    `*Service:* ${app.service_name}`,
    ...(Number(pay.service_charge) ? [`*Service charge:* ${rupees(pay.service_charge)}`] : []),
    ...(Number(pay.other_charges) ? [`*Other charges:* ${rupees(pay.other_charges)}`] : []),
    `*Amount paid:* ${rupees(pay.total)}`,
    `*Paid on:* ${when}`,
    `*Payment ID:* ${pay.razorpay_payment_id || pay.razorpay_order_id || pay.reference}`,
  ].join('\n');
  const head = lang === 'te'
    ? `✅ *చెల్లింపు అందింది* – రసీదు\n\n${rows}\n\nమీ ఆర్డర్ ఇప్పుడు మా టీమ్ పరిశీలనలో ఉంది. ప్రతి దశలో మీకు అప్‌డేట్ ఇస్తాం.`
    : `✅ *Payment received* – your receipt\n\n${rows}\n\nYour order is now with our team for review. We will update you at every step.`;
  return `${head}\n\n_This is a payment receipt, not a tax invoice. Any official fee is paid by you directly to the department._`;
}

/** "Payment received" (with the receipt) for a document order placed on Instagram. */
export const paymentOnInstagram = (admin, app, pay) => updateInstagramCustomer(admin, igKey(app.form_data?.instagram),
  text(receiptText(app, pay)),
  { viaWhatsApp: (phone) => sendMessage(phone, text(receiptText(app, pay))).then(() => ({ sent: 1 })) });


// ---------- Updates (jobs, scholarships, exams, schemes) ----------
const OPP_KIND = { job: 'Job', scholarship: 'Scholarship', exam: 'Exam', scheme: 'Scheme' };
async function openUpdates(admin, lang) {
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const { data } = await admin.from('opportunities').select('id,kind,title,region,last_date')
    .eq('status', 'published').gte('last_date', today).order('last_date').limit(6);
  const L = S[lang] || S.en;
  if (!data?.length) return buttons('No open jobs, scholarships or exams right now. We post new ones as soon as they open, in the DocuFast app under *Updates*.', [{ id: 'menu', title: L.menuBtn }]);
  const day = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const lines = data.map((o) => `*${o.title}*\n${OPP_KIND[o.kind] || 'Update'}${o.region ? ' · ' + o.region : ''} · last date ${day(o.last_date)}\nhttps://app.docufastindia.com/updates/${o.id}`);
  return buttons(`Open now 👇\n\n${lines.join('\n\n')}\n\nTap a link to see who can apply, the documents you need, and to apply with DocuFast. DocuFast is not the recruiting body; always check the official notice.`.slice(0, 1024), [{ id: 'menu', title: L.menuBtn }]);
}

// The customer's paid scan as a WhatsApp document (WhatsApp fetches it from the print site with the scan's key).
async function scanFile(code, key, fetchImpl = fetch) {
  const url = `${PRINT_BASE}/api/scans/${code}/file?f=pdf&k=${key}`;
  try {
    const r = await fetchImpl(url);
    if (!r.ok) return text(r.status === 404 ? 'This scan is not ready or has expired. Scans are kept for 24 hours after paying.' : 'This scan link is not valid. Please tap WhatsApp again on the scan page.');
  } catch { return text('Could not get your scan right now. Please try again in a minute.'); }
  return { type: 'document', document: { link: url, filename: `Scan ${code}.pdf`, caption: `Your scan ${code} 📄\nKept for you here. Our copy is deleted within 24 hours.` } };
}
