import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const args = process.argv.slice(2);
const supplied = (name) => args.some((arg) => arg === name || arg.startsWith(name + '='));
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const stamp = new Date().toISOString().replace(/[-:.]/g, '');
if (!supplied('--tag')) args.push('--tag', 'v' + version + '-' + stamp);
if (!supplied('--message')) args.push('--message', 'Chapter ' + version + ' checked release');
const child = spawnSync('cf', ['deploy', '--prebuilt', ...args], { stdio: 'inherit' });
if (child.error) throw child.error;
process.exitCode = child.status ?? 1;
