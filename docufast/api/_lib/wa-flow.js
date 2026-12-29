// The print form on WhatsApp (a WhatsApp "Flow"). v3 (two pages): page 1 colour, copies, sides (documents),
// paper (photos) and, for one PDF, the pages to print; page 2 the shop, collect or home delivery, and how to pay.
// v2 (one page, no shop) is kept as the backup if v3 can't be made. Both replace the one-by-one questions.
//
// Safety first: the form is an extra. Whenever it can't be used (Instagram, not set up yet, Meta refuses,
// anything unexpected) the bot asks the same things one question at a time, as before.
//
// The form lives in the DocuFast WhatsApp Business account. The bot makes and publishes it there by itself
// the first time it is needed (with the same WHATSAPP_TOKEN it sends messages with) and remembers its id in
// wa_settings. The account id comes from Meta's own webhooks (entry.id), so nothing needs to be typed in.
// A failed attempt is retried after 6 hours; meanwhile everyone gets the old questions.
import { graph } from './whatsapp.js';

export const FORM_KEY = 'print_form_v3';   // v3: two pages (options, then shop and payment)
export const FORM_KEY_V4 = 'print_form_v4';   // v4: v3 plus "More options?" for one PDF (print additions, Dec 2026)
// v4 is made on Meta only once the owner switches it on (WHATSAPP_PRINT_FORM_V4=on). Until then the bot uses v3.
export const v4On = () => process.env.WHATSAPP_PRINT_FORM_V4 === 'on';
export const FORM_KEY_V2 = 'print_form_v2';   // v2: one page, separate sections for documents and photos
const RETRY_MS = 6 * 3600 * 1000;
const CREATING_MS = 2 * 60 * 1000;
export const opt = (id, title) => ({ id, title });
const COPIES = Array.from({ length: 100 }, (_, i) => opt(String(i + 1), String(i + 1)));
const listType = { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' } } } };
const listTypeD = { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' } } } };
export const optD = (id, title, description) => ({ id, title, description });

/** The form itself (Flow JSON). One screen with a section for documents (colour, copies, sides) and one for
 *  photos (colour, copies, paper); the bot shows only the sections the order needs. */
const radio = (name, label, source, init, visible) => ({ type: 'RadioButtonsGroup', name, label, required: false, visible, 'data-source': source, 'init-value': init });
const copiesField = (name, init, visible) => ({ type: 'Dropdown', name, label: 'Copies', required: false, visible, 'data-source': COPIES, 'init-value': init });
export const FLOW_JSON_V2 = {
  version: '6.0',
  screens: [{
    id: 'OPTIONS',
    title: 'Print options',
    terminal: true,
    data: {
      file_label: { type: 'string', __example__: '2 files (1 photo and 1 PDF)' },
      show_docs: { type: 'boolean', __example__: true },
      doc_title: { type: 'string', __example__: 'PDF and Word files' },
      doc_names: { type: 'string', __example__: 'aadhaar.pdf' },
      doc_colours: { ...listType, __example__: [opt('bw', 'Black & white'), opt('color', 'Colour')] },
      doc_colour_init: { type: 'string', __example__: 'bw' },
      doc_copies_init: { type: 'string', __example__: '1' },
      show_sides: { type: 'boolean', __example__: true },
      doc_sides_init: { type: 'string', __example__: 'one' },
      show_photos: { type: 'boolean', __example__: true },
      photo_names: { type: 'string', __example__: 'photo.jpg' },
      photo_colours: { ...listType, __example__: [opt('bw', 'Black & white'), opt('color', 'Colour')] },
      photo_colour_init: { type: 'string', __example__: 'color' },
      photo_copies_init: { type: 'string', __example__: '1' },
      show_paper: { type: 'boolean', __example__: true },
      papers: { ...listType, __example__: [opt('normal', 'Normal paper'), opt('glossy', 'Glossy photo paper')] },
      photo_paper_init: { type: 'string', __example__: 'normal' },
    },
    layout: {
      type: 'SingleColumnLayout',
      children: [
        { type: 'TextSubheading', text: '${data.file_label}' },
        { type: 'TextSubheading', text: '${data.doc_title}', visible: '${data.show_docs}' },
        { type: 'TextCaption', text: '${data.doc_names}', visible: '${data.show_docs}' },
        radio('doc_colour', 'Colour', '${data.doc_colours}', '${data.doc_colour_init}', '${data.show_docs}'),
        copiesField('doc_copies', '${data.doc_copies_init}', '${data.show_docs}'),
        radio('doc_sides', 'Sides', [opt('one', 'One side'), opt('both', 'Both sides')], '${data.doc_sides_init}', '${data.show_sides}'),
        { type: 'TextSubheading', text: 'Photos', visible: '${data.show_photos}' },
        { type: 'TextCaption', text: '${data.photo_names}', visible: '${data.show_photos}' },
        radio('photo_colour', 'Colour', '${data.photo_colours}', '${data.photo_colour_init}', '${data.show_photos}'),
        copiesField('photo_copies', '${data.photo_copies_init}', '${data.show_photos}'),
        radio('photo_paper', 'Paper (for colour prints)', '${data.papers}', '${data.photo_paper_init}', '${data.show_paper}'),
        { type: 'Footer', label: 'Continue', 'on-click-action': { name: 'complete', payload: {
          doc_colour: '${form.doc_colour}', doc_copies: '${form.doc_copies}', doc_sides: '${form.doc_sides}',
          photo_colour: '${form.photo_colour}', photo_copies: '${form.photo_copies}', photo_paper: '${form.photo_paper}',
        } } },
      ],
    },
  }],
};

/** v3: the same first page (plus "Pages to print" for one PDF), then a second page for the shop, delivery and payment.
 *  Page 2 reads page 1's data and answers through global references (${screen.OPTIONS...}). */
const v2Screen = FLOW_JSON_V2.screens[0];
const pagesField = { type: 'TextInput', name: 'doc_pages', label: 'Pages to print (optional)', 'input-type': 'text', required: false,
  'max-chars': 60, 'helper-text': '${data.pages_hint}', visible: '${data.show_pages}', 'init-value': '${data.pages_init}' };
const optionsV3 = {
  ...v2Screen,
  terminal: false,
  data: {
    ...v2Screen.data,
    show_pages: { type: 'boolean', __example__: true },
    pages_hint: { type: 'string', __example__: 'Leave empty to print every page. Example: 2-5 or 1, 3, 7' },
    pages_init: { type: 'string', __example__: '' },
    shops: { ...listTypeD, __example__: [optD('near', 'Near Shop', 'B&W ₹2 a page · 1.2 km')] },
    shop_init: { type: 'string', __example__: 'near' },
    show_door: { type: 'boolean', __example__: true },
    gets: { ...listTypeD, __example__: [optD('collect', 'Collect at the shop', 'Free'), optD('door', 'Home delivery', 'Fee by distance')] },
    show_counter: { type: 'boolean', __example__: true },
    pays: { ...listTypeD, __example__: [optD('online', 'Pay online now', 'UPI, card or net banking'), optD('counter', 'Pay at the counter', 'When you collect')] },
  },
  layout: {
    type: 'SingleColumnLayout',
    children: [
      ...v2Screen.layout.children.filter((c) => c.type !== 'Footer'),
      pagesField,
      { type: 'Footer', label: 'Next', 'on-click-action': { name: 'navigate', next: { type: 'screen', name: 'SHOP' }, payload: {} } },
    ],
  },
};
const g = (f) => `\${screen.OPTIONS.form.${f}}`;
const shopScreen = {
  id: 'SHOP',
  title: 'Shop and payment',
  terminal: true,
  data: {},
  layout: {
    type: 'SingleColumnLayout',
    children: [
      { type: 'Dropdown', name: 'shop', label: 'Shop', required: true, 'data-source': '${screen.OPTIONS.data.shops}', 'init-value': '${screen.OPTIONS.data.shop_init}' },
      { type: 'RadioButtonsGroup', name: 'get', label: 'How do you get your prints?', required: false, visible: '${screen.OPTIONS.data.show_door}', 'data-source': '${screen.OPTIONS.data.gets}', 'init-value': 'collect' },
      { type: 'RadioButtonsGroup', name: 'pay', label: 'How do you pay?', required: false, visible: '${screen.OPTIONS.data.show_counter}', 'data-source': '${screen.OPTIONS.data.pays}', 'init-value': 'online' },
      { type: 'TextCaption', text: 'You see the total, with the Pay button, in the chat.' },
      { type: 'Footer', label: 'Place order', 'on-click-action': { name: 'complete', payload: {
        doc_colour: g('doc_colour'), doc_copies: g('doc_copies'), doc_sides: g('doc_sides'), doc_pages: g('doc_pages'),
        photo_colour: g('photo_colour'), photo_copies: g('photo_copies'), photo_paper: g('photo_paper'),
        shop: '${form.shop}', get: '${form.get}', pay: '${form.pay}',
      } } },
    ],
  },
};
export const FLOW_JSON = { version: '6.0', screens: [optionsV3, shopScreen] };

/** v4: page 1 as v3 plus "More options?". "No" goes straight to the shop page; "Yes" opens a page with pages
 *  on one side, layout (booklet), colour on some pages and finishing (staple, file cover, binding, lamination).
 *  The extra answers travel to the shop page as its data (m_*), so the shop page never reads a page that was skipped. */
const MORE_DEFAULTS = { m_nup: '1', m_layout: 'normal', m_colour_pages: '', m_finish: 'none', m_paper: 'plain' };
const o4 = (f) => `\${screen.OPTIONS.data.${f}}`;
const optionsV4 = {
  ...optionsV3,
  data: {
    ...optionsV3.data,
    show_more: { type: 'boolean', __example__: true },
    nups: { ...listType, __example__: [opt('1', '1 (normal)'), opt('2', '2 on one side')] },
    show_layout: { type: 'boolean', __example__: true },
    layouts: { ...listTypeD, __example__: [optD('normal', 'Normal', 'Pages in order'), optD('booklet', 'Booklet', 'Folded A5')] },
    show_colour_pages: { type: 'boolean', __example__: true },
    finishes: { ...listTypeD, __example__: [optD('none', 'No finishing', 'Just print'), optD('staple', 'Staple', '₹1 a copy')] },
    show_paper: { type: 'boolean', __example__: true },
    papers: { ...listTypeD, __example__: [optD('plain', 'Normal A4', 'Standard sheet'), optD('bond', 'Bond paper', '₹5 a side')] },
  },
  layout: {
    type: 'SingleColumnLayout',
    children: [
      ...optionsV3.layout.children.filter((c) => c.type !== 'Footer'),
      { type: 'RadioButtonsGroup', name: 'more', label: 'More options?', required: false, visible: '${data.show_more}',
        'data-source': [optD('no', 'No, just print', 'Colour, copies and sides as above'), optD('yes', 'Yes, show more', 'Pages on one side, staple, binding, booklet')], 'init-value': 'no' },
      { type: 'If', condition: "${form.more} == 'yes'",
        then: [{ type: 'Footer', label: 'Next', 'on-click-action': { name: 'navigate', next: { type: 'screen', name: 'MORE' }, payload: {} } }],
        else: [{ type: 'Footer', label: 'Next', 'on-click-action': { name: 'navigate', next: { type: 'screen', name: 'SHOP' }, payload: { ...MORE_DEFAULTS } } }] },
    ],
  },
};
const moreScreen = {
  id: 'MORE',
  title: 'More options',
  terminal: false,
  data: {},
  layout: {
    type: 'SingleColumnLayout',
    children: [
      { type: 'Dropdown', name: 'nup', label: 'Pages on one side', required: false, 'data-source': o4('nups'), 'init-value': '1' },
      { type: 'RadioButtonsGroup', name: 'layout', label: 'Layout', required: false, visible: o4('show_layout'), 'data-source': o4('layouts'), 'init-value': 'normal' },
      { type: 'TextInput', name: 'colour_pages', label: 'Colour only on these pages (optional)', 'input-type': 'text', required: false, 'max-chars': 60,
        'helper-text': 'Example: 1, 5. The other pages print black & white, on one side.', visible: o4('show_colour_pages') },
      { type: 'RadioButtonsGroup', name: 'finish', label: 'Finishing', required: false, 'data-source': o4('finishes'), 'init-value': 'none' },
      { type: 'RadioButtonsGroup', name: 'paper', label: 'Paper', required: false, visible: o4('show_paper'), 'data-source': o4('papers'), 'init-value': 'plain' },
      { type: 'Footer', label: 'Next', 'on-click-action': { name: 'navigate', next: { type: 'screen', name: 'SHOP' }, payload: {
        m_nup: '${form.nup}', m_layout: '${form.layout}', m_colour_pages: '${form.colour_pages}', m_finish: '${form.finish}', m_paper: '${form.paper}',
      } } },
    ],
  },
};
const shopV4 = {
  ...shopScreen,
  data: Object.fromEntries(Object.entries(MORE_DEFAULTS).map(([k, v]) => [k, { type: 'string', __example__: v || '1, 5' }])),
  layout: {
    type: 'SingleColumnLayout',
    children: shopScreen.layout.children.map((c) => (c.type !== 'Footer' ? c : { ...c, 'on-click-action': { ...c['on-click-action'], payload: {
      ...c['on-click-action'].payload, m_nup: '${data.m_nup}', m_layout: '${data.m_layout}', m_colour_pages: '${data.m_colour_pages}', m_finish: '${data.m_finish}', m_paper: '${data.m_paper}',
    } } })),
  },
};
export const FLOW_JSON_V4 = { version: '6.0', screens: [optionsV4, moreScreen, shopV4] };
const FORMS = { [FORM_KEY]: FLOW_JSON, [FORM_KEY_V2]: FLOW_JSON_V2, [FORM_KEY_V4]: FLOW_JSON_V4 };

export const hooks = { graph, now: () => Date.now() };

async function getSetting(admin, key) {
  const { data, error } = await admin.from('wa_settings').select('value, updated_at').eq('key', key).maybeSingle();
  if (error) throw error;
  return data || null;
}
const setSetting = (admin, key, value) => admin.from('wa_settings').upsert({ key, value, updated_at: new Date(hooks.now()).toISOString() }, { onConflict: 'key' });

/** Remembers the WhatsApp Business account id from Meta's webhook (once per server start). */
let wabaSeen = null;
export async function rememberWaba(admin, id) {
  if (!/^\d{5,30}$/.test(String(id || '')) || wabaSeen === id) return;
  try {
    const cur = await getSetting(admin, 'waba_id');
    if (cur?.value?.id !== id) await setSetting(admin, 'waba_id', { id });
    wabaSeen = id;
  } catch (e) { console.warn('[wa-flow] waba', e?.message); }
}

/** The published form's id, making it the first time. null = not available now (use the old questions). */
export async function printFormId(admin, key = FORM_KEY) {
  const FORM = FORMS[key] || FLOW_JSON;
  try {
    const cur = await getSetting(admin, key);
    const v = cur?.value || {};
    const age = hooks.now() - new Date(cur?.updated_at || 0).getTime();
    if (v.state === 'ready' && v.id) return v.id;
    if (v.state === 'creating' && age < CREATING_MS) return null;
    if (v.state === 'failed' && age < RETRY_MS) return null;
    const waba = (await getSetting(admin, 'waba_id'))?.value?.id;
    if (!waba) return null;
    await setSetting(admin, key, { state: 'creating' });
    try {
      const made = await hooks.graph(`/${waba}/flows`, { method: 'POST', body: JSON.stringify({
        name: `DocuFast print options ${key.slice(-2)} ${new Date(hooks.now()).toISOString().slice(0, 16)}`,
        categories: ['OTHER'], flow_json: JSON.stringify(FORM), publish: true,
      }) });
      const id = made?.id;
      if (!id) throw new Error('no flow id');
      if (made.validation_errors?.length) throw Object.assign(new Error('flow has errors'), { body: made.validation_errors });
      if (made.success === false) await hooks.graph(`/${id}/publish`, { method: 'POST', body: '{}' });
      await setSetting(admin, key, { state: 'ready', id });
      console.log('[wa-flow] print form ready', id);
      return id;
    } catch (e) {
      console.error('[wa-flow] could not make the print form', e?.message, e?.body ? JSON.stringify(e.body).slice(0, 500) : '');
      await setSetting(admin, key, { state: 'failed', error: String(e?.message || e).slice(0, 200) });
      return null;
    }
  } catch (e) {
    console.warn('[wa-flow] settings', e?.message);   // e.g. table missing: old questions
    return null;
  }
}

/** The message that opens the form. */
export function formMessage(flowId, token, bodyText, data) {
  return {
    type: 'interactive',
    interactive: {
      type: 'flow',
      body: { text: bodyText.slice(0, 1024) },
      action: { name: 'flow', parameters: {
        flow_message_version: '3', flow_token: token, flow_id: flowId, flow_cta: 'Choose print options',
        flow_action: 'navigate', flow_action_payload: { screen: 'OPTIONS', data },
      } },
    },
  };
}

/** The customer's answers from a filled form (webhook interactive.nfm_reply), or null. */
export function formAnswer(msg) {
  const raw = msg?.interactive?.nfm_reply?.response_json;
  if (!raw) return null;
  try { const j = JSON.parse(raw); return j && typeof j === 'object' ? j : null; } catch { return null; }
}

/** A form that WhatsApp would reject leaves the form out (old questions instead). */
export async function markFormBroken(admin, why, key = FORM_KEY) {
  try { await setSetting(admin, key, { state: 'failed', error: String(why || '').slice(0, 200) }); } catch { /* ignore */ }
}
