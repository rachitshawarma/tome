/** Browser-side image work: colours, sizes and straightening photos. */

export interface Point {
  x: number;
  y: number;
}

/** Decodes a photo, honouring its EXIF orientation, optionally shrinking it so its long side is at most `maxLong`. */
export async function loadBitmap(blob: Blob, maxLong?: number): Promise<ImageBitmap> {
  const full = await createImageBitmap(blob, { imageOrientation: "from-image" });
  if (!maxLong || Math.max(full.width, full.height) <= maxLong) return full;
  const s = maxLong / Math.max(full.width, full.height);
  const small = await createImageBitmap(full, {
    resizeWidth: Math.round(full.width * s),
    resizeHeight: Math.round(full.height * s),
    resizeQuality: "high",
  });
  full.close();
  return small;
}

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function toBlob(c: HTMLCanvasElement, quality = 0.88): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode image"))), "image/jpeg", quality),
  );
}

const hex = (r: number, g: number, b: number) =>
  "#" + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("").toUpperCase();

/**
 * The colour a person would call "the colour of the cover": the largest group of similar
 * pixels, nudged towards colourful ones so a thin white border doesn't win.
 */
export function dominantColor(img: CanvasImageSource & { width: number; height: number }): string {
  const w = 48;
  const h = Math.max(8, Math.round((48 * img.height) / img.width));
  const c = canvas(w, h);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const light = (max + min) / 510;
    // Near-white and near-black pixels count for less; saturated ones for more.
    const weight = (0.35 + sat) * (light > 0.94 || light < 0.05 ? 0.3 : 1);
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bucket.n += weight;
    bucket.r += r * weight;
    bucket.g += g * weight;
    bucket.b += b * weight;
    buckets.set(key, bucket);
  }
  let best = { n: 0, r: 0, g: 0, b: 0 };
  // Merge each bucket with its neighbours so a gradient isn't split into many small groups.
  for (const [key, b] of buckets) {
    let n = 0;
    const kr = key >> 8, kg = (key >> 4) & 15, kb = key & 15;
    for (let dr = -1; dr <= 1; dr++)
      for (let dg = -1; dg <= 1; dg++)
        for (let db = -1; db <= 1; db++) {
          const r = kr + dr, g = kg + dg, bl = kb + db;
          if (r < 0 || g < 0 || bl < 0 || r > 15 || g > 15 || bl > 15) continue;
          n += buckets.get((r << 8) | (g << 4) | bl)?.n ?? 0;
        }
    // The group's size decides; the colour is the centre bucket's own average.
    if (n > best.n) best = { n, r: b.r / b.n, g: b.g / b.n, b: b.b / b.n };
  }
  return best.n ? hex(best.r, best.g, best.b) : "#7A6A58";
}

/** Average colour of a vertical band of the image centred at `pos` (0 = left edge, 1 = right). */
export function stripColor(img: CanvasImageSource & { width: number; height: number }, pos: number, band = 0.08): string {
  const w = 60;
  const h = Math.max(8, Math.round((60 * img.height) / img.width));
  const c = canvas(w, h);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const half = Math.max(1, Math.round((band * w) / 2));
  const mid = Math.round(Math.min(1, Math.max(0, pos)) * (w - 1));
  const x0 = Math.max(0, Math.min(w - 2 * half, mid - half));
  const { data } = ctx.getImageData(x0, 0, 2 * half, h);
  let r = 0, g = 0, b = 0;
  const n = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
  }
  return hex(r / n, g / n, b / n);
}

/** Up to `count` clearly different colours from an image, most common first. */
export function palette(img: CanvasImageSource & { width: number; height: number }, count = 5): string[] {
  const w = 48;
  const h = Math.max(8, Math.round((48 * img.height) / img.width));
  const c = canvas(w, h);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += 4) {
    const key = ((data[i] >> 5) << 6) | ((data[i + 1] >> 5) << 3) | (data[i + 2] >> 5);
    const bk = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bk.n++;
    bk.r += data[i];
    bk.g += data[i + 1];
    bk.b += data[i + 2];
    buckets.set(key, bk);
  }
  const ranked = [...buckets.values()].sort((a, b) => b.n - a.n).map((b) => [b.r / b.n, b.g / b.n, b.b / b.n]);
  const out: number[][] = [];
  for (const c of ranked) {
    if (out.every((o) => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) > 60)) out.push(c);
    if (out.length >= count) break;
  }
  return out.map(([r, g, b]) => hex(r, g, b));
}

