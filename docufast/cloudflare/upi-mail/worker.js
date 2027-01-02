// DocuFast Pay: Cloudflare Email Worker for upi@pay.docufastindia.com.
// Gmail (docufast.india@gmail.com) forwards HDFC credit alerts here. This worker signs the raw e-mail
// with UPI_MAIL_SECRET and posts it to the DocuFast app, which checks HDFC's own DKIM signature,
// reads the credit and confirms the matching order. Anything else (like Gmail's forwarding
// confirmation) goes back to the Gmail inbox.
//
// Settings (Worker -> Settings -> Variables):
//   UPI_MAIL_SECRET  secret, the same value as in Vercel (project docufast-app)
//   TARGET           https://app.docufastindia.com/api/upi-mail
//   FORWARD_TO       docufast.india@gmail.com (must be a verified destination in Email Routing)
export default {
  async email(message, env) {
    const from = String(message.headers.get('from') || '').toLowerCase();
    if (!/alerts@hdfcbank\.(bank\.in|net|com)/.test(from)) {
      await message.forward(env.FORWARD_TO);
      return;
    }
    const raw = new Uint8Array(await new Response(message.raw).arrayBuffer());
    if (raw.length > 512 * 1024) { message.setReject('too large'); return; }
    const time = String(Date.now());
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.UPI_MAIL_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const head = new TextEncoder().encode(time + '.');
    const data = new Uint8Array(head.length + raw.length); data.set(head); data.set(raw, head.length);
    const sig = [...new Uint8Array(await crypto.subtle.sign('HMAC', key, data))].map(b => b.toString(16).padStart(2, '0')).join('');
    let ok = false;
    for (let i = 0; i < 3 && !ok; i++) {
      try {
        const r = await fetch(env.TARGET, { method: 'POST', headers: { 'content-type': 'message/rfc822', 'x-df-time': time, 'x-df-sig': sig }, body: raw });
        ok = r.status < 500;
      } catch { /* try again */ }
    }
    if (!ok) await message.forward(env.FORWARD_TO);   // the app was down: keep the mail in Gmail for the office
  },
};
