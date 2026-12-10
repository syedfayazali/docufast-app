// Category names are stored in English (Admin and the database use them as keys); shown in the customer's language.
import { t, tf } from "@/lib/i18n";
export const catLabel = (c) => t(c);

/** Old orders (before official fees were separated) collected the government fee in the total. Show it only for those. */
export const govFeeCollected = (a) =>
  Number(a?.government_fee) > 0 &&
  Math.round(Number(a?.total || 0)) === Math.round(Number(a?.government_fee || 0) + Number(a?.service_charge || 0) + Number(a?.other_charges || 0));
