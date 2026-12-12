# Tome

A quiet private library for the books you have read and what they did to you.

**Open it now: https://thetome.vercel.app** — nothing to install, no account. Your books
stay in your own browser.

Everything runs for free: your books live in your own browser (IndexedDB), fonts are
self-hosted, and the only outside services are free, keyless ones (Open Library and the
iTunes Search API), plus Google Books if you choose to add a free key.

## Three ways to use it

### 1. On your own computer, with a double-click

1. Install **Node.js** (free) from https://nodejs.org: the "LTS" version, with the default
   choices. You only do this once.
2. Download Tome from https://github.com/rachitshawarma/tome (green **Code** button →
   **Download ZIP**) and unzip it anywhere, for example into Documents.
3. Double-click:
   - **Windows:** `Start Tome` (it may be shown as `Start Tome.bat`). If Windows warns
     about an unrecognised app, choose *More info → Run anyway*.
   - **Mac:** `Start Tome.command`. The first time, right-click it and choose *Open*.
   - **Linux:** run `./start-tome.sh`.

The first start sets everything up, which takes a minute or two and needs the internet.
After that it opens in a few seconds. Tome opens in your browser at
`http://localhost:3000`; keep the small window open while you use it, and close it to
stop. Your books are kept by your browser at that address, so they are there next time.

To give Tome to someone else, run `npm run zip`: it makes `Tome.zip` with everything they
need (no personal data, no keys).

### 2. Online, free, for anyone with the link

Tome is live at **https://thetome.vercel.app**. Open it in any browser, on a phone or a
computer. Each visitor's books live only in their own browser, so everyone who opens the
link has their own private library; use *Export a backup* to keep a copy or move to
another device.

To host your own copy, use [Vercel](https://vercel.com)'s free Hobby plan (for personal,
non-commercial use):

1. Fork https://github.com/rachitshawarma/tome on GitHub (or put your own copy in a
   repository).
2. Sign in to vercel.com with GitHub, choose **Add New → Project**, pick the repository and
   press **Deploy**. Nothing needs changing: Vercel recognises Next.js.
3. Optional: under **Settings → Environment Variables**, add `GOOGLE_BOOKS_API_KEY`, then
   redeploy.

Nothing is stored on the server. The free plan comfortably covers the searches and covers
a personal library needs. Every push to the repository redeploys the site by itself.

### 3. As an app

Opened from https://thetome.vercel.app (or your own computer), Tome can be installed like an app:
in Chrome or Edge choose **Install Tome** at the foot of the page (or the install icon in
the address bar); on an iPhone or iPad, **Share → Add to Home Screen**. It then has its
own window and icon, and opens without a connection (searching for new books needs one).

### For developers

```bash
npm install
npm run dev        # http://localhost:3000
```

For a production build: `npm run build && npm start`. Requires Node 20 or newer.

### Optional: Google Books

Book search uses Open Library and needs no key. To also search Google Books:

1. Go to https://console.cloud.google.com/, create a project.
2. APIs & Services → Library → enable **Books API**.
3. APIs & Services → Credentials → **Create credentials → API key**.
4. Copy `.env.local.example` to `.env.local` and set `GOOGLE_BOOKS_API_KEY`.

The free quota is far more than one person needs. The key is only read on the server
(`lib/server/catalog.ts`); restart `npm run dev` after adding it. Without a key, Google Books
is simply left out. Its keyless quota is shared by everyone and is usually used up.

## Adding a book

Search by title, author or ISBN. Pick the work, then the printing you own so the cover
matches; an ISBN goes straight to its printing. The cover is downloaded once and kept with
the book, so the shelf never depends on Open Library or Google Books being up. Each book
links back to where its details came from.

You can add your own photo of the cover and of the spine. Drag the four corners onto the
edges of the book and the photo is flattened, as if scanned; "Turn a quarter" stands a
spine photographed lying down back upright. Your photos always win over downloaded or
generated images, and a photographed spine keeps its real width on the shelf.

Books that aren't found can be set down by hand.

## Writing in a book

Open a book and turn past the title page. Each section has a page with a gentle prompt:
why you picked it up, the lines you kept, your review, pictures, and what changed in you.
Every field is optional and saves itself as you write (and at once when you close the book
or leave the page). An empty page still looks finished.

