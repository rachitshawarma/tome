"use client";

import { useRef, useState, type DragEvent } from "react";
import type { PhotoKind } from "./PhotoCrop";
import styles from "./Add.module.css";

export interface Photo {
  blob: Blob;
  url: string;
  aspect: number;
  /** The photo as taken, so it can be straightened again. */
  original: Blob;
}

export interface SlotProps {
  kind: PhotoKind;
  label: string;
  photo: Photo | null;
  onPick: (kind: PhotoKind, file: File | undefined) => void;
  onRemove: (kind: PhotoKind) => void;
  onRecrop: (kind: PhotoKind, photo: Photo) => void;
}

/** Choose, drop or photograph an image; once set, it can be straightened again or removed. */
export function PhotoSlot({ kind, label, photo, onPick, onRemove, onRecrop }: SlotProps) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    onPick(kind, e.dataTransfer.files[0]);
  };
  return (
    <div
      className={`${styles.slot} ${over ? styles.slotOver : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
    >
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          onPick(kind, e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <span className={styles.slotLabel}>{label}</span>
      {photo ? (
        <span className={styles.slotRow}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.url} alt="" className={kind === "spine" ? styles.slotThumbSpine : styles.slotThumb} />
          <span className={styles.slotLinks}>
            <button type="button" className="quiet-link" onClick={() => onRecrop(kind, photo)}>Straighten again</button>
            <button type="button" className="quiet-link" onClick={() => input.current?.click()}>Choose another</button>
            <button type="button" className="quiet-link" onClick={() => onRemove(kind)}>Remove</button>
          </span>
        </span>
      ) : (
        <button type="button" className={`quiet-link ${styles.slotAdd}`} onClick={() => input.current?.click()}>
          Choose or drop a photo
        </button>
      )}
    </div>
  );
}
