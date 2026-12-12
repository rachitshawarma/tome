"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { Book, LetterCase, ShelfStatus, SpineFont, SpineStyle } from "@/lib/types";
import { getStorage } from "@/lib/storage";
import { CLOTH, FOIL_ON_DARK, INK_ON_LIGHT, defaultSpineStyle, resolveSpineStyle } from "@/lib/spine/style";
import { SPINE_FONTS, SPINE_FONT_NAMES } from "@/lib/spine/fonts";
import { PAPER, contrastRatio, luminance, readableOn } from "@/lib/color";
import { describeImage, paletteOf } from "@/lib/images";
import { clamp, spineThickness } from "@/lib/dims";
import { SpineFace } from "../Spine";
import { FrontCover } from "./Covers";
import { PhotoCrop, type PhotoKind } from "../add/PhotoCrop";
import { PhotoSlot, type Photo } from "../add/PhotoSlot";
import { coverImageOf } from "../useImageUrl";
import d from "../Dialog.module.css";
import styles from "./Details.module.css";

type Slot = Photo & { stored?: boolean };

interface Props {
  book: Book;
  onClose: () => void;
  /** Called with the book as saved. */
  onSaved?: (book: Book) => void;
  onRemove: () => void;
}

const CASES: { id: LetterCase; label: string }[] = [
  { id: "upper", label: "CAPITALS" },
  { id: "title", label: "As written" },
  { id: "lower", label: "lower case" },
];

const READABLE = 4.5;

