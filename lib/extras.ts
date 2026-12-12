"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import type { Book, BookExtras, ConfirmedTrack, KindredBook, Mood } from "./types";
import { getStorage } from "./storage";
import { candidatesFor, trackKey } from "./music/pick";
import { describeImage } from "./images";

/**
 * The last spread of a book: kindred books and music. Each is made once per book, kept
 * in storage, and made again only when the reader asks. Only the book's title, author
 * and subjects (catalogue details) leave the browser; nothing the reader wrote does.
 */

// ---- stored extras ----

/** undefined while loading; null when the book has none yet. */
export function useExtras(bookId: string): BookExtras | null | undefined {
  const [extras, setExtras] = useState<BookExtras | null | undefined>(undefined);
  useEffect(() => {
    let unsub: (() => void) | undefined;
    let cancelled = false;
    setExtras(undefined);
    getStorage().then((s) => {
      if (!cancelled) unsub = s.subscribeExtras(bookId, (x) => setExtras(x ?? null));
    });
    return () => {
      cancelled = true;
      unsub?.();
    };
  }, [bookId]);
  return extras;
}

/** Read-modify-write, one at a time per book, so two changes never overwrite each other. */
const writes = new Map<string, Promise<unknown>>();
export function patchExtras(bookId: string, change: (x: BookExtras) => BookExtras): Promise<void> {
  const prev = writes.get(bookId) ?? Promise.resolve();
  const next = prev.then(async () => {
    const s = await getStorage();
    const current = (await s.getExtras(bookId)) ?? { bookId };
    await s.saveExtras(change(current));
  });
  writes.set(bookId, next.catch(() => {}));
  return next;
}

// ---- small observable stores for work in progress ----

function createStore<T>() {
  const state = new Map<string, T>();
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    get: (k: string) => state.get(k),
    set(k: string, v: T | undefined) {
      if (v === undefined) state.delete(k);
      else state.set(k, v);
      emit();
    },
    use(k: string): T | undefined {
      return useSyncExternalStore(
        (l) => {
          listeners.add(l);
          return () => listeners.delete(l);
        },
        () => state.get(k),
        () => undefined,
      );
    },
  };
}

// ---- kindred books ----

export type KindredStatus = "loading" | "failed";
const kindredJobs = createStore<KindredStatus>();
export const useKindredStatus = (bookId: string) => kindredJobs.use(bookId);

/** Looks up kindred books unless the book already has them (or a lookup is under way). */
export async function ensureKindred(book: Book, force = false) {
  if (kindredJobs.get(book.id) === "loading") return;
  const s = await getStorage();
  if (!force && (await s.getExtras(book.id))?.kindred) return;
  kindredJobs.set(book.id, "loading");
  try {
    const q = new URLSearchParams({ title: book.title, author: book.author });
    for (const sub of book.subjects ?? []) q.append("subject", sub);
    const res = await fetch(`/api/kindred?${q}`);
    const data = (await res.json()) as { candidates?: KindredBook[]; status?: string };
    if (!res.ok || data.status !== "ok" || !Array.isArray(data.candidates)) throw new Error("unavailable");
    const candidates = data.candidates;
    await patchExtras(book.id, (x) => ({ ...x, kindred: { candidates, round: 0, at: Date.now() } }));
    kindredJobs.set(book.id, undefined);
  } catch {
    kindredJobs.set(book.id, "failed");
  }
}

/** Another set from what was found; a fresh lookup once they have all been shown. */
export async function refreshKindred(book: Book, shownPerRound: number, available: number) {
  const x = await (await getStorage()).getExtras(book.id);
  const k = x?.kindred;
  if (!k) return ensureKindred(book, true);
  const nextRound = k.round + 1;
  if (nextRound * shownPerRound >= available) return ensureKindred(book, true);
  await patchExtras(book.id, (e) => ({ ...e, kindred: e.kindred && { ...e.kindred, round: nextRound } }));
}

export const sameBook = (a: { title: string; author: string }, b: { title: string; author: string }) => {
  const t = (s: string) =>
    s
      .split(/[:;(]/)[0]
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/^(the|a|an) /, "")
      .trim();
  const sur = (s: string) => t(s).split(" ").pop() ?? "";
  return t(a.title) === t(b.title) && sur(a.author) === sur(b.author);
};

