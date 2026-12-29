// Pure rules (no imports) shared by the customer app and the WhatsApp / Instagram bot.
// Home screen greeting and look (festival or season effect behind the navy header).
// Times are India time, whatever the phone's time zone.

const IST_OFFSET_MIN = 330;
/** The date and clock in India, as a Date whose getHours()/getDate() read India time. */
export function istNow(now = new Date()) {
  return new Date(now.getTime() + (IST_OFFSET_MIN + now.getTimezoneOffset()) * 60000);
}

/** morning 5–12, afternoon 12–17, evening 17–21, late 21–24, owl 0–5 */
export function periodOf(now = new Date()) {
  const h = istNow(now).getHours();
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 21) return "evening";
  if (h >= 21) return "late";
  return "owl";
}

/** English line with a {name} hole, run through t() by the page. */
export const GREETINGS = {
  morning: { named: "Good morning, {name}", plain: "Good morning! What do you need today?" },
  afternoon: { named: "Good afternoon, {name}", plain: "Good afternoon! What do you need today?" },
  evening: { named: "Good evening, {name}", plain: "Good evening! What do you need today?" },
  late: { named: "Working late, {name}?", plain: "Working late? What do you need today?" },
  owl: { named: "Hello night owl, {name}", plain: "Hello night owl! What do you need today?" },
};
export const OWL_LINE = "Up late? Send your papers now, we start first thing in the morning.";

export const FESTIVALS = {
  snow: { label: "Christmas snow", badge: "Merry Christmas" },
  newyear: { label: "New Year", badge: "Happy New Year" },
  sankranti: { label: "Sankranti kites", badge: "Happy Sankranti" },
  eid: { label: "Eid", badge: "Eid Mubarak" },
  bathukamma: { label: "Bathukamma", badge: "Happy Bathukamma" },
  diwali: { label: "Diwali", badge: "Happy Diwali" },
};
export const SEASONS = {
  sunny: { label: "Sunny, hot", line: "Hot outside? Skip the queue and order from home." },
  rain: { label: "Rain", line: "Raining outside? Order now, collect later or get it delivered." },
  mist: { label: "Winter mist", line: "Chilly morning. Passport, PAN, certificates, printing and more." },
  night: { label: "Clear night" },
};

/** Season look from the month and the time in India (no weather service): Jun–Sep rain, nights stars,
 *  Nov–Feb early mornings mist, Mar–May afternoons heat. */
export function seasonLook(now = new Date()) {
  const d = istNow(now);
  const m = d.getMonth() + 1;
  const h = d.getHours();
  if (m >= 6 && m <= 9) return h >= 6 && h < 19 ? "rain" : "night";
  if (h >= 19 || h < 5) return "night";
  if ((m >= 11 || m <= 2) && h >= 5 && h < 10) return "mist";
  if (m >= 3 && m <= 5 && h >= 10 && h < 17) return "sunny";
  return null;
}

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** The festival whose dates include today (India), if any; the shortest range wins when two overlap. */
export function festivalToday(rows = [], now = new Date()) {
  const today = ymd(istNow(now));
  const on = rows.filter((r) => r.active !== false && r.starts_on && r.ends_on && r.starts_on <= today && today <= r.ends_on && FESTIVALS[r.id]);
  on.sort((a, b) => (a.ends_on > b.ends_on ? 1 : -1));
  return on[0]?.id || null;
}

/** Which look to show: a festival first, then the season, nothing when switched off. */
export function pickLook({ rows = [], settings = {}, now = new Date(), customerOn = true } = {}) {
  if (!customerOn || settings.effects_on === false) return null;
  return festivalToday(rows, now) || (settings.weather_on === false ? null : seasonLook(now));
}
