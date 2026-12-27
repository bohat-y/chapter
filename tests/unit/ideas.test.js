import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { ideaFrom, keepIdea, handleIdea } from '../../worker/ideas.js';

// The real tables, behind as much of D1's interface as the Worker uses.
function open() {
  const sql = new DatabaseSync(':memory:');
  sql.exec('PRAGMA foreign_keys = ON');
  sql.exec(readFileSync(new URL('../../migrations/0001_ideas.sql', import.meta.url), 'utf8'));
  const db = {
    prepare: (text) => ({
      bind: (...values) => ({
        run: () => sql.prepare(text).run(Object.fromEntries(values.map((v, i) => [`?${i + 1}`, v]))),
      }),
    }),
    async batch(all) {
      sql.exec('BEGIN');
      try {
        for (const one of all) one.run();
        sql.exec('COMMIT');
      } catch (error) {
        sql.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return { sql, db, count: (table) => sql.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n };
}
const some = (more) =>
  ideaFrom({ kind: 'idea', device: 'phone', version: '0.1.0', revision: '88f5904', body: 'Bigger buttons', ...more });

test('ideas from both sites lie in one database, and nothing is said twice', async () => {
  const { sql, db, count } = open();
  await keepIdea(db, 'live', some({ email: 'anna@example.com' }));
  await keepIdea(db, 'staging', some({ kind: 'problem', device: 'computer', body: 'It’s slow' }));
  await keepIdea(db, 'staging', some({ revision: 'b5f19a9' }));
  assert.deepEqual([count('ideas'), count('builds'), count('addresses')], [3, 2, 1]);
  const rows = sql
    .prepare(
      'SELECT s.name, b.revision, i.kind, i.device, i.body, a.email FROM ideas i JOIN sites s ON s.id = i.site_id JOIN builds b ON b.id = i.build_id LEFT JOIN addresses a ON a.idea_id = i.id ORDER BY i.id',
    )
    .all()
    .map((r) => Object.values(r).join('|'));
  assert.deepEqual(rows, [
    'live|88f5904|idea|phone|Bigger buttons|anna@example.com',
    'staging|88f5904|problem|computer|It’s slow|',
    'staging|b5f19a9|idea|phone|Bigger buttons|',
  ]);
  sql.exec('DELETE FROM ideas WHERE id = 1');
  assert.equal(count('addresses'), 0, 'an address goes with its idea');
  await assert.rejects(keepIdea(db, 'elsewhere', some()), /NOT NULL/);
});

test('it takes 100 a day from one site, and the other site goes on', async () => {
  const { db, count } = open();
  for (let i = 0; i < 100; i++) await keepIdea(db, 'staging', some());
  await assert.rejects(keepIdea(db, 'staging', some({ revision: 'abcdef0', email: 'a@b.cd' })), { status: 507 });
  assert.deepEqual(
    [count('ideas'), count('builds'), count('addresses')],
    [100, 1, 0],
    'nothing is left of one that did not fit',
  );
  await keepIdea(db, 'live', some());
  assert.equal(count('ideas'), 101);
});

test('it never holds more than 2,000, whoever writes to it', async () => {
  const { sql, db, count } = open();
  sql.exec("INSERT INTO builds (id, version, revision) VALUES (1, '0.1.0', '')");
  sql.exec(
    "WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 2000) INSERT INTO ideas (site_id, build_id, kind, device, body, sent_at) SELECT 1, 1, 'idea', 'phone', 'x', '2026-01-01T00:00:00Z' FROM n",
  );
  assert.equal(count('ideas'), 2000);
  await assert.rejects(keepIdea(db, 'live', some()), { status: 507 });
  assert.throws(
    () => sql.exec("INSERT INTO ideas (site_id, build_id, kind, device, body) VALUES (1, 1, 'idea', 'phone', 'x')"),
    /no room for more ideas/,
  );
  sql.exec('DELETE FROM ideas WHERE id = 1');
  await keepIdea(db, 'live', some());
  assert.throws(() => sql.prepare('UPDATE ideas SET body = ? WHERE id = 2').run('x'.repeat(2001)), /CHECK/);
});

test('only what belongs in it gets in', () => {
  assert.throws(() => ideaFrom({ body: ' \u0000\n ' }), /Write something/);
  assert.throws(() => ideaFrom({ body: 'x'.repeat(2001) }), /2,000/);
  assert.throws(() => ideaFrom({ body: 'x', email: 'not an address' }), /email/);
  assert.throws(() => ideaFrom(null), /Write something/);
  assert.deepEqual(
    ideaFrom({
      kind: 'spam',
      device: 7,
      version: '<b>',
      revision: "'; DROP TABLE ideas",
      body: ' a\r\nb\u0007 ',
      email: ' a@b.cd ',
      name: 'Anna',
    }),
    { kind: 'idea', device: 'computer', version: '?', revision: '', body: 'a\nb', email: 'a@b.cd' },
  );
});

test('the address of it answers in words, and never tells what was written', async () => {
  const { db, count } = open(),
    said = [];
  const { log, error } = console;
  console.log = console.error = (...all) => said.push(JSON.stringify(all));
  try {
    const post = (body, more = {}, env = { IDEAS: db, SITE: 'live' }) =>
      handleIdea(
        new Request('https://chapter.test/api/ideas', { method: 'POST', body: JSON.stringify(body), ...more }),
        env,
      );
    assert.equal((await post({ body: 'A secret wish', email: 'anna@example.com' })).status, 200);
    assert.equal((await post({ body: '' })).status, 400);
    assert.equal((await post({ body: 'x' }, { headers: { Origin: 'https://elsewhere.test' } })).status, 403);
    assert.equal((await handleIdea(new Request('https://chapter.test/api/ideas'), { IDEAS: db })).status, 405);
    assert.equal((await post({ body: 'x' }, {}, {})).status, 503);
    assert.equal(
      (
        await post(
          { body: 'x' },
          {},
          { IDEAS: db, SITE: 'live', IDEA_LIMIT: { limit: async () => ({ success: false }) } },
        )
      ).status,
      429,
    );
    const broken = await post(
      { body: 'Another secret' },
      {},
      {
        IDEAS: {
          ...db,
          batch: async () => {
            throw new Error('D1_ERROR: gone');
          },
        },
        SITE: 'live',
      },
    );
    assert.equal(broken.status, 503);
    assert.match((await broken.json()).error, /try again/);
  } finally {
    Object.assign(console, { log, error });
  }
  assert.equal(count('ideas'), 1);
  assert.ok(said.length && !/secret|anna@/.test(said.join()), 'nothing of it in the logs');
});
