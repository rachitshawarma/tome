"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Book, BookNotes } from "@/lib/types";
import { getStorage } from "@/lib/storage";
import { makeSampleBooks } from "@/lib/sample-books";
import { useBooks } from "./useBooks";
import { Shelf } from "./Shelf";
import { AddBookDialog } from "./add/AddBookDialog";
import { preloadBookImages } from "./useImageUrl";
import { exportBackup, importBackup } from "@/lib/backup";
import { forgetNotes, loadNotes } from "@/lib/notes";
import { describeImage } from "@/lib/images";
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
  // A fresh dialog each time, so a half-finished search doesn't linger.
  const [addKey, setAddKey] = useState(0);
  const closeAdd = useCallback(() => {
    setAdding(false);
    setAddKey((k) => k + 1);
  }, []);

  // ---- backups ----
  const [notice, setNotice] = useState("");
  const importInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(""), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const doExport = useCallback(async () => {
    try {
      const { blob, filename, books: n } = await exportBackup();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      setNotice(`A backup of ${n === 1 ? "one book" : `${n} books`} is in your downloads.`);
    } catch (e) {
      console.error(e);
      setNotice("The backup could not be made.");
    }
  }, []);

  const doImport = useCallback(async (file: File | undefined) => {
    if (!file) return;
    try {
      const { books: n } = await importBackup(file);
      setNotice(n ? `${n === 1 ? "One book is" : `${n} books are`} back on the shelves.` : "That backup held no books.");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "That backup could not be read.");
    }
  }, []);

  const read = useMemo(() => books?.filter((b) => b.status === "read") ?? [], [books]);
  const toRead = useMemo(() => books?.filter((b) => b.status === "toread") ?? [], [books]);
  const hasSamples = books?.some((b) => b.sample) ?? false;

  const addSamples = useCallback(async (copies = 1) => {
    await (await getStorage()).saveBooks(makeSampleBooks(copies));
  }, []);

  const removeSamples = useCallback(async () => {
    if (!books) return;
    const ids = books.filter((b) => b.sample).map((b) => b.id);
    await (await getStorage()).deleteBooks(ids);
    forgetNotes(ids);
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

  const [open, setOpen] = useState<{ book: Book; origin: Rect; notes: BookNotes } | null>(null);
  const [dimmed, setDimmed] = useState(false);

  const opening = useRef(false);
  const openBook = useCallback(async (book: Book) => {
    if (opening.current) return;
    opening.current = true;
    // The cover and spine photos are decoded first, so the book is whole from its first frame.
    // Notes too: the number of pages has to be known before the book is built.
    const [notes] = await Promise.all([loadNotes(book.id), preloadBookImages(book)]);
    opening.current = false;
    const el = document.querySelector<HTMLElement>(`[data-spine="${CSS.escape(book.id)}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    setOpen({ book, notes, origin: { left: r.left, top: r.top, width: r.width, height: r.height } });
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

  // Books added before spines took their art from the cover lack the cover's edge colour:
  // work it out once, quietly, one book at a time.
  const backfilled = useRef(new Set<string>());
  useEffect(() => {
    const todo = books?.filter((b) => (b.coverPhotoId || b.coverImageId) && !b.coverEdgeColor && !backfilled.current.has(b.id));
    if (!todo?.length) return;
    let cancelled = false;
    (async () => {
      const s = await getStorage();
      for (const b of todo) {
        if (cancelled) return;
        backfilled.current.add(b.id);
        const blob = await s.getImage((b.coverPhotoId ?? b.coverImageId)!);
        if (!blob) continue;
        const { edge, color } = await describeImage(blob).catch(() => ({ edge: undefined, color: undefined }));
        const fresh = await s.getBook(b.id);
        if (fresh && edge) await s.saveBook({ ...fresh, coverEdgeColor: edge, coverColor: fresh.coverColor ?? color });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [books]);

  // The open book follows edits made while it is open; if it is removed, the stage closes.
  const liveOpen = open && books ? books.find((b) => b.id === open.book.id) : undefined;
  useEffect(() => {
    if (open && books && !liveOpen) {
      setOpen(null);
      setDimmed(false);
    }
  }, [open, books, liveOpen]);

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
              <button type="button" className="quiet-link" onClick={() => importInput.current?.click()}>
                or bring back a backup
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

      <footer className={styles.footer}>
        <p className={styles.notice} aria-live="polite">{notice}</p>
        {!empty && books && (
          <div className={styles.footerLinks}>
            <button type="button" className="quiet-link" onClick={doExport}>Export a backup</button>
            <button type="button" className="quiet-link" onClick={() => importInput.current?.click()}>Import a backup</button>
            {hasSamples && (
              <button type="button" className="quiet-link" onClick={removeSamples}>Remove the sample books</button>
            )}
          </div>
        )}
        <input
          ref={importInput}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            doImport(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </footer>

      <AddBookDialog key={addKey} open={adding} onClose={closeAdd} />
    </div>
    {open && <BookStage book={liveOpen ?? open.book} initialNotes={open.notes} origin={open.origin} onClosing={onClosing} onClosed={onClosed} />}
    </>
  );
}
