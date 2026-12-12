import "server-only";
import { asIsbn, type CatalogEdition, type CatalogWork, type SearchResponse } from "../catalog";

/**
 * Server-side catalogue lookups. Open Library needs no key; Google Books is used
 * only when GOOGLE_BOOKS_API_KEY is set in .env.local. No personal details are
 * sent to either: the User-Agent names the app, not the person.
 */

export const UA = "Tome/0.1 (personal reading library)";
export const OL = "https://openlibrary.org";
const TIMEOUT_MS = 9000;

// ---- a small in-memory cache, so retyping a search costs nothing ----

const cache = new Map<string, { at: number; value: unknown }>();
const TTL_MS = 15 * 60 * 1000;

export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as T;
  const value = await load();
  cache.set(key, { at: Date.now(), value });
  if (cache.size > 300) cache.delete(cache.keys().next().value!);
  return value;
}

export async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return res.json();
}

// ---- helpers ----

type Json = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.round(v) : undefined);
const first = (v: unknown) => (Array.isArray(v) ? str(v[0]) : str(v));
const yearOf = (v: unknown) => {
  const m = typeof v === "string" ? v.match(/\b(1[0-9]{3}|20[0-9]{2})\b/) : null;
  return m ? Number(m[1]) : typeof v === "number" ? v : undefined;
};

/** Catalogue housekeeping that isn't really a subject. */
const JUNK_SUBJECT = /prize|award|winner|best ?seller|accessible book|protected daisy|in library|lending library|large type|reading level|open library|staff picks/i;

/** Library subject headings are noisy; keep a handful of plain ones. */
export function cleanSubjects(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of raw) {
    if (typeof r !== "string") continue;
    const s = r.trim();
    // Subjects are edited as a comma-separated list, so one with a comma would split in two.
    if (!s || s.includes(",") || s.length > 36 || /[:=]|--|\d{3}|^[A-Z]{1,3}\d/.test(s) || JUNK_SUBJECT.test(s)) continue;
    const k = s.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(s);
    if (out.length >= 10) break;
  }
  return out.length ? out : undefined;
}

export const olCover = (id: unknown, size: "M" | "L") =>
  typeof id === "number" && id > 0 ? `https://covers.openlibrary.org/b/id/${id}-${size}.jpg` : undefined;

function preferIsbn13(list: unknown): string | undefined {
  if (!Array.isArray(list)) return undefined;
  const all = list.filter((x): x is string => typeof x === "string");
  return all.find((x) => x.length === 13) ?? all[0];
}

// ---- Open Library ----

const SEARCH_FIELDS = [
  "key", "title", "author_name", "first_publish_year", "cover_i", "edition_count", "subject",
  "number_of_pages_median", "editions", "editions.key", "editions.title", "editions.cover_i",
  "editions.publisher", "editions.publish_date", "editions.isbn",
].join(",");

async function searchOpenLibrary(q: string): Promise<CatalogWork[]> {
  const isbn = asIsbn(q);
  const params = new URLSearchParams({ fields: SEARCH_FIELDS, limit: "14" });
  if (isbn) params.set("isbn", isbn);
  else params.set("q", q);
  const data = (await getJson(`${OL}/search.json?${params}`)) as { docs?: Json[] };

  return (data.docs ?? []).flatMap((d): CatalogWork[] => {
    const key = str(d.key);
    const title = str(d.title);
    if (!key || !title) return [];
    const author = first(d.author_name) ?? "";
    const workId = key.split("/").pop();
    const work: CatalogWork = {
      key: `ol:${key}`,
      source: "Open Library",
      title,
      author,
      year: num(d.first_publish_year),
      subjects: cleanSubjects(d.subject),
      pageCount: num(d.number_of_pages_median),
      coverThumb: olCover(d.cover_i, "M"),
      editionCount: num(d.edition_count),
      workId,
      url: `${OL}${key}`,
    };
    // For an ISBN search the matching printing comes back alongside the work.
    const ed = (d.editions as { docs?: Json[] } | undefined)?.docs?.[0];
    if (isbn && ed && str(ed.key)) {
      work.edition = {
        key: `ol:${ed.key}`,
        source: "Open Library",
        title: str(ed.title) ?? title,
        author,
        year: yearOf(first(ed.publish_date)) ?? work.year,
        publisher: first(ed.publisher),
        pageCount: work.pageCount,
        isbn,
        coverThumb: olCover(ed.cover_i, "M") ?? work.coverThumb,
        coverLarge: olCover(ed.cover_i, "L") ?? olCover(d.cover_i, "L"),
        url: `${OL}${ed.key}`,
      };
    }
    return [work];
  });
}

