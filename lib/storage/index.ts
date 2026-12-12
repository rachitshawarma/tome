import type { Book, BookExtras, BookNotes } from "../types";

/**
 * Everything the app knows about persistence. The browser implementation uses
 * IndexedDB; a cloud database can implement the same interface later.
 */
export interface TomeStorage {
  listBooks(): Promise<Book[]>;
  /** Calls back with the full list now and after every change. Returns an unsubscribe. */
  subscribeBooks(cb: (books: Book[]) => void): () => void;
  getBook(id: string): Promise<Book | undefined>;
  saveBook(book: Book): Promise<void>;
  saveBooks(books: Book[]): Promise<void>;
  deleteBooks(ids: string[]): Promise<void>;
  /** Stores an image and returns its id (a new one unless `id` is given). */
  putImage(blob: Blob, id?: string): Promise<string>;
  getImage(id: string): Promise<Blob | undefined>;
  deleteImage(id: string): Promise<void>;
  getNotes(bookId: string): Promise<BookNotes | undefined>;
  saveNotes(notes: BookNotes): Promise<void>;
  /** Every book's notes, for backups. */
  listNotes(): Promise<BookNotes[]>;
  /** Every stored image, for backups. */
  listImages(): Promise<{ id: string; blob: Blob }[]>;
  /** Kindred books, mood, playlist and the reader's own playlist link. */
  getExtras(bookId: string): Promise<BookExtras | undefined>;
  saveExtras(extras: BookExtras): Promise<void>;
  subscribeExtras(bookId: string, cb: (extras: BookExtras | undefined) => void): () => void;
  listExtras(): Promise<BookExtras[]>;
}

let instance: TomeStorage | null = null;

export async function getStorage(): Promise<TomeStorage> {
  if (!instance) {
    const { DexieStorage } = await import("./dexie");
    instance = new DexieStorage();
  }
  return instance;
}
