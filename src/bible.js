// Bible references typed in plain text ("John 3:16", "1 Cor 13:4-7", "Ps 23 ASV") are
// recognised wherever people write, and shown with their text from bundled
// public-domain translations, served one book at a time from /bible/<version>/<id>.json.
export const VERSIONS = {
  web: { short: 'WEB', name: 'World English Bible', note: 'Modern English' },
  kjv: { short: 'KJV', name: 'King James Version', note: 'Traditional, 1611' },
  asv: { short: 'ASV', name: 'American Standard Version', note: 'Literal, 1901' },
  bbe: { short: 'BBE', name: 'Bible in Basic English', note: 'Simple words' },
};
// Names people may type after a reference: "John 3:16 KJV", "Ps 23 (BBE)".
const VERSION_ALIASES = { web: 'web', kjv: 'kjv', asv: 'asv', bbe: 'bbe' };
let preferred = 'web';
export const setPreferredVersion = (v) => {
  if (VERSIONS[v]) preferred = v;
};
export const versionName = (v) => VERSIONS[v]?.short || 'WEB';
export const preferredVersion = () => preferred;

// [id, name, chapters, ...aliases]. Aliases are lowercase without dots; numbered
// books also match "1st", "I" and "First" forms.
export const BOOKS = [
  ['gen', 'Genesis', 50, 'gen', 'ge', 'gn'],
  ['exo', 'Exodus', 40, 'exod', 'exo', 'ex'],
  ['lev', 'Leviticus', 27, 'lev', 'le', 'lv'],
  ['num', 'Numbers', 36, 'num', 'nu', 'nm', 'nb'],
  ['deu', 'Deuteronomy', 34, 'deut', 'deu', 'dt'],
  ['jos', 'Joshua', 24, 'josh', 'jos', 'jsh'],
  ['jdg', 'Judges', 21, 'judg', 'jdg', 'jg', 'jdgs'],
  ['rut', 'Ruth', 4, 'ruth', 'rth', 'ru'],
  ['1sa', '1 Samuel', 31, '1 sam', '1 sa', '1 sm'],
  ['2sa', '2 Samuel', 24, '2 sam', '2 sa', '2 sm'],
  ['1ki', '1 Kings', 22, '1 kgs', '1 ki', '1 kin'],
  ['2ki', '2 Kings', 25, '2 kgs', '2 ki', '2 kin'],
  ['1ch', '1 Chronicles', 29, '1 chron', '1 chr', '1 ch'],
  ['2ch', '2 Chronicles', 36, '2 chron', '2 chr', '2 ch'],
  ['ezr', 'Ezra', 10, 'ezr'],
  ['neh', 'Nehemiah', 13, 'neh', 'ne'],
  ['est', 'Esther', 10, 'esth', 'est', 'es'],
  ['job', 'Job', 42, 'jb'],
  ['psa', 'Psalms', 150, 'psalm', 'psa', 'pss', 'ps'],
  ['pro', 'Proverbs', 31, 'prov', 'pro', 'prv', 'pr'],
  ['ecc', 'Ecclesiastes', 12, 'eccl', 'ecc', 'ec', 'qoh'],
  ['sng', 'Song of Songs', 8, 'song of solomon', 'song', 'sos', 'canticles'],
  ['isa', 'Isaiah', 66, 'isa', 'is'],
  ['jer', 'Jeremiah', 52, 'jer', 'je'],
  ['lam', 'Lamentations', 5, 'lam', 'la'],
  ['ezk', 'Ezekiel', 48, 'ezek', 'eze', 'ezk'],
  ['dan', 'Daniel', 12, 'dan', 'da', 'dn'],
  ['hos', 'Hosea', 14, 'hos', 'ho'],
  ['jol', 'Joel', 3, 'jl'],
  ['amo', 'Amos', 9, 'am'],
  ['oba', 'Obadiah', 1, 'obad', 'ob'],
  ['jon', 'Jonah', 4, 'jnh', 'jon'],
  ['mic', 'Micah', 7, 'mic', 'mc'],
  ['nam', 'Nahum', 3, 'nah', 'na'],
  ['hab', 'Habakkuk', 3, 'hab', 'hb'],
  ['zep', 'Zephaniah', 3, 'zeph', 'zep', 'zp'],
  ['hag', 'Haggai', 2, 'hag', 'hg'],
  ['zec', 'Zechariah', 14, 'zech', 'zec', 'zc'],
  ['mal', 'Malachi', 4, 'mal', 'ml'],
  ['mat', 'Matthew', 28, 'matt', 'mat', 'mt'],
  ['mrk', 'Mark', 16, 'mrk', 'mk', 'mr'],
  ['luk', 'Luke', 24, 'luk', 'lk'],
  ['jhn', 'John', 21, 'jhn', 'jn'],
  ['act', 'Acts', 28, 'act', 'ac'],
  ['rom', 'Romans', 16, 'rom', 'ro', 'rm'],
  ['1co', '1 Corinthians', 16, '1 cor', '1 co'],
  ['2co', '2 Corinthians', 13, '2 cor', '2 co'],
  ['gal', 'Galatians', 6, 'gal', 'ga'],
  ['eph', 'Ephesians', 6, 'eph', 'ephes'],
  ['php', 'Philippians', 4, 'phil', 'php', 'pp'],
  ['col', 'Colossians', 4, 'col'],
  ['1th', '1 Thessalonians', 5, '1 thess', '1 thes', '1 th'],
  ['2th', '2 Thessalonians', 3, '2 thess', '2 thes', '2 th'],
  ['1ti', '1 Timothy', 6, '1 tim', '1 ti'],
  ['2ti', '2 Timothy', 4, '2 tim', '2 ti'],
  ['tit', 'Titus', 3, 'tit'],
  ['phm', 'Philemon', 1, 'philem', 'phm', 'phlm'],
  ['heb', 'Hebrews', 13, 'heb'],
  ['jas', 'James', 5, 'jas', 'jm'],
  ['1pe', '1 Peter', 5, '1 pet', '1 pe', '1 pt'],
  ['2pe', '2 Peter', 3, '2 pet', '2 pe', '2 pt'],
  ['1jn', '1 John', 5, '1 jn', '1 jhn'],
  ['2jn', '2 John', 1, '2 jn', '2 jhn'],
  ['3jn', '3 John', 1, '3 jn', '3 jhn'],
  ['jud', 'Jude', 1, 'jud'],
  ['rev', 'Revelation', 22, 'rev', 're', 'revelations'],
];
const byId = new Map(BOOKS.map(([id, name, chapters]) => [id, { id, name, chapters }]));
const aliases = new Map();
for (const [id, name, , ...rest] of BOOKS) {
  for (const a of [name.toLowerCase(), ...rest]) {
    const m = a.match(/^([123]) (.+)$/),
      forms = [a];
    if (m) {
      const n = +m[1],
        words = ['first', 'second', 'third'][n - 1],
        roman = 'i'.repeat(n);
      forms.push(
        `${n}${m[2]}`,
        `${n}st ${m[2]}`.replace('2st', '2nd').replace('3st', '3rd'),
        `${roman} ${m[2]}`,
        `${words} ${m[2]}`,
      );
    }
    for (const f of forms) aliases.set(f, id);
  }
}
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s*');
const pattern = new RegExp(
  `(?<![\\w])(${[...aliases.keys()]
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join(
      '|',
    )})\\.?\\s*(\\d{1,3})(?:\\s*:\\s*(\\d{1,3})(?:\\s*[-–—]\\s*(\\d{1,3})(?::(\\d{1,3}))?)?|\\s*[-–—]\\s*(\\d{1,3})(?!\\s*:))?(?![\\w:])(\\s*(\\()?\\s*(${Object.keys(VERSION_ALIASES).join('|')})\\b\\s*(\\))?)?`,
  'gi',
);

