// Makes the translation PDF in the admin's browser: the real letterhead underneath, sharp text on top.
// Arabic is drawn by the browser itself (it joins the letters correctly) and placed as a picture.
import { PDFDocument, StandardFonts, rgb } from "@cantoo/pdf-lib";
import { FIELDS, printed, statement } from "@/lib/translation";

const INK = rgb(0.07, 0.07, 0.07);
const LEFT = 45, COLS = [45, 298], COL_W = 240;
const latin = (s) => /^[\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026]*$/.test(s);

const bytesOf = (dataUrl) => Uint8Array.from(atob(dataUrl.split(",")[1]), (c) => c.charCodeAt(0));

/** Draws one line of any script on a canvas; returns a PNG with its size in points. */
function textImage(str, size, { bold = false, rtl = false } = {}) {
  const S = 5, c = document.createElement("canvas"), x = c.getContext("2d");
  const font = `${bold ? "bold " : ""}${size * S}px Arial, "Noto Naskh Arabic", "Segoe UI", sans-serif`;
  x.font = font; x.direction = rtl ? "rtl" : "ltr";
  const w = Math.ceil(x.measureText(str).width) + 4 * S;
  c.width = w; c.height = Math.ceil(size * S * 1.7);
  x.font = font; x.direction = rtl ? "rtl" : "ltr"; x.textAlign = rtl ? "right" : "left"; x.textBaseline = "alphabetic"; x.fillStyle = "#121212";
  x.fillText(str, rtl ? w - 2 * S : 2 * S, size * S * 1.2);
  return { url: c.toDataURL("image/png"), w: w / S, h: c.height / S, base: size * 0.5 };
}

const wrap = (str, max, width) => {
  const lines = []; let line = "";
  for (const word of String(str).split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && width(next) > max) { lines.push(line); line = word; } else line = next;
  }
  return line ? [...lines, line] : lines;
};

/**
 * { translation, checker: { name, signature, reads_arabic }, letterhead, stamp (bytes / PNG data URL), qr (PNG data URL), sample }
 * sample = true prints SAMPLE across the page and leaves out the signature and stamp.
 */
