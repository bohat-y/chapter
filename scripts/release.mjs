// Puts what is on staging live, as a version of its own. pnpm run release [minor|patch|1.2.3] [--dry-run] [--yes]
//
// Write what changed under "## Next" in CHANGELOG.md first. Then this gives it a number, waits until
// staging runs exactly that commit and every check has passed, moves `main` there, waits for the
// live site, and sets the tag, for which GitHub publishes the notes (.github/workflows/release.yml).
// If it stops halfway, run it again: it goes on from there.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const args = process.argv.slice(2),
  dry = args.includes('--dry-run'),
  asked = args.find((a) => !a.startsWith('--'));
const file = (name) => new URL(`../${name}`, import.meta.url);
const run = (command, ...rest) =>
  execFileSync(command, rest, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const git = (...rest) => run('git', ...rest);
const yes = (...rest) => {
  try {
    git(...rest);
    return true;
  } catch {
    return false;
  }
};
const stop = (why) => {
  console.error(`\n${why}`);
  process.exit(1);
};
const wait = (seconds) => new Promise((r) => setTimeout(r, seconds * 1000));

const branch = git('branch', '--show-current'),
  urgent = branch.startsWith('hotfix/');
if (branch !== 'staging' && !urgent)
  stop(`This is ${branch || 'no branch'}. A release starts from staging, or from hotfix/… when it can't wait.`);
if (git('status', '--porcelain')) stop('There are changes that are not committed yet.');
git('fetch', '--quiet', '--tags', 'origin');
if (!yes('merge-base', '--is-ancestor', 'origin/main', 'HEAD'))
  stop(`Something is live that is not in ${branch}. First: git merge origin/main`);
if (yes('rev-parse', '--verify', `origin/${branch}`) && !yes('merge-base', '--is-ancestor', `origin/${branch}`, 'HEAD'))
  stop(`GitHub has newer work on ${branch}. First: git pull`);

// The top part of CHANGELOG.md is this release: "Next", or its number if a release stopped halfway.
const log = readFileSync(file('CHANGELOG.md'), 'utf8'),
  [, title, body] = log.match(/^## (.+)\n([\s\S]*?)(?=^## |(?![\s\S]))/m) ?? stop('CHANGELOG.md has no "## Next".');
const notes = body.trim(),
  now = JSON.parse(readFileSync(file('package.json'), 'utf8')).version;
if (!notes) stop('CHANGELOG.md says nothing under "## Next" yet.');
const goesOn = title !== 'Next',
  [a, b, c] = now.split('.').map(Number);
const kind = asked ?? (urgent ? 'patch' : 'minor');
const version = goesOn ? now : ({ minor: `${a}.${b + 1}.0`, patch: `${a}.${b}.${c + 1}` }[kind] ?? kind);
if (!/^\d+\.\d+\.\d+$/.test(version)) stop(`"${version}" is not a version. Use minor, patch or a number like 1.2.3.`);
if (goesOn && !title.startsWith(`${now} `)) stop(`CHANGELOG.md starts with "${title}", but the app says ${now}.`);
const tag = `v${version}`;
if (yes('rev-parse', '--verify', `refs/tags/${tag}`))
  stop(
    goesOn
      ? `${version} is out already. Write what changed since under "## Next" in CHANGELOG.md.`
      : `${tag} exists already.`,
  );

console.log(
  `Chapter ${version}${goesOn ? ', going on where it stopped' : ''}, from ${branch}\n\n${notes}\n\n${git('log', '--format=  %h %s', 'origin/main..HEAD') || '  No new commits.'}\n`,
);
if (dry) process.exit();
if (!args.includes('--yes')) {
  if (!process.stdin.isTTY) stop('Add --yes to really go live.');
  const line = createInterface({ input: process.stdin, output: process.stdout }),
    said = await line.question(`Type ${version} to put this live: `);
  line.close();
  if (said.trim() !== version) stop('Nothing happened.');
}

if (!goesOn) {
  const day = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date());
  writeFileSync(file('CHANGELOG.md'), log.replace('## Next\n', `## ${version} (${day})\n`));
  writeFileSync(
    file('package.json'),
    readFileSync(file('package.json'), 'utf8').replace(`"version": "${now}"`, `"version": "${version}"`),
  );
  git('commit', '--quiet', '--message', `release: ${version}`, '--', 'CHANGELOG.md', 'package.json');
}
const commit = git('rev-parse', 'HEAD');

// GitHub runs the checks, and visits the site once Cloudflare has put the commit there.
async function passed(on) {
  for (let i = 0; i < 90; i++, await wait(10)) {
    const [last] = JSON.parse(
      run(
        'gh',
        'run',
        'list',
        '--workflow',
        'ci.yml',
        '--branch',
        on,
        '--commit',
        commit,
        '--event',
        'push',
        '--limit',
        '1',
        '--json',
        'status,conclusion,url',
      ),
    );
    if (last?.status !== 'completed') continue;
    if (last.conclusion !== 'success') stop(`The checks on ${on} did not pass: ${last.url}`);
    return;
  }
  stop(`No answer from the checks on ${on} after a quarter of an hour. Run this again to go on.`);
}
git('push', '--quiet', 'origin', `HEAD:refs/heads/${branch}`);
console.log(urgent ? 'Waiting for the checks' : 'Waiting for the checks, and for staging');
await passed(branch);
git('push', '--quiet', 'origin', `${commit}:refs/heads/main`);
console.log('On its way to the live site');
await passed('main');
git('tag', '--annotate', tag, commit, '--message', `Chapter ${version}`);
git('push', '--quiet', 'origin', tag);
console.log(
  `Chapter ${version} is live. What changed: ${JSON.parse(run('gh', 'repo', 'view', '--json', 'url')).url}/releases/tag/${tag}`,
);
if (urgent) console.log('Now bring it back to staging: git switch staging && git merge origin/main && git push');