// Every reference in a piece of text, with where it sits. To keep ordinary prose
// ("I am 5", "my job 3 years ago") from turning into scripture, a book needs a
// capital letter unless the reference has a chapter:verse, and two-letter
// abbreviations always need both.
export function findReferences(text) {
  const found = [];
  for (const m of String(text || '').matchAll(pattern)) {
    const [whole, alias, ch, v1, v2, ch2, chEnd, versionPart = '', open, versionWord, close] = m,
      key = alias.toLowerCase().replace(/\s+/g, ' '),
      id = aliases.get(key);
    const versionOk = versionWord && ((open && close) || /^[A-Z]+$/.test(versionWord)),
      raw = versionWord && !versionOk ? whole.slice(0, whole.length - versionPart.length) : whole;
    if (!id) continue;
    const capital = /^[A-Z]/.test(alias.replace(/^([123](st|nd|rd)?|i{1,3}|first|second|third)\s+|^[123]/i, ''));
    if (!v1 && !capital) continue;
    // Two-letter abbreviations need a capital and a verse, except the unmistakable ones ("Ps 23", "Mt 5").
    if (
      key.replace(/^[123]\s*/, '').length <= 2 &&
      (!capital || (!v1 && !['ps', 'mt', 'mk', 'lk', 'jn'].includes(key)))
    )
      continue;
    const book = byId.get(id);
    let ref;
    if (book.chapters === 1 && !v1)
      ref = { book: id, chapter: 1, verse: +ch, endChapter: 1, endVerse: chEnd ? +chEnd : +ch };
    else if (v1)
      ref = ch2
        ? { book: id, chapter: +ch, verse: +v1, endChapter: +v2, endVerse: +ch2 }
        : { book: id, chapter: +ch, verse: +v1, endChapter: +ch, endVerse: v2 ? +v2 : +v1 };
    else ref = { book: id, chapter: +ch, verse: 0, endChapter: chEnd ? +chEnd : +ch, endVerse: 0 };
    if (
      ref.chapter < 1 ||
      ref.chapter > book.chapters ||
      ref.endChapter < ref.chapter ||
      ref.endChapter > book.chapters
    )
      continue;
    if (ref.endChapter === ref.chapter && ref.verse && ref.endVerse < ref.verse) continue;
    if (versionOk) ref.version = VERSION_ALIASES[versionWord.toLowerCase()];
    found.push({ ...ref, index: m.index, length: raw.length, text: raw, label: label(ref) });
  }
  return found;
}
export function label(r) {
  const name = byId.get(r.book).name,
    single = byId.get(r.book).chapters === 1;
  if (!r.verse) return r.endChapter > r.chapter ? `${name} ${r.chapter}–${r.endChapter}` : `${name} ${r.chapter}`;
  const start = single ? `${r.verse}` : `${r.chapter}:${r.verse}`;
  if (r.endChapter > r.chapter) return `${name} ${start}–${r.endChapter}:${r.endVerse}`;
  return `${name} ${start}${r.endVerse > r.verse ? `–${r.endVerse}` : ''}`;
}
export const refKey = (r) => `${r.book}.${r.chapter}.${r.verse}.${r.endChapter}.${r.endVerse}.${r.version || ''}`;
export const parseKey = (key) => {
  const [book, chapter, verse, endChapter, endVerse, version] = key.split('.');
  return {
    book,
    chapter: +chapter,
    verse: +verse,
    endChapter: +endChapter,
    endVerse: +endVerse,
    version: version || undefined,
  };
};

const cache = new Map();
const loadBook = (id, version) => {
  const k = `${version}/${id}`;
  if (!cache.has(k))
    cache.set(
      k,
      fetch(`/bible/${k}.json`)
        .then((r) => {
          if (!r.ok) throw new Error('Passage unavailable.');
          return r.json();
        })
        .catch((e) => {
          cache.delete(k);
          throw e;
        }),
    );
  return cache.get(k);
};
// The version a reference shows in: the one typed after it, else the reader's choice.
export const versionOf = (r) => r.version || preferred;
// The verses of a reference as [{chapter, verse, text}]; whole chapters when no verse was given.
export async function passage(r, version = versionOf(r)) {
  const book = await loadBook(r.book, version),
    out = [];
  for (let c = r.chapter; c <= r.endChapter; c++) {
    const verses = book.chapters[c - 1] || [],
      from = c === r.chapter && r.verse ? r.verse : 1,
      to = c === r.endChapter && r.endVerse ? r.endVerse : verses.length;
    for (let v = from; v <= Math.min(to, verses.length); v++)
      if (verses[v - 1]) out.push({ chapter: c, verse: v, text: verses[v - 1] });
  }
  return out;
}
