/** A phone or tablet with nothing but its screen: its keyboard only shows for a text field, and reports every key as an input method would. */
export function isTouchOnly(): boolean {
  if (typeof matchMedia !== 'function') return false;
  return matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
}
