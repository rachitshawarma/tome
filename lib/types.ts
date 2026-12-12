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
  /** Image ids in storage. The reader's own photos always win over the downloaded cover. */
  coverImageId?: string;
  coverPhotoId?: string;
  spinePhotoId?: string;
  /** Spine photo width / height, so a photographed spine keeps its real proportions. */
  spineAspect?: number;
  /** Dominant colour of the cover, used for the back of the book and the default spine. */
  coverColor?: string;
  /** Where the details came from. */
  source?: BookSource;
  status: ShelfStatus;
  createdAt: number;
  /** User override; otherwise the default style is computed. */
  spineStyle?: SpineStyle;
  /** True for the bundled sample books, so they can be removed together. */
  sample?: boolean;
}

export interface BookSource {
  name: "Open Library" | "Google Books";
  url: string;
}
