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

## Spines, photos and details

A book with a cover gets a spine made from that cover: a strip from its left edge, softened
towards the edge's own colour, with the title and author set over it. A book without a
cover gets a cloth binding. The lettering is chosen from the book's subjects and year, and
its colour is always checked against the background so it stays readable.

Open a book and choose **Spine, photos & details** (top left) to change any of it:

- **Spine:** the lettering (each of the 15 faces shown with the book's own title), capitals
  or not, regular or bold, and the background: a strip of the cover (slide to take it from
  further along) or a plain colour. Colours offered include the cover's own. If you pick a
  lettering colour that would be hard to read, Tome says so and offers a readable one.
  "Back to the suggested style" undoes it all.
- **Your photos:** add, replace or remove your own photo of the cover or spine, with the
  same four-corner straightening as when adding a book. Your photos always win.
- **Details:** title, author, year, pages, subjects, and which shelf it stands on.
- **Remove this book**, after asking, with everything written in it.

Nothing changes until you press **Save**.

## Your data

Books and photos are stored in this browser only. **Export a backup** at the foot of the
page saves one `.json` file with every book, everything you wrote and every photo in it; **Import a backup** brings it
back, here or in another browser (books with the same id are replaced, others are kept).
Clearing site data in the browser deletes your library, so keep a backup.

## Testing aids

- Visit `/?stress=100` on an empty library to fill the shelves with about 120 sample books.
- "Remove the sample books" at the foot of the page clears them.

## Structure

- `app/api/` — server routes: `search` (Open Library, plus Google Books with a key), `editions`
  (the printings of a work) and `cover` (fetches a cover from those hosts only, so the browser
  can keep a copy).
- `lib/server/catalog.ts` — the catalogue lookups behind those routes.
- `lib/images.ts` — cover colours (main, left edge, palette), and the four-corner perspective correction for photos.
- `lib/backup.ts` — export and import.
- `components/add/` — the "Add a book" dialog and the photo straightener.
- `lib/notes.ts` — the sections and their prompts, and loading and saving what you write.
- `components/book/Writing.tsx` — the writing pages.
- `lib/storage/` — the storage interface (`index.ts`) and its IndexedDB implementation (`dexie.ts`).
  A cloud database can implement the same interface.
- `lib/spine/style.ts` — picks a default spine font, case and colours from a book's subjects and year.
- `components/edit/` — the "Spine, photos & details" dialog.
- `lib/dims.ts` — spine sizes and the shelf packing that adds shelves as they fill.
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
5. ✅ Spine style control and spine backgrounds from covers
6. Similar books and playlist
