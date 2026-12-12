"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { Book, ShelfStatus, SpineFont, SpineStyle } from "@/lib/types";
import { getStorage } from "@/lib/storage";
import { forgetNotes } from "@/lib/notes";
import { contrastRatio } from "@/lib/color";
import { describeImage, loadBitmap, palette, stripColor } from "@/lib/images";
import { CLOTH_COLOURS, DEFAULT_ART_POSITION, FOIL, INK_LETTERING, applyCase, defaultSpineStyle, resolveSpineStyle, textFor } from "@/lib/spine/style";
import { SPINE_FONTS, SPINE_FONT_NAMES } from "@/lib/spine/fonts";
import { spineThickness } from "@/lib/dims";
import { SpineFace } from "../Spine";
import { FrontCover } from "../book/Covers";
import { PhotoCrop, type PhotoKind } from "../add/PhotoCrop";
import { coverImageOf, useImageUrl } from "../useImageUrl";
import d from "../Dialog.module.css";
import styles from "./Edit.module.css";

interface Props {
  book: Book;
  onClose: () => void;
}

/** A new photo waiting to be saved, or null when the reader removed the old one. */
type PhotoChange = { blob: Blob; url: string; aspect: number } | null | undefined;

const PAPER_LETTERING = "#FCFBF8";
/** Large display lettering needs less contrast than body text; below this it is hard to read. */
const MIN_CONTRAST = 3;

/**
 * Everything about a book that can change after it is shelved: its spine, its photos,
 * its details, and whether it stays at all. Nothing is stored until "Save".
 */
