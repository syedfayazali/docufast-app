import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft, Bot, MessageCircle, RefreshCw, Send, UserRound } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import EmptyState from "@/components/EmptyState";
import { InlineLoader } from "@/components/loaders";
import { supabase } from "@/lib/supabase";

// Team chat on the bot's own WhatsApp number. The team reads the whole chat (bot and customer) and
// replies from the DocuFast number. While the team chats, the bot stays quiet for that customer
// (2 hours after each reply, or until "Hand back to bot" / the customer sends "menu").
// WhatsApp allows free replies only within 24 hours of the customer's last message.
const phoneText = (p) => (p ? `+${p.slice(0, 2)} ${p.slice(2, 7)} ${p.slice(7)}` : "—");
const time = (d) => new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });
const clock = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" });

async function api(path, init = {}) {
  const { data } = await supabase.auth.getSession();
  const r = await fetch(`/api/whatsapp?${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${data?.session?.access_token || ""}`, ...(init.body ? { "Content-Type": "application/json" } : {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong");
  return j;
}

export default function AdminWhatsAppChats() {
  const [params, setParams] = useSearchParams();
  const phone = params.get("phone");
  return phone ? <Chat phone={phone} onBack={() => setParams({})} /> : <ChatList onOpen={(p) => setParams({ phone: p })} />;
}

function ChatList({ onOpen }) {
  const [chats, setChats] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => api("admin=chats").then((j) => { setChats(j.chats || []); setError(""); }).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load().finally(() => setLoading(false));
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <AdminLayout
      title="WhatsApp chats"
      action={<button type="button" onClick={() => { setLoading(true); load().finally(() => setLoading(false)); }} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-white px-3 shadow-card text-xs font-semibold text-navy"><RefreshCw className="h-4 w-4" /> Refresh</button>}
    >
      <p className="mb-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
        Replies go from the DocuFast WhatsApp number. The bot stays quiet while you chat. <Link to="/admin-whatsapp" className="font-semibold underline">Orders</Link>
      </p>
      {error && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{error}</p>}
      {loading ? <InlineLoader /> : chats.length === 0 ? (
        <EmptyState icon={MessageCircle} title="No chats yet" description="Customers who message the DocuFast WhatsApp number show up here." />
      ) : (
        <div className="space-y-2">
          {chats.map((c) => (
            <button key={c.phone} type="button" onClick={() => onOpen(c.phone)} className="flex w-full items-start gap-3 rounded-2xl border border-border bg-white p-3 text-left shadow-card">
              <div className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${c.waitsForTeam ? "bg-amber-100 text-amber-700" : "bg-emerald-50 text-emerald-700"}`}><UserRound className="h-5 w-5" /></div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-sm font-bold text-navy">{c.name || phoneText(c.phone)}</p>
                  <span className="shrink-0 text-[11px] text-muted-foreground">{c.last ? time(c.last.at) : time(c.updatedAt)}</span>
                </div>
                <p className="text-[11px] text-muted-foreground">{phoneText(c.phone)}</p>
                {c.last && <p className="mt-1 line-clamp-2 whitespace-pre-line text-xs text-foreground/80">{c.last.dir === "in" ? "" : c.last.by === "team" ? "You: " : "Bot: "}{c.last.body}</p>}
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {c.waitsForTeam && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700">Wants a person</span>}
                  {c.paused && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700">You're chatting · bot quiet</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </AdminLayout>
  );
}

function Chat({ phone, onBack }) {
  const [chat, setChat] = useState(null);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef(null);
  const load = useCallback(() => api(`admin=chat&phone=${encodeURIComponent(phone)}`).then((j) => { setChat(j); setError(""); }).catch((e) => setError(e.message)), [phone]);
  useEffect(() => {
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [load]);
  const count = chat?.messages?.length || 0;
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [count]);

  const sendMsg = async () => {
    if (!msg.trim() || busy) return;
    setBusy(true);
    try {
      await api("admin=send", { method: "POST", body: JSON.stringify({ phone, text: msg }) });
      setMsg("");
      await load();
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  const setBot = async (on) => {
    setBusy(true);
    try { await api("admin=bot", { method: "POST", body: JSON.stringify({ phone, on }) }); await load(); } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <AdminLayout
      title={chat?.name || phoneText(phone)}
      action={<button type="button" onClick={onBack} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-white px-3 shadow-card text-xs font-semibold text-navy"><ArrowLeft className="h-4 w-4" /> Chats</button>}
    >
      <p className="mb-2 text-xs text-muted-foreground">{phoneText(phone)}</p>
      {chat && (
        <div className={`mb-3 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs ${chat.paused ? "bg-sky-50 text-sky-800" : "bg-secondary text-muted-foreground"}`}>
          <span className="flex items-center gap-1.5">{chat.paused ? <UserRound className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
            {chat.paused ? `You're chatting. The bot is quiet until ${clock(chat.pausedUntil)}.` : "The bot is answering this customer."}</span>
          <button type="button" disabled={busy} onClick={() => setBot(chat.paused)} className="shrink-0 rounded-full border border-border bg-white px-2.5 py-1 font-semibold text-navy disabled:opacity-50">
            {chat.paused ? "Hand back to bot" : "Pause bot"}
          </button>
        </div>
      )}
      {error && <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">{error}</p>}
      {!chat ? <InlineLoader /> : (
        <div className="space-y-2 pb-36">
          {chat.messages.length === 0 && <p className="text-center text-xs text-muted-foreground">No messages saved for this chat yet.</p>}
          {chat.messages.map((m) => (
            <div key={m.id} className={`flex ${m.dir === "in" ? "justify-start" : "justify-end"}`}>
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-card ${m.dir === "in" ? "bg-white" : m.by === "team" ? "bg-emerald-600 text-white" : "bg-emerald-50 text-emerald-950"}`}>
                <p className="whitespace-pre-line break-words">{m.body}</p>
                <p className={`mt-1 text-right text-[10px] ${m.by === "team" ? "text-white/80" : "text-muted-foreground"}`}>{m.dir === "out" ? (m.by === "team" ? "You · " : "Bot · ") : ""}{time(m.created_at)}</p>
              </div>
            </div>
          ))}
          <div ref={end} />
        </div>
      )}
      {chat && (
        <div className="fixed inset-x-0 bottom-16 z-20 border-t border-border bg-white/95 px-3 py-2 backdrop-blur md:bottom-0">
          <div className="mx-auto max-w-3xl">
            {!chat.canReply && <p className="mb-1.5 text-[11px] text-amber-700">WhatsApp lets you reply only within 24 hours of the customer's last message. Ask them to send "hi", or call them.</p>}
            <div className="flex items-end gap-2">
              <textarea value={msg} onChange={(e) => setMsg(e.target.value)} rows={2} maxLength={4000} disabled={!chat.canReply || busy}
                placeholder={chat.canReply ? "Type your reply…" : "Can't reply now"} className="min-h-[44px] w-full resize-none rounded-xl border border-border bg-white px-3 py-2 text-sm outline-none focus:border-navy disabled:bg-secondary" />
              <button type="button" onClick={sendMsg} disabled={!chat.canReply || busy || !msg.trim()} className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-navy px-4 text-sm font-bold text-white disabled:opacity-50">
                <Send className="h-4 w-4" /> Send
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
