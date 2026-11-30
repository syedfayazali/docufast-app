import React from "react";
import { FileText, Bell, CreditCard, Calendar } from "lucide-react";
import EmptyState from "@/components/EmptyState";
import {
  PenWriting, FolderFiling, StampPaper, SecureHandoff,
  DocSpinner, ButtonLoader, InlineLoader, UploadProgress,
  ServiceCardSkeleton, ListRowSkeleton, NotificationSkeleton, DetailSkeleton,
  TimelineSkeleton, MembershipCardSkeleton, ErrorState,
  FullPageLoader, HandoffScreen, PaymentProcessing, SavingOverlay, OfflineCard,
} from "@/components/loaders";

/*
 * Development-only gallery of the loading kit (route /dev/loading-kit, not in production builds).
 * Add ?only=<section> to show one section on its own, e.g. ?only=fullpage.
 */
function Section({ id, title, children }) {
  const only = new URLSearchParams(window.location.search).get("only");
  if (only && only !== id) return null;
  return (
    <section id={id} className="mb-8">
      <h2 className="mb-3 font-heading text-sm font-bold uppercase tracking-wide text-navy">{title}</h2>
      {children}
    </section>
  );
}

function Tile({ name, children }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-white p-4 shadow-card">
      {children}
      <p className="text-xs font-semibold text-muted-foreground">{name}</p>
    </div>
  );
}

export default function LoadingKit() {
  const only = new URLSearchParams(window.location.search).get("only");
  // Full-screen pieces are shown one at a time (?only=fullpage / handoff / back / payment / saving / offline).
  if (only === "fullpage") return <FullPageLoader />;
  if (only === "handoff") return <HandoffScreen />;
  if (only === "back") return <HandoffScreen back />;
  if (only === "payment") return <div className="min-h-screen bg-secondary/40"><PaymentProcessing /></div>;
  if (only === "saving") return <div className="min-h-screen bg-secondary/40"><SavingOverlay /></div>;
  if (only === "offline") return <div className="min-h-screen bg-secondary/40"><OfflineCard /></div>;
  if (only === "online") return <div className="min-h-screen bg-secondary/40"><OfflineCard online /></div>;
  return (
    <div className="min-h-screen bg-secondary/40 px-4 py-6">
      <div className="mx-auto max-w-md">
        <h1 className="mb-6 font-heading text-xl font-bold text-navy">DocuFast loading kit</h1>

        <Section id="scenes" title="Animated pictures">
          <div className="grid grid-cols-2 gap-3">
            <Tile name="Pen writing – loading"><PenWriting size={110} /></Tile>
            <Tile name="Files into folder – saving"><FolderFiling size={110} /></Tile>
            <Tile name="Stamp – confirming payment"><StampPaper size={110} /></Tile>
            <Tile name="Secure hand-off"><SecureHandoff size={110} /></Tile>
          </div>
        </Section>

        <Section id="small" title="Small loaders and buttons">
          <div className="space-y-3 rounded-2xl border border-border bg-white p-4 shadow-card">
            <div className="flex items-center gap-4 text-navy">
              <DocSpinner size={16} /> <DocSpinner size={24} /> <DocSpinner size={32} />
              <span className="text-xs text-muted-foreground">Page spinner (any size)</span>
            </div>
            <button className="flex w-full items-center justify-center rounded-xl bg-navy px-4 py-3 text-sm font-semibold text-white"><ButtonLoader>Sending code…</ButtonLoader></button>
            <button className="flex w-full items-center justify-center rounded-xl bg-gold px-4 py-3 text-sm font-bold text-navy"><ButtonLoader>Processing…</ButtonLoader></button>
            <button className="flex w-full items-center justify-center rounded-xl border border-border bg-white px-4 py-3 text-sm font-semibold text-navy"><ButtonLoader>Saving photo…</ButtonLoader></button>
            <InlineLoader message="Loading your addresses…" size={64} />
          </div>
        </Section>

        <Section id="upload" title="Upload progress">
          <div className="space-y-2">
            <UploadProgress percent={35} fileName="aadhaar-front.jpg" />
            <UploadProgress percent={80} fileName="birth-certificate.pdf" />
            <UploadProgress fileName="photo.png" />
          </div>
        </Section>

        <Section id="skeletons" title="Skeletons – page placeholders">
          <div className="space-y-3">
            <ServiceCardSkeleton />
            <ServiceCardSkeleton />
            <ListRowSkeleton />
            <NotificationSkeleton />
            <MembershipCardSkeleton />
            <TimelineSkeleton />
            <DetailSkeleton />
          </div>
        </Section>

        <Section id="empty" title="Empty states">
          <div className="space-y-3">
            <EmptyState icon={FileText} title="No applications yet" description="Apply for a service to get started." action={<span className="rounded-xl bg-navy px-4 py-2.5 text-sm font-semibold text-white">Browse Services</span>} />
            <EmptyState icon={Bell} title="No notifications" description="Updates about your applications will appear here." />
            <EmptyState icon={CreditCard} title="No payments yet" description="Your payment history will appear here." />
            <EmptyState icon={Calendar} title="No appointments yet" description="Pick a time that suits you." />
          </div>
        </Section>

        <Section id="error" title="Error">
          <ErrorState onRetry={() => {}} />
        </Section>
      </div>
    </div>
  );
}
