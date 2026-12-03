// Copies each column heading onto its cells (data-label) so tables can turn into labelled cards
// on narrow screens instead of scrolling sideways. See "responsive tables" in styles/polish.css.
// Speed (INP): rows already labelled for the current headings are skipped, and typing (text changes)
// does not trigger a pass, so big tables don't slow down every keystroke.
const done = new WeakMap(); // <tr> -> headings key it was labelled with

function label() {
  document.querySelectorAll('.table-wrap > table.table').forEach((table) => {
    const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    const key = `${heads.join('\u0001')}|`;
    table.querySelectorAll('tbody tr').forEach((tr) => {
      const rowKey = key + tr.children.length;
      if (done.get(tr) === rowKey) return;
      [...tr.children].forEach((td, i) => {
        if (td.dataset.label !== (heads[i] || '')) td.dataset.label = heads[i] || '';
      });
      done.set(tr, rowKey);
    });
  });
}

export function watchTables(root) {
  let queued = false;
  new MutationObserver((records) => {
    if (queued || !records.some((r) => r.addedNodes.length)) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; label(); });
  }).observe(root, { childList: true, subtree: true });
}
