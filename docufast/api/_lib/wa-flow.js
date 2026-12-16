// The one-screen print form on WhatsApp (a WhatsApp "Flow"): colour, copies, and sides (documents)
// or paper (photos), then Continue. It replaces the copies / colour / sides / paper questions.
//
// Safety first: the form is an extra. Whenever it can't be used (Instagram, not set up yet, Meta refuses,
// anything unexpected) the bot asks the same things one question at a time, as before.
//
// The form lives in the DocuFast WhatsApp Business account. The bot makes and publishes it there by itself
// the first time it is needed (with the same WHATSAPP_TOKEN it sends messages with) and remembers its id in
// wa_settings. The account id comes from Meta's own webhooks (entry.id), so nothing needs to be typed in.
// A failed attempt is retried after 6 hours; meanwhile everyone gets the old questions.
import { graph } from './whatsapp.js';

export const FORM_KEY = 'print_form_v2';   // v2: separate sections for documents and photos (v1 had one set of choices)
const RETRY_MS = 6 * 3600 * 1000;
const CREATING_MS = 2 * 60 * 1000;
export const opt = (id, title) => ({ id, title });
const COPIES = Array.from({ length: 100 }, (_, i) => opt(String(i + 1), String(i + 1)));
const listType = { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, title: { type: 'string' } } } };

/** The form itself (Flow JSON). One screen with a section for documents (colour, copies, sides) and one for
 *  photos (colour, copies, paper); the bot shows only the sections the order needs. */
const radio = (name, label, source, init, visible) => ({ type: 'RadioButtonsGroup', name, label, required: false, visible, 'data-source': source, 'init-value': init });
const copiesField = (name, init, visible) => ({ type: 'Dropdown', name, label: 'Copies', required: false, visible, 'data-source': COPIES, 'init-value': init });
export const FLOW_JSON = {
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
export async function printFormId(admin) {
  try {
    const cur = await getSetting(admin, FORM_KEY);
    const v = cur?.value || {};
    const age = hooks.now() - new Date(cur?.updated_at || 0).getTime();
    if (v.state === 'ready' && v.id) return v.id;
    if (v.state === 'creating' && age < CREATING_MS) return null;
    if (v.state === 'failed' && age < RETRY_MS) return null;
    const waba = (await getSetting(admin, 'waba_id'))?.value?.id;
    if (!waba) return null;
    await setSetting(admin, FORM_KEY, { state: 'creating' });
    try {
      const made = await hooks.graph(`/${waba}/flows`, { method: 'POST', body: JSON.stringify({
        name: `DocuFast print options ${new Date(hooks.now()).toISOString().slice(0, 16)}`,
        categories: ['OTHER'], flow_json: JSON.stringify(FLOW_JSON), publish: true,
      }) });
      const id = made?.id;
      if (!id) throw new Error('no flow id');
      if (made.validation_errors?.length) throw Object.assign(new Error('flow has errors'), { body: made.validation_errors });
      if (made.success === false) await hooks.graph(`/${id}/publish`, { method: 'POST', body: '{}' });
      await setSetting(admin, FORM_KEY, { state: 'ready', id });
      console.log('[wa-flow] print form ready', id);
      return id;
    } catch (e) {
      console.error('[wa-flow] could not make the print form', e?.message, e?.body ? JSON.stringify(e.body).slice(0, 500) : '');
      await setSetting(admin, FORM_KEY, { state: 'failed', error: String(e?.message || e).slice(0, 200) });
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
export async function markFormBroken(admin, why) {
  try { await setSetting(admin, FORM_KEY, { state: 'failed', error: String(why || '').slice(0, 200) }); } catch { /* ignore */ }
}
