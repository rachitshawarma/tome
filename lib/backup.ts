import type { Book, BookExtras, BookNotes, ConfirmedTrack, KindredBook } from "./types";
import { MOODS, type Mood } from "./music/tracks";
import { forgetNotes, normalizeNotes } from "./notes";
import { getStorage } from "./storage";

/**
 * A backup is one JSON file holding every book and every photo (as base64), so it can
 * be kept anywhere and brought back on another browser.
 */
interface BackupFile {
  app: "tome";
  /** 1 had no notes; 2 adds them; 3 adds kindred books, moods and playlists. */
  version: 1 | 2 | 3;
  exportedAt: string;
  books: Book[];
  notes?: BookNotes[];
  extras?: BookExtras[];
  images: { id: string; type: string; data: string }[];
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",", 2)[1] ?? "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function base64ToBlob(data: string, type: string): Blob {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function exportBackup(): Promise<{ blob: Blob; filename: string; books: number }> {
  const s = await getStorage();
  const [books, images, allNotes, allExtras] = await Promise.all([s.listBooks(), s.listImages(), s.listNotes(), s.listExtras()]);
  const ids = new Set(books.map((b) => b.id));
  const notes = allNotes.filter((n) => ids.has(n.bookId));
  const extras = allExtras.filter((x) => ids.has(x.bookId));
  // Only photos that a book or its pages still use.
  const used = new Set(
    [
      ...books.flatMap((b) => [b.coverImageId, b.coverPhotoId, b.spinePhotoId]),
      ...notes.flatMap((n) => n.pages.flatMap((p) => p.pictures?.map((x) => x.imageId) ?? [])),
    ].filter(Boolean),
  );
  const file: BackupFile = {
    app: "tome",
    version: 3,
    exportedAt: new Date().toISOString(),
    books,
    notes,
    extras,
    images: await Promise.all(
      images.filter((i) => used.has(i.id)).map(async (i) => ({ id: i.id, type: i.blob.type || "image/jpeg", data: await blobToBase64(i.blob) })),
    ),
  };
  const day = new Date().toISOString().slice(0, 10);
  return {
    blob: new Blob([JSON.stringify(file)], { type: "application/json" }),
    filename: `tome-backup-${day}.json`,
    books: books.length,
  };
}

const isStr = (v: unknown): v is string => typeof v === "string";

/** Checks a book from a file, keeping only fields of the right type. */
function cleanBook(raw: unknown): Book | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  if (!isStr(b.id) || !isStr(b.title) || !b.title.trim()) return null;
  const optStr = (k: string) => (isStr(b[k]) ? (b[k] as string) : undefined);
  const optNum = (k: string) => (typeof b[k] === "number" && Number.isFinite(b[k]) ? (b[k] as number) : undefined);
  const book: Book = {
    ...(b as unknown as Book),
    id: b.id,
    title: b.title,
    author: optStr("author") ?? "",
    status: b.status === "toread" ? "toread" : "read",
    createdAt: optNum("createdAt") ?? Date.now(),
    year: optNum("year"),
    pageCount: optNum("pageCount"),
    coverAspect: optNum("coverAspect"),
    spineAspect: optNum("spineAspect"),
    subjects: Array.isArray(b.subjects) ? b.subjects.filter(isStr) : undefined,
  };
  return book;
}

export async function importBackup(file: File): Promise<{ books: number; images: number }> {
  let data: Partial<BackupFile>;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error("That file isn't a Tome backup.");
  }
  if (data?.app !== "tome" || !Array.isArray(data.books)) throw new Error("That file isn't a Tome backup.");
  if (data.version !== 1 && data.version !== 2 && data.version !== 3) throw new Error("That backup comes from a newer version of Tome.");

  const books = data.books.map(cleanBook).filter((b): b is Book => !!b);
  const s = await getStorage();
  let images = 0;
  for (const img of data.images ?? []) {
    if (!isStr(img?.id) || !isStr(img.data)) continue;
    await s.putImage(base64ToBlob(img.data, isStr(img.type) && img.type.startsWith("image/") ? img.type : "image/jpeg"), img.id);
    images++;
  }
  // Books with the same id are replaced by the backup's copy; everything else is kept.
  await s.saveBooks(books);
  const ids = new Set(books.map((b) => b.id));
  for (const raw of Array.isArray(data.notes) ? data.notes : []) {
    if (!raw || !isStr(raw.bookId) || !ids.has(raw.bookId) || !Array.isArray(raw.pages)) continue;
    const pages = raw.pages.filter(
      (p) => p && isStr(p.id) && ["why", "lines", "review", "pictures", "changed"].includes(p.section),
    );
    await s.saveNotes(normalizeNotes(raw.bookId, { ...raw, pages }));
  }
  for (const raw of Array.isArray(data.extras) ? data.extras : []) {
    const x = cleanExtras(raw, ids);
    if (x) await s.saveExtras(x);
  }
  forgetNotes([...ids]);
  return { books: books.length, images };
}

const isWebLink = (v: unknown): v is string => {
  if (!isStr(v)) return false;
  try {
    return ["http:", "https:"].includes(new URL(v).protocol);
  } catch {
    return false;
  }
};

function cleanExtras(raw: unknown, ids: Set<string>): BookExtras | null {
  const r = raw as Partial<BookExtras> | null;
  if (!r || !isStr(r.bookId) || !ids.has(r.bookId)) return null;
  const mood = (m: unknown): m is Mood => MOODS.includes(m as Mood);
  const out: BookExtras = { bookId: r.bookId };
  if (mood(r.mood)) out.mood = r.mood;
  if (isWebLink(r.playlistLink)) out.playlistLink = r.playlistLink;
  const p = r.playlist;
  if (p && mood(p.mood) && Array.isArray(p.tracks)) {
    const tracks = p.tracks.filter(
      (t): t is ConfirmedTrack => !!t && isStr(t.title) && isStr(t.artist) && isWebLink(t.appleUrl),
    );
    out.playlist = { mood: p.mood, tracks, round: Number(p.round) || 0, at: Number(p.at) || Date.now() };
  }
  const k = r.kindred;
  if (k && Array.isArray(k.candidates)) {
    const candidates = k.candidates.filter(
      (c): c is KindredBook =>
        !!c && isStr(c.title) && isStr(c.author) && isStr(c.reason) && !!c.source && isWebLink(c.source.url),
    );
    out.kindred = { candidates, round: Number(k.round) || 0, at: Number(k.at) || Date.now() };
  }
  return out;
}
