import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Search, Package, Printer } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import StatusBadge from "@/components/StatusBadge";
import EmptyState from "@/components/EmptyState";
import { backend } from "@/api/backend";
import { addressLines, inr, isNewOrder, when } from "@/lib/orders";
import { InlineLoader } from "@/components/loaders";
import { Tabs, SearchBox, Toolbar, Table, Row, Cell, Badge, Empty } from "@/components/admin/ui";

const PAID = (a) => a.status !== "Draft";
const TABS = [
  ["New", isNewOrder],
  ["WhatsApp", (a) => a.source === "whatsapp"],
  ["Instagram", (a) => a.source === "instagram"],
  ["In progress", (a) => ["Submitted", "Under Review", "Approved"].includes(a.status)],
  ["Action Required", (a) => a.status === "Action Required"],
  ["Completed", (a) => a.status === "Completed"],
  ["Rejected / Cancelled", (a) => ["Rejected", "Cancelled"].includes(a.status)],
  ["Unpaid", (a) => a.status === "Draft"],
  ["All", PAID],
];

export default function AdminOrders() {
  const [apps, setApps] = useState([]);
  const [pays, setPays] = useState({});
  const [loading, setLoading] = useState(true);
  const [params] = useSearchParams();
  const [tab, setTab] = useState(() => (TABS.some(([t]) => t === params.get("tab")) ? params.get("tab") : "New"));
  const [q, setQ] = useState("");

  const load = async () => {
    const [a, p] = await Promise.all([backend.entities.Application.list("-created_date", 300), backend.entities.Payment.list("-created_date", 300)]);
    setApps(a);
    setPays(Object.fromEntries(p.map((x) => [x.application_id, x])));
  };
  useEffect(() => {
    load().catch(() => {}).finally(() => setLoading(false));
    const o1 = backend.entities.Application.subscribe(() => load().catch(() => {}));
    const o2 = backend.entities.Payment.subscribe(() => load().catch(() => {}));
    return () => { o1 && o1(); o2 && o2(); };
  }, []);

  const counts = useMemo(() => Object.fromEntries(TABS.map(([n, fn]) => [n, apps.filter(fn).length])), [apps]);
  const fn = TABS.find(([n]) => n === tab)[1];
  const list = apps.filter(fn).filter((a) => {
    const s = q.toLowerCase();
    return !s || [a.reference, a.customer_name, a.customer_mobile, a.service_name].some((v) => (v || "").toLowerCase().includes(s));
  });

  const navigate = useNavigate();
  const source = (a) => a.source === "whatsapp" ? <Badge tone="green">WhatsApp</Badge> : a.source === "instagram" ? <Badge tone="rose">Instagram</Badge> : <Badge tone="slate">App</Badge>;
  const payCell = (p) => p?.status === "Paid" ? <span className="font-semibold text-emerald-700">{inr(p.total)}</span> : <span className="font-semibold text-amber-700">{p?.status || "Not paid"}</span>;

  return (
    <AdminLayout wide title="Orders" subtitle="Service applications from the app, WhatsApp and Instagram">
      <Toolbar>
        <Tabs value={tab} onChange={setTab} items={TABS.map(([n]) => [n, n, counts[n]])} />
        <SearchBox value={q} onChange={setQ} placeholder="Search reference, name, mobile or service" />
      </Toolbar>
      {tab === "WhatsApp" && (
        <Link to="/admin-whatsapp" className="mb-4 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-800">
          <Printer className="h-5 w-5 shrink-0" />
          <span className="text-xs"><b className="block text-sm">All WhatsApp orders</b>Service orders and print orders together, with print status</span>
          <span className="ml-auto text-sm font-bold">→</span>
        </Link>
      )}

      {loading ? <InlineLoader /> : list.length === 0 ? (
        <Empty icon={Package} title="No orders here" text="Paid applications appear here as orders. Applications not yet paid are under Unpaid." />
      ) : (
        <>
          <Table className="hidden md:block" head={["Reference", "Service", "Customer", "From", { label: "Payment", right: true }, "Date", "Status"]}>
            {list.map((a) => {
              const p = pays[a.id];
              return (
                <Row key={a.id} onClick={() => navigate(`/admin-orders/${a.id}`)}>
                  <Cell><span className="font-mono text-xs font-semibold text-navy">{a.reference}</span>{isNewOrder(a) && <Badge tone="gold" className="ml-1.5">NEW</Badge>}</Cell>
                  <Cell className="max-w-[240px]"><span className="block truncate font-semibold text-navy">{a.service_name}</span></Cell>
                  <Cell><span className="block truncate">{a.customer_name}</span><span className="text-[11px] text-muted-foreground">{a.customer_mobile}</span></Cell>
                  <Cell>{source(a)}</Cell>
                  <Cell right>{payCell(p)}</Cell>
                  <Cell className="whitespace-nowrap text-xs text-muted-foreground">{when(p?.paid_at || a.created_date)}</Cell>
                  <Cell><StatusBadge status={a.status} /></Cell>
                </Row>
              );
            })}
          </Table>
          <div className="space-y-2.5 md:hidden">
            {list.map((a) => {
              const p = pays[a.id];
              const addr = addressLines(a);
              return (
                <Link key={a.id} to={`/admin-orders/${a.id}`} className="block rounded-2xl border border-border bg-white p-4 shadow-card">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-navy">{a.reference}{isNewOrder(a) && <Badge tone="gold" className="ml-2">NEW</Badge>}</span>
                    <StatusBadge status={a.status} />
                  </div>
                  <h3 className="mt-1.5 font-heading text-sm font-semibold text-foreground">{a.service_name}</h3>
                  <p className="flex flex-wrap items-center gap-1.5 text-xs text-foreground">{a.customer_name} · {a.customer_mobile} {source(a)}</p>
                  {addr.length > 0 && <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{addr.join(", ")}</p>}
                  <p className="mt-1.5 text-[11px] text-muted-foreground">{payCell(p)} · {when(p?.paid_at || a.created_date)}</p>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </AdminLayout>
  );
}
