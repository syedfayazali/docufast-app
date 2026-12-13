# Instagram DM bot

The DocuFast WhatsApp assistant also answers DMs to the DocuFast India Instagram account. It is the same bot
(`api/_lib/wa-bot.js`); `api/_lib/instagram.js` turns WhatsApp-style messages into Instagram ones and back, and
`api/instagram.js` is the webhook.

## What is different on Instagram
- English only. Customers send **photos** (Instagram has no way to attach a PDF or Word file); the bot points PDF
  prints to the print site.
- Service orders ask for a 10-digit mobile number (Instagram never shares one). Orders have `source = 'instagram'`
  and `form_data.instagram = <Instagram-scoped id>`.
- Customers are stored as `ig:<id>` in `wa_sessions.phone` and `wa_print_refs.phone`.
- Meta allows replies only within 24 hours of the customer's last message. After an order the bot offers a
  "Link WhatsApp" button: it opens WhatsApp with `LINK 123456` typed in; sending it to the WhatsApp bot links the
  number (`ig_links`, migration 019). Later updates go to that WhatsApp when Instagram refuses. Unlinked customers
  get nothing on WhatsApp (a typed number is never trusted for messages).
- My orders on either side shows the other side's orders once linked.

## Going live (in this order)
1. Run `supabase/migration_019_instagram.sql` in the Supabase SQL editor (Mumbai project).
2. In Vercel (project docufast-app, Production) add: `INSTAGRAM_TOKEN`, `INSTAGRAM_ACCOUNT_ID`,
   `INSTAGRAM_APP_SECRET`, `INSTAGRAM_VERIFY_TOKEN`. Optional: `WHATSAPP_BOT_NUMBER` (digits with 91);
   without it the number is read from WhatsApp.
3. Deploy, then in the Meta app's Instagram webhook settings use `https://app.docufastindia.com/api/instagram`
   and the same verify token; subscribe to `messages` and `messaging_postbacks`.
4. Admin › WhatsApp & Instagram › **Set Instagram menu** once (4 starter questions + fixed chat menu).
5. Keep Meta's "Business AI" replies off for Instagram, or Meta blocks the bot's replies.

`api/instagram.js` is the 12th serverless function, the Vercel Hobby plan's limit.