/** The printings of one Open Library work, those with covers first. */
export async function openLibraryEditions(workId: string): Promise<CatalogEdition[]> {
  if (!/^OL\d+W$/.test(workId)) throw new Error("Not an Open Library work id");
  return cached(`ed:${workId}`, async () => {
    const data = (await getJson(`${OL}/works/${workId}/editions.json?limit=80`)) as { entries?: Json[] };
    const editions = (data.entries ?? []).flatMap((e): CatalogEdition[] => {
      const key = str(e.key);
      if (!key) return [];
      const cover = Array.isArray(e.covers) ? e.covers.find((c) => typeof c === "number" && c > 0) : undefined;
      return [
        {
          key: `ol:${key}`,
          source: "Open Library",
          title: str(e.title) ?? "",
          author: "",
          year: yearOf(e.publish_date),
          publisher: first(e.publishers),
          pageCount: num(e.number_of_pages),
          isbn: preferIsbn13(e.isbn_13) ?? preferIsbn13(e.isbn_10),
          coverThumb: olCover(cover, "M"),
          coverLarge: olCover(cover, "L"),
          url: `${OL}${key}`,
        },
      ];
    });
    // Stable sort: printings with a cover first, then those with more details.
    const score = (e: CatalogEdition) => (e.coverLarge ? 4 : 0) + (e.pageCount ? 1 : 0) + (e.year ? 1 : 0) + (e.publisher ? 1 : 0);
    return editions.map((e, i) => ({ e, i })).sort((a, b) => score(b.e) - score(a.e) || a.i - b.i).map(({ e }) => e);
  });
}

// ---- Google Books (only with a key) ----

function googleImage(links: Json | undefined, large: boolean): string | undefined {
  if (!links) return undefined;
  const order = large ? ["extraLarge", "large", "medium", "small", "thumbnail"] : ["thumbnail", "smallThumbnail"];
  const raw = order.map((k) => str(links[k])).find(Boolean);
  if (!raw) return undefined;
  const u = new URL(raw.replace(/^http:/, "https:"));
  u.searchParams.delete("edge");
  // Ask for a larger rendering of the same image; the proxy falls back if this fails.
  if (large && u.searchParams.has("zoom")) u.searchParams.set("fife", "w800");
  return u.toString();
}

async function searchGoogle(q: string, key: string): Promise<CatalogWork[]> {
  const isbn = asIsbn(q);
  const params = new URLSearchParams({ q: isbn ? `isbn:${isbn}` : q, maxResults: "12", printType: "books", key });
  const data = (await getJson(`https://www.googleapis.com/books/v1/volumes?${params}`)) as { items?: Json[] };
  return (data.items ?? []).flatMap((item): CatalogWork[] => {
    const id = str(item.id);
    const v = item.volumeInfo as Json | undefined;
    const title = v && str(v.title);
    if (!id || !v || !title) return [];
    const fullTitle = str(v.subtitle) && title.length < 30 ? `${title}: ${v.subtitle}` : title;
    const ids = (v.industryIdentifiers as { type?: string; identifier?: string }[] | undefined) ?? [];
    const links = v.imageLinks as Json | undefined;
    const edition: CatalogEdition = {
      key: `gb:${id}`,
      source: "Google Books",
      title: fullTitle,
      author: first(v.authors) ?? "",
      year: yearOf(v.publishedDate),
      publisher: str(v.publisher),
      pageCount: num(v.pageCount),
      isbn: ids.find((x) => x.type === "ISBN_13")?.identifier ?? ids.find((x) => x.type === "ISBN_10")?.identifier,
      coverThumb: googleImage(links, false),
      coverLarge: googleImage(links, true),
      url: str(v.infoLink) ?? `https://books.google.com/books?id=${encodeURIComponent(id)}`,
    };
    return [
      {
        key: edition.key,
        source: "Google Books",
        title: edition.title,
        author: edition.author,
        year: edition.year,
        subjects: cleanSubjects(v.categories),
        pageCount: edition.pageCount,
        coverThumb: edition.coverThumb,
        edition,
        url: edition.url,
      },
    ];
  });
}

