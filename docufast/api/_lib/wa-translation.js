// Finished translations for WhatsApp and Instagram customers: the PDF goes to their chat when it is issued,
// and again whenever they send "translation".
import { sendMessage, linkButton, text } from './whatsapp.js';
import { isIg, igId, igKey } from './instagram.js';
import { WINDOW_MS } from './wa-inbox.js';

export const TRANSLATION_WORDS = /^(my )?translations?$/i;
const NOTE = 'Please check every name, number and date before you submit it. If anything is wrong, tell us and we will correct it.';

const link = async (admin, path, seconds) => {
  const { data, error } = await admin.storage.from('private-files').createSignedUrl(path, seconds);
  if (error || !data?.signedUrl) throw new Error(error?.message || 'Could not make a link to the PDF');
  return data.signedUrl;
};

/** The chat message with the PDF: a file on WhatsApp, a private link (1 day) on Instagram. */
export async function translationMessage(admin, t, key) {
  if (isIg(key)) return linkButton(`Your translation ${t.doc_no} is ready. The link works for 24 hours; send "translation" for a new one.\n\n${NOTE}`, 'Open PDF', await link(admin, t.file_path, 86400));
  return { type: 'document', document: { link: await link(admin, t.file_path, 900), filename: `${t.doc_no}.pdf`, caption: `Your translation ${t.doc_no} is ready.\n\n${NOTE}` } };
}

/** "translation" typed in the chat: this customer's own finished translations (newest three), or null if none. */
export async function myTranslations(admin, key) {
  const q = admin.from('applications').select('id').eq('source', isIg(key) ? 'instagram' : 'whatsapp');
  const { data: apps } = await (isIg(key) ? q.eq('form_data->>instagram', igId(key)) : q.eq('form_data->>whatsapp', String(key)));
  if (!apps?.length) return null;
  const { data: rows } = await admin.from('translations').select('*').in('application_id', apps.map((a) => a.id)).eq('status', 'issued')
    .order('created_date', { ascending: false }).limit(3);
  if (!rows?.length) return null;
  try { return await Promise.all(rows.map((t) => translationMessage(admin, t, key))); } catch (e) {
    console.error('[translation]', e?.message);
    return [text('Sorry, we could not open your translation just now. Please try again in a few minutes.')];
  }
}

/**
 * A translation was just issued. Inside the 24-hour window the PDF itself goes to the chat; outside it only the
 * usual "order completed" update is allowed, and the customer can send "translation" to get the PDF.
 */
export async function deliverTranslation(admin, app, t, { status, statusIg, sendIg, send = sendMessage, now = Date.now() }) {
  if (app.source === 'instagram' && app.form_data?.instagram) {
    const key = igKey(app.form_data.instagram);
    try { await sendIg(key, await translationMessage(admin, t, key)); return { sent: 1, via: 'instagram' }; } catch (e) {
      console.warn('[translation] instagram', e?.message);
      return statusIg(admin, app);
    }
  }
  const wa = app.form_data?.whatsapp;
  if (app.source !== 'whatsapp' || !wa) return { sent: 0, reason: 'app-order' };
  const { data } = await admin.from('wa_messages').select('created_at').eq('phone', String(wa)).eq('dir', 'in').order('created_at', { ascending: false }).limit(1);
  if (data?.[0] && now - new Date(data[0].created_at).getTime() < WINDOW_MS) {
    try { await send(String(wa), await translationMessage(admin, t, String(wa))); return { sent: 1, via: 'whatsapp' }; } catch (e) { console.warn('[translation] whatsapp', e?.message); }
  }
  return { ...(await status(app)), via: 'status' };
}
