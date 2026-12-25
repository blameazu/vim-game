/** A short name for an English text (FNV-1a), so the built Chinese file need not repeat every text. The build checks that no two are the same. */
export function shortKey(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}
