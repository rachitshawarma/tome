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
  /** The spine's colour; with cover art, the colour the art is softened towards. */
  background: string;
  /** "cover": a strip of the cover's own art behind the lettering. "plain": colour only. */
  art?: "cover" | "plain";
  /** Where the strip is taken from, 0 (left edge of the cover) to 1 (right edge). */
  artPosition?: number;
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
  /** Dominant colour of the cover, used for the back of the book. */
  coverColor?: string;
  /** Average colour of the cover's left edge, where a real spine would continue it. */
  coverEdgeColor?: string;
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

export type SectionId = "why" | "lines" | "review" | "pictures" | "changed";

export interface Quote {
  id: string;
  text: string;
  /** Page or chapter, if the reader notes it. */
  where?: string;
}

export interface PictureNote {
  id: string;
  imageId: string;
  caption?: string;
}

/** One writing page. A section starts with one page and grows when the reader adds more. */
export interface NotePage {
  id: string;
  section: SectionId;
  /** "Why I picked it up", "My review", "What changed in me". */
  text?: string;
  /** "Lines I kept". */
  quotes?: Quote[];
  /** "Pictures": at most two per page. */
  pictures?: PictureNote[];
}

/** Everything written in a book, kept apart from the book so typing doesn't redraw the shelves. */
export interface BookNotes {
  bookId: string;
  pages: NotePage[];
  updatedAt: number;
}
