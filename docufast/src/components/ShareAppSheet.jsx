import React, { useState } from "react";
import { MessageCircle, Send, Mail, MessageSquare, Facebook, Copy, Check, X } from "lucide-react";
import { SHARE_TEXT, SHARE_SHORT } from "@/lib/shareRate";

// Where the phone's own share sheet isn't available (DocuFast app 2.5, desktop browsers):
// our own sheet with the usual channels. Each opens that app with the message filled in.
const enc = encodeURIComponent;
const CHANNELS = [
  { name: "WhatsApp", icon: MessageCircle, color: "#25D366", href: () => `https://wa.me/?text=${enc(SHARE_TEXT)}` },
  { name: "Telegram", icon: Send, color: "#229ED9", href: () => `https://t.me/share/url?url=${enc("https://www.docufastindia.com")}&text=${enc(SHARE_SHORT)}` },
  { name: "SMS", icon: MessageSquare, color: "#0B2A5B", href: () => `sms:?body=${enc(SHARE_TEXT)}` },
  { name: "Email", icon: Mail, color: "#b37f00", href: () => `mailto:?subject=${enc("DocuFast India app")}&body=${enc(SHARE_TEXT)}` },
  { name: "Facebook", icon: Facebook, color: "#1877F2", href: () => `https://www.facebook.com/sharer/sharer.php?u=${enc("https://www.docufastindia.com")}` },
];

export default function ShareAppSheet({ open, onClose }) {
  const [copied, setCopied] = useState(false);
  if (!open) return null;
  const copy = async () => {
    try { await navigator.clipboard.writeText(SHARE_TEXT); } catch {
      const t = document.createElement("textarea"); t.value = SHARE_TEXT; document.body.append(t); t.select();
      try { document.execCommand("copy"); } catch { /* nothing more to try */ } t.remove();
    }
    setCopied(true); setTimeout(() => setCopied(false), 2000);
  };
  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Share DocuFast" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] rounded-t-[24px] bg-white px-5 pb-[calc(20px+env(safe-area-inset-bottom))] pt-4 text-navy shadow-2xl sm:rounded-[24px]">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-extrabold">Share DocuFast</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-muted"><X className="h-5 w-5" /></button>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {CHANNELS.map(({ name, icon: Icon, color, href }) => (
            <a key={name} href={href()} target="_blank" rel="noopener noreferrer" onClick={() => setTimeout(onClose, 300)}
              className="flex flex-col items-center gap-1.5 rounded-2xl bg-muted/60 px-2 py-3 text-xs font-semibold">
              <span className="flex h-11 w-11 items-center justify-center rounded-full text-white" style={{ background: color }}><Icon className="h-5 w-5" /></span>
              {name}
            </a>
          ))}
          <button type="button" onClick={copy} className="flex flex-col items-center gap-1.5 rounded-2xl bg-muted/60 px-2 py-3 text-xs font-semibold">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gold text-navy">{copied ? <Check className="h-5 w-5" /> : <Copy className="h-5 w-5" />}</span>
            {copied ? "Copied" : "Copy message"}
          </button>
        </div>
        <p className="mt-3 text-center text-xs text-muted-foreground">Copy works for Instagram and any other app.</p>
      </div>
    </div>
  );
}
