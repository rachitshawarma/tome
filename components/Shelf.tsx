"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Book } from "@/lib/types";
import { clamp, packShelves, shelfScale, splitIntoCases, SPINE_MAX_H } from "@/lib/dims";
import { Spine } from "./Spine";
import styles from "./Shelf.module.css";

interface Props {
  books: Book[];
  label?: string;
  quiet?: boolean;
  /** The book currently out of the shelf; its spine leaves a gap. */
  openId?: string;
  onOpen?: (book: Book) => void;
}

/** A bookcase holds at most this many shelves; a larger library continues in another case. */
const LEVELS_PER_CASE = 5;

/** The case's woodwork either side of the books: side panel plus the inset of the back wall. */
function woodwork(viewport: number) {
  const side = Math.round(clamp(viewport * 0.015, 10, 18));
  const inset = Math.round(clamp(viewport * 0.01, 6, 12));
  return { side, inset, total: 2 * (side + inset) };
}

/**
 * Books stand on the shelves of wooden bookcases. A case is as wide as its books (up to
 * the page's width), the books are shared evenly between its shelves, and a large
 * library continues in more cases below, so every shelf looks full.
 */
export function Shelf({ books, label, quiet, openId, onOpen }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 0, viewport: 1024 });

  // Measure the width the bookcases may take (the whole column, not the cases themselves).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = (w: number) => setRoom({ width: Math.floor(w), viewport: window.innerWidth });
    measure(el.clientWidth);
    let frame = 0;
    const ro = new ResizeObserver(([entry]) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => measure(entry.contentRect.width));
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, []);

  const wood = woodwork(room.viewport);
  const available = Math.max(0, room.width - wood.total);
  const packing = useMemo(() => (available ? packShelves(books, available) : null), [books, available]);
  const scale = shelfScale(available || 1024);
  const rowHeight = Math.round(SPINE_MAX_H * scale);
  const cases = splitIntoCases(packing?.rows ?? [], LEVELS_PER_CASE);
  const caseWidth = packing ? packing.inner + wood.total : undefined;

  return (
    <section
      className={`${styles.shelf} ${quiet ? styles.quiet : ""}`}
      aria-label={label ?? "Bookshelf"}
      style={{
        ["--row-h" as string]: `${rowHeight}px`,
        ["--side" as string]: `${wood.side}px`,
        ["--inset" as string]: `${wood.inset}px`,
      }}
    >
      {label && <h2 className={styles.label}>{label}</h2>}
      <div ref={ref} className={styles.cases}>
        {packing &&
          cases.map((levels, c) => (
            <div key={c} className={styles.case} style={{ width: caseWidth }}>
              <div className={styles.crown} aria-hidden />
              <div className={styles.interior}>
                {(levels.length ? levels : [[]]).map((row, i) => (
                  <div key={i} className={styles.level}>
                    <div className={styles.row} role="list">
                      {row.map(({ book, width, height }) => (
                        <div role="listitem" key={book.id} className={styles.slot}>
                          <Spine book={book} width={width} height={height} hidden={book.id === openId} onOpen={onOpen} />
                        </div>
                      ))}
                    </div>
                    <div className={styles.board} aria-hidden />
                  </div>
                ))}
              </div>
              <div className={styles.plinth} aria-hidden />
            </div>
          ))}
      </div>
    </section>
  );
}
