import { dayOf, lastOf, isLong, parseDay } from './calendar.js';

const pad = (n) => String(n).padStart(2, '0');
const escape = (s) =>
  String(s)
    .replace(/([,;\\])/g, '\\$1')
    .replace(/\r?\n/g, '\\n');
// Floating local time: a 7 pm gathering is at 7 pm on the wall clock where people meet.
const local = (d) =>
  `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
const utc = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, '');

// RFC 5545 caps a line at 75 bytes; longer ones continue after CRLF + space.
function fold(line) {
  const encoder = new TextEncoder();
  const lines = [];
  let current = '';
  for (const char of line) {
    if (encoder.encode(current + char).length > 74) {
      lines.push(current);
      current = '';
    }
    current += char;
  }
  return [...lines, current].join('\r\n ');
}

// A calendar event for one gathering, with a reminder an hour before.
export function gatheringIcs(topic, circleName, now = new Date()) {
  const [y, m, d] = dayOf(topic).split('-').map(Number);
  const [hh, mm] = (topic.time || '19:00').split(':').map(Number);
  const start = new Date(y, m - 1, d, hh, mm);
  const end = new Date(start.getTime() + 90 * 60000);
  const days = Math.round((parseDay(lastOf(topic)) - parseDay(dayOf(topic))) / 86400000) + 1;
  const about = [topic.reading && `Before you come: ${topic.reading}`, 'A Chapter gathering.']
    .filter(Boolean)
    .join('\n');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Chapter//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${topic.id}@chapter`,
    `DTSTAMP:${utc(now)}`,
    // Without a time it is simply that day.
    ...(topic.time
      ? [`DTSTART:${local(start)}`, `DTEND:${local(end)}`]
      : [`DTSTART;VALUE=DATE:${local(start).slice(0, 8)}`]),
    // Several days: at that hour on each of them, or all of them whole (the end is the day after).
    ...(!isLong(topic)
      ? []
      : topic.time
        ? [`RRULE:FREQ=DAILY;COUNT=${days}`]
        : [`DTEND;VALUE=DATE:${local(new Date(y, m - 1, d + days)).slice(0, 8)}`]),
    `SUMMARY:${escape(`${circleName}: ${topic.title}`)}`,
    ...(topic.place ? [`LOCATION:${escape(topic.place)}`] : []),
    `DESCRIPTION:${escape(about)}`,
    ...(topic.time
      ? [
          'BEGIN:VALARM',
          'TRIGGER:-PT1H',
          'ACTION:DISPLAY',
          `DESCRIPTION:${escape(`${topic.title} starts in 1 hour`)}`,
          'END:VALARM',
        ]
      : []),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n');
}

export function download(name, type, text) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const slug = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '') || 'gathering';