When a page fills up, "Continue on a new page" adds another for the same section; an added
page you leave empty can be removed. Lines kept each get their own quotation, with an
optional page or chapter. Pictures sit two to a page with a caption, and are kept inside
the book (resized to a sensible size).

## The last spread: kindred books and music

After "What changed in me", one more turn opens a spread.

- **Kindred books** (left): three to five books from Open Library, either by the same author
  or sharing the book's subjects, each with a line on why. Every one is an Open Library
  record, and books already on your shelves are left out. "Add to To read" puts one on
  your To-read shelf with a copy of its cover; "Show others" shows more.
- **Music for this book** (right): choose a mood (melancholy, pastoral, nocturnal,
  romantic, tense, wistful, joyful, epic or contemplative). Eight pieces are chosen from
  Tome's own list (`lib/music/tracks.ts`: classical, jazz, folk, film scores and songs,
  tagged by mood and era), favouring music from around the book's own time. Each one is
  confirmed with the free iTunes Search API before it is shown, and links to Apple Music,
  with Spotify and YouTube searches beside it. Nothing plays inside Tome. You can also
  paste a playlist of your own.

Both are made once per book and kept (in backups too); "Show others" and "find others"
make new ones. Only the book's title, author and subjects are sent, never anything you
wrote. iTunes asks for about 20 calls a minute, so pieces are checked about three seconds
apart and appear as they are confirmed; answers are remembered so nothing is looked up
twice. If Open Library or iTunes can't be reached, the page says so and offers "Try again".

## The bookcase

One great walnut bookcase fills the room, from wall to wall: bays side by side, each with
many racks, and your books in the middle with empty racks around them on every side.

- **Arriving:** Tome opens on the whole case, then glides slowly in to the racks that hold
  your books. A new book, or a book you search for, is glided to as well.
- **Looking around:** scroll or swipe to move along the case. Pinch, or hold Ctrl and
  scroll, to step closer or further back. **See the whole case** shows every rack at
  once; choosing a book from there glides in first. **Back to my books** returns.
- **Full racks:** books fill each rack before the next, as in a real library; the books on
  a rack are thickened a little (never a photographed spine) so it ends flush, and the last
  rack's books are held up by a walnut bookend. The To-read books begin on their own rack,
  marked by a small brass plate.
- **Find a book:** type in *Find a book* and the others fade back while the view glides to
  the first one found; Enter steps on to the next.
- **Order:** as added, by title (filed without "The"), by author (by surname), by year, or
  by colour, which makes a rainbow of the case. The choice is remembered.
- **Lamplight:** the lamp at the top dims the room and lights the case warmly for evening
  reading. It follows your system's dark mode until you choose.
- **A short guide** at the foot of the page explains it all again.

Everything re-forms when the window is resized. The wood grain is two small images
(38 KB) made from generated noise, so the case is light and moves smoothly.

## Changing a book

Open a book and choose **Details & spine** (top right):

- **Spine lettering:** any of the 15 fonts, capitals / as written / lower case, and bold
  where the font has one.
- **Spine and lettering colours:** colours taken from the cover, cloth colours, or any
  colour. Picking a spine colour keeps the lettering readable; if you choose lettering that
  won't read, it says so and offers a readable colour. "Go back to the automatic style"
  undoes all of it.
- **Your photos:** add, straighten again or remove your own photo of the cover or spine.
- **Details:** title, author, year, pages, subjects, and whether it's read or to read.
- **Take this book off the shelf:** removes it with everything written in it. An "Undo"
  line stays for a few seconds at the foot of the window.

## Your data

Books and photos are stored in this browser only. **Export a backup** at the foot of the
page saves one `.json` file with every book, everything you wrote and every photo in it; **Import a backup** brings it
back, here or in another browser (books with the same id are replaced, others are kept).
Clearing site data in the browser deletes your library, so keep a backup.

## Testing aids

- Visit `/?stress=100` on an empty library to fill the shelves with about 120 sample books.
- "Remove the sample books" at the foot of the page clears them.

### What was checked

The app was tested in Chrome at laptop (1366px), tablet (820px) and phone (390px) widths,
with mouse, keyboard and touch:

- **The bookcase:** with 3, 30 and 120 books, the case covers the whole room; empty racks
  surround the books on every side; every rack but the last is full and the last ends in a
  bookend; seen whole, the case fills the room; the glide in runs at about 60 frames a
  second; pinching and Ctrl + scroll zoom; find, order, lamplight and the guide work.
