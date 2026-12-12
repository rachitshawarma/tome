"use client";

import { createContext, useContext, useLayoutEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import type { BookNotes, NotePage, PictureNote, Quote } from "@/lib/types";
import { PICTURES_PER_PAGE, SECTIONS, isPageEmpty, newId } from "@/lib/notes";
import { useImageUrl } from "../useImageUrl";
import styles from "./Book.module.css";

/** What the writing pages can do; provided by the open book. */
export interface NotesApi {
  notes: BookNotes;
  update(pageId: string, change: (p: NotePage) => NotePage): void;
  /** Adds a continuation page for the same section, right after this one. */
  addPageAfter(pageId: string): void;
  removePage(pageId: string): void;
  addPicture(pageId: string, file: File): Promise<void>;
  removePicture(pageId: string, pictureId: string): void;
}

const NotesContext = createContext<NotesApi | null>(null);

export function NotesProvider({ api, children }: { api: NotesApi; children: ReactNode }) {
  return <NotesContext.Provider value={api}>{children}</NotesContext.Provider>;
}

function useNotes() {
  const api = useContext(NotesContext);
  if (!api) throw new Error("Writing pages need a NotesProvider");
  return api;
}

/** True when an element's content is taller than its box, re-checked whenever `deps` change. */
function useOverflow(ref: React.RefObject<HTMLElement | null>, deps: unknown[]) {
  const [over, setOver] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // A few pixels of slack, so a page doesn't call itself full a line early.
    setOver(el.scrollHeight > el.clientHeight + 4);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return over;
}

const NUMERALS = ["I", "II", "III", "IV", "V"];

/** One writing page: its heading, the writing itself, and a quiet way to continue or remove it. */
export function WritingPage({ pageId }: { pageId: string }) {
  const api = useNotes();
  const page = api.notes.pages.find((p) => p.id === pageId);
  if (!page) return null;
  const n = SECTIONS.findIndex((s) => s.id === page.section);
  const section = SECTIONS[n];
  const first = api.notes.pages.find((p) => p.section === page.section)?.id === page.id;

  return (
    <div className={styles.section} data-note-page={page.id}>
      {first ? (
        <>
          <p className={styles.numeral}>{NUMERALS[n]}</p>
          <h3 className={styles.sectionTitle}>{section.title}</h3>
        </>
      ) : (
        <p className={styles.continued}>
          {NUMERALS[n]} · {section.title}, <em>continued</em>
        </p>
      )}
      {page.section === "lines" ? (
        <LinesBody page={page} first={first} prompt={section.prompts[0]} />
      ) : page.section === "pictures" ? (
        <PicturesBody page={page} first={first} prompt={section.prompts[0]} />
      ) : (
        <TextBody page={page} first={first} prompts={section.prompts} label={section.title} />
      )}
    </div>
  );
}

function PageFoot({ page, first, full }: { page: NotePage; first: boolean; full: boolean }) {
  const api = useNotes();
  const isLast = api.notes.pages.filter((p) => p.section === page.section).at(-1)?.id === page.id;
  const canRemove = !first && isPageEmpty(page);
  if (!(full && isLast) && !canRemove) return <div className={styles.pageFoot} />;
  return (
    <div className={styles.pageFoot}>
      {canRemove && (
        <button type="button" className="quiet-link" onClick={() => api.removePage(page.id)}>
          Remove this page
        </button>
      )}
      {full && isLast && (
        <button type="button" className="quiet-link" onClick={() => api.addPageAfter(page.id)}>
          Continue on a new page ›
        </button>
      )}
    </div>
  );
}

// ---------- free writing ----------

function TextBody({ page, first, prompts, label }: { page: NotePage; first: boolean; prompts: string[]; label: string }) {
  const api = useNotes();
  const ref = useRef<HTMLTextAreaElement>(null);
  const text = page.text ?? "";
  const full = useOverflow(ref, [text]);
  return (
    <>
      <textarea
        ref={ref}
        className={styles.writing}
        value={text}
        placeholder={first ? prompts.join("\n") : "…"}
        aria-label={first ? label : `${label}, continued`}
        spellCheck
        onChange={(e) => {
          const value = e.target.value;
          api.update(page.id, (p) => ({ ...p, text: value }));
        }}
      />
      <PageFoot page={page} first={first} full={full} />
    </>
  );
}

// ---------- lines kept ----------

/** A textarea that grows with its text, for a single quotation. */
function GrowingText(props: React.TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [props.value]);
  return <textarea ref={ref} rows={1} {...props} />;
}

