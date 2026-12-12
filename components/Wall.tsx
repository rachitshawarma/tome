"use client";

import { memo, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import type { Book } from "@/lib/types";
import { BOOKEND_W, bookCamera, booksCamera, layoutWall, wholeCamera, type Camera, type Wall as WallLayout } from "@/lib/wall";
import { Spine } from "./Spine";
import styles from "./Wall.module.css";

export interface WallHandle {
  /** Glide to one book and give it focus. */
  showBook: (id: string, focus?: boolean) => void;
  showBooks: () => void;
}

interface Props {
  read: Book[];
  toRead: Book[];
  /** The book out of the case; its place stays empty. */
  openId?: string;
  /** Books a search is not looking for. */
  dimIds?: Set<string>;
  onOpen?: (book: Book) => void;
  ref?: Ref<WallHandle>;
}

type Mode = "whole" | "books";

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * The library wall: one great walnut bookcase, seen through a window that can glide
 * between the whole case and the racks that hold books. Panning is the browser's own
 * scrolling (so touch, wheel and keyboard focus all work); zoom is a transform on the wall.
 */
export function Wall({ read, toRead, openId, dimIds, onOpen, ref }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const sizerRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState<{ vw: number; vh: number } | null>(null);

  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => setRoom((r) => (r && r.vw === el.clientWidth && r.vh === el.clientHeight ? r : { vw: el.clientWidth, vh: el.clientHeight }));
    measure();
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, []);

  const wall = useMemo(() => (room && room.vw > 0 ? layoutWall(read, toRead, room.vw, room.vh) : null), [read, toRead, room]);
  const wallRef = useRef<WallLayout | null>(null);
  wallRef.current = wall;

  // ---- the camera ----
  const cam = useRef<Camera | null>(null);
  const animating = useRef(false);
  const [mode, setMode] = useState<Mode>("whole");
  const modeRef = useRef<Mode>("whole");
  const setModeBoth = (m: Mode) => {
    modeRef.current = m;
    setMode(m);
  };
  const [settled, setSettled] = useState(false);
  const lastScroll = useRef({ left: -1, top: -1 });

  /** Where a camera puts things: the scrollable size, the wall's offset when it is smaller
   * than the window, and the scroll position (held inside the wall's edges). */
  const placement = useCallback((c: Camera) => {
    const v = viewportRef.current!;
    const wl = wallRef.current!;
    const vw = v.clientWidth;
    const vh = v.clientHeight;
    const CW = wl.W * c.s;
    const CH = wl.H * c.s;
    const offX = Math.max(0, (vw - CW) / 2);
    const offY = Math.max(0, (vh - CH) / 2);
    const sw = Math.max(vw, CW);
    const sh = Math.max(vh, CH);
    const left = Math.min(Math.max(0, c.cx * c.s + offX - vw / 2), sw - vw);
    const top = Math.min(Math.max(0, c.cy * c.s + offY - vh / 2), sh - vh);
    return { vw, vh, offX, offY, sw, sh, left, top };
  }, []);

  /** Puts the camera where asked: zoom on the wall, the rest by scrolling the window. */
  const apply = useCallback(
    (c: Camera) => {
      const v = viewportRef.current;
      const sz = sizerRef.current;
      const w = worldRef.current;
      if (!v || !sz || !w || !wallRef.current) return;
      const p = placement(c);
      sz.style.width = `${p.sw}px`;
      sz.style.height = `${p.sh}px`;
      w.style.transform = `translate(${p.offX}px, ${p.offY}px) scale(${c.s})`;
      v.scrollLeft = p.left;
      v.scrollTop = p.top;
      lastScroll.current = { left: v.scrollLeft, top: v.scrollTop };
      // Where the window really is, after the edges of the wall have had their say.
      cam.current = { s: c.s, cx: (v.scrollLeft + p.vw / 2 - p.offX) / c.s, cy: (v.scrollTop + p.vh / 2 - p.offY) / c.s };
    },
    [placement],
  );

  // A glide is one transform animation run by the browser's compositor, not a script
  // redrawing every frame: the wall is drawn once and moved as a picture. While it runs,
  // the window doesn't scroll; at the end the same view is handed back to scrolling.
  const running = useRef<Animation | null>(null);

  /** Stops a glide where it is, and hands that view back to scrolling. */
  const stopGlide = useCallback(() => {
    const a = running.current;
    const w = worldRef.current;
    const v = viewportRef.current;
    if (!a || !w || !v) return;
    running.current = null;
    const m = new DOMMatrix(getComputedStyle(w).transform);
    apply({ s: m.a, cx: (v.clientWidth / 2 - m.e) / m.a, cy: (v.clientHeight / 2 - m.f) / m.a });
    a.cancel();
    animating.current = false;
  }, [apply]);

  const glide = useCallback(
    (to: Camera, duration: number) => {
      stopGlide();
      const from = cam.current;
      const v = viewportRef.current;
      const sz = sizerRef.current;
      const w = worldRef.current;
      if (!from || !v || !sz || !w || duration <= 0 || reducedMotion() || typeof w.animate !== "function") {
        apply(to);
        animating.current = false;
        setSettled(true);
        return;
      }
      // The path: zoom changes evenly in proportion, the centre moves in a straight line.
      const frames: Keyframe[] = [];
      const N = 32;
      for (let i = 0; i <= N; i++) {
        const e = ease(i / N);
        const c = { s: from.s * Math.pow(to.s / from.s, e), cx: from.cx + (to.cx - from.cx) * e, cy: from.cy + (to.cy - from.cy) * e };
        const p = placement(c);
        frames.push({ transform: `translate(${p.offX - p.left}px, ${p.offY - p.top}px) scale(${c.s})` });
      }
      animating.current = true;
      setSettled(false);
      // Same picture, now held by the transform alone.
      sz.style.width = `${v.clientWidth}px`;
      sz.style.height = `${v.clientHeight}px`;
      w.style.transform = frames[0].transform as string;
      v.scrollLeft = 0;
      v.scrollTop = 0;
      lastScroll.current = { left: 0, top: 0 };
      const a = w.animate(frames, { duration, easing: "linear", fill: "forwards" });
      running.current = a;
      a.onfinish = () => {
        if (running.current !== a) return;
        running.current = null;
        apply(to);
        a.cancel();
        animating.current = false;
        setSettled(true);
      };
    },
    [apply, placement, stopGlide],
  );

  const size = () => ({ vw: viewportRef.current?.clientWidth ?? 0, vh: viewportRef.current?.clientHeight ?? 0 });

  const showBooks = useCallback(
    (duration = 1100) => {
      const wl = wallRef.current;
      if (!wl) return;
      const { vw, vh } = size();
      setModeBoth("books");
      glide(booksCamera(wl, vw, vh), duration);
    },
    [glide],
  );

  const showWhole = useCallback(() => {
    const wl = wallRef.current;
    if (!wl) return;
    const { vw, vh } = size();
    setModeBoth("whole");
    glide(wholeCamera(wl, vw, vh), 1100);
  }, [glide]);

  const showBook = useCallback(
    (id: string, focus = false) => {
      const wl = wallRef.current;
      if (!wl) return;
      const { vw, vh } = size();
      const c = bookCamera(wl, id, vw, vh);
      if (!c) return;
      setModeBoth("books");
      glide(c, 900);
      if (focus) {
        const el = document.querySelector<HTMLElement>(`[data-spine="${CSS.escape(id)}"]`);
        el?.focus({ preventScroll: true });
      }
    },
    [glide],
  );

  useImperativeHandle(ref, () => ({ showBook, showBooks: () => showBooks() }), [showBook, showBooks]);

  // First sight: the whole case, then a slow glide in to the books. Afterwards, a resize
  // keeps the same view, and a change in the books brings them back into view.
  const introDone = useRef(false);
  const introTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const prevRoom = useRef(room);
  const prevCount = useRef(-1);
  useLayoutEffect(() => {
    if (!wall || !room) return;
    const count = read.length + toRead.length;
    const roomChanged = prevRoom.current !== room;
    prevRoom.current = room;
    if (!introDone.current) {
      introDone.current = true;
      prevCount.current = count;
      apply(wholeCamera(wall, room.vw, room.vh));
      if (reducedMotion()) {
        setModeBoth("books");
        apply(booksCamera(wall, room.vw, room.vh));
        setSettled(true);
        return;
      }
      // Not cleared when the books change meanwhile: the glide then simply finds them all.
      introTimer.current = setTimeout(() => {
        introTimer.current = undefined;
        showBooks(2000);
      }, 450);
      return;
    }
    if (introTimer.current) return;
    if (animating.current && !roomChanged && count === prevCount.current) return;
    const countChanged = count !== prevCount.current;
    prevCount.current = count;
    if (modeRef.current === "whole") {
      apply(wholeCamera(wall, room.vw, room.vh));
      setSettled(true);
    }
    else if (countChanged && !roomChanged) showBooks(800);
    else if (roomChanged) {
      stopGlide();
      apply(booksCamera(wall, room.vw, room.vh));
      setSettled(true);
    } else if (cam.current) apply(cam.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wall]);

  useEffect(
    () => () => {
      running.current?.cancel();
      clearTimeout(introTimer.current);
      // React may mount twice in development: the next mount starts the intro afresh.
      introTimer.current = undefined;
      introDone.current = false;
    },
    [],
  );

  // Scrolling by hand moves the camera with it.
  const onScroll = useCallback(() => {
    const v = viewportRef.current;
    const c = cam.current;
    if (!v || !c || animating.current) return;
    if (v.scrollLeft === lastScroll.current.left && v.scrollTop === lastScroll.current.top) return;
    const dx = v.scrollLeft - lastScroll.current.left;
    const dy = v.scrollTop - lastScroll.current.top;
    lastScroll.current = { left: v.scrollLeft, top: v.scrollTop };
    cam.current = { s: c.s, cx: c.cx + dx / c.s, cy: c.cy + dy / c.s };
  }, []);

  // Zooming by hand: Ctrl + wheel (and a trackpad pinch, which arrives as one), or two fingers.
  useEffect(() => {
    const v = viewportRef.current;
    if (!v) return;
    const zoomAround = (factor: number, mx: number, my: number) => {
      stopGlide();
      const c = cam.current;
      const wl = wallRef.current;
      if (!c || !wl) return;
      const { vw, vh } = size();
      const min = wholeCamera(wl, vw, vh).s;
      const s = Math.min(2, Math.max(min, c.s * factor));
      // Keep the wall point under the fingers (or pointer) where it is.
      const px = c.cx + (mx - vw / 2) / c.s;
      const py = c.cy + (my - vh / 2) / c.s;
      apply({ s, cx: px - (mx - vw / 2) / s, cy: py - (my - vh / 2) / s });
      const m: Mode = s <= min * 1.02 ? "whole" : "books";
      if (m !== modeRef.current) setModeBoth(m);
      setSettled(true);
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const r = v.getBoundingClientRect();
      zoomAround(Math.exp(-e.deltaY * 0.0025), e.clientX - r.left, e.clientY - r.top);
    };
    let pinch: { d: number; x: number; y: number } | null = null;
    const two = (e: TouchEvent) => {
      const [a, b] = [e.touches[0], e.touches[1]];
      const r = v.getBoundingClientRect();
      return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2 - r.left, y: (a.clientY + b.clientY) / 2 - r.top };
    };
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) pinch = two(e);
    };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !pinch) return;
      e.preventDefault();
      const now = two(e);
      zoomAround(now.d / pinch.d, now.x, now.y);
      pinch = now;
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null;
    };
    v.addEventListener("wheel", onWheel, { passive: false });
    v.addEventListener("touchstart", onStart, { passive: true });
    v.addEventListener("touchmove", onMove, { passive: false });
    v.addEventListener("touchend", onEnd);
    return () => {
      v.removeEventListener("wheel", onWheel);
      v.removeEventListener("touchstart", onStart);
      v.removeEventListener("touchmove", onMove);
      v.removeEventListener("touchend", onEnd);
    };
  }, [apply, stopGlide]);

  // Seen whole, the case is for looking at: a click or keyboard focus glides in first.
  const onClickCapture = useCallback(
    (e: React.MouseEvent) => {
      if (modeRef.current !== "whole") return;
      e.stopPropagation();
      e.preventDefault();
      showBooks();
    },
    [showBooks],
  );
  const onFocusCapture = useCallback(
    (e: React.FocusEvent) => {
      // Keyboard focus only: a mouse press focuses the spine too, and its click glides in itself.
      const el = e.target as HTMLElement;
      if (modeRef.current === "whole" && el.dataset.spine && el.matches(":focus-visible")) {
        const id = el.dataset.spine;
        showBook(id);
      }
    },
    [showBook],
  );

  const empty = read.length + toRead.length === 0;

  return (
    <div className={styles.stage}>
      <div
        ref={viewportRef}
        className={`${styles.viewport} ${settled ? "" : styles.moving}`}
        data-camera={settled ? "settled" : "moving"}
        data-view={mode}
        onScroll={onScroll}
        onClickCapture={onClickCapture}
        onFocusCapture={onFocusCapture}
      >
        <div ref={sizerRef} className={styles.sizer}>
          {wall && (
            <div ref={worldRef} className={styles.world} style={{ width: wall.W, height: wall.H }}>
              <Woodwork wall={wall} />
              {wall.racks.map((rack) => (
                <div
                  key={rack.key}
                  role="list"
                  aria-label={rack.toRead ? "To read" : "Bookshelf"}
                  className={styles.rack}
                  style={{ left: rack.x, top: rack.y + wall.m.headroom, width: wall.m.bayInner, height: wall.m.rowH }}
                >
                  {rack.books.map(({ book, width, height }) => (
                    <div role="listitem" key={book.id} className={styles.slot}>
                      <Spine
                        book={book}
                        width={width}
                        height={height}
                        hidden={book.id === openId}
                        dim={dimIds?.has(book.id)}
                        onOpen={onOpen}
                      />
                    </div>
                  ))}
                  {rack.bookend !== undefined && (
                    <span className={styles.bookend} style={{ left: rack.bookend - rack.x, width: BOOKEND_W }} aria-hidden />
                  )}
                </div>
              ))}
              {wall.racks
                .filter((r) => r.plate)
                .map((r) => (
                  <span
                    key={`plate-${r.key}`}
                    className={styles.plate}
                    style={{ left: r.x + wall.m.bayInner / 2, top: r.y + wall.m.headroom + wall.m.rowH + wall.m.board / 2 }}
                  >
                    {r.plate}
                  </span>
                ))}
            </div>
          )}
        </div>
      </div>
      <div className={styles.lamp} aria-hidden />
      {!empty && wall && (
        <button type="button" className={styles.view} onClick={() => (mode === "whole" ? showBooks() : showWhole())}>
          {mode === "whole" ? "Back to my books" : "See the whole case"}
        </button>
      )}
    </div>
  );
}

