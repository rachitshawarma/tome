import type { Book } from "./types";
import { clamp, SPINE_GAP, SPINE_MAX_H, shelfScale, spineHeightFactor, spineWidth } from "./dims";

/**
 * The library wall: one walnut bookcase as big as the room, divided into bays (columns)
 * of racks (shelves). The books fill a block of racks in the middle; empty racks surround
 * them on every side, so the case reads as a whole wall that the view can glide over.
 * Everything here is plain geometry in "wall pixels", before the camera's zoom.
 */

export interface WallMetrics {
  /** Spine scale: smaller books on smaller screens. */
  scale: number;
  /** Height of the space a book stands in. */
  rowH: number;
  /** Room above the tallest book. */
  headroom: number;
  board: number;
  rackH: number;
  /** Width of the books' space in one bay. */
  bayInner: number;
  /** Upright between two bays. */
  upright: number;
  /** The case's side panels. */
  side: number;
  crown: number;
  plinth: number;
}

export function wallMetrics(vw: number): WallMetrics {
  const scale = shelfScale(vw);
  const rowH = Math.round(SPINE_MAX_H * scale);
  const headroom = Math.round(clamp(vw * 0.024, 18, 28));
  const board = Math.round(clamp(vw * 0.013, 11, 16));
  const bayInner = vw < 480 ? 290 : vw < 768 ? 400 : 540;
  const upright = Math.round(clamp(vw * 0.014, 10, 18));
  return {
    scale,
    rowH,
    headroom,
    board,
    rackH: headroom + rowH + board,
    bayInner,
    upright,
    side: upright + 10,
    crown: board * 2 + 16,
    plinth: board * 2 + 22,
  };
}

export interface PlacedSpine {
  book: Book;
  width: number;
  height: number;
  /** Left edge, in wall px. */
  x: number;
}

