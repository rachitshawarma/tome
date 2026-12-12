"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { Book, KindredBook, Mood } from "@/lib/types";
import { MOODS } from "@/lib/music/tracks";
import { spotifySearch, trackKey, youtubeSearch } from "@/lib/music/pick";
import {
  PLAYLIST_LENGTH,
  addKindredToRead,
  buildPlaylist,
  clearPlaylistJob,
  ensureKindred,
  patchExtras,
  refreshKindred,
  sameBook,
  useExtras,
  useKindredStatus,
  usePlaylistJob,
} from "@/lib/extras";
import { useBooks } from "../useBooks";
import styles from "./LastPages.module.css";
import book from "./Book.module.css";

// ---------------- kindred books ----------------

export function KindredPage({ of, H }: { of: Book; H: number }) {
  const extras = useExtras(of.id);
  const status = useKindredStatus(of.id);
  const shelves = useBooks();
  // Books put on the To-read shelf from this page stay in view, marked as added.
  const [added, setAdded] = useState<Record<string, true>>({});
  const [adding, setAdding] = useState<string | null>(null);

  // Made once per book: look them up the first time the book is opened.
  useEffect(() => {
    if (extras === null || (extras && !extras.kindred)) ensureKindred(of);
  }, [extras, of]);

  // Each book takes about 94px; the heading and the foot about 190px of the page.
  const per = Math.max(3, Math.min(5, Math.floor((H - 190) / 94)));
  const key = (k: KindredBook) => `${k.title}|${k.author}`;
  const available = (extras?.kindred?.candidates ?? []).filter(
    (k) => !sameBook(k, of) && (added[key(k)] || !shelves?.some((b) => sameBook(b, k))),
  );
  const round = extras?.kindred?.round ?? 0;
  const start = available.length ? (round * per) % available.length : 0;
  const shown = [...available.slice(start), ...available.slice(0, start)].slice(0, per);

  const loading = status === "loading" || extras === undefined || (extras !== null && !extras.kindred && status !== "failed") || extras === null;
  const failed = status === "failed";

  async function add(k: KindredBook) {
    setAdding(key(k));
    try {
      await addKindredToRead(k);
      setAdded((a) => ({ ...a, [key(k)]: true }));
    } finally {
      setAdding(null);
    }
  }

  return (
    <div className={book.section}>
      <h3 className={book.sectionTitle}>Kindred books</h3>
      {failed ? (
        <p className={book.quietNote}>
          Open Library couldn&apos;t be reached just now.{" "}
          <button type="button" className="quiet-link" onClick={() => ensureKindred(of, true)}>
            Try again
          </button>
        </p>
      ) : loading && !shown.length ? (
        <p className={book.quietNote}>Looking through Open Library…</p>
      ) : !shown.length ? (
        <p className={book.quietNote}>No kindred books were found in Open Library for this one.</p>
      ) : (
        <>
          <ul className={styles.kindred}>
            {shown.map((k) => (
              <li key={key(k)} className={styles.kin}>
                <KinCover url={k.coverUrl} />
                <div className={styles.kinText}>
                  <a className={styles.kinTitle} href={k.source.url} target="_blank" rel="noopener noreferrer">
                    {k.title}
                  </a>
                  <span className={styles.kinAuthor}>
                    {k.author}
                    {k.year !== undefined && k.year > 0 ? `, ${k.year}` : ""}
                  </span>
                  <span className={styles.kinReason}>{k.reason}</span>
                  {added[key(k)] ? (
                    <span className={styles.kinAdded}>On your To-read shelf</span>
                  ) : (
                    <button type="button" className={`quiet-link ${styles.kinAdd}`} disabled={adding === key(k)} onClick={() => add(k)}>
                      {adding === key(k) ? "Adding…" : "Add to To read"}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <p className={styles.foot}>
            {available.length > per && (
              <button type="button" className="quiet-link" onClick={() => refreshKindred(of, per, available.length)}>
                Show others
              </button>
            )}
            <span className={styles.credit}>From Open Library</span>
          </p>
        </>
      )}
    </div>
  );
}

function KinCover({ url }: { url?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={styles.kinCover} aria-hidden>
      {url && !failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      )}
    </span>
  );
}

// ---------------- music ----------------

export function PlaylistPage({ of }: { of: Book }) {
  const extras = useExtras(of.id);
  const job = usePlaylistJob(of.id);
  const [choosing, setChoosing] = useState(false);

  const playlist = extras?.playlist;
  const mood = job?.mood ?? playlist?.mood ?? extras?.mood;
  const tracks = job ? job.found : (playlist?.tracks ?? []);
  const running = !!job && !job.done;

  function pick(m: Mood) {
    setChoosing(false);
    if (m === playlist?.mood && !job) return;
    clearPlaylistJob(of.id);
    patchExtras(of.id, (x) => ({ ...x, mood: m }));
    buildPlaylist(of, m, 0);
  }

  function others() {
    if (!mood) return;
    clearPlaylistJob(of.id);
    const avoid = new Set(tracks.map(trackKey));
    buildPlaylist(of, mood, (playlist?.round ?? 0) + 1, avoid);
  }

  const showPicker = choosing || (!mood && !running);

  return (
    <div className={book.section}>
      <h3 className={book.sectionTitle}>Music for this book</h3>

      {showPicker ? (
        <div className={styles.moodPick}>
          <p className={book.quietNote}>{mood ? "Choose another mood." : "What mood does it leave you in?"}</p>
          <div className={styles.moods} role="group" aria-label="Mood">
            {MOODS.map((m) => (
              <button
                key={m}
                type="button"
                className={`${styles.mood} ${m === mood ? styles.moodOn : ""}`}
                aria-pressed={m === mood}
                onClick={() => pick(m)}
              >
                {m}
              </button>
            ))}
          </div>
          {choosing && (
            <button type="button" className="quiet-link" onClick={() => setChoosing(false)}>
              Keep {mood}
            </button>
          )}
        </div>
      ) : (
        <>
          <p className={styles.moodLine}>
            <span className={styles.moodName}>{mood}</span>
            {!running && (
              <>
                {" · "}
                <button type="button" className="quiet-link" onClick={() => setChoosing(true)}>change mood</button>
                {tracks.length > 0 && (
                  <>
                    {" · "}
                    <button type="button" className="quiet-link" onClick={others}>find others</button>
                  </>
                )}
              </>
            )}
          </p>

          <ol className={styles.tracks} data-no-flip="">
            {tracks.map((t) => (
              <li key={trackKey(t)} className={styles.track}>
                <span className={styles.trackName}>{t.title}</span>
                <span className={styles.trackArtist}> — {t.artist}</span>
                <span className={styles.trackLinks}>
                  <a href={t.appleUrl} target="_blank" rel="noopener noreferrer" aria-label={`${t.title} on Apple Music`}>Apple Music</a>
                  <a href={spotifySearch(t)} target="_blank" rel="noopener noreferrer" aria-label={`Search Spotify for ${t.title}`}>Spotify</a>
                  <a href={youtubeSearch(t)} target="_blank" rel="noopener noreferrer" aria-label={`Search YouTube for ${t.title}`}>YouTube</a>
                </span>
              </li>
            ))}
          </ol>

          <p className={book.quietNote} aria-live="polite">
            {running
              ? `Finding music, checking each piece with iTunes… ${tracks.length} of ${PLAYLIST_LENGTH}`
              : job?.error
                ? (
                  <>
                    iTunes couldn&apos;t be reached just now{tracks.length ? `, so only ${tracks.length === 1 ? "one piece" : `${tracks.length} pieces`} could be confirmed` : ""}.{" "}
                    <button type="button" className="quiet-link" onClick={() => mood && (clearPlaylistJob(of.id), buildPlaylist(of, mood, playlist?.round ?? 0))}>
                      Try again
                    </button>
                  </>
                )
                : !tracks.length
                  ? "None of the music for this mood could be found in iTunes."
                  : ""}
          </p>
        </>
      )}

      <OwnPlaylist bookId={of.id} link={extras?.playlistLink} />
    </div>
  );
}

function OwnPlaylist({ bookId, link }: { bookId: string; link?: string }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  function keep(e: FormEvent) {
    e.preventDefault();
    const v = value.trim();
    let url: URL | null = null;
    try {
      url = new URL(v);
    } catch {
      url = null;
    }
    if (!url || !["http:", "https:"].includes(url.protocol)) {
      setError("That doesn't look like a link.");
      return;
    }
    setError("");
    setEditing(false);
    setValue("");
    patchExtras(bookId, (x) => ({ ...x, playlistLink: url!.href }));
  }

  if (link && !editing) {
    let host = link;
    try {
      host = new URL(link).hostname.replace(/^www\./, "");
    } catch {}
    return (
      <p className={styles.own}>
        Your own playlist:{" "}
        <a href={link} target="_blank" rel="noopener noreferrer">{host}</a>
        {" · "}
        <button type="button" className="quiet-link" onClick={() => setEditing(true)}>change</button>
        {" · "}
        <button type="button" className="quiet-link" onClick={() => patchExtras(bookId, (x) => ({ ...x, playlistLink: undefined }))}>
          remove
        </button>
      </p>
    );
  }
  return (
    <form className={styles.ownForm} onSubmit={keep} noValidate>
      <label className={styles.ownLabel}>
        <span className="visually-hidden">Your own playlist link</span>
        <input
          type="url"
          inputMode="url"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Or paste a playlist of your own"
          autoComplete="off"
        />
      </label>
      {value.trim() && <button type="submit" className="quiet-link">Keep</button>}
      {editing && <button type="button" className="quiet-link" onClick={() => setEditing(false)}>Cancel</button>}
      {error && <span className={styles.ownError} role="alert">{error}</span>}
    </form>
  );
}
