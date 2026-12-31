import React, { useEffect, useState } from "react";
import { Plus, ArrowUp, ArrowDown, Pencil, Trash2, Upload, X, ImageIcon } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { backend } from "@/api/backend";
import { dfConfirm } from "@/lib/dialog";
import useBackClose from "@/lib/useBackClose";
import { liveNow } from "@/lib/banners";
import { SkeletonList, DocSpinner } from "@/components/loaders";

// Home screen promotions. Every active banner (inside its dates) slides on the customer home, in this order.
const BLANK = { title: "", subtitle: "", image_url: "", video_url: "", cta_label: "", cta_link: "", bg_color: "#0A1D4D", active: true, starts_at: null, ends_at: null };
const COLORS = ["#0A1D4D", "#9A5B00", "#0E6B6B", "#6D28D9", "#B42318", "#0F7A4F"];
const toLocal = (d) => (d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : "");
const fromLocal = (v) => (v ? new Date(v).toISOString() : null);
const fmt = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function stateOf(b) {
  if (!b.active) return ["Off", "bg-slate-100 text-slate-600"];
  if (b.starts_at && new Date(b.starts_at) > new Date()) return [`Starts ${fmt(b.starts_at)}`, "bg-sky-50 text-sky-700"];
  if (b.ends_at && new Date(b.ends_at) <= new Date()) return ["Ended", "bg-slate-100 text-slate-600"];
  return [b.ends_at ? `Live · ends ${fmt(b.ends_at)}` : "Live", "bg-emerald-50 text-emerald-700"];
}

function Preview({ b }) {
  return (
    <div className="relative h-[148px] overflow-hidden rounded-2xl p-5 text-white" style={{ backgroundColor: b.bg_color || "#0A1D4D" }}>
      {b.video_url ? <video src={b.video_url} poster={b.image_url || undefined} muted loop playsInline autoPlay preload="metadata" className="absolute inset-0 h-full w-full object-cover" />
        : b.image_url && <img src={b.image_url} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" />}
      {(b.image_url || b.video_url) && (b.title || b.subtitle) && <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/30 to-transparent" />}
      <div className="relative flex h-full flex-col justify-center pr-6">
        {b.title && <p className="font-heading text-lg font-bold leading-snug">{b.title}</p>}
        {b.subtitle && <p className="mt-1 line-clamp-2 text-sm text-white/85">{b.subtitle}</p>}
        {b.cta_label && <span className="mt-3 inline-flex w-fit rounded-lg bg-gold px-3 py-1.5 text-xs font-bold text-navy">{b.cta_label}</span>}
        {!b.title && !b.subtitle && !b.image_url && !b.video_url && <p className="text-sm text-white/70">Your banner preview</p>}
      </div>
    </div>
  );
}

function Field({ label, children, hint }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-navy">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted-foreground">{hint}</span>}
    </label>
  );
}
const inp = "h-12 w-full rounded-[14px] border-[1.5px] border-slate-200 bg-white px-3.5 text-sm text-navy outline-none focus:border-2 focus:border-navy";

