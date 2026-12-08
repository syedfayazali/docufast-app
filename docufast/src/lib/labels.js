// Category names are shown exactly as stored, so Admin and the customer app always match.
export const catLabel = (c) => c;

/** Old orders (before official fees were separated) collected the government fee in the total. Show it only for those. */
export const govFeeCollected = (a) =>
  Number(a?.government_fee) > 0 &&
  Math.round(Number(a?.total || 0)) === Math.round(Number(a?.government_fee || 0) + Number(a?.service_charge || 0) + Number(a?.other_charges || 0));
