import React, { useEffect, useState } from "react";
import { FileCheck2, QrCode } from "lucide-react";
import { Link } from "react-router-dom";
import { backend } from "@/api/backend";
import DocumentLink from "@/components/DocumentLink";
import { isTranslationOrder } from "@/lib/translation";

/** Customer: the finished translation, ready to open or save. Shows nothing until it is issued. */
export default function TranslationCard({ application }) {
  const [t, setT] = useState(null);
  const wanted = isTranslationOrder(application);
  useEffect(() => {
    if (!wanted) return;
    backend.entities.Translation.filter({ application_id: application.id, status: "issued" }, "-created_date", 1)
      .then((r) => setT(r[0] || null)).catch(() => {});
  }, [wanted, application.id, application.status]);
  if (!t) return null;
  return (
    <section className="mt-4 rounded-2xl border border-emerald-200 bg-white p-5 shadow-card">
      <div className="flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><FileCheck2 className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-base font-bold text-navy">Your translation is ready</h2>
          <p className="font-mono text-xs text-muted-foreground">{t.doc_no}</p>
        </div>
        <DocumentLink path={t.file_path} label="Open PDF" />
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Check every name, number and date before you submit it. If anything is wrong, message us and we will correct it.</p>
      <Link to={`/verify/${t.code}`} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-gold"><QrCode className="h-3.5 w-3.5" /> See what the QR code shows</Link>
    </section>
  );
}
