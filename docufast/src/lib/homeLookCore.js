// Pure rules (no imports) shared by the customer app, Admin › Home looks and the WhatsApp / Instagram bot.
// Home screen greeting and look (festival or season effect behind the navy header).
// Times are India time, whatever the phone's time zone.

const IST_OFFSET_MIN = 330;
/** The date and clock in India, as a Date whose getHours()/getDate() read India time. */
export function istNow(now = new Date()) {
  return new Date(now.getTime() + (IST_OFFSET_MIN + now.getTimezoneOffset()) * 60000);
}

export const PERIODS = {
  morning: { label: "Morning", when: "5 AM to 12 PM" },
  afternoon: { label: "Afternoon", when: "12 to 5 PM" },
  evening: { label: "Evening", when: "5 to 9 PM" },
  late: { label: "Late night", when: "9 PM to 12 AM" },
  owl: { label: "Night owl", when: "12 to 5 AM" },
};
/** morning 5–12, afternoon 12–17, evening 17–21, late 21–24, owl 0–5 */
export function periodOf(now = new Date()) {
  const h = istNow(now).getHours();
  if (h >= 5 && h < 12) return "morning";
  if (h >= 12 && h < 17) return "afternoon";
  if (h >= 17 && h < 21) return "evening";
  if (h >= 21) return "late";
  return "owl";
}

/** Default greetings; the owner can change each in Admin › Home looks ({name} = first name). */
export const GREETINGS = {
  morning: { named: "Good morning, {name}", plain: "Good morning! What do you need?" },
  afternoon: { named: "Good afternoon, {name}", plain: "Good afternoon! What do you need?" },
  evening: { named: "Good evening, {name}", plain: "Good evening! What do you need?" },
  late: { named: "Working late, {name}?", plain: "Working late? What do you need?" },
  owl: { named: "Hello night owl, {name}", plain: "Hello night owl! What do you need?" },
};
export const OWL_LINE = "Up late? Send your papers now, we start first thing in the morning.";
export const DEFAULT_LINE = "Passport, PAN, certificates, printing and more";

/** The moving pictures a look can use. */
export const EFFECTS = {
  snow: "Snow",
  newyear: "Confetti",
  sankranti: "Kites",
  eid: "Lanterns and moon",
  bathukamma: "Flower petals",
  diwali: "Sparks",
  sunny: "Sun glow",
  rain: "Rain",
  mist: "Mist",
  night: "Stars and moon",
};

export const SEASONS = {
  sunny: { label: "Sunny, hot", when: "Mar to May, 10 AM to 5 PM", line: "Hot outside? Skip the queue and order from home." },
  rain: { label: "Rain", when: "Jun to Sep, 6 AM to 7 PM", line: "Raining outside? Order now, collect later or get it delivered." },
  mist: { label: "Winter mist", when: "Nov to Feb, 5 to 10 AM", line: "Chilly morning. Passport, PAN, certificates, printing and more." },
  night: { label: "Clear night", when: "Every night, 7 PM to 5 AM", line: "" },
};

/** Built-in festivals (their rows can be renamed, restyled or deleted in admin). */
export const FESTIVALS = {
  snow: { label: "Christmas", badge: "Merry Christmas" },
  newyear: { label: "New Year", badge: "Happy New Year" },
  sankranti: { label: "Sankranti", badge: "Happy Sankranti" },
  eid: { label: "Eid", badge: "Eid Mubarak" },
  bathukamma: { label: "Bathukamma", badge: "Happy Bathukamma" },
  diwali: { label: "Diwali", badge: "Happy Diwali" },
};
export const festivalName = (r) => (r?.name || FESTIVALS[r?.id]?.label || "Festival");
export function festivalBadge(r) {
  if (!r) return "";
  let b = (r.badge ?? FESTIVALS[r.id]?.badge ?? "").trim();
  if (r.id === "newyear" && b && !/\d{4}/.test(b) && r.ends_on) b += ` ${r.ends_on.slice(0, 4)}`;
  return b;
}
export function festivalEffect(r) {
  if (!r || r.effect === "none") return null;
  if (EFFECTS[r.effect]) return r.effect;
  return EFFECTS[r.id] ? r.id : null;
}

