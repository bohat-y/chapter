import { bindings, defineConfig, exports } from 'cf/config';

// One Worker, two environments selected by `--mode`:
//   (default / production) → chapter-council  — real users, production DO
//   --mode staging         → chapter-staging  — isolated worker with its OWN DO
// The DO binding follows the Worker name, so staging gets a separate namespace
// (isolated data). Tester previews should be deployed with `--mode staging`
// (`cf previews deploy --mode staging`) so they use staging's DO, never prod's.
export default defineConfig(({ mode, isPreview }) => {
  const isStaging = mode === 'staging';
  const name = isStaging ? 'chapter-staging' : 'chapter-council';
  // A preview of production must never touch the production DO. Production itself,
  // staging, and staging's previews each bind their own (isolated) DO; a prod
  // preview gets none (deploy tester previews with `--mode staging`).
  const bindRooms = isStaging || !isPreview;
  return {
    worker: {
      name,
      compatibilityDate: '2026-11-12',
      entrypoint: 'worker/index.js',
      observability: {
        enabled: true,
        redactQueryString: true,
        logs: { enabled: true, invocationLogs: false, headSamplingRate: 1 },
        traces: { enabled: true, headSamplingRate: 0.1 },
        issues: { enabled: true },
      },
      assets: {
        notFoundHandling: 'single-page-application',
        runWorkerFirst: ['/api/*'],
      },
      env: {
        ROOM_CREATION: bindings.rateLimit({ namespace: '241126', simple: { limit: 10, period: 60 } }),
        SCAN_LIMIT: bindings.rateLimit({ namespace: '241216', simple: { limit: 6, period: 60 } }),
        AI: bindings.ai({ dev: { remote: true } }),
        // Binds to this env's own Worker, so staging resolves to its own DO namespace.
        ...(bindRooms
          ? {
              COUNCIL_ROOMS: bindings.durableObject({
                worker: name,
                exportName: 'CouncilRoom',
              }),
            }
          : {}),
        ASSETS: bindings.assets(),
      },
      exports: {
        CouncilRoom: exports.durableObject({
          storage: 'sqlite',
        }),
      },
    },
  };
});
