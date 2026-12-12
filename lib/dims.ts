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

const rowWidth = (row: PlacedSpine[]) => row.reduce((w, s) => w + s.width, 0) + Math.max(0, row.length - 1) * SPINE_GAP;

/** Greedy fill: as many spines per shelf as fit in `capacity`. */
function greedy(spines: PlacedSpine[], capacity: number): PlacedSpine[][] {
  const rows: PlacedSpine[][] = [];
  let row: PlacedSpine[] = [];
  let used = 0;
  for (const s of spines) {
    const add = (row.length ? SPINE_GAP : 0) + s.width;
    if (row.length && used + add > capacity) {
      rows.push(row);
      row = [];
      used = 0;
    }
    row.push(s);
    used += row.length === 1 ? s.width : add;
  }
  if (row.length) rows.push(row);
  return rows;
}

/** How much wider a spine may grow to close up a shelf. */
const MAX_STRETCH = 0.18;
/** The inside width of an empty case, so it still reads as a bookcase. */
export const MIN_SHELF_INNER = 140;

export interface Packing {
  rows: PlacedSpine[][];
  /** Width of the shelves inside the case: the books' own width, never more than was available. */
  inner: number;
}

/**
 * Books on as few shelves as the width allows, spread evenly so every shelf looks full:
 * the case is as wide as its widest shelf (not the whole page), the books are shared out
 * so the last shelf isn't left nearly empty, and whatever room remains on a shelf is taken
 * up by thickening its books a little (photographed spines keep their real width).
 */
export function packShelves(books: Book[], available: number): Packing {
  const scale = shelfScale(available);
  const spines: PlacedSpine[] = books.map((book) => {
    const height = Math.round(SPINE_MAX_H * scale * spineHeightFactor(book));
    return { book, width: spineWidth(book, height, scale), height };
  });
  if (!spines.length) return { rows: [], inner: MIN_SHELF_INNER };

  const count = greedy(spines, available).length;
  let rows: PlacedSpine[][];
  if (count === 1) {
    rows = [spines];
  } else {
    // The narrowest shelf width that still needs no more shelves.
    const total = rowWidth(spines);
    let lo = Math.max(Math.ceil(total / count), ...spines.map((s) => s.width));
    let hi = Math.floor(available);
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (greedy(spines, mid).length <= count) hi = mid;
      else lo = mid + 1;
    }
    rows = greedy(spines, hi);
    // Even out the ends: pass books down while that brings neighbouring shelves closer.
    for (let pass = 0; pass < 3; pass++) {
      for (let i = rows.length - 1; i > 0; i--) {
        while (rows[i - 1].length > 1) {
          const moving = rows[i - 1][rows[i - 1].length - 1];
          const before = Math.abs(rowWidth(rows[i - 1]) - rowWidth(rows[i]));
          const after = Math.abs(rowWidth(rows[i - 1]) - moving.width - (rowWidth(rows[i]) + moving.width));
          if (after >= before || rowWidth(rows[i]) + moving.width + SPINE_GAP > hi) break;
          rows[i - 1].pop();
          rows[i].unshift(moving);
        }
      }
    }
  }

  const inner = Math.min(available, Math.max(...rows.map(rowWidth)));
  // Close up each shelf by thickening its books, within reason.
  rows = rows.map((row) => {
    const room = inner - rowWidth(row);
    const stretchable = row.filter((s) => !s.book.spinePhotoId);
    const base = stretchable.reduce((w, s) => w + s.width, 0);
    if (room <= 0 || !base) return row;
    const f = Math.min(1 + MAX_STRETCH, 1 + room / base);
    let spare = room;
    const out = row.map((s) => {
      if (s.book.spinePhotoId) return s;
      const w = Math.min(Math.floor(s.width * f), s.width + spare);
      spare -= w - s.width;
      return { ...s, width: w };
    });
    // Rounding leaves a pixel or two; give them to the first books.
    for (let i = 0; spare > 0 && i < out.length; i++) {
      if (out[i].book.spinePhotoId || out[i].width >= Math.floor(row[i].width * (1 + MAX_STRETCH))) continue;
      out[i] = { ...out[i], width: out[i].width + 1 };
      spare--;
    }
    return out;
  });
  return { rows, inner };
}

/** Shelves shared evenly between cases of at most `perCase`: six shelves make two cases of three. */
export function splitIntoCases<T>(rows: T[], perCase: number): T[][] {
  if (!rows.length) return [[]];
  const cases = Math.ceil(rows.length / perCase);
  const each = Math.ceil(rows.length / cases);
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += each) out.push(rows.slice(i, i + each));
  return out;
}
