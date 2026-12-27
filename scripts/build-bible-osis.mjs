// Converts a public-domain OSIS Bible (milestone verses) into one small file per book.
// curl -L -o eng-kjv.osis.xml https://raw.githubusercontent.com/seven1m/open-bibles/master/eng-kjv.osis.xml
// node scripts/build-bible-osis.mjs path/to/eng-kjv.osis.xml kjv "King James Version"   → public/bible/kjv/
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { BOOKS } from '../src/bible.js';

const OSIS =
  'Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev'.split(
    ' ',
  );
const [source, id, title] = process.argv.slice(2);
if (!source || !/^[a-z]{2,6}$/.test(id || '') || !title)
  throw new Error('Usage: node scripts/build-bible-osis.mjs file.osis.xml <id> "<Title>"');
const xml = readFileSync(source, 'utf8'),
  out = `public/bible/${id}`,
  index = new Map(OSIS.map((o, i) => [o, i]));
const books = BOOKS.map(([, name, chapters]) => ({ name, chapters: Array.from({ length: chapters }, () => []) }));
// Plain text only: drop markup (supplied words keep their text), entities decoded, whitespace collapsed.
const clean = (s) =>
  s
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, '’')
    .replace(/\s+/g, ' ')
    .trim();
let verses = 0;
for (const m of xml.matchAll(/<verse osisID="([^".]+)\.(\d+)\.(\d+)" sID="([^"]+)"[^>]*\/>/g)) {
  const [, book, ch, v, sid] = m,
    b = index.get(book);
  if (b === undefined) continue; // Apocrypha and other books outside the 66 aren't bundled.
  const end = xml.indexOf(`<verse eID="${sid}"`, m.index);
  if (end < 0) throw new Error(`Unclosed verse ${book} ${ch}:${v}`);
  const chapter = books[b].chapters[+ch - 1];
  if (!chapter) throw new Error(`Unexpected chapter ${book} ${ch}`);
  chapter[+v - 1] = clean(xml.slice(m.index + m[0].length, end));
  verses++;
}
mkdirSync(out, { recursive: true });
let gaps = 0;
books.forEach((book, i) => {
  for (const ch of book.chapters)
    for (let k = 0; k < ch.length; k++)
      if (ch[k] === undefined) {
        ch[k] = '';
        gaps++;
      }
  writeFileSync(`${out}/${BOOKS[i][0]}.json`, JSON.stringify(book));
});
writeFileSync(
  `${out}/README.txt`,
  `${title}. Public Domain.\nSource: ${source.split('/').pop()} from github.com/seven1m/open-bibles, converted by scripts/build-bible-osis.mjs.\n`,
);
console.log(`${verses} verses in 66 books → ${out} (${gaps} numbering gaps left blank)`);
