// Printing and saving a sheet: the only part of src/print that touches the DOM.
import { type Sheet } from '../contracts';

export const PRINT_HOST_ID = 'unfold-print-sheet';
export const PRINT_STYLE_ID = 'unfold-print-style';

/** How long a printed sheet may stay in the page, hidden, when nothing else has removed it. */
const STALE_MS = 10 * 60 * 1000;

let cleanUp: (() => void) | null = null;

/** The rules that print the sheet alone, one page, at true size. Exported for the checks. */
export function printCss(widthMm: number, heightMm: number): string {
  const w = `${widthMm}mm`;
  const h = `${heightMm}mm`;
  // the holder is a hair shorter than the page so that rounding can never start a second one;
  // the drawing inside keeps its true size and loses only white margin
  const holder = `${heightMm - 0.5}mm`;
  return [
    `#${PRINT_HOST_ID} { display: none; }`,
    `@page { size: ${w} ${h}; margin: 0; }`,
    '@media print {',
    `  html, body { width: ${w} !important; height: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; border: 0 !important; background: #ffffff !important; overflow: visible !important; }`,
    `  body > *:not(#${PRINT_HOST_ID}) { display: none !important; }`,
    `  #${PRINT_HOST_ID} { display: block !important; position: static !important; width: ${w}; height: ${holder}; margin: 0; padding: 0; overflow: hidden; break-inside: avoid; page-break-inside: avoid; -webkit-print-color-adjust: exact; print-color-adjust: exact; }`,
    `  #${PRINT_HOST_ID} > svg { display: block; width: ${w}; height: ${h}; margin: 0; }`,
    '}',
  ].join('\n');
}

/**
 * Prints the sheet alone, at true size. The sheet is put into the page itself, hidden on screen,
 * and print rules hide everything else: a hidden frame does not print in Chrome on Android.
 *
 * The sheet stays in the page, still hidden, after the print window closes, until the visitor
 * next touches the page or a key, or ten minutes pass: on a phone the print window can ask the
 * page to draw itself again when the paper is changed (assumed, not tested on a phone), and the
 * sheet has to be there when it does.
 */
export function printSheet(sheet: Sheet): void {
  readySheet(sheet);
  window.print();
}

/**
 * Puts the sheet into the page, hidden on screen and alone in print, without opening the print
 * window: for the browser's own Print (Ctrl+P, the menu, Share on a phone), which the page hears
 * of only through `beforeprint`. The same clean-up as `printSheet`.
 */
export function readySheet(sheet: Sheet): void {
  cleanUp?.();

  const host = document.createElement('div');
  host.id = PRINT_HOST_ID;
  host.setAttribute('aria-hidden', 'true');
  host.innerHTML = sheet.svg;
  const style = document.createElement('style');
  style.id = PRINT_STYLE_ID;
  style.textContent = printCss(sheet.widthMm, sheet.heightMm);
  document.head.appendChild(style);
  document.body.appendChild(host);

  let timer: ReturnType<typeof setTimeout> | undefined;
  const remove = (): void => {
    if (timer !== undefined) clearTimeout(timer);
    window.removeEventListener('afterprint', printed);
    window.removeEventListener('pointerdown', remove, true);
    window.removeEventListener('keydown', remove, true);
    host.remove();
    style.remove();
    if (cleanUp === remove) cleanUp = null;
  };
  const printed = (): void => {
    window.removeEventListener('afterprint', printed);
    window.addEventListener('pointerdown', remove, true);
    window.addEventListener('keydown', remove, true);
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(remove, STALE_MS);
  };
  cleanUp = remove;
  window.addEventListener('afterprint', printed);
  // if afterprint never comes, the sheet still goes in the end
  timer = setTimeout(remove, 2 * STALE_MS);
}

/** Takes a readied sheet out of the page again, if one is there. */
export function clearSheet(): void {
  cleanUp?.();
}

/** Saves the sheet as an SVG file. */
export function saveSvg(sheet: Sheet, filename: string): void {
  const file = `<?xml version="1.0" encoding="UTF-8"?>\n${sheet.svg}\n`;
  const url = URL.createObjectURL(new Blob([file], { type: 'image/svg+xml;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // the download reads the address after the click returns, so it is let go a little later
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
