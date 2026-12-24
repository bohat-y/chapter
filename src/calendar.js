// Calendar days are local: a gathering on Thursday is Thursday wherever you are.
export const localDay = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dayOf = (t) => t.date || localDay(new Date(t.createdAt));
export const parseDay = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const fmt = (s, opts) => new Intl.DateTimeFormat(undefined, opts).format(parseDay(s));
export const daysFrom = (s) => Math.round((parseDay(s) - parseDay(localDay())) / 86400000);
export const relativeDay = (s) => {
  const diff = daysFrom(s);
  return diff === 0
    ? 'Today'
    : diff === 1
      ? 'Tomorrow'
      : diff === -1
        ? 'Yesterday'
        : fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
};
// The same inside a sentence: "today", but never "thu 19 nov".
export const relativeWord = (s) => (Math.abs(daysFrom(s)) < 2 ? relativeDay(s).toLowerCase() : relativeDay(s));
// "Thu 19 Nov · in 6 days", "Today", "Tue 3 Nov".
export const whenLabel = (s) => {
  const diff = daysFrom(s);
  return diff > 1 && diff < 21
    ? `${fmt(s, { weekday: 'short', day: 'numeric', month: 'short' })} · in ${diff} days`
    : relativeDay(s);
};
export const clockLabel = (hhmm) => {
  if (!hhmm) return '';
  const [h, m] = hhmm.split(':').map(Number);
  return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(
    new Date(2000, 0, 1, h, m),
  );
};
export const time = (t) =>
  new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(t);
