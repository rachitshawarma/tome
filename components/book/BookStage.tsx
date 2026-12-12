"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { animate } from "motion";
import { useReducedMotion } from "motion/react";
import type { Book, BookNotes, NotePage } from "@/lib/types";
import { emptyPage, rememberNotes, storeNotes } from "@/lib/notes";
import { getStorage } from "@/lib/storage";
import { shrinkPhoto } from "@/lib/images";
import { BookDetails } from "./BookDetails";
import { NotesProvider, type NotesApi } from "./Writing";
import { clamp } from "@/lib/dims";
import { DEFAULT_ASPECT, FLIGHT_TIMES, flightKeyframes, stageLayout, type Rect } from "@/lib/book-geometry";
import { BookBox } from "./BookBox";
import { FlipBook, type FlipBookHandle } from "./FlipBook";
import { buildPages } from "./Pages";
import styles from "./Book.module.css";

/**
 * flying-in → opening → open → closing → flying-out, or with reduced motion
 * open → fading-out. The box is only visible while flying; page-flip owns the
 * book once it lands, starting from a cover drawn at exactly the same spot.
 */
type Phase = "flying-in" | "opening" | "open" | "closing" | "flying-out" | "fading-out";

const FLIGHT_S = 0.62;
/** The cover opening and closing is brisk; turning pages while reading is slower. */
const FLIP_MS = 520;
const READ_FLIP_MS = 850;

interface Props {
  book: Book;
  initialNotes: BookNotes;
  origin: Rect;
  /** The shelf can start to return as the book flies back. */
  onClosing: () => void;
  onClosed: () => void;
  /** Take the book off the shelf (the library offers Undo). */
  onRemove: (book: Book) => void;
}

function useViewport() {
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () =>
      setVp((prev) => {
        // A phone keyboard opening shrinks the height only; rebuilding the book then would
        // take the reader out of the sentence they are writing.
        const typing = document.activeElement?.closest?.("textarea, input");
        if (typing && prev.w === window.innerWidth) return prev;
        return { w: window.innerWidth, h: window.innerHeight };
      });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return vp;
}

/** Writing is kept a moment after the last keystroke, and at once when the book closes. */
const SAVE_DELAY_MS = 600;

