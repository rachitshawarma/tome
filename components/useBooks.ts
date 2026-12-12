"use client";

import { useEffect, useState } from "react";
import type { Book } from "@/lib/types";
import { getStorage } from "@/lib/storage";

/** Live list of books, or undefined while the first read is in flight. */
export function useBooks(): Book[] | undefined {
  const [books, setBooks] = useState<Book[]>();
  useEffect(() => {
    let unsub: (() => void) | undefined;
    let cancelled = false;
    getStorage().then((s) => {
      if (!cancelled) unsub = s.subscribeBooks(setBooks);
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, []);
  return books;
}
