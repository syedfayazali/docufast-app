// DocuFast customer app on Cloudflare Workers (app.docufastindia.com).
// The same code as on Vercel: the built app (dist/) is served as static files, and every /api/*
// file runs here unchanged through a small Node-style req/res bridge. Vercel-only parts are
// replaced: the print-system sign-in token (worker/appKey.js) and the rewrites from vercel.json.
import { signAppToken, jwks } from './appKey.js';

import applicationUpdateMail from '../api/application-update-mail.js';
import appointmentMail from '../api/appointment-mail.js';
import createOrder from '../api/create-order.js';
import instagram from '../api/instagram.js';
import printPush from '../api/print-push.js';
import pushSend from '../api/push-send.js';
import pushSubscribe from '../api/push-subscribe.js';
import razorpayWebhook from '../api/razorpay-webhook.js';
import shareTarget from '../api/share-target.js';
import shipments from '../api/shipments.js';
import verifyPayment from '../api/verify-payment.js';
import whatsapp from '../api/whatsapp.js';

const ROUTES = {
  'application-update-mail': applicationUpdateMail,
  'appointment-mail': appointmentMail,
  'create-order': createOrder,
  instagram,
  'print-push': printPush,
  'push-send': pushSend,
  'push-subscribe': pushSubscribe,
  'razorpay-webhook': razorpayWebhook,
  'share-target': shareTarget,
  shipments,
  'verify-payment': verifyPayment,
  whatsapp,
};

const PRINT_AUDIENCE = 'https://print.docufastindia.com';
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Content-Security-Policy': "frame-ancestors 'self'",
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

// Worker secrets and settings become process.env for the unchanged /api code.
function fillEnv(env) {
  globalThis.process ??= { env: {} };
  process.env ??= {};
  for (const [k, v] of Object.entries(env)) if (typeof v === 'string') process.env[k] = v;
}

/** A Node-like request the /api handlers can read (headers, query, body as a stream). */
function nodeRequest(request, url, query) {
  const headers = {};
  request.headers.forEach((v, k) => { headers[k] = v; });
  const ip = request.headers.get('cf-connecting-ip');
  if (ip) { headers['x-real-ip'] = ip; headers['x-forwarded-for'] = ip; }
  const body = request.body;
  return {
    method: request.method,
    url: url.pathname + url.search,
    headers,
    query,
    resume() { body?.cancel().catch(() => {}); },
    async *[Symbol.asyncIterator]() {
      if (!body) return;
      const reader = body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        yield Buffer.from(value);
      }
    },
  };
}

/** A Node-like response; resolves `done` with a Fetch Response when the handler ends it. */
function nodeResponse() {
  let finish;
  const done = new Promise((r) => { finish = r; });
  const headers = new Headers();
  const chunks = [];
  let ended = false;
  const res = {
    statusCode: 200,
    headersSent: false,
    setHeader(k, v) { headers.set(k, Array.isArray(v) ? v.join(', ') : String(v)); return res; },
    getHeader(k) { return headers.get(k); },
    removeHeader(k) { headers.delete(k); },
    status(code) { res.statusCode = code; return res; },
    write(c) { chunks.push(typeof c === 'string' ? new TextEncoder().encode(c) : c); return true; },
    end(c) {
      if (ended) return res;
      if (c != null) res.write(c);
      ended = true; res.headersSent = true;
      const status = res.statusCode;
      finish(new Response([204, 304].includes(status) ? null : new Blob(chunks), { status, headers }));
      return res;
    },
    json(obj) { if (!headers.has('content-type')) headers.set('content-type', 'application/json; charset=utf-8'); return res.end(JSON.stringify(obj)); },
    send(b) {
      if (b && typeof b === 'object' && !(b instanceof Uint8Array)) return res.json(b);
      if (typeof b === 'string' && !headers.has('content-type')) headers.set('content-type', 'text/html; charset=utf-8');
      return res.end(b);
    },
    redirect(a, b) { const [code, loc] = typeof a === 'number' ? [a, b] : [307, a]; res.statusCode = code; headers.set('Location', loc); return res.end(); },
  };
  return { res, done, isEnded: () => ended };
}

async function runApi(name, request, url, ctx) {
  const handler = ROUTES[name];
  if (!handler) return Response.json({ error: 'Not found' }, { status: 404 });
  const query = Object.fromEntries(url.searchParams);
  const req = nodeRequest(request, url, query);
  const { res, done, isEnded } = nodeResponse();
  // Like Vercel, work after the answer (e.g. the bot replying on WhatsApp) keeps running.
  const work = (async () => {
    try { await handler(req, res); } catch (e) {
      console.error(`[api/${name}]`, e?.stack || e?.message || e);
      if (!isEnded()) res.status(500).json({ error: 'Something went wrong' });
    }
    if (!isEnded()) res.end();
  })();
  ctx.waitUntil(work);
  return done;
}

function withHeaders(resp, extra = {}) {
  const r = new Response(resp.body, resp);
  for (const [k, v] of Object.entries({ ...SECURITY_HEADERS, ...extra })) r.headers.set(k, v);
  return r;
}

export default {
  async fetch(request, env, ctx) {
    fillEnv(env);
    const url = new URL(request.url);
    const self = env.APP_PUBLIC_URL || url.origin;
    globalThis.__dfAppToken = () => signAppToken(env, self, env.PRINT_AUDIENCE || PRINT_AUDIENCE);
    const p = url.pathname;

    if (p === '/.well-known/df-jwks.json') {
      return withHeaders(Response.json(await jwks(env)), { 'Cache-Control': 'public, max-age=300' });
    }
    // vercel.json rewrites
    if (p.startsWith('/api/print-admin/')) {
      url.searchParams.set('admin', p.slice('/api/print-admin/'.length));
      return withHeaders(await runApi('print-push', request, url, ctx));
    }
    if (p === '/share-target') return withHeaders(await runApi('share-target', request, url, ctx));
    if (p.startsWith('/api/')) {
      const name = p.slice(5).replace(/\/+$/, '').replace(/\.js$/, '');
      return withHeaders(await runApi(name, request, url, ctx));
    }

    // Static app. Unknown paths get index.html (the app's own router), like the Vercel rewrite.
    let resp = await env.ASSETS.fetch(request);
    const extra = {};
    if (p === '/sw.js') { extra['Cache-Control'] = 'no-cache'; extra['Service-Worker-Allowed'] = '/'; }
    else if (p === '/manifest.json') extra['Content-Type'] = 'application/manifest+json';
    else if (p === '/.well-known/assetlinks.json') { extra['Content-Type'] = 'application/json'; extra['Cache-Control'] = 'public, max-age=300'; }
    return withHeaders(resp, extra);
  },
};
