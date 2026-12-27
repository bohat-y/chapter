// Splits a public-domain getbible.net v2 translation into one small file per book for the app.
// curl -L -o asv.json https://api.getbible.net/v2/asv.json
// node scripts/build-bible.mjs path/to/asv.json        → public/bible/asv/
// Supported: web, asv, wb (Webster 1833 → wbt), basicenglish (→ bbe), ylt.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { BOOKS } from '../src/bible.js';

const IDS = { web: 'web', asv: 'asv', wb: 'wbt', basicenglish: 'bbe', ylt: 'ylt' };
const [source, outArg] = process.argv.slice(2);
if (!source) throw new Error('Usage: node scripts/build-bible.mjs path/to/translation.json [outDir]');
const data = JSON.parse(readFileSync(source, 'utf8')),
  id = IDS[data.abbreviation],
  out = outArg || `public/bible/${id}`;
if (!id || !/^public domain$/i.test(data.distribution_license || ''))
  throw new Error('Expected one of the supported public-domain translations.');
if (!Array.isArray(data.books) || data.books.length !== 66) throw new Error('Expected 66 books.');
mkdirSync(out, { recursive: true });
// Plain text only: no markup, footnote marks or stray whitespace.
const clean = (s) =>
  String(s)
    .replace(/<[^>]*>/g, '')
    .replace(/[[\]]/g, '')
    .replace(/[¶ ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
let verses = 0,
  gaps = 0;
data.books.forEach((book, i) => {
  const [bookId, name, chapterCount] = BOOKS[i];
  if (book.nr !== i + 1 || book.chapters.length !== chapterCount) throw new Error(`Unexpected shape for ${name}.`);
  const chapters = book.chapters.map((ch) => {
    const list = [];
    for (const v of ch.verses) {
      if (!Number.isInteger(v.verse) || v.verse < 1 || v.verse > 200)
        throw new Error(`Bad verse in ${name} ${ch.chapter}.`);
      list[v.verse - 1] = clean(v.text);
      verses++;
    }
    for (let k = 0; k < list.length; k++)
      if (list[k] === undefined) {
        list[k] = '';
        gaps++;
      }
    return list;
  });
  writeFileSync(`${out}/${bookId}.json`, JSON.stringify({ name, chapters }));
});
writeFileSync(
  `${out}/README.txt`,
  `${data.translation}. Public Domain.\nSource: getbible.net v2 (${data.distribution_version_date || 'undated'}), converted by scripts/build-bible.mjs.\n`,
);
console.log(`${verses} verses in 66 books → ${out} (${gaps} numbering gaps left blank)`);
