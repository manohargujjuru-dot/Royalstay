import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Info, Loader2, Trash2, X, CheckCircle2 } from 'lucide-react';
import '../styles/confirm.css';

/**
 * In-app replacement for the browser's confirm()/alert() boxes.
 *
 *   const ask = useConfirm();
 *   const ok = await ask({ title, message, details, confirmText, tone, onConfirm });
 *
 * tone: 'danger' (red, Cancel focused so Enter cannot delete by accident) | 'warning' | 'info' | 'success'
 * details: optional JSX shown in a panel (e.g. what is about to be deleted)
 * onConfirm: optional async work; the dialog shows a spinner and closes when it finishes.
 *            Returning false keeps the dialog open (e.g. the server refused).
 * alert: true shows a single button (an alert instead of a question).
 * extra: { label, onClick } an additional action button (e.g. "Show its rooms").
 * Resolves true when confirmed, false when cancelled.
 */
const ConfirmCtx = createContext(null);
const ICONS = { danger: Trash2, warning: AlertTriangle, info: Info, success: CheckCircle2 };

export function ConfirmProvider({ children }) {
  const [dlg, setDlg] = useState(null);
  const ask = useCallback((opts) => new Promise((resolve) => setDlg({ tone: 'info', ...opts, resolve })), []);
  return (
    <ConfirmCtx.Provider value={ask}>
      {children}
      {dlg && <Dialog key={dlg.title + dlg.message} {...dlg} close={(v) => { dlg.resolve(v); setDlg(null); }} />}
    </ConfirmCtx.Provider>
  );
}

export const useConfirm = () => useContext(ConfirmCtx);

function Dialog({ title, message, details, confirmText, cancelText = 'Cancel', tone, onConfirm, alert, extra, icon, close }) {
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const okRef = useRef(null);
  const cancelRef = useRef(null);
  const Icon = icon || ICONS[tone] || Info;
  const okLabel = confirmText || (alert ? 'OK' : 'Confirm');

  const finish = useCallback((value) => {
    setLeaving(true);
    setTimeout(() => close(value), 160);
  }, [close]);

  const confirm = useCallback(async () => {
    if (busy) return;
    if (!onConfirm) return finish(true);
    setBusy(true);
    try {
      const result = await onConfirm();
      if (result === false) return setBusy(false); // stay open, e.g. the server refused
      finish(true);
    } catch {
      setBusy(false);
    }
  }, [busy, onConfirm, finish]);

  useEffect(() => {
    // dangerous actions start on Cancel, so pressing Enter by habit never deletes anything
    (tone === 'danger' && !alert ? cancelRef : okRef).current?.focus();
    const key = (e) => {
      if (e.key === 'Escape' && !busy) { e.preventDefault(); finish(false); }
    };
    window.addEventListener('keydown', key);
    const lock = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', key); document.body.style.overflow = lock; };
  }, [tone, alert, busy, finish]);

  return createPortal(
    <div className={`cfm-backdrop ${leaving ? 'leaving' : ''}`} onMouseDown={(e) => e.target === e.currentTarget && !busy && finish(false)}>
      <div className={`cfm cfm-${tone}`} role={alert ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby="cfm-title" aria-describedby="cfm-msg">
        <button type="button" className="cfm-x" onClick={() => !busy && finish(false)} aria-label="Close"><X size={18} /></button>
        <div className="cfm-icon"><Icon size={26} /></div>
        <h3 id="cfm-title">{title}</h3>
        {message && <p id="cfm-msg">{message}</p>}
        {details && <div className="cfm-details">{details}</div>}
        <div className="cfm-actions">
          {extra && <button type="button" className="btn btn-light cfm-extra" disabled={busy} onClick={() => { finish(false); extra.onClick(); }}>{extra.label}</button>}
          {!alert && <button type="button" ref={cancelRef} className="btn btn-light" disabled={busy} onClick={() => finish(false)}>{cancelText}</button>}
          <button type="button" ref={okRef} className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`} disabled={busy} onClick={confirm}>
            {busy ? <><Loader2 size={16} className="spin" /> Working…</> : okLabel}
          </button>
        </div>
        {!alert && <div className="cfm-hint">Press <kbd>Esc</kbd> to cancel</div>}
      </div>
    </div>,
    document.body
  );
}
