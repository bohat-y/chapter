// Runs Chapter on this computer. The AI only exists at Cloudflare, so without a sign-in it is left out and the rest works.
import { spawn, spawnSync } from 'node:child_process';

const signedIn = Boolean(process.env.CLOUDFLARE_API_TOKEN) || /"authenticated":\s*true/.test(spawnSync('cf', ['auth', 'whoami'], { encoding: 'utf8', timeout: 10_000, env: { ...process.env, CI: '1' } }).stdout);
if (!signedIn) console.log('Not signed in to Cloudflare: "Suggest verses" and "From a photo" are off. To turn them on: pnpm exec cf auth login\n');
const child = spawn('cf', ['dev', ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, CHAPTER_AI: signedIn ? '1' : '0' } });
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => child.kill(signal));
child.on('error', (error) => { throw error; });
child.on('exit', (code) => process.exit(code ?? 0));
