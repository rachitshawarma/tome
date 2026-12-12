/**
 * Deciding whether an iTunes search result is the track on Tome's list. Kept free of
 * imports so the server route and the list-checking script share it.
 */

export interface ItunesResult {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  trackViewUrl?: string;
}

export const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const STOP = new Set(["the", "a", "an", "of", "and", "in", "on", "to", "for", "no", "op", "d", "s", "de", "la", "le"]);

const words = (s: string) => normalize(s).split(" ").filter((w) => w && !STOP.has(w));

/** The name to look for: a band's main word, or a person's surname. */
export function artistKey(artist: string): string {
  const firstName = artist.split(/\s*(?:&|,| and )\s*/)[0];
  const w = words(firstName);
  return w[w.length - 1] ?? normalize(artist);
}

export function searchTerm(title: string, artist: string) {
  return `${title} ${artist}`;
}

/** True when the result carries the track's title words and the artist's (or composer's) name. */
export function isMatch(r: ItunesResult, title: string, artist: string): boolean {
  if (!r.trackName || !r.trackViewUrl) return false;
  const track = ` ${normalize(r.trackName)} `;
  const want = words(title);
  if (!want.length) return false;
  const found = want.filter((w) => track.includes(` ${w} `)).length;
  // Allow a word to be missing from long titles ("Piano Concerto No. 21 Andante").
  if (found < Math.max(1, want.length - (want.length >= 4 ? 1 : 0))) return false;
  const key = artistKey(artist);
  const where = ` ${normalize(`${r.artistName ?? ""} ${r.trackName} ${r.collectionName ?? ""}`)} `;
  return where.includes(` ${key} `);
}

export function pickMatch(results: ItunesResult[], title: string, artist: string): ItunesResult | undefined {
  const ok = results.filter((r) => isMatch(r, title, artist));
  // Prefer the artist's own recording over covers and compilations.
  const key = artistKey(artist);
  return ok.find((r) => normalize(r.artistName ?? "").includes(key)) ?? ok[0];
}
