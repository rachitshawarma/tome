"use client";

import type { CSSProperties } from "react";
import type { Book } from "@/lib/types";
import { applyCase, resolveSpineStyle } from "@/lib/spine/style";
import { SPINE_FONTS } from "@/lib/spine/fonts";
import { clamp } from "@/lib/dims";
import { shade } from "@/lib/book-geometry";
import { coverImageOf, useImageUrl } from "../useImageUrl";
import styles from "./Book.module.css";

interface CoverProps {
  book: Book;
  width: number;
  height: number;
  /** Shows this image instead of the book's stored one (used by the "Add a book" preview). */
  imageUrl?: string;
}

/** The reader's photo, else the downloaded cover, else a cloth binding set in the spine style. */
export function FrontCover({ book, width, height, imageUrl }: CoverProps) {
  const stored = useImageUrl(imageUrl ? undefined : coverImageOf(book));
  const src = imageUrl ?? stored;
  if (src) {
    return (
      <div className={`${styles.cover} ${styles.coverPhoto}`} style={{ width, height }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" draggable={false} />
      </div>
    );
  }
  return <ClothCover book={book} width={width} height={height} />;
}

function ClothCover({ book, width, height }: CoverProps) {
  const style = resolveSpineStyle(book);
  const font = SPINE_FONTS[style.font];
  const upper = style.letterCase === "upper";
  const title = applyCase(book.title, style.letterCase);

  // Fit the title into a block about 72% wide and 34% tall, never splitting a word.
  const charW = font.widthFactor * (upper ? 1.18 : 1);
  const area = width * 0.72 * height * 0.34;
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length), 1);
  const titleSize = clamp(
    Math.min(Math.sqrt(area / (Math.max(title.length, 6) * charW * 1.2)), (width * 0.72) / (longest * charW), width * 0.12),
    12,
    64,
  );

  const vars = {
    width,
    height,
    "--cloth": style.background,
    "--foil": style.textColor,
    fontFamily: font.css,
  } as CSSProperties;

  return (
    <div className={styles.cover} style={vars}>
      <div className={styles.frame} aria-hidden />
      <div className={styles.coverTitle} style={{ fontSize: titleSize, fontWeight: font.hasBold ? style.weight : 400 }}>
        {title}
      </div>
      <div className={styles.coverOrnament} aria-hidden style={{ fontSize: width * 0.06 }}>❦</div>
      {book.author && (
        <div className={styles.coverAuthor} style={{ fontSize: clamp(width * 0.045, 11, 22) }}>
          {applyCase(book.author, style.letterCase === "lower" ? "lower" : "upper")}
        </div>
      )}
    </div>
  );
}

export function backColor(book: Book): string {
  return shade(book.coverColor ?? resolveSpineStyle(book).background, 0.12);
}

export function BackCover({ book, width, height }: { book: Book; width: number; height: number }) {
  return (
    <div className={styles.cover} style={{ width, height, ["--cloth" as string]: backColor(book) }}>
      <div className={styles.backStamp} aria-hidden style={{ fontSize: width * 0.05 }}>❦</div>
    </div>
  );
}
