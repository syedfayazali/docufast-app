// DocuFast Pay: sends HDFC UPI credit alerts from docufast.india@gmail.com to the DocuFast app.
// Google Apps Script (script.google.com), signed in as docufast.india@gmail.com. No DNS changes needed.
// Setup: Project Settings -> Script properties -> add UPI_MAIL_SECRET (same value as in Vercel).
// Then run setup() once and allow access. It checks Gmail every minute.
const TARGET = 'https://app.docufastindia.com/api/upi-mail';
const LABEL = 'DocuFast Pay sent';

function setup() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('checkHdfc').timeBased().everyMinutes(1).create();
  checkHdfc();
}

function checkHdfc() {
  const secret = PropertiesService.getScriptProperties().getProperty('UPI_MAIL_SECRET');
  if (!secret) throw new Error('Add UPI_MAIL_SECRET in Project Settings -> Script properties');
  const label = GmailApp.getUserLabelByName(LABEL) || GmailApp.createLabel(LABEL);
  const threads = GmailApp.search('from:(alerts@hdfcbank.bank.in OR alerts@hdfcbank.net) newer_than:2d -label:"' + LABEL + '"', 0, 30);
  threads.forEach(thread => {
    let allOk = true;
    thread.getMessages().forEach(m => {
      const raw = Utilities.newBlob(m.getRawContent()).getBytes();
      const time = String(Date.now());
      const signed = Utilities.newBlob(time + '.').getBytes().concat(raw);
      const sig = Utilities.computeHmacSha256Signature(signed, Utilities.newBlob(secret).getBytes())
        .map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
      const r = UrlFetchApp.fetch(TARGET, {
        method: 'post', contentType: 'message/rfc822', payload: raw, muteHttpExceptions: true,
        headers: { 'x-df-time': time, 'x-df-sig': sig },
      });
      if (r.getResponseCode() >= 500 || r.getResponseCode() === 401) allOk = false;
      console.log(r.getResponseCode() + ' ' + r.getContentText().slice(0, 200));
    });
    if (allOk) thread.addLabel(label);   // done; a 401 or server error is tried again next minute
  });
}