/** Facts about a cover that the book keeps: its proportions, main colour and left-edge colour. */
export async function describeImage(blob: Blob): Promise<{ aspect: number; color: string; edge: string }> {
  const bmp = await loadBitmap(blob, 400);
  try {
    return { aspect: bmp.width / bmp.height, color: dominantColor(bmp), edge: stripColor(bmp, 0.03) };
  } finally {
    bmp.close();
  }
}

/**
 * Maps the unit square onto a quadrilateral (corners in order: top-left, top-right,
 * bottom-right, bottom-left). Returns a function from (u, v) to image coordinates.
 */
export function squareToQuad([p0, p1, p2, p3]: Point[]) {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, dx3 = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, dy3 = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = det ? (dx3 * dy2 - dx2 * dy3) / det : 0;
  const h = det ? (dx1 * dy3 - dx3 * dy1) / det : 0;
  const a = p1.x - p0.x + g * p1.x, b = p3.x - p0.x + h * p3.x, c = p0.x;
  const d = p1.y - p0.y + g * p1.y, e = p3.y - p0.y + h * p3.y, f = p0.y;
  return (u: number, v: number): Point => {
    const w = g * u + h * v + 1;
    return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w };
  };
}

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Width / height of the flattened quadrilateral, from the average lengths of opposite sides. */
export function quadAspect(q: Point[]): number {
  const w = (dist(q[0], q[1]) + dist(q[3], q[2])) / 2;
  const h = (dist(q[0], q[3]) + dist(q[1], q[2])) / 2;
  return h > 0 ? w / h : 1;
}

export interface SourcePixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Reads a bitmap's pixels once, so repeated previews don't redo it. */
export function sourcePixels(src: ImageBitmap): SourcePixels {
  const sc = canvas(src.width, src.height);
  const sctx = sc.getContext("2d", { willReadFrequently: true })!;
  sctx.drawImage(src, 0, 0);
  return { data: sctx.getImageData(0, 0, src.width, src.height).data, width: src.width, height: src.height };
}

/**
 * Straightens the part of `src` inside quad `q` (in src pixels) into a rectangle whose
 * long side is at most `maxLong`. Bilinear sampling keeps lettering crisp.
 */
export function warpQuad(src: SourcePixels, q: Point[], maxLong: number): HTMLCanvasElement {
  const aspect = quadAspect(q);
  const natural = Math.max((dist(q[0], q[1]) + dist(q[3], q[2])) / 2, (dist(q[0], q[3]) + dist(q[1], q[2])) / 2);
  const long = Math.max(8, Math.min(maxLong, Math.round(natural)));
  const W = Math.max(1, Math.round(aspect >= 1 ? long : long * aspect));
  const H = Math.max(1, Math.round(aspect >= 1 ? long / aspect : long));

  const s = src.data;
  const sw = src.width, sh = src.height;

  const out = canvas(W, H);
  const octx = out.getContext("2d")!;
  const img = octx.createImageData(W, H);
  const o = img.data;
  const map = squareToQuad(q);

  for (let j = 0; j < H; j++) {
    const v = (j + 0.5) / H;
    for (let i = 0; i < W; i++) {
      const { x, y } = map((i + 0.5) / W, v);
      const fx = Math.min(Math.max(x - 0.5, 0), sw - 1.001);
      const fy = Math.min(Math.max(y - 0.5, 0), sh - 1.001);
      const x0 = fx | 0, y0 = fy | 0;
      const ax = fx - x0, ay = fy - y0;
      const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4;
      const k = (j * W + i) * 4;
      for (let ch = 0; ch < 3; ch++) {
        const top = s[i00 + ch] + (s[i10 + ch] - s[i00 + ch]) * ax;
        const bot = s[i01 + ch] + (s[i11 + ch] - s[i01 + ch]) * ax;
        o[k + ch] = top + (bot - top) * ay;
      }
      o[k + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return out;
}

export async function warpToBlob(src: SourcePixels, q: Point[], maxLong: number) {
  const c = warpQuad(src, q, maxLong);
  return { blob: await toBlob(c), aspect: c.width / c.height };
}

/** A photo resized so its long side is at most `maxLong`, as a JPEG, for keeping in a book. */
export async function shrinkPhoto(blob: Blob, maxLong = 1600): Promise<{ blob: Blob; aspect: number }> {
  const bmp = await loadBitmap(blob, maxLong);
  try {
    const c = canvas(bmp.width, bmp.height);
    c.getContext("2d")!.drawImage(bmp, 0, 0);
    return { blob: await toBlob(c, 0.86), aspect: bmp.width / bmp.height };
  } finally {
    bmp.close();
  }
}
