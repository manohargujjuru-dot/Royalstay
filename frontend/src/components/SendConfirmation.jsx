import { useEffect, useState } from 'react';
import { Mail, MessageCircle, MessageSquare } from 'lucide-react';
import { API_MODE, api } from '../api/client';
import { fmtDate, getCategory, serviceLabel, qtyLabel, inr } from '../utils/helpers';

/** The booking details as plain text, used for the share buttons. */
export function confirmationText(bk) {
  const addons = bk.services.map((s) => `- ${serviceLabel(s)} ${qtyLabel(s)}${s.date ? ` (${fmtDate(s.date)}${s.time ? ` ${s.time}` : ''})` : ''}`);
  return [
    'Royal Stay: booking confirmed', `Booking ID: ${bk.id}`, `Guest: ${bk.guest.name}`, `Room: ${getCategory(bk.categoryId)?.name}`,
    `Stay: ${fmtDate(bk.checkIn)} to ${fmtDate(bk.checkOut)}`, `Add-on services:${addons.length ? '' : ' none'}`, ...addons,
    `Total: ${inr(bk.payment.total)} | Paid: ${inr(bk.payment.paid)} | Balance: ${inr(bk.payment.total - bk.payment.paid)}`,
  ].join('\n');
}

/** Says which messages were really sent, and offers one-tap sending from this device. */
export default function SendConfirmation({ bk }) {
  const [live, setLive] = useState(null);
  useEffect(() => { if (API_MODE) api.get('/messaging').then(setLive).catch(() => setLive({})); else setLive({}); }, []);
  if (!live) return null;
  const sent = [live.email && bk.guest.email && 'Email', live.whatsapp && 'WhatsApp', live.sms && 'SMS'].filter(Boolean);
  const text = encodeURIComponent(confirmationText(bk));
  return (
    <div className={`notice ${sent.length ? 'green' : 'gold'} mt-24 center`}>
      <div className="mb-8">{sent.length ? `Confirmation is on its way by ${sent.join(', ')}.` : 'Keep your booking details handy. Send them to yourself with one tap:'}</div>
      <div className="row wrap" style={{ justifyContent: 'center' }}>
        <a className="btn btn-light btn-sm" target="_blank" rel="noreferrer" href={`https://wa.me/91${bk.guest.phone}?text=${text}`}><MessageCircle size={15} /> WhatsApp</a>
        <a className="btn btn-light btn-sm" href={`mailto:${bk.guest.email || ''}?subject=${encodeURIComponent(`Royal Stay booking ${bk.id}`)}&body=${text}`}><Mail size={15} /> Email</a>
        <a className="btn btn-light btn-sm" href={`sms:+91${bk.guest.phone}?body=${text}`}><MessageSquare size={15} /> SMS</a>
      </div>
    </div>
  );
}
