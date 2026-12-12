import type { Book } from "./types";
import { hashString } from "./color";

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Tallest spine on a laptop-sized shelf, in CSS px. */
export const SPINE_MAX_H = 240;
export const SPINE_GAP = 2;

/** Spine thickness in px at scale 1, from page count. */
export function spineThickness(pageCount?: number): number {
  if (!pageCount || pageCount <= 0) return 30;
  return clamp(14 + pageCount * 0.042, 20, 66);
}

/** Shelf width of a spine: a photographed spine keeps its real proportions, others follow page count. */
export function spineWidth(book: Book, height: number, scale: number): number {
  if (book.spinePhotoId && book.spineAspect) return Math.round(clamp(book.spineAspect * height, 12 * scale, 90 * scale));
  return Math.round(spineThickness(book.pageCount) * scale);
}

/** Spine height as a fraction of SPINE_MAX_H. */
export function spineHeightFactor(book: Book): number {
  const jitter = (hashString(book.id) % 13) / 100; // 0–0.12, so a shelf is not a flat wall
  if (book.coverAspect) {
    // Narrower covers tend to belong to taller books (and vice versa).
    return clamp(0.86 + (0.68 - book.coverAspect) * 0.6 + jitter * 0.5, 0.78, 1);
  }
  return 0.86 + jitter;
}

/** Shrink the whole shelf on narrow screens. */
export function shelfScale(containerWidth: number): number {
  if (containerWidth < 480) return 0.68;
  if (containerWidth < 768) return 0.82;
  return 1;
}

export interface PlacedSpine {
  book: Book;
  width: number;
  height: number;
}

/** Greedy fill: as many spines per shelf as fit in the available width. */
export function packShelves(books: Book[], containerWidth: number): PlacedSpine[][] {
  const scale = shelfScale(containerWidth);
  const rows: PlacedSpine[][] = [];
  let row: PlacedSpine[] = [];
  let used = 0;
  for (const book of books) {
    const height = Math.round(SPINE_MAX_H * scale * spineHeightFactor(book));
    const width = spineWidth(book, height, scale);
    const add = (row.length ? SPINE_GAP : 0) + width;
    if (row.length && used + add > containerWidth) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push({ book, width, height });
    used += row.length === 1 ? width : add;
  }
  if (row.length) rows.push(row);
  return rows;
}