/** Season look from the month and the time in India (no weather service): Jun–Sep daytime rain, nights stars,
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
export const seasonOn = (k, settings = {}) => settings.seasons?.[k]?.on !== false;
export const seasonLine = (k, settings = {}) => (settings.seasons?.[k]?.line ?? SEASONS[k]?.line ?? "");

export const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** The festival row whose dates include today (India), if any; the shortest range wins when two overlap. */
export function festivalToday(rows = [], now = new Date()) {
  const today = ymd(istNow(now));
  const on = rows.filter((r) => r.active !== false && r.starts_on && r.ends_on && r.starts_on <= today && today <= r.ends_on);
  on.sort((a, b) => (a.ends_on > b.ends_on ? 1 : a.ends_on < b.ends_on ? -1 : 0));
  return on[0] || null;
}

/** The look the owner picked for everyone, if it is still on (forced_until is the last day, India time). */
export function forcedKey(settings = {}, now = new Date()) {
  const f = settings.forced_look;
  if (!f) return null;
  if (settings.forced_until && ymd(istNow(now)) > settings.forced_until) return null;
  return f;
}

/**
 * What Home shows: { effect, badge, line, source, key }.
 *  1. the look the owner picked for everyone ("off", "season:rain", "festival:<id>"),
 *  2. a festival whose dates include today,
 *  3. the season look (when season looks are on).
 * The badge stays when effects are switched off (by the owner or on the customer's phone); only the picture goes.
 */
export function resolveLook({ rows = [], settings = {}, now = new Date(), customerOn = true } = {}) {
  let out = { effect: null, badge: "", line: "", source: "none", key: null };
  const f = forcedKey(settings, now);
  if (f === "off") out = { ...out, source: "picked", key: "off" };
  else if (f?.startsWith("season:") && SEASONS[f.slice(7)]) {
    const k = f.slice(7);
    out = { effect: k, badge: "", line: seasonLine(k, settings), source: "picked", key: f };
  } else if (f?.startsWith("festival:")) {
    const r = rows.find((x) => x.id === f.slice(9));
    if (r) out = { effect: festivalEffect(r), badge: festivalBadge(r), line: "", source: "picked", key: f };
  }
  if (out.source === "none") {
    const r = festivalToday(rows, now);
    if (r) out = { effect: festivalEffect(r), badge: festivalBadge(r), line: "", source: "festival", key: `festival:${r.id}` };
    else if (settings.weather_on !== false) {
      const k = seasonLook(now);
      if (k && seasonOn(k, settings)) out = { effect: k, badge: "", line: seasonLine(k, settings), source: "season", key: `season:${k}` };
    }
  }
  if (!customerOn || settings.effects_on === false) out = { ...out, effect: null };
  return out;
}

/** The greeting line for a period, with the owner's wording if set. */
export function greetingFor(period, first, settings = {}) {
  const g = settings.greetings?.[period] || {};
  const d = GREETINGS[period] || GREETINGS.morning;
  if (first) return (g.named?.trim() || d.named).replace(/\{name\}/g, first);
  return g.plain?.trim() || d.plain;
}
export const owlLine = (settings = {}) => settings.greetings?.owl_line?.trim() || OWL_LINE;

/** The three lines at the top of Home: badge, greeting and the line under it. */
export function homeText({ period, first, returning = false, look = {}, settings = {} }) {
  const greeting = greetingFor(period, first, settings);
  const subline = period === "owl" ? owlLine(settings)
    : look.line ? look.line
    : first && returning ? `Welcome back. ${DEFAULT_LINE}.`
    : DEFAULT_LINE;
  return { badge: look.badge || "", greeting, subline };
}

/** A look for trying out with ?look=<effect> (shows the built-in badge for a festival effect). */
export const tryLook = (effect) => (EFFECTS[effect] ? { effect, badge: FESTIVALS[effect]?.badge || "", line: SEASONS[effect]?.line || "", source: "try", key: effect } : null);
