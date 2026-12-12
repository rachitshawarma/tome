import type { Book, ShelfStatus } from "./types";

type Seed = [title: string, author: string, year: number | undefined, pages: number | undefined, subjects: string[], status?: ShelfStatus];

// A mix chosen to exercise the shelf: very thin and very thick books, a long
// title, an ancient date and one book with no page count.
const SEEDS: Seed[] = [
  ["The Odyssey", "Homer", -700, 541, ["epic poetry", "greek myth"]],
  ["Le Morte d'Arthur", "Thomas Malory", 1485, 960, ["arthurian legend", "knights"]],
  ["Paradise Lost", "John Milton", 1667, 453, ["poetry", "bible"]],
  ["Robinson Crusoe", "Daniel Defoe", 1719, 320, ["castaways", "adventure"]],
  ["The Life and Opinions of Tristram Shandy, Gentleman", "Laurence Sterne", 1759, 656, ["humorous fiction"]],
  ["Pride and Prejudice", "Jane Austen", 1813, 432, ["courtship", "england"]],
  ["Frankenstein; or, The Modern Prometheus", "Mary Shelley", 1818, 280, ["gothic fiction", "science fiction"]],
  ["The Diary of Samuel Pepys", "Samuel Pepys", 1825, undefined, ["diaries", "london"]],
  ["The Count of Monte Cristo", "Alexandre Dumas", 1844, 1276, ["revenge", "adventure"]],
  ["Jane Eyre", "Charlotte Brontë", 1847, 507, ["governesses", "england"]],
  ["Wuthering Heights", "Emily Brontë", 1847, 416, ["love stories", "yorkshire"]],
  ["Moby-Dick; or, The Whale", "Herman Melville", 1851, 635, ["whaling", "sea stories"]],
  ["Walden", "Henry David Thoreau", 1854, 352, ["nature", "solitude"]],
  ["Leaves of Grass", "Walt Whitman", 1855, 145, ["poetry", "america"]],
  ["Alice's Adventures in Wonderland", "Lewis Carroll", 1865, 96, ["fantasy", "children"]],
  ["Crime and Punishment", "Fyodor Dostoevsky", 1866, 545, ["crime", "st. petersburg"]],
  ["Little Women", "Louisa May Alcott", 1868, 759, ["sisters", "new england"]],
  ["Middlemarch", "George Eliot", 1871, 880, ["provincial life", "england"]],
  ["Anna Karenina", "Leo Tolstoy", 1878, 864, ["russia", "marriage"]],
  ["The Picture of Dorian Gray", "Oscar Wilde", 1890, 254, ["aesthetics", "london"]],
  ["The Adventures of Sherlock Holmes", "Arthur Conan Doyle", 1892, 307, ["detective", "london"]],
  ["The Time Machine", "H. G. Wells", 1895, 118, ["science fiction", "time travel"]],
  ["Dracula", "Bram Stoker", 1897, 418, ["horror", "vampires"]],
  ["Heart of Darkness", "Joseph Conrad", 1899, 96, ["colonialism", "congo"]],
  ["The Secret Agent", "Joseph Conrad", 1907, 249, ["spy stories", "anarchism"]],
  ["The Metamorphosis", "Franz Kafka", 1915, 70, ["alienation"]],
  ["The Great Gatsby", "F. Scott Fitzgerald", 1925, 180, ["jazz age", "new york"]],
  ["Mrs Dalloway", "Virginia Woolf", 1925, 194, ["london", "modernism"]],
  ["Bleak House", "Charles Dickens", 1853, 1017, ["chancery", "london"], "toread"],
  ["The Brothers Karamazov", "Fyodor Dostoevsky", 1880, 796, ["faith", "family"], "toread"],
];

export function makeSampleBooks(copies = 1): Book[] {
  const now = Date.now();
  const books: Book[] = [];
  for (let c = 0; c < copies; c++) {
    SEEDS.forEach(([title, author, year, pageCount, subjects, status = "read"], i) => {
      books.push({
        id: crypto.randomUUID(),
        title: c === 0 ? title : `${title} (${c + 1})`,
        author,
        year,
        pageCount,
        subjects,
        status: c === 0 ? status : "read",
        createdAt: now + c * SEEDS.length + i,
        sample: true,
      });
    });
  }
  return books;
}