/** Everything about a book that can be changed after it is on the shelf. */
export function BookDetails({ book, onClose, onSaved, onRemove }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [year, setYear] = useState(book.year !== undefined ? String(book.year) : "");
  const [pages, setPages] = useState(book.pageCount !== undefined ? String(book.pageCount) : "");
  const [subjects, setSubjects] = useState((book.subjects ?? []).join(", "));
  const [status, setStatus] = useState<ShelfStatus>(book.status);
  /** undefined = the automatic style. */
  const [style, setStyle] = useState<SpineStyle | undefined>(book.spineStyle);
  const [photos, setPhotos] = useState<Record<PhotoKind, Slot | null>>({ cover: null, spine: null });
  const [loaded, setLoaded] = useState(false);
  const [cropping, setCropping] = useState<{ kind: PhotoKind; file: Blob } | null>(null);
  const [palette, setPalette] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const urls = useRef(new Set<string>());

  useEffect(() => {
    ref.current?.showModal();
    const live = urls.current;
    return () => live.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const photoFrom = (blob: Blob, aspect: number, stored = false): Slot => {
    const url = URL.createObjectURL(blob);
    urls.current.add(url);
    return { blob, url, aspect, original: blob, stored };
  };

  // The reader's current photos, and colours from the cover to choose from.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const s = await getStorage();
      const [coverPhoto, spinePhoto, cover] = await Promise.all([
        book.coverPhotoId ? s.getImage(book.coverPhotoId) : undefined,
        book.spinePhotoId ? s.getImage(book.spinePhotoId) : undefined,
        coverImageOf(book) ? s.getImage(coverImageOf(book)!) : undefined,
      ]);
      if (cancelled) return;
      setPhotos({
        cover: coverPhoto ? photoFrom(coverPhoto, book.coverAspect ?? 0.66, true) : null,
        spine: spinePhoto ? photoFrom(spinePhoto, book.spineAspect ?? 0.12, true) : null,
      });
      setLoaded(true);
      if (cover) paletteOf(cover).then((p) => !cancelled && setPalette(p)).catch(() => {});
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id]);

  const int = (v: string) => {
    const n = parseInt(v.trim(), 10);
    return Number.isFinite(n) ? n : undefined;
  };

  /** The book as it would be saved, for the previews. */
  const draft: Book = useMemo(
    () => ({
      ...book,
      title: title.trim() || book.title,
      author: author.trim(),
      year: int(year),
      pageCount: int(pages),
      subjects: subjects.split(",").map((x) => x.trim()).filter(Boolean),
      status,
      spineStyle: style,
    }),
    [book, title, author, year, pages, subjects, status, style],
  );
  const current = resolveSpineStyle(draft);
  const auto = defaultSpineStyle(draft);
  const edit = (patch: Partial<SpineStyle>) => setStyle({ ...current, ...patch });
  const contrast = contrastRatio(current.background, current.textColor);
  // A new spine colour keeps the lettering if it still reads; otherwise it moves to one that does.
  const pickBackground = (background: string) =>
    edit({
      background,
      textColor:
        contrastRatio(background, current.textColor) >= READABLE
          ? current.textColor
          : readableOn(background, luminance(background) < 0.3 ? FOIL_ON_DARK : INK_ON_LIGHT, READABLE),
    });

  const backgrounds = [...new Set([...(book.coverColor ? [book.coverColor] : []), ...palette, ...CLOTH])].slice(0, 22);
  const inks = [...new Set([FOIL_ON_DARK, INK_ON_LIGHT, PAPER, "#C9A45C", "#8C2F39", ...palette.slice(0, 3)])];

  // Preview sizes.
  const ph = 230;
  const coverAspect = photos.cover?.aspect ?? book.coverAspect ?? 0.66;
  const pw = Math.round(ph * clamp(coverAspect, 0.5, 0.9));
  const sw = photos.spine
    ? Math.round(clamp(photos.spine.aspect * ph, 14, 70))
    : Math.round(clamp(spineThickness(draft.pageCount) * (ph / 240), 16, 64));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      const s = await getStorage();
      const next: Book = { ...draft, title: title.trim(), subjects: draft.subjects?.length ? draft.subjects : undefined };
      const obsolete: string[] = [];

      // Each photo is new (store it), unchanged, or removed.
      for (const kind of ["cover", "spine"] as const) {
        const field = kind === "cover" ? "coverPhotoId" : "spinePhotoId";
        const photo = photos[kind];
        const before = book[field];
        if (photo && !photo.stored) {
          next[field] = await s.putImage(photo.blob);
          if (before) obsolete.push(before);
        } else if (!photo && before) {
          next[field] = undefined;
          obsolete.push(before);
        }
      }
      next.spineAspect = photos.spine?.aspect;

      // Proportions and colour follow whichever cover now shows.
      const showing = photos.cover?.blob ?? (next.coverImageId ? await s.getImage(next.coverImageId) : undefined);
      if (showing) {
        const info = await describeImage(showing);
        next.coverAspect = info.aspect;
        next.coverColor = info.color;
      } else {
        next.coverAspect = undefined;
        next.coverColor = undefined;
      }

      await s.saveBook(next);
      for (const id of obsolete) await s.deleteImage(id);
      onSaved?.(next);
      onClose();
    } catch (err) {
      console.error("Tome: could not save the book", err);
      setError("The changes could not be saved.");
      setSaving(false);
    }
  }

  function finishCrop(result: { blob: Blob; aspect: number }) {
    if (!cropping) return;
    const p = photoFrom(result.blob, result.aspect);
    p.original = cropping.file;
    setPhotos((ps) => ({ ...ps, [cropping.kind]: p }));
    setCropping(null);
  }

  return (
    <dialog
      ref={ref}
      className={`${d.dialog} ${styles.dialog}`}
      aria-labelledby="details-title"
      onCancel={(e) => {
        e.preventDefault();
        if (cropping) setCropping(null);
        else onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current && !cropping) onClose();
      }}
      data-crop={cropping ? "" : undefined}
    >
      {cropping ? (
        <div className={d.body}>
          <PhotoCrop file={cropping.file} kind={cropping.kind} onDone={finishCrop} onCancel={() => setCropping(null)} />
        </div>
      ) : (
        <form className={d.body} onSubmit={save}>
          <h2 id="details-title" className={d.heading}>{book.title}</h2>

          <div className={styles.layout}>
            <div className={styles.previewCol}>
              <div className={styles.preview} aria-label="How it will look">
                <div className={styles.previewSpine} style={{ width: sw, height: ph }}>
                  <SpineFace book={draft} width={sw} height={ph} photoUrl={photos.spine?.url} />
                </div>
                <div style={{ width: pw, height: ph }}>
                  <FrontCover book={draft} width={pw} height={ph} imageUrl={photos.cover?.url} />
                </div>
              </div>
              {photos.spine && <p className={styles.small}>Your photo of the spine is shown; the style below is kept for when you remove it.</p>}
            </div>

            <div className={styles.controls}>
              {/* ---- spine style ---- */}
              <fieldset className={styles.group}>
                <legend>Spine lettering</legend>
                <div className={styles.fonts} role="radiogroup" aria-label="Font">
                  {SPINE_FONT_NAMES.map((f: SpineFont) => (
                    <button
                      key={f}
                      type="button"
                      role="radio"
                      aria-checked={current.font === f}
                      className={`${styles.font} ${current.font === f ? styles.on : ""}`}
                      style={{ fontFamily: SPINE_FONTS[f].css }}
                      onClick={() => edit({ font: f, weight: SPINE_FONTS[f].hasBold ? current.weight : 400 })}
                      title={f}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <div className={styles.row}>
                  <div className={styles.segments} role="radiogroup" aria-label="Letter case">
                    {CASES.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        role="radio"
                        aria-checked={current.letterCase === c.id}
                        className={`${styles.segment} ${current.letterCase === c.id ? styles.on : ""}`}
                        onClick={() => edit({ letterCase: c.id })}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                  <label className={styles.check}>
                    <input
                      type="checkbox"
                      checked={current.weight === 700}
                      disabled={!SPINE_FONTS[current.font].hasBold}
                      onChange={(e) => edit({ weight: e.target.checked ? 700 : 400 })}
                    />{" "}
                    Bold
                  </label>
                </div>
              </fieldset>

              <fieldset className={styles.group}>
                <legend>Spine colour</legend>
                <Swatches colors={backgrounds} value={current.background} label="Spine colour" onPick={pickBackground} />
                <legend className={styles.subLegend}>Lettering colour</legend>
                <Swatches colors={inks} value={current.textColor} label="Lettering colour" onPick={(c) => edit({ textColor: c })} />
                <p className={styles.contrast} aria-live="polite">
                  {contrast >= READABLE ? (
                    "The title reads clearly."
                  ) : (
                    <>
                      The title will be hard to read on this colour.{" "}
                      <button type="button" className="quiet-link" onClick={() => edit({ textColor: readableOn(current.background, current.textColor, READABLE) })}>
                        Use a readable colour
                      </button>
                    </>
                  )}
                </p>
                {style && (
                  <button type="button" className={`quiet-link ${styles.reset}`} onClick={() => setStyle(undefined)}>
                    Go back to the automatic style ({auto.font})
                  </button>
                )}
              </fieldset>

              {/* ---- photos ---- */}
              <fieldset className={styles.group}>
                <legend>Your photos</legend>
                <div className={styles.slots}>
                  <PhotoSlot
                    kind="cover"
                    label="Photo of the cover"
                    photo={photos.cover}
                    onPick={(kind, f) => f?.type.startsWith("image/") && setCropping({ kind, file: f })}
                    onRemove={(kind) => setPhotos((ps) => ({ ...ps, [kind]: null }))}
                    onRecrop={(kind, p) => setCropping({ kind, file: p.original })}
                  />
                  <PhotoSlot
                    kind="spine"
                    label="Photo of the spine"
                    photo={photos.spine}
                    onPick={(kind, f) => f?.type.startsWith("image/") && setCropping({ kind, file: f })}
                    onRemove={(kind) => setPhotos((ps) => ({ ...ps, [kind]: null }))}
                    onRecrop={(kind, p) => setCropping({ kind, file: p.original })}
                  />
                </div>
              </fieldset>

              {/* ---- details ---- */}
              <fieldset className={styles.group}>
                <legend>Details</legend>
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
                <div className={d.choice} role="radiogroup" aria-label="Shelf">
                  <label>
                    <input type="radio" name="details-status" checked={status === "read"} onChange={() => setStatus("read")} /> I have read it
                  </label>
                  <label>
                    <input type="radio" name="details-status" checked={status === "toread"} onChange={() => setStatus("toread")} /> To read
                  </label>
                </div>
                {book.source && (
                  <p className={styles.small}>
                    Details from{" "}
                    <a href={book.source.url} target="_blank" rel="noopener noreferrer">
                      {book.source.name}
                    </a>
                  </p>
                )}
              </fieldset>

              <div className={styles.remove}>
                <button type="button" className={`quiet-link ${styles.danger}`} onClick={onRemove}>
                  Take this book off the shelf
                </button>
                <span className={styles.small}> You can undo this for a few seconds.</span>
              </div>
            </div>
          </div>

          {error && <p className={styles.error} role="alert">{error}</p>}
          <div className={`${d.actions} ${styles.actions}`}>
            <button type="button" className="quiet-link" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn" disabled={saving || !loaded}>{saving ? "Saving…" : "Save"}</button>
          </div>
        </form>
      )}
    </dialog>
  );

}

function Swatches({ colors, value, label, onPick }: { colors: string[]; value: string; label: string; onPick: (c: string) => void }) {
  const custom = !colors.some((c) => c.toLowerCase() === value.toLowerCase());
  return (
    <div className={styles.swatches} role="radiogroup" aria-label={label}>
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={c.toLowerCase() === value.toLowerCase()}
          aria-label={c}
          title={c}
          className={`${styles.swatch} ${c.toLowerCase() === value.toLowerCase() ? styles.swatchOn : ""}`}
          style={{ background: c }}
          onClick={() => onPick(c)}
        />
      ))}
      <label className={`${styles.swatch} ${styles.picker} ${custom ? styles.swatchOn : ""}`} title="Any colour" style={custom ? { background: value } : undefined}>
        <input type="color" value={value.length === 7 ? value : "#7a6a58"} onChange={(e) => onPick(e.target.value.toUpperCase())} aria-label={`${label}: any colour`} />
      </label>
    </div>
  );
}
