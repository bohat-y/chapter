// Settings → Help & feedback. One small database for the live site and staging (migrations/).
// How much fits in it is decided there, so that nothing here can get past it.
import { CommandError } from '../shared/state.js';
import { json, readCommand, failure } from './protocol.js';
import { record } from './stats.js';

const BODY = 2000;
const plain = (value) =>
  typeof value === 'string'
    ? value
        .replace(/\r\n?/g, '\n')
        .replace(/[^\P{Cc}\n\t]/gu, '')
        .trim()
    : '';
const no = (message, status) => {
  throw new CommandError(message, status);
};

export function ideaFrom(data) {
  const body = plain(data?.body),
    email = plain(data?.email);
  if (!body) no('Write something first.');
  if (body.length > BODY) no(`That is a little long. Please keep it under ${BODY.toLocaleString('en')} characters.`);
  if (email && !(email.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
    no('That email address doesn’t look right.');
  return {
    kind: data.kind === 'problem' ? 'problem' : 'idea',
    device: data.device === 'phone' ? 'phone' : 'computer',
    version: /^\d+\.\d+\.\d+$/.test(data.version) && data.version.length <= 20 ? data.version : '?',
    revision: /^[0-9a-f]{7,12}$/.test(data.revision) ? data.revision : '',
    body,
    email,
  };
}

// All of it is written, or nothing.
export async function keepIdea(db, site, { kind, device, version, revision, body, email }) {
  const writes = [
    db.prepare('INSERT INTO builds (version, revision) VALUES (?1, ?2) ON CONFLICT DO NOTHING').bind(version, revision),
    db
      .prepare(
        `INSERT INTO ideas (site_id, build_id, kind, device, body)
      VALUES ((SELECT id FROM sites WHERE name = ?1), (SELECT id FROM builds WHERE version = ?2 AND revision = ?3), ?4, ?5, ?6)`,
      )
      .bind(site, version, revision, kind, device, body),
  ];
  if (email)
    writes.push(db.prepare('INSERT INTO addresses (idea_id, email) VALUES (last_insert_rowid(), ?1)').bind(email));
  try {
    await db.batch(writes);
  } catch (error) {
    const why = String(error?.message ?? error);
    if (/enough ideas for today|no room for more ideas/.test(why))
      no('So many ideas came in that there is no room right now. Please try again tomorrow.', 507);
    throw error;
  }
}

export async function handleIdea(request, env) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  const from = request.headers.get('Origin');
  if (from && from !== new URL(request.url).origin) return json({ error: 'Please send it from Chapter itself.' }, 403);
  if (!env.IDEAS) return json({ error: 'Ideas can’t be sent from this copy of Chapter.' }, 503);
  let detail = '';
  try {
    const limit = await env.IDEA_LIMIT?.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
    if (limit && !limit.success) no('That was quick. Please wait a minute and send it again.', 429);
    const idea = ideaFrom(await readCommand(request));
    detail = idea.kind;
    await keepIdea(env.IDEAS, env.SITE, idea);
    record(env, 'idea', { detail });
    return json({ ok: true });
  } catch (error) {
    if (!(error instanceof CommandError)) console.error('idea not kept', String(error?.message ?? error)); // never what was written
    const failed =
      error instanceof CommandError
        ? failure(error)
        : { error: 'It couldn’t be sent just now. Please try again in a moment.', status: 503 };
    record(env, 'refused', { detail: failed.error, status: failed.status });
    return json({ error: failed.error }, failed.status);
  }
}
