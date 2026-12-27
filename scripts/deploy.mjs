// Builds for one place and uploads exactly that. pnpm run deploy [--mode staging] [--dry-run]
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const supplied = (name) => args.some((arg) => arg === name || arg.startsWith(name + '='));
const mode =
  args.find((arg) => arg.startsWith('--mode='))?.slice(7) ??
  (args.includes('--mode') ? args[args.indexOf('--mode') + 1] : 'production');
const target = { production: 'chapter-council', staging: 'chapter-staging' }[mode];
if (!target) throw new Error(`Unknown mode "${mode}". Use production or staging.`);

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const git = (...rest) => {
  try {
    return execFileSync('git', rest, { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
};
const commit = git('rev-parse', '--short', 'HEAD');
const stamp = new Date().toISOString().replace(/[-:.]/g, '');
if (!supplied('--tag')) args.push('--tag', `v${version}-${commit || stamp}`);
if (!supplied('--message'))
  args.push('--message', git('log', '-1', '--format=%s').slice(0, 90) || `Chapter ${version}`);

function run(...command) {
  const child = spawnSync('cf', command, { stdio: 'inherit' });
  if (child.error) throw child.error;
  if (child.status !== 0) process.exit(child.status ?? 1);
}
run('build', '--mode', mode);
// The upload takes whatever was built last, so make sure that is meant for this place.
const built = readFileSync(
  new URL('../.cloudflare/output/v0/workers/default/worker.config.json', import.meta.url),
  'utf8',
);
if (JSON.parse(built).name !== target) throw new Error(`This build is not for ${target}.`);
console.log(`Uploading to ${target}`);
run('deploy', '--prebuilt', ...args);
