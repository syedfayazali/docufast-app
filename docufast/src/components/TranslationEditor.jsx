import React, { useEffect, useRef, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Settings2, Eye, Stamp, Save, Crop, Ban } from "lucide-react";
import { backend } from "@/api/backend";
import { pushNotify } from "@/lib/push";
import { dfConfirm } from "@/lib/dialog";
import { DocSpinner, InlineLoader } from "@/components/loaders";
import DocumentLink from "@/components/DocumentLink";
import { FIELDS, VERIFY_HOST, hijriToGregorian, lookup, problems, statement, validSaudiId, westernDigits } from "@/lib/translation";
import { inkOnly, loadImage, makeTranslationPdf } from "@/lib/translationPdf";

const field = "w-full rounded-xl border border-border bg-white px-3 py-2 text-sm outline-none focus:border-gold";
const btn = "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-xs font-semibold disabled:opacity-50";
const Core = backend.integrations.Core;
const verifyUrl = (code) => `${/\.docufastindia\.com$/.test(window.location.hostname) ? VERIFY_HOST : window.location.origin}/verify/${code}`;
const asFile = (dataUrl, name) => fetch(dataUrl).then((r) => r.blob()).then((b) => new File([b], name, { type: b.type }));
const toDataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });

/** Admin: type the translation of an order, preview it, then sign and issue it. */
export default function TranslationEditor({ application, onStatus }) {
  const [row, setRow] = useState(null);
  const [data, setData] = useState({});
  const [me, setMe] = useState(null);            // my name + signature
  const [settings, setSettings] = useState(null); // letterhead + stamp
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [checked, setChecked] = useState(false);
  const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const qr = useRef(null);

  const load = async () => {
    const user = await backend.auth.me();
    const [rows, mine, st] = await Promise.all([
      backend.entities.Translation.filter({ application_id: application.id }, "-created_date", 20),
      backend.entities.TranslationChecker.filter({ id: user.id }),
      backend.entities.TranslationSettings.filter({ id: "main" }),
    ]);
    const live = rows.find((r) => r.status !== "cancelled") || null;
    setRow(live); setData(live?.data || rows[0]?.data || {}); setMe(mine[0] || null); setSettings(st[0] || null);
    setSetup(!mine[0] || !st[0]?.letterhead_path || !st[0]?.stamp_path);
    setDirty(false); setChecked(false); setReady(true);
  };
  useEffect(() => { load().catch((e) => { setErr(e.message); setReady(true); }); /* eslint-disable-next-line */ }, [application.id]);

  const set = (k, v) => { setData((d) => ({ ...d, [k]: v })); setDirty(true); setChecked(false); setMsg(""); };
  const setArabic = (f, v) => {
    const en = lookup(v);
    setData((d) => ({ ...d, [`${f.key}_ar`]: v, ...(en && (!d[f.key] || d[f.key] === lookup(d[`${f.key}_ar`])) ? { [f.key]: en } : {}) }));
    setDirty(true); setChecked(false); setMsg("");
  };
  const run = (name, fn) => async () => {
    setErr(""); setMsg(""); setBusy(name);
    try { await fn(); } catch (e) { setErr(e.message || "Something went wrong. Please try again."); } finally { setBusy(""); }
  };

  const save = async () => {
    const tidy = Object.fromEntries(Object.entries(data).map(([k, v]) => [k, typeof v === "string" && k !== "photo" ? v.trim() : v]));
    const saved = row ? await backend.entities.Translation.update(row.id, { data: tidy })
      : await backend.entities.Translation.create({ application_id: application.id, data: tidy });
    setRow(saved); setData(saved.data); setDirty(false);
    await new Promise((r) => setTimeout(r, 60));   // lets the QR code below draw with the new number
    return saved;
  };
  const build = async (t, sample) => {
    if (!settings?.letterhead_path || !settings?.stamp_path || !me) throw new Error("Finish the one-time setup first.");
    const letterhead = new Uint8Array(await (await Core.DownloadPrivateFile({ file_uri: settings.letterhead_path })).arrayBuffer());
    const stamp = sample ? null : await toDataUrl(await Core.DownloadPrivateFile({ file_uri: settings.stamp_path }));
    return makeTranslationPdf({ translation: t, checker: me, letterhead, stamp, sample, qr: qr.current?.querySelector("canvas")?.toDataURL("image/png") });
  };

  const preview = async () => {
    const tab = window.open("", "_blank");
    try {
      const t = await save();
      const url = URL.createObjectURL(new Blob([await build(t, true)], { type: "application/pdf" }));
      if (tab) tab.location.href = url; else window.location.href = url;
    } catch (e) { if (tab) tab.close(); throw e; }
  };
  const issue = async () => {
    const bad = problems(data);
    if (bad.length) throw new Error(bad.join(" "));
    if (!(await dfConfirm(`Sign and issue as ${me.name}?\nYour signature and the DocuFast stamp go on the PDF, and the customer can open it. It cannot be edited after this.`, { ok: "Sign and issue" }))) return;
    const t = await save();
    const pdf = await build(t, false);
    const up = await Core.UploadTranslationFile({ folder: `translations/${t.id}`, file: new File([pdf], `${t.doc_no}.pdf`, { type: "application/pdf" }) });
    const done = await backend.translations.issue(t.id, up.file_uri);
    setRow(done); setMsg(`${done.doc_no} is issued.`);
    if (application.status !== "Completed") onStatus?.(await backend.entities.Application.update(application.id, { status: "Completed" }));
    pushNotify("translation", done.id);
  };
  const cancelIt = async () => {
    if (!(await dfConfirm(`Cancel ${row.doc_no}?\nIts QR code will say "Cancelled" and the customer can no longer open it. You can then make a corrected one.`, { ok: "Cancel translation", cancel: "Keep it", danger: true }))) return;
    await backend.translations.cancel(row.id);
    await load(); setMsg("Cancelled. Correct the details below and issue it again.");
  };

  if (!ready) return <div className="rounded-2xl border border-border bg-white p-4 shadow-card"><InlineLoader /></div>;
  const issued = row?.status === "issued";
  const files = Object.entries(application.form_data?._doc_paths || {});
  const bad = problems(data);

  return (
    <section className="rounded-2xl border border-border bg-white p-4 shadow-card" aria-label="Translation">
      <div className="flex items-center justify-between gap-2">
        <div><h2 className="text-sm font-bold text-navy">Translation</h2>{row && <p className="font-mono text-[11px] text-muted-foreground">{row.doc_no} · {issued ? "issued" : "draft"}</p>}</div>
        <button type="button" onClick={() => setSetup(!setup)} className={`${btn} border border-border text-navy`}><Settings2 className="h-4 w-4" /> Setup</button>
      </div>
      {row && <div ref={qr} className="hidden"><QRCodeCanvas value={verifyUrl(row.code)} size={480} level="M" marginSize={1} /></div>}
      {setup && <Setup me={me} settings={settings} onSaved={(m, s) => { setMe(m); setSettings(s); setChecked(false); if (m && s?.letterhead_path && s?.stamp_path) setSetup(false); }} />}

      {issued ? (
        <div className="mt-3 space-y-3">
          <p className="rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Checked and signed by {row.checker_name}. The customer can open it in the app, or by sending <b>translation</b> to the WhatsApp or Instagram bot.</p>
          <div className="flex flex-wrap items-center gap-2">
            <DocumentLink path={row.file_path} label="Open PDF" />
            <a href={`/verify/${row.code}`} target="_blank" rel="noreferrer" className="text-[11px] font-semibold text-navy underline">Open QR page</a>
            <span className="flex-1" />
            <button type="button" onClick={run("cancel", cancelIt)} disabled={!!busy} className={`${btn} text-red-700`}><Ban className="h-4 w-4" /> Cancel and correct</button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-4">
          <CardPicture files={files} value={data.photo} onChange={(v) => set("photo", v)} />
          <div className="grid gap-3 sm:grid-cols-2">
            {[0, 1].map((c) => (
              <div key={c} className="space-y-3">
                {FIELDS.filter((f) => f.col === c).map((f) => <FieldInput key={f.key} f={f} data={data} set={set} setArabic={setArabic} />)}
              </div>
            ))}
          </div>

          {bad.length > 0 && <ul className="list-disc space-y-0.5 rounded-xl bg-amber-50 py-2 pl-7 pr-3 text-xs text-amber-900">{bad.map((b) => <li key={b}>{b}</li>)}</ul>}
          <label className="flex cursor-pointer items-start gap-2 rounded-xl bg-secondary/60 p-3 text-xs text-foreground">
            <input type="checkbox" checked={checked} disabled={!me || bad.length > 0} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--gold))]" />
            <span>I compared every name, number and date with the customer&apos;s document myself{me?.reads_arabic ? ", and I checked the English against the Arabic" : ""}.{me && <b className="block pt-1">The PDF will show: Checked by {me.name}</b>}</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={run("save", async () => { await save(); setMsg("Draft saved."); })} disabled={!!busy || !dirty} className={`${btn} border border-border text-navy`}>{busy === "save" ? <DocSpinner className="h-4 w-4" /> : <Save className="h-4 w-4" />} {dirty ? "Save draft" : "Saved"}</button>
            <button type="button" onClick={run("preview", preview)} disabled={!!busy || !me} className={`${btn} border border-border text-navy`}>{busy === "preview" ? <DocSpinner className="h-4 w-4" /> : <Eye className="h-4 w-4" />} Preview PDF</button>
          </div>
          <button type="button" onClick={run("issue", issue)} disabled={!!busy || !checked} className={`${btn} w-full bg-gold py-3 text-sm font-bold text-navy`}>{busy === "issue" ? <DocSpinner className="h-4 w-4" /> : <Stamp className="h-4 w-4" />} Sign, stamp and issue</button>
        </div>
      )}
      {err && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{err}</p>}
      {msg && <p role="status" className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{msg}</p>}
    </section>
  );
}

