/** Shapes shared by the catalogue routes and the "Add a book" dialog. */

export type CatalogSource = "Open Library" | "Google Books";

/** One printing of a book: what the reader picks, and what gets saved. */
export interface CatalogEdition {
  key: string;
  source: CatalogSource;
  title: string;
  author: string;
  year?: number;
  publisher?: string;
  pageCount?: number;
  isbn?: string;
  /** Small image for lists. */
  coverThumb?: string;
  /** The image that gets downloaded and kept. */
  coverLarge?: string;
  url: string;
}

/** A search hit. Open Library groups printings under a work; Google Books returns printings directly. */
export interface CatalogWork {
  key: string;
  source: CatalogSource;
  title: string;
  author: string;
  year?: number;
  subjects?: string[];
  pageCount?: number;
  coverThumb?: string;
  editionCount?: number;
  /** Open Library work id, such as OL59048W, for listing its editions. */
  workId?: string;
  /** Set when the search already pins down one printing (an ISBN, or a Google volume). */
  edition?: CatalogEdition;
  url: string;
}

export interface SearchResponse {
  results: CatalogWork[];
  /** "off" means no Google Books key is configured. */
  sources: { openLibrary: "ok" | "failed"; googleBooks: "ok" | "failed" | "off" };
}

export interface EditionsResponse {
  editions: CatalogEdition[];
}

/** An ISBN-10 or ISBN-13, ignoring spaces and hyphens. */
export function asIsbn(q: string): string | null {
  const s = q.replace(/[\s-]/g, "").toUpperCase();
  return /^(\d{9}[\dX]|\d{13})$/.test(s) ? s : null;
}
