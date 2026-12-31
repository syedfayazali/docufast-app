// Team chat on the bot's own WhatsApp number (Admin › WhatsApp chats).
// Every message in and out is kept in wa_messages (migration 020), so the team sees the whole chat.
// When the team replies, the bot goes quiet for that customer (wa_sessions.paused_until) so it doesn't
// talk over the person. The customer can get the bot back by sending "menu"; the team can hand back any time.
// Everything here is best effort: if the table isn't there yet, the bot works exactly as before.
export const PAUSE_MS = 2 * 3600 * 1000;      // bot stays quiet 2 hours after the team's last reply
export const WINDOW_MS = 24 * 3600 * 1000;    // WhatsApp: free replies only within 24 h of the customer's last message

/** Short text for the chat log from a WhatsApp message object (ours) or a customer's message. */
export function summarize(m) {
  if (!m) return '';
  if (m.type === 'text') return m.text?.body || '';
  if (m.type === 'ig_follow') return `${m.body || ''}\n[Follow on Instagram | ${(m.chips || []).map((c) => c.title).join(' | ')}]`;
  if (m.type === 'interactive') {
    const i = m.interactive || {};
    if (i.type === 'button_reply' || i.button_reply) return `[tapped] ${i.button_reply?.title || i.button_reply?.id || ''}`;
    if (i.list_reply) return `[picked] ${i.list_reply.title || i.list_reply.id || ''}`;
    const body = i.body?.text || '';
    if (i.type === 'button') return `${body}\n[${(i.action?.buttons || []).map((b) => b.reply?.title).join(' | ')}]`;
    if (i.type === 'list') return `${body}\n[list: ${i.action?.button || ''}]`;
    if (i.type === 'cta_url') return `${body}\n[button: ${i.action?.parameters?.display_text || ''}]`;
    if (i.type === 'location_request_message') return `${body}\n[asks for location]`;
    if (i.type === 'flow') return `${body}\n[form: ${i.action?.parameters?.flow_cta || ''}]`;
    if (i.type === 'nfm_reply' || i.nfm_reply) return `[filled the form] ${i.nfm_reply?.response_json || ''}`.slice(0, 300);
    return body;
  }
  if (m.type === 'template') return `[template ${m.template?.name || ''}]`;
  if (m.type === 'image') return `[photo]${m.image?.caption ? ` ${m.image.caption}` : ''}`;
  if (m.type === 'document') return `[file] ${m.document?.filename || ''}`;
  if (m.type === 'location') return '[shared location]';
  if (m.type === 'audio') return '[voice note]';
  if (m.type === 'video') return '[video]';
  if (m.type === 'sticker') return '[sticker]';
  if (m.type === 'button') return `[tapped] ${m.button?.text || m.button?.payload || ''}`;
  return `[${m.type || 'message'}]`;
}

export async function logMessage(admin, phone, dir, body, by) {
  try {
    await admin.from('wa_messages').insert({ phone: String(phone), dir, body: String(body || '').slice(0, 4000), by: by || (dir === 'in' ? 'customer' : 'bot') });
  } catch { /* table not there yet */ }
}

/** Is the bot paused for this customer (the team is chatting)? */
export const isPaused = (s, now = Date.now()) => !!(s?.paused_until && new Date(s.paused_until).getTime() > now);

export async function setPause(admin, phone, until) {
  const { error } = await admin.from('wa_sessions').update({ paused_until: until ? new Date(until).toISOString() : null }).eq('phone', String(phone));
  if (error) throw error;
}

/** Admin: the latest chats (WhatsApp only; Instagram chats are answered in the Instagram app). */
export async function listChats(admin, limit = 60) {
  const { data: sessions, error } = await admin.from('wa_sessions').select('phone, name, state, updated_at, paused_until')
    .not('phone', 'like', 'ig:%').order('updated_at', { ascending: false }).limit(limit);
  if (error) throw error;
  const phones = (sessions || []).map((s) => s.phone);
  if (!phones.length) return [];
  const { data: msgs } = await admin.from('wa_messages').select('phone, dir, body, by, created_at')
    .in('phone', phones).order('created_at', { ascending: false }).limit(1000);
  const last = {}, lastIn = {}, wantsTeam = {};
  for (const m of msgs || []) {
    if (!last[m.phone]) last[m.phone] = m;
    if (m.dir === 'in' && !lastIn[m.phone]) lastIn[m.phone] = m.created_at;
  }
  // "Waits for the team": asked for a person (or wrote while paused) and nobody from the team has replied since.
  for (const p of phones) {
    const list = (msgs || []).filter((m) => m.phone === p);
    const team = list.find((m) => m.by === 'team');
    const ask = list.find((m) => m.dir === 'in' && /\[tapped\] (Talk to our team|Chat with team)/.test(m.body || ''));
    wantsTeam[p] = !!ask && (!team || new Date(team.created_at) < new Date(ask.created_at));
  }
  const at = (s) => Math.max(new Date(s.updated_at || 0).getTime(), last[s.phone] ? new Date(last[s.phone].created_at).getTime() : 0);
  return [...sessions].sort((x, y) => at(y) - at(x)).map((s) => ({
    phone: s.phone, name: s.name || null, updatedAt: s.updated_at, paused: isPaused(s), pausedUntil: s.paused_until || null,
    last: last[s.phone] ? { dir: last[s.phone].dir, by: last[s.phone].by, body: last[s.phone].body, at: last[s.phone].created_at } : null,
    lastIn: lastIn[s.phone] || null, waitsForTeam: wantsTeam[s.phone],
  }));
}

/** Admin: one chat, oldest first. */
export async function getChat(admin, phone) {
  const { data: s } = await admin.from('wa_sessions').select('phone, name, updated_at, paused_until').eq('phone', String(phone)).maybeSingle();
  const { data: msgs, error } = await admin.from('wa_messages').select('id, dir, body, by, created_at')
    .eq('phone', String(phone)).order('created_at', { ascending: false }).limit(200);
  if (error) throw error;
  const list = (msgs || []).reverse();
  const lastIn = [...list].reverse().find((m) => m.dir === 'in')?.created_at || null;
  return {
    phone: String(phone), name: s?.name || null, paused: isPaused(s), pausedUntil: s?.paused_until || null,
    lastIn, canReply: !!lastIn && Date.now() - new Date(lastIn).getTime() < WINDOW_MS, messages: list,
  };
}

/** Admin: the team sends a text from the bot number; the bot goes quiet for PAUSE_MS. */
export async function teamSend(admin, phone, body, { sendMessage, text }) {
  const msg = String(body || '').trim();
  if (!msg) throw Object.assign(new Error('Type a message first.'), { status: 400 });
  if (msg.length > 4000) throw Object.assign(new Error('That message is too long (4,000 letters max).'), { status: 400 });
  const chat = await getChat(admin, phone);
  if (!chat.canReply) {
    throw Object.assign(new Error('WhatsApp lets us reply only within 24 hours of the customer\'s last message. Ask them to send "hi" first, or call them.'), { status: 409 });
  }
  await sendMessage(String(phone), text(msg));
  await logMessage(admin, phone, 'out', msg, 'team');
  await setPause(admin, phone, Date.now() + PAUSE_MS).catch(() => {});
  return { ok: true, pausedUntil: new Date(Date.now() + PAUSE_MS).toISOString() };
}
