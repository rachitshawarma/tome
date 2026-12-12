// page-flip ships without type declarations; this covers the parts Tome uses.
declare module "page-flip/dist/js/page-flip.module.js" {
  export interface FlipSettings {
    width: number;
    height: number;
    size: "fixed" | "stretch";
    startPage: number;
    showCover: boolean;
    usePortrait: boolean;
    drawShadow: boolean;
    maxShadowOpacity: number;
    flippingTime: number;
    mobileScrollSupport: boolean;
    useMouseEvents: boolean;
    showPageCorners: boolean;
    disableFlipByClick: boolean;
    clickEventForward: boolean;
    swipeDistance: number;
    autoSize: boolean;
    startZIndex: number;
  }

  export interface PageFlipUI {
    clear(): void;
    destroy(): void;
  }

  export interface PageFlipRender {
    /** Draws one animation frame. Private in the library's source, used by Tome's own loop. */
    render(timer: number): void;
  }

  export class PageFlip {
    constructor(block: HTMLElement, settings: Partial<FlipSettings>);
    loadFromHTML(items: HTMLElement[]): void;
    flipNext(corner?: "top" | "bottom"): void;
    flipPrev(corner?: "top" | "bottom"): void;
    flip(page: number, corner?: "top" | "bottom"): void;
    turnToPage(page: number): void;
    getCurrentPageIndex(): number;
    getPageCount(): number;
    getOrientation(): "portrait" | "landscape";
    getUI(): PageFlipUI;
    /** The live settings object; page-flip reads flippingTime from it on each flip. */
    getSettings(): FlipSettings;
    getRender(): PageFlipRender;
    on(event: "flip" | "changeState" | "init" | "changeOrientation", cb: (e: { data: unknown }) => void): this;
    off(event: string): void;
  }
}
