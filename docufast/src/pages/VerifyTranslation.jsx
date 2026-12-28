import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { CheckCircle2, XCircle, HelpCircle } from "lucide-react";
import Header from "@/components/Header";
import { backend } from "@/api/backend";
import { InlineLoader } from "@/components/loaders";
import { businessInfo } from "@/lib/businessInfo";

const day = (d) => new Date(d).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });

/** Public page behind the QR code on a translation. Shows only what is needed to check it. */
export default function VerifyTranslation() {
  const { code } = useParams();
  const [state, setState] = useState({ loading: true });
  const load = () => {
    setState({ loading: true });
    backend.translations.verify(code || "").then((row) => setState({ row })).catch(() => setState({ error: true }));
  };
  useEffect(load, [code]); // eslint-disable-line react-hooks/exhaustive-deps

  const { row } = state;
  const ok = row?.status === "issued";
  const view = state.error
    ? { Icon: HelpCircle, tone: "bg-amber-50 text-amber-800", title: "Could not check right now", note: "Please check your internet connection and try again." }
    : !row ? { Icon: XCircle, tone: "bg-red-50 text-red-700", title: "No translation found", note: "DocuFast India has no translation with this code. Do not rely on the paper you scanned." }
    : ok ? { Icon: CheckCircle2, tone: "bg-emerald-50 text-emerald-700", title: "Issued by DocuFast India", note: "Compare the details below with the paper you have." }
    : { Icon: XCircle, tone: "bg-red-50 text-red-700", title: "Cancelled", note: "This translation was cancelled and should not be used." };

  return (
    <div className="min-h-screen bg-secondary/40">
      <Header />
      <main className="mx-auto max-w-md px-4 pb-16 pt-6">
        <h1 className="mb-3 font-heading text-xl font-extrabold text-navy">Check a translation</h1>
        {state.loading ? <InlineLoader message="Checking…" /> : (
          <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-card">
            <div className={`flex items-start gap-3 p-5 ${view.tone}`}>
              <view.Icon className="h-7 w-7 shrink-0" />
              <div><p className="font-heading text-lg font-bold leading-tight">{view.title}</p><p className="mt-1 text-sm">{view.note}</p></div>
            </div>
            {state.error && <div className="p-5"><button onClick={load} className="w-full rounded-xl bg-navy py-3 text-sm font-semibold text-white">Try again</button></div>}
            {row && (
              <dl className="divide-y divide-border px-5">
                <Row k="Number" v={row.doc_no} />
                <Row k="Document" v={row.doc_type} />
                <Row k="Name" v={row.name_masked} />
                <Row k="Issued" v={day(row.issued_at)} />
                {row.cancelled_at && <Row k="Cancelled" v={day(row.cancelled_at)} />}
              </dl>
            )}
          </div>
        )}
        <p className="mt-4 px-1 text-xs leading-relaxed text-muted-foreground">
          This page only confirms that the translation was issued by {businessInfo.brandName}, a private business. It is not a government document
          and does not confirm that the original ID is genuine or still valid. Questions: {businessInfo.phone} · {businessInfo.email}
        </p>
      </main>
    </div>
  );
}

const Row = ({ k, v }) => (
  <div className="flex justify-between gap-4 py-3 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="text-right font-semibold text-foreground">{v}</dd></div>
);
