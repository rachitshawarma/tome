"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Book } from "@/lib/types";
import { getStorage } from "@/lib/storage";
import { makeSampleBooks } from "@/lib/sample-books";
import { useBooks } from "./useBooks";
import { Shelf } from "./Shelf";
import { AddBookDialog } from "./AddBookDialog";
import type { Rect } from "@/lib/book-geometry";
import styles from "./Library.module.css";
import BookStage from "./book/BookStage";

/** Arrow keys move between spines, so a long library isn't a hundred Tab presses. */
function moveSpineFocus(e: KeyboardEvent<HTMLElement>) {
  const target = e.target as HTMLElement;
  if (!target.dataset.spine) return;
  const keys: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  const all = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("[data-spine]"));
  const i = all.indexOf(target);
  let next: HTMLElement | undefined;
  if (e.key in keys) next = all[i + keys[e.key]];
  else if (e.key === "Home") next = all[0];
  else if (e.key === "End") next = all[all.length - 1];
  if (next) {
    e.preventDefault();
    next.focus();
  }
}

export default function Library() {
  const books = useBooks();
  const [adding, setAdding] = useState(false);

  const read = useMemo(() => books?.filter((b) => b.status === "read") ?? [], [books]);
  const toRead = useMemo(() => books?.filter((b) => b.status === "toread") ?? [], [books]);
  const hasSamples = books?.some((b) => b.sample) ?? false;

  const addSamples = useCallback(async (copies = 1) => {
    await (await getStorage()).saveBooks(makeSampleBooks(copies));
  }, []);

  const removeSamples = useCallback(async () => {
    if (!books) return;
    await (await getStorage()).deleteBooks(books.filter((b) => b.sample).map((b) => b.id));
  }, [books]);

  // Testing aid: visit /?stress=100 to fill the shelves with ~100 books.
  const stressDone = useRef(false);
  useEffect(() => {
    const n = Number(new URLSearchParams(window.location.search).get("stress"));
    if (books && n > 0 && !stressDone.current && !books.some((b) => b.sample)) {
      stressDone.current = true;
      addSamples(Math.ceil(n / 30));
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [books, addSamples]);

  const [open, setOpen] = useState<{ book: Book; origin: Rect } | null>(null);
  const [dimmed, setDimmed] = useState(false);

  const openBook = useCallback((book: Book) => {
    const el = document.querySelector<HTMLElement>(`[data-spine="${CSS.escape(book.id)}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    setOpen({ book, origin: { left: r.left, top: r.top, width: r.width, height: r.height } });
    setDimmed(true);
  }, []);

  const onClosing = useCallback(() => setDimmed(false), []);
  // Focus goes back to the spine, but only once React has lifted `inert` from the library.
  const refocusId = useRef<string | null>(null);
  const onClosed = useCallback(() => {
    refocusId.current = open?.book.id ?? null;
    setOpen(null);
    setDimmed(false);
  }, [open]);
  useEffect(() => {
    if (open || !refocusId.current) return;
    document.querySelector<HTMLElement>(`[data-spine="${CSS.escape(refocusId.current)}"]`)?.focus({ preventScroll: true });
    refocusId.current = null;
  }, [open]);

  const empty = books !== undefined && books.length === 0;

  return (
    <>
    <div className={`${styles.page} ${dimmed ? styles.dimmed : ""}`} inert={open ? true : undefined}>
      <header className={styles.masthead}>
        <h1 className={styles.wordmark}>Tome</h1>
        {!empty && books && (
          <button type="button" className="btn" onClick={() => setAdding(true)}>
            Add a book
          </button>
        )}
      </header>

      <main className={styles.main} onKeyDown={moveSpineFocus}>
        {empty && (
          <div className={styles.empty}>
            <p className={styles.emptyLead}>An empty shelf, waiting.</p>
            <p className={styles.emptyBody}>
              Begin with a book that stayed with you, the one you still think about on quiet evenings.
              You can add the lines you kept and what it changed in you later.
            </p>
            <div className={styles.emptyActions}>
              <button type="button" className="btn" onClick={() => setAdding(true)}>
                Add a book
              </button>
              <button type="button" className="quiet-link" onClick={() => addSamples()}>
                or browse a shelf of classics first
              </button>
            </div>
          </div>
        )}

        {books && (
          <div className={styles.shelves}>
            <Shelf books={read} openId={open?.book.id} onOpen={openBook} />
            {toRead.length > 0 && (
              <div className={styles.toRead}>
                <Shelf books={toRead} label="To read" quiet openId={open?.book.id} onOpen={openBook} />
              </div>
            )}
          </div>
        )}
      </main>

      {hasSamples && (
        <footer className={styles.footer}>
          <button type="button" className="quiet-link" onClick={removeSamples}>
            Remove the sample books
          </button>
        </footer>
      )}

      <AddBookDialog open={adding} onClose={() => setAdding(false)} />
    </div>
    {open && <BookStage book={open.book} origin={open.origin} onClosing={onClosing} onClosed={onClosed} />}
    </>
  );
}
