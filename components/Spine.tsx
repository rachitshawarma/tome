"use client";

import { memo, useLayoutEffect, useRef, useSyncExternalStore, type CSSProperties } from "react";
import type { Book } from "@/lib/types";
import { applyCase, resolveSpineStyle } from "@/lib/spine/style";
import { SPINE_FONTS } from "@/lib/spine/fonts";
import { clamp } from "@/lib/dims";
import { coverImageOf, useImageUrl } from "./useImageUrl";
import styles from "./Spine.module.css";

interface FaceProps {
  book: Book;
  width: number;
  height: number;
  /** Shows this photo instead of the book's stored one (used by the "Add a book" preview). */
  photoUrl?: string;
  /** The cover to take art from, instead of the stored one (used by previews). */
  coverUrl?: string;
}

interface Props extends FaceProps {
  hidden?: boolean;
  onOpen?: (book: Book) => void;
}

/** Choose a title size that fits the spine length, wrapping to two columns if a single one gets too small. */
function fitText(text: string, widthFactor: number, upper: boolean, length: number, thickness: number) {
  const charW = widthFactor * (upper ? 1.18 : 1);
  const chars = Math.max(text.length, 4);
  // No word may be longer than the spine, since words are never broken.
  const longest = Math.max(...text.split(/\s+/).map((w) => w.length), 1);
  const wordCap = length / (longest * charW);
  const single = Math.min(thickness * 0.52, length / (chars * charW));
  if (single >= 11 || thickness < 30) return { size: clamp(single, 7, 22), columns: 1 };
  // Two columns, with some slack for uneven line breaks.
  const double = Math.min(thickness * 0.34, (1.7 * length) / (chars * charW), wordCap);
  return double > single ? { size: clamp(double, 7, 18), columns: 2 } : { size: clamp(single, 7, 22), columns: 1 };
}

/** Full name if it fits at a legible size, otherwise the surname, sized to fit. */
function fitAuthor(author: string, widthFactor: number, upper: boolean, room: number, thickness: number, apply: (s: string) => string) {
  const charW = widthFactor * (upper ? 1.18 : 1) + 0.04; // letter-spacing
  const sizeFor = (s: string) => Math.min(thickness * 0.34, 13, room / (Math.max(s.length, 3) * charW));
  const full = apply(author);
  if (sizeFor(full) >= 9) return { text: full, size: sizeFor(full) };
  const last = apply(surname(author));
  return { text: last, size: Math.max(sizeFor(last), 6) };
}

function surname(author: string) {
  const parts = author.trim().split(/\s+/);
  return parts[parts.length - 1] ?? author;
}

/** Bumps whenever a web font finishes loading, so spines can re-measure. */
let fontsVersion = 0;
function subscribeFonts(cb: () => void) {
  if (typeof document === "undefined" || !document.fonts) return () => {};
  const on = () => {
    fontsVersion++;
    cb();
  };
  document.fonts.addEventListener("loadingdone", on);
  return () => document.fonts.removeEventListener("loadingdone", on);
}
const useFontsVersion = () => useSyncExternalStore(subscribeFonts, () => fontsVersion, () => 0);

/** Estimates get close; this guarantees nothing is clipped by shrinking until it fits. */
function useShrinkToFit(ref: React.RefObject<HTMLElement | null>, size: number, deps: unknown[]) {
  const fonts = useFontsVersion();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    let s = size;
    el.style.fontSize = `${s}px`;
    for (let i = 0; i < 4; i++) {
      // Allow glyph ink to spill 3px sideways (matches overflow-clip-margin in CSS).
      const ratio = Math.min(el.clientHeight / el.scrollHeight, (el.clientWidth + 3) / el.scrollWidth);
      if (!(ratio < 0.995) || s <= 6) break;
      s = Math.max(6, s * ratio * 0.97);
      el.style.fontSize = `${s}px`;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, fonts, ...deps]);
}

/** The spine's printed face, shared by the shelf and the 3D book. */
export function SpineFace({ book, width, height, photoUrl, coverUrl }: FaceProps) {
  const stored = useImageUrl(photoUrl ? undefined : book.spinePhotoId);
  const photo = photoUrl ?? stored;
  const titleRef = useRef<HTMLSpanElement>(null);
  const authorRef = useRef<HTMLSpanElement>(null);
  const style = resolveSpineStyle(book);
  const font = SPINE_FONTS[style.font];
  const upper = style.letterCase === "upper";
  const weight = font.hasBold ? style.weight : 400;
  const wantsArt = !photo && style.art === "cover";
  const storedCover = useImageUrl(wantsArt && !coverUrl ? coverImageOf(book) : undefined);
  const art = wantsArt ? (coverUrl ?? storedCover) : undefined;

  const title = applyCase(book.title, style.letterCase);
  const titleFit = fitText(title, font.widthFactor, upper, height * 0.66, width);

  const { text: authorText, size: authorSize } = book.author
    ? fitAuthor(book.author, font.widthFactor, upper, height * 0.2, width, (s) => applyCase(s, style.letterCase))
    : { text: "", size: 0 };

  useShrinkToFit(titleRef, titleFit.size, [title, width, height, style.font, weight]);
  useShrinkToFit(authorRef, authorSize, [authorText, width, height, style.font]);

  const vars = {
    width,
    height,
    "--spine-bg": style.background,
    "--spine-fg": style.textColor,
    "--spine-font": font.css,
  } as CSSProperties;

  // The reader's own photo of the spine always wins.
  if (photo) {
    return (
      <span className={`${styles.face} ${styles.photoFace}`} style={vars} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo} alt="" draggable={false} className={styles.photo} />
      </span>
    );
  }

  return (
    <span className={`${styles.face} ${art ? styles.artFace : ""}`} style={vars} aria-hidden>
      {art && (
        <>
          {/* A strip of the cover's own art, softened towards the spine colour. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={art}
            alt=""
            draggable={false}
            className={styles.art}
            style={{ objectPosition: `${Math.round((style.artPosition ?? 0.03) * 100)}% 50%` }}
          />
          <span className={styles.veil} aria-hidden />
        </>
      )}
      <span className={styles.rule} aria-hidden />
      <span
        ref={titleRef}
        className={styles.title}
        aria-hidden
        style={{ fontSize: titleFit.size, fontWeight: weight, maxWidth: titleFit.columns === 2 ? "90%" : undefined }}
      >
        {title}
      </span>
      {authorText && (
        <span ref={authorRef} className={styles.author} aria-hidden style={{ fontSize: authorSize }}>
          {authorText}
        </span>
      )}
      <span className={styles.rule} aria-hidden />
    </span>
  );
}

function SpineImpl({ book, width, height, hidden, onOpen }: Props) {
  return (
    <button
      type="button"
      className={styles.spine}
      style={{ width, height, visibility: hidden ? "hidden" : undefined }}
      data-spine={book.id}
      aria-label={`${book.title}${book.author ? ` by ${book.author}` : ""}`}
      title={`${book.title}${book.author ? ` — ${book.author}` : ""}`}
      onClick={() => onOpen?.(book)}
    >
      <SpineFace book={book} width={width} height={height} />
    </button>
  );
}

export const Spine = memo(SpineImpl);
