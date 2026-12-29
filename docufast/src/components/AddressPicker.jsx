import React, { useEffect, useState, useCallback } from "react";
import { MapPin, Plus, Trash2, Pencil, Check, LocateFixed, Home, Briefcase, Star, X, ChevronRight } from "lucide-react";
import { createPortal } from "react-dom";
import useBackClose from "@/lib/useBackClose";
import { backend } from "@/api/backend";
import { useAuth } from "@/lib/AuthContext";
import { DocSpinner } from "@/components/loaders";

const LABELS = [
  { name: "Home", icon: Home, tile: "bg-navy text-white" },
  { name: "Work", icon: Briefcase, tile: "bg-[#FFF4DC] text-[#9A5B00]" },
  { name: "Other", icon: MapPin, tile: "bg-[#E6F4F4] text-[#0E6B6B]" },
];
const labelOf = (a) => LABELS.find((l) => l.name === a?.label) || LABELS[2];
const placeLine = (a) => [a?.landmark && `Near ${a.landmark.replace(/^near\s+/i, "")}`, [a?.city, a?.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
const MAX_ADDRESSES = 10;
const EMPTY = { label: "Home", line: "", landmark: "", city: "", district: "", state: "", pin: "", lat: null, lng: null };

export const formatAddressLine = (a) => [a?.line, a?.landmark].filter(Boolean).join(", ");
export const formatAddressFull = (a) =>
  [formatAddressLine(a), a?.city, a?.district !== a?.city ? a?.district : "", a?.state, a?.pin].filter(Boolean).join(", ");

/** Turn a saved address into the flat fields the application form stores. */
export const addressToFormFields = (a) => ({
  address: formatAddressLine(a),
  city: a?.city || "",
  district: a?.district || "",
  state: a?.state || "",
  pin: a?.pin || "",
});

async function reverseGeocode(lat, lng) {
  const res = await fetch(
    `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${lat}&lon=${lng}`,
    { headers: { Accept: "application/json" } }
  );
  if (!res.ok) throw new Error("lookup failed");
  const j = await res.json();
  const a = j.address || {};
  return {
    line: [a.house_number, a.road || a.neighbourhood, a.suburb].filter(Boolean).join(", "),
    city: a.city || a.town || a.village || a.municipality || "",
    district: a.state_district || a.county || a.city_district || "",
    state: a.state || "",
    pin: (a.postcode || "").replace(/\s/g, ""),
  };
}

async function lookupPin(pin) {
  const res = await fetch(`https://api.postalpincode.in/pincode/${pin}`);
  const j = await res.json();
  const office = j?.[0]?.Status === "Success" ? j[0].PostOffice?.[0] : null;
  if (!office) return null;
  return { city: office.Block && office.Block !== "NA" ? office.Block : office.District, district: office.District, state: office.State };
}

/**
 * Saved-address picker (like delivery apps).
 *  - selectable: tap a card to choose it (used on the application form)
 *  - otherwise it is a manage list (Profile page)
 */
export default function AddressPicker({ selectedId, onSelect, selectable = true }) {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(null); // null | { id?: string, ...fields }
  const [saveIt, setSaveIt] = useState(true);
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [showPlace, setShowPlace] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!user) return [];
    try {
      const rows = await backend.entities.Address.filter({ created_by_id: user.id }, "-created_date", 30);
      const sorted = [...rows].sort((a, b) => Number(b.is_default) - Number(a.is_default));
      setItems(sorted);
      return sorted;
    } catch {
      setItems([]);
      return [];
    } finally {
      setLoading(false);
    }
  }, [user]);

  // First load: auto-select the default address (or the only one) and open the form if there are none.
  useEffect(() => {
    load().then((rows) => {
      if (!rows.length) return;
      if (selectable && !selectedId) onSelect?.(rows.find((r) => r.is_default) || rows[0]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load]);

  const set = (k, v) => setEditing((e) => ({ ...e, [k]: v }));

  const useMyLocation = () => {
    setError("");
    setNote("");
    if (!navigator.geolocation) return setError("Location is not available on this device. Please type your address.");
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async ({ coords }) => {
        const { latitude: lat, longitude: lng } = coords;
        try {
          const found = await reverseGeocode(lat, lng);
          setEditing((e) => ({ ...e, ...found, lat, lng }));
          setNote("Location found. Please check the details and add your house/flat number.");
        } catch {
          setEditing((e) => ({ ...e, lat, lng }));
          setNote("We got your location but couldn't read the address. Please type it below.");
        }
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        setError(
          err.code === 1
            ? "Location permission was denied. Allow it in your browser settings, or type your address."
            : "Couldn't get your location. Please type your address."
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  };

  const onPin = async (v) => {
    const pin = v.replace(/\D/g, "").slice(0, 6);
    set("pin", pin);
    if (pin.length === 6) {
      try {
        const info = await lookupPin(pin);
        if (info) setEditing((e) => ({ ...e, city: e.city || info.city, district: e.district || info.district, state: e.state || info.state }));
      } catch {
        /* optional nicety */
      }
    }
  };

  const save = async () => {
    setError("");
    if (!editing.line.trim()) return setError("Please enter your house/flat, street and area.");
    if (!/^\d{6}$/.test(editing.pin || "")) return setError("Please enter a valid 6-digit PIN code.");
    if (!editing.city.trim() || !editing.state.trim()) return setError("City and state are required.");
    if (!editing.id && items.length >= MAX_ADDRESSES) return setError(`You can save up to ${MAX_ADDRESSES} addresses.`);

    const payload = {
      label: editing.label,
      line: editing.line.trim(),
      landmark: editing.landmark?.trim() || null,
      city: editing.city.trim(),
      district: editing.district?.trim() || null,
      state: editing.state.trim(),
      pin: editing.pin,
      lat: editing.lat,
      lng: editing.lng,
    };

    setBusy(true);
    try {
      // "Use once" (not saved): hand it to the form without storing it.
      if (selectable && !editing.id && !saveIt) {
        onSelect?.({ id: null, ...payload });
        setEditing(null);
        setBusy(false);
        return;
      }
      let saved;
      if (editing.id) saved = await backend.entities.Address.update(editing.id, payload);
      else saved = await backend.entities.Address.create({ ...payload, is_default: items.length === 0 });
      const rows = await load();
      setEditing(null);
      if (selectable) onSelect?.(rows.find((r) => r.id === saved.id) || saved);
    } catch {
      setError("Could not save the address. Please try again.");
    }
    setBusy(false);
  };

  const remove = async (a) => {
    setBusy(true);
    try {
      await backend.entities.Address.delete(a.id);
      const rows = await load();
      if (a.is_default && rows[0]) await backend.entities.Address.update(rows[0].id, { is_default: true }).then(load);
      if (selectable && selectedId === a.id) onSelect?.(rows[0] || null);
    } catch {
      setError("Could not delete the address.");
    }
    setBusy(false);
  };

  // Shows the new default at once, then saves; goes back to how it was if saving fails.
  const makeDefault = async (a) => {
    const before = items;
    setItems(items.map((o) => ({ ...o, is_default: o.id === a.id })));
    try {
      await Promise.all(before.filter((o) => o.is_default && o.id !== a.id).map((o) => backend.entities.Address.update(o.id, { is_default: false })));
      await backend.entities.Address.update(a.id, { is_default: true });
      load();
    } catch {
      setItems(before);
      setError("Could not change the default address.");
    }
  };

  const openNew = (locate = false) => {
    setError("");
    setNote("");
    setShowPlace(false);
    setEditing({ ...EMPTY, label: items.length ? "Other" : "Home" });
    if (locate) setTimeout(useMyLocation, 0);
  };
  const openEdit = (a) => { setError(""); setNote(""); setShowPlace(false); setEditing({ ...EMPTY, ...a }); };
  const close = () => { setEditing(null); setError(""); };
  useBackClose(!!editing, close);

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-3 text-xs text-muted-foreground">
        <DocSpinner className="h-4 w-4" /> Loading your addresses…
      </div>
    );
  }

  const chosen = selectable ? items.find((a) => a.id === selectedId) : null;
  const full = items.length >= MAX_ADDRESSES;

  return (
    <div className="space-y-2.5">
      {!selectable && (
        <button
          type="button"
          onClick={() => openNew(true)}
          disabled={full}
          className="flex w-full items-center gap-3 rounded-2xl bg-navy px-3.5 py-3 text-left text-white disabled:opacity-60"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold text-navy"><LocateFixed className="h-5 w-5" /></span>
          <span className="flex-1">
            <span className="block text-sm font-bold">Use my current location</span>
            <span className="block text-xs text-white/75">We fill the address for you</span>
          </span>
          <ChevronRight className="h-4 w-4 text-white/70" />
        </button>
      )}

      {items.map((a) => {
        const L = labelOf(a);
        const on = selectable && a.id === selectedId;

        if (selectable && !on) {
          return (
            <button
              key={a.id}
              type="button"
              onClick={() => onSelect?.(a)}
              className="flex w-full items-center gap-3 rounded-2xl border-[1.5px] border-border bg-white px-4 py-3 text-left"
            >
              <span className="h-6 w-6 shrink-0 rounded-full border-2 border-slate-400" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-navy">{a.label}</span>
                <span className="block truncate text-xs text-muted-foreground">{formatAddressLine(a)} · {a.pin}</span>
              </span>
            </button>
          );
        }

        if (selectable && on) {
          return (
            <div key={a.id} className="flex gap-3 rounded-2xl border-2 border-gold bg-[#FFFBF2] p-4 shadow-[0_6px_18px_rgba(245,163,0,.15)]">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold"><Check className="h-3.5 w-3.5 text-navy" strokeWidth={3.2} /></span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  <span className="text-[15px] font-extrabold text-navy">{a.label}</span>
                  {a.is_default && <span className="rounded-full bg-[#FFE7B0] px-2 py-0.5 text-[10px] font-bold text-[#7A4700]">DEFAULT</span>}
                </p>
                <p className="mt-1.5 text-[13px] font-semibold leading-snug text-navy">{a.line}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{[placeLine(a), a.pin].filter(Boolean).join(" · ")}</p>
                <button type="button" onClick={() => openEdit(a)} disabled={busy} className="mt-2.5 text-xs font-bold text-navy underline">
                  Edit this address
                </button>
              </div>
            </div>
          );
        }

        return (
          <div key={a.id} className={`rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(11,31,77,.06),0_6px_18px_rgba(11,31,77,.06)] ${a.is_default ? "border-[1.5px] border-gold" : "border border-border"}`}>
            <div className="flex gap-3">
              <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${L.tile}`}><L.icon className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2">
                  <span className="text-[15px] font-extrabold text-navy">{a.label}</span>
                  {a.is_default && <span className="rounded-full bg-[#FFF4DC] px-2 py-0.5 text-[10px] font-bold text-[#8A5200]">DEFAULT</span>}
                </p>
                <p className="mt-1.5 text-[13px] font-semibold leading-snug text-navy">{a.line}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{placeLine(a)}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-[#EEF2FB] px-2 py-0.5 text-[11px] font-bold text-navy">PIN {a.pin}</span>
                  {a.lat != null && <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">● On map</span>}
                </div>
              </div>
            </div>
            <div className="mt-3.5 flex flex-wrap gap-2 border-t border-dashed border-border pt-3">
              <button type="button" disabled={busy} onClick={() => openEdit(a)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#F1F3F8] px-3 text-xs font-semibold text-navy">
                <Pencil className="h-3.5 w-3.5" /> Edit
              </button>
              {!a.is_default && (
                <button type="button" disabled={busy} onClick={() => makeDefault(a)} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#F1F3F8] px-3 text-xs font-semibold text-navy">
                  <Star className="h-3.5 w-3.5" /> Make default
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => remove(a)} aria-label={`Delete ${a.label} address`} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-red-50 px-3 text-xs font-semibold text-red-700">
                <Trash2 className="h-3.5 w-3.5" /> Delete
              </button>
            </div>
          </div>
        );
      })}

      {selectable && !items.length && (
        <p className="rounded-2xl bg-secondary/60 px-4 py-3 text-xs text-muted-foreground">No saved address yet. Add one once and use it every time.</p>
      )}

      {selectable && !full && (
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={() => openNew(false)} className="flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-slate-400 text-xs font-bold text-navy">
            <Plus className="h-5 w-5" /> Add new address
          </button>
          <button type="button" onClick={() => openNew(true)} className="flex h-[72px] flex-col items-center justify-center gap-1.5 rounded-2xl border-[1.5px] border-dashed border-slate-400 text-xs font-bold text-navy">
            <LocateFixed className="h-5 w-5" /> Current location
          </button>
        </div>
      )}

      {selectable && chosen && (
        <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-700" /> <span>Using <b className="text-navy">{chosen.label}</b>{`, ${chosen.city} ${chosen.pin}`}</span>
        </p>
      )}

      {!selectable && !full && (
        <button type="button" onClick={() => openNew(false)} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gold text-sm font-extrabold text-navy">
          <Plus className="h-4 w-4" strokeWidth={2.6} /> Add new address
        </button>
      )}

      {!editing && error && <p className="text-[11px] font-medium text-red-600">{error}</p>}

      {editing && createPortal(
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-900/55 sm:items-center" onClick={close}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={editing.id ? "Edit address" : "Add new address"}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[92vh] w-full max-w-md space-y-3.5 overflow-y-auto rounded-t-[26px] bg-white px-[18px] pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2.5 text-navy sm:rounded-[26px]"
          >
            <span className="mx-auto block h-[5px] w-11 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-extrabold">{editing.id ? "Edit address" : "Add new address"}</h3>
              <button type="button" onClick={close} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F1F3F8]"><X className="h-4 w-4" /></button>
            </div>

            <button
              type="button"
              onClick={useMyLocation}
              disabled={locating}
              className="flex w-full items-center gap-3 rounded-2xl bg-navy px-3.5 py-3 text-left text-white disabled:opacity-70"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold text-navy">
                {locating ? <DocSpinner className="h-5 w-5" /> : <LocateFixed className="h-5 w-5" />}
              </span>
              <span className="flex-1">
                <span className="block text-sm font-bold">{locating ? "Finding your location…" : "Use my current location"}</span>
                <span className="block text-xs text-white/75">Fastest · fills street, city &amp; PIN</span>
              </span>
            </button>
            {note && <p className="text-[11px] font-medium text-emerald-700">{note}</p>}

            <div className="flex items-center gap-2.5 text-[11px] font-bold tracking-wider text-muted-foreground">
              <span className="h-px flex-1 bg-border" />OR TYPE IT<span className="h-px flex-1 bg-border" />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-bold">Save as</span>
              <div className="flex flex-wrap gap-2">
                {LABELS.map(({ name, icon: I }) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => set("label", name)}
                    className={`inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold ${editing.label === name ? "bg-navy font-bold text-white" : "border-[1.5px] border-slate-200 bg-white text-navy"}`}
                  >
                    <I className="h-4 w-4" /> {name}
                  </button>
                ))}
              </div>
            </div>

            <Field label="House / flat no., street, area" value={editing.line} onChange={(v) => set("line", v)} required autoComplete="street-address" />
            <Field label="Landmark" optional placeholder="e.g. near Clock Tower" value={editing.landmark || ""} onChange={(v) => set("landmark", v)} />
            <Field
              label="PIN code"
              value={editing.pin}
              onChange={onPin}
              inputMode="numeric"
              required
              autoComplete="postal-code"
              mono
              ok={/^\d{6}$/.test(editing.pin || "") && !!editing.city}
            />

            {editing.city && editing.state && !showPlace ? (
              <div className="flex items-center gap-2.5 rounded-2xl bg-[#F1F5FD] px-3.5 py-2.5">
                <div className="min-w-0 flex-1">
                  <span className="block text-[11px] font-bold text-emerald-700">{editing.id ? "CITY & STATE" : editing.lat != null ? "FILLED FROM LOCATION" : "FILLED FROM PIN"}</span>
                  <span className="mt-0.5 block text-[13px] font-bold">{editing.city} · {editing.state}</span>
                  {editing.district && <span className="block text-xs text-muted-foreground">District: {editing.district}</span>}
                </div>
                <button type="button" onClick={() => setShowPlace(true)} className="h-11 px-1 text-xs font-bold underline">Change</button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Field label="City / town" value={editing.city} onChange={(v) => set("city", v)} required />
                <Field label="District" value={editing.district || ""} onChange={(v) => set("district", v)} />
                <div className="col-span-2"><Field label="State" value={editing.state} onChange={(v) => set("state", v)} required /></div>
              </div>
            )}

            {selectable && !editing.id && (
              <label className="flex cursor-pointer items-center justify-between text-[13px] font-semibold">
                Save for next time
                <input type="checkbox" checked={saveIt} onChange={(e) => setSaveIt(e.target.checked)} className="peer sr-only" />
                <span className="relative h-[26px] w-11 rounded-full bg-slate-300 transition peer-checked:bg-navy peer-focus-visible:ring-2 peer-focus-visible:ring-gold after:absolute after:left-[3px] after:top-[3px] after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-[18px] peer-checked:after:bg-gold" />
              </label>
            )}
            {error && <p className="text-xs font-medium text-red-600">{error}</p>}

            <button type="button" onClick={save} disabled={busy} className="h-[52px] w-full rounded-2xl bg-gold text-[15px] font-extrabold text-navy disabled:opacity-60">
              {busy ? "Saving…" : editing.id ? "Save changes" : selectable ? (saveIt ? "Save & use this address" : "Use this address") : "Save address"}
            </button>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function Field({ label, value, onChange, required, optional, inputMode, placeholder, autoComplete, mono, ok }) {
  const id = React.useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-bold text-navy">
        {label}
        {required && <span className="text-[#B26F00]"> *</span>}
        {optional && <span className="font-medium text-muted-foreground"> (optional)</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          value={value}
          inputMode={inputMode}
          placeholder={placeholder}
          autoComplete={autoComplete}
          onChange={(e) => onChange(e.target.value)}
          className={`h-12 w-full rounded-[14px] border-[1.5px] bg-white px-3.5 text-sm text-navy outline-none placeholder:text-slate-400 focus:border-navy focus:border-2 ${ok ? "border-emerald-500" : "border-slate-200"} ${mono ? "font-bold tracking-[.18em]" : ""}`}
        />
        {ok && <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50"><Check className="h-3.5 w-3.5 text-emerald-700" strokeWidth={3.2} /></span>}
      </div>
    </div>
  );
}