function LinesBody({ page, first, prompt }: { page: NotePage; first: boolean; prompt: string }) {
  const api = useNotes();
  const listRef = useRef<HTMLDivElement>(null);
  const quotes = page.quotes ?? [];
  // There is always somewhere to write the next line. Its id is fixed in advance, so the
  // field keeps focus when the first letter turns it into a real line.
  const draftId = useRef(newId());
  if (quotes.some((q) => q.id === draftId.current)) draftId.current = newId();
  const last = quotes.at(-1);
  const shown: Quote[] = !last || last.text.trim() ? [...quotes, { id: draftId.current, text: "" }] : quotes;
  const full = useOverflow(listRef, [quotes]);

  const change = (q: Quote, patch: Partial<Quote>) =>
    api.update(page.id, (p) => {
      const list = p.quotes ?? [];
      const exists = list.some((x) => x.id === q.id);
      const next = exists ? list.map((x) => (x.id === q.id ? { ...x, ...patch } : x)) : [...list, { id: q.id, text: "", ...patch }];
      return { ...p, quotes: next };
    });

  // An emptied line disappears once you leave it.
  const tidy = (q: Quote) =>
    api.update(page.id, (p) => ({ ...p, quotes: (p.quotes ?? []).filter((x) => x.id !== q.id || x.text.trim() || x.where?.trim()) }));

  return (
    <>
      <div ref={listRef} className={styles.quotes}>
        {shown.map((q, i) => {
          const draft = !quotes.some((x) => x.id === q.id);
          return (
            <figure key={q.id} className={`${styles.quote} ${draft && i > 0 ? styles.quoteDraft : ""}`}>
              <GrowingText
                className={styles.quoteText}
                value={q.text}
                placeholder={i === 0 ? (first ? prompt : "Another line…") : "Another line…"}
                aria-label={`Line ${i + 1}`}
                onChange={(e) => change(q, { text: e.target.value })}
                onBlur={() => !draft && tidy(q)}
              />
              {(q.text.trim() || q.where) && (
                <input
                  className={styles.quoteWhere}
                  value={q.where ?? ""}
                  placeholder="page or chapter"
                  aria-label={`Where line ${i + 1} is found`}
                  onChange={(e) => change(q, { where: e.target.value })}
                  onBlur={() => !draft && tidy(q)}
                />
              )}
            </figure>
          );
        })}
      </div>
      <PageFoot page={page} first={first} full={full} />
    </>
  );
}

// ---------- pictures ----------

function PicturesBody({ page, first, prompt }: { page: NotePage; first: boolean; prompt: string }) {
  const api = useNotes();
  const pictures = page.pictures ?? [];
  const full = pictures.length >= PICTURES_PER_PAGE;
  return (
    <>
      {first && <p className={styles.prompts}>{prompt}</p>}
      <div className={styles.frames}>
        {Array.from({ length: PICTURES_PER_PAGE }, (_, i) =>
          pictures[i] ? (
            <PictureFrame key={pictures[i].id} pageId={page.id} picture={pictures[i]} />
          ) : (
            <EmptyFrame key={`empty-${i}`} pageId={page.id} active={i === pictures.length} onAdd={(f) => api.addPicture(page.id, f)} />
          ),
        )}
      </div>
      <PageFoot page={page} first={first} full={full} />
    </>
  );
}

function PictureFrame({ pageId, picture }: { pageId: string; picture: PictureNote }) {
  const api = useNotes();
  const url = useImageUrl(picture.imageId);
  return (
    <figure className={styles.print}>
      <div className={styles.printImage}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {url && <img src={url} alt={picture.caption || "A picture kept in this book"} draggable={false} />}
        <button
          type="button"
          className={styles.printRemove}
          onClick={() => api.removePicture(pageId, picture.id)}
          aria-label="Remove this picture"
          title="Remove this picture"
        >
          ×
        </button>
      </div>
      <input
        className={styles.caption}
        value={picture.caption ?? ""}
        placeholder="A few words about it"
        aria-label="Caption"
        onChange={(e) => {
          const caption = e.target.value;
          api.update(pageId, (p) => ({
            ...p,
            pictures: (p.pictures ?? []).map((x) => (x.id === picture.id ? { ...x, caption } : x)),
          }));
        }}
      />
    </figure>
  );
}

function EmptyFrame({ active, onAdd }: { pageId: string; active: boolean; onAdd: (f: File) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const take = async (f: File | undefined) => {
    if (!f || !f.type.startsWith("image/")) return;
    setBusy(true);
    try {
      await onAdd(f);
    } finally {
      setBusy(false);
    }
  };
  if (!active) return <div className={`${styles.print} ${styles.printEmpty}`} aria-hidden />;
  return (
    <div
      className={`${styles.print} ${styles.printEmpty} ${over ? styles.printOver : ""}`}
      onDragOver={(e: DragEvent) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e: DragEvent) => {
        e.preventDefault();
        setOver(false);
        take(e.dataTransfer.files[0]);
      }}
    >
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          take(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <button type="button" className="quiet-link" onClick={() => input.current?.click()} disabled={busy}>
        {busy ? "Laying it in…" : "Add a picture"}
      </button>
    </div>
  );
}
