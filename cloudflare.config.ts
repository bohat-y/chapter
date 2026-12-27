import { bindings, defineConfig, exports } from 'cf/config';
import { IDEAS_DB } from './scripts/ideas-db.mjs';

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
        runWorkerFirst: ['/api/*', '/'], // `/` for worker/listing.js
      },
      env: {
        ROOM_CREATION: bindings.rateLimit({ namespace: '241126', simple: { limit: 10, period: 60 } }),
        SCAN_LIMIT: bindings.rateLimit({ namespace: '241216', simple: { limit: 6, period: 60 } }),
        PHOTO_LIMIT: bindings.rateLimit({ namespace: '241226', simple: { limit: 40, period: 60 } }),
        IDEA_LIMIT: bindings.rateLimit({ namespace: '241225', simple: { limit: 5, period: 60 } }),
        HANDOVER_LIMIT: bindings.rateLimit({ namespace: '241227', simple: { limit: 12, period: 60 } }), // guessing a code
        // For everything together, in worker/budget.js: 80% of the storage may be photos.
        STORAGE_MB: bindings.text('1000'),
        AI_NEURONS_A_DAY: bindings.text('9000'), // Cloudflare gives 10,000 a day for free
        STATS: bindings.analyticsEngineDataset({ name: isStaging ? 'chapter_staging' : 'chapter' }),
        SITE: bindings.text(isStaging ? 'staging' : 'live'), // whose ideas these are, in the one database for both
        // Only scripts/dev.mjs turns this off, for someone who is not signed in to Cloudflare.
        ...(process.env.CHAPTER_AI === '0' ? {} : { AI: bindings.ai({ dev: { remote: true } }) }),
        // Binds to this env's own Worker, so staging resolves to its own DO namespace.
        ...(bindRooms
          ? {
              COUNCIL_ROOMS: bindings.durableObject({
                worker: name,
                exportName: 'CouncilRoom',
              }),
              BUDGET: bindings.durableObject({ worker: name, exportName: 'Budget' }),
              WORLD: bindings.durableObject({ worker: name, exportName: 'World' }),
              HANDOVER: bindings.durableObject({ worker: name, exportName: 'Handover' }),
              // On your own computer this is a local copy, never the real one.
              IDEAS: bindings.d1(IDEAS_DB),
            }
          : {}),
        ASSETS: bindings.assets(),
      },
      exports: {
        CouncilRoom: exports.durableObject({
          storage: 'sqlite',
        }),
        Budget: exports.durableObject({ storage: 'sqlite' }),
        World: exports.durableObject({ storage: 'sqlite' }),
        Handover: exports.durableObject({ storage: 'sqlite' }),
      },
    },
  };
});
