import { hashString } from "../color";
import { ERAS, TRACKS, type Era, type ListedTrack, type Mood } from "./tracks";

/** Music of the book's own time first, then of the times either side of it. */
export function erasFor(year?: number): { near: Era[]; next: Era[] } {
  if (year === undefined) return { near: [], next: [] };
  const era: Era =
    year < 1750 ? "baroque" : year < 1820 ? "classical" : year < 1900 ? "romantic" : year < 1945 ? "early20" : year < 1975 ? "midcentury" : year < 2000 ? "modern" : "now";
  const i = ERAS.indexOf(era);
  return { near: [era], next: [ERAS[i - 1], ERAS[i + 1]].filter(Boolean) as Era[] };
}

/** A small seeded shuffle, so a book keeps its playlist until the reader asks for another. */
function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/**
 * Tracks to try for a book, best first: all share the mood, most come from near the book's
 * era, no artist appears more than twice. More than eight are returned, because some may
 * not be confirmed. `round` gives a different selection for "find others".
 */
export function candidatesFor(
  book: { id: string; year?: number },
  mood: Mood,
  round: number,
  avoid: Set<string> = new Set(),
  count = 16,
): ListedTrack[] {
  const { near, next } = erasFor(book.year);
  const rand = seeded(hashString(`${book.id}|${mood}|${round}`));
  const scored = TRACKS.filter((t) => t.moods.includes(mood)).map((t) => {
    const era = near.includes(t.era) ? 3 : next.includes(t.era) ? 2 : near.length ? 0.6 : 1.5;
    // Tracks used in the last selection sink, so "find others" gives others.
    const used = avoid.has(trackKey(t)) ? -2.5 : 0;
    return { t, score: era + used + rand() * 1.6 };
  });
  scored.sort((a, b) => b.score - a.score);
  const perArtist = new Map<string, number>();
  const out: ListedTrack[] = [];
  for (const { t } of scored) {
    const n = perArtist.get(t.artist) ?? 0;
    if (n >= 2) continue;
    perArtist.set(t.artist, n + 1);
    out.push(t);
    if (out.length >= count) break;
  }
  return out;
}

export const trackKey = (t: { title: string; artist: string }) => `${t.title}|${t.artist}`;

export const spotifySearch = (t: { title: string; artist: string }) =>
  `https://open.spotify.com/search/${encodeURIComponent(`${t.title} ${t.artist}`)}`;
export const youtubeSearch = (t: { title: string; artist: string }) =>
  `https://www.youtube.com/results?search_query=${encodeURIComponent(`${t.title} ${t.artist}`)}`;
