// The finished server in Cloudflare's runtime, with a disk that is thrown away afterwards.
// First `pnpm run build`, then `pnpm run test:server`.
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import workerd from 'workerd';
import { SITES } from '../../shared/sites.js';
import { calls, chapter, config, here, service, text, unpack } from '../workerd.mjs';

const build = unpack();
const files = readdirSync(here('server')).filter((name) => name.endsWith('.js') && name !== 'fakes.js');
for (const file of files) cpSync(here(`server/${file}`), join(build.folder, file));
mkdirSync(join(build.folder, 'disk'));

const small = text('STORAGE_MB', 1);
const servers = {
  APP: { bindings: [calls('ASSETS', 'fakes', 'Files')] },
  PREVIEW: { rooms: false },
  SMALL: { bindings: [small] },
  FULL: { bindings: [small] },
  FORGETFUL: { bindings: [small, text('DELETED_PHOTOS_DAYS', 0.00001)] }, // most of a second
  CLEVER: { bindings: [text('AI_NEURONS_A_DAY', 175), calls('AI', 'fakes', 'PretendAI')] },
  CLUMSY: { bindings: [calls('AI', 'fakes', 'ClumsyAI')] },
};
const nameOf = (key) => `chapter-${key.toLowerCase()}`;
const tests = service('tests', {
  files: ['main.js', ...files.filter((file) => file !== 'main.js')],
  more: [
    'compatibilityFlags = ["nodejs_compat"]',
    `bindings = [${[
      text('LIVE', SITES.live),
      text('STAGING', SITES.staging),
      ...Object.keys(servers).map((key) => calls(key, nameOf(key))),
    ].join(', ')}]`,
  ],
});
writeFileSync(
  join(build.folder, 'tests.capnp'),
  config([...Object.entries(servers).map(([key, options]) => chapter(nameOf(key), build, options)), tests]),
);

const child = spawn(
  workerd.default,
  ['test', `--directory-path=disk=${join(build.folder, 'disk')}`, join(build.folder, 'tests.capnp')],
  { timeout: 60_000, killSignal: 'SIGKILL' },
);
process.on('exit', () => child.kill('SIGKILL'));
let said = '';
let left = '';
let results;
const counted = { pass: 0, fail: 0 };
child.stderr.on('data', (text) => (said += text));
child.stdout.on('data', (text) => {
  said += text;
  const lines = (left + text).split('\n');
  left = lines.pop();
  for (const line of lines.filter((l) => l.startsWith('{"test":'))) {
    const { test, error } = JSON.parse(line);
    counted[error ? 'fail' : 'pass']++;
    console.log(error ? `✖ ${test}\n${error.replace(/^/gm, '    ')}` : `✔ ${test}`);
  }
  // Said at the end. Without waiting: after a failure a connection may still be open.
  if (lines.includes('{"done":true}')) {
    results = counted;
    child.kill('SIGKILL');
  }
});
await new Promise((done) => child.on('close', done));
if (!results) console.log(`${said}\nThe tests did not come to their end.`);
else console.log(`${results.pass} pass, ${results.fail} fail`);
process.exitCode = results?.pass && !results.fail ? 0 : 1;
