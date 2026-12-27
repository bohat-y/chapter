// Everything about Chapter on one page: use, what people wrote to us, AI, storage, updates and CI builds. pnpm dashboard
// Reads Cloudflare through the signed-in cf CLI, writes .cache/dashboard.html and opens it.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { IDEAS_DB } from './ideas-db.mjs';

const root = new URL('../', import.meta.url);
const DAY = 864e5,
  DAYS = 7;
const now = Date.now();
const first = Math.floor(now / DAY) * DAY - (DAYS - 1) * DAY; // whole days, in UTC as Cloudflare counts them
const days = Array.from({ length: DAYS }, (_, i) => new Date(first + i * DAY).toISOString().slice(0, 10));
const stamp = (time) => new Date(time).toISOString().replace(/\.\d+/, '');

function cf(...args) {
  return new Promise((resolve, reject) => {
    const child = spawn('cf', args, { cwd: fileURLToPath(root), stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '',
      err = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    child.on('error', reject);
    child.on('close', () => {
      try {
        resolve(JSON.parse(out));
      } catch {
        reject(
          new Error(
            (err + out)
              .replace(/[│┌└\s]+/g, ' ')
              .trim()
              .slice(0, 300),
          ),
        );
      }
    });
  });
}
const accounts = await cf('accounts', 'list').catch((error) => {
  console.error(`Cloudflare did not answer. Sign in with: pnpm exec cf auth login\n${error.message}`);
  process.exit(1);
});
const account = process.env.CLOUDFLARE_ACCOUNT_ID || accounts[0]?.id;
const sql = async (query, since = first) =>
  (
    await cf(
      'sql',
      'query',
      query,
      '--scope-account',
      account,
      '--time-since',
      stamp(since),
      '--time-until',
      stamp(now),
    )
  ).data;
const day = "toStartOfInterval(timestamp, INTERVAL '1' DAY) AS day";

async function read(worker, dataset, site) {
  const from = `FROM logs.workersLogs WHERE scriptName = '${worker}' AND attributes['event'] = 'room.command'`;
  const own = `FROM events.analyticsEngine.${dataset}`;
  const asked = {
    did: sql(
      `SELECT ${day}, attributes['command'] AS what, COUNT(*) AS n ${from} AND attributes['status'] < 400 GROUP BY day, what ORDER BY day LIMIT 1000`,
    ),
    groups: sql(
      `SELECT attributes['$workers.durableObjectId'] AS room, COUNT(*) AS n ${from} GROUP BY room ORDER BY n DESC LIMIT 1000`,
    ),
    // Without a version it is the local test server reaching the AI through Cloudflare, not a visitor.
    requests: sql(
      `SELECT ${day}, httpResponseStatus AS code, status, COUNT(*) AS n FROM events.workersInvocations WHERE scriptName = '${worker}' AND scriptVersion != '' GROUP BY day, code, status ORDER BY day LIMIT 1000`,
    ),
    ai: sql(
      `SELECT ${day}, modelId AS model, SUM(neurons) AS n FROM events.aiInference GROUP BY day, model ORDER BY day LIMIT 1000`,
    ),
    people: sql(
      `SELECT ${day}, COUNT(DISTINCT blob4) AS n, countIf(blob1 = 'open') AS visits ${own} WHERE blob4 != '' GROUP BY day ORDER BY day LIMIT 100`,
    ),
    kinds: sql(
      `SELECT blob2 AS what, COUNT(*) AS n ${own} WHERE blob1 = 'add-note' GROUP BY what ORDER BY n DESC LIMIT 10`,
    ),
    refused: sql(
      `SELECT blob2 AS what, COUNT(*) AS n ${own} WHERE blob1 IN ('refused', 'storage-full', 'ai-limit') GROUP BY what ORDER BY n DESC LIMIT 6`,
    ),
    storage: sql(
      `SELECT argMax(double1, timestamp) AS bytes, argMax(double4, timestamp) AS photos, COUNT(*) AS n ${own} WHERE blob1 = 'storage' LIMIT 1`,
      now - 90 * DAY,
    ),
    ideas: cf(
      'd1',
      'query',
      IDEAS_DB.id,
      '--sql',
      `SELECT i.kind, i.device, i.body, i.sent_at, b.version, b.revision, a.email, COUNT(*) OVER () AS n, (SELECT COUNT(*) FROM ideas) AS everywhere
      FROM ideas i JOIN sites s ON s.id = i.site_id JOIN builds b ON b.id = i.build_id LEFT JOIN addresses a ON a.idea_id = i.id WHERE s.name = '${site}' ORDER BY i.id DESC LIMIT 50`,
    ).then((r) => (Array.isArray(r) ? r[0] : r).results),
    updates: cf('workers', 'deployments', 'list', '--worker', worker).then((r) => (r.deployments ?? r).slice(0, 5)),
    builds: cf('workers', 'get', worker).then((w) => cf('builds', 'list', '--worker', w.id, '--per-page', '5')),
  };
  const got = {};
  await Promise.all(
    Object.entries(asked).map(async ([key, promise]) => {
      got[key] = await promise.catch((error) => {
        console.error(`${worker}, ${key}: ${error.message}`);
        return null;
      });
    }),
  );
  return got;
}

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (value) => Math.round(value).toLocaleString('en');
const some = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
const sum = (rows, value = (r) => r.n) => rows.reduce((total, row) => total + Number(value(row)), 0);
const nameOf = (date) =>
  `${new Date(date).toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' })} ${Number(date.slice(8))}`;
const when = (time) =>
  new Date(time).toLocaleString('en', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

// Each kind keeps its colour, whatever else is on the page.
const DID = [
  ['Notes', 1, ['add-note']],
  ['Hearts and replies', 2, ['reaction', 'reply']],
  [
    'Gatherings and answers',
    3,
    ['create-topic', 'update-topic', 'rename-topic', 'reschedule-topic', 'import-gathering', 'attend'],
  ],
  ['Joins', 4, ['join']],
  ['Everything else', 0, null],
];
const KINDS = {
  thought: 'Thoughts',
  question: 'Questions',
  reference: 'Verses',
  image: 'Photos',
  sketch: 'Drawings',
  prayer: 'Prayers',
};

function columns(title, note, rows, series, unit = '') {
  if (!rows) return card(title, '', '<p class="none">Cloudflare did not answer this one.</p>');
  const known = new Set(series.flatMap((s) => (Array.isArray(s[2]) ? s[2] : [])));
  const fits = (row, test) =>
    test === null ? !known.has(row.what) : Array.isArray(test) ? test.includes(row.what) : test(row);
  const lines = series
    .map(([label, colour, test]) => ({
      label,
      colour,
      values: days.map((d) => sum(rows.filter((r) => String(r.day).startsWith(d) && fits(r, test)))),
    }))
    .filter((s) => sum(s.values, Number));
  if (!lines.length) return card(title, '', '<p class="none">Nothing in the last seven days.</p>');
  const totals = days.map((_, i) => sum(lines, (s) => s.values[i]));
  const most = Math.max(...totals);
  const top =
    [2, 4, 10, 20, 40, 100, 200, 400, 1000, 2000, 4000, 10000, 20000, 40000, 100000].find((t) => t >= most) ?? most;
  const several = lines.length > 1;
  return card(
    title,
    note,
    `
    <ul class="key" aria-live="polite">${lines.map((s) => `<li>${several ? `<i class="c${s.colour}"></i>` : ''}<b data-all="${num(sum(s.values, Number))}">${num(sum(s.values, Number))}</b> ${esc(s.label)}</li>`).join('')}<li class="day-name" data-all="7 days">7 days</li></ul>
    <div class="plot"><div class="lines">${[top, top / 2, 0].map((t) => `<span><b>${num(t)}</b></span>`).join('')}</div>
      <div class="days">${days
        .map(
          (
            d,
            i,
          ) => `<button type="button" data-day="${nameOf(d)}" data-values="${lines.map((s) => num(s.values[i])).join('|')}" aria-label="${nameOf(d)}: ${lines.map((s) => `${num(s.values[i])} ${esc(s.label)}`).join(', ')}">
        <span class="room"><span class="bar" style="height:${(totals[i] / top) * 100}%">${lines
          .map((s) => (s.values[i] ? `<i class="c${s.colour}" style="flex-grow:${s.values[i]}"></i>` : ''))
          .reverse()
          .join('')}</span></span><em>${nameOf(d)}</em></button>`,
        )
        .join('')}</div></div>
    <details><summary>Numbers</summary><table><tr><th>Day</th>${lines.map((s) => `<th>${esc(s.label)}</th>`).join('')}</tr>${days.map((d, i) => `<tr><td>${nameOf(d)}</td>${lines.map((s) => `<td>${num(s.values[i])}</td>`).join('')}</tr>`).join('')}</table></details>`,
  );
}
function bars(title, rows, names = {}) {
  const most = Math.max(1, ...rows.map((r) => Number(r.n)));
  return card(
    title,
    '',
    rows.length
      ? `<ul class="bars">${rows.map((r) => `<li><span>${esc(names[r.what] ?? r.what)}</span><span class="track"><i style="width:${(r.n / most) * 100}%"></i></span><b>${num(r.n)}</b></li>`).join('')}</ul>`
      : '<p class="none">None. That is good.</p>',
  );
}
const card = (title, note, body) =>
  `<section class="card"><h2>${title}</h2>${note ? `<p class="note">${note}</p>` : ''}${body}</section>`;
const tile = (label, value, under, meter) =>
  `<div class="tile"><h2>${label}</h2><p class="value">${value}</p>${meter === undefined ? '' : `<span class="meter"><i style="width:${Math.min(100, Math.max(meter * 100, meter > 0 ? 1.5 : 0))}%"></i></span>`}<p class="note">${under}</p></div>`;

// What people sent with Settings → Help & feedback.
function ideas(rows) {
  if (!rows) return card('Feedback', '', '<p class="none">Cloudflare did not answer this one.</p>');
  if (!rows.length) return card('Feedback', '', '<p class="none">Nobody has sent one yet.</p>');
  const { n, everywhere } = rows[0];
  return card(
    'Feedback',
    `${n > rows.length ? `The newest ${rows.length} of ${num(n)}` : some(n, 'message')}. ${num(everywhere)} of 2,000 places are taken, from both sites.`,
    `<ul class="ideas">${rows.map((r) => `<li><p>${esc(r.body)}</p><small>${r.kind === 'problem' ? '<b class="bad">Problem</b>' : '<b class="good">Idea</b>'}<span>${when(r.sent_at)}</span><span>${r.device === 'phone' ? 'Phone' : 'Computer'}</span><span>${esc([r.version, r.revision].filter(Boolean).join(', '))}</span>${r.email ? `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : ''}</small></li>`).join('')}</ul>`,
  );
}

function page(id, name, data) {
  const did = data.did ?? [],
    requests = data.requests ?? [];
  const count = (...what) => sum(did.filter((r) => what.includes(r.what)));
  const broke = (r) =>
    r.code >= 500 || ['scriptThrewException', 'exceededResources', 'internalError'].includes(r.status);
  const errors = sum(requests.filter(broke));
  const lastError = requests
    .filter(broke)
    .map((r) => String(r.day).slice(0, 10))
    .sort()
    .at(-1);
  const buildBroke = data.builds?.[0]?.build_outcome && data.builds[0].build_outcome !== 'success';
  const today = sum((data.ai ?? []).filter((r) => String(r.day).startsWith(days.at(-1))));
  const counting = Boolean(sum(data.people ?? []) || sum(data.kinds ?? []) || data.storage?.[0]?.n > 0);
  const bytes = Number(data.storage?.[0]?.bytes ?? 0);
  const later = 'Counted from the next version on';
  const outcome = (b) =>
    b.build_outcome === 'success'
      ? '<b class="good">✓ Passed</b>'
      : b.build_outcome
        ? `<b class="bad">✕ ${/fail/.test(b.build_outcome) ? 'Failed' : esc(b.build_outcome)}</b>`
        : '<b class="wait">… Running</b>';
  return `<main id="${id}"${id === 'live' ? '' : ' hidden'}>
  <div class="tiles">
    ${tile('Things people did', data.did ? num(sum(did)) : '–', did.length ? `${some(count('add-note'), 'note')}, ${some(count('join'), 'join')}` : 'Nothing in seven days')}
    ${tile('Groups in use', data.groups ? num(data.groups.length) : '–', counting ? `${some(Math.max(0, ...data.people.map((r) => r.n)), 'person', 'people')} on the busiest day` : 'In the last seven days')}
    ${tile('Errors', data.requests ? num(errors) : '–', data.requests ? (errors ? `<b class="bad">✕ Last one ${lastError === days.at(-1) ? 'today' : `on ${nameOf(lastError)}`}</b>` : buildBroke ? '<b class="bad">✕ Last CI build failed</b>' : '<b class="good">✓ All fine</b>') : 'Cloudflare did not answer')}
    ${tile('Storage', counting ? `${num(bytes / 1e6)} MB` : '–', counting ? 'of 1,000 MB' : later, counting ? bytes / 1e9 : undefined)}
    ${tile('AI today', data.ai ? num(today) : '–', 'of 10,000 free, whole account', today / 10000)}
  </div>
  ${columns('What people did', '', data.did, DID)}
  ${ideas(data.ideas)}
  <div class="pair">
    ${columns(
      'Requests',
      'Refused means the site said no, for example to a wrong address. Nothing broke.',
      data.requests,
      [
        ['errors', 8, broke],
        ['answered', 1, (r) => !broke(r) && !(r.code >= 400)],
        ['refused', 0, (r) => !broke(r) && r.code >= 400],
      ],
    )}
    ${columns('AI', 'In neurons, the unit Cloudflare counts. The whole account, with testing on this computer.', data.ai, [['used', 1, () => true]])}
  </div>
  <div class="pair">${counting ? bars('Kinds of notes', data.kinds ?? [], KINDS) + bars('Turned away', data.refused ?? []) : card('Coming with the next version', '', '<p class="none">People per day, kinds of notes, storage, and what was turned away and why. They fill in here once that version is out.</p>')}</div>
  <div class="pair">
    ${card('Updates', '', data.updates?.length ? `<ul class="rows">${data.updates.map((u, i) => `<li><span>${when(u.created_on)}</span><span>${esc(u.annotations?.['workers/message'] || 'Update')}</span>${i ? '' : '<b class="good">✓ Running now</b>'}</li>`).join('')}</ul>` : '<p class="none">None yet.</p>')}
    ${card('CI builds', '', data.builds?.length ? `<ul class="rows">${data.builds.map((b) => `<li><span>${when(b.created_on)}</span><span>${esc(b.build_trigger_metadata?.commit_message || b.build_trigger_metadata?.branch || 'Build')}</span>${outcome(b)}</li>`).join('')}</ul>` : '<p class="none">None yet. They show up here once GitHub is connected in Cloudflare.</p>')}
  </div></main>`;
}

const font = (path) => new URL(`node_modules/@fontsource-variable/${path}`, root).href;
const [live, staging] = await Promise.all([
  read('chapter-council', 'chapter', 'live'),
  read('chapter-staging', 'chapter_staging', 'staging'),
]);
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Chapter dashboard</title><style>
@font-face { font-family: 'Chapter Sans'; src: url('${font('dm-sans/files/dm-sans-latin-wght-normal.woff2')}'); font-weight: 100 1000; }
@font-face { font-family: 'Chapter Serif'; src: url('${font('fraunces/files/fraunces-latin-wght-normal.woff2')}'); font-weight: 100 900; }
:root { color-scheme: light; --paper: #f7f1e4; --raised: #fffdf7; --sunk: #efe7d5; --ink: #293d35; --text: #2c2a26; --soft: #5c594f; --line: #e3d9c4; }
* { box-sizing: border-box; margin: 0; } ul { list-style: none; padding: 0; } [hidden] { display: none !important; }
body { background: var(--paper); color: var(--text); font: 15px/1.45 'Chapter Sans', system-ui, sans-serif; padding: 32px 24px 64px; }
header, main { max-width: 1080px; margin: 0 auto; } main { display: grid; gap: 16px; }
header { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 20px; margin-bottom: 24px; }
h1 { font: 600 30px/1.1 'Chapter Serif', Georgia, serif; color: var(--ink); } header p { color: var(--soft); margin-right: auto; }
.switch { display: flex; background: var(--sunk); border-radius: 999px; padding: 4px; }
.switch button { font: 600 15px 'Chapter Sans', system-ui; color: var(--soft); background: none; border: 0; border-radius: 999px; min-height: 40px; padding: 0 20px; cursor: pointer; }
.switch button[aria-pressed=true] { background: var(--ink); color: #fbf7ee; }
.card, .tile { background: var(--raised); border: 1px solid var(--line); border-radius: 16px; padding: 20px; min-width: 0; }
h2 { font: 600 17px/1.3 'Chapter Serif', Georgia, serif; color: var(--ink); } .tile h2 { font: 500 14px 'Chapter Sans', system-ui; color: var(--soft); }
.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; }
.value { font: 600 34px/1.2 'Chapter Sans', system-ui; color: var(--ink); margin: 4px 0; } .note, .none { color: var(--soft); font-size: 14px; } .none { margin-top: 8px; font-size: 15px; }
.meter { display: block; height: 8px; border-radius: 4px; background: var(--sunk); margin: 6px 0 8px; } .meter i { display: block; height: 100%; border-radius: 4px; background: #257de0; }
.pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); gap: 16px; }
.key { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 12px 0 18px; font-size: 14px; color: var(--soft); } .key b { color: var(--text); font-size: 15px; font-variant-numeric: tabular-nums; } .key i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; margin-right: 6px; } .day-name { margin-left: auto; }
.c0 { background: #a39d8f; } .c1 { background: #257de0; } .c2 { background: #f47230; } .c3 { background: #00b894; } .c4 { background: #f2a600; } .c8 { background: #ec4647; }
.plot { position: relative; height: 210px; padding-left: 48px; } .lines { position: absolute; inset: 0 0 30px; display: flex; flex-direction: column; justify-content: space-between; }
.lines span { height: 0; display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--soft); } .lines span::after { content: ''; flex: 1; border-top: 1px solid var(--line); } .lines b { font-weight: 400; width: 40px; text-align: right; font-variant-numeric: tabular-nums; }
.days { position: relative; display: grid; grid-template-columns: repeat(7, 1fr); height: 100%; }
.days button { appearance: none; background: none; border: 0; padding: 0; font: 13px 'Chapter Sans', system-ui; color: var(--soft); display: flex; flex-direction: column; border-radius: 8px; cursor: default; min-width: 0; } .days button:is(:hover, :focus-visible) { background: rgb(41 61 53 / 0.07); color: var(--text); }
.room { flex: 1; width: 100%; display: flex; align-items: flex-end; justify-content: center; } .bar { width: min(24px, 60%); display: flex; flex-direction: column; gap: 2px; } .bar i { flex: 1 1 0; min-height: 2px; } .bar i:first-child { border-radius: 4px 4px 0 0; }
.days em { font-style: normal; height: 30px; line-height: 34px; width: 100%; text-align: center; white-space: nowrap; }
details { margin-top: 12px; font-size: 14px; } summary { color: var(--soft); cursor: pointer; padding: 6px 0; width: max-content; } table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; } th, td { text-align: right; padding: 6px 8px; border-top: 1px solid var(--line); font-weight: 400; } th { color: var(--soft); } :is(th, td):first-child { text-align: left; padding-left: 0; }
.bars li { display: grid; grid-template-columns: 130px 1fr auto; gap: 12px; align-items: center; margin-top: 10px; } .bars i { display: block; height: 14px; border-radius: 0 4px 4px 0; background: #257de0; }
.rows li { display: grid; grid-template-columns: 108px 1fr auto; gap: 12px; padding: 9px 0; border-top: 1px solid var(--line); } .rows li:first-child { border: 0; } .rows span:first-child { color: var(--soft); } .rows span { overflow-wrap: anywhere; }
.ideas li { padding: 14px 0; border-top: 1px solid var(--line); } .ideas li:first-child { border: 0; } .ideas p { max-width: 72ch; white-space: pre-wrap; overflow-wrap: anywhere; font-size: 16px; } .ideas small { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-top: 5px; color: var(--soft); font-size: 14px; } .ideas a { color: var(--ink); }
.good { color: #1d6b3a; font-weight: 600; } .bad { color: #a32626; font-weight: 600; } .wait { color: var(--soft); font-weight: 600; } :focus-visible { outline: 3px solid #257de0; outline-offset: 2px; }
@media (max-width: 480px) { body { padding: 20px 12px 48px; } .plot { padding-left: 36px; } .lines b { width: 28px; } .days em { font-size: 11px; } .rows li { grid-template-columns: 1fr auto; } .rows span:nth-child(2) { grid-row: 2; grid-column: 1 / -1; } .tiles { grid-template-columns: 1fr 1fr; gap: 10px; } .tile { padding: 14px; } .tile:last-child { grid-column: 1 / -1; } .value { font-size: 28px; } }
</style></head><body><header><h1>Chapter</h1><p>Last seven days, read ${when(now)}</p><div class="switch" role="group" aria-label="Which site"><button type="button" data-show="live" aria-pressed="true">Live</button><button type="button" data-show="staging" aria-pressed="false">Staging</button></div></header>
${page('live', 'Live', live)}${page('staging', 'Staging', staging)}
<script>
for (const button of document.querySelectorAll('[data-show]')) button.onclick = () => {
  for (const other of document.querySelectorAll('[data-show]')) { const on = other === button; other.setAttribute('aria-pressed', on); document.getElementById(other.dataset.show).hidden = !on; }
};
for (const chart of document.querySelectorAll('.days')) {
  const key = chart.closest('.card').querySelector('.key'), numbers = key.querySelectorAll('b'), name = key.querySelector('.day-name');
  const show = (day) => { const v = day?.dataset.values.split('|'); numbers.forEach((n, i) => (n.textContent = v ? v[i] : n.dataset.all)); name.textContent = day ? day.dataset.day : name.dataset.all; };
  for (const day of chart.children) { day.onpointerenter = day.onfocus = day.onclick = () => show(day); day.onblur = () => show(); }
  chart.onpointerleave = () => show();
}
</script></body></html>`;
mkdirSync(new URL('.cache/', root), { recursive: true });
const file = new URL('.cache/dashboard.html', root);
writeFileSync(file, html);
console.log(fileURLToPath(file));
if (!process.argv.includes('--no-open'))
  spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [fileURLToPath(file)], {
    stdio: 'ignore',
    detached: true,
  }).unref();