export function EditBookDialog({ book, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  // ---- details ----
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [year, setYear] = useState(book.year?.toString() ?? "");
  const [pages, setPages] = useState(book.pageCount?.toString() ?? "");
  const [subjects, setSubjects] = useState((book.subjects ?? []).join(", "));
  const [status, setStatus] = useState<ShelfStatus>(book.status);

  // ---- photos ----
  const [coverPhoto, setCoverPhoto] = useState<PhotoChange>(undefined);
  const [spinePhoto, setSpinePhoto] = useState<PhotoChange>(undefined);
  const [cropping, setCropping] = useState<{ kind: PhotoKind; file: Blob } | null>(null);
  const [coverFacts, setCoverFacts] = useState<{ color: string; edge: string } | null>(null);

  // ---- spine style ----
  /** Undefined while the reader keeps the suggested style. */
  const [style, setStyle] = useState<SpineStyle | undefined>(book.spineStyle);
  /** Lettering follows the background until the reader picks a colour of their own. */
  const [autoText, setAutoText] = useState(!book.spineStyle);

  const [confirmRemove, setConfirmRemove] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Object URLs made here are released when the dialog goes.
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const int = (v: string) => {
    const n = parseInt(v.trim(), 10);
    return Number.isFinite(n) ? n : undefined;
  };

  // The cover as it will be after saving: a new photo, the stored photo, the downloaded cover, or none.
  const storedCoverUrl = useImageUrl(coverImageOf(book));
  const downloadedUrl = useImageUrl(book.coverImageId);
  const coverUrl =
    coverPhoto === undefined ? storedCoverUrl : coverPhoto === null ? downloadedUrl : coverPhoto.url;
  const storedSpineUrl = useImageUrl(book.spinePhotoId);
  const spineUrl = spinePhoto === undefined ? storedSpineUrl : spinePhoto === null ? undefined : spinePhoto.url;

  // Colours from the cover, for swatches and for the art strip's veil.
  const [coverBitmap, setCoverBitmap] = useState<ImageBitmap | null>(null);
  useEffect(() => {
    if (!coverUrl) {
      setCoverBitmap(null);
      return;
    }
    let cancelled = false;
    fetch(coverUrl)
      .then((r) => r.blob())
      .then((b) => loadBitmap(b, 400))
      .then((bmp) => (cancelled ? bmp.close() : setCoverBitmap(bmp)))
      .catch(() => !cancelled && setCoverBitmap(null));
    return () => {
      cancelled = true;
    };
  }, [coverUrl]);
  useEffect(() => () => coverBitmap?.close(), [coverBitmap]);
  const coverColours = useMemo(() => (coverBitmap ? palette(coverBitmap, 5) : []), [coverBitmap]);

  // A new cover photo brings new colours.
  useEffect(() => {
    if (!coverPhoto) {
      setCoverFacts(null);
      return;
    }
    describeImage(coverPhoto.blob).then(setCoverFacts).catch(() => {});
  }, [coverPhoto]);

  const hasCover = !!coverUrl;

  /** The book as it will be saved (photos aside), for previews. */
  const draft: Book = useMemo(() => {
    const next: Book = {
      ...book,
      title: title.trim() || book.title,
      author: author.trim(),
      year: int(year),
      pageCount: int(pages) && int(pages)! > 0 ? int(pages) : undefined,
      subjects: [...new Map(subjects.split(",").map((s) => s.trim()).filter(Boolean).map((s) => [s.toLowerCase(), s])).values()],
      status,
      spineStyle: style,
      coverColor: coverFacts?.color ?? (coverPhoto === undefined ? book.coverColor : undefined),
      coverEdgeColor: coverFacts?.edge ?? (coverPhoto === undefined ? book.coverEdgeColor : undefined),
      // Stand-ins so the preview knows whether there is a cover or spine photo.
      coverPhotoId: coverPhoto === undefined ? book.coverPhotoId : coverPhoto ? "pending" : undefined,
      spinePhotoId: spinePhoto === undefined ? book.spinePhotoId : spinePhoto ? "pending" : undefined,
    };
    if (!next.subjects?.length) next.subjects = undefined;
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, title, author, year, pages, subjects, status, style, coverPhoto, spinePhoto, coverFacts]);

  const current = resolveSpineStyle(draft);
  const suggested = defaultSpineStyle(draft);
  const contrast = contrastRatio(current.background, current.textColor);

  /** Any change to the style makes it the reader's own. */
  function changeStyle(patch: Partial<SpineStyle>) {
    const next = { ...current, ...patch };
    const bgChanged = patch.background !== undefined || patch.art !== undefined;
    if (patch.textColor !== undefined) setAutoText(false);
    // A new background re-picks the lettering if it follows the background, or if the
    // reader's own colour would no longer be readable on it.
    else if (bgChanged && (autoText || contrastRatio(next.background, next.textColor) < 4.5)) next.textColor = textFor(next.background);
    setStyle(next);
  }

  function takeArtFrom(pos: number) {
    const background = coverBitmap ? stripColor(coverBitmap, pos) : current.background;
    changeStyle({ art: "cover", artPosition: pos, background });
  }

  function resetStyle() {
    setStyle(undefined);
    setAutoText(true);
  }

  function pick(kind: PhotoKind, file: File | undefined) {
    if (file && file.type.startsWith("image/")) setCropping({ kind, file });
  }

  function finishCrop(result: { blob: Blob; aspect: number }) {
    if (!cropping) return;
    const url = URL.createObjectURL(result.blob);
    urls.current.push(url);
    const change = { blob: result.blob, url, aspect: result.aspect };
    if (cropping.kind === "cover") setCoverPhoto(change);
    else setSpinePhoto(change);
    setCropping(null);
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    setError("");
    try {
      const s = await getStorage();
      const fresh = (await s.getBook(book.id)) ?? book;
      const next: Book = {
        ...fresh,
        ...draft,
        // Photos and the facts drawn from them are settled below, from what is stored now.
        coverPhotoId: fresh.coverPhotoId,
        spinePhotoId: fresh.spinePhotoId,
        coverColor: fresh.coverColor,
        coverEdgeColor: fresh.coverEdgeColor,
      };
      const drop: string[] = [];

      if (coverPhoto !== undefined) {
        if (fresh.coverPhotoId) drop.push(fresh.coverPhotoId);
        next.coverPhotoId = coverPhoto ? await s.putImage(coverPhoto.blob) : undefined;
        // Proportions and colours now come from whichever cover remains.
        const coverBlob = coverPhoto?.blob ?? (next.coverImageId ? await s.getImage(next.coverImageId) : undefined);
        if (coverBlob) {
          const facts = await describeImage(coverBlob);
          next.coverAspect = coverPhoto?.aspect ?? facts.aspect;
          next.coverColor = facts.color;
          next.coverEdgeColor = facts.edge;
        } else {
          next.coverAspect = undefined;
          next.coverColor = undefined;
          next.coverEdgeColor = undefined;
        }
      }
      if (spinePhoto !== undefined) {
        if (fresh.spinePhotoId) drop.push(fresh.spinePhotoId);
        next.spinePhotoId = spinePhoto ? await s.putImage(spinePhoto.blob) : undefined;
        next.spineAspect = spinePhoto?.aspect;
      }
      if (!next.spineStyle) delete next.spineStyle;
      await s.saveBook(next);
      await Promise.all(drop.map((id) => s.deleteImage(id)));
      onClose();
    } catch (e) {
      console.error("Tome: could not save changes", e);
      setError("The changes could not be saved. Your browser may be out of storage space.");
      setSaving(false);
    }
  }

  async function remove() {
    const s = await getStorage();
    await s.deleteBooks([book.id]);
    forgetNotes([book.id]);
    onClose();
  }

  // ---- preview sizes ----
  const previewH = 280;
  const aspect = coverPhoto ? coverPhoto.aspect : (book.coverAspect ?? 0.66);
  const coverW = Math.round(previewH * Math.min(Math.max(aspect, 0.5), 0.9) * 0.62);
  const coverH = Math.round(coverW / Math.min(Math.max(aspect, 0.5), 0.9));
  const spinePreviewW = spineUrl
    ? Math.round(Math.min(90, Math.max(16, (spinePhoto?.aspect ?? book.spineAspect ?? 0.12) * previewH)))
    : Math.round(spineThickness(draft.pageCount) * (previewH / 240) * 1.15);

  const textSwatches = [...new Set([FOIL, INK_LETTERING, PAPER_LETTERING, ...coverColours])];
  const bgSwatches = [...new Set([...coverColours, ...CLOTH_COLOURS])].slice(0, 16);

  if (cropping) {
    return (
      <dialog ref={ref} className={`${d.dialog} ${styles.dialog}`} onCancel={(e) => { e.preventDefault(); setCropping(null); }}>
        <div className={d.body}>
          <PhotoCrop file={cropping.file} kind={cropping.kind} onDone={finishCrop} onCancel={() => setCropping(null)} />
        </div>
      </dialog>
    );
  }

  return (
    <dialog
      ref={ref}
      className={`${d.dialog} ${styles.dialog}`}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="edit-title"
    >
      <div className={d.body}>
        <h2 id="edit-title" className={d.heading}>{book.title}</h2>

        <div className={styles.layout}>
          {/* ---- live preview ---- */}
          <div className={styles.preview} aria-label="How it will look">
            <div className={styles.previewBooks}>
              <div style={{ width: spinePreviewW, height: previewH }} className={styles.previewSpine}>
                <SpineFace book={draft} width={spinePreviewW} height={previewH} photoUrl={spineUrl} coverUrl={coverUrl ?? undefined} />
              </div>
              <div style={{ width: coverW, height: coverH }} className={styles.previewCover}>
                <FrontCover book={draft} width={coverW} height={coverH} imageUrl={coverUrl ?? undefined} />
              </div>
            </div>
            {spineUrl && <p className={styles.small}>Your spine photo is shown on the shelf. Remove it to use the style below.</p>}
          </div>

          <div className={styles.controls}>
            {/* ---- spine ---- */}
            <section className={styles.group} aria-labelledby="spine-h">
              <h3 id="spine-h" className={styles.groupTitle}>Spine</h3>

              <fieldset className={styles.fonts}>
                <legend className={styles.label}>Lettering</legend>
                {SPINE_FONT_NAMES.map((f: SpineFont) => (
                  <label key={f} className={`${styles.font} ${current.font === f ? styles.on : ""}`} title={f}>
                    <input type="radio" name="font" checked={current.font === f} onChange={() => changeStyle({ font: f, weight: SPINE_FONTS[f].hasBold ? current.weight : 400 })} />
                    <span style={{ fontFamily: SPINE_FONTS[f].css, fontWeight: SPINE_FONTS[f].hasBold ? current.weight : 400 }}>
                      {applyCase(draft.title.length > 18 ? draft.title.slice(0, 16).trimEnd() + "…" : draft.title, current.letterCase)}
                    </span>
                    <small>{f}</small>
                  </label>
                ))}
              </fieldset>

              <div className={styles.row}>
                <fieldset className={styles.segmented}>
                  <legend className={styles.label}>Case</legend>
                  {(
                    [
                      ["title", "As written"],
                      ["upper", "CAPITALS"],
                      ["lower", "lower"],
                    ] as const
                  ).map(([v, l]) => (
                    <label key={v} className={current.letterCase === v ? styles.on : ""}>
                      <input type="radio" name="case" checked={current.letterCase === v} onChange={() => changeStyle({ letterCase: v })} />
                      {l}
                    </label>
                  ))}
                </fieldset>
                <fieldset className={styles.segmented} disabled={!SPINE_FONTS[current.font].hasBold}>
                  <legend className={styles.label}>Weight</legend>
                  {(
                    [
                      [400, "Regular"],
                      [700, "Bold"],
                    ] as const
                  ).map(([v, l]) => (
                    <label key={v} className={current.weight === v ? styles.on : ""}>
                      <input type="radio" name="weight" checked={current.weight === v} onChange={() => changeStyle({ weight: v })} />
                      {l}
                    </label>
                  ))}
                </fieldset>
              </div>

              <fieldset className={styles.plainFieldset}>
                <legend className={styles.label}>Background</legend>
                {hasCover && (
                  <div className={styles.artRow}>
                    <label className={styles.radioLine}>
                      <input type="radio" name="bg" checked={current.art === "cover"} onChange={() => takeArtFrom(current.artPosition ?? DEFAULT_ART_POSITION)} />
                      A strip of the cover
                    </label>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round((current.artPosition ?? DEFAULT_ART_POSITION) * 100)}
                      onChange={(e) => takeArtFrom(Number(e.target.value) / 100)}
                      aria-label="Where on the cover the strip is taken from"
                      className={styles.range}
                      disabled={current.art !== "cover"}
                    />
                  </div>
                )}
                <label className={styles.radioLine}>
                  <input type="radio" name="bg" checked={current.art !== "cover"} onChange={() => changeStyle({ art: "plain" })} />
                  A plain colour
                </label>
                <Swatches
                  colours={bgSwatches}
                  value={current.art !== "cover" ? current.background : undefined}
                  onPick={(c) => changeStyle({ art: "plain", background: c })}
                  label="Spine colour"
                />
              </fieldset>

              <fieldset className={styles.plainFieldset}>
                <legend className={styles.label}>Lettering colour</legend>
                <Swatches colours={textSwatches} value={current.textColor} onPick={(c) => changeStyle({ textColor: c })} label="Lettering colour" />
                {contrast < MIN_CONTRAST && (
                  <p className={styles.warn} role="status">
                    This lettering will be hard to read on that background.{" "}
                    <button type="button" className="quiet-link" onClick={() => { setAutoText(true); changeStyle({ textColor: textFor(current.background) }); }}>
                      Use a readable colour
                    </button>
                  </p>
                )}
              </fieldset>

              {style && (
                <button type="button" className={`quiet-link ${styles.reset}`} onClick={resetStyle}>
                  Back to the suggested style ({suggested.font})
                </button>
              )}
            </section>

            {/* ---- photos ---- */}
            <section className={styles.group} aria-labelledby="photos-h">
              <h3 id="photos-h" className={styles.groupTitle}>Your photos</h3>
              <PhotoRow
                label="Cover"
                url={coverPhoto === undefined ? (book.coverPhotoId ? storedCoverUrl : undefined) : coverPhoto?.url}
                onPick={(f) => pick("cover", f)}
                onRemove={() => setCoverPhoto(null)}
                note={!book.coverPhotoId && !coverPhoto ? (book.coverImageId ? "Using the downloaded cover." : "A cloth binding is made for it.") : undefined}
              />
              <PhotoRow
                label="Spine"
                url={spineUrl}
                onPick={(f) => pick("spine", f)}
                onRemove={() => setSpinePhoto(null)}
                note={!spineUrl ? "The spine is made from the style above." : undefined}
                narrow
              />
            </section>

            {/* ---- details ---- */}
            <section className={styles.group} aria-labelledby="details-h">
              <h3 id="details-h" className={styles.groupTitle}>Details</h3>
              <label className={d.field}>
                <span>Title</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} required autoComplete="off" />
              </label>
              <label className={d.field}>
                <span>Author</span>
                <input value={author} onChange={(e) => setAuthor(e.target.value)} autoComplete="off" />
              </label>
              <div className={d.pair}>
                <label className={d.field}>
                  <span>First published</span>
                  <input value={year} onChange={(e) => setYear(e.target.value)} inputMode="numeric" autoComplete="off" />
                </label>
                <label className={d.field}>
                  <span>Pages</span>
                  <input value={pages} onChange={(e) => setPages(e.target.value)} inputMode="numeric" autoComplete="off" />
                </label>
              </div>
              <label className={d.field}>
                <span>Subjects, separated by commas</span>
                <input value={subjects} onChange={(e) => setSubjects(e.target.value)} autoComplete="off" />
              </label>
              <fieldset className={d.choice}>
                <legend>Shelf</legend>
                <label>
                  <input type="radio" name="status" checked={status === "read"} onChange={() => setStatus("read")} /> I have read it
                </label>
                <label>
                  <input type="radio" name="status" checked={status === "toread"} onChange={() => setStatus("toread")} /> To read
                </label>
              </fieldset>
              {book.source && (
                <p className={styles.small}>
                  Details from{" "}
                  <a href={book.source.url} target="_blank" rel="noopener noreferrer">
                    {book.source.name}
                  </a>
                </p>
              )}
            </section>
          </div>
        </div>

        {error && <p className={styles.warn} role="alert">{error}</p>}
        <div className={styles.foot}>
          {confirmRemove ? (
            <span className={styles.confirm} role="group" aria-label="Remove this book">
              Remove it, with everything written in it?{" "}
              <button type="button" className={`quiet-link ${styles.danger}`} onClick={remove}>Remove</button>{" "}
              <button type="button" className="quiet-link" onClick={() => setConfirmRemove(false)}>Keep it</button>
            </span>
          ) : (
            <button type="button" className={`quiet-link ${styles.danger}`} onClick={() => setConfirmRemove(true)}>
              Remove this book
            </button>
          )}
          <span className={styles.footActions}>
            <button type="button" className="quiet-link" onClick={onClose}>Cancel</button>
            <button type="button" className="btn" onClick={save} disabled={saving || !title.trim()}>
              {saving ? "Saving…" : "Save"}
            </button>
          </span>
        </div>
      </div>
    </dialog>
  );
}

