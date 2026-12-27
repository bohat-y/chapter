// What happened, never what was said: no names, no words, no invitation links.
// It goes to the Worker's logs (seven days, for charts and searches in the dashboard) and
// to Analytics Engine (three months, for `pnpm stats`).
export function record(
  env,
  event,
  {
    detail = '',
    group = '',
    person = '',
    amount = 0,
    ms = 0,
    people = 0,
    status = 200,
    photos = 0,
    groups = 0,
    log = true,
  } = {},
) {
  if (log)
    console.log({
      event: 'chapter.' + event,
      detail,
      group,
      person,
      amount,
      ms,
      people,
      status,
      ...(groups && { photos, groups }),
    });
  try {
    env.STATS?.writeDataPoint({
      indexes: [event],
      blobs: [event, detail, group, person, String(status)],
      doubles: [amount, ms, people, photos, groups],
    });
  } catch {} // counting must never get in the way
}
// Enough to tell how many people took part on a day, but not to follow anyone to the next.
export async function codeFor(id, now = Date.now()) {
  const hash = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(new Date(now).toISOString().slice(0, 10) + id),
  );
  return Array.from(new Uint8Array(hash).slice(0, 5), (b) => b.toString(16).padStart(2, '0')).join('');
}
// Which kind of note, gathering or answer it was.
export function detailOf(command) {
  if (command.type === 'add-note')
    return ['question', 'sketch', 'reference', 'image', 'prayer'].includes(command.kind) ? command.kind : 'thought';
  if (command.type === 'create-topic') return command.until ? 'several days' : command.weeks > 1 ? 'weekly' : 'one day';
  if (command.type === 'attend') return command.answer ?? 'no answer';
  if (command.type === 'reaction') return command.reaction;
  return '';
}
