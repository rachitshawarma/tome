"use client";

import type { ReactElement, ReactNode } from "react";
import type { Book, BookNotes } from "@/lib/types";
import { BackCover, FrontCover } from "./Covers";
import { WritingPage } from "./Writing";
import styles from "./Book.module.css";

type Side = "left" | "right";

function Leaf({ side, hard, kind, children, folio, id }: { side: Side; hard?: boolean; kind?: string; children?: ReactNode; folio?: number; id?: string }) {
  return (
    <div
      className={`tome-page ${styles.page} ${styles[side]} ${kind ? styles[kind] : ""}`}
      data-density={hard ? "hard" : "soft"}
      data-leaf={id}
    >
      <div className={styles.pageInner}>
        {children}
        {folio !== undefined && <div className={styles.folio}>{folio}</div>}
      </div>
    </div>
  );
}

function TitlePage({ book }: { book: Book }) {
  const imprint = [book.publisher, book.year !== undefined ? (book.year < 0 ? `${-book.year} BC` : String(book.year)) : undefined]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className={styles.titlePage}>
      <h2 className={styles.titlePageTitle}>{book.title}</h2>
      <div className={styles.titleRule} aria-hidden />
      {book.author && (
        <p className={styles.titlePageAuthor}>
          <span className={styles.by}>by</span>
          <br />
          {book.author}
        </p>
      )}
      {imprint && <p className={styles.imprint}>{imprint}</p>}
    </div>
  );
}

/**
 * Every leaf of the book, cover to cover:
 * [cover] [ex libris | title] [writing pages…] [ | fin] [kindred | playlist] [endpaper | endpaper] [back].
 * In a spread the "fin" page must fall on the right, so the next turn reveals kindred
 * books and music together; a blank leaf is slipped in when the writing pages end on a right page.
 */
export function buildPages(book: Book, notes: BookNotes, W: number, H: number, portrait: boolean): ReactElement[] {
  const side = (i: number): Side => (portrait || i % 2 === 0 ? "right" : "left");
  let folio = 0;
  const leaves: ReactElement[] = [];
  const push = (make: (i: number) => ReactElement) => leaves.push(make(leaves.length));

  push((i) => (
    <Leaf key="cover" side={side(i)} hard kind="coverLeaf">
      <FrontCover book={book} width={W} height={H} />
    </Leaf>
  ));
  push((i) => (
    <Leaf key="exlibris" side={side(i)} kind="endpaper">
      <div className={styles.exLibris}>
        <span>Ex Libris</span>
        <span className={styles.exOrnament} aria-hidden>❦</span>
      </div>
    </Leaf>
  ));
  push((i) => (
    <Leaf key="title" side={side(i)} folio={++folio}>
      <TitlePage book={book} />
    </Leaf>
  ));
  for (const page of notes.pages) {
    push((i) => (
      <Leaf key={page.id} id={page.id} side={side(i)} folio={++folio}>
        <WritingPage pageId={page.id} />
      </Leaf>
    ));
  }
  if (leaves.length % 2 === 1) {
    push((i) => <Leaf key="blank" side={side(i)} />);
  }
  push((i) => (
    <Leaf key="fin" side={side(i)}>
      <div className={styles.fin}>
        <span className={styles.finOrnament} aria-hidden>❦</span>
        <p>One more turn, for what might come next.</p>
      </div>
    </Leaf>
  ));
  push((i) => (
    <Leaf key="kindred" side={side(i)}>
      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>Kindred books</h3>
        <p className={styles.quietNote}>Books that share its subjects, and others by the same hand, will gather here.</p>
      </div>
    </Leaf>
  ));
  push((i) => (
    <Leaf key="playlist" side={side(i)}>
      <div className={styles.section}>
        <h3 className={styles.sectionTitle}>Music for this book</h3>
        <p className={styles.quietNote}>Choose a mood, and a short list of music will be found to go with it.</p>
      </div>
    </Leaf>
  ));
  push((i) => <Leaf key="end1" side={side(i)} kind="endpaper" />);
  push((i) => <Leaf key="end2" side={side(i)} kind="endpaper" />);
  push((i) => (
    <Leaf key="back" side={side(i)} hard kind="coverLeaf">
      <BackCover book={book} width={W} height={H} />
    </Leaf>
  ));
  return leaves;
}