/** The case itself: frame, the back of each bay, uprights and every rack's board. */
const Woodwork = memo(function Woodwork({ wall }: { wall: WallLayout }) {
  const { m, cols, rows, W, H } = wall;
  const inner = rows * m.rackH;
  const bays = [];
  const boards = [];
  for (let c = 0; c < cols; c++) {
    const x = wall.bayX(c);
    bays.push(
      <div
        key={`b${c}`}
        className={styles.bay}
        style={{ left: x, top: m.crown, width: m.bayInner, height: inner, ["--rack-h" as string]: `${m.rackH}px`, ["--shade" as string]: `${m.headroom + 34}px` }}
      />,
    );
    if (c < cols - 1) bays.push(<div key={`u${c}`} className={styles.upright} style={{ left: x + m.bayInner, top: m.crown, width: m.upright, height: inner }} />);
    for (let r = 0; r < rows; r++) {
      boards.push(
        <div
          key={`s${c}-${r}`}
          className={styles.board}
          style={{ left: x - 1, top: wall.rackY(r) + m.headroom + m.rowH, width: m.bayInner + 2, height: m.board }}
        />,
      );
    }
  }
  return (
    <div className={styles.wood} aria-hidden>
      <div className={styles.side} style={{ left: 0, width: m.side, height: H }} />
      <div className={styles.side} style={{ right: 0, width: m.side, height: H }} />
      {bays}
      {boards}
      <div className={styles.crown} style={{ height: m.crown, width: W }} />
      <div className={styles.plinth} style={{ height: m.plinth, width: W }} />
    </div>
  );
});