- **120 books:** on the shelves in about a second; scrolling stays smooth; a book opens in a
  little over a second.
- **Missing details:** a book with no author, year, pages or cover gets a medium-thick
  spine and a cloth cover, and a very long title stays inside its spine and title page.
- **Services down:** if search fails, Tome says so and offers to set the book down by hand;
  if the cover can't be fetched, the book is still placed, in cloth. Kindred books and
  music say calmly when they can't be found.
- **Keyboard only:** Tab reaches the books, arrow keys and Home/End move along them, Enter
  opens a book, Tab reaches the pages to write on, Escape closes it and returns to the spine.
- **No keys at all:** search, covers, kindred books and music all work with Open Library and
  iTunes alone.
- **Starting it:** the double-click starter sets up a fresh download, builds and opens it.
## Structure

- `app/api/` — server routes: `search` (Open Library, plus Google Books with a key), `editions`
  (the printings of a work), `cover` (fetches a cover from those hosts only, so the browser
  can keep a copy), `kindred` (similar books) and `track` (confirms a piece of music).
- `lib/server/catalog.ts` — the catalogue lookups behind those routes.
- `lib/server/kindred.ts` — kindred books from Open Library subjects and the same author.
- `lib/server/itunes.ts` — the iTunes Search queue (one call every ~3 seconds) and its cache.
- `lib/music/` — the local list of music by mood and era (`tracks.ts`), choosing pieces for a
  book (`pick.ts`) and matching iTunes answers to them (`match.ts`).
- `lib/extras.ts` — the last spread's kindred books and playlist: kept per book, refreshable.
- `components/book/LastPages.tsx` — the kindred books and music pages.
- `components/book/BookDetails.tsx` — "Details & spine": spine style, photos and details.
- `lib/images.ts` — cover colour, and the four-corner perspective correction for photos.
- `lib/backup.ts` — export and import.
- `components/add/` — the "Add a book" dialog and the photo straightener.
- `lib/notes.ts` — the sections and their prompts, and loading and saving what you write.
- `components/book/Writing.tsx` — the writing pages.
- `lib/storage/` — the storage interface (`index.ts`) and its IndexedDB implementation (`dexie.ts`).
  A cloud database can implement the same interface.
- `lib/spine/style.ts` — picks a default spine font, case and colours from a book's subjects and year.
- `lib/dims.ts` — spine sizes.
- `lib/wall.ts` — the bookcase: how many bays and racks, where every book stands, and the
  camera views (the whole case, the books, one book).
- `components/Wall.tsx` — draws the case and moves the view: scrolling for panning, a
  transform for zoom, and glides run by the browser's compositor.
- `lib/prefs.ts` — the order, finding, and the lamp, kept in this browser.
- `components/Welcome.tsx` — the first-visit welcome and the short guide.
- `components/Install.tsx`, `public/sw.js`, `app/manifest.ts` — installing Tome as an app and
  opening it offline.
- `scripts/start.mjs` — the double-click starter behind `Start Tome`.
- `components/` — the library page, shelves, spines and dialogs.
- `components/book/` — the open book: `BookStage` (the flight from the shelf and back),
  `BookBox` (the closed book as a 3D box), `FlipBook` (page turning) and `Pages`.

### About page turning

Page turns use [page-flip](https://github.com/Nodlik/StPageFlip), the library that
`react-pageflip` wraps, through a small wrapper of Tome's own (`components/book/FlipBook.tsx`).
`react-pageflip` registers pages through ref callbacks that React 19 runs twice in
development, and page-flip's animation loop never stops on its own; the wrapper handles both.

## Build phases

1. ✅ Shelves and generated spines, using sample books
2. ✅ 3D pop-out and page turning
3. ✅ Add a book: search, covers, photo uploads, backup export
4. ✅ Pages, prompts and autosave
5. ✅ Spine style control, changing a book, wooden bookcases (spine backgrounds from covers were skipped)
6. ✅ Kindred books and a playlist for each book
7. ✅ Bookcases fitted to their books, and a final check against "done means"
8. ✅ One wall-to-wall bookcase with a gliding view; find, order, lamplight, a guide; an
   installable app; a double-click start; free hosting
