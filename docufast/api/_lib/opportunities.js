// Server copy of the app's matching rule (src/lib/opportunities.js): who does a post fit?
const EDU_RANK = { '10th': 1, 'ITI / Diploma': 2, Inter: 2, Degree: 3, PG: 4 };
const ageOn = (dob, day) => {
  if (!dob) return null;
  const a = new Date(dob + 'T00:00:00Z'); const b = new Date(day + 'T00:00:00Z');
  let y = b.getUTCFullYear() - a.getUTCFullYear();
  if (b.getUTCMonth() < a.getUTCMonth() || (b.getUTCMonth() === a.getUTCMonth() && b.getUTCDate() < a.getUTCDate())) y -= 1;
  return y;
};
/** false = does not fit; true = fits what we know (or we know nothing). */
export function fits(o, p) {
  if (p.interests?.length && !p.interests.includes(o.kind)) return false;
  const age = ageOn(p.dob, o.last_date);
  if (age != null && ((o.min_age != null && age < o.min_age) || (o.max_age != null && age > o.max_age))) return false;
  if (p.education && o.education?.length && (EDU_RANK[p.education] || 0) < Math.min(...o.education.map((e) => EDU_RANK[e] || 9))) return false;
  if (p.roles?.length && o.roles?.length && !o.roles.some((r) => p.roles.includes(r))) return false;
  if (p.district && o.districts?.length && !o.districts.map((d) => d.toLowerCase()).includes(String(p.district).toLowerCase())) return false;
  return true;
}
export const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
export const fmtDay = (d) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
