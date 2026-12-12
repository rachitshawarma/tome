import { clamp } from "./dims";
import { hexToRgb } from "./color";

export const DEFAULT_ASPECT = 0.66;
/** Room kept below the open book for the page controls. */
const CONTROLS_H = 64;

export interface StageLayout {
  /** One page (and the cover) in px. */
  W: number;
  H: number;
  /** Single pages on narrow screens, spreads otherwise. */
  portrait: boolean;
  /** Centre of the open book area. */
  cy: number;
}

export function stageLayout(vw: number, vh: number, aspect = DEFAULT_ASPECT): StageLayout {
  const a = clamp(aspect, 0.5, 0.9);
  const portrait = vw < 760;
  let H = Math.min(vh - (portrait ? 120 : 150), 660);
  let W = H * a;
  const maxW = portrait ? vw * 0.88 : (vw * 0.88) / 2;
  if (W > maxW) {
    W = maxW;
    H = W / a;
  }
  H = Math.max(H, 200);
  return { W: Math.round(W), H: Math.round(H), portrait, cy: Math.round((vh - CONTROLS_H) / 2 + 12) };
}

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Keyframes for the box flying from its place on the shelf (spine facing out)
 * to the cover position in the centre. Reverse every array to fly back.
 *
 * The box is laid out W×H at the top-left of the stage and moved with transforms.
 * motion applies translate → scale → rotate, so the box turns about its own centre.
 * The 2D scale does not shrink depth, so z is chosen to keep the facing side in the
 * z = 0 plane at both ends, where perspective has no effect: the spine lands exactly
 * on the shelf spine, and the cover exactly on the flat page-flip cover.
 */
export function flightKeyframes(origin: Rect, W: number, H: number, D: number, end: { x: number; y: number }) {
  const s0 = origin.height / H;
  const sx = origin.left + origin.width / 2 - W / 2;
  const sy = origin.top + origin.height / 2 - H / 2;
  const ex = end.x - W / 2;
  const ey = end.y - H / 2;
  const lift = Math.min(36, origin.height * 0.14);
  const k = 0.32;
  return {
    x: [sx, sx, sx + (ex - sx) * k, ex],
    y: [sy, sy - lift, sy + (ey - sy) * k - lift * 0.5, ey],
    z: [-W / 2, -W / 2 + 150, -(W + D) / 4 + 90, -D / 2],
    scale: [s0, s0 * 1.02, s0 + (1 - s0) * 0.45, 1],
    rotateY: [90, 90, 0, 0],
  };
}

export const FLIGHT_TIMES = [0, 0.26, 0.62, 1];

/** Darken a hex colour by `amount` (0–1). Used for the back cover until covers are photographed. */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex).map((v) => Math.round(v * (1 - amount)));
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}
