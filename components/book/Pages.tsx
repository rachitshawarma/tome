"use client";

import type { ReactElement, ReactNode } from "react";
import type { Book } from "@/lib/types";
import { BackCover, FrontCover } from "./Covers";
import styles from "./Book.module.css";

export interface Section {
  id: "why" | "lines" | "review" | "pictures" | "changed";
  title: string;
  prompts: string[];
}

/** The writing pages, in order. Each becomes editable in phase 4. */
export const SECTIONS: Section[] = [
  { id: "why", title: "Why I picked it up", prompts: ["Who or what led you to it?", "Where were you when you read this?"] },
  { id: "lines", title: "Lines I kept", prompts: ["Which line did you read twice?"] },
  { id: "review", title: "My review", prompts: ["What would you tell a friend about it?", "Who would you give it to?"] },
  { id: "pictures", title: "Pictures", prompts: ["Where you read it, a ticket, a pressed leaf."] },
  { id: "changed", title: "What changed in me", prompts: ["What do you do differently now?"] },
];

type Side = "left" | "right";

function Leaf({ side, hard, kind, children, folio }: { side: Side; hard?: boolean; kind?: string; children?: ReactNode; folio?: number }) {
  return (
    <div className={`tome-page ${styles.page} ${styles[side]} ${kind ? styles[kind] : ""}`} data-density={hard ? "hard" : "soft"}>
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

function SectionPage({ section, numeral }: { section: Section; numeral: string }) {
  return (
    <div className={styles.section}>
      <p className={styles.numeral}>{numeral}</p>
      <h3 className={styles.sectionTitle}>{section.title}</h3>
      <div className={styles.prompts}>
        {section.prompts.map((p) => (
          <p key={p}>{p}</p>
        ))}
      </div>
      {section.id === "pictures" ? (
        <div className={styles.frames} aria-hidden>
          <span />
          <span />
        </div>
      ) : (
        <div className={styles.ruled} aria-hidden />
      )}
    </div>
  );
}

const NUMERALS = ["I", "II", "III", "IV", "V"];

/**
 * Every leaf of the book, cover to cover. The count is even so the back cover
 * lands on its own: [cover] [ex libris | title] [why | lines] [review | pictures]
 * [changed | fin] [kindred | playlist] [endpaper | endpaper] [back].
 */
export function buildPages(book: Book, W: number, H: number, portrait: boolean): ReactElement[] {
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
  SECTIONS.forEach((s, n) =>
    push((i) => (
      <Leaf key={s.id} side={side(i)} folio={++folio}>
        <SectionPage section={s} numeral={NUMERALS[n]} />
      </Leaf>
    )),
  );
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
