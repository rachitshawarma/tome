"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, type ReactNode } from "react";
import { PageFlip } from "page-flip/dist/js/page-flip.module.js";

export interface FlipBookHandle {
  next(): void;
  prev(): void;
  /** Animated turn to a page. */
  flipTo(page: number): void;
  /** Instant jump to a page. */
  jumpTo(page: number): void;
  page(): number;
  count(): number;
  /** Change the turning speed of later flips. */
  setSpeed(ms: number): void;
}

interface Props {
  width: number;
  height: number;
  portrait: boolean;
  startPage?: number;
  flippingTime?: number;
  interactive?: boolean;
  onFlip?: (page: number) => void;
  className?: string;
  /** Each page must be a direct child element with the class `tome-page` and no inline style. */
  children: ReactNode;
}

/**
 * A small React wrapper around page-flip (the library react-pageflip wraps).
 * Written directly because react-pageflip registers pages through ref callbacks,
 * which React 19 runs twice in development, and because page-flip's render loop
 * never stops on its own; this wrapper runs and stops that loop itself.
 *
 * The page list is fixed for the life of an instance: remount (change `key`)
 * to add or remove pages. Page contents can update freely.
 */
export const FlipBook = forwardRef<FlipBookHandle, Props>(function FlipBook(
  { width, height, portrait, startPage = 0, flippingTime = 700, interactive = true, onFlip, className, children },
  ref,
) {
  const host = useRef<HTMLDivElement>(null);
  const flip = useRef<PageFlip | null>(null);
  const onFlipRef = useRef(onFlip);
  onFlipRef.current = onFlip;

  useImperativeHandle(ref, () => ({
    next: () => flip.current?.flipNext(),
    prev: () => flip.current?.flipPrev(),
    flipTo: (p) => flip.current?.flip(p),
    jumpTo: (p) => flip.current?.turnToPage(p),
    page: () => flip.current?.getCurrentPageIndex() ?? 0,
    count: () => flip.current?.getPageCount() ?? 0,
    setSpeed: (ms) => {
      if (flip.current) flip.current.getSettings().flippingTime = ms;
    },
  }));

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const pages = Array.from(el.children).filter((c): c is HTMLElement => c.classList.contains("tome-page"));

    // Pressing in a text field, button or link must not start a page turn: stop the event
    // on the page itself, before it reaches page-flip's listener on the book.
    const guard = (e: Event) => {
      if ((e.target as Element | null)?.closest?.("textarea, input, select, button, a, label, [contenteditable], [data-no-flip]")) {
        e.stopPropagation();
      }
    };
    for (const p of pages) {
      p.addEventListener("mousedown", guard);
      p.addEventListener("touchstart", guard, { passive: true });
    }

    const pf = new PageFlip(el, {
      width,
      height,
      size: "fixed",
      startPage,
      showCover: true,
      usePortrait: true,
      drawShadow: true,
      maxShadowOpacity: 0.28,
      flippingTime,
      mobileScrollSupport: true,
      useMouseEvents: interactive,
      showPageCorners: false,
      disableFlipByClick: false,
      clickEventForward: true,
      swipeDistance: 30,
      autoSize: false,
      startZIndex: 0,
    });

    // Load with the library's own animation loop suppressed, then drive it ourselves.
    const realRaf = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 0;
    try {
      pf.loadFromHTML(pages);
    } finally {
      window.requestAnimationFrame = realRaf;
    }
    const render = pf.getRender();
    let frame = requestAnimationFrame(function loop(t) {
      render.render(t);
      frame = requestAnimationFrame(loop);
    });

    pf.on("flip", (e) => onFlipRef.current?.(Number(e.data)));
    flip.current = pf;

    return () => {
      cancelAnimationFrame(frame);
      flip.current = null;
      pf.off("flip");
      // Hand the page elements back to React's container before removing page-flip's wrapper.
      const ui = pf.getUI();
      ui.clear();
      ui.destroy();
      for (const p of pages) {
        p.removeAttribute("style");
        p.removeEventListener("mousedown", guard);
        p.removeEventListener("touchstart", guard);
      }
    };
    // Settings are fixed per instance; the parent remounts with a new key to change size.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={host}
      className={className}
      style={{ width: portrait ? width : width * 2, height }}
    >
      {children}
    </div>
  );
});
