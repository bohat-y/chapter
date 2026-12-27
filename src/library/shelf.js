// Turns gatherings into books: one book for each month, one chapter for each gathering.
// A gathering planned for later this month waits at the end of the month's book; anything
// planned for another month has no book yet.
import { dayOf, localDay, fmt } from '../calendar.js';

export const written = (topic) => {
  const live = topic.notes.filter((n) => !n.deleted);
  const questions = live.filter((n) => n.kind === 'question').length;
  return { questions, notes: live.length - questions };
};
const several = (n, one, many) => n && `${n} ${n === 1 ? one : many}`;
export const inside = (topic) => {
  const { questions, notes } = written(topic);
  return [several(questions, 'question', 'questions'), several(notes, 'note', 'notes')].filter(Boolean).join(', ');
};

const ROOM = 500; // how thick a year of books may be together, or they would not fit on a phone
export function booksOf(topics, today = localDay()) {
  const month = today.slice(0, 7),
    books = new Map();
  for (const topic of [...topics].sort((a, b) => dayOf(a).localeCompare(dayOf(b)) || a.createdAt - b.createdAt)) {
    const day = dayOf(topic),
      key = day.slice(0, 7);
    if (key > month) continue;
    if (!books.has(key))
      books.set(key, {
        key,
        year: +key.slice(0, 4),
        month: +key.slice(5) - 1,
        name: fmt(`${key}-01`, { month: 'long' }),
        now: key === month,
        chapters: 0,
        thick: 31,
        list: [],
      });
    const book = books.get(key),
      ahead = day > today,
      last = topic.until || day,
      { questions, notes } = written(topic);
    if (!ahead) book.chapters++;
    book.thick = Math.min(54, book.thick + (questions + notes) * 0.4);
    book.list.push({
      id: topic.id,
      number: ahead ? 0 : book.chapters,
      title: topic.title,
      day,
      today: day <= today && today <= last,
      ahead,
      said: ahead ? ['Coming up', topic.place].filter(Boolean).join(', ') : inside(topic),
    });
  }
  const all = [...books.values()];
  for (const year of new Set(all.map((b) => b.year))) {
    const shelf = all.filter((b) => b.year === year),
      total = shelf.reduce((sum, b) => sum + b.thick, 0);
    if (total > ROOM) for (const b of shelf) b.thick *= ROOM / total;
  }
  // The newest book lies open. Its latest chapter is the one the quill writes, if the month is not over.
  const open = all.at(-1);
  if (open?.now) open.pen = open.list.findLast((c) => !c.ahead)?.id;
  return all;
}
export const chaptersOf = (book) => several(book.chapters, 'chapter', 'chapters') || 'Nothing yet';
