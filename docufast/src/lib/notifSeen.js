// When the customer last opened Notifications, per user (this device). Drives the bell's dot.
const key = (uid) => "df_notif_seen_" + uid;
export const lastSeen = (uid) => { try { return Number(localStorage.getItem(key(uid))) || 0; } catch { return 0; } };
export const markSeen = (uid) => {
  try { localStorage.setItem(key(uid), String(Date.now())); } catch { /* private mode */ }
  try { window.dispatchEvent(new Event("df-notif-seen")); } catch { /* old browser */ }
};
