// Print sheets made by the WhatsApp / Instagram bot, the same layouts as the print site's tools
// (public/tools.js and collage-geom.js there): passport size photos, ID card copy, passport copy and
// photo collage. Each sheet is an A4 PDF, so the shop prints it at true size.
// Written as plain PDF with the photos embedded as JPEG (WhatsApp photos are always JPEG), so no
// image library is needed on the server. EXIF rotation of photos sent as files is honoured.

const PX = 72 / 300;                          // layouts are in pixels of A4 at 300 dpi
const W = 2480, H = 3508;                     // A4 @ 300 dpi
const A4 = { w: W * PX, h: H * PX };          // 595.2 x 841.92 pt
const MM = 300 / 25.4;

// ---------- JPEG facts: size, colour channels, EXIF rotation ----------
export function jpegInfo(buf) {
  if (!buf || buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let i = 2, w = 0, h = 0, comps = 3, orient = 1;
  while (i + 4 < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const m = buf[i + 1];
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    if (m === 0xe1 && buf.toString('latin1', i + 4, i + 8) === 'Exif') orient = exifOrientation(buf, i + 10) || 1;
    if ((m >= 0xc0 && m <= 0xc3) || (m >= 0xc5 && m <= 0xc7) || (m >= 0xc9 && m <= 0xcb) || (m >= 0xcd && m <= 0xcf)) {
      h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); comps = buf[i + 9];
      break;
    }
    if (m === 0xda) break;
    i += 2 + len;
  }
  if (!w || !h) return null;
  const turned = orient >= 5;
  return { w, h, comps, orient, dw: turned ? h : w, dh: turned ? w : h };   // dw/dh = upright size
}
function exifOrientation(buf, t) {
  try {
    const le = buf.toString('latin1', t, t + 2) === 'II';
    const u16 = (o) => (le ? buf.readUInt16LE(t + o) : buf.readUInt16BE(t + o));
    const u32 = (o) => (le ? buf.readUInt32LE(t + o) : buf.readUInt32BE(t + o));
    const ifd = u32(4), n = u16(ifd);
    for (let k = 0; k < n; k++) {
      const e = ifd + 2 + k * 12;
      if (u16(e) === 0x0112) return u16(e + 8);
    }
  } catch { /* no usable EXIF */ }
  return 1;
}

// ---------- a tiny PDF writer ----------
const f = (n) => (Math.round(n * 1000) / 1000).toString();
class Pdf {
  constructor() { this.objs = []; this.pages = []; this.images = []; }
  obj(body) { this.objs.push(body); return this.objs.length; }   // returns object number
  image(buf) {
    const info = jpegInfo(buf);
    if (!info) throw Object.assign(new Error('not a JPEG photo'), { code: 'not_jpeg' });
    const cs = info.comps === 1 ? '/DeviceGray' : info.comps === 4 ? '/DeviceCMYK' : '/DeviceRGB';
    const decode = info.comps === 4 ? ' /Decode [1 0 1 0 1 0 1 0]' : '';
    const id = this.obj({ dict: `<< /Type /XObject /Subtype /Image /Width ${info.w} /Height ${info.h} /ColorSpace ${cs} /BitsPerComponent 8 /Filter /DCTDecode${decode} /Length ${buf.length} >>`, stream: buf });
    const img = { ...info, name: `Im${this.images.length + 1}`, id };
    this.images.push(img);
    return img;
  }
  page(ops, used) { this.pages.push({ ops: ops.join('\n'), used: [...new Set(used)] }); }
  toBuffer() {
    const pagesId = this.objs.length + this.pages.length * 2 + 1;
    const kids = [];
    for (const p of this.pages) {
      const content = Buffer.from(p.ops, 'latin1');
      const cId = this.obj({ dict: `<< /Length ${content.length} >>`, stream: content });
      const xo = p.used.map((im) => `/${im.name} ${im.id} 0 R`).join(' ');
      kids.push(this.obj({ dict: `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${f(A4.w)} ${f(A4.h)}] /Resources << /XObject << ${xo} >> >> /Contents ${cId} 0 R >>` }));
    }
    const pid = this.obj({ dict: `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>` });
    if (pid !== pagesId) throw new Error('pdf object numbering');
    const root = this.obj({ dict: `<< /Type /Catalog /Pages ${pid} 0 R >>` });
    const parts = [Buffer.from('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n', 'latin1')];
    let pos = parts[0].length;
    const offsets = [];
    this.objs.forEach((o, i) => {
      offsets.push(pos);
      const head = Buffer.from(`${i + 1} 0 obj\n${o.dict}\n${o.stream ? 'stream\n' : ''}`, 'latin1');
      const tail = Buffer.from(`${o.stream ? '\nendstream' : ''}\nendobj\n`, 'latin1');
      const chunk = o.stream ? Buffer.concat([head, o.stream, tail]) : Buffer.concat([head, tail]);
      parts.push(chunk); pos += chunk.length;
    });
    const xref = [`xref\n0 ${this.objs.length + 1}\n0000000000 65535 f \n`, ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)].join('');
    parts.push(Buffer.from(`${xref}trailer\n<< /Size ${this.objs.length + 1} /Root ${root} 0 R >>\nstartxref\n${pos}\n%%EOF\n`, 'latin1'));
    return Buffer.concat(parts);
  }
}

