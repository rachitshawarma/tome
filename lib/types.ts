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

// ---- the final spread: kindred books and music ----

export type { Mood } from "./music/tracks";
import type { Mood } from "./music/tracks";

/** A book found in Open Library that shares subjects or an author with one on the shelf. */
export interface KindredBook {
  title: string;
  author: string;
  year?: number;
  coverUrl?: string;
  subjects?: string[];
  /** One line on why: "Also by Jane Austen", "Kindred in Gothic fiction and Vampires". */
  reason: string;
  /** "author" or "subject", so a page can keep a balance of both. */
  via: "author" | "subject";
  source: BookSource;
}

/** A track confirmed with the iTunes Search API. */
export interface ConfirmedTrack {
  title: string;
  artist: string;
  appleUrl: string;
  /** As iTunes names it (often fuller, with the performer for classical pieces). */
  itunesTitle?: string;
  itunesArtist?: string;
}

/** What the last pages of a book remember: made once, kept, and refreshed on request. */
export interface BookExtras {
  bookId: string;
  kindred?: { candidates: KindredBook[]; round: number; at: number };
  mood?: Mood;
  playlist?: { mood: Mood; tracks: ConfirmedTrack[]; round: number; at: number };
  /** A playlist link the reader pasted. */
  playlistLink?: string;
}
