import Dexie, { liveQuery, type Table } from "dexie";
import type { Book, BookExtras, BookNotes } from "../types";
import type { TomeStorage } from "./index";

interface StoredImage {
  id: string;
  blob: Blob;
}

class TomeDB extends Dexie {
  books!: Table<Book, string>;
  images!: Table<StoredImage, string>;
  notes!: Table<BookNotes, string>;
  extras!: Table<BookExtras, string>;

  constructor() {
    super("tome");
    this.version(1).stores({
      books: "id, status, createdAt, sample",
      images: "id",
    });
    this.version(2).stores({
      books: "id, status, createdAt, sample",
      images: "id",
      notes: "bookId",
    });
    this.version(3).stores({
      books: "id, status, createdAt, sample",
      images: "id",
      notes: "bookId",
      extras: "bookId",
    });
  }
}

export class DexieStorage implements TomeStorage {
  private db = new TomeDB();

  listBooks() {
    return this.db.books.orderBy("createdAt").toArray();
  }

  subscribeBooks(cb: (books: Book[]) => void) {
    const sub = liveQuery(() => this.db.books.orderBy("createdAt").toArray()).subscribe({
      next: cb,
      error: (e) => console.error("Tome: could not read books", e),
    });
    return () => sub.unsubscribe();
  }

  getBook(id: string) {
    return this.db.books.get(id);
  }

  async saveBook(book: Book) {
    await this.db.books.put(book);
  }

  async saveBooks(books: Book[]) {
    await this.db.books.bulkPut(books);
  }

  async deleteBooks(ids: string[]) {
    // A book's photos and notes go with it.
    await this.db.transaction("rw", [this.db.books, this.db.images, this.db.notes, this.db.extras], async () => {
      const books = await this.db.books.bulkGet(ids);
      const notes = await this.db.notes.bulkGet(ids);
      const images = [
        ...books.flatMap((b) => (b ? [b.coverImageId, b.coverPhotoId, b.spinePhotoId] : [])),
        ...notes.flatMap((n) => n?.pages.flatMap((p) => p.pictures?.map((x) => x.imageId) ?? []) ?? []),
      ].filter((x): x is string => !!x);
      await this.db.images.bulkDelete(images);
      await this.db.notes.bulkDelete(ids);
      await this.db.extras.bulkDelete(ids);
      await this.db.books.bulkDelete(ids);
    });
  }

  async putImage(blob: Blob, id: string = crypto.randomUUID()) {
    await this.db.images.put({ id, blob });
    return id;
  }

  async getImage(id: string) {
    return (await this.db.images.get(id))?.blob;
  }

  async deleteImage(id: string) {
    await this.db.images.delete(id);
  }

  getNotes(bookId: string) {
    return this.db.notes.get(bookId);
  }

  async saveNotes(notes: BookNotes) {
    await this.db.notes.put(notes);
  }

  listNotes() {
    return this.db.notes.toArray();
  }

  listImages() {
    return this.db.images.toArray();
  }

  getExtras(bookId: string) {
    return this.db.extras.get(bookId);
  }

  async saveExtras(extras: BookExtras) {
    await this.db.extras.put(extras);
  }

  subscribeExtras(bookId: string, cb: (extras: BookExtras | undefined) => void) {
    const sub = liveQuery(() => this.db.extras.get(bookId)).subscribe({
      next: cb,
      error: (e) => console.error("Tome: could not read a book's last pages", e),
    });
    return () => sub.unsubscribe();
  }

  listExtras() {
    return this.db.extras.toArray();
  }
}
