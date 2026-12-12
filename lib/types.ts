export type ShelfStatus = "read" | "toread";

export type SpineFont =
  | "IM Fell English"
  | "EB Garamond"
  | "Cormorant Garamond"
  | "Playfair Display"
  | "Libre Caslon Text"
  | "Old Standard TT"
  | "Cinzel"
  | "UnifrakturMaguntia"
  | "Abril Fatface"
  | "Oswald"
  | "Bebas Neue"
  | "Josefin Sans"
  | "Montserrat"
  | "Special Elite"
  | "Caveat";

export type LetterCase = "upper" | "title" | "lower";

export interface SpineStyle {
  font: SpineFont;
  weight: 400 | 700;
  letterCase: LetterCase;
  textColor: string;
  background: string;
}

export interface Book {
  id: string;
  title: string;
  author: string;
  year?: number;
  pageCount?: number;
  subjects?: string[];
  isbn?: string;
  publisher?: string;
  /** Cover width / height, when known. */
  coverAspect?: number;
  status: ShelfStatus;
  createdAt: number;
  /** User override; otherwise the default style is computed. */
  spineStyle?: SpineStyle;
  /** True for the bundled sample books, so they can be removed together. */
  sample?: boolean;
}
