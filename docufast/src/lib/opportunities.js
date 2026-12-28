// "Updates": jobs, scholarships, exams and schemes that DocuFast posts for customers.
// Everything here works on the customer's phone; nothing is guessed: a document is "ready"
// only if something with a matching name is saved in My Documents.
import { supabase } from "@/lib/supabase";

export const KINDS = {
  job: { label: "Job", plural: "Jobs", cls: "bg-[#E6F1FB] text-[#0C447C]" },
  scholarship: { label: "Scholarship", plural: "Scholarships", cls: "bg-[#EAF3DE] text-[#27500A]" },
  exam: { label: "Exam", plural: "Exams", cls: "bg-[#EEEDFE] text-[#3C3489]" },
  scheme: { label: "Scheme", plural: "Schemes", cls: "bg-[#FAEEDA] text-[#633806]" },
};
export const EDUCATION = ["10th", "Inter", "Degree", "PG", "ITI / Diploma"];
export const ROLES = ["Student", "Job seeker", "Farmer", "Business", "Other"];
// Higher education also meets a lower requirement (a Degree holder can apply for "Inter pass").
const EDU_RANK = { "10th": 1, "ITI / Diploma": 2, Inter: 2, Degree: 3, PG: 4 };

const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
export const daysLeft = (o) => Math.round((new Date(o.last_date + "T00:00:00Z") - new Date(todayIST() + "T00:00:00Z")) / 86400e3);
export const fmtDay = (d) => (d ? new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "");
export const opensText = (o) => (!o.opens_on ? "" : o.opens_on <= todayIST() ? (o.opens_on === todayIST() ? "Started today" : "Open now") : `Opens ${fmtDay(o.opens_on)}`);

const ageOn = (dob, day) => {
  if (!dob) return null;
  const a = new Date(dob + "T00:00:00Z"), b = new Date(day + "T00:00:00Z");
  let y = b.getUTCFullYear() - a.getUTCFullYear();
  if (b.getUTCMonth() < a.getUTCMonth() || (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate())) y -= 1;
  return y;
};

/** Does this post fit the customer? Returns { fits, reasons[] } — fits=null when we can't tell. */
export function matchOf(o, p) {
  if (!p) return { fits: null, reasons: [] };
  const reasons = []; let known = 0; let ok = true;
  if (p.interests?.length && !p.interests.includes(o.kind)) ok = false;
  const age = ageOn(p.dob, o.last_date);
  if (age != null && (o.min_age != null || o.max_age != null)) {
    known += 1;
    if ((o.min_age != null && age < o.min_age) || (o.max_age != null && age > o.max_age)) ok = false; else reasons.push("age");
  }
  if (p.education && o.education?.length) {
    known += 1;
    const need = Math.min(...o.education.map((e) => EDU_RANK[e] || 9));
    if ((EDU_RANK[p.education] || 0) < need) ok = false; else reasons.push("education");
  }
  if (p.roles?.length && o.roles?.length) { known += 1; if (!o.roles.some((r) => p.roles.includes(r))) ok = false; else reasons.push("profile"); }
  if (p.district && o.districts?.length) { known += 1; if (!o.districts.map((d) => d.toLowerCase()).includes(p.district.toLowerCase())) ok = false; else reasons.push("district"); }
  return { fits: ok ? (known ? true : null) : false, reasons };
}
export const matchText = (m) => {
  if (!m.fits) return "";
  const r = m.reasons.filter((x) => x !== "profile");
  return r.length ? `Matches your ${r.join(" and ")}` : "Fits what you told us";
};

// Words that say WHAT a paper is (aadhaar, caste, income), not generic ones (card, certificate).
const COMMON = new Set(["card", "cards", "certificate", "certificates", "proof", "copy", "copies", "document", "documents", "self", "attested", "original", "the", "and", "for", "with", "class", "memo", "any", "one", "of", "or", "cert"]);
const words = (s) => String(s || "").toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !COMMON.has(w));
/** For each required document: { ...doc, have: savedDoc|null } using names in My Documents. */
export function docStatus(required, myDocs) {
  return (required || []).map((d) => {
    if (d.office) return { ...d, have: null };
    const need = words(d.name);
    const have = need.length ? (myDocs || []).find((m) => need.every((w) => String(m.title).toLowerCase().includes(w)) || need.some((w) => w.length > 4 && String(m.title).toLowerCase().includes(w))) : null;
    return { ...d, have: have || null };
  });
}

export async function listOpen() {
  const { data, error } = await supabase.from("opportunities").select("*").eq("status", "published").order("last_date", { ascending: true }).limit(100);
  if (error) throw error;
  return (data || []).filter((o) => daysLeft(o) >= 0);
}
export async function getOpportunity(id) {
  const { data, error } = await supabase.from("opportunities").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data;
}
export async function getPrefs(userId) {
  if (!userId) return null;
  const { data } = await supabase.from("user_prefs").select("*").eq("user_id", userId).maybeSingle();
  return data || null;
}
export async function savePrefs(userId, p) {
  const row = { user_id: userId, dob: p.dob || null, education: p.education || null, roles: p.roles || [], interests: p.interests || [], district: (p.district || "").trim() || null, updated_at: new Date().toISOString() };
  const { error } = await supabase.from("user_prefs").upsert(row);
  if (error) throw error;
  return row;
}

/** Text for WhatsApp; the link opens the post in the app (or the browser). */
export function shareText(o, name) {
  const lines = [
    `*${o.title}*`,
    o.region ? `${KINDS[o.kind]?.label || "Update"} · ${o.region}` : KINDS[o.kind]?.label,
    o.opens_on ? `Starts: ${fmtDay(o.opens_on)}` : "",
    `Last date: ${fmtDay(o.last_date)}`,
    o.who_text ? `Who can apply: ${o.who_text}` : "",
    "",
    `Apply with DocuFast India: https://app.docufastindia.com/updates/${o.id}`,
    `Official notice: ${o.official_url}`,
    name ? `\nShared by ${name}` : "",
  ];
  return lines.filter((l, i) => l !== "" || i === 5).join("\n").trim();
}
export function shareOnWhatsApp(o, name) {
  const url = `https://wa.me/?text=${encodeURIComponent(shareText(o, name))}`;
  window.open(url, "_blank", "noopener");
}
