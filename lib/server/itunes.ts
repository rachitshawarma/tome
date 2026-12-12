import "server-only";
import { pickMatch, searchTerm, type ItunesResult } from "../music/match";
import type { ConfirmedTrack } from "../types";
import { UA } from "./catalog";

/**
 * Confirms a track with the free iTunes Search API. Apple asks for about 20 calls a
 * minute, so calls wait their turn in a queue, about three seconds apart, and every
 * answer (found or not) is remembered for a day.
 */

const SPACING_MS = 3100;
const DAY_MS = 24 * 60 * 60 * 1000;

let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;
const answers = new Map<string, { at: number; track: ConfirmedTrack | null }>();

function inTurn<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastCall + SPACING_MS - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();
    return task();
  });
  queue = run.catch(() => {});
  return run;
}

export class ItunesUnavailable extends Error {}

export async function confirmTrack(title: string, artist: string): Promise<ConfirmedTrack | null> {
  const key = `${title}|${artist}`.toLowerCase();
  const hit = answers.get(key);
  if (hit && Date.now() - hit.at < DAY_MS) return hit.track;

  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(searchTerm(title, artist))}&media=music&entity=song&limit=15`;
  const results = await inTurn(async () => {
    let res: Response;
    try {
      res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(9000), cache: "no-store" });
    } catch (e) {
      throw new ItunesUnavailable(String(e));
    }
    // 403 and 429 mean "slow down"; a pause lets the limit recover.
    if (res.status === 403 || res.status === 429) {
      lastCall = Date.now() + 30_000;
      throw new ItunesUnavailable(`iTunes answered ${res.status}`);
    }
    if (!res.ok) throw new ItunesUnavailable(`iTunes answered ${res.status}`);
    const data = (await res.json()) as { results?: ItunesResult[] };
    return Array.isArray(data.results) ? data.results : [];
  });
  const m = pickMatch(results, title, artist);
  const track = m?.trackViewUrl?.startsWith("https://")
    ? { title, artist, appleUrl: m.trackViewUrl, itunesTitle: m.trackName, itunesArtist: m.artistName }
    : null;
  answers.set(key, { at: Date.now(), track });
  if (answers.size > 2000) answers.delete(answers.keys().next().value!);
  return track;
}
