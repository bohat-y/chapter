// You come to a gathering; in something that takes several days you take part.
import { dayOf, daysFrom, isLong, comingDay } from './calendar.js';

const GOING = { ask: 'Coming?', yes: 'I’m coming', you: 'You’re coming', short: 'Coming', are: 'coming' };
const TAKING_PART = {
  ask: 'Joining?',
  yes: 'Count me in',
  you: 'You’re taking part',
  short: 'Joining',
  are: 'taking part',
};
export const going = (topic) => (isLong(topic) ? TAKING_PART : GOING);
export function invitation(topic) {
  const day = dayOf(topic);
  if (isLong(topic)) return 'Are you taking part?';
  return `Are you coming ${daysFrom(day) > 1 ? `on ${comingDay(day)}` : comingDay(day).toLowerCase()}?`;
}
