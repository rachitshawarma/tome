"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { loadBitmap, quadAspect, sourcePixels, warpQuad, warpToBlob, type Point, type SourcePixels } from "@/lib/images";
import styles from "./Add.module.css";
import d from "../Dialog.module.css";

export type PhotoKind = "cover" | "spine";

interface Props {
  file: Blob;
  kind: PhotoKind;
  onDone: (result: { blob: Blob; aspect: number }) => void;
  onCancel: () => void;
}

const CORNER_NAMES = ["Top-left", "Top-right", "Bottom-right", "Bottom-left"];
const MAX_SOURCE = 2200;
const OUTPUT_LONG = { cover: 1400, spine: 1400 };

/** Starting corners, in fractions of the photo: a margin all round. */
function initialCorners(kind: PhotoKind, aspect: number): Point[] {
  // A spine photographed upright is a narrow strip: start with a narrow frame.
  const portraitSpine = kind === "spine" && aspect < 1;
  const x0 = portraitSpine ? 0.3 : 0.08, x1 = 1 - x0;
  const y0 = 0.08, y1 = 0.92;
  return [
    { x: x0, y: y0 },
    { x: x1, y: y0 },
    { x: x1, y: y1 },
    { x: x0, y: y1 },
  ];
}

/** Turning a quarter means a different corner becomes the top-left of the result (3 = clockwise). */
const turned = (q: Point[], quarter: number) => q.map((_, i) => q[(i + quarter) % 4]);

export function PhotoCrop({ file, kind, onDone, onCancel }: Props) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [failed, setFailed] = useState(false);
  const [corners, setCorners] = useState<Point[]>([]);
  const [quarter, setQuarter] = useState(0);
  const [saving, setSaving] = useState(false);
  const pixels = useRef<SourcePixels | null>(null);

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  // Decode the photo once.
  useEffect(() => {
    let cancelled = false;
    let bmp: ImageBitmap | null = null;
    loadBitmap(file, MAX_SOURCE)
      .then((b) => {
        if (cancelled) return b.close();
        bmp = b;
        pixels.current = sourcePixels(b);
        setBitmap(b);
        setCorners(initialCorners(kind, b.width / b.height));
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      bmp?.close();
      pixels.current = null;
    };
  }, [file, kind]);

  // Fit the photo into the space available.
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el || !bitmap) return;
    const fit = () => {
      const maxW = el.clientWidth;
      const maxH = Math.min(window.innerHeight * 0.52, 460);
      const s = Math.min(maxW / bitmap.width, maxH / bitmap.height);
      setBox({ w: Math.round(bitmap.width * s), h: Math.round(bitmap.height * s) });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [bitmap]);

  // Draw the photo at display size.
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !bitmap || !box.w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(box.w * dpr);
    c.height = Math.round(box.h * dpr);
    c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
  }, [bitmap, box]);

  const sourceQuad = useCallback(
    () => (bitmap ? turned(corners, quarter).map((p) => ({ x: p.x * bitmap.width, y: p.y * bitmap.height })) : []),
    [bitmap, corners, quarter],
  );

  // A small live preview of the straightened result, redrawn shortly after each change.
  useEffect(() => {
    if (!pixels.current || corners.length !== 4) return;
    const t = setTimeout(() => {
      const src = pixels.current;
      const holder = previewRef.current;
      if (!src || !holder) return;
      const c = warpQuad(src, sourceQuad(), 260);
      c.className = styles.previewCanvas;
      holder.replaceChildren(c);
    }, 90);
    return () => clearTimeout(t);
  }, [corners, quarter, sourceQuad]);

  // ---- dragging corners ----
  const drag = useRef<number | null>(null);

  const moveTo = (i: number, clientX: number, clientY: number) => {
    const r = canvasRef.current!.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (clientY - r.top) / r.height));
    setCorners((cs) => cs.map((p, k) => (k === i ? { x, y } : p)));
  };

  const onPointerDown = (i: number) => (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus();
    drag.current = i;
  };
  const onPointerMove = (i: number) => (e: PointerEvent<HTMLButtonElement>) => {
    if (drag.current === i) moveTo(i, e.clientX, e.clientY);
  };
  const onPointerUp = () => {
    drag.current = null;
  };
  const onKey = (i: number) => (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.shiftKey ? 0.02 : 0.004;
    const d: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = d[e.key];
    if (!m) return;
    e.preventDefault();
    setCorners((cs) => cs.map((p, k) => (k === i ? { x: Math.min(1, Math.max(0, p.x + m[0])), y: Math.min(1, Math.max(0, p.y + m[1])) } : p)));
  };

  async function use() {
    if (!pixels.current) return;
    setSaving(true);
    try {
      onDone(await warpToBlob(pixels.current, sourceQuad(), OUTPUT_LONG[kind]));
    } finally {
      setSaving(false);
    }
  }

  const aspect = bitmap && corners.length === 4 ? quadAspect(sourceQuad()) : 1;
  const sideways = kind === "spine" && aspect > 1.2;
  const pts = corners.map((p) => `${p.x * box.w},${p.y * box.h}`).join(" ");

  return (
    <div className={styles.crop}>
      <h2 className={d.heading}>Straighten your photo of the {kind}</h2>
      <p className={d.note}>
        Drag the four corners to the edges of the {kind}. The photo is flattened to match, as if scanned.
      </p>

      <div ref={wrapRef} className={styles.cropStage}>
        {failed && <p className={d.note}>This photo could not be opened. Try a JPEG or PNG.</p>}
        {bitmap && box.w > 0 && (
          <div className={styles.cropImage} style={{ width: box.w, height: box.h }}>
            <canvas ref={canvasRef} style={{ width: box.w, height: box.h }} />
            <svg className={styles.cropOverlay} width={box.w} height={box.h} aria-hidden>
              <path
                fillRule="evenodd"
                d={`M0 0H${box.w}V${box.h}H0Z M${pts.replace(/ /g, " L")}Z`}
                className={styles.cropShade}
              />
              <polygon points={pts} className={styles.cropLine} />
            </svg>
            {corners.map((p, i) => (
              <button
                key={i}
                type="button"
                className={styles.handle}
                style={{ left: p.x * box.w, top: p.y * box.h }}
                aria-label={`${CORNER_NAMES[i]} corner. Use the arrow keys to move it.`}
                onPointerDown={onPointerDown(i)}
                onPointerMove={onPointerMove(i)}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
                onKeyDown={onKey(i)}
              />
            ))}
          </div>
        )}
      </div>

      <div className={styles.cropFoot}>
        <div className={styles.preview} aria-label="Preview of the result">
          <div ref={previewRef} className={styles.previewHolder} />
        </div>
        <div className={styles.cropSide}>
          <button type="button" className="quiet-link" onClick={() => setQuarter((q) => (q + 3) % 4)} disabled={!bitmap}>
            Turn a quarter
          </button>
          {sideways && <p className={styles.hint}>A spine stands upright on the shelf. Turn it so the title runs down the spine.</p>}
        </div>
      </div>

      <div className={d.actions}>
        <button type="button" className="quiet-link" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn" onClick={use} disabled={!bitmap || saving}>
          Use this {kind}
        </button>
      </div>
    </div>
  );
}
