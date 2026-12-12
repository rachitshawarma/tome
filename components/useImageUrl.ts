"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Book } from "@/lib/types";
import { getStorage } from "@/lib/storage";

/**
 * Object URLs for images kept in storage, shared by every component that shows them.
 * A URL is made once per image and kept for the session.
 */
const urls = new Map<string, string>();
const pending = new Map<string, Promise<string | undefined>>();
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function loadImageUrl(id: string): Promise<string | undefined> {
  const have = urls.get(id);
  if (have) return Promise.resolve(have);
  let p = pending.get(id);
  if (!p) {
    p = getStorage()
      .then((s) => s.getImage(id))
      .then((blob) => {
        pending.delete(id);
        if (!blob) return undefined;
        const url = URL.createObjectURL(blob);
        urls.set(id, url);
        listeners.forEach((l) => l());
        return url;
      })
      .catch(() => {
        pending.delete(id);
        return undefined;
      });
    pending.set(id, p);
  }
  return p;
}

/** The object URL for a stored image, or undefined until it has loaded (or if there is none). */
export function useImageUrl(id: string | undefined): string | undefined {
  const url = useSyncExternalStore(
    subscribe,
    () => (id ? urls.get(id) : undefined),
    () => undefined,
  );
  useEffect(() => {
    if (id && !urls.has(id)) loadImageUrl(id);
  }, [id]);
  return url;
}

/** The images a book shows, best first. */
export const coverImageOf = (b: Book) => b.coverPhotoId ?? b.coverImageId;

/**
 * Loads and decodes a book's images, so the 3D book is complete on its first frame.
 * Gives up quietly after `timeoutMs`.
 */
export async function preloadBookImages(book: Book, timeoutMs = 500): Promise<void> {
  const ids = [coverImageOf(book), book.spinePhotoId].filter((x): x is string => !!x);
  if (!ids.length) return;
  const work = Promise.all(
    ids.map(async (id) => {
      const url = await loadImageUrl(id);
      if (!url) return;
      const img = new Image();
      img.src = url;
      await img.decode().catch(() => {});
    }),
  );
  await Promise.race([work, new Promise((r) => setTimeout(r, timeoutMs))]);
}
