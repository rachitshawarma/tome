import "server-only";
import type { KindredBook } from "../types";
import { OL, cached, cleanSubjects, getJson, olCover } from "./catalog";

/**
 * Kindred books from Open Library alone: other books by the same author, and books that
 * share the book's subjects. Every result is an Open Library record, so each one is
 * confirmed by construction. Only the title, author and subject names are used.
 */

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** The title before any subtitle, as plain words. */
export const mainTitle = (t: string) => norm(t.split(/[:;(]/)[0]).replace(/^(the|a|an) /, "");
const surname = (a: string) => norm(a).split(" ").pop() ?? "";
export const bookKey = (title: string, author: string) => `${mainTitle(title)}|${surname(author)}`;

/**
 * The same person: identical names, or the same surname with matching first initials
 * ("E. M. Forster" and "Edward Morgan Forster"). A one-word name must match exactly.
 */
export function sameAuthor(a: string, b: string): boolean {
  const x = norm(a).split(" ").filter(Boolean);
  const y = norm(b).split(" ").filter(Boolean);
  if (!x.length || !y.length) return false;
  if (x.join(" ") === y.join(" ")) return true;
  if (x.length < 2 || y.length < 2 || x[x.length - 1] !== y[y.length - 1]) return false;
  return x[0][0] === y[0][0];
}

/** Subjects too broad to say anything about a book. */
const BROAD = new Set(
  [
    "fiction", "literature", "classic literature", "classics", "novel", "novels", "english fiction",
    "american fiction", "fiction in english", "readers", "history", "general", "juvenile fiction",
    "literary fiction", "translations into english", "english literature", "american literature",
    "fiction general", "large type books", "romance", "drama", "poetry", "short stories",
    "british and irish fiction", "children's fiction", "young adult fiction", "biography",
  ].map(norm),
);

/** Omnibuses, collected and selected editions: other printings, not other books. */
const COLLECTION = /\b(omnibus|works|novels|collection|collected|selected|complete|box(ed)? set|trilogy set|volumes?|anthology of)\b/i;

const slug = (s: string) => norm(s).replace(/ /g, "_");

interface Candidate extends KindredBook {
  score: number;
}

async function byAuthor(title: string, author: string): Promise<Candidate[]> {
  const url = `${OL}/search.json?author=${encodeURIComponent(author)}&fields=key,title,author_name,first_publish_year,cover_i,edition_count,subject&sort=editions&limit=20`;
  const data = (await cached(`kindred-author:${url}`, () => getJson(url))) as Json;
  const docs = Array.isArray(data.docs) ? (data.docs as Json[]) : [];
  const own = mainTitle(title);
  const out: Candidate[] = [];
  const seen = new Set<string>([own]);
  for (const d of docs) {
    const t = str(d.title);
    const authors = Array.isArray(d.author_name) ? (d.author_name as string[]) : [];
    const a = authors.find((x) => sameAuthor(x, author));
    if (!t || !a) continue;
    const mt = mainTitle(t);
    // Collections and selections of the same author's work aren't new books.
    // Other printings of this very book ("Dracula / Sign of Four", "Dracula or the Un-Dead").
    if (!mt || seen.has(mt) || COLLECTION.test(t) || t.includes(" / ") || mt.startsWith(own)) continue;
    seen.add(mt);
    const work = str(d.key);
    out.push({
      title: t,
      author: a,
      year: typeof d.first_publish_year === "number" ? d.first_publish_year : undefined,
      coverUrl: olCover(d.cover_i, "M"),
      subjects: cleanSubjects(d.subject)?.slice(0, 8),
      reason: `Also by ${a}`,
      via: "author",
      source: { name: "Open Library", url: work ? `${OL}${work}` : `${OL}/search?q=${encodeURIComponent(`${t} ${a}`)}` },
      score: typeof d.edition_count === "number" ? d.edition_count : 0,
    });
  }
  return out;
}

async function bySubjects(title: string, author: string, subjects: string[]): Promise<Candidate[]> {
  const specific = subjects.filter((s) => !BROAD.has(norm(s))).slice(0, 4);
  if (!specific.length) return [];
  const mine = new Map(specific.map((s) => [norm(s), s]));
  const lists = await Promise.allSettled(
    specific.map((s) => {
      const url = `${OL}/subjects/${encodeURIComponent(slug(s))}.json?limit=30`;
      return cached(`kindred-subject:${url}`, () => getJson(url)) as Promise<Json>;
    }),
  );
  const own = bookKey(title, author);
  const found = new Map<string, Candidate & { shared: Set<string> }>();
  lists.forEach((res, i) => {
    if (res.status !== "fulfilled") return;
    const works = Array.isArray(res.value.works) ? (res.value.works as Json[]) : [];
    for (const w of works) {
      const t = str(w.title);
      const authors = Array.isArray(w.authors) ? (w.authors as Json[]) : [];
      const a = str(authors[0]?.name);
      if (!t || !a) continue;
      const k = bookKey(t, a);
      if (k === own || mainTitle(t) === mainTitle(title) || COLLECTION.test(t) || t.includes(" / ")) continue;
      const theirs = new Set((Array.isArray(w.subject) ? (w.subject as string[]) : []).map(norm));
      let entry = found.get(k);
      if (!entry) {
        const work = str(w.key);
        entry = {
          title: t,
          author: a,
          year: typeof w.first_publish_year === "number" ? w.first_publish_year : undefined,
          coverUrl: olCover(w.cover_id, "M"),
          subjects: cleanSubjects(w.subject)?.slice(0, 8),
          reason: "",
          via: "subject",
          source: { name: "Open Library", url: work ? `${OL}${work}` : `${OL}/search?q=${encodeURIComponent(`${t} ${a}`)}` },
          score: 0,
          shared: new Set(),
        };
        found.set(k, entry);
      }
      entry.shared.add(norm(specific[i]));
      // Other subjects of this book that the candidate also carries.
      for (const m of mine.keys()) if (theirs.has(m)) entry.shared.add(m);
      entry.score = Math.max(entry.score, typeof w.edition_count === "number" ? w.edition_count : 0);
    }
  });
  return [...found.values()]
    .map(({ shared, ...c }) => {
      const names = [...shared].map((s) => mine.get(s) ?? s).slice(0, 2);
      return {
        ...c,
        reason: `Kindred in ${names.join(" and ")}`,
        // Sharing more subjects matters more than being much reprinted.
        score: shared.size * 1000 + Math.min(c.score, 999),
      };
    })
    .sort((a, b) => b.score - a.score);
}

export interface KindredResponse {
  candidates: KindredBook[];
  status: "ok" | "failed";
}

/**
 * Up to 16 candidates, the strongest first, alternating a little between "by the same
 * author" and "sharing its subjects" so a page shows both.
 */
export async function findKindred(title: string, author: string, subjects: string[]): Promise<KindredResponse> {
  const [mine, sharing] = await Promise.allSettled([
    author ? byAuthor(title, author) : Promise.resolve([]),
    bySubjects(title, author, subjects),
  ]);
  if (mine.status === "rejected" && sharing.status === "rejected") return { candidates: [], status: "failed" };
  const a = mine.status === "fulfilled" ? mine.value.sort((x, y) => y.score - x.score) : [];
  const s = sharing.status === "fulfilled" ? sharing.value.filter((c) => !a.some((x) => bookKey(x.title, x.author) === bookKey(c.title, c.author))) : [];
  const out: Candidate[] = [];
  // Pattern per five: subject, author, subject, subject, author.
  const pattern = ["subject", "author", "subject", "subject", "author"] as const;
  let i = 0;
  while ((a.length || s.length) && out.length < 16) {
    const want = pattern[i++ % pattern.length];
    const next = (want === "author" ? a.shift() : s.shift()) ?? (want === "author" ? s.shift() : a.shift());
    if (next) out.push(next);
  }
  return { candidates: out.map(({ score: _score, ...c }) => c), status: "ok" };
}