function Swatches({ colours, value, onPick, label }: { colours: string[]; value?: string; onPick: (c: string) => void; label: string }) {
  const custom = value && !colours.includes(value.toUpperCase()) && !colours.includes(value) ? value : undefined;
  return (
    <div className={styles.swatches} role="radiogroup" aria-label={label}>
      {[...colours, ...(custom ? [custom] : [])].map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={value?.toUpperCase() === c.toUpperCase()}
          aria-label={c}
          title={c}
          className={`${styles.swatch} ${value?.toUpperCase() === c.toUpperCase() ? styles.swatchOn : ""}`}
          style={{ "--c": c } as CSSProperties}
          onClick={() => onPick(c)}
        />
      ))}
      <label className={styles.customColour} title="Any colour">
        <input type="color" value={value && /^#[0-9a-f]{6}$/i.test(value) ? value : "#7a6a58"} onChange={(e) => onPick(e.target.value.toUpperCase())} aria-label={`${label}: any colour`} />
        <span aria-hidden>+</span>
      </label>
    </div>
  );
}

function PhotoRow({ label, url, onPick, onRemove, note, narrow }: { label: string; url?: string; onPick: (f: File | undefined) => void; onRemove: () => void; note?: string; narrow?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      className={styles.photoRow}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        onPick(e.dataTransfer.files[0]);
      }}
    >
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ""; }} />
      <span className={styles.label}>{label}</span>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" className={narrow ? styles.thumbNarrow : styles.thumb} />
      ) : (
        <span className={narrow ? styles.thumbNarrowEmpty : styles.thumbEmpty} aria-hidden />
      )}
      <span className={styles.photoLinks}>
        <button type="button" className="quiet-link" onClick={() => input.current?.click()}>
          {url ? "Replace with a new photo" : "Add your photo"}
        </button>
        {url && (
          <button type="button" className="quiet-link" onClick={onRemove}>Remove my photo</button>
        )}
        {note && <span className={styles.small}>{note}</span>}
      </span>
    </div>
  );
}
