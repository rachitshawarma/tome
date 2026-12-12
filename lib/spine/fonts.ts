import type { SpineFont } from "../types";

export interface FontInfo {
  css: string;
  /** Average glyph width as a fraction of font size, used to fit titles. */
  widthFactor: number;
  /** Whether a real bold is available (otherwise weight is fixed at 400). */
  hasBold: boolean;
}

export const SPINE_FONTS: Record<SpineFont, FontInfo> = {
  "IM Fell English": { css: "var(--font-im-fell), serif", widthFactor: 0.48, hasBold: false },
  "EB Garamond": { css: "var(--font-eb-garamond), serif", widthFactor: 0.47, hasBold: true },
  "Cormorant Garamond": { css: "var(--font-cormorant), serif", widthFactor: 0.44, hasBold: true },
  "Playfair Display": { css: "var(--font-playfair), serif", widthFactor: 0.53, hasBold: true },
  "Libre Caslon Text": { css: "var(--font-caslon), serif", widthFactor: 0.55, hasBold: true },
  "Old Standard TT": { css: "var(--font-old-standard), serif", widthFactor: 0.52, hasBold: true },
  Cinzel: { css: "var(--font-cinzel), serif", widthFactor: 0.62, hasBold: true },
  UnifrakturMaguntia: { css: "var(--font-fraktur), serif", widthFactor: 0.48, hasBold: false },
  "Abril Fatface": { css: "var(--font-abril), serif", widthFactor: 0.55, hasBold: false },
  Oswald: { css: "var(--font-oswald), sans-serif", widthFactor: 0.42, hasBold: true },
  "Bebas Neue": { css: "var(--font-bebas), sans-serif", widthFactor: 0.38, hasBold: false },
  "Josefin Sans": { css: "var(--font-josefin), sans-serif", widthFactor: 0.52, hasBold: true },
  Montserrat: { css: "var(--font-montserrat), sans-serif", widthFactor: 0.6, hasBold: true },
  "Special Elite": { css: "var(--font-special-elite), monospace", widthFactor: 0.6, hasBold: false },
  Caveat: { css: "var(--font-caveat), cursive", widthFactor: 0.4, hasBold: true },
};

export const SPINE_FONT_NAMES = Object.keys(SPINE_FONTS) as SpineFont[];
