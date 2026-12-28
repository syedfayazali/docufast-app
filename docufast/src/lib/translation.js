// Arabic to English ID translation: the fields, ready-made words and checks used by the admin editor and the PDF.
export const isTranslationOrder = (app) => /translation/i.test(app?.service_name || "");
export const VERIFY_HOST = "https://app.docufastindia.com";

// Order and columns of the printed page (two columns, like the Resident ID screen in Saudi apps).
export const FIELDS = [
  { key: "id_number", col: 0, en: "ID Number", ar: "الرقم", kind: "number", required: true },
  { key: "name", col: 0, en: "Name", ar: "الاسم بالإنجليزي", kind: "en", required: true, hint: "Exactly as printed on the card" },
  { key: "profession", col: 0, en: "Profession", ar: "المهنة", kind: "both" },
  { key: "religion", col: 0, en: "Religion", ar: "الديانة", kind: "both", inline: true },
  { key: "issue_date", col: 0, en: "Date of Issue (Hijri)", ar: "تاريخ الإصدار", kind: "hijri", hint: "Year/month/day, e.g. 1445/01/15" },
  { key: "dob", col: 0, en: "Date of Birth", ar: "تاريخ الميلاد", kind: "text", hint: "Day/month/year, e.g. 25/12/1990" },
  { key: "serial", col: 0, en: "Card Serial Number", ar: "", kind: "number" },
  { key: "name_ar", col: 1, en: "Name in Arabic", ar: "الاسم", kind: "ar", required: true },
  { key: "sponsor", col: 1, en: "Sponsor", ar: "صاحب العمل", kind: "both", hint: "Write [illegible] for a word you cannot read" },
  { key: "nationality", col: 1, en: "Nationality", ar: "الجنسية", kind: "both", inline: true },
  { key: "place", col: 1, en: "Place of Issue", ar: "مكان الإصدار", kind: "both", inline: true },
  { key: "expiry", col: 1, en: "Expiry Date", ar: "تاريخ الانتهاء", kind: "text", hint: "Leave empty if the card does not show it" },
  { key: "copy", col: 1, en: "Copy", ar: "نسخة", kind: "number" },
];

export const NOT_SHOWN = "[Not shown on card]";

// Common words on Iqamas. Typing or pasting the Arabic fills in the English; the checker can always change it.
const WORDS = {
  "الهند": "India", "باكستان": "Pakistan", "بنغلاديش": "Bangladesh", "بنجلاديش": "Bangladesh", "نيبال": "Nepal", "سريلانكا": "Sri Lanka",
  "سيريلانكا": "Sri Lanka", "الفلبين": "Philippines", "اندونيسيا": "Indonesia", "مصر": "Egypt", "اليمن": "Yemen",
  "الاسلام": "Islam", "المسيحية": "Christianity",
  "الخدمات الالكترونية": "Electronic Services", "جوازات الخبر": "Al Khobar Passports", "جوازات الرياض": "Riyadh Passports",
  "جوازات جدة": "Jeddah Passports", "جوازات الدمام": "Dammam Passports", "جوازات مكة": "Makkah Passports",
  "عامل تحميل وتنزيل": "Loading and unloading worker", "عامل": "Worker", "عامل نظافة": "Cleaning worker", "سائق": "Driver", "سائق خاص": "Private driver",
  "سائق شاحنة": "Truck driver", "مساعد اداري": "Administrative assistant", "محاسب": "Accountant", "مهندس": "Engineer", "كهربائي": "Electrician",
  "سباك": "Plumber", "نجار": "Carpenter", "لحام": "Welder", "بائع": "Salesman", "طباخ": "Cook", "حارس": "Guard", "فني": "Technician", "ممرض": "Nurse", "عامل منزلي": "Domestic worker",
};
const norm = (s) => String(s || "").replace(/[\u064B-\u0652\u0640]/g, "").replace(/[أإآ]/g, "ا").replace(/\s+/g, " ").trim();
export const lookup = (ar) => WORDS[norm(ar)] || "";

/** ٢٥٩ -> 259 (Arabic and Persian digits). */
export const westernDigits = (s) => String(s ?? "").replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660).replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0);

/** Saudi ID / Iqama numbers carry a check digit, so most typing mistakes can be caught. */
export function validSaudiId(v) {
  const s = westernDigits(v).replace(/\s/g, "");
  if (!/^[12]\d{9}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) { let n = Number(s[i]); if (i % 2 === 0) { n *= 2; if (n > 9) n -= 9; } sum += n; }
  return sum % 10 === 0;
}

const hijriFmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { year: "numeric", month: "numeric", day: "numeric", timeZone: "UTC" });
const hijriOf = (ms) => { const p = Object.fromEntries(hijriFmt.formatToParts(ms).map((x) => [x.type, parseInt(x.value, 10)])); return [p.year, p.month, p.day]; };
/** "1445/01/01" -> "19 July 2023" (Umm al-Qura calendar), or "" when it is not a real Hijri date. */
export function hijriToGregorian(v) {
  const m = /^(1[34]\d\d)[/-](\d{1,2})[/-](\d{1,2})$/.exec(westernDigits(v).trim());
  if (!m) return "";
  const want = m.slice(1).map(Number);
  if (want[1] < 1 || want[1] > 12 || want[2] < 1 || want[2] > 30) return "";
  const guess = Date.UTC(622, 6, 19) + ((want[0] - 1) * 354.36707 + (want[1] - 1) * 29.53059 + want[2] - 1) * 864e5;
  const base = Math.floor(guess / 864e5) * 864e5;
  for (let d = -6; d <= 6; d++) {
    const h = hijriOf(base + d * 864e5);
    if (h.every((x, i) => x === want[i])) return new Date(base + d * 864e5).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  }
  return "";
}

/** Problems that stop a translation from being issued. */
export function problems(data = {}) {
  const out = [];
  for (const f of FIELDS) {
    const en = String(data[f.key] || "").trim(), ar = String(data[`${f.key}_ar`] || "").trim();
    if (f.required && !en) out.push(`${f.en} is empty.`);
    if (f.kind === "both" && ar && !en) out.push(`${f.en}: write the English.`);
  }
  if (data.id_number && !validSaudiId(data.id_number)) out.push("ID Number does not pass the Saudi check digit. Compare it with the card again.");
  if (data.issue_date && !hijriToGregorian(data.issue_date)) out.push("Date of Issue is not a real Hijri date (year/month/day).");
  if (!data.photo) out.push("Add the picture of the front of the card.");
  return out;
}

/** What is printed under a field: { en, ar, inline }. */
export function printed(f, data = {}) {
  const v = westernDigits(data[f.key] || "").trim();
  if (f.kind === "ar") return { en: "", ar: String(data[f.key] || "").trim() };
  if (f.kind === "both") return { en: v || NOT_SHOWN, ar: v ? String(data[`${f.key}_ar`] || "").trim() : "", inline: !!f.inline };
  if (f.kind === "hijri" && v) return { en: `${v} [approx. ${hijriToGregorian(v)}]`, ar: "" };
  return { en: v || NOT_SHOWN, ar: "" };
}

export const statement = (readsArabic) =>
  `Translated from Arabic to English by DocuFast India from a copy of the card provided by the customer. ${readsArabic
    ? "Checked against the Arabic on the card by the person named below."
    : "Names, numbers and dates were compared with the card by the person named below."} DocuFast India is a private business and is not a government-authorised translator.`;