export default function AdminBanners() {
  const [rows, setRows] = useState(null);
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");
  useBackClose(!!edit, () => setEdit(null));

  const load = () => backend.entities.Banner.list("display_order", 50).then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);

  const set = (k, v) => setEdit((e) => ({ ...e, [k]: v }));
  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const isVideo = file.type.startsWith("video/");
    if (isVideo) {
      if (!["video/mp4", "video/webm"].includes(file.type)) { setMsg("Use an MP4 or WebM video."); return; }
      if (file.size > 10 * 1024 * 1024) { setMsg("Pick a video under 10 MB. Short clips (5 to 15 seconds) work best."); return; }
    } else if (!file.type.startsWith("image/")) { setMsg("Pick a picture or a video."); return; }
    else if (file.size > 3 * 1024 * 1024) { setMsg("Pick a picture under 3 MB."); return; }
    setUploading(true); setMsg("");
    try {
      if (isVideo) { const { file_url } = await backend.integrations.Core.UploadBannerVideo({ file }); set("video_url", file_url); }
      else { const { file_url } = await backend.integrations.Core.UploadFile({ file }); set("image_url", file_url); }
    } catch (err) { setMsg(/size|exceed/i.test(err?.message || "") ? "That file is too big." : "Upload failed. Try again."); }
    setUploading(false);
  };

  const save = async () => {
    setMsg("");
    if (!edit.title?.trim() && !edit.image_url && !edit.video_url) return setMsg("Add a title, a picture or a video.");
    if (edit.cta_label && !edit.cta_link?.trim()) return setMsg("Add where the button goes, e.g. /print or /services.");
    if (edit.starts_at && edit.ends_at && new Date(edit.ends_at) <= new Date(edit.starts_at)) return setMsg("The end must be after the start.");
    setBusy(true);
    const { id, created_date, updated_date, created_by_id, created_by, ...data } = edit;    
    data.title = data.title?.trim() || "";
    try {
      if (id) await backend.entities.Banner.update(id, data);
      else await backend.entities.Banner.create({ ...data, display_order: (rows?.length ? Math.max(...rows.map((r) => Number(r.display_order) || 0)) : 0) + 1 });
      setEdit(null); await load();
    } catch (e) { setMsg(e.message || "Could not save."); }
    setBusy(false);
  };

  const move = async (i, d) => {
    const a = rows[i], b = rows[i + d];
    if (!a || !b) return;
    const next = rows.slice(); next[i] = b; next[i + d] = a; setRows(next);
    await Promise.all(next.map((r, k) => (Number(r.display_order) !== k + 1 ? backend.entities.Banner.update(r.id, { display_order: k + 1 }) : null)));
    load();
  };
  const toggle = async (b) => { setRows((rs) => rs.map((r) => (r.id === b.id ? { ...r, active: !b.active } : r))); await backend.entities.Banner.update(b.id, { active: !b.active }).catch(() => {}); load(); };
  const remove = async (b) => {
    if (!(await dfConfirm(`Delete "${b.title || "this banner"}"?\nIt disappears from the home screen.`, { ok: "Delete", danger: true }))) return;
    await backend.entities.Banner.delete(b.id).catch(() => {}); load();
  };

  const liveCount = (rows || []).filter((b) => liveNow(b)).length;

  return (
    <AdminLayout
      title="Banners"
      action={<button type="button" onClick={() => { setMsg(""); setEdit({ ...BLANK }); }} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-navy px-4 text-sm font-bold text-white"><Plus className="h-4 w-4" />New banner</button>}
    >
      <p className="-mt-2 mb-4 text-sm text-muted-foreground">
        {liveCount > 1 ? `${liveCount} banners are live. They slide one by one on the home screen, in this order.` : liveCount === 1 ? "1 banner is live on the home screen. Add more to make them slide." : "No banner is live. Customers see the home screen without one."}
      </p>

      {!rows ? <SkeletonList count={3} /> : rows.length === 0 ? (
        <button type="button" onClick={() => setEdit({ ...BLANK })} className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white py-10 text-navy">
          <ImageIcon className="h-8 w-8" /><span className="text-sm font-bold">Add your first banner</span>
        </button>
      ) : (
        <div className="space-y-3">
          {rows.map((b, i) => {
            const [label, cls] = stateOf(b);
            return (
              <div key={b.id} className={`rounded-2xl border border-border bg-white p-3 shadow-card ${b.active ? "" : "opacity-70"}`}>
                <Preview b={b} />
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${cls}`}>{label}</span>
                  <span className="text-xs text-muted-foreground">#{i + 1}</span>
                  <div className="ml-auto flex items-center gap-1.5">
                    <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F1F3F8] text-navy disabled:opacity-30"><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" aria-label="Move down" disabled={i === rows.length - 1} onClick={() => move(i, 1)} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F1F3F8] text-navy disabled:opacity-30"><ArrowDown className="h-4 w-4" /></button>
                    <label className="flex h-9 cursor-pointer items-center gap-2 rounded-full bg-[#F1F3F8] px-3 text-xs font-semibold text-navy">
                      <input type="checkbox" checked={!!b.active} onChange={() => toggle(b)} className="h-4 w-4 accent-[#0A1D4D]" /> Show
                    </label>
                    <button type="button" aria-label="Edit" onClick={() => { setMsg(""); setEdit({ ...b }); }} className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F1F3F8] text-navy"><Pencil className="h-4 w-4" /></button>
                    <button type="button" aria-label="Delete" onClick={() => remove(b)} className="flex h-9 w-9 items-center justify-center rounded-full bg-red-50 text-red-700"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {edit && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 sm:items-center" onClick={() => setEdit(null)}>
          <div role="dialog" aria-modal="true" aria-label={edit.id ? "Edit banner" : "New banner"} onClick={(e) => e.stopPropagation()} className="max-h-[92vh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-[26px] bg-white px-[18px] pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-2.5 sm:rounded-[26px]">
            <span className="mx-auto block h-[5px] w-11 rounded-full bg-slate-200 sm:hidden" />
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-extrabold text-navy">{edit.id ? "Edit banner" : "New banner"}</h2>
              <button type="button" onClick={() => setEdit(null)} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F1F3F8] text-navy"><X className="h-4 w-4" /></button>
            </div>
            <Preview b={edit} />
            <div className="flex flex-wrap gap-2">
              <label className="flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-[1.5px] border-dashed border-slate-400 text-sm font-bold text-navy">
                {uploading ? <DocSpinner className="h-4 w-4" /> : <Upload className="h-4 w-4" />}{edit.image_url || edit.video_url ? "Change picture or video" : "Add picture or video"}
                <input type="file" accept="image/*,video/mp4,video/webm" className="hidden" onChange={onFile} disabled={uploading} />
              </label>
              {edit.video_url && <button type="button" onClick={() => set("video_url", "")} className="h-11 rounded-xl bg-[#F1F3F8] px-4 text-sm font-semibold text-navy">Remove video</button>}
              {edit.image_url && <button type="button" onClick={() => set("image_url", "")} className="h-11 rounded-xl bg-[#F1F3F8] px-4 text-sm font-semibold text-navy">{edit.video_url ? "Remove cover" : "Remove"}</button>}
            </div>
            <p className="-mt-2 text-[11px] text-muted-foreground">Picture: 1200 × 450 px (wide), under 3 MB. Video: MP4, 5 to 15 seconds, under 10 MB; it plays silently on a loop. With a video, a picture is used as its cover while it loads.</p>
            <Field label="Title"><input className={inp} value={edit.title || ""} maxLength={60} onChange={(e) => set("title", e.target.value)} placeholder="e.g. 20% off colour prints" /></Field>
            <Field label="Line under the title"><input className={inp} value={edit.subtitle || ""} maxLength={110} onChange={(e) => set("subtitle", e.target.value)} placeholder="e.g. At any DocuFast shop till Sunday" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Button text"><input className={inp} value={edit.cta_label || ""} maxLength={24} onChange={(e) => set("cta_label", e.target.value)} placeholder="Print now" /></Field>
              <Field label="Button opens"><input className={inp} value={edit.cta_link || ""} onChange={(e) => set("cta_link", e.target.value)} placeholder="/print" /></Field>
            </div>
            <Field label="Colour (when there's no picture)">
              <div className="flex gap-2">
                {COLORS.map((c) => (
                  <button key={c} type="button" aria-label={`Colour ${c}`} onClick={() => set("bg_color", c)} className={`h-9 w-9 rounded-full ring-offset-2 ${edit.bg_color === c ? "ring-2 ring-navy" : ""}`} style={{ backgroundColor: c }} />
                ))}
              </div>
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Starts" hint="Empty = now"><input type="datetime-local" className={inp} value={toLocal(edit.starts_at)} onChange={(e) => set("starts_at", fromLocal(e.target.value))} /></Field>
              <Field label="Ends" hint="Empty = keeps showing"><input type="datetime-local" className={inp} value={toLocal(edit.ends_at)} onChange={(e) => set("ends_at", fromLocal(e.target.value))} /></Field>
            </div>
            <label className="flex items-center justify-between text-sm font-semibold text-navy">
              Show on the home screen
              <input type="checkbox" checked={!!edit.active} onChange={(e) => set("active", e.target.checked)} className="h-5 w-5 accent-[#0A1D4D]" />
            </label>
            {msg && <p className="text-xs font-medium text-red-600">{msg}</p>}
            <button type="button" disabled={busy || uploading} onClick={save} className="h-[52px] w-full rounded-2xl bg-gold text-[15px] font-extrabold text-navy disabled:opacity-60">{busy ? "Saving…" : edit.id ? "Save changes" : "Add banner"}</button>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
