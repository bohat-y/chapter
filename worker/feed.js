// Feed URLs contain an opaque object ID and a revocable bearer credential.
// Entry IDs and contents never contain the private group invitation or edit credentials.
const xml = (value) =>
  String(value ?? '')
    .replace(/[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch]);

const NAMES = { question: 'Question', image: 'Photo', sketch: 'Sketch' };

// Everything there is to read: every gathering, every note and every reply.
function entriesOf(state) {
  const entries = [];
  for (const t of state.topics.filter((t) => !t.deleted)) {
    const days = t.until ? `${t.date} – ${t.until}` : t.date;
    entries.push({
      id: `gathering-${t.id}`,
      created: t.createdAt,
      title: t.title,
      body: [days, t.time, t.place, t.reading].filter(Boolean).join(' · '),
    });
    for (const n of t.notes.filter((n) => !n.deleted)) {
      const kind = NAMES[n.kind] ?? 'Note';
      entries.push({
        id: `note-${n.id}`,
        created: n.createdAt,
        updated: n.editedAt,
        title: `${kind} · ${t.title}`,
        body: [n.reference, n.body].filter(Boolean).join(' — ') || kind,
        authorId: n.authorId,
      });
      for (const { id, createdAt, body, authorId } of n.replies) {
        entries.push({ id: `reply-${id}`, created: createdAt, title: `Reply · ${t.title}`, body, authorId });
      }
    }
  }
  return entries
    .sort((a, b) => b.created - a.created || a.id.localeCompare(b.id))
    .slice(0, 100)
    .map((e) => ({ ...e, updated: e.updated || e.created }));
}

export function atomFeed(state, url) {
  const feedId = url.origin + url.pathname;
  const names = new Map([...(state.past ?? []), ...state.members].map((m) => [m.id, m.name]));
  const entries = entriesOf(state);
  const updated = Math.max(state.updatedAt || state.createdAt, ...entries.map((e) => e.updated));
  const instant = (ms) => new Date(ms).toISOString();
  const entry = (e) => `
  <entry>
    <id>${xml(`${feedId}#${e.id}`)}</id>
    <title>${xml(e.title)}</title>
    <author><name>${xml(names.get(e.authorId) || state.name)}</name></author>
    <published>${instant(e.created)}</published>
    <updated>${instant(e.updated)}</updated>
    <content type="text">${xml(e.body)}</content>
  </entry>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <id>${xml(feedId)}</id>
  <title>${xml(state.name)}</title>
  <updated>${instant(updated)}</updated>
  <author><name>${xml(state.name)}</name></author>
  <link rel="self" href="${xml(url.href)}"/>${entries.map(entry).join('')}
</feed>
`;
}

export async function tokenDigest(token) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export const feedPath = /^\/api\/feeds\/([a-f0-9]{64})\.atom$/;
