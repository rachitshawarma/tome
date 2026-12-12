"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from "react";
import type { Book, BookSource, ShelfStatus } from "@/lib/types";
import { getStorage } from "@/lib/storage";
import { asIsbn, type CatalogEdition, type CatalogWork, type EditionsResponse, type SearchResponse } from "@/lib/catalog";
import { describeImage } from "@/lib/images";
import { FrontCover } from "../book/Covers";
import { SpineFace } from "../Spine";
import { PhotoCrop, type PhotoKind } from "./PhotoCrop";
import d from "../Dialog.module.css";
import styles from "./Add.module.css";

interface Props {
  open: boolean;
  onClose: () => void;
}

type Step = "search" | "editions" | "details";

interface Draft {
  title: string;
  author: string;
  year: string;
  pages: string;
  subjects: string;
  status: ShelfStatus;
  isbn?: string;
  publisher?: string;
  source?: BookSource;
}

interface Picture {
  blob: Blob;
  url: string;
  aspect: number;
  color?: string;
  edge?: string;
}

interface Photo extends Picture {
  /** The photo as taken, so it can be straightened again. */
  original: Blob;
}

const EMPTY: Draft = { title: "", author: "", year: "", pages: "", subjects: "", status: "read" };

function picture(blob: Blob, info: { aspect: number; color?: string; edge?: string }): Picture {
  return { blob, url: URL.createObjectURL(blob), ...info };
}

/** Fetches a catalogue cover through our server and checks it's a real picture. */
async function downloadCover(urls: string[], signal: AbortSignal): Promise<Picture | null> {
  for (const u of urls) {
    try {
      const res = await fetch(`/api/cover?url=${encodeURIComponent(u)}`, { signal });
      if (!res.ok) continue;
      const blob = await res.blob();
      const info = await describeImage(blob);
      if (info.aspect > 0.3 && info.aspect < 1.6) return picture(blob, info);
    } catch (e) {
      if (signal.aborted) throw e;
    }
  }
  return null;
}

