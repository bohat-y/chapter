// Read aggregated Workers Logs through the project's authenticated cf CLI.
import { spawnSync } from 'node:child_process';

const hours = Number(process.argv[2] || 24);
if (!Number.isFinite(hours) || hours <= 0 || hours > 168) {
  throw new Error('Choose a window greater than zero and at most 168 hours.');
}
const to = Date.now(),
  from = to - hours * 3600000;
const filter = (key, value) => ({ key, value, operation: 'eq', type: typeof value });
const baseFilters = [filter('$workers.scriptName', 'chapter-council'), filter('event', 'room.command')];
function query(groupKey, groupType, calculations, filters = []) {
  const child = spawnSync(
    'cf',
    [
      'o11y',
      'telemetry',
      'query',
      '--preview',
      '--view',
      'calculations',
      '--chart-type',
      'aggregate',
      '--query-id',
      'chapter-write-health',
      '--timeframe-from',
      String(from),
      '--timeframe-to',
      String(to),
      '--parameters-filters',
      JSON.stringify([...baseFilters, ...filters]),
      '--parameters-group-bys',
      JSON.stringify([{ value: groupKey, type: groupType }]),
      '--parameters-calculations',
      JSON.stringify(calculations),
    ],
    { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  );
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status ?? 1);
  const data = JSON.parse(child.stdout);
  const result = data.result || data;
  if (!Array.isArray(result.calculations)) throw new Error('Unexpected Workers Logs response.');
  const rows = new Map();
  for (const calc of result.calculations) {
    for (const record of calc.aggregates) {
      const key = record.groups?.find((g) => g.key === groupKey)?.value;
      if (key == null) continue;
      if (!rows.has(key)) rows.set(key, { [groupKey]: key });
      rows.get(key)[calc.alias] = record.value;
    }
  }
  return [...rows.values()];
}
console.log('chapter-council · ' + new Date(from).toISOString() + ' to ' + new Date(to).toISOString());
const totals = query('status', 'number', [{ operator: 'count', alias: 'commands' }]);
if (totals.length) {
  console.table(totals);
  const measures = [
    { operator: 'count', alias: 'writes' },
    ...['durationMs', 'saveMs', 'broadcastBytes'].map((key) => ({
      operator: 'p95',
      key,
      keyType: 'number',
      alias: 'p95_' + key,
    })),
    { operator: 'sum', key: 'sendFailures', keyType: 'number', alias: 'sendFailures' },
  ];
  const successful = query('command', 'string', measures, [filter('status', 200)]);
  if (successful.length) console.table(successful);
} else console.log('No room.command events in this window.');
