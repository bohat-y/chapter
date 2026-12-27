import assert from 'node:assert/strict';
import test from 'node:test';
import { comingDay, dayCount, dayOf, daysTo, isLong, lastOf, localDay, relativeWord } from '../../src/calendar.js';
import { gatheringIcs, slug } from '../../src/ics.js';

const inDays = (n) => {
  const now = new Date();
  return localDay(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
};

test('days are said the way people say them', () => {
  assert.deepEqual([-1, 0, 1].map(inDays).map(relativeWord), ['yesterday', 'today', 'tomorrow']);
  assert.deepEqual([0, 1].map(inDays).map(comingDay), ['Today', 'Tomorrow']);
  assert.equal(dayOf({ createdAt: new Date(2026, 10, 12, 23, 30).getTime() }), '2026-11-12', 'an old one has no date');
});

test('something that takes several days is on until its last one', () => {
  const week = { date: inDays(-2), until: inDays(4) };
  assert.deepEqual([isLong(week), lastOf(week), daysTo(week)], [true, inDays(4), 0]);
  assert.equal(dayCount(week), 'day 3 of 7');
  assert.equal(daysTo({ date: inDays(3), until: inDays(5) }), 3);
  assert.equal(daysTo({ date: inDays(-5), until: inDays(-3) }), -3);
  assert.equal(isLong({ date: inDays(0) }), false);
});

test('a gathering goes into any calendar', () => {
  const bbq = { id: 'bbq', title: 'BBQ; bring chairs', date: '2026-12-31', time: '19:30', place: 'Here, there\nthere' };
  const lines = (topic) => gatheringIcs(topic, 'Friends', new Date('2026-12-01T10:00:00Z')).split('\r\n');
  const has = (topic, ...wanted) => {
    for (const line of wanted) assert.ok(lines(topic).includes(line), `${line}\n\n${lines(topic).join('\n')}`);
  };
  has(bbq, 'BEGIN:VCALENDAR', 'UID:bbq@chapter', 'DTSTAMP:20261201T100000Z', 'END:VCALENDAR');
  has(bbq, 'DTSTART:20261231T193000', 'DTEND:20261231T210000', 'TRIGGER:-PT1H');
  has(bbq, 'SUMMARY:Friends: BBQ\\; bring chairs', 'LOCATION:Here\\, there\\nthere');
  has({ ...bbq, until: '2027-01-02' }, 'RRULE:FREQ=DAILY;COUNT=3');
  const whole = { ...bbq, time: '' };
  has(whole, 'DTSTART;VALUE=DATE:20261231');
  assert.ok(!lines(whole).some((l) => /ALARM|DTEND/.test(l)), 'a day without a time rings no bell');
  has({ ...whole, until: '2027-01-02' }, 'DTSTART;VALUE=DATE:20261231', 'DTEND;VALUE=DATE:20270103');
});

test('its lines are never longer than calendars allow', () => {
  const ics = gatheringIcs({ id: 'a', title: 'Ä🙂 '.repeat(60), date: '2026-12-31' }, 'Friends');
  for (const line of ics.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.ok(ics.replaceAll('\r\n ', '').includes('Ä🙂 '.repeat(59)), 'and nothing is lost');
});

test('files get a name that fits anywhere', () => {
  assert.equal(slug('  Romans 12: Love & peace!  '), 'romans-12-love-peace');
  assert.equal(slug('Živé slovo'), 'živé-slovo');
  assert.equal(slug('!?'), 'gathering');
});
