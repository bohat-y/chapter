// Runs one finished build on this computer, the way Cloudflare would. Its groups stay in `disk`,
// so that another build can be started on the same ones.
import { spawn } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import workerd from 'workerd';

const here = (name) => fileURLToPath(new URL(name, import.meta.url));
export const root = fileURLToPath(new URL('..', import.meta.url));
export const freePort = () =>
  new Promise((done) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => done(port));
    });
  });

// Only what a group needs: no AI, no statistics and no feedback, which live at Cloudflare.
const config = (port, build) => {
  const classes = Object.entries(build.exports)
    .filter(([, e]) => e.type === 'durable-object')
    .map(([name]) => name);
  const rooms = Object.entries(build.env).filter(([, b]) => b.type === 'durable-object');
  const limits = Object.entries(build.env).filter(([, b]) => b.type === 'rate-limit');
  return `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  sockets = [(name = "http", address = "127.0.0.1:${port}", http = (), service = "door")],
  services = [
    (name = "disk", disk = (writable = true)),
    (name = "files", disk = (writable = false)),
    (name = "door", worker = (compatibilityDate = "${build.compatibilityDate}", modules = [(name = "door.js", esModule = embed "door.js")],
      bindings = [(name = "APP", service = "chapter"), (name = "FILES", service = "files")])),
    (name = "limiter", worker = (compatibilityDate = "${build.compatibilityDate}", modules = [(name = "limit.js", esModule = embed "limit.js")])),
    (name = "chapter", worker = (compatibilityDate = "${build.compatibilityDate}", modules = [(name = "index.js", esModule = embed "index.js")],
      durableObjectNamespaces = [${classes.map((c) => `(className = "${c}", uniqueKey = "chapter-${c}", enableSql = true)`).join(', ')}],
      durableObjectStorage = (localDisk = "disk"),
      bindings = [${[...rooms.map(([name, b]) => `(name = "${name}", durableObjectNamespace = (className = "${b.exportName}"))`), ...limits.map(([name]) => `(name = "${name}", service = (name = "limiter", entrypoint = "CreationLimit"))`)].join(', ')}]))
  ]
);
`;
};

export async function serve({ from = root, disk, port }) {
  const made = join(from, '.cloudflare/output/v0/workers/default');
  const side = mkdtempSync(join(tmpdir(), 'chapter-serve-'));
  mkdirSync(disk, { recursive: true });
  cpSync(join(made, 'assets'), join(side, 'files'), { recursive: true });
  cpSync(join(made, 'bundle/index.js'), join(side, 'index.js'));
  cpSync(here('door.runtime.js'), join(side, 'door.js'));
  cpSync(here('limit.runtime.js'), join(side, 'limit.js'));
  writeFileSync(
    join(side, 'site.capnp'),
    config(port, JSON.parse(readFileSync(join(made, 'worker.config.json'), 'utf8'))),
  );
  let said = '';
  const child = spawn(
    workerd.default,
    [
      'serve',
      '--experimental',
      `--directory-path=disk=${disk}`,
      `--directory-path=files=${join(side, 'files')}`,
      join(side, 'site.capnp'),
    ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  for (const out of [child.stdout, child.stderr]) out.on('data', (d) => (said = (said + d).slice(-4000)));
  const gone = new Promise((done) => child.on('exit', done));
  // Hard, or it would wait for every phone to hang up. What was answered is on the disk by then.
  const stop = async () => {
    child.kill('SIGKILL');
    await gone;
  };
  process.on('exit', () => {
    child.kill('SIGKILL');
    rmSync(side, { recursive: true, force: true });
  });
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 100 && child.exitCode === null; i++) {
    if (
      await fetch(url + 'api/health').then(
        (r) => r.ok,
        () => false,
      )
    )
      return { url, stop };
    await new Promise((r) => setTimeout(r, 100));
  }
  child.kill('SIGKILL');
  throw new Error(`The build in ${from} does not start.\n${said}`);
}
