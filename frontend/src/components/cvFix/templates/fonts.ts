/**
 * The fonts the CV templates use, from the Noto families (OFL): they cover
 * Turkish (ğ ş ı İ) and Azerbaijani (ə). The same files are embedded in the PDF
 * and loaded with @font-face for the HTML preview, so both draw the same glyphs.
 *
 * The URLs are Vite asset imports: the files are only fetched when the editor
 * page (the only importer) renders.
 */
import sansRegular from '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf?url';
import sansBold from '@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf?url';
import sansItalic from '@expo-google-fonts/noto-sans/400Regular_Italic/NotoSans_400Regular_Italic.ttf?url';
import serifRegular from '@expo-google-fonts/noto-serif/400Regular/NotoSerif_400Regular.ttf?url';
import serifBold from '@expo-google-fonts/noto-serif/700Bold/NotoSerif_700Bold.ttf?url';
import serifItalic from '@expo-google-fonts/noto-serif/400Regular_Italic/NotoSerif_400Regular_Italic.ttf?url';
import type { FontFamily } from './tokens';

export interface FontFile {
  /** URL for the browser (Vite asset). */
  src: string;
  /** Package path, for Node (tests and the fixture script) to resolve on disk. */
  module: string;
  fontWeight: 400 | 700;
  fontStyle: 'normal' | 'italic';
}

export const FONT_FILES: Record<FontFamily, FontFile[]> = {
  NotoSans: [
    { src: sansRegular, module: '@expo-google-fonts/noto-sans/400Regular/NotoSans_400Regular.ttf', fontWeight: 400, fontStyle: 'normal' },
    { src: sansBold, module: '@expo-google-fonts/noto-sans/700Bold/NotoSans_700Bold.ttf', fontWeight: 700, fontStyle: 'normal' },
    { src: sansItalic, module: '@expo-google-fonts/noto-sans/400Regular_Italic/NotoSans_400Regular_Italic.ttf', fontWeight: 400, fontStyle: 'italic' },
  ],
  NotoSerif: [
    { src: serifRegular, module: '@expo-google-fonts/noto-serif/400Regular/NotoSerif_400Regular.ttf', fontWeight: 400, fontStyle: 'normal' },
    { src: serifBold, module: '@expo-google-fonts/noto-serif/700Bold/NotoSerif_700Bold.ttf', fontWeight: 700, fontStyle: 'normal' },
    { src: serifItalic, module: '@expo-google-fonts/noto-serif/400Regular_Italic/NotoSerif_400Regular_Italic.ttf', fontWeight: 400, fontStyle: 'italic' },
  ],
};

/** @font-face rules for the HTML preview. Family names carry a prefix so they
 *  cannot collide with the site's own fonts. */
export function fontFaceCss(): string {
  return (Object.keys(FONT_FILES) as FontFamily[])
    .flatMap((family) =>
      FONT_FILES[family].map(
        (f) =>
          `@font-face{font-family:'CV ${family}';src:url('${f.src}') format('truetype');` +
          `font-weight:${f.fontWeight};font-style:${f.fontStyle};font-display:block;}`,
      ),
    )
    .join('\n');
}

export function cssFamily(family: FontFamily): string {
  return `'CV ${family}', ${family === 'NotoSerif' ? 'Georgia, serif' : 'Arial, sans-serif'}`;
}
