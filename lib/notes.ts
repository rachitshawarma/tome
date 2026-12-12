import type { BookNotes, NotePage, SectionId } from "./types";
import { getStorage } from "./storage";

export interface Section {
  id: SectionId;
  title: string;
  /** Shown as placeholder text on the section's first page. */
  prompts: string[];
}

/** The writing pages, in order. */
export const SECTIONS: Section[] = [
  { id: "why", title: "Why I picked it up", prompts: ["Who or what led you to it?", "Where were you when you read this?"] },
  { id: "lines", title: "Lines I kept", prompts: ["Which line did you read twice?"] },
  { id: "review", title: "My review", prompts: ["What would you tell a friend about it?", "Who would you give it to?"] },
  { id: "pictures", title: "Pictures", prompts: ["Where you read it, a ticket, a pressed leaf."] },
  { id: "changed", title: "What changed in me", prompts: ["What do you do differently now?", "What do you notice that you didn't before?"] },
];

export const PICTURES_PER_PAGE = 2;

export const newId = () => crypto.randomUUID();

export function emptyPage(section: SectionId): NotePage {
  if (section === "lines") return { id: newId(), section, quotes: [] };
  if (section === "pictures") return { id: newId(), section, pictures: [] };
  return { id: newId(), section, text: "" };
}

/** Puts pages in section order and makes sure every section has at least one page. */
export function normalizeNotes(bookId: string, raw?: BookNotes): BookNotes {
  const pages = raw?.pages ?? [];
  const ordered: NotePage[] = [];
  for (const s of SECTIONS) {
    const mine = pages.filter((p) => p.section === s.id);
    ordered.push(...(mine.length ? mine : [emptyPage(s.id)]));
  }
  return { bookId, pages: ordered, updatedAt: raw?.updatedAt ?? 0 };
}

export function isPageEmpty(p: NotePage): boolean {
  return !p.text?.trim() && !p.quotes?.some((q) => q.text.trim() || q.where?.trim()) && !p.pictures?.length;
}

/**
 * Notes as last written in this session, so reopening a book never waits for (or races)
 * a save that is still on its way to storage.
 */
const cache = new Map<string, BookNotes>();

export async function loadNotes(bookId: string): Promise<BookNotes> {
  const hit = cache.get(bookId);
  if (hit) return hit;
  const stored = await (await getStorage()).getNotes(bookId).catch(() => undefined);
  const notes = normalizeNotes(bookId, stored);
  cache.set(bookId, notes);
  return notes;
}

export function rememberNotes(notes: BookNotes) {
  cache.set(notes.bookId, notes);
}

export function forgetNotes(bookIds: string[]) {
  bookIds.forEach((id) => cache.delete(id));
}

export async function storeNotes(notes: BookNotes): Promise<void> {
  cache.set(notes.bookId, notes);
  await (await getStorage()).saveNotes(notes);
}
