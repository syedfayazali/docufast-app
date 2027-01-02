// DocuFast Pay: sends HDFC UPI credit alerts from docufast.india@gmail.com to the DocuFast app.
// Google Apps Script (script.google.com), signed in as docufast.india@gmail.com. No DNS changes needed.
// Setup: Project Settings -> Script properties -> add UPI_MAIL_SECRET (same value as in Vercel).
// Then run setup() once and allow access. It checks Gmail every minute.
const TARGET = 'https://app.docufastindia.com/api/upi-mail';

function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkHdfc').timeBased().everyMinutes(1).create();
  checkHdfc();
}

// Sends each HDFC alert once (the app also ignores a UPI reference it has already seen).
function checkHdfc() {
  const props = PropertiesService.getScriptProperties();
  const secret = props.getProperty('UPI_MAIL_SECRET');
  if (!secret) throw new Error('Add UPI_MAIL_SECRET in Project Settings -> Script properties');
  const done = JSON.parse(props.getProperty('SENT_IDS') || '[]');
  const threads = GmailApp.search('from:(alerts@hdfcbank.bank.in OR alerts@hdfcbank.net) newer_than:2d', 0, 50);
  threads.forEach(thread => thread.getMessages().forEach(m => {
    const id = m.getId();
    if (done.includes(id) || Date.now() - m.getDate().getTime() > 2 * 86400e3) return;
    const raw = Utilities.newBlob(m.getRawContent()).getBytes();
    const time = String(Date.now());
    const signed = Utilities.newBlob(time + '.').getBytes().concat(raw);
    const sig = Utilities.computeHmacSha256Signature(signed, Utilities.newBlob(secret).getBytes())
      .map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
    const r = UrlFetchApp.fetch(TARGET, {
      method: 'post', contentType: 'message/rfc822', payload: raw, muteHttpExceptions: true,
      headers: { 'x-df-time': time, 'x-df-sig': sig },
    });
    const code = r.getResponseCode();
    console.log(code + ' ' + r.getContentText().slice(0, 200));
    if (code < 500 && code !== 401) done.push(id);   // a server error or bad signature is tried again next minute
  }));
  props.setProperty('SENT_IDS', JSON.stringify(done.slice(-300)));
}
