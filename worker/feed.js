// Feed URLs contain an opaque object ID and a revocable bearer credential.
// Entry IDs and contents never contain the private group invitation or edit credentials.
const xml = (value) =>
  String(value ?? '')
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(
      /[&<>"']/g,
      (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch],
    );

export function atomFeed(state, url) {
  const feedId = url.origin + url.pathname;
  const names = new Map([...(state.past ?? []), ...state.members].map((m) => [m.id, m.name]));
  const entries = [];
  function add(id, created, updated, title, body, author) {
    entries.push({
      id: feedId + '#' + id,
      created,
      updated,
      title,
      body,
      author: names.get(author) || state.name,
    });
  }
  for (const t of state.topics) {
    if (t.deleted) continue;
    add(
      'gathering-' + t.id,
      t.createdAt,
      t.createdAt,
      t.title,
      [t.until ? `${t.date} – ${t.until}` : t.date, t.time, t.place, t.reading].filter(Boolean).join(' · '),
    );
    for (const n of t.notes) {
      if (n.deleted) continue;
      const title =
        n.kind === 'question'
          ? 'Question'
          : n.kind === 'image'
            ? 'Photo'
            : n.kind === 'sketch'
              ? 'Sketch'
              : 'Note';
      add(
        'note-' + n.id,
        n.createdAt,
        n.editedAt || n.createdAt,
        title + ' · ' + t.title,
        [n.reference, n.body].filter(Boolean).join(' — ') || title,
        n.authorId,
      );
      for (const r of n.replies)
        add('reply-' + r.id, r.createdAt, r.createdAt, 'Reply · ' + t.title, r.body, r.authorId);
    }
  }
  entries.sort((a, b) => b.created - a.created || a.id.localeCompare(b.id));
  const instant = (ms) => new Date(ms).toISOString();
  const recent = entries.slice(0, 100);
  const updated = Math.max(state.updatedAt || state.createdAt, ...recent.map((e) => e.updated));
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<feed xmlns="http://www.w3.org/2005/Atom">' +
    '<id>' +
    xml(feedId) +
    '</id><title>' +
    xml(state.name) +
    '</title><updated>' +
    instant(updated) +
    '</updated>' +
    '<author><name>' +
    xml(state.name) +
    '</name></author><link rel="self" href="' +
    xml(url.href) +
    '"/>' +
    recent
      .map(
        (e) =>
          '<entry><id>' +
          xml(e.id) +
          '</id><title>' +
          xml(e.title) +
          '</title>' +
          '<author><name>' +
          xml(e.author) +
          '</name></author><published>' +
          instant(e.created) +
          '</published>' +
          '<updated>' +
          instant(e.updated) +
          '</updated><content type="text">' +
          xml(e.body) +
          '</content></entry>',
      )
      .join('') +
    '</feed>'
  );
}

export async function tokenDigest(token) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const feedPath = /^\/api\/feeds\/([a-f0-9]{64})\.atom$/;
