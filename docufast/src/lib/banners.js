import { backend } from "@/api/backend";

// Promotion banners for the home screen: active ones, in the owner's order, inside their dates.
const KEY = "df_banners_v1";
export const cachedBanners = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || null; } catch { return null; } };
export const liveNow = (b, now = Date.now()) =>
  b.active !== false && (!b.starts_at || new Date(b.starts_at).getTime() <= now) && (!b.ends_at || new Date(b.ends_at).getTime() > now);

export async function loadBanners() {
  const rows = await backend.entities.Banner.filter({ active: true }, "display_order", 20);
  const live = rows.filter((b) => liveNow(b));
  try { sessionStorage.setItem(KEY, JSON.stringify(live)); } catch { /* ignore */ }
  return live;
}
