"use client";

import { forwardRef, type CSSProperties } from "react";
import type { Book } from "@/lib/types";
import { SpineFace } from "../Spine";
import { BackCover, FrontCover } from "./Covers";
import styles from "./Book.module.css";

interface Props {
  book: Book;
  W: number;
  H: number;
  D: number;
  hidden: boolean;
}

/** The closed book as a real box: cover, spine, back and three page edges. */
export const BookBox = forwardRef<HTMLDivElement, Props>(function BookBox({ book, W, H, D, hidden }, ref) {
  const face = (w: number, h: number, transform: string): CSSProperties => ({
    width: w,
    height: h,
    left: (W - w) / 2,
    top: (H - h) / 2,
    transform,
  });
  return (
    <div ref={ref} data-book-box className={styles.box} style={{ width: W, height: H, visibility: hidden ? "hidden" : undefined }} aria-hidden>
      <div className={styles.face} style={face(W, H, `translateZ(${D / 2}px)`)}>
        <FrontCover book={book} width={W} height={H} />
      </div>
      <div className={styles.face} style={face(W, H, `rotateY(180deg) translateZ(${D / 2}px)`)}>
        <BackCover book={book} width={W} height={H} />
      </div>
      <div className={styles.face} style={face(D, H, `rotateY(-90deg) translateZ(${W / 2}px)`)}>
        <SpineFace book={book} width={D} height={H} />
      </div>
      <div className={`${styles.face} ${styles.edgeSide}`} style={face(D, H, `rotateY(90deg) translateZ(${W / 2 - 2}px)`)} />
      <div className={`${styles.face} ${styles.edgeTop}`} style={face(W - 4, D, `rotateX(90deg) translateZ(${H / 2 - 2}px)`)} />
      <div className={`${styles.face} ${styles.edgeTop}`} style={face(W - 4, D, `rotateX(-90deg) translateZ(${H / 2 - 2}px)`)} />
    </div>
  );
});
