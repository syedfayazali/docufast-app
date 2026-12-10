import { t } from "@/lib/i18n";
import {
  Plane, CreditCard, FileText, ScrollText, ShieldCheck, Link2, IdCard, Vote, Car, Award, Home, Baby, Users,
  Search, Copy, KeyRound, LayoutGrid,
  Briefcase, Receipt, Store, HardHat, Utensils, Handshake, Globe, Landmark, Factory, FileSpreadsheet, Building2, Stamp,
  Scale, FileSignature, GraduationCap, FileCheck, PenLine, HandCoins, Feather, BadgeCheck,
} from "lucide-react";

// The four service categories, in the order customers see them.
// Names must match services.category in the database exactly.
export const CATEGORIES = [
  { name: "Passport", icon: Plane, color: "bg-amber-50 text-amber-700", blurb: "New, renewal, Tatkal, PCC" },
  { name: "PAN & ID Cards", icon: CreditCard, color: "bg-sky-50 text-sky-700", blurb: "PAN, voter ID, PVC cards" },
  { name: "Certificates", icon: FileText, color: "bg-blue-50 text-blue-700", blurb: "Income, caste, birth & more" },
  { name: "Property Documents", icon: ScrollText, color: "bg-emerald-50 text-emerald-700", blurb: "Deeds, EC, certified copies" },
  { name: "Legal Documents", icon: Scale, color: "bg-rose-50 text-rose-700", blurb: "Affidavits, agreements, POA, ready to print" },
  { name: "Attestation & Apostille", icon: BadgeCheck, color: "bg-teal-50 text-teal-700", blurb: "Certificates for jobs and study abroad" },
  { name: "Business Registrations", icon: Briefcase, color: "bg-violet-50 text-violet-700", blurb: "GST, Udyam, trade & labour licence, FSSAI" },
];

const ICONS = {
  Plane, CreditCard, FileText, ScrollText, ShieldCheck, Link: Link2, IdCard, Vote, Car, Award, Home, Baby, Users,
  Search, Copy, KeyRound,
  Briefcase, Receipt, Store, HardHat, Utensils, Handshake, Globe, Landmark, Factory, FileSpreadsheet, Building2, Stamp,
  Scale, FileSignature, GraduationCap, FileCheck, PenLine, HandCoins, Feather, BadgeCheck,
};

export const categoryMeta = (name) => {
  const c = CATEGORIES.find((x) => x.name === name) || { name, icon: LayoutGrid, color: "bg-slate-100 text-slate-700", blurb: "" };
  return { ...c, blurb: t(c.blurb) };
};

/** Icon for one service: its own icon if set, otherwise its category's icon. */
export const serviceIcon = (s) => ICONS[s?.icon] || categoryMeta(s?.category).icon;

const catRank = (name) => {
  const i = CATEGORIES.findIndex((c) => c.name === name);
  return i === -1 ? 99 : i;
};

/** Category order first, then the service's own display order, then name. */
export const sortServices = (rows) =>
  [...rows].sort((a, b) =>
    catRank(a.category) - catRank(b.category) ||
    (Number(a.display_order) || 0) - (Number(b.display_order) || 0) ||
    String(a.name).localeCompare(String(b.name)));

/** Categories to show: the admin's list from the database (active, in order), or the built-in four. */
export const categoryNames = (rows) => {
  const fromDb = (rows || []).filter((c) => c.active !== false).sort((a, b) => (a.display_order || 0) - (b.display_order || 0)).map((c) => c.name);
  return fromDb.length ? fromDb : CATEGORIES.map((c) => c.name);
};
