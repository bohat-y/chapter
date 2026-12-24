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
// For a day still to come: "Today", "Tomorrow", "Thursday".
export const comingDay = (s) => ['Today', 'Tomorrow'][daysFrom(s)] ?? fmt(s, { weekday: 'long' });
// Some things take several days: the last of them, or else the only one.
export const lastOf = (t) => t.until || dayOf(t);
export const isLong = (t) => lastOf(t) !== dayOf(t);
// Days until it begins, 0 while it is on, and below 0 once it is over.
export const daysTo = (t) => Math.max(0, daysFrom(dayOf(t))) || Math.min(0, daysFrom(lastOf(t)));
// "Dec 28 – Jan 3"
export const stretch = (t) => {
  const from = dayOf(t), to = lastOf(t), short = { day: 'numeric', month: 'short' };
  // Over New Year it would name both years, which nobody says.
  if (from.slice(0, 4) !== to.slice(0, 4)) return `${fmt(from, short)} – ${fmt(to, short)}`;
  return new Intl.DateTimeFormat(undefined, short).formatRange(parseDay(from), parseDay(to));
};
// "day 3 of 7", today or on another of its days
const between = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 86400000);
export const dayCount = (t, s = localDay()) => `day ${1 + between(dayOf(t), s)} of ${1 + between(dayOf(t), lastOf(t))}`;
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
