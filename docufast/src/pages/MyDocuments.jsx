import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, Image as ImageIcon, Plus, Eye, Download, Share2, Printer, Trash2, Search, X, Check, FolderOpen, Pencil, Camera, ArrowUpToLine, ArrowDownToLine } from "lucide-react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { SkeletonList, DocSpinner } from "@/components/loaders";
import { useToast } from "@/components/ui/use-toast";
import { backend } from "@/api/backend";
import { dfConfirm } from "@/lib/dialog";
import useBackClose from "@/lib/useBackClose";
import { cn } from "@/lib/utils";
import DocViewer from "@/components/DocViewer";
import Wallet, { moveInWallet } from "@/components/DocWallet";
import { t } from "@/lib/i18n";
import {
  DOC_TITLES, addMyDocument, listMyDocuments, printDocuments, removeMyDocument, saveDocument, shareDocuments,
} from "@/lib/myDocuments";

const isImage = (d) => /^image\//.test(d.mime || "") || /\.(jpe?g|png)$/i.test(d.file_name || d.file_path);
const fmtDate = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const fmtSize = (n) => (!n ? "" : n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** The customer's documents: kept private, ready to view, save, share, print or reuse in a new application. */
export default function MyDocuments() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [docs, setDocs] = useState(null);
  const [refs, setRefs] = useState({});
  const [q, setQ] = useState("");
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState("");
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(null);
  const [walletV, setWalletV] = useState(0);   // bumped when the More menu moves a card

  const load = () => listMyDocuments().then(setDocs).catch(() => setDocs([]));
  useEffect(() => {
    load();
    backend.entities.Application.list("-created_date", 300)
      .then((rows) => setRefs(Object.fromEntries(rows.map((a) => [a.id, a.reference]))))
      .catch(() => {});
  }, []);

  const shown = useMemo(() => (docs || []).filter((d) => !q || [d.title, d.file_name, refs[d.application_id]].filter(Boolean).join(" ").toLowerCase().includes(q.toLowerCase())), [docs, q, refs]);
  const chosen = (docs || []).filter((d) => picked.includes(d.id));

  const run = async (key, fn, okMsg) => {
    setBusy(key);
    try {
      const r = await fn();
      if (r === "saved-instead") toast({ title: "Saved to your phone", description: "Sharing isn't available here yet, so we saved a copy. Send it from your Downloads." });
      else if (r === "opened") toast({ title: "Opening the file", description: "It opens in Chrome. Tap Download to keep it on your phone." });
      else if (okMsg && r !== "cancelled") toast({ title: okMsg });
    } catch (e) {
      toast({ title: "That didn't work", description: e.message || "Please try again.", variant: "destructive" });
    } finally {
      setBusy("");
    }
  };
  const [viewing, setViewing] = useState(null);
  const [menuFor, setMenuFor] = useState(null);
  const view = (d) => setViewing(Math.max(0, shown.findIndex((x) => x.id === d.id)));
  const remove = async (d) => {
    if (d.source !== "upload") return;
    if (!(await dfConfirm(`Delete "${d.title}"?\nThis can't be undone.`, { ok: "Delete", danger: true }))) return;
    // Gone from the list at once; put back if the delete fails.
    setDocs((all) => all.filter((x) => x.id !== d.id));
    run(`d${d.id}`, async () => {
      try { await removeMyDocument(d); } catch (e) { setDocs((all) => (all.some((x) => x.id === d.id) ? all : [d, ...all])); throw e; }
    }, "Deleted");
  };
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const endSelect = () => { setSelecting(false); setPicked([]); };

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header back={false} title={t("My Documents")} subtitle={t("Private to you · use them in any service")} />
      <main className="mx-auto max-w-3xl px-4 pb-40 pt-4">
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setAdding(true)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-gold px-4 text-sm font-bold text-navy shadow-card">
            <Plus className="h-4 w-4" /> Add document
          </button>
          {docs?.length > 1 && (
            <button type="button" onClick={() => (selecting ? endSelect() : setSelecting(true))} className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-border bg-white px-4 text-sm font-semibold text-navy shadow-card">
              {selecting ? <><X className="h-4 w-4" /> Cancel</> : <><Check className="h-4 w-4" /> Select</>}
            </button>
          )}
        </div>

        {docs?.length > 5 && (
          <label className="mt-3 flex items-center gap-2 rounded-xl border border-border bg-white px-3 py-2.5 shadow-card">
            <Search className="h-4 w-4 text-muted-foreground" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your documents" className="w-full bg-transparent text-sm outline-none" />
          </label>
        )}

        <div className="mt-4 space-y-2.5">
          {!docs ? <SkeletonList count={3} /> : docs.length === 0 ? (
            <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-white px-6 py-10 text-center">
              <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-navy"><FolderOpen className="h-7 w-7" /></span>
              <p className="text-sm font-bold text-navy">No documents yet</p>
              <p className="mt-1 max-w-xs text-xs text-muted-foreground">Add your Aadhaar, PAN, photo and more once. When you apply for a service, pick them from here instead of uploading again.</p>
            </div>
          ) : shown.length === 0 ? (
            <p className="rounded-2xl bg-white p-4 text-center text-sm text-muted-foreground">No documents match “{q}”.</p>
          ) : !selecting ? (
            <Wallet docs={shown} refs={refs} busy={busy} onView={view}
              onSave={(d) => run(`s${d.id}`, () => saveDocument(d), "Saved")}
              onShare={(d) => run(`h${d.id}`, () => shareDocuments([d]))}
              onPrint={(d) => run(`p${d.id}`, () => printDocuments([d], navigate))}
              onMore={setMenuFor} version={walletV} />
          ) : shown.map((d) => {
            const Icon = isImage(d) ? ImageIcon : FileText;
            const on = picked.includes(d.id);
            return (
              <article key={d.id} className={cn("rounded-2xl border bg-white p-3.5 shadow-card", on ? "border-gold ring-2 ring-gold/40" : "border-border")}>
                <button type="button" onClick={() => (selecting ? toggle(d.id) : view(d))} className="flex w-full items-center gap-3 text-left">
                  {selecting && (
                    <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2", on ? "border-gold bg-gold text-navy" : "border-border")}>{on && <Check className="h-3.5 w-3.5" />}</span>
                  )}
                  <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", isImage(d) ? "bg-sky-50 text-sky-700" : "bg-red-50 text-red-600")}><Icon className="h-5 w-5" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-bold text-navy">{d.title}</span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {[isImage(d) ? "Photo" : "PDF", fmtSize(d.size), fmtDate(d.created_at)].filter(Boolean).join(" · ")}
                    </span>
                    {d.source === "issued" && <span className="mt-0.5 inline-block rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Issued by DocuFast</span>}
                  </span>
                  {!selecting && busy === `v${d.id}` && <DocSpinner className="h-4 w-4" />}
                </button>
                {!selecting && (
                  <div className="mt-3 grid grid-cols-4 gap-1.5 border-t border-border pt-2.5">
                    <Action icon={Eye} label="View" busy={busy === `v${d.id}`} onClick={() => view(d)} />
                    <Action icon={Download} label="Save" busy={busy === `s${d.id}`} onClick={() => run(`s${d.id}`, () => saveDocument(d), "Saved")} />
                    <Action icon={Share2} label="Share" busy={busy === `h${d.id}`} onClick={() => run(`h${d.id}`, () => shareDocuments([d]))} />
                    <Action icon={Printer} label="Print" busy={busy === `p${d.id}`} onClick={() => run(`p${d.id}`, () => printDocuments([d], navigate))} />
                  </div>
                )}
                {!selecting && d.source === "upload" && (
                  <div className="mt-1.5 flex justify-end gap-3">
                    <button type="button" onClick={() => setRenaming(d)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground"><Pencil className="h-3 w-3" /> Rename</button>
                    {d.source === "upload" && <button type="button" onClick={() => remove(d)} className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-500"><Trash2 className="h-3 w-3" /> Delete</button>}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </main>

      {selecting && (
        <div className="fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-30 rounded-2xl border border-border bg-white px-4 py-3 shadow-[0_-8px_24px_rgba(10,46,110,0.08)]">
          <div className="mx-auto flex max-w-3xl items-center gap-2">
            <span className="flex-1 text-sm font-semibold text-navy">{picked.length ? `${picked.length} selected` : "Tap documents to select"}</span>
            <button type="button" disabled={!picked.length || !!busy} onClick={() => run("hs", () => shareDocuments(chosen))} className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border px-3 text-sm font-semibold text-navy disabled:opacity-50"><Share2 className="h-4 w-4" /> Share</button>
            <button type="button" disabled={!picked.length || !!busy} onClick={() => run("ps", () => printDocuments(chosen, navigate))} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-navy px-3 text-sm font-bold text-white disabled:opacity-50">{busy === "ps" ? <DocSpinner className="h-4 w-4" /> : <Printer className="h-4 w-4" />} Print</button>
          </div>
        </div>
      )}

      {viewing !== null && (
        <DocViewer docs={shown} start={viewing} onClose={() => setViewing(null)}
          onSave={(d) => run(`s${d.id}`, () => saveDocument(d), "Saved")}
          onShare={(d) => run(`h${d.id}`, () => shareDocuments([d]))}
          onPrint={(d) => { setViewing(null); run(`p${d.id}`, () => printDocuments([d], navigate)); }} />
      )}
      {menuFor && (
        <Sheet title={menuFor.title} onClose={() => setMenuFor(null)}>
          <div className="space-y-1">
            <button type="button" onClick={() => { const d = menuFor; setMenuFor(null); view(d); }} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-sm font-semibold text-navy hover:bg-secondary"><Eye className="h-5 w-5" /> Open</button>
            {docs?.length > 1 && <>
              <button type="button" onClick={() => { moveInWallet(docs, menuFor.id, "front"); setMenuFor(null); setWalletV((v) => v + 1); }} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-sm font-semibold text-navy hover:bg-secondary"><ArrowUpToLine className="h-5 w-5" /> Move to the front</button>
              <button type="button" onClick={() => { moveInWallet(docs, menuFor.id, "back"); setMenuFor(null); setWalletV((v) => v + 1); }} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-sm font-semibold text-navy hover:bg-secondary"><ArrowDownToLine className="h-5 w-5" /> Move to the back</button>
            </>}
            {menuFor.source === "upload" && <button type="button" onClick={() => { const d = menuFor; setMenuFor(null); setRenaming(d); }} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-sm font-semibold text-navy hover:bg-secondary"><Pencil className="h-5 w-5" /> Rename</button>}
            {menuFor.source === "upload" ? <button type="button" onClick={() => { const d = menuFor; setMenuFor(null); remove(d); }} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-sm font-semibold text-red-600 hover:bg-red-50"><Trash2 className="h-5 w-5" /> Delete</button>
              : <p className="px-2 py-2 text-xs text-muted-foreground">Issued by DocuFast. It stays in your account.</p>}
          </div>
        </Sheet>
      )}
      {adding && <AddSheet onClose={() => setAdding(false)} onSaved={(d) => { setAdding(false); setDocs((all) => [d, ...(all || [])]); toast({ title: "Saved to My Documents" }); }} />}
      {renaming && <RenameSheet doc={renaming} onClose={() => setRenaming(null)} onSaved={(d) => { setRenaming(null); setDocs((all) => all.map((x) => (x.id === d.id ? d : x))); }} />}
      <BottomNav />
    </div>
  );
}

function Action({ icon: Icon, label, onClick, busy }) {
  return (
    <button type="button" onClick={onClick} disabled={busy} className="flex flex-col items-center gap-1 rounded-xl py-1.5 text-[11px] font-semibold text-navy hover:bg-secondary disabled:opacity-60">
      {busy ? <DocSpinner className="h-4 w-4" /> : <Icon className="h-4 w-4" />}{label}
    </button>
  );
}

function Sheet({ title, onClose, children }) {
  useBackClose(true, onClose);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/55 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[26px] bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 sm:rounded-[26px]">
        <span className="mx-auto mb-3 block h-[5px] w-11 rounded-full bg-slate-200 sm:hidden" />
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-navy">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-navy"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function AddSheet({ onClose, onSaved }) {
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const pick = async (f) => {
    setErr("");
    if (!f) return;
    if (!/^(application\/pdf|image\/(jpeg|png))$/.test(f.type)) return setErr("Please choose a PDF, JPG or PNG.");
    // Big phone photos are shrunk on the phone before upload (the limit is 5 MB per file).
    if (f.type !== "application/pdf" && f.size > 1.5 * 1024 * 1024) f = await shrinkPhoto(f).catch(() => f);
    if (f.size > 5 * 1024 * 1024) return setErr(f.type === "application/pdf" ? "This PDF is over 5 MB. Please choose a smaller one." : "This photo is too large. Please take it again.");
    setFile(f);
  };
  const save = async () => {
    if (!file) return setErr("Choose a file first.");
    if (!title.trim()) return setErr("Give it a name, e.g. Aadhaar card.");
    setSaving(true);
    try { onSaved(await addMyDocument(file, title)); } catch (e) { setErr(e.message || "Could not save. Please try again."); setSaving(false); }
  };
  return (
    <Sheet title="Add a document" onClose={onClose}>
      <div className="grid grid-cols-2 gap-2">
        <label className="flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-dashed border-border py-4 text-xs font-semibold text-navy hover:bg-secondary">
          <Camera className="h-5 w-5" /> Take a photo
          <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => { pick(e.target.files[0]); e.target.value = ""; }} />
        </label>
        <label className="flex cursor-pointer flex-col items-center gap-1.5 rounded-2xl border border-dashed border-border py-4 text-xs font-semibold text-navy hover:bg-secondary">
          <FileText className="h-5 w-5" /> Choose a file
          <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" className="hidden" onChange={(e) => { pick(e.target.files[0]); e.target.value = ""; }} />
        </label>
      </div>
      {file && <p className="mt-2 flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-700"><Check className="h-3.5 w-3.5" /> {file.name}</p>}
      <label className="mt-4 block text-xs font-semibold text-foreground">What is it?</label>
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Aadhaar card" maxLength={120} className="mt-1 w-full rounded-xl border border-input px-3 py-2.5 text-sm outline-none focus:border-gold" />
      <div className="mt-2 flex flex-wrap gap-1.5">
        {DOC_TITLES.map((x) => (
          <button key={x} type="button" onClick={() => setTitle(x)} className={cn("rounded-full border px-2.5 py-1 text-[11px] font-semibold", title === x ? "border-navy bg-navy text-white" : "border-border text-navy")}>{x}</button>
        ))}
      </div>
      {err && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{err}</p>}
      <button type="button" onClick={save} disabled={saving} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-navy text-sm font-bold text-white disabled:opacity-60">
        {saving ? <DocSpinner className="h-4 w-4" /> : <Check className="h-4 w-4" />} Save to My Documents
      </button>
    </Sheet>
  );
}

function RenameSheet({ doc, onClose, onSaved }) {
  const [title, setTitle] = useState(doc.title);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!title.trim()) return;
    setSaving(true);
    try { onSaved(await backend.entities.UserDocument.update(doc.id, { title: title.trim().slice(0, 120) })); } catch { setSaving(false); }
  };
  return (
    <Sheet title="Rename" onClose={onClose}>
      <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className="w-full rounded-xl border border-input px-3 py-2.5 text-sm outline-none focus:border-gold" />
      <button type="button" onClick={save} disabled={saving} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-navy text-sm font-bold text-white disabled:opacity-60">{saving ? <DocSpinner className="h-4 w-4" /> : <Check className="h-4 w-4" />} Save</button>
    </Sheet>
  );
}

/** Shrink a large photo to at most 2000 px on its long side, as a JPEG. */
function shrinkPhoto(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 2000 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? resolve(new File([b], file.name.replace(/\.(png|jpe?g)$/i, "") + ".jpg", { type: "image/jpeg" })) : reject(new Error("shrink"))), "image/jpeg", 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("image")); };
    img.src = url;
  });
}
