import { useEffect, useState } from "react";
import { backend } from "@/api/backend";
import { lastSeen } from "@/lib/notifSeen";

// True when an application, update, appointment, parcel or payment changed after the customer last
// opened Notifications. Light: newest row of each, cached for 2 minutes per tab.
const CACHE = "df_notif_latest";
export default function useNotifDot(user) {
  const [dot, setDot] = useState(false);
  useEffect(() => {
    if (!user) return undefined;
    let alive = true;
    const check = (latest) => alive && setDot(latest > lastSeen(user.id));
    const run = async () => {
      try {
        const c = JSON.parse(sessionStorage.getItem(CACHE) || "null");
        if (c && c.uid === user.id && Date.now() - c.at < 120000) return check(c.latest);
      } catch { /* ignore */ }
      const one = (p, f) => p.then((r) => (r?.[0] ? new Date(r[0][f] || r[0].created_date).getTime() : 0)).catch(() => 0);
      const ts = await Promise.all([
        one(backend.entities.Application.filter({ created_by_id: user.id }, "-updated_date", 1), "updated_date"),
        one(backend.entities.ApplicationUpdate.list("-created_date", 1), "created_date"),
        one(backend.entities.Appointment.filter({ created_by_id: user.id }, "-updated_date", 1), "updated_date"),
        one(backend.entities.Shipment.filter({ created_by_id: user.id }, "-updated_date", 1), "updated_date"),
        one(backend.entities.Payment.filter({ created_by_id: user.id }, "-created_date", 1), "created_date"),
      ]);
      const latest = Math.max(...ts);
      try { sessionStorage.setItem(CACHE, JSON.stringify({ uid: user.id, at: Date.now(), latest })); } catch { /* ignore */ }
      check(latest);
    };
    run();
    const onSeen = () => alive && setDot(false);
    window.addEventListener("df-notif-seen", onSeen);
    return () => { alive = false; window.removeEventListener("df-notif-seen", onSeen); };
  }, [user]);
  return dot;
}
