// Password-protected PDFs on WhatsApp. Same rules as the print system (lib/pdfUnlock.js there):
// "restricted" PDFs open with an empty password and need nothing from the customer; real password
// PDFs (e-Aadhaar, bank statements) are unlocked here with the password the customer types.
// The password is used once and never stored or logged.
import { PDFDocument } from '@cantoo/pdf-lib';

export function isEncryptedPdf(buffer) {
  if (!buffer || buffer.length < 8) return false;
  const tail = buffer.subarray(Math.max(0, buffer.length - 4096)).toString('latin1');
  if (/\/Encrypt\s+\d+\s+\d+\s+R/.test(tail) || /\/Encrypt\s*<</.test(tail)) return true;
  const head = buffer.subarray(0, Math.min(buffer.length, 4096)).toString('latin1');
  return /\/Encrypt\s+\d+\s+\d+\s+R/.test(head);
}

/** @returns {Promise<{ok:true, buffer:Buffer} | {ok:false, needsPassword:true} | {ok:false, error:string}>} */
export async function unlockPdf(buffer, password = '') {
  try {
    const doc = await PDFDocument.load(buffer, { password: String(password ?? ''), updateMetadata: false });
    return { ok: true, buffer: Buffer.from(await doc.save({ useObjectStreams: false })) };
  } catch (e) {
    const msg = String(e?.message || e);
    if (/NEEDS PASSWORD|password incorrect/i.test(msg)) return { ok: false, needsPassword: true };
    return { ok: false, error: msg.slice(0, 200) };
  }
}

/** True only when the PDF cannot be opened without a password the customer must give. */
export async function needsPassword(buffer) {
  if (!isEncryptedPdf(buffer)) return false;
  const r = await unlockPdf(buffer, '');
  return !r.ok && !!r.needsPassword;
}
