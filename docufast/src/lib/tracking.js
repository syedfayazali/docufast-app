// Delivery tracking: the customer's private link and the WhatsApp update text.
import { phone10 } from '@/lib/biz';

export const TRACK_STEPS = [
  { key: 'billed', label: 'Order confirmed' },
  { key: 'in_scan', label: 'Packed at DocuFast' },
  { key: 'out_scan', label: 'Out for delivery' },
  { key: 'delivered', label: 'Delivered' },
];
export const EVENT_LABEL = { in_scan: 'Packed at DocuFast', out_scan: 'Handed to the delivery partner', picked_up: 'Out for delivery · picked up by the delivery partner', delivered: 'Delivered', returned: 'Delivery attempted · returned to DocuFast' };
export const STATUS_LABEL = { pending: 'Packed, waiting to go out', out: 'Out for delivery', delivered: 'Delivered', returned: 'Returned to DocuFast, will be sent again' };

const origin = () => (typeof window !== 'undefined' && /docufast|localhost/.test(window.location.host) ? window.location.origin : 'https://app.docufastindia.com');
export const trackUrl = (b) => `${origin()}/track/${encodeURIComponent(b.invoice_number)}${b.track_key ? `?k=${b.track_key}` : ''}`;

export function waUpdateUrl(b) {
  const name = String(b.customer_name || b.customer_company || '').trim();
  const st = STATUS_LABEL[b.delivery_status] || 'Order confirmed';
  const due = Number(b.due || 0);
  const txt = `Hello${name ? ` ${name}` : ''}, this is DocuFast India.\n\nYour order ${b.invoice_number}${b.docket_no ? ` (docket ${b.docket_no})` : ''}: *${st}*.` +
    (b.delivery_status === 'out' && due > 0 ? `\nPlease keep ₹${due.toLocaleString('en-IN')} ready for the delivery person.` : '') +
    `\n\nTrack it here: ${trackUrl(b)}\n\nThank you for choosing DocuFast India.`;
  const ph = phone10(b.customer_phone);
  return `https://wa.me/${ph ? `91${ph}` : ''}?text=${encodeURIComponent(txt)}`;
}
