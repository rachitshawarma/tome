"use client";

import { useEffect, useRef } from "react";
import styles from "./Welcome.module.css";

interface Props {
  /** "first": the empty bookcase on a first visit. "guide": asked for from the foot of the page. */
  kind: "first" | "guide";
  onAdd?: () => void;
  onSamples?: () => void;
  onImport?: () => void;
  onClose?: () => void;
}

/**
 * A short, quiet guide to the library. On a first visit it is the empty case's own
 * welcome, never a pop-up; afterwards it opens only when asked for.
 */
export function Welcome({ kind, onAdd, onSamples, onImport, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (kind !== "guide") return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose?.();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [kind, onClose]);

  return (
    <div className={`${styles.card} ${kind === "guide" ? styles.guide : ""}`} role={kind === "guide" ? "dialog" : undefined} aria-label={kind === "guide" ? "A short guide" : undefined}>
      {kind === "first" ? (
        <>
          <p className={styles.lead}>An empty bookcase, waiting.</p>
          <p className={styles.body}>
            Begin with a book that stayed with you, the one you still think about on quiet evenings.
          </p>
        </>
      ) : (
        <p className={styles.lead}>A short guide</p>
      )}

      <ol className={styles.steps}>
        <li>
          <b>Add a book.</b> Search by title, author or ISBN and choose your printing, or set it down by hand.
          Your own photos of the cover and spine always come first.
        </li>
        <li>
          <b>Open it.</b> Choose a spine and the book comes out to you. Turn its pages to keep the lines you
          loved, a review, pictures and what it changed in you. At the end: kindred books and music.
        </li>
        <li>
          <b>Look around.</b> Scroll or swipe along the case; pinch, or hold Ctrl and scroll, to step closer or
          back. <i>See the whole case</i> shows every rack at once.
        </li>
        {kind === "guide" && (
          <li>
            <b>Find and arrange.</b> <i>Find a book</i> lights up the ones you mean; the order can be by title,
            author, year or colour. The lamp at the top dims the room for evening reading.
          </li>
        )}
        {kind === "guide" && (
          <li>
            <b>Keep it as an app.</b> In Chrome or Edge, choose <i>Install Tome</i> at the foot of the
            page (or Install in the address bar). On an iPhone or iPad: Share, then <i>Add to Home Screen</i>.
            It opens without a connection too.
          </li>
        )}
        <li>
          <b>It stays yours.</b> Everything lives in this browser, on this device. Export a backup now and then,
          from the foot of the page.
        </li>
      </ol>

      {kind === "first" ? (
        <div className={styles.actions}>
          <button type="button" className="btn" onClick={onAdd}>
            Add a book
          </button>
          <button type="button" className="quiet-link" onClick={onSamples}>
            or browse a shelf of classics first
          </button>
          <button type="button" className="quiet-link" onClick={onImport}>
            or bring back a backup
          </button>
        </div>
      ) : (
        <div className={styles.actions}>
          <button ref={closeRef} type="button" className="btn" onClick={onClose}>
            Back to the books
          </button>
        </div>
      )}
    </div>
  );
}
