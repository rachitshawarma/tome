import type { Book } from "./types";
import { getStorage } from "./storage";

/**
 * A backup is one JSON file holding every book and every photo (as base64), so it can
 * be kept anywhere and brought back on another browser.
 */
interface BackupFile {
  app: "tome";
  version: 1;
  exportedAt: string;
  books: Book[];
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
  const [books, images] = await Promise.all([s.listBooks(), s.listImages()]);
  // Only photos that a book still uses.
  const used = new Set(books.flatMap((b) => [b.coverImageId, b.coverPhotoId, b.spinePhotoId]).filter(Boolean));
  const file: BackupFile = {
    app: "tome",
    version: 1,
    exportedAt: new Date().toISOString(),
    books,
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
  if (data.version !== 1) throw new Error("That backup comes from a newer version of Tome.");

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
  return { books: books.length, images };
}
