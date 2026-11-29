import { Font } from '@react-pdf/renderer';
import { FONT_FILES, type FontFile } from './fonts';
import type { FontFamily } from './tokens';

let registered: string | null = null;

/**
 * Register the Noto fonts with react-pdf. In the browser the Vite asset URL is
 * used; Node (tests, the fixture script) passes a resolver to a file on disk.
 */
export function registerPdfFonts(resolve: (file: FontFile) => string = (f) => f.src): void {
  const key = resolve(FONT_FILES.NotoSans[0]);
  if (registered === key) return;
  for (const family of Object.keys(FONT_FILES) as FontFamily[]) {
    Font.register({
      family,
      fonts: FONT_FILES[family].map((f) => ({ src: resolve(f), fontWeight: f.fontWeight, fontStyle: f.fontStyle })),
    });
  }
  // CV lines are prose: never split a word with a hyphen the person did not write.
  Font.registerHyphenationCallback((word) => [word]);
  registered = key;
}
