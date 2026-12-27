// Highlights in a note: { start, end, color } in its plain text, and the words that were there.
export function mark(list, start, end, color) {
  const rest = (list ?? []).filter((h) => h.end <= start || h.start >= end);
  return color ? [...rest, { start, end, color }] : rest;
}
// Keep marks on the same words while the text around them changes.
export function shiftMarks(list, before, after) {
  if (!list.length) return list;
  const min = Math.min(before.length, after.length);
  let head = 0;
  while (head < min && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < min - head && before.at(-1 - tail) === after.at(-1 - tail)) tail++;
  const end = before.length - tail;
  const by = after.length - before.length;
  return list.flatMap((h) =>
    h.end <= head ? h : h.start >= end ? { ...h, start: h.start + by, end: h.end + by } : [],
  );
}
// A note can also change where you don't see it: on your other device, or by whoever wrote it. So a
// highlight goes where its words went, and when they are gone it is too.
export function follow(list, text) {
  const kept = [];
  for (const h of list) {
    const words = h.words ?? text.slice(h.start, h.end);
    if (!words) continue;
    let start = text.slice(h.start, h.end) === words ? h.start : -1;
    // The nearest, if they are there more than once.
    if (start < 0)
      for (let i = text.indexOf(words); i >= 0; i = text.indexOf(words, i + 1))
        if (start < 0 || Math.abs(i - h.start) < Math.abs(start - h.start)) start = i;
    const end = start + words.length;
    if (start < 0 || kept.some((k) => k.start < end && k.end > start)) continue;
    kept.push(h.words && h.start === start ? h : { ...h, start, end, words });
  }
  return kept.length === list.length && kept.every((h, i) => h === list[i]) ? list : kept;
}
