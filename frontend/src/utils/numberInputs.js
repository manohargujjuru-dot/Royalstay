// Number boxes: no minus sign or "e", and the mouse wheel must not change the value.
const isNumberBox = (el) => el instanceof HTMLInputElement && el.type === 'number';

export function guardNumberInputs() {
  document.addEventListener('keydown', (e) => {
    if (isNumberBox(e.target) && ['-', '+', 'e', 'E'].includes(e.key)) e.preventDefault();
  });
  document.addEventListener('paste', (e) => {
    if (isNumberBox(e.target) && /[-+eE]/.test(e.clipboardData?.getData('text') || '')) e.preventDefault();
  });
  document.addEventListener('wheel', () => {
    if (isNumberBox(document.activeElement)) document.activeElement.blur();
  }, { passive: true });
}
