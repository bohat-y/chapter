// Runs one finished build on this computer, the way Cloudflare would. Its groups stay in `disk`,
// so that another build can be started on the same ones.
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import workerd from 'workerd';
import { calls, chapter, config, here, root, service, unpack } from '../workerd.mjs';

const freePort = () =>
  new Promise((done) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });

// Only what a group needs: no AI, no statistics and no feedback, which live at Cloudflare.
export async function serve({ from = root, disk, port }) {
  port ??= await freePort();
  const build = unpack(from);
  const files = join(build.folder, 'files');
  mkdirSync(disk, { recursive: true });
  cpSync(join(build.made, 'assets'), files, { recursive: true });
  cpSync(here('browser/edge.js'), join(build.folder, 'edge.js'));
  const bindings = [
    calls('APP', 'chapter'),
    calls('FILES', 'files'),
    calls('ASSETS', 'edge', 'Files'),
    `(name = "WORKER_FIRST", json = "${JSON.stringify(build.workerFirst).replaceAll('"', '\\"')}")`,
  ];
  const edge = service('edge', { files: ['edge.js'], more: [`bindings = [${bindings.join(', ')}]`] });
  writeFileSync(
    join(build.folder, 'site.capnp'),
    config(
      [
        '(name = "files", disk = (writable = false))',
        edge,
        chapter('chapter', build, { bindings: [calls('ASSETS', 'edge', 'Files')] }),
      ],
      [`(name = "http", address = "127.0.0.1:${port}", http = (), service = "edge")`],
    ),
  );

  let said = '';
  const child = spawn(workerd.default, [
    'serve',
    '--experimental',
    `--directory-path=disk=${disk}`,
    `--directory-path=files=${files}`,
    join(build.folder, 'site.capnp'),
  ]);
  for (const out of [child.stdout, child.stderr]) out.on('data', (text) => (said = (said + text).slice(-4000)));
  const gone = new Promise((done) => child.on('exit', done));
  // Hard, or it would wait for every phone to hang up. What was answered is on the disk by then.
  const stop = () => (child.kill('SIGKILL'), gone);
  process.on('exit', () => child.kill('SIGKILL'));

  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 100 && child.exitCode === null; i++) {
    if (
      await fetch(url + 'api/health').then(
        (r) => r.ok,
        () => false,
      )
    )
      return { url, port, stop };
    await new Promise((r) => setTimeout(r, 100));
  }
  await stop();
  throw new Error(`The build in ${from} does not start.\n${said}`);
}
