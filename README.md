# Tome

A quiet private library for the books you have read and what they did to you.

Everything runs for free: your books live in your own browser (IndexedDB), fonts are
self-hosted, and the only outside services are free, keyless ones (Open Library and the
iTunes Search API), plus Google Books if you choose to add a free key.

## Setup

Requires Node 20 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

For a production build: `npm run build && npm start`.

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

Books stand in walnut bookcases (the To-read books in a paler oak one), and every shelf
looks full:

- **A case fits its books.** A few books get a small case just wide enough for them; as the
  library grows the case widens, up to the width of the page.
- **Shelves are filled evenly.** Once more than one shelf is needed, books are shared out so
  the shelves hold about the same, rather than one full shelf and a nearly empty one.
- **Spines close the last gaps.** Any space left on a shelf is taken up by making the
  generated spines up to 18% thicker. A spine from your own photo keeps its real width.
- **Levels and cases.** A case holds up to five shelves; a larger library continues in more
  cases below, sharing the shelves evenly between them.

Everything re-flows when the window is resized. The wood grain is drawn by the browser, so
no images are downloaded for it.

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

- **120 books:** on the shelves in about half a second; scrolling and hovering stay smooth;
  a book opens in a little over a second.
- **Full shelves:** with 3, 30 and 120 books, every shelf is filled edge to edge.
- **Missing details:** a book with no author, year, pages or cover gets a medium-thick
  spine and a cloth cover, and a very long title stays inside its spine and title page.
- **Services down:** if search fails, Tome says so and offers to set the book down by hand;
  if the cover can't be fetched, the book is still placed, in cloth. Kindred books and
  music say calmly when they can't be found.
- **Keyboard only:** Tab reaches the shelf, arrow keys and Home/End move along it, Enter
  opens a book, Tab reaches the pages to write on, Escape closes it and returns to the spine.
- **No keys at all:** search, covers, kindred books and music all work with Open Library and
  iTunes alone.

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
- `lib/dims.ts` — spine sizes and the shelf packing: how many shelves, evenly filled, how
  wide the case, and how much each spine thickens to close the gaps.
- `components/Shelf.tsx` — the bookcases: measures the room and lays out cases and shelves.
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
