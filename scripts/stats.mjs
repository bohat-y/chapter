// How Chapter is used, from Analytics Engine (kept for three months). pnpm stats [days] [--staging]
// No names, no words and no invitation links are in there: see worker/stats.js.
import { spawnSync } from 'node:child_process';

const days = Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? 7);
if (!(days >= 1 && days <= 92)) throw new Error('Choose 1 to 92 days.');
const from = process.argv.includes('--staging') ? 'chapter_staging' : 'chapter';

function ask(select, where = '', rest = '') {
  const sql = `SELECT ${select} FROM ${from} WHERE timestamp > NOW() - INTERVAL '${days}' DAY ${where && `AND ${where}`} ${rest} FORMAT JSON`;
  const child = spawnSync('cf', ['analytics-engine', 'sql', 'query', '--quiet', '--body', sql], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status ?? 1);
  const answer = JSON.parse(child.stdout);
  return (answer.data ?? answer.result?.data ?? []).map((row) =>
    Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v])),
  );
}
function show(title, rows) {
  console.log('\n' + title);
  if (rows.length) console.table(rows);
  else console.log('Nothing yet.');
}
// blob1 event, blob2 detail, blob3 group, blob4 person (another code every day), blob5 status
// double1 amount, double2 milliseconds, double3 people in the group, double4 photo bytes, double5 groups
const times = 'SUM(_sample_interval)';
console.log(`${from}, the last ${days} ${days === 1 ? 'day' : 'days'}`);
show(
  'Day by day',
  ask(
    `formatDateTime(timestamp, '%Y-%m-%d') AS day, count(DISTINCT blob3) AS groups, count(DISTINCT blob4) AS people, sumIf(_sample_interval, blob1 = 'open') AS visits, sumIf(_sample_interval, blob1 = 'add-note') AS notes, sumIf(_sample_interval, blob1 = 'new-group') AS new_groups`,
    "blob3 != ''",
    'GROUP BY day ORDER BY day',
  ),
);
show(
  'What people do',
  ask(
    `blob1 AS what, blob2 AS kind, ${times} AS times, count(DISTINCT blob3) AS groups`,
    "blob1 NOT IN ('storage', 'storage-full', 'refused', 'scan', 'verses', 'ai-limit', 'photos-removed')",
    'GROUP BY what, kind ORDER BY times DESC LIMIT 40',
  ),
);
show(
  'AI',
  ask(
    `blob1 AS what, blob2 AS model, blob5 AS status, ${times} AS times, SUM(double1 * _sample_interval) AS neurons_at_most, AVG(double2) AS average_ms`,
    "blob1 IN ('scan', 'verses', 'ai-limit')",
    'GROUP BY what, model, status ORDER BY times DESC',
  ),
);
show(
  'Turned away',
  ask(
    `blob2 AS reason, ${times} AS times`,
    "blob1 IN ('refused', 'storage-full')",
    'GROUP BY reason ORDER BY times DESC LIMIT 20',
  ),
);
show(
  'Storage now',
  ask(
    'argMax(double1, timestamp) / 1000000 AS mb, argMax(double4, timestamp) / 1000000 AS photos_mb, argMax(double5, timestamp) AS groups',
    "blob1 = 'storage'",
  ),
);
