import { useEffect, useRef } from 'react';

/** As a `ref`: what just appeared takes the focus, because the button that opened it is gone. */
export const focusIt = (el: HTMLElement | null): void => el?.focus();

let opened = false;

/**
 * Put it next to a page, with the page as its key. When the control that led here is gone, the focus would
 * fall back to the top of the document and a screen reader would say nothing: the page's title takes it.
 * Pages that give the focus to something of their own (the editor, "Continue") keep it.
 */
export function PageFocus(): null {
  // Opening the site is not a change of page: the browser reads it from the start.
  const first = useRef(!opened);
  useEffect(() => {
    opened = true;
    if (first.current) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    const title = document.querySelector<HTMLElement>('main h1');
    if (!title) return;
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  }, []);
  return null;
}