/** Puts a kindred book on the To-read shelf, with a copy of its cover when there is one. */
export async function addKindredToRead(k: KindredBook): Promise<Book> {
  const s = await getStorage();
  let cover: { blob: Blob; aspect: number; color?: string } | undefined;
  if (k.coverUrl) {
    try {
      // The large cover reads better on the shelf; the medium one is a fallback.
      for (const u of [k.coverUrl.replace(/-M\.jpg$/, "-L.jpg"), k.coverUrl]) {
        const res = await fetch(`/api/cover?url=${encodeURIComponent(u)}`);
        if (!res.ok) continue;
        const blob = await res.blob();
        const info = await describeImage(blob);
        if (info.aspect > 0.3 && info.aspect < 1.6) {
          cover = { blob, ...info };
          break;
        }
      }
    } catch {
      // A book without a cover still stands on the shelf in cloth.
    }
  }
  const book: Book = {
    id: crypto.randomUUID(),
    title: k.title,
    author: k.author,
    year: k.year,
    subjects: k.subjects?.length ? k.subjects : undefined,
    source: k.source,
    status: "toread",
    createdAt: Date.now(),
    coverAspect: cover?.aspect,
    coverColor: cover?.color,
    coverImageId: cover ? await s.putImage(cover.blob) : undefined,
  };
  await s.saveBook(book);
  return book;
}

// ---- music ----

export const PLAYLIST_LENGTH = 8;

export interface PlaylistJob {
  mood: Mood;
  round: number;
  found: ConfirmedTrack[];
  tried: number;
  /** "unavailable" when iTunes couldn't be reached. */
  error?: "unavailable";
  done: boolean;
}
const playlistJobs = createStore<PlaylistJob>();
export const usePlaylistJob = (bookId: string) => playlistJobs.use(bookId);

/** Answers already known in this browser, so the same track is never looked up twice. */
const CONFIRMED_KEY = "tome.tracks.v1";
function knownAnswers(): Record<string, ConfirmedTrack | null> {
  try {
    return JSON.parse(localStorage.getItem(CONFIRMED_KEY) ?? "{}");
  } catch {
    return {};
  }
}
function remember(key: string, track: ConfirmedTrack | null) {
  try {
    const all = knownAnswers();
    all[key] = track;
    localStorage.setItem(CONFIRMED_KEY, JSON.stringify(all));
  } catch {
    // Storage full or blocked: the server's own cache still helps.
  }
}

async function confirm(t: { title: string; artist: string }): Promise<ConfirmedTrack | null> {
  const key = trackKey(t);
  const known = knownAnswers();
  if (key in known) return known[key];
  const res = await fetch(`/api/track?${new URLSearchParams({ title: t.title, artist: t.artist })}`);
  if (!res.ok) throw new Error("unavailable");
  const { track } = (await res.json()) as { track: ConfirmedTrack | null };
  remember(key, track);
  return track;
}

/**
 * Builds a playlist for a mood: tracks are tried one after another (the server keeps to
 * iTunes' pace) and appear as they are confirmed. Kept when finished.
 */
export async function buildPlaylist(book: Book, mood: Mood, round: number, avoid: Set<string> = new Set()) {
  const running = playlistJobs.get(book.id);
  if (running && !running.done) return;
  const job: PlaylistJob = { mood, round, found: [], tried: 0, done: false };
  playlistJobs.set(book.id, { ...job });
  const list = candidatesFor(book, mood, round, avoid);
  let failures = 0;
  for (const t of list) {
    if (job.found.length >= PLAYLIST_LENGTH) break;
    try {
      const track = await confirm(t);
      failures = 0;
      job.tried++;
      if (track) job.found.push(track);
    } catch {
      job.tried++;
      if (++failures >= 2) {
        job.error = "unavailable";
        break;
      }
    }
    playlistJobs.set(book.id, { ...job, found: [...job.found] });
  }
  job.done = true;
  if (!job.error || job.found.length >= PLAYLIST_LENGTH) {
    job.error = undefined;
    await patchExtras(book.id, (x) => ({ ...x, mood, playlist: { mood, tracks: job.found, round, at: Date.now() } }));
    playlistJobs.set(book.id, undefined);
  } else {
    playlistJobs.set(book.id, { ...job, found: [...job.found] });
  }
}

export function clearPlaylistJob(bookId: string) {
  const j = playlistJobs.get(bookId);
  if (j?.done) playlistJobs.set(bookId, undefined);
}