// Drawing ops. Boxes are in 300-dpi pixels from the top-left of the sheet.
const box = (x, y, w, h) => `${f(x * PX)} ${f(A4.h - (y + h) * PX)} ${f(w * PX)} ${f(h * PX)}`;
const fillRect = (x, y, w, h, grey = 1) => `${grey} g ${box(x, y, w, h)} re f`;
const strokeRect = (x, y, w, h, grey = 0.72, lw = 2, dash = '') => `q ${grey} G ${f(lw * PX)} w ${dash ? `[${dash}] 0 d ` : ''}${box(x, y, w, h)} re S Q`;

/** The photo drawn upright into a box. fit 'cover' fills the box (centre crop), 'contain' shows all of it. */
function drawPhoto(img, cell, fit) {
  const k = fit === 'contain' ? Math.min(cell.w / img.dw, cell.h / img.dh) : Math.max(cell.w / img.dw, cell.h / img.dh);
  const dw = img.dw * k, dh = img.dh * k;
  const x = cell.x + (cell.w - dw) / 2, y = cell.y + (cell.h - dh) / 2;
  // In PDF units, bottom-left origin.
  const X = x * PX, Y = A4.h - (y + dh) * PX, Wd = dw * PX, Hd = dh * PX;
  const m = {
    1: [Wd, 0, 0, Hd, X, Y],
    3: [-Wd, 0, 0, -Hd, X + Wd, Y + Hd],
    6: [0, -Hd, Wd, 0, X, Y + Hd],
    8: [0, Hd, -Wd, 0, X + Wd, Y],
  }[[1, 3, 6, 8].includes(img.orient) ? img.orient : 1];
  return `q ${box(cell.x, cell.y, cell.w, cell.h)} re W n ${m.map(f).join(' ')} cm /${img.name} Do Q`;
}

// ---------- the sheets ----------

/** Passport size photos (35 x 45 mm), `count` of one photo on an A4 sheet, with cut lines. */
export function passportSheet(photo, count = 8) {
  const pdf = new Pdf();
  const img = pdf.image(photo);
  const pw = 413, ph = 531, gap = 20;                   // 35 x 45 mm @ 300 dpi
  const cols = count <= 6 ? 3 : 4;
  const ox = Math.round((W - (cols * pw + (cols - 1) * gap)) / 2), oy = 140;
  const ops = [fillRect(0, 0, W, H)];
  for (let i = 0; i < count; i++) {
    const cell = { x: ox + (i % cols) * (pw + gap), y: oy + Math.floor(i / cols) * (ph + gap), w: pw, h: ph };
    ops.push(drawPhoto(img, cell, 'cover'), strokeRect(cell.x, cell.y, cell.w, cell.h));
  }
  pdf.page(ops, [img]);
  return pdf.toBuffer();
}

