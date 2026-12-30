import { getLang } from "@/lib/i18n";

// A service's "requirements" list mixes three kinds of item:
//   upload  – a document the customer sends as a photo or PDF (the default)
//   type    – a detail the customer types (a number, the wording, the property details…)
//   office  – something handled at the office: originals to show, witnesses, forms we prepare
// details_needed and bring_items hold the requirement lines that are "type" and "office";
// every other line is a document to upload. requirements_te, when set, is the Telugu line
// at the same position.
const norm = (s) => String(s || "").trim().toLowerCase();

export function splitRequirements(service) {
  const req = Array.isArray(service?.requirements) ? service.requirements : [];
  const te = getLang() === "te" && Array.isArray(service?.requirements_te) ? service.requirements_te : [];
  const typed = new Set((service?.details_needed || []).map(norm));
  const office = new Set((service?.bring_items || []).map(norm));
  const out = { upload: [], type: [], office: [] };
  req.forEach((key, i) => {
    const item = { key, label: te[i] || key };
    if (typed.has(norm(key))) out.type.push(item);
    else if (office.has(norm(key))) out.office.push(item);
    else out.upload.push(item);
  });
  return out;
}

/** True when the customer is asked to pay only after our team has checked the application. */
export const paysAfterReview = (service) => !!service?.pay_after_review;