export async function makeTranslationPdf({ translation, checker, letterhead, stamp, qr, sample = false, date = new Date() }) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  if (letterhead) {
    const [bg] = await pdf.embedPdf(letterhead, [0]);
    page.drawPage(bg, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }
  const reg = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const Y = (top) => 841.89 - top;
  const width = (s, size, b) => (latin(s) ? (b ? bold : reg).widthOfTextAtSize(s, size) : textImage(s, size, { bold: b }).w);
  const put = async (s, x, top, size = 10.5, { b = false, rtl = false } = {}) => {
    if (!s) return 0;
    if (!rtl && latin(s)) { page.drawText(s, { x, y: Y(top), size, font: b ? bold : reg, color: INK }); return width(s, size, b); }
    const im = textImage(s, size, { bold: b, rtl }), png = await pdf.embedPng(im.url);
    page.drawImage(png, { x: x - 2, y: Y(top) - im.base, width: im.w, height: im.h });
    return im.w - 4;
  };
  const centre = (s, top, size, b) => put(s, (595.28 - width(s, size, b)) / 2, top, size, { b });

  const d = translation.data || {};
  await centre("Resident ID \u2013 English Translation", 138, 15.5, true);
  await centre("Translated from the Arabic card (front shown below). This is a translation, not an official ID.", 153, 9);

  // card picture, QR on its right
  if (d.photo) {
    const im = /^data:image\/png/.test(d.photo) ? await pdf.embedPng(d.photo) : await pdf.embedJpg(d.photo);
    const k = Math.min(178 / im.width, 110 / im.height);
    page.drawImage(im, { x: (595.28 - im.width * k) / 2, y: Y(163) - im.height * k, width: im.width * k, height: im.height * k });
  }
  if (qr) {
    page.drawRectangle({ x: 462, y: Y(163) - 80, width: 80, height: 80, color: rgb(1, 1, 1) });
    page.drawImage(await pdf.embedPng(qr), { x: 466, y: Y(163) - 76, width: 72, height: 72 });
    const no = translation.doc_no || "";
    await put(no, 502 - width(no, 9, true) / 2, 254, 9, { b: true });
    await put("Scan to check", 502 - width("Scan to check", 8) / 2, 264, 8);
  }

  // two columns
  let bottom = 0;
  for (const col of [0, 1]) {
    let y = 292; const x = COLS[col];
    for (const f of FIELDS.filter((q) => q.col === col)) {
      const w = await put(f.ar ? `${f.en} / ` : f.en, x, y, 10.5, { b: true });
      if (f.ar) await put(f.ar, x + w + 1, y, 10.5, { rtl: true });
      const v = printed(f, d); y += 14;
      if (v.en) {
        const lines = wrap(v.en, COL_W, (s) => width(s, 10.5));
        for (const [i, l] of lines.entries()) {
          const used = await put(l, x, y);
          if (v.ar && v.inline && i === lines.length - 1) {
            const s = await put(" / ", x + used, y); await put(v.ar, x + used + s + 2, y, 10.5, { rtl: true });
          }
          y += 14;
        }
      }
      if (v.ar && !v.inline) for (const l of wrap(v.ar, COL_W, (s) => textImage(s, 10.5, { rtl: true }).w)) { await put(l, x, y, 10.5, { rtl: true }); y += 14; }
      y += 4;
    }
    bottom = Math.max(bottom, y);
  }

  // notes, statement, signature
  let y = bottom + 5;
  const para = async (s, size, max, step) => { for (const l of wrap(s, max, (q) => width(q, size))) { await put(l, LEFT, y, size); y += step; } };
  await para("Back of card: Notify the nearest passport office or police station if this card is lost. This card is officially issued to the resident as proof of identity. The residence permit must be renewed separately before it expires; its expiry date can be checked on the Ministry of Interior website.", 9.5, 500, 12.5);
  y += 2; await para("Text in square brackets is a translator\u2019s note and does not appear on the card.", 8.5, 500, 13);
  y += 4; await put("Translation statement", LEFT, y, 10.5, { b: true }); y += 13;
  await para(statement(checker?.reads_arabic), 9.5, 400, 12.5);
  if (y > 700) throw new Error("There is too much text for one page. Shorten the sponsor or profession.");

  y += 6;
  await put("Checked by:", LEFT, y + 8, 10); await put(checker?.name || "", LEFT + 60, y + 8, 10, { b: true });
  await put("Date:", LEFT, y + 23, 10); await put(date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }), LEFT + 60, y + 23, 10);
  await put("For DocuFast India", 245, y + 8, 9);
  if (sample) {
    const im = textImage("SAMPLE", 110, { bold: true });
    page.drawImage(await pdf.embedPng(im.url), { x: 75, y: 330, width: im.w, height: im.h, opacity: 0.12 });
  } else {
    if (checker?.signature) {
      const s = await pdf.embedPng(checker.signature), k = Math.min(95 / s.width, 34 / s.height);
      page.drawImage(s, { x: 242, y: Y(y + 13) - s.height * k, width: s.width * k, height: s.height * k });
    }
    if (stamp) page.drawImage(await pdf.embedPng(stamp), { x: 345, y: Math.max(Y(y - 14) - 76, Y(752)), width: 76, height: 76 });
  }

  pdf.setTitle(`English translation ${translation.doc_no || ""}`.trim()); pdf.setAuthor("DocuFast India"); pdf.setCreator("DocuFast India");
  return pdf.save();
}

/** A stamp or signature photo on white paper -> the ink alone on a clear background (PNG data URL). */
export async function inkOnly(file, max = 700) {
  const img = await loadImage(file), k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const light = Math.min(p[i], p[i + 1], p[i + 2]);           // white paper has all three high
    p[i + 3] = Math.min(p[i + 3], Math.max(0, Math.min(255, (225 - light) * 2.2)));
  }
  x.putImageData(d, 0, 0);
  return c.toDataURL("image/png");
}

export const loadImage = (src) => new Promise((ok, no) => {
  const url = typeof src === "string" ? src : URL.createObjectURL(src), img = new Image();
  img.onload = () => ok(img); img.onerror = () => no(new Error("That picture could not be opened.")); img.src = url;
});
export { bytesOf };