export const COPY_PRESETS = {
  idcard: { name: 'ID card copy', w: 85.6, h: 54, layout: 'side', labels: ['front', 'back'], file: 'id-card-copy.pdf' },
  passport: { name: 'Passport copy', w: 125, h: 88, layout: 'stack', labels: ['photo page', 'address page'], file: 'passport-copy.pdf' },
};

/** ID card copy (front + back side by side) or passport copy (two pages stacked), real size on one A4. */
export function copySheet(presetId, photos) {
  const P = COPY_PRESETS[presetId];
  const pdf = new Pdf();
  const imgs = photos.map((b) => pdf.image(b));
  const fw = Math.round(P.w * MM), fh = Math.round(P.h * MM), gap = Math.round(6 * MM), top = Math.round(18 * MM);
  const pos = P.layout === 'side'
    ? [[Math.round((W - (2 * fw + gap)) / 2), top], [Math.round((W - (2 * fw + gap)) / 2) + fw + gap, top]]
    : [[Math.round((W - fw) / 2), top], [Math.round((W - fw) / 2), top + fh + gap]];
  const ops = [fillRect(0, 0, W, H)];
  imgs.slice(0, 2).forEach((img, i) => {
    const [x, y] = pos[i];
    ops.push(drawPhoto(img, { x, y, w: fw, h: fh }, 'contain'), strokeRect(x - 6, y - 6, fw + 12, fh + 12, 0.72, 2, '14 10'));
  });
  pdf.page(ops, imgs.slice(0, 2));
  return pdf.toBuffer();
}

// Collage geometry: the same maths as the print site's collage-geom.js.
const LAYOUTS = { 9: { cols: 3, rows: 3 }, 6: { cols: 2, rows: 3 }, 4: { cols: 2, rows: 2 }, 2: { cols: 1, rows: 2 } };
const RATIO = { square: 1, wide: 4 / 3, tall: 3 / 4 };
export function pickShape(dims) {
  if (!dims.length) return 'fill';
  const port = dims.filter((d) => d.w / d.h < 0.87).length;
  return port > dims.length / 2 ? 'tall' : 'square';
}
export function collageCells(per, shape, gap = 56) {
  const L = LAYOUTS[per] || LAYOUTS[9];
  const margin = 150, top = margin;
  const aw = W - 2 * margin, ah = H - margin - top;
  const maxW = (aw - (L.cols - 1) * gap) / L.cols, maxH = (ah - (L.rows - 1) * gap) / L.rows;
  const r = RATIO[shape] || maxW / maxH;
  let cw, ch;
  if (maxW / maxH > r) { ch = maxH; cw = ch * r; } else { cw = maxW; ch = cw / r; }
  cw = Math.floor(cw); ch = Math.floor(ch);
  const gw = L.cols * cw + (L.cols - 1) * gap, gh = L.rows * ch + (L.rows - 1) * gap;
  const ox = Math.round(margin + (aw - gw) / 2), oy = Math.round(top + (ah - gh) / 2);
  return Array.from({ length: L.cols * L.rows }, (_, i) => ({ x: ox + (i % L.cols) * (cw + gap), y: oy + Math.floor(i / L.cols) * (ch + gap), w: cw, h: ch }));
}
/** Smallest layout that fits n photos on one sheet (9 per sheet beyond that). */
export const collagePer = (n) => (n <= 2 ? 2 : n <= 4 ? 4 : n <= 6 ? 6 : 9);

/** Photo collage: `per` photos on each A4 sheet, as many sheets as needed. */
export function collageSheets(photos, per = collagePer(photos.length)) {
  const pdf = new Pdf();
  const imgs = photos.map((b) => pdf.image(b));
  const cells = collageCells(per, pickShape(imgs.map((i) => ({ w: i.dw, h: i.dh }))));
  for (let s = 0; s < imgs.length; s += per) {
    const page = imgs.slice(s, s + per);
    pdf.page([fillRect(0, 0, W, H), ...page.map((img, i) => drawPhoto(img, cells[i], 'cover'))], page);
  }
  return { pdf: pdf.toBuffer(), sheets: Math.ceil(imgs.length / per) };
}
