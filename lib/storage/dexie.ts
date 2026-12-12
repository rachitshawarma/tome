import Dexie, { liveQuery, type Table } from "dexie";
import type { Book } from "../types";
import type { TomeStorage } from "./index";

interface StoredImage {
  id: string;
  blob: Blob;
}

class TomeDB extends Dexie {
  books!: Table<Book, string>;
  images!: Table<StoredImage, string>;

  constructor() {
    super("tome");
    this.version(1).stores({
      books: "id, status, createdAt, sample",
      images: "id",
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
    // A book's photos go with it.
    await this.db.transaction("rw", this.db.books, this.db.images, async () => {
      const books = await this.db.books.bulkGet(ids);
      const images = books.flatMap((b) => (b ? [b.coverImageId, b.coverPhotoId, b.spinePhotoId] : [])).filter((x): x is string => !!x);
      await this.db.images.bulkDelete(images);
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

  listImages() {
    return this.db.images.toArray();
  }
}