// ---- both together ----

const STOPWORDS = new Set(["the", "a", "an", "and", "of", "in", "on", "to", "for", "by", "with", "at", "from", "is"]);
const words = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").split(/[^a-z0-9]+/).filter((w) => w && !STOPWORDS.has(w));

/** Same book if the main title (before any subtitle) and the author's surname agree. */
function sameBookKey(w: CatalogWork): string {
  const main = words(w.title.split(/[:(]/)[0]).join(" ");
  const surname = words(w.author).at(-1) ?? "";
  return `${main}|${surname}`;
}

/** Most of the searched words should appear in the title or author. */
function matchesQuery(w: CatalogWork, q: string): boolean {
  const want = [...new Set(words(q))];
  if (!want.length) return true;
  const have = new Set(words(`${w.title} ${w.author}`));
  const hits = want.filter((x) => have.has(x)).length;
  return hits / want.length >= 0.6;
}

export async function searchCatalog(q: string): Promise<SearchResponse> {
  const key = process.env.GOOGLE_BOOKS_API_KEY?.trim();
  return cached(`q:${key ? "g" : ""}:${q.toLowerCase()}`, async () => {
    const [ol, gb] = await Promise.allSettled([
      searchOpenLibrary(q),
      key ? searchGoogle(q, key) : Promise.resolve(null),
    ]);
    if (ol.status === "rejected") console.warn("Tome: Open Library search failed:", ol.reason);
    if (gb.status === "rejected") console.warn("Tome: Google Books search failed:", gb.reason);
    const olResults = ol.status === "fulfilled" ? ol.value : [];
    const gbResults = gb.status === "fulfilled" ? gb.value ?? [] : [];
    // Interleave a few Google hits after the first Open Library ones, leaving out books
    // already listed and the loosely related ones Google tends to pad its results with.
    const seen = new Set(olResults.map(sameBookKey));
    const extra = gbResults.filter((w) => !seen.has(sameBookKey(w)) && (asIsbn(q) || matchesQuery(w, q)));
    return {
      results: [...olResults.slice(0, 6), ...extra.slice(0, 6), ...olResults.slice(6)].slice(0, 18),
      sources: {
        openLibrary: ol.status === "fulfilled" ? "ok" : "failed",
        googleBooks: !key ? "off" : gb.status === "fulfilled" ? "ok" : "failed",
      },
    };
  });
}

// ---- cover images ----

const COVER_HOSTS = [/^covers\.openlibrary\.org$/, /(^|\.)archive\.org$/, /^books\.google\.com$/, /^books\.googleusercontent\.com$/];
const MAX_COVER_BYTES = 8 * 1024 * 1024;

/** Downloads a cover from a known catalogue host, following redirects only to known hosts. */
export async function fetchCover(raw: string): Promise<{ bytes: ArrayBuffer; type: string }> {
  let url = new URL(raw);
  for (let hop = 0; hop < 5; hop++) {
    if (url.protocol !== "https:" || !COVER_HOSTS.some((h) => h.test(url.hostname))) {
      throw new Error("Covers are only fetched from Open Library and Google Books");
    }
    const res = await fetch(url, {
      headers: { "User-Agent": UA },
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
      cache: "no-store",
    });
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get("location");
      if (!loc) throw new Error("Redirect without a location");
      url = new URL(loc, url);
      continue;
    }
    if (!res.ok) throw new Error(`Cover answered ${res.status}`);
    const type = res.headers.get("content-type") ?? "";
    if (!type.startsWith("image/")) throw new Error("Not an image");
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > MAX_COVER_BYTES) throw new Error("Cover too large");
    // Google answers with a tiny placeholder GIF when there's no image.
    if (bytes.byteLength < 1200) throw new Error("No cover image");
    return { bytes, type };
  }
  throw new Error("Too many redirects");
}
