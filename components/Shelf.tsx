"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Book } from "@/lib/types";
import { packShelves, shelfScale, SPINE_MAX_H, type PlacedSpine } from "@/lib/dims";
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

/** A bookcase holds this many shelves; a larger library continues in another case below. */
const LEVELS_PER_CASE = 5;

/**
 * Books stand on the shelves of wooden bookcases. Shelves fill left to right; when one is
 * full the next begins, and when a case is full a new case starts below it.
 */
export function Shelf({ books, label, quiet, openId, onOpen }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  // Measure the inside of the case (between its side panels), where the books stand.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(Math.floor(el.getBoundingClientRect().width - padX(el)));
    let frame = 0;
    const ro = new ResizeObserver(([entry]) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setWidth(Math.floor(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, []);

  const rows = useMemo(() => (width ? packShelves(books, width) : []), [books, width]);
  const scale = shelfScale(width || 1024);
  const rowHeight = Math.round(SPINE_MAX_H * scale);

  const all = rows.length ? rows : [[]];
  const cases: PlacedSpine[][][] = [];
  for (let i = 0; i < all.length; i += LEVELS_PER_CASE) cases.push(all.slice(i, i + LEVELS_PER_CASE));

  return (
    <section
      className={`${styles.shelf} ${quiet ? styles.quiet : ""}`}
      aria-label={label ?? "Bookshelf"}
      style={{ ["--row-h" as string]: `${rowHeight}px` }}
    >
      {label && <h2 className={styles.label}>{label}</h2>}
      <div className={styles.cases}>
        {cases.map((levels, c) => (
          <div key={c} className={styles.case}>
            <div className={styles.crown} aria-hidden />
            <div ref={c === 0 ? ref : undefined} className={styles.interior}>
              {levels.map((row, i) => (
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

function padX(el: HTMLElement) {
  const cs = getComputedStyle(el);
  return parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
}
