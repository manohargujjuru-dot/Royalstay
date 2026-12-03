import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { inr, TODAY_LABEL } from '../utils/helpers';

const SECONDS = 4;

/** Payment receipt pop-up: an animated tick and the transaction details. Closes by itself after 4 seconds. */
export default function PaymentSuccess({ amount, method, bookingId, onDone, title = 'Payment Successful' }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const timer = setTimeout(() => done.current(), SECONDS * 1000);
    const key = (e) => e.key === 'Escape' && done.current();
    window.addEventListener('keydown', key);
    return () => { clearTimeout(timer); window.removeEventListener('keydown', key); };
  }, []);

  return createPortal(
    <div className="pay-ok" role="alertdialog" aria-label={title} onClick={(e) => e.target === e.currentTarget && done.current()}>
      <div className="pay-card">
        <div className="pay-head">
          <svg className="pay-tick" viewBox="0 0 80 80" aria-hidden="true">
            <circle cx="40" cy="40" r="35" />
            <path d="M24 41 L35 52 L57 29" />
          </svg>
          <h2>{title}</h2>
          <div className="pay-amount">{inr(amount)}</div>
        </div>
        <dl className="pay-rows">
          <div><dt>Booking ID</dt><dd className="booking-id">{bookingId}</dd></div>
          <div><dt>Paid by</dt><dd>{method}</dd></div>
          <div><dt>Date</dt><dd>{TODAY_LABEL}</dd></div>
        </dl>
        <button type="button" className="btn pay-btn" onClick={() => done.current()}>Done</button>
        <span className="pay-timer" style={{ animationDuration: `${SECONDS}s` }} />
      </div>
    </div>,
    document.body,
  );
}
