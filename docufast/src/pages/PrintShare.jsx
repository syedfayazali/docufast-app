import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { FileText, Image as ImageIcon, Printer, Star } from "lucide-react";
import Header from "@/components/Header";
import EmptyState from "@/components/EmptyState";
import { ErrorState, SkeletonList, ListRowSkeleton } from "@/components/loaders";
import { cachedShops, km, lastLocation, listShops, myLocation } from "@/lib/printShops";
import { clearSharedFiles, getSharedFiles, lastShop, rememberShop } from "@/lib/sharedFiles";
import { takeNativeShare } from "@/lib/native";
import { waitForLaunchedFiles } from "@/lib/fileLaunch";

// "Share -> DocuFast" from the gallery lands here: the files are on the phone, the customer picks a
// shop, and the print page opens with the files already attached.
export default function PrintShare() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [files, setFiles] = useState(null);
  const [shops, setShops] = useState(cachedShops);
  const [failed, setFailed] = useState(false);

  // In the DocuFast app the shared files come from the app itself first (?native=1).
  useEffect(() => {
    // On Windows, "Open with DocuFast" lands here with ?open=1 while the files are still arriving.
    const take = params.get("native") ? takeNativeShare().catch(() => 0) : params.get("open") ? waitForLaunchedFiles() : Promise.resolve(0);
    take.then(() => getSharedFiles()).then(setFiles).catch(() => setFiles([]));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const load = (p) => listShops(p).then(setShops).catch(() => { if (!cachedShops()) setFailed(true); });
    load(lastLocation());
    myLocation().then((p) => p && load(p));
  }, []);

  const last = lastShop();
  const { usual, rest } = useMemo(() => {
    const all = shops || [];
    const u = all.find((s) => s.slug === last && (s.canPrint || s.takesOrders)) || null;
    return { usual: u, rest: all.filter((s) => s !== u) };
  }, [shops, last]);

  const pick = (s) => { rememberShop(s.slug); navigate(`/print/${s.slug}/order?share=1`); };
  const cancel = async () => { await clearSharedFiles(); navigate("/print"); };

  if (files && !files.length) {
    return (
      <div className="min-h-screen bg-secondary/40">
        <Header title="Print" />
        <main className="mx-auto max-w-xl px-4 pt-6">
          <EmptyState icon={Printer}
            title={params.get("first") ? "Please share once more" : params.get("none") ? "Nothing to print" : "No shared files"}
            description={params.get("first") ? "DocuFast just finished setting up on this phone. Go back to your gallery and share the files to DocuFast again."
              : "Share photos, PDFs or Word files from your gallery or Files app to DocuFast to print them."} />
        </main>
      </div>
    );
  }

  const pdfs = (files || []).filter((f) => !f.type.startsWith("image/")).length;
  const photos = (files || []).length - pdfs;
  const summary = [photos && `${photos} photo${photos > 1 ? "s" : ""}`, pdfs && `${pdfs} document${pdfs > 1 ? "s" : ""}`].filter(Boolean).join(", ");

  const Row = ({ s, star, ok = !!(s.canPrint || s.takesOrders) }) => (
    <button onClick={() => ok && pick(s)} disabled={!ok}
      className={`flex w-full items-center gap-3 rounded-2xl border bg-white p-3.5 text-left shadow-card ${star ? "border-gold" : "border-border"} ${ok ? "" : "opacity-60"}`}>
      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy/5 text-navy">{star ? <Star className="h-5 w-5 text-gold" /> : <Printer className="h-5 w-5" />}</div>
      <div className="min-w-0 flex-1">
        {s.featured && <p className="text-[10.5px] font-bold uppercase tracking-wide text-amber-700">Featured · Ad</p>}
        <p className="truncate font-heading text-[15px] font-bold text-foreground">{s.name}</p>
        <p className={`text-xs ${s.canPrint ? "text-emerald-700" : ok ? "text-amber-700" : "text-muted-foreground"}`}>
          {s.canPrint ? "Can print now" : ok ? (s.status?.label || "Prints later") : s.status?.label || (s.openNow ? "Printer offline" : "Closed")}{s.km != null ? ` · ${km(s.km)}` : ""}
        </p>
      </div>
      {ok && <span className="rounded-xl bg-navy px-3 py-2 text-xs font-semibold text-white">Print here</span>}
    </button>
  );

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header title={files ? `Print ${files.length} file${files.length > 1 ? "s" : ""}` : "Print"} />
      <main className="mx-auto max-w-xl space-y-3 px-4 pb-16 pt-4">
        <div className="rounded-2xl border border-border bg-white p-3.5 shadow-card">
          <p className="text-sm font-semibold text-foreground">{files ? summary : "Getting your files…"}</p>
          <div className="mt-2 flex gap-2 overflow-x-auto">
            {(files || []).slice(0, 8).map((f, i) => (
              <div key={i} className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-secondary text-muted-foreground" title={f.name}>
                {f.type.startsWith("image/") ? <img src={URL.createObjectURL(f)} alt="" className="h-full w-full object-cover" /> : <FileText className="h-6 w-6" />}
              </div>
            ))}
            {files && files.length > 8 && <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-secondary text-xs font-semibold">+{files.length - 8}</div>}
            {!files && <ImageIcon className="h-6 w-6 text-muted-foreground" />}
          </div>
          <p className="mt-2 text-[11px] text-muted-foreground">Your files stay on this phone until you order. You choose colour, copies and pages on the next screen.</p>
        </div>

        {usual && <><p className="px-1 pt-1 text-xs font-semibold text-muted-foreground">Your usual shop</p><Row s={usual} star /></>}
        <p className="px-1 pt-1 text-xs font-semibold text-muted-foreground">{usual ? "Other shops near you" : "Pick a shop near you"}</p>
        {failed ? <ErrorState title="Couldn't load shops" description="Check your internet and try again." onRetry={() => window.location.reload()} />
          : shops === null ? <SkeletonList count={3} as={ListRowSkeleton} />
          : !rest.length && !usual ? <EmptyState icon={Printer} title="No shops found" description="No DocuFast shop is listed near you yet." />
          : rest.map((s) => <Row key={s.slug} s={s} />)}

        <button onClick={cancel} className="w-full py-3 text-sm font-semibold text-muted-foreground">Cancel</button>
      </main>
    </div>
  );
}
