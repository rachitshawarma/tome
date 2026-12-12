import type { Book, LetterCase, SpineFont, SpineStyle } from "../types";
import { hashString, luminance, readableOn } from "../color";

/** Muted bookcloth colours. Books are allowed colour; the rest of the site is not. */
const CLOTH = [
  "#2E4A3F", "#6B2B2B", "#1F3A5F", "#C9A66B", "#3D3B4F", "#8A5A44",
  "#D8CFC0", "#4A5D3A", "#7A3E5D", "#B4553C", "#22303C", "#E3D5B8",
  "#5C6E7E", "#2B2826", "#A8442E", "#3F5E5A",
];
/** Foil-like lettering colours, tried before falling back to paper or ink. */
const FOIL_ON_DARK = "#E6D3A3";
const INK_ON_LIGHT = "#2A2520";

interface Rule {
  match: string[];
  font: SpineFont | ((year?: number) => SpineFont);
  letterCase?: LetterCase;
  weight?: 400 | 700;
}

/** First rule whose keywords appear in the book's subjects wins. */
const SUBJECT_RULES: Rule[] = [
  { match: ["horror", "gothic", "vampire", "ghost", "supernatural"], font: "UnifrakturMaguntia", letterCase: "title" },
  { match: ["fantasy", "myth", "legend", "arthurian", "epic", "fairy tale"], font: "Cinzel", letterCase: "upper", weight: 700 },
  { match: ["science fiction", "dystopia", "space", "time travel"], font: (y) => (y && y < 1960 ? "Josefin Sans" : "Oswald"), letterCase: "upper", weight: 700 },
  { match: ["spy", "thriller", "suspense", "espionage"], font: "Bebas Neue", letterCase: "upper" },
  { match: ["detective", "mystery", "crime", "noir", "murder"], font: (y) => (y && y < 1940 ? "Playfair Display" : "Special Elite"), letterCase: "title", weight: 700 },
  { match: ["diaries", "diary", "letters", "correspondence", "memoir", "journal"], font: "Caveat", letterCase: "title", weight: 700 },
  { match: ["poetry", "poems", "verse", "sonnets"], font: "Cormorant Garamond", letterCase: "upper", weight: 700 },
  { match: ["journalism", "reportage", "war"], font: "Special Elite", letterCase: "title" },
  { match: ["romance", "love stories", "courtship"], font: "Playfair Display", letterCase: "title" },
  { match: ["business", "psychology", "economics", "self-help", "technology", "popular science"], font: "Montserrat", letterCase: "upper", weight: 700 },
];

function fontByYear(year?: number): { font: SpineFont; letterCase: LetterCase; weight: 400 | 700 } {
  if (year === undefined) return { font: "EB Garamond", letterCase: "title", weight: 700 };
  if (year < 1700) return { font: "IM Fell English", letterCase: "title", weight: 400 };
  if (year < 1800) return { font: "Libre Caslon Text", letterCase: "title", weight: 400 };
  if (year < 1870) return { font: "Old Standard TT", letterCase: "title", weight: 700 };
  if (year < 1915) return { font: "EB Garamond", letterCase: "upper", weight: 700 };
  if (year < 1945) return { font: "Josefin Sans", letterCase: "upper", weight: 700 };
  if (year < 1980) return { font: "Abril Fatface", letterCase: "title", weight: 400 };
  return { font: "Cormorant Garamond", letterCase: "upper", weight: 700 };
}

/** Where a spine's art strip is taken from by default: the cover's left edge, as on a real book. */
export const DEFAULT_ART_POSITION = 0.03;

/** Lettering for a background: foil on dark cloth, ink on light, always readable. */
export function textFor(background: string): string {
  return readableOn(background, luminance(background) < 0.3 ? FOIL_ON_DARK : INK_ON_LIGHT);
}

export const CLOTH_COLOURS = CLOTH;
export const FOIL = FOIL_ON_DARK;
export const INK_LETTERING = INK_ON_LIGHT;

type StyleSource = Pick<Book, "title" | "author" | "year" | "subjects" | "coverColor" | "coverEdgeColor" | "coverImageId" | "coverPhotoId">;

export function defaultSpineStyle(book: StyleSource): SpineStyle {
  const subjects = (book.subjects ?? []).join(" | ").toLowerCase();
  let chosen = fontByYear(book.year);

  for (const rule of SUBJECT_RULES) {
    if (rule.match.some((k) => subjects.includes(k))) {
      chosen = {
        font: typeof rule.font === "function" ? rule.font(book.year) : rule.font,
        letterCase: rule.letterCase ?? "title",
        weight: rule.weight ?? 400,
      };
      break;
    }
  }

  // A spine continues its cover: a strip of the cover's art, softened towards the colour
  // of that edge. Without a cover, a cloth binding.
  const hasCover = !!(book.coverPhotoId || book.coverImageId);
  const background = book.coverEdgeColor ?? book.coverColor ?? CLOTH[hashString(book.title + "|" + book.author) % CLOTH.length];

  return {
    ...chosen,
    background,
    textColor: textFor(background),
    art: hasCover ? "cover" : "plain",
    artPosition: DEFAULT_ART_POSITION,
  };
}

export function resolveSpineStyle(book: Book): SpineStyle {
  if (!book.spineStyle) return defaultSpineStyle(book);
  const style = { art: "plain" as const, artPosition: DEFAULT_ART_POSITION, ...book.spineStyle };
  // Art needs a cover to come from.
  if (style.art === "cover" && !(book.coverPhotoId || book.coverImageId)) style.art = "plain";
  return style;
}

export function applyCase(text: string, letterCase: LetterCase): string {
  if (letterCase === "upper") return text.toUpperCase();
  if (letterCase === "lower") return text.toLowerCase();
  return text;
}
