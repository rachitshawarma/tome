import type { Book } from "../types";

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
  putImage(blob: Blob): Promise<string>;
  getImage(id: string): Promise<Blob | undefined>;
  deleteImage(id: string): Promise<void>;
}

let instance: TomeStorage | null = null;

export async function getStorage(): Promise<TomeStorage> {
  if (!instance) {
    const { DexieStorage } = await import("./dexie");
    instance = new DexieStorage();
  }
  return instance;
}