export function AddBookDialog({ open, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState<Step>("search");

  // search
  const [query, setQuery] = useState("");
  const [searched, setSearched] = useState("");
  const [searchState, setSearchState] = useState<"idle" | "loading" | "done" | "failed">("idle");
  const [results, setResults] = useState<CatalogWork[]>([]);
  const [sources, setSources] = useState<SearchResponse["sources"] | null>(null);
  const searchAbort = useRef<AbortController | null>(null);

  // editions
  const [work, setWork] = useState<CatalogWork | null>(null);
  const [editions, setEditions] = useState<CatalogEdition[]>([]);
  const [editionsState, setEditionsState] = useState<"loading" | "done" | "failed">("loading");

  // details
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [cover, setCover] = useState<Picture | null>(null);
  const [coverState, setCoverState] = useState<"none" | "loading" | "ready" | "missing">("none");
  const coverAbort = useRef<AbortController | null>(null);
  const [photos, setPhotos] = useState<Record<PhotoKind, Photo | null>>({ cover: null, spine: null });
  const [cropping, setCropping] = useState<{ kind: PhotoKind; file: Blob } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  // Object URLs are released when they are replaced or the dialog goes away.
  const live = useRef(new Set<string>());
  const track = <T extends Picture | null>(p: T): T => {
    if (p) live.current.add(p.url);
    return p;
  };
  const release = (p: Picture | null) => {
    if (p) {
      URL.revokeObjectURL(p.url);
      live.current.delete(p.url);
    }
  };
  useEffect(() => {
    const urls = live.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
      searchAbort.current?.abort();
      coverAbort.current?.abort();
    };
  }, []);

  // ---------- search ----------

  async function runSearch(q: string) {
    const term = q.trim();
    if (term.length < 2) return;
    searchAbort.current?.abort();
    const ctl = new AbortController();
    searchAbort.current = ctl;
    setSearchState("loading");
    setSearched(term);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(term)}`, { signal: ctl.signal });
      const data = (await res.json()) as SearchResponse;
      setResults(data.results ?? []);
      setSources(data.sources ?? null);
      setSearchState(res.ok ? "done" : "failed");
    } catch {
      if (!ctl.signal.aborted) setSearchState("failed");
    }
  }

  // Search a moment after typing stops.
  useEffect(() => {
    const term = query.trim();
    if (term.length < 3 || term === searched) return;
    const t = setTimeout(() => runSearch(term), 650);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function submitSearch(e: FormEvent) {
    e.preventDefault();
    runSearch(query);
  }

  function chooseWork(w: CatalogWork) {
    setWork(w);
    if (w.edition) {
      chooseEdition(w.edition, w);
      return;
    }
    setStep("editions");
    setEditions([]);
    setEditionsState("loading");
    fetch(`/api/editions?work=${encodeURIComponent(w.workId ?? "")}`)
      .then(async (res) => {
        const data = (await res.json()) as EditionsResponse;
        setEditions(data.editions ?? []);
        setEditionsState(res.ok ? "done" : "failed");
      })
      .catch(() => setEditionsState("failed"));
  }

  // ---------- details ----------

  function startCover(urls: string[]) {
    coverAbort.current?.abort();
    release(cover);
    setCover(null);
    if (!urls.length) {
      setCoverState("missing");
      return;
    }
    const ctl = new AbortController();
    coverAbort.current = ctl;
    setCoverState("loading");
    downloadCover(urls, ctl.signal)
      .then((p) => {
        if (ctl.signal.aborted) return release(p);
        setCover(track(p));
        setCoverState(p ? "ready" : "missing");
      })
      .catch(() => {});
  }

  /** `ed` may be undefined for "without a cover". */
  function chooseEdition(ed: CatalogEdition | undefined, w: CatalogWork | null = work) {
    const base = w ?? ed;
    setDraft({
      title: w?.title ?? ed?.title ?? "",
      author: w?.author || ed?.author || "",
      // The year it first appeared suits the spine lettering better than a reprint's date.
      year: String(w?.year ?? ed?.year ?? ""),
      pages: String(ed?.pageCount ?? w?.pageCount ?? ""),
      subjects: (w?.subjects ?? []).join(", "),
      status: draft.status,
      isbn: ed?.isbn,
      publisher: ed?.publisher,
      source: base ? { name: base.source, url: ed?.url ?? base.url } : undefined,
    });
    startCover(ed ? ([ed.coverLarge, ed.coverThumb].filter(Boolean) as string[]) : []);
    setStep("details");
  }

  function enterByHand() {
    coverAbort.current?.abort();
    release(cover);
    setCover(null);
    setCoverState("none");
    setWork(null);
    const q = query.trim();
    setDraft({ ...EMPTY, status: draft.status, title: q && !asIsbn(q) ? q : "", isbn: asIsbn(q) ?? undefined });
    setStep("details");
  }

  function backFromDetails() {
    coverAbort.current?.abort();
    setStep(work && !work.edition ? "editions" : "search");
  }

  const set = (k: keyof Draft) => (e: { target: { value: string } }) => setDraft((dr) => ({ ...dr, [k]: e.target.value }));

  function pickFile(kind: PhotoKind, file: File | undefined) {
    if (file && file.type.startsWith("image/")) setCropping({ kind, file });
  }

  function finishCrop(result: { blob: Blob; aspect: number }) {
    if (!cropping) return;
    const { kind, file } = cropping;
    release(photos[kind]);
    const p = track(picture(result.blob, { aspect: result.aspect })) as Photo;
    p.original = file;
    setPhotos((ps) => ({ ...ps, [kind]: p }));
    setCropping(null);
    if (kind === "cover") {
      describeImage(result.blob)
        .then(({ color, edge }) => setPhotos((ps) => (ps.cover === p ? { ...ps, cover: { ...p, color, edge } } : ps)))
        .catch(() => {});
    }
  }

  function removePhoto(kind: PhotoKind) {
    release(photos[kind]);
    setPhotos((ps) => ({ ...ps, [kind]: null }));
  }

  const int = (v: string) => {
    const n = parseInt(v.trim(), 10);
    return Number.isFinite(n) ? n : undefined;
  };

  /** What the book will look like, for the preview. */
  const preview: Book = useMemo(
    () => ({
      id: "preview",
      title: draft.title.trim() || "Untitled",
      author: draft.author.trim(),
      year: int(draft.year),
      pageCount: int(draft.pages),
      subjects: [...new Map(draft.subjects.split(",").map((s) => s.trim()).filter(Boolean).map((s) => [s.toLowerCase(), s])).values()],
      coverColor: cover?.color,
      coverEdgeColor: photos.cover?.edge ?? cover?.edge,
      // Stands in for the cover that will be stored, so the preview spine shows its art.
      coverImageId: photos.cover || cover ? "preview" : undefined,
      status: draft.status,
      createdAt: 0,
    }),
    [draft, cover, photos.cover],
  );

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!draft.title.trim() || saving) return;
    setSaving(true);
    setSaveError("");
    try {
      const s = await getStorage();
      const coverPhoto = photos.cover;
      const spinePhoto = photos.spine;
      const facts = coverPhoto ? await describeImage(coverPhoto.blob) : cover;
      const book: Book = {
        id: crypto.randomUUID(),
        title: draft.title.trim(),
        author: draft.author.trim(),
        year: int(draft.year),
        pageCount: int(draft.pages) && int(draft.pages)! > 0 ? int(draft.pages) : undefined,
        subjects: preview.subjects?.length ? preview.subjects : undefined,
        isbn: draft.isbn,
        publisher: draft.publisher,
        source: draft.source,
        status: draft.status,
        createdAt: Date.now(),
        coverAspect: coverPhoto?.aspect ?? cover?.aspect,
        coverColor: facts?.color,
        coverEdgeColor: facts?.edge,
        coverImageId: cover ? await s.putImage(cover.blob) : undefined,
        coverPhotoId: coverPhoto ? await s.putImage(coverPhoto.blob) : undefined,
        spinePhotoId: spinePhoto ? await s.putImage(spinePhoto.blob) : undefined,
        spineAspect: spinePhoto?.aspect,
      };
      await s.saveBook(book);
      onClose();
    } catch (err) {
      console.error("Tome: could not save the book", err);
      setSaveError("The book could not be saved. Your browser may be out of storage space.");
      setSaving(false);
    }
  }

  // ---------- render ----------

  const coverUrl = photos.cover?.url ?? cover?.url;
  const coverAspect = photos.cover?.aspect ?? cover?.aspect ?? 0.66;
  const pw = 132;
  const ph = Math.round(pw / Math.min(Math.max(coverAspect, 0.5), 0.9));
  const spineW = photos.spine ? Math.max(14, Math.min(60, Math.round(photos.spine.aspect * ph))) : Math.max(18, Math.min(44, Math.round(14 + (preview.pageCount ?? 300) * 0.035)));

  return (
    <dialog
      ref={ref}
      className={`${d.dialog} ${styles.dialog}`}
      data-step={cropping ? "crop" : step}
      onClose={onClose}
      onCancel={(e) => {
        if (cropping) {
          e.preventDefault();
          setCropping(null);
        }
      }}
      onClick={(e) => {
        if (e.target === ref.current && !cropping) onClose();
      }}
      aria-labelledby="add-title"
    >
      {cropping ? (
        <div className={d.body}>
          <PhotoCrop file={cropping.file} kind={cropping.kind} onDone={finishCrop} onCancel={() => setCropping(null)} />
        </div>
      ) : step === "search" ? (
        <div className={d.body}>
          <h2 id="add-title" className={d.heading}>Add a book</h2>
          <form className={styles.searchRow} onSubmit={submitSearch} role="search">
            <label className={`${d.field} ${styles.grow}`}>
              <span>Title, author or ISBN</span>
              <input
                name="q"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                autoFocus
                autoComplete="off"
                spellCheck={false}
                placeholder="The Remains of the Day"
              />
            </label>
            <button type="submit" className="btn">Search</button>
          </form>

          <p className={styles.status} aria-live="polite">
            {searchState === "loading" && "Looking through the catalogue…"}
            {searchState === "failed" && "Open Library isn't answering just now. Try again in a moment, or set the book down by hand."}
            {searchState === "done" && results.length === 0 && `Nothing found for “${searched}”.`}
            {searchState === "done" && sources?.googleBooks === "failed" && results.length > 0 && "Google Books didn't answer, so these are from Open Library alone."}
          </p>

          {results.length > 0 && searchState !== "failed" && (
            <ul className={styles.results}>
              {results.map((w) => (
                <li key={w.key}>
                  <button type="button" className={styles.result} onClick={() => chooseWork(w)}>
                    <Thumb src={w.coverThumb} title={w.title} />
                    <span className={styles.resultText}>
                      <span className={styles.resultTitle}>{w.title}</span>
                      <span className={styles.resultMeta}>
                        {[w.author, w.year].filter(Boolean).join(", ")}
                        {w.source === "Google Books" && <span className={styles.sourceTag}> · Google Books</span>}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className={d.actions}>
            <button type="button" className="quiet-link" onClick={enterByHand}>
              {searchState === "done" || searchState === "failed" ? "Not there? Set it down by hand" : "Or set it down by hand"}
            </button>
          </div>
        </div>
      ) : step === "editions" && work ? (
        <div className={d.body}>
          <button type="button" className={`quiet-link ${styles.back}`} onClick={() => setStep("search")}>‹ Back to the search</button>
          <h2 id="add-title" className={d.heading}>{work.title}</h2>
          <p className={d.note}>Choose the printing on your shelf, so the cover matches yours.</p>
          {editionsState === "loading" && <p className={styles.status} aria-live="polite">Gathering the printings…</p>}
          {editionsState === "failed" && (
            <p className={styles.status} aria-live="polite">
              The printings couldn&apos;t be fetched just now. You can carry on with the details already found.
            </p>
          )}
          <ul className={styles.editions}>
            <li>
              <button type="button" className={styles.edition} onClick={() => chooseEdition(undefined)}>
                <span className={styles.editionBlank} aria-hidden>❦</span>
                <span className={styles.editionCaption}>Without a cover</span>
                <span className={styles.editionMeta}>A cloth binding is made for it</span>
              </button>
            </li>
            {editions.map((ed) => (
              <li key={ed.key}>
                <button type="button" className={styles.edition} onClick={() => chooseEdition(ed)}>
                  <Thumb src={ed.coverThumb} title={ed.title || work.title} large />
                  <span className={styles.editionCaption}>{ed.publisher ?? "Publisher unknown"}</span>
                  <span className={styles.editionMeta}>
                    {[ed.year, ed.pageCount && `${ed.pageCount} pages`].filter(Boolean).join(" · ") || " "}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <form className={d.body} onSubmit={save}>
          <button type="button" className={`quiet-link ${styles.back}`} onClick={backFromDetails}>‹ Back</button>
          <h2 id="add-title" className={d.heading}>{draft.source ? "Your copy" : "Set it down by hand"}</h2>

          <div className={styles.details}>
            <div className={styles.previewCol}>
              <div className={styles.bookPreview} aria-label="How it will look">
                <div className={styles.previewSpine} style={{ width: spineW, height: ph }}>
                  <SpineFace book={preview} width={spineW} height={ph} photoUrl={photos.spine?.url} coverUrl={photos.cover?.url ?? cover?.url} />
                </div>
                <div className={styles.previewCover} style={{ width: pw, height: ph }}>
                  <FrontCover book={preview} width={pw} height={ph} imageUrl={coverUrl} />
                </div>
              </div>
              <p className={styles.coverNote} aria-live="polite">
                {photos.cover
                  ? "Your photo of the cover."
                  : coverState === "loading"
                    ? "Fetching the cover…"
                    : coverState === "ready"
                      ? `Cover from ${draft.source?.name ?? "the catalogue"}.`
                      : coverState === "missing"
                        ? "No cover found, so it gets a cloth binding."
                        : "A cloth binding, until you add a photo."}
              </p>

              <div className={styles.photoSlots}>
                <PhotoSlot kind="cover" label="Your photo of the cover" photo={photos.cover} onPick={pickFile} onRemove={removePhoto} onRecrop={(k, p) => setCropping({ kind: k, file: p.original })} />
                <PhotoSlot kind="spine" label="Your photo of the spine" photo={photos.spine} onPick={pickFile} onRemove={removePhoto} onRecrop={(k, p) => setCropping({ kind: k, file: p.original })} />
              </div>
            </div>

            <div className={styles.fields}>
              <label className={d.field}>
                <span>Title</span>
                <input value={draft.title} onChange={set("title")} required autoComplete="off" autoFocus={!draft.source} />
              </label>
              <label className={d.field}>
                <span>Author</span>
                <input value={draft.author} onChange={set("author")} autoComplete="off" />
              </label>
              <div className={d.pair}>
                <label className={d.field}>
                  <span>First published</span>
                  <input value={draft.year} onChange={set("year")} inputMode="numeric" pattern="-?[0-9]*" autoComplete="off" />
                </label>
                <label className={d.field}>
                  <span>Pages</span>
                  <input value={draft.pages} onChange={set("pages")} inputMode="numeric" pattern="[0-9]*" autoComplete="off" />
                </label>
              </div>
              <label className={d.field}>
                <span>Subjects, separated by commas</span>
                <input value={draft.subjects} onChange={set("subjects")} placeholder="gothic fiction, london" autoComplete="off" />
              </label>
              <fieldset className={d.choice}>
                <legend>Shelf</legend>
                <label>
                  <input type="radio" name="status" checked={draft.status === "read"} onChange={() => setDraft((dr) => ({ ...dr, status: "read" }))} /> I have read it
                </label>
                <label>
                  <input type="radio" name="status" checked={draft.status === "toread"} onChange={() => setDraft((dr) => ({ ...dr, status: "toread" }))} /> To read
                </label>
              </fieldset>
              {draft.source && (
                <p className={styles.sourceLine}>
                  Details from{" "}
                  <a href={draft.source.url} target="_blank" rel="noopener noreferrer">
                    {draft.source.name}
                  </a>
                  {draft.publisher && <>, {draft.publisher}</>}
                  {draft.isbn && <>, ISBN {draft.isbn}</>}
                </p>
              )}
            </div>
          </div>

          {saveError && <p className={styles.error} role="alert">{saveError}</p>}
          <div className={d.actions}>
            <button type="button" className="quiet-link" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? "Placing it…" : "Place on shelf"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}

/** A catalogue cover thumbnail that falls back to a plain cloth tile. */
function Thumb({ src, title, large }: { src?: string; title: string; large?: boolean }) {
  const [broken, setBroken] = useState(false);
  const cls = large ? styles.thumbLarge : styles.thumb;
  if (!src || broken) {
    return (
      <span className={`${cls} ${styles.thumbBlank}`} aria-hidden>
        <span>{title.slice(0, 40)}</span>
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img className={cls} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
  );
}

interface SlotProps {
  kind: PhotoKind;
  label: string;
  photo: Photo | null;
  onPick: (kind: PhotoKind, file: File | undefined) => void;
  onRemove: (kind: PhotoKind) => void;
  onRecrop: (kind: PhotoKind, photo: Photo) => void;
}

/** Choose, drop or photograph an image; once set, it can be straightened again or removed. */
function PhotoSlot({ kind, label, photo, onPick, onRemove, onRecrop }: SlotProps) {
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
