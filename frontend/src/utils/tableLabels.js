// Copies each column heading onto its cells (data-label) so tables can turn into labelled cards
// on narrow screens instead of scrolling sideways. See "responsive tables" in styles/polish.css.
function label() {
  document.querySelectorAll('.table-wrap > table.table').forEach((table) => {
    const heads = [...table.querySelectorAll('thead th')].map((th) => th.textContent.trim());
    table.querySelectorAll('tbody tr').forEach((tr) => {
      [...tr.children].forEach((td, i) => {
        if (td.dataset.label !== (heads[i] || '')) td.dataset.label = heads[i] || '';
      });
    });
  });
}

export function watchTables(root) {
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; label(); });
  }).observe(root, { childList: true, subtree: true, characterData: true });
}