export default function BookStage({ book, initialNotes, origin, onClosing, onClosed, onRemove }: Props) {
  const [details, setDetails] = useState(false);
  const detailsRef = useRef(false);
  detailsRef.current = details;
  const reduced = useReducedMotion() ?? false;
  const vp = useViewport();
  const { W, H, portrait, cy } = stageLayout(vp.w, vp.h, book.coverAspect ?? DEFAULT_ASPECT);
  // Keep the shelf spine's proportions so the box matches it exactly at take-off.
  const D = clamp(Math.round((H * origin.width) / origin.height), 8, W * 0.45);
  const coverCentre = { x: vp.w / 2 + (portrait ? 0 : W / 2), y: cy };

  const [phase, setPhaseState] = useState<Phase>(reduced ? "open" : "flying-in");
  const phaseRef = useRef(phase);
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  const stageRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<FlipBookHandle>(null);
  const pageRef = useRef(reduced ? 1 : 0);
  const pendingClose = useRef(false);
  const flightIn = useRef<ReturnType<typeof animate> | null>(null);
  /** Seconds into the flight when it was turned back, or null. */
  const abortedAt = useRef<number | null>(null);
  const timers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  // ---- notes and autosave ----
  const [notes, setNotes] = useState(initialNotes);
  const unsaved = useRef<BookNotes | null>(null);
  const saveTimer = useRef<number | undefined>(undefined);
  const flush = useCallback(() => {
    window.clearTimeout(saveTimer.current);
    const n = unsaved.current;
    unsaved.current = null;
    if (n) storeNotes(n).catch((e) => console.error("Tome: could not save your writing", e));
  }, []);
  const changeNotes = useCallback(
    (fn: (n: BookNotes) => BookNotes) => {
      setNotes((prev) => {
        const next = { ...fn(prev), updatedAt: Date.now() };
        unsaved.current = next;
        rememberNotes(next);
        return next;
      });
      window.clearTimeout(saveTimer.current);
      saveTimer.current = window.setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );
  useEffect(() => {
    // Keep writing safe if the tab is closed or hidden mid-sentence.
    const onHide = () => flush();
    window.addEventListener("pagehide", onHide);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [flush]);

  /** A page to bring into view (and focus) once the book has been rebuilt around it. */
  const pendingPage = useRef<string | null>(null);

  const api: NotesApi = useMemo(
    () => ({
      notes,
      update: (pageId, change) =>
        changeNotes((n) => ({ ...n, pages: n.pages.map((p) => (p.id === pageId ? change(p) : p)) })),
      addPageAfter: (pageId) => {
        const from = notes.pages.find((p) => p.id === pageId);
        if (!from) return;
        const page = emptyPage(from.section);
        pendingPage.current = page.id;
        changeNotes((n) => {
          const at = n.pages.findIndex((p) => p.id === pageId);
          return at < 0 ? n : { ...n, pages: [...n.pages.slice(0, at + 1), page, ...n.pages.slice(at + 1)] };
        });
      },
      removePage: (pageId) => changeNotes((n) => ({ ...n, pages: n.pages.filter((p) => p.id !== pageId) })),
      addPicture: async (pageId, file) => {
        const { blob } = await shrinkPhoto(file);
        const imageId = await (await getStorage()).putImage(blob);
        changeNotes((n) => ({
          ...n,
          pages: n.pages.map((p): NotePage =>
            p.id === pageId ? { ...p, pictures: [...(p.pictures ?? []), { id: crypto.randomUUID(), imageId }] } : p,
          ),
        }));
      },
      removePicture: (pageId, pictureId) => {
        const gone = notes.pages.find((p) => p.id === pageId)?.pictures?.find((x) => x.id === pictureId)?.imageId;
        changeNotes((n) => ({
          ...n,
          pages: n.pages.map((p) => (p.id === pageId ? { ...p, pictures: (p.pictures ?? []).filter((x) => x.id !== pictureId) } : p)),
        }));
        // The image itself goes once the change is safely stored.
        if (gone) later(() => getStorage().then((s) => s.deleteImage(gone)), SAVE_DELAY_MS + 400);
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [notes, changeNotes],
  );

  // Lock page scroll and take focus while the book is out.
  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    stageRef.current?.focus({ preventScroll: true });
    return () => {
      html.style.overflow = prev;
      timers.current.forEach(clearTimeout);
    };
  }, []);

  // Fly in from the shelf.
  useLayoutEffect(() => {
    if (reduced || !boxRef.current) return;
    const controls = animate(boxRef.current, flightKeyframes(origin, W, H, D, coverCentre), {
      duration: FLIGHT_S,
      times: FLIGHT_TIMES,
      ease: "easeInOut",
    });
    flightIn.current = controls;
    controls.then(() => {
      if (phaseRef.current === "flying-in") setPhase("opening");
    });
    return () => controls.stop();
    // Runs once: the flight is computed from the moment of the click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Open the cover once page-flip has taken over from the box.
  useEffect(() => {
    if (phase !== "opening") return;
    const raf = requestAnimationFrame(() => flipRef.current?.next());
    later(() => phaseRef.current === "opening" && setPhase("open"), FLIP_MS + 250);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const flyOut = useCallback(() => {
    setPhase("flying-out");
    onClosing();
  }, [onClosing, setPhase]);

  // Fly back to wherever the spine is now (the window may have been resized).
  useLayoutEffect(() => {
    if (phase !== "flying-out" || !boxRef.current) return;
    const spine = document.querySelector<HTMLElement>(`[data-spine="${CSS.escape(book.id)}"]`);
    const r = spine?.getBoundingClientRect();
    const target = r && r.width > 0 ? { left: r.left, top: r.top, width: r.width, height: r.height } : origin;
    const kf = flightKeyframes(target, W, H, D, coverCentre);
    let controls;
    if (abortedAt.current !== null) {
      // Turned back mid-air: glide straight home from wherever the box is now.
      const home = Object.fromEntries(Object.entries(kf).map(([k, v]) => [k, v[0]]));
      controls = animate(boxRef.current, home, { duration: Math.max(0.25, abortedAt.current), ease: "easeInOut" });
    } else {
      const rev = Object.fromEntries(Object.entries(kf).map(([k, v]) => [k, [...v].reverse()]));
      controls = animate(boxRef.current, rev, {
        duration: FLIGHT_S,
        times: FLIGHT_TIMES.map((t) => 1 - t).reverse(),
        ease: "easeInOut",
      });
    }
    controls.then(onClosed);
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const requestClose = useCallback(() => {
    const p = phaseRef.current;
    if (p === "flying-in" && flightIn.current) {
      const elapsed = flightIn.current.time;
      flightIn.current.stop();
      abortedAt.current = elapsed;
      return flyOut();
    }
    if (p === "flying-in" || p === "opening") {
      pendingClose.current = true;
      return;
    }
    if (p !== "open") return;
    if (reduced) {
      setPhase("fading-out");
      onClosing();
      later(onClosed, 260);
      return;
    }
    const fb = flipRef.current;
    const page = pageRef.current;
    if (!fb || page === 0) return flyOut();
    // From deep inside, jump to the first spread and close the cover from there.
    if (page > (portrait ? 1 : 2)) fb.jumpTo(1);
    setPhase("closing");
    requestAnimationFrame(() => flipRef.current?.prev());
    later(() => phaseRef.current === "closing" && flyOut(), FLIP_MS + 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, portrait, flyOut, onClosing, onClosed, setPhase]);

  useEffect(() => {
    if (!reduced) flipRef.current?.setSpeed(phase === "open" ? READ_FLIP_MS : FLIP_MS);
    if (phase === "open" && pendingClose.current) {
      pendingClose.current = false;
      requestClose();
    }
  }, [phase, requestClose]);

  const onFlip = useCallback(
    (page: number) => {
      pageRef.current = page;
      if (phaseRef.current === "opening" && page > 0) setPhase("open");
      else if (phaseRef.current === "closing" && page === 0) flyOut();
    },
    [flyOut, setPhase],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // The details panel handles its own keys.
      if (detailsRef.current) return;
      if (e.key === "Escape") {
        e.preventDefault();
        requestClose();
      }
      const typing = (e.target as HTMLElement)?.closest?.("input, textarea, [contenteditable]");
      if (typing || phaseRef.current !== "open") return;
      if (e.key === "ArrowRight") flipRef.current?.next();
      if (e.key === "ArrowLeft") flipRef.current?.prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [requestClose]);

  const pages = useMemo(() => buildPages(book, notes, W, H, portrait), [book, notes, W, H, portrait]);
  // page-flip's page list is fixed, so the book is rebuilt when pages are added or removed.
  const leafKey = notes.pages.map((p) => p.id).join(".");

  // After a page is added, turn to it if it isn't already in view, then put the cursor there.
  useEffect(() => {
    const id = pendingPage.current;
    if (!id) return;
    pendingPage.current = null;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        const leaf = document.querySelector<HTMLElement>(`[data-leaf="${CSS.escape(id)}"]`);
        if (!leaf) return;
        const index = pages.findIndex((p) => p.key === id);
        const inView = leaf.offsetParent !== null && getComputedStyle(leaf).display !== "none";
        if (!inView && index >= 0) flipRef.current?.flipTo(index);
        const focus = () => leaf.querySelector<HTMLElement>("textarea, input, button")?.focus({ preventScroll: true });
        if (inView) focus();
        else later(focus, (reduced ? 0 : READ_FLIP_MS) + 80);
      });
    });
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leafKey]);
  const flying = phase === "flying-in" || phase === "flying-out";
  const settled = phase === "open";
  const hostW = portrait ? W : W * 2;

  return (
    <div
      ref={stageRef}
      className={`${styles.stage} ${reduced ? styles.stageFade : ""} ${phase === "fading-out" ? styles.stageOut : ""}`}
      data-phase={phase}
      role="dialog"
      aria-modal="true"
      aria-label={`${book.title}${book.author ? `, by ${book.author}` : ""}`}
      tabIndex={-1}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      {!reduced && <BookBox ref={boxRef} book={book} W={W} H={H} D={D} hidden={!flying} />}

      <div
        className={styles.flipWrap}
        style={{ left: (vp.w - hostW) / 2, top: cy - H / 2, opacity: flying ? 0 : 1, pointerEvents: flying ? "none" : undefined }}
      >
        <NotesProvider api={api}>
        <FlipBook
          key={`${W}x${H}x${portrait}x${leafKey}`}
          ref={flipRef}
          width={W}
          height={H}
          portrait={portrait}
          startPage={Math.min(pageRef.current, pages.length - 1)}
          flippingTime={reduced ? 1 : FLIP_MS}
          onFlip={onFlip}
        >
          {pages}
        </FlipBook>
        </NotesProvider>
      </div>

      <nav
        className={`${styles.controls} ${settled ? styles.controlsShown : ""}`}
        style={{ top: cy + H / 2 + 18 }}
        aria-label="Pages"
      >
        <button type="button" className="quiet-link" onClick={() => flipRef.current?.prev()} tabIndex={settled ? 0 : -1}>
          ‹ Turn back
        </button>
        <button type="button" className="quiet-link" onClick={() => flipRef.current?.next()} tabIndex={settled ? 0 : -1}>
          Turn on ›
        </button>
      </nav>

      <div className={`${styles.close} ${phase === "flying-out" || phase === "fading-out" ? styles.closeGone : ""}`}>
        <button
          type="button"
          className={`quiet-link ${settled ? "" : styles.notYet}`}
          onClick={() => setDetails(true)}
          tabIndex={settled ? 0 : -1}
        >
          Details &amp; spine
        </button>
        <button type="button" className="quiet-link" onClick={requestClose}>
          Return to shelf
        </button>
      </div>

      {details && (
        <BookDetails
          book={book}
          onClose={() => {
            setDetails(false);
            stageRef.current?.focus({ preventScroll: true });
          }}
          onRemove={() => {
            setDetails(false);
            onRemove(book);
          }}
        />
      )}
    </div>
  );
}