export interface Rack {
  key: string;
  /** Bay (column) and rack (row) in the case. */
  c: number;
  r: number;
  x: number;
  y: number;
  books: PlacedSpine[];
  toRead: boolean;
  /** The first rack of the To-read books carries a small plate. */
  plate?: string;
  /** Where a bookend stands, if the books don't reach the end of the rack. */
  bookend?: number;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Wall {
  m: WallMetrics;
  /** Bays and racks in the whole case. */
  cols: number;
  rows: number;
  W: number;
  H: number;
  racks: Rack[];
  /** The part of the wall that holds books: what the view glides in to. */
  focus: Box;
  bayX: (c: number) => number;
  rackY: (r: number) => number;
}

type Sized = Omit<PlacedSpine, "x">;

const rowWidth = (row: Sized[]) => row.reduce((w, s) => w + s.width, 0) + Math.max(0, row.length - 1) * SPINE_GAP;

/** As many spines per rack as fit in `capacity`. */
function greedy(spines: Sized[], capacity: number): Sized[][] {
  const rows: Sized[][] = [];
  let row: Sized[] = [];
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

/** How much wider a spine may grow to close up a rack. */
const MAX_STRETCH = 0.18;

/**
 * Books fill each rack before the next begins, as in a real library, so every rack but
 * the last is full; the books on a rack are thickened a little (never photographed spines)
 * to close the gap at its end. The last rack's books are held up by a bookend.
 */
export function fillRacks(books: Book[], m: WallMetrics): Sized[][] {
  const spines: Sized[] = books.map((book) => {
    const height = Math.round(SPINE_MAX_H * m.scale * spineHeightFactor(book));
    return { book, width: Math.min(spineWidth(book, height, m.scale), m.bayInner), height };
  });
  if (!spines.length) return [];
  const capacity = m.bayInner;
  const rows = greedy(spines, capacity);
  return rows.map((row, i) => {
    const room = capacity - rowWidth(row);
    const base = row.filter((s) => !s.book.spinePhotoId).reduce((w, s) => w + s.width, 0);
    if (room <= 0 || !base) return row;
    // The last rack keeps its books' own widths unless they can close it entirely.
    if (i === rows.length - 1 && room / base > MAX_STRETCH) return row;
    const f = Math.min(1 + MAX_STRETCH, 1 + room / base);
    let spare = room;
    return row.map((s) => {
      if (s.book.spinePhotoId) return s;
      const w = Math.min(Math.floor(s.width * f), s.width + spare);
      spare -= w - s.width;
      return { ...s, width: w };
    });
  });
}

/** Room a bookend takes at the end of a rack. */
export const BOOKEND_W = 16;

/**
 * Lays out the whole wall for a room of vw × vh. The block of racks holding books is
 * shaped like the screen, so the view can frame it; the case around it has at least one
 * empty bay and rack on every side, and is big enough to fill the screen both when the
 * view is close in and when it shows the whole case.
 */
export function layoutWall(read: Book[], toRead: Book[], vw: number, vh: number): Wall {
  const m = wallMetrics(vw);
  const slots = [
    ...fillRacks(read, m).map((row) => ({ row, toRead: false })),
    ...fillRacks(toRead, m).map((row) => ({ row, toRead: true })),
  ];
  const N = Math.max(1, slots.length);
  const bayW = m.bayInner + m.upright;
  const screen = vw / Math.max(1, vh);

  // How many bays the books spread across: the block closest to the screen's shape.
  let k = 1;
  let best = Infinity;
  for (let kk = 1; kk <= Math.min(N, 6); kk++) {
    const mm = Math.ceil(N / kk);
    const ratio = (kk * bayW) / (mm * m.rackH);
    const score = Math.abs(Math.log(ratio / screen)) + (0.6 * (kk * mm - N)) / N;
    if (score < best) {
      best = score;
      k = kk;
    }
  }
  const mRows = Math.ceil(N / k);

  const width = (cols: number) => 2 * m.side + cols * m.bayInner + (cols - 1) * m.upright;
  const height = (rows: number) => m.crown + rows * m.rackH + m.plinth;

  // The case: an empty bay and rack on every side, then grown until it fills the screen
  // at the books' zoom and has about the screen's shape when seen whole.
  // A grand case even for a few books: at least five bays by five racks (three by six on
  // a phone), with the books' block in the middle.
  const minCols = vw < 480 ? 3 : 5;
  const minRows = vw < 480 ? 6 : 5;
  let cols = Math.max(k + 2, minCols + ((minCols - k) % 2 === 0 ? 0 : 1));
  let rows = Math.max(mRows + 2, minRows);
  const fw = k * bayW + m.upright;
  const fh = mRows * m.rackH;
  const s = booksScale(fw, fh, vw, vh);
  for (let i = 0; i < 12 && width(cols) * s < vw * 1.15; i++) cols += 2;
  for (let i = 0; i < 12 && height(rows) * s < vh * 1.15; i++) rows += 2;
  for (let i = 0; i < 16; i++) {
    const ratio = width(cols) / height(rows);
    if (ratio < screen * 0.88 && cols < 17) cols += 2;
    else if (ratio > screen * 1.14 && rows < 18) rows += 1;
    else break;
  }

  const c0 = Math.floor((cols - k) / 2);
  const r0 = Math.floor((rows - mRows) / 2);
  const bayX = (c: number) => m.side + c * bayW;
  const rackY = (r: number) => m.crown + r * m.rackH;

  let plateDone = false;
  const racks: Rack[] = slots.map(({ row, toRead: tr }, i) => {
    const c = c0 + (i % k);
    const r = r0 + Math.floor(i / k);
    let x = bayX(c);
    const books = row.map((s) => {
      const placed = { ...s, x };
      x += s.width + SPINE_GAP;
      return placed;
    });
    const end = x - SPINE_GAP;
    const rack: Rack = { key: `${c}-${r}`, c, r, x: bayX(c), y: rackY(r), books, toRead: tr };
    if (bayX(c) + m.bayInner - end >= BOOKEND_W + 6) rack.bookend = end + 3;
    if (tr && !plateDone) {
      rack.plate = "To read";
      plateDone = true;
    }
    return rack;
  });

  return {
    m,
    cols,
    rows,
    W: width(cols),
    H: height(rows),
    racks,
    focus: { x: bayX(c0) - m.upright, y: rackY(r0), w: fw + m.upright, h: fh },
    bayX,
    rackY,
  };
}

/** The zoom that frames the books: no closer than 1.35×, no further than 0.72× their size. */
export function booksScale(fw: number, fh: number, vw: number, vh: number): number {
  const fit = Math.min(vw / (fw + 48), vh / (fh + 48));
  return clamp(fit, 0.72, 1.35);
}

/** A camera: zoom, and the wall point at the centre of the screen. */
export interface Camera {
  s: number;
  cx: number;
  cy: number;
}

export function wholeCamera(wall: Wall, vw: number, vh: number): Camera {
  return { s: Math.min(vw / wall.W, vh / wall.H), cx: wall.W / 2, cy: wall.H / 2 };
}

/** Close in on the books; if they don't all fit, start from the first of them. */
export function booksCamera(wall: Wall, vw: number, vh: number): Camera {
  const f = wall.focus;
  const s = booksScale(f.w, f.h, vw, vh);
  const cx = f.w * s <= vw ? f.x + f.w / 2 : f.x + vw / (2 * s) - 12 / s;
  const cy = f.h * s <= vh ? f.y + f.h / 2 : f.y + vh / (2 * s) - 24 / s;
  return { s, cx, cy };
}

/** Centre one book, at the books' zoom. */
export function bookCamera(wall: Wall, id: string, vw: number, vh: number): Camera | null {
  for (const rack of wall.racks) {
    const b = rack.books.find((p) => p.book.id === id);
    if (b) {
      const s = Math.max(booksScale(wall.focus.w, wall.focus.h, vw, vh), 0.9);
      return { s, cx: b.x + b.width / 2, cy: rack.y + wall.m.headroom + wall.m.rowH / 2 };
    }
  }
  return null;
}
