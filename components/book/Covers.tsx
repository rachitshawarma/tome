"use client";

import type { CSSProperties } from "react";
import type { Book } from "@/lib/types";
import { applyCase, resolveSpineStyle } from "@/lib/spine/style";
import { SPINE_FONTS } from "@/lib/spine/fonts";
import { clamp } from "@/lib/dims";
import { shade } from "@/lib/book-geometry";
import styles from "./Book.module.css";

/** A cloth-bound cover set in the book's spine style. Photographed covers replace it in phase 3. */
export function FrontCover({ book, width, height }: { book: Book; width: number; height: number }) {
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
  return shade(resolveSpineStyle(book).background, 0.12);
}

export function BackCover({ book, width, height }: { book: Book; width: number; height: number }) {
  return (
    <div className={styles.cover} style={{ width, height, ["--cloth" as string]: backColor(book) }}>
      <div className={styles.backStamp} aria-hidden style={{ fontSize: width * 0.05 }}>❦</div>
    </div>
  );
}
