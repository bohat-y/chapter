import { bindings, defineConfig, exports } from 'cf/config';

export default defineConfig(({ isPreview }) => ({
  worker: {
    name: 'chapter-council',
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
      ...(isPreview
        ? {}
        : {
            COUNCIL_ROOMS: bindings.durableObject({
              worker: 'chapter-council',
              exportName: 'CouncilRoom',
            }),
          }),
      ASSETS: bindings.assets(),
    },
    exports: {
      CouncilRoom: exports.durableObject({
        storage: 'sqlite',
      }),
    },
  },
}));
