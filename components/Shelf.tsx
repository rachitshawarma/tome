"use client";

import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Book } from "@/lib/types";
import { packShelves, shelfScale, SPINE_MAX_H } from "@/lib/dims";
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

export function Shelf({ books, label, quiet, openId, onOpen }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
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
  const rowHeight = Math.round(SPINE_MAX_H * shelfScale(width || 1024)) + 14;

  return (
    <section className={`${styles.shelf} ${quiet ? styles.quiet : ""}`} aria-label={label ?? "Bookshelf"}>
      {label && <h2 className={styles.label}>{label}</h2>}
      <div ref={ref} className={styles.rows} style={{ ["--row-h" as string]: `${rowHeight}px` }}>
        {(rows.length ? rows : [[]]).map((row, i) => (
          <div key={i} className={styles.board}>
            <div className={styles.row} role="list">
              {row.map(({ book, width, height }) => (
                <div role="listitem" key={book.id} className={styles.slot}>
                  <Spine book={book} width={width} height={height} hidden={book.id === openId} onOpen={onOpen} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
