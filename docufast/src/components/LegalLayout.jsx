import React from "react";
import Header from "@/components/Header";
import BottomNav from "@/components/BottomNav";
import { businessInfo as b } from "@/lib/businessInfo";

export default function LegalLayout({ title, intro, children, showUpdated = true }) {
  return (
    <div className="min-h-screen bg-secondary/40">
      <Header back title={title} subtitle={showUpdated ? `Last updated: ${b.lastUpdated}` : undefined} />
      <main className="mx-auto max-w-3xl px-4 pb-28 pt-4">
        {intro && <p className="mb-3 px-1 text-[13.5px] leading-relaxed text-muted-foreground">{intro}</p>}
        <article className="space-y-6 rounded-2xl border border-border bg-white p-5 text-sm leading-relaxed text-foreground shadow-card sm:p-8">
          {children}
        </article>
      </main>
      <BottomNav />
    </div>
  );
}

export function Section({ title, children }) {
  return (
    <section>
      <h2 className="font-heading text-base font-bold text-navy">{title}</h2>
      <div className="mt-2 space-y-2 text-muted-foreground">{children}</div>
    </section>
  );
}

export function List({ items }) {
  return (
    <ul className="list-disc space-y-1 pl-5">
      {items.map((i, n) => <li key={n}>{i}</li>)}
    </ul>
  );
}
