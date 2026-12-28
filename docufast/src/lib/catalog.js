import { t } from "@/lib/i18n";
import {
  Plane, CreditCard, FileText, ScrollText, ShieldCheck, Link2, IdCard, Vote, Car, Award, Home, Baby, Users,
  Search, Copy, KeyRound, LayoutGrid,
  Briefcase, Receipt, Store, HardHat, Utensils, Handshake, Globe, Landmark, Factory, FileSpreadsheet, Building2, Stamp,
  Scale, FileSignature, GraduationCap, FileCheck, PenLine, HandCoins, Feather, BadgeCheck,
} from "lucide-react";

// Built-in categories: icons and colours, and the fallback list if the database can't be read.
// Names must match services.category in the database exactly. New categories added in the
// Service Editor appear automatically with a plain icon.
export const CATEGORIES = [
  { name: "Passport", icon: Plane, color: "bg-amber-50 text-amber-700", blurb: "New, renewal, Tatkal, PCC" },
  { name: "PAN & ID Cards", icon: CreditCard, color: "bg-sky-50 text-sky-700", blurb: "PAN, voter ID, PVC cards" },
  { name: "Certificates", icon: FileText, color: "bg-blue-50 text-blue-700", blurb: "Income, caste, birth & more" },
  { name: "Property Documents", icon: ScrollText, color: "bg-emerald-50 text-emerald-700", blurb: "Deeds, EC, certified copies" },
  { name: "Legal Documents", icon: Scale, color: "bg-rose-50 text-rose-700", blurb: "Affidavits, agreements, POA, ready to print" },
  { name: "Abroad & NRI Services", icon: Globe, color: "bg-teal-50 text-teal-700", blurb: "Attestation, apostille and translation for jobs and study abroad" },
  { name: "Business Registrations", icon: Briefcase, color: "bg-violet-50 text-violet-700", blurb: "GST, Udyam, trade & labour licence, FSSAI" },
];

const ICONS = {
  Plane, CreditCard, FileText, ScrollText, ShieldCheck, Link: Link2, IdCard, Vote, Car, Award, Home, Baby, Users,
  Search, Copy, KeyRound,
  Briefcase, Receipt, Store, HardHat, Utensils, Handshake, Globe, Landmark, Factory, FileSpreadsheet, Building2, Stamp,
  Scale, FileSignature, GraduationCap, FileCheck, PenLine, HandCoins, Feather, BadgeCheck,
};

// The admin's categories from the database (Service Editor). Built-in list until they load.
let dbRows = null;
let loading = null;
/** Remember the categories table rows (active ones, in order). */
export const setCategoryRows = (rows) => {
  const list = (rows || []).filter((c) => c.active !== false && c.name)
    .sort((a, b) => (Number(a.display_order) || 0) - (Number(b.display_order) || 0));
  dbRows = list.length ? list : null;
};
/** Load the categories once per app start; resolves to the list to show. */
export const loadCategories = (backend) => {
  if (!loading) {
    loading = backend.entities.Category.list("display_order", 200)
      .then((rows) => { setCategoryRows(rows); return categoryList(); })
      .catch(() => { loading = null; return categoryList(); });
  }
  return loading;
};
/** Forget the cached list (after the admin edits categories). */
export const refreshCategories = (backend) => { loading = null; return loadCategories(backend); };

export const categoryMeta = (name) => {
  const builtIn = CATEGORIES.find((x) => x.name === name);
  const row = dbRows?.find((x) => x.name === name);
  const c = builtIn || { name, icon: ICONS[row?.icon] || LayoutGrid, color: "bg-slate-100 text-slate-700", blurb: "" };
  return { ...c, blurb: t(row?.blurb || c.blurb || "") };
};

/** Categories in the admin's order, each with its icon, colour and short line. */
export const categoryList = () => (dbRows ? dbRows.map((r) => categoryMeta(r.name)) : CATEGORIES.map((c) => categoryMeta(c.name)));

/** Icon for one service: its own icon if set, otherwise its category's icon. */
export const serviceIcon = (s) => ICONS[s?.icon] || categoryMeta(s?.category).icon;

const catRank = (name) => {
  const i = (dbRows || CATEGORIES).findIndex((c) => c.name === name);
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
  if (rows) setCategoryRows(rows);
  return categoryList().map((c) => c.name);
};
