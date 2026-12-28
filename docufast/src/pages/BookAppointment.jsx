import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Phone, Building2, CheckCircle2 } from "lucide-react";
import Header from "@/components/Header";
import PickerSheet from "@/components/PickerSheet";
import { sortServices } from "@/lib/catalog";
import { catLabel } from "@/lib/labels";
import BottomNav from "@/components/BottomNav";
import { backend } from "@/api/backend";
import { useAuth } from "@/lib/AuthContext";
import { bookableDays, slotsForDay, countMap, dow, DAY_NAMES, fmtFull, fmtDay, slotInstant, notifyAppointment, downloadIcs } from "@/lib/appointments";
import { cn } from "@/lib/utils";
import { DocSpinner, InlineLoader } from "@/components/loaders";

const field = "w-full rounded-xl border border-input bg-white px-3.5 py-3 text-[15px] outline-none focus:border-gold";

export default function BookAppointment() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const rescheduleId = params.get("reschedule");

  const [settings, setSettings] = useState(null);
  const [counts, setCounts] = useState(new Map());
  const [apps, setApps] = useState([]);
  const [services, setServices] = useState([]);
  const [serviceId, setServiceId] = useState(params.get("service") || "");
  const [existing, setExisting] = useState(null);
  const [loading, setLoading] = useState(true);
  const [day, setDay] = useState(null);
  const [slot, setSlot] = useState(null);
  const [kind, setKind] = useState("Office visit");
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [applicationId, setApplicationId] = useState(params.get("application") || "");
  const [purpose, setPurpose] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  const days = useMemo(() => (settings ? bookableDays(settings) : []), [settings]);

  const loadCounts = async (s) => {
    const list = bookableDays(s);
    const from = slotInstant(list[0], 0);
    const to = slotInstant(list[list.length - 1], 24 * 60 - 1);
    setCounts(countMap(await backend.appointments.slotCounts(from, to)));
  };

  useEffect(() => {
    if (!user) return;
    (async () => {
      try {
        const s = await backend.entities.AppointmentSettings.get("main");
        setSettings(s);
        backend.entities.Service.list("display_order", 500).then((r) => setServices(r.filter((x) => x.active !== false))).catch(() => {});
        const [mine, appts] = await Promise.all([
          backend.entities.Application.filter({ created_by_id: user.id }, "-created_date", 30),
          rescheduleId ? backend.entities.Appointment.filter({ id: rescheduleId }) : Promise.resolve([]),
        ]);
        setApps(mine.filter((a) => a.status !== "Draft"));
        const last = mine[0];
        setName(last?.customer_name || user.full_name || "");
        setMobile(last?.customer_mobile && last.customer_mobile !== "-" ? last.customer_mobile : "");
        if (appts[0]) {
          setExisting(appts[0]);
          setKind(appts[0].kind);
          setName(appts[0].customer_name);
          setMobile(appts[0].customer_mobile);
          setApplicationId(appts[0].application_id || "");
          setServiceId(appts[0].service_id || (appts[0].service_name ? "" : "general"));
          setPurpose(appts[0].purpose || "");
        }
        await loadCounts(s);
      } catch (e) {
        setError(e.message || "Could not load appointment times.");
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, rescheduleId]);

  // pick the first day that has an open slot
  useEffect(() => {
    if (!settings || day) return;
    const first = days.find((d) => slotsForDay(d, settings, counts).some((x) => x.available));
    setDay(first || days[0] || null);
  }, [settings, counts, days, day]);

  const slots = useMemo(() => (settings && day ? slotsForDay(day, settings, counts) : []), [settings, day, counts]);

  const submit = async () => {
    setError("");
    if (!slot) return setError("Please choose a time.");
    if (!existing) {
      if (!serviceId && !applicationId) return setError("Please select the service you need help with.");
      if (!name.trim()) return setError("Please enter your name.");
      if (!/^[0-9+\- ]{8,15}$/.test(mobile.trim())) return setError("Please enter a valid mobile number.");
    }
    setSaving(true);
    try {
      let row;
      if (existing) {
        row = await backend.entities.Appointment.update(existing.id, { slot_start: slot.at.toISOString() });
      } else {
        row = await backend.entities.Appointment.create({
          kind,
          customer_name: name.trim(),
          customer_mobile: mobile.trim(),
          customer_email: user?.email || null,
          application_id: applicationId || null,
          service_id: !applicationId && serviceId && serviceId !== "general" ? serviceId : null,
          purpose: purpose.trim() || null,
          slot_start: slot.at.toISOString(),
        });
      }
      const mail = await notifyAppointment(row.id, existing ? "rescheduled" : "booked");
      setDone({ ...row, _mailed: !!mail.sent, _mailWhy: mail.sent ? '' : (mail.detail || mail.reason || 'unknown') });
    } catch (e) {
      setError(e.message || "Could not book. Please try another slot.");
      setSlot(null);
      try { await loadCounts(settings); } catch { /* ignore */ }
    } finally {
      setSaving(false);
    }
  };

  if (done) {
    return (
      <div className="min-h-screen bg-secondary/40">
        <Header back="/home" title={existing ? "Visit moved" : "Visit booked"} />
        <main className="mx-auto max-w-md px-4 pb-24 pt-4 text-center">
          <div className="rounded-2xl border border-border bg-white p-6 shadow-card">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
            <h1 className="mt-3 font-heading text-lg font-bold text-foreground">{existing ? "Appointment rescheduled" : "Appointment booked"}</h1>
            <p className="mt-1 font-mono text-xs font-semibold text-navy">{done.reference}</p>
            <div className="mt-4 rounded-xl bg-secondary p-3 text-left text-sm">
              <Row k="Date & time" v={fmtFull(done.slot_start)} />
              <Row k="Type" v={done.kind} />
              <Row k="Service" v={done.service_name || "General enquiry"} />
              <Row k="Name" v={done.customer_name} />
              <Row k="Mobile" v={done.customer_mobile} />
              <Row k={done.kind === "Phone callback" ? "We will call" : "Where"} v={done.kind === "Phone callback" ? done.customer_mobile : settings?.location || "Our office"} />
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              {done._mailed ? `A confirmation was sent to ${done.customer_email || user?.email}. ` : ""}
              {!done._mailed && done._mailWhy ? `(Confirmation email not sent: ${done._mailWhy}.) ` : ""}
              {done.kind === "Office visit" ? "Please arrive 5–10 minutes early and bring your original documents. " : ""}
              You can reschedule or cancel from My Appointments.
            </p>
            <div className="mt-3 flex gap-2">
              <button onClick={() => downloadIcs(done, settings?.location)} className="flex-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-foreground">Add to calendar</button>
              <Link to={`/appointment/${done.id}`} className="flex-1 rounded-xl border border-border px-3 py-2 text-xs font-semibold text-foreground">View receipt</Link>
            </div>
            <div className="mt-5 flex gap-2">
              <Link to="/my-appointments" className="flex-1 rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white">My appointments</Link>
              <Link to="/home" className="flex-1 rounded-xl border border-border px-4 py-2.5 text-sm font-semibold text-foreground">Home</Link>
            </div>
          </div>
        </main>
        <BottomNav />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header back title={existing ? "Move your visit" : "Book a visit"}
        subtitle={existing ? `Now ${fmtFull(existing.slot_start)}` : (settings?.location ? `DocuFast office, ${settings.location.split(",").slice(0, 2).join(",")}` : "DocuFast office, B.K. Reddy Colony")} />
      <main className="mx-auto max-w-lg px-4 pb-44 pt-4">

        {loading ? (
          <InlineLoader />
        ) : !settings || !settings.active ? (
          <div className="mt-4 rounded-2xl border border-border bg-white p-5 text-sm text-muted-foreground shadow-card">
            Online booking is not open right now. Please <Link to="/contact" className="font-semibold text-gold">contact us</Link>.
          </div>
        ) : (
          <>
            {settings.note && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-[12px] text-amber-900">{settings.note}</p>}

            {!existing && (
              <div className="grid grid-cols-2 gap-2.5">
                {[["Office visit", Building2, "Office visit"], ["Phone callback", Phone, "Call back"]].map(([k, Icon, label]) => (
                  <button key={k} onClick={() => setKind(k)} aria-pressed={kind === k} className={cn("flex h-[46px] items-center justify-center gap-2 rounded-[14px] border text-[13.5px] font-bold", kind === k ? "border-navy bg-navy text-white" : "border-border bg-white text-navy")}>
                    <Icon className="h-[18px] w-[18px]" /> {label}
                  </button>
                ))}
              </div>
            )}

            <h2 className="mt-5 text-[14.5px] font-extrabold text-navy">Pick a day</h2>
            <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-2">
              {days.map((d) => {
                const open = slotsForDay(d, settings, counts).some((x) => x.available);
                return (
                  <button key={d} disabled={!open} onClick={() => { setDay(d); setSlot(null); }}
                    className={cn("flex w-[66px] shrink-0 flex-col items-center rounded-[14px] border px-2 py-2 text-center", d === day ? "border-gold bg-gold text-navy" : "border-border bg-white text-navy", !open && "opacity-40")}>
                    <span className="text-[11px] font-semibold">{DAY_NAMES[dow(d)]}</span>
                    <span className="font-heading text-[19px] font-extrabold leading-tight">{Number(d.slice(8))}</span>
                    <span className="text-[10px] opacity-70">{open ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", timeZone: "UTC" }) : "Full"}</span>
                  </button>
                );
              })}
            </div>

            <h2 className="mt-4 text-[14.5px] font-extrabold text-navy">Pick a time</h2>
            {slots.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">We are closed on this day.</p>
            ) : (
              <div className="mt-2 grid grid-cols-3 gap-2">
                {slots.map((s) => (
                  <button key={s.at.getTime()} disabled={!s.available} onClick={() => setSlot(s)}
                    className={cn("h-[46px] rounded-[14px] border px-2 text-[14px] font-bold", slot?.at.getTime() === s.at.getTime() ? "border-navy bg-navy text-white" : "border-border bg-white text-navy", !s.available && "cursor-not-allowed opacity-40 line-through")}>
                    {s.label}
                  </button>
                ))}
              </div>
            )}

            {!existing && (
              <div className="mt-5 space-y-3 rounded-2xl border border-border bg-white p-4 shadow-card">
                <div>
                  <label className="mb-1.5 block text-[12px] font-bold text-navy">Service you need help with *</label>
                  <PickerSheet
                    title="Which service?"
                    placeholder="Select a service"
                    disabled={!!applicationId}
                    value={applicationId ? (apps.find((x) => x.id === applicationId)?.service_id || "") : serviceId}
                    onChange={setServiceId}
                    options={[
                      ...sortServices(services).map((x) => ({ value: x.id, label: x.name, group: catLabel(x.category) })),
                      { value: "general", label: "General enquiry / not sure", group: "Other" },
                    ]}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-bold text-navy">Your name</label>
                  <input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-bold text-navy">Mobile number</label>
                  <input className={field} inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} maxLength={15} />
                </div>
                {apps.length > 0 && (
                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold text-navy">About an application (optional)</label>
                    <PickerSheet
                      title="About an application"
                      placeholder="Not about a specific application"
                      value={applicationId}
                      onChange={(v) => { setApplicationId(v); if (v) setServiceId(""); }}
                      options={[
                        { value: "", label: "Not about a specific application" },
                        ...apps.map((a) => ({ value: a.id, label: a.service_name, sub: `${a.reference} · ${a.status}` })),
                      ]}
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1.5 block text-[12px] font-bold text-navy">What do you need help with? (optional)</label>
                  <textarea className={field} rows={2} maxLength={500} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
                </div>
              </div>
            )}

            {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

            <div className="fixed inset-x-0 bottom-[calc(86px+env(safe-area-inset-bottom))] z-20 px-4">
              <button onClick={submit} disabled={saving || !slot} className="mx-auto flex h-[52px] w-full max-w-lg items-center justify-center gap-2 rounded-[14px] bg-navy text-[15px] font-bold text-white shadow-navy disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none">
                {saving && <DocSpinner className="h-4 w-4" />}
                {slot ? `${existing ? "Move to" : "Book"} ${fmtDay(slot.at)}, ${slot.label}` : "Pick a time"}
              </button>
            </div>
            <p className="mt-3 text-center text-[11px] text-muted-foreground">
              You can cancel or reschedule up to {settings.cancel_before_hours} hour(s) before. Times are India time.
            </p>
          </>
        )}
      </main>
      <BottomNav />
    </div>
  );
}

function Row({ k, v }) {
  return (
    <div className="flex justify-between gap-3 py-1">
      <span className="text-muted-foreground">{k}</span>
      <span className="text-right font-semibold text-foreground">{v}</span>
    </div>
  );
}
