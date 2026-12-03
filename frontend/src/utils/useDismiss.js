import { useEffect, useRef } from 'react';

/**
 * Close a pop-out menu the way people expect on phones and tablets:
 * a tap outside it, scrolling the page, the Esc key, rotating / resizing the screen.
 * `refs` are the elements that count as "inside" (the menu and the button that opens it).
 */
export default function useDismiss(open, close, refs = [], { scroll = true } = {}) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open) return undefined;
    const inside = (t) => refs.some((r) => r.current && r.current.contains(t));
    const onDown = (e) => { if (!inside(e.target)) closeRef.current(); };
    const onKey = (e) => { if (e.key === 'Escape') closeRef.current(); };
    const startY = window.scrollY;
    const onScroll = () => { if (Math.abs(window.scrollY - startY) > 24) closeRef.current(); };
    const onResize = () => closeRef.current();
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    if (scroll) window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('orientationchange', onResize);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
}