function FieldInput({ f, data, set, setArabic }) {
  const v = data[f.key] || "";
  let note = f.hint;
  if (f.key === "id_number" && v) note = validSaudiId(v) ? "Check digit is correct" : "Check digit does not match";
  if (f.kind === "hijri" && v) note = hijriToGregorian(v) ? `= ${hijriToGregorian(v)}` : "Not a real Hijri date";
  const id = `tr-${f.key}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-foreground">{f.en}{f.required && <span className="text-gold">*</span>} {f.ar && <span lang="ar" className="font-normal text-muted-foreground">{f.ar}</span>}</label>
      {f.kind === "both" && <input className={`${field} mb-1.5`} dir="rtl" lang="ar" aria-label={`${f.en} in Arabic`} placeholder="بالعربي" value={data[`${f.key}_ar`] || ""} onChange={(e) => setArabic(f, e.target.value)} />}
      <input id={id} className={field} dir={f.kind === "ar" ? "rtl" : "ltr"} lang={f.kind === "ar" ? "ar" : "en"} placeholder={f.kind === "both" ? "English" : ""} inputMode={f.kind === "number" ? "numeric" : undefined} maxLength={200}
        value={v} onChange={(e) => set(f.key, f.kind === "ar" ? e.target.value : westernDigits(e.target.value))} />
      {note && <p className="mt-0.5 text-[11px] text-muted-foreground">{note}</p>}
    </div>
  );
}

/** Pick one of the customer's pictures (or another file) and drag a box around the card. */
function CardPicture({ files, value, onChange }) {
  const [src, setSrc] = useState("");
  const [box, setBox] = useState(null);
  const [err, setErr] = useState("");
  const img = useRef(null), start = useRef(null);
  const images = files.filter(([, p]) => /\.(jpe?g|png|webp)$/i.test(p));
  const open = async (get) => { setErr(""); setBox(null); try { const url = await get(); await loadImage(url); setSrc(url); } catch (e) { setErr(e.message || "That picture could not be opened."); } };
  const at = (e) => { const r = img.current.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const down = (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); start.current = at(e); setBox(null); };
  const move = (e) => { if (!start.current) return; const [x0, y0] = start.current, [x, y] = at(e); setBox({ x: Math.min(x0, x), y: Math.min(y0, y), w: Math.abs(x - x0), h: Math.abs(y - y0) }); };
  const use = () => {
    const i = img.current, b = box && box.w > 0.05 && box.h > 0.05 ? box : { x: 0, y: 0, w: 1, h: 1 };
    const w = i.naturalWidth * b.w, h = i.naturalHeight * b.h, k = Math.min(1, 1000 / Math.max(w, h));
    const c = document.createElement("canvas"); c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext("2d").drawImage(i, i.naturalWidth * b.x, i.naturalHeight * b.y, w, h, 0, 0, c.width, c.height);
    onChange(c.toDataURL("image/jpeg", 0.88)); setSrc("");
  };
  return (
    <div className="rounded-xl border border-border p-3">
      <p className="text-xs font-semibold text-foreground">Front of the card<span className="text-gold">*</span></p>
      {src ? (
        <>
          <p className="mt-1 text-[11px] text-muted-foreground">Drag a box around the card.</p>
          <div className="relative mt-2 touch-none select-none" onPointerDown={down} onPointerMove={move} onPointerUp={() => { start.current = null; }}>
            <img ref={img} src={src} alt="Customer's document" draggable={false} className="block w-full rounded-lg" />
            {box && <span className="pointer-events-none absolute border-2 border-gold bg-gold/20" style={{ left: `${box.x * 100}%`, top: `${box.y * 100}%`, width: `${box.w * 100}%`, height: `${box.h * 100}%` }} />}
          </div>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => setSrc("")} className={`${btn} flex-1 border border-border text-navy`}>Back</button>
            <button type="button" onClick={use} className={`${btn} flex-1 bg-navy text-white`}><Crop className="h-4 w-4" /> {box ? "Use this part" : "Use whole picture"}</button>
          </div>
        </>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {value && <img src={value} alt="Front of the card" className="h-20 rounded-lg border border-border" />}
          {images.map(([label, path]) => <button key={path} type="button" onClick={() => open(async () => URL.createObjectURL(await Core.DownloadPrivateFile({ file_uri: path })))} className={`${btn} border border-border text-left text-navy`}>{label}</button>)}
          <label className={`${btn} cursor-pointer border border-dashed border-border text-navy`}>Other picture
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) open(async () => URL.createObjectURL(f)); }} />
          </label>
        </div>
      )}
      {err && <p className="mt-2 text-xs text-red-700">{err}</p>}
    </div>
  );
}

/** One-time setup: letterhead and stamp (shared), and my own name and signature. */
function Setup({ me, settings, onSaved }) {
  const [name, setName] = useState(me?.name || "");
  const [arabic, setArabic] = useState(!!me?.reads_arabic);
  const [sign, setSign] = useState(me?.signature || "");
  const [head, setHead] = useState(null);
  const [stamp, setStamp] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const save = async () => {
    setErr("");
    if (name.trim().length < 3) return setErr("Write your full name.");
    if (!sign) return setErr("Draw your signature.");
    if (!head && !settings?.letterhead_path) return setErr("Choose the letterhead PDF.");
    if (!stamp && !settings?.stamp_path) return setErr("Choose the stamp picture.");
    setBusy(true);
    try {
      const patch = {};
      if (head) patch.letterhead_path = (await Core.UploadTranslationFile({ folder: "translation-assets", file: head })).file_uri;
      if (stamp) patch.stamp_path = (await Core.UploadTranslationFile({ folder: "translation-assets", file: await asFile(stamp, "stamp.png") })).file_uri;
      const s = Object.keys(patch).length ? await backend.entities.TranslationSettings.update("main", patch) : settings;
      const mine = { name: name.trim(), reads_arabic: arabic, signature: sign };
      const m = me ? await backend.entities.TranslationChecker.update(me.id, mine) : await backend.entities.TranslationChecker.create(mine);
      onSaved(m, s);
    } catch (e) { setErr(e.message || "Could not save."); } finally { setBusy(false); }
  };
  const pickHead = async (f) => {
    setErr(""); if (!f) return;
    if (f.type !== "application/pdf" || f.size > 5 * 1024 * 1024) return setErr("The letterhead must be a PDF smaller than 5 MB.");
    setHead(f);
  };
  return (
    <div className="mt-3 space-y-3 rounded-xl border border-border bg-secondary/40 p-3">
      <p className="text-xs text-muted-foreground">The letterhead, stamp and signature are kept in private storage. Only admins can open them.</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className={`${btn} cursor-pointer border border-dashed border-border bg-white text-navy`}><span className="min-w-0 break-all">{head ? head.name : settings?.letterhead_path ? "Letterhead saved. Change it" : "Choose letterhead (PDF)"}</span>
          <input type="file" accept="application/pdf" className="hidden" onChange={(e) => { pickHead(e.target.files[0]); e.target.value = ""; }} /></label>
        <label className={`${btn} cursor-pointer border border-dashed border-border bg-white text-navy`}>{stamp && <img src={stamp} alt="Stamp" className="h-10" />}{stamp ? "Change stamp" : settings?.stamp_path ? "Stamp saved. Change it" : "Choose stamp (photo)"}
          <input type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => { const f = e.target.files[0]; e.target.value = ""; if (f) inkOnly(f).then(setStamp).catch((x) => setErr(x.message)); }} /></label>
      </div>
      <div>
        <label htmlFor="tr-me" className="mb-1 block text-xs font-semibold text-foreground">Your name (printed after &quot;Checked by&quot;)</label>
        <input id="tr-me" className={field} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <SignaturePad value={sign} onChange={setSign} />
      <label className="flex items-start gap-2 text-xs text-foreground">
        <input type="checkbox" checked={arabic} onChange={(e) => setArabic(e.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-[hsl(var(--gold))]" />
        <span>I can read Arabic. Leave this off if you cannot.<span className="mt-0.5 block text-muted-foreground">The PDF will say: &quot;{statement(arabic).split(". ")[1]}.&quot;</span></span>
      </label>
      {err && <p role="alert" className="rounded-lg bg-red-50 px-2.5 py-1.5 text-xs text-red-700">{err}</p>}
      <button type="button" onClick={save} disabled={busy} className={`${btn} w-full bg-navy text-white`}>{busy ? <DocSpinner className="h-4 w-4" /> : <Save className="h-4 w-4" />} Save setup</button>
    </div>
  );
}

function SignaturePad({ value, onChange }) {
  const ref = useRef(null), last = useRef(null);
  const [edit, setEdit] = useState(!value);
  const at = (e) => { const c = ref.current, r = c.getBoundingClientRect(); return [(e.clientX - r.left) * c.width / r.width, (e.clientY - r.top) * c.height / r.height]; };
  const down = (e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); last.current = at(e); };
  const move = (e) => {
    if (!last.current) return;
    const x = ref.current.getContext("2d"), p = at(e);
    x.strokeStyle = "#1a2f8a"; x.lineWidth = 6; x.lineCap = "round"; x.lineJoin = "round";
    x.beginPath(); x.moveTo(...last.current); x.lineTo(...p); x.stroke(); last.current = p;
  };
  const up = () => { if (last.current) { last.current = null; onChange(ref.current.toDataURL("image/png")); } };
  const clear = () => { if (ref.current) ref.current.getContext("2d").clearRect(0, 0, 720, 240); onChange(""); setEdit(true); };
  return (
    <div>
      <div className="mb-1 flex items-center justify-between"><p className="text-xs font-semibold text-foreground">Your signature</p><button type="button" onClick={clear} className="text-xs font-semibold text-gold">{edit ? "Clear" : "Draw again"}</button></div>
      {edit ? <canvas ref={ref} width={720} height={240} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} aria-label="Draw your signature here" className="block w-full touch-none rounded-xl border border-border bg-white keep-light" />
        : <img src={value} alt="Your signature" className="h-20 rounded-xl border border-border bg-white keep-light" />}
    </div>
  );
}
