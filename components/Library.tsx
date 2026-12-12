"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import type { Book, BookNotes } from "@/lib/types";
import { getStorage } from "@/lib/storage";
import { makeSampleBooks } from "@/lib/sample-books";
import { useBooks } from "./useBooks";
import { Wall, type WallHandle } from "./Wall";
import { Welcome } from "./Welcome";
import { useInstall } from "./Install";
import { matchesQuery, ORDER_LABELS, ORDERS, sortBooks, useLamp, usePref, type Order } from "@/lib/prefs";
import { AddBookDialog } from "./add/AddBookDialog";
import { preloadBookImages } from "./useImageUrl";
import { exportBackup, importBackup } from "@/lib/backup";
import { forgetNotes, loadNotes } from "@/lib/notes";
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

  const [open, setOpen] = useState<{ book: Book; origin: Rect; notes: BookNotes } | null>(null);
  const [dimmed, setDimmed] = useState(false);

  // ---- removing, with a few seconds to undo ----
  const [removed, setRemoved] = useState<Book | null>(null);
  const removedRef = useRef<Book | null>(null);
  const finishRemoval = useCallback(async () => {
    const b = removedRef.current;
    if (!b) return;
    removedRef.current = null;
    setRemoved(null);
    await (await getStorage()).deleteBooks([b.id]);
    forgetNotes([b.id]);
  }, []);
  const removeBook = useCallback(
    (book: Book) => {
      if (removedRef.current) finishRemoval();
      removedRef.current = book;
      setRemoved(book);
      setOpen(null);
      setDimmed(false);
      setNotice("");
    },
    [finishRemoval],
  );
  const undoRemoval = useCallback(() => {
    const id = removedRef.current?.id;
    removedRef.current = null;
    setRemoved(null);
    if (id) requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-spine="${CSS.escape(id)}"]`)?.focus());
  }, []);
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(finishRemoval, 8000);
    return () => clearTimeout(t);
  }, [removed, finishRemoval]);
  // Leaving the page completes the removal.
  useEffect(() => {
    const on = () => void finishRemoval();
    window.addEventListener("pagehide", on);
    return () => window.removeEventListener("pagehide", on);
  }, [finishRemoval]);

  const [order, setOrder] = usePref<Order>("tome.order", "added", ORDERS);
  const [lamp, setLamp] = useLamp();
  const shown = useMemo(() => books?.filter((b) => b.id !== removed?.id), [books, removed]);
  const sorted = useMemo(() => (shown ? sortBooks(shown, order) : undefined), [shown, order]);
  const read = useMemo(() => sorted?.filter((b) => b.status === "read") ?? [], [sorted]);
  const toRead = useMemo(() => sorted?.filter((b) => b.status === "toread") ?? [], [sorted]);

  // ---- finding a book ----
  const wallRef = useRef<WallHandle>(null);
  const [query, setQuery] = useState("");
  const matches = useMemo(() => (query.trim() && sorted ? sorted.filter((b) => matchesQuery(b, query)) : []), [sorted, query]);
  const dimIds = useMemo(
    () => (query.trim() && sorted ? new Set(sorted.filter((b) => !matchesQuery(b, query)).map((b) => b.id)) : undefined),
    [sorted, query],
  );
  const matchAt = useRef(0);
  // A moment after typing stops, glide to the first book found.
  useEffect(() => {
    matchAt.current = 0;
    if (!matches.length) return;
    const t = setTimeout(() => wallRef.current?.showBook(matches[0].id), 380);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);
  const nextMatch = () => {
    if (!matches.length) return;
    matchAt.current = (matchAt.current + (matchAt.current === 0 && !document.querySelector(":focus[data-spine]") ? 0 : 1)) % matches.length;
    wallRef.current?.showBook(matches[matchAt.current].id, true);
  };

  // ---- a new book: the view goes to it ----
  const knownIds = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!books) return;
    const ids = new Set(books.map((b) => b.id));
    const prev = knownIds.current;
    knownIds.current = ids;
    if (!prev) return;
    const fresh = books.filter((b) => !prev.has(b.id));
    if (fresh.length === 1) {
      const t = setTimeout(() => wallRef.current?.showBook(fresh[0].id), 60);
      return () => clearTimeout(t);
    }
  }, [books]);

  // A new order: back to the start of the books, to see them rearranged.
  const firstOrder = useRef(order);
  useEffect(() => {
    if (order === firstOrder.current) return;
    firstOrder.current = order;
    const t = setTimeout(() => wallRef.current?.showBooks(), 60);
    return () => clearTimeout(t);
  }, [order]);

  const [guide, setGuide] = useState(false);
  const { canInstall, install } = useInstall();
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

  const empty = shown !== undefined && shown.length === 0 && !removed;
  // The open book follows any change saved from its details panel.
  const openBook_ = open ? (books?.find((b) => b.id === open.book.id) ?? open.book) : null;

  return (
    <>
    <div className={`${styles.page} ${dimmed ? styles.dimmed : ""}`} inert={open ? true : undefined}>
      <header className={styles.masthead}>
        <h1 className={styles.wordmark}>Tome</h1>
        {books && !empty && (
          <div className={styles.tools}>
            <div className={styles.find}>
              <input
                type="search"
                aria-label="Find a book"
                placeholder="Find a book"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    nextMatch();
                  } else if (e.key === "Escape") setQuery("");
                }}
                autoComplete="off"
              />
              {query.trim() && (
                <span className={styles.found} aria-live="polite">
                  {matches.length ? `${matches.length} found` : "Not on these shelves"}
                </span>
              )}
            </div>
            <label className={styles.order}>
              <span className="visually-hidden">Order the shelves</span>
              <select value={order} onChange={(e) => setOrder(e.target.value as Order)}>
                {ORDERS.map((o) => (
                  <option key={o} value={o}>
                    {ORDER_LABELS[o]}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className={styles.lampSwitch}
              aria-pressed={lamp}
              onClick={() => setLamp(!lamp)}
              title={lamp ? "Daylight" : "Lamplight"}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
                <path d="M8 3h8l3 8H5l3-8Z" fill={lamp ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
                <path d="M12 11v8M8.5 20.5h7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              <span>{lamp ? "Lamplight" : "Daylight"}</span>
            </button>
            <button type="button" className="btn" onClick={() => setAdding(true)}>
              Add a book
            </button>
          </div>
        )}
      </header>

      <main className={styles.main} onKeyDown={moveSpineFocus}>
        {books && (
          <Wall ref={wallRef} read={read} toRead={toRead} openId={open?.book.id} dimIds={dimIds} onOpen={openBook} />
        )}
        {empty && (
          <Welcome
            kind="first"
            onAdd={() => setAdding(true)}
            onSamples={() => addSamples()}
            onImport={() => importInput.current?.click()}
          />
        )}
        {guide && !empty && <Welcome kind="guide" onClose={() => setGuide(false)} />}
      </main>

      <footer className={styles.footer}>
        <p className={styles.notice} aria-live="polite">{notice}</p>
        {!empty && books && (
          <div className={styles.footerLinks}>
            <button type="button" className="quiet-link" onClick={() => setGuide(true)}>A short guide</button>
            {canInstall && (
              <button type="button" className="quiet-link" onClick={install}>Install Tome</button>
            )}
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
    <p className={`${styles.undo} ${removed ? styles.undoShown : ""}`} aria-live="polite">
      {removed && (
        <>
          <i>{removed.title}</i> is off the shelf.{" "}
          <button type="button" className="quiet-link" onClick={undoRemoval}>Undo</button>
        </>
      )}
    </p>
    {open && openBook_ && (
      <BookStage
        book={openBook_}
        initialNotes={open.notes}
        origin={open.origin}
        onClosing={onClosing}
        onClosed={onClosed}
        onRemove={removeBook}
      />
    )}
    </>
  );
}
