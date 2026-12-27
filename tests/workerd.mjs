// The finished build as a service for workerd, the runtime that Cloudflare uses, on this computer.
// For tests/server/run.mjs and tests/browser/serve.mjs.
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const here = (name) => fileURLToPath(new URL(name, import.meta.url));

// A folder that is gone when the program ends, with the build in it.
export function unpack(from = root) {
  const made = join(from, '.cloudflare/output/v0/workers/default');
  const folder = mkdtempSync(join(tmpdir(), 'chapter-'));
  process.on('exit', () => rmSync(folder, { recursive: true, force: true }));
  cpSync(join(made, 'bundle/index.js'), join(folder, 'index.js'));
  cpSync(here('server/fakes.js'), join(folder, 'fakes.js'));
  const { exports, env, assets } = JSON.parse(readFileSync(join(made, 'worker.config.json'), 'utf8'));
  return {
    made,
    folder,
    exports: Object.entries(exports),
    env: Object.entries(env),
    workerFirst: assets.runWorkerFirst,
  };
}

const list = (items) => `[${items.join(', ')}]`;
export const service = (name, { files, more = [] }) =>
  `(name = "${name}", worker = (${[
    'compatibilityDate = "2026-11-12"',
    `modules = ${list(files.map((file) => `(name = "${file}", esModule = embed "${file}")`))}`,
    ...more,
  ].join(', ')}))`;
export const text = (name, value) => `(name = "${name}", text = "${value}")`;
export const calls = (name, service, entrypoint) =>
  `(name = "${name}", service = (name = "${service}"${entrypoint ? `, entrypoint = "${entrypoint}"` : ''}))`;

// Chapter itself, with groups of its own. `bindings` adds to what every one of them has;
// without `rooms` it is what a preview of the live site gets.
export function chapter(name, build, { bindings = [], rooms = true } = {}) {
  const classes = build.exports.filter(([, e]) => e.type === 'durable-object').map(([className]) => className);
  const objects = build.env.filter(([, b]) => b.type === 'durable-object');
  const limits = build.env.filter(([, b]) => b.type === 'rate-limit');
  const all = [
    ...(rooms
      ? objects.map(([key, b]) => `(name = "${key}", durableObjectNamespace = (className = "${b.exportName}"))`)
      : []),
    ...limits.map(([key]) => calls(key, 'fakes', 'Limit')),
    ...bindings,
  ];
  return service(name, {
    files: ['index.js'],
    more: [
      `durableObjectNamespaces = ${list(classes.map((c) => `(className = "${c}", uniqueKey = "${name}-${c}", enableSql = true)`))}`,
      'durableObjectStorage = (localDisk = "disk")',
      `bindings = ${list(all)}`,
    ],
  });
}

// Durable Objects keep SQL only on a disk.
export const config = (services, sockets = []) => `using Workerd = import "/workerd/workerd.capnp";
const config :Workerd.Config = (
  sockets = ${list(sockets)},
  services = [
    (name = "disk", disk = (writable = true)),
    ${[service('fakes', { files: ['fakes.js'] }), ...services].join(',\n    ')}
  ]
);
`;
