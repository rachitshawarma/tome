"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Book, ShelfStatus } from "@/lib/types";
import { getStorage } from "@/lib/storage";
import styles from "./Dialog.module.css";

interface Props {
  open: boolean;
  onClose: () => void;
}

/**
 * Phase 1: manual entry only. Search, covers and photo uploads arrive in phase 3
 * and will sit above this form.
 */
export function AddBookDialog({ open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<ShelfStatus>("read");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const num = (k: string) => {
      const v = String(f.get(k) ?? "").trim();
      const n = parseInt(v, 10);
      return v && Number.isFinite(n) ? n : undefined;
    };
    const subjects = String(f.get("subjects") ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const book: Book = {
      id: crypto.randomUUID(),
      title: String(f.get("title")).trim(),
      author: String(f.get("author") ?? "").trim(),
      year: num("year"),
      pageCount: num("pages"),
      subjects: subjects.length ? subjects : undefined,
      status,
      createdAt: Date.now(),
    };
    await (await getStorage()).saveBook(book);
    form.reset();
    setStatus("read");
    onClose();
  }

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="add-title"
    >
      <form className={styles.body} onSubmit={submit}>
        <h2 id="add-title" className={styles.heading}>Add a book</h2>
        <p className={styles.note}>Searching Open Library comes next. For now, set it down by hand.</p>

        <label className={styles.field}>
          <span>Title</span>
          <input name="title" required autoFocus autoComplete="off" />
        </label>
        <label className={styles.field}>
          <span>Author</span>
          <input name="author" autoComplete="off" />
        </label>
        <div className={styles.pair}>
          <label className={styles.field}>
            <span>Year</span>
            <input name="year" inputMode="numeric" pattern="-?[0-9]*" autoComplete="off" />
          </label>
          <label className={styles.field}>
            <span>Pages</span>
            <input name="pages" inputMode="numeric" pattern="[0-9]*" autoComplete="off" />
          </label>
        </div>
        <label className={styles.field}>
          <span>Subjects, separated by commas</span>
          <input name="subjects" placeholder="gothic fiction, london" autoComplete="off" />
        </label>

        <fieldset className={styles.choice}>
          <legend>Shelf</legend>
          <label>
            <input type="radio" name="status" checked={status === "read"} onChange={() => setStatus("read")} /> I have read it
          </label>
          <label>
            <input type="radio" name="status" checked={status === "toread"} onChange={() => setStatus("toread")} /> To read
          </label>
        </fieldset>

        <div className={styles.actions}>
          <button type="button" className="quiet-link" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn">Place on shelf</button>
        </div>
      </form>
    </dialog>
  );
}
