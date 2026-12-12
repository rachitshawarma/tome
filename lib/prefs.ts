"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Book } from "./types";
import { hexToRgb } from "./color";
import { resolveSpineStyle } from "./spine/style";
import { LAMP_KEY } from "./lamp-script";

/**
 * Small preferences kept in this browser: how the shelves are ordered, and whether the
 * lamp is lit. Reading them is synchronous, so the first paint is already right.
 */

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => e.key?.startsWith("tome.") && cb();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function usePref<T extends string>(key: string, fallback: T, allowed: readonly T[]): [T, (v: T) => void] {
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);
  const value = raw && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
  const set = useCallback(
    (v: T) => {
      try {
        localStorage.setItem(key, v);
      } catch {
        /* private mode: the choice lasts until the page closes */
      }
      notify();
    },
    [key],
  );
  return [value, set];
}

// ---- the lamp ----


/** Lit if chosen, or if never chosen and the system is in dark mode. Set before first paint by the layout. */
export function useLamp(): [boolean, (on: boolean) => void] {
  const raw = useSyncExternalStore(subscribe, () => read(LAMP_KEY), () => null);
  const system = useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-color-scheme: dark)").matches,
    () => false,
  );
  const on = raw === "on" || (raw === null && system);
  const set = useCallback((v: boolean) => {
    try {
      localStorage.setItem(LAMP_KEY, v ? "on" : "off");
    } catch {
      /* ignore */
    }
    document.documentElement.classList.toggle("lamplight", v);
    notify();
  }, []);
  return [on, set];
}


// ---- shelf order ----

export const ORDERS = ["added", "title", "author", "year", "colour"] as const;
export type Order = (typeof ORDERS)[number];
export const ORDER_LABELS: Record<Order, string> = {
  added: "As added",
  title: "By title",
  author: "By author",
  year: "By year",
  colour: "By colour",
};

const collator = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });
/** "The Odyssey" files under O, as on a library shelf. */
const filing = (t: string) => t.replace(/^(the|a|an)\s+/i, "");
/** Surname first: "Mary Shelley" files under S. */
const surname = (a: string) => {
  const parts = a.trim().split(/\s+/);
  return parts.length > 1 ? `${parts[parts.length - 1]} ${parts.slice(0, -1).join(" ")}` : a;
};

function hue(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  // Greys and near-blacks gather at the end, from light to dark.
  if (d < 0.08) return 400 + (1 - max) * 100;
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

export function sortBooks(books: Book[], order: Order): Book[] {
  const list = [...books];
  switch (order) {
    case "title":
      return list.sort((a, b) => collator.compare(filing(a.title), filing(b.title)));
    case "author":
      return list.sort(
        (a, b) => collator.compare(surname(a.author || "~"), surname(b.author || "~")) || (a.year ?? 9999) - (b.year ?? 9999),
      );
    case "year":
      return list.sort((a, b) => (a.year ?? 99999) - (b.year ?? 99999) || collator.compare(filing(a.title), filing(b.title)));
    case "colour": {
      const h = new Map(list.map((b) => [b.id, hue(resolveSpineStyle(b).background)]));
      return list.sort((a, b) => h.get(a.id)! - h.get(b.id)!);
    }
    default:
      return list.sort((a, b) => a.createdAt - b.createdAt);
  }
}

/** Matches title or author, ignoring case and accents. */
export function matchesQuery(book: Book, q: string): boolean {
  const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const needle = norm(q.trim());
  return !needle || norm(`${book.title} ${book.author}`).includes(needle);
}
