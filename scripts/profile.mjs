// Performance profile of a running dev preview (`pnpm dev`).
// node scripts/profile.mjs [url] [outDir]
// For desktop and a 4×-throttled phone it records a Chrome trace (open it in DevTools → Performance →
// Load profile, or ui.perfetto.dev, for flame charts), samples the JS heap and DOM size, measures
// frame intervals, runs a re-render leak check, and writes summary.json.
// Needs a Playwright install; set PLAYWRIGHT_PATH to its package directory if it isn't resolvable.
import { writeFileSync, readFileSync } from 'node:fs';
const { chromium } = await import(
  process.env.PLAYWRIGHT_PATH ? `${process.env.PLAYWRIGHT_PATH}/index.mjs` : 'playwright'
);
const url = process.argv[2] || 'http://127.0.0.1:4174/';
const out = process.argv[3] || 'profile';
const identity = JSON.stringify({
  id: 'profile-0000-identity',
  token: 'profile-token-'.padEnd(72, '0'),
  name: 'Pat',
  persona: 'lewis',
});
const categories = [
  'devtools.timeline',
  'disabled-by-default-devtools.timeline',
  'disabled-by-default-devtools.timeline.frame',
  'toplevel',
  'v8.execute',
  'blink.user_timing',
  'disabled-by-default-v8.cpu_profiler',
  'gpu',
  'viz',
];
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || undefined });
const summary = {};

// Self time per function from the sampled CPU profile embedded in the trace.
function cpuSelfTime(events) {
  const nodes = new Map(),
    self = new Map();
  for (const e of events) {
    if (e.name !== 'ProfileChunk') continue;
    const p = e.args?.data?.cpuProfile;
    if (!p) continue;
    for (const n of p.nodes || []) nodes.set(n.id, n.callFrame);
    const deltas = e.args.data.timeDeltas || [];
    (p.samples || []).forEach((id, i) => self.set(id, (self.get(id) || 0) + (deltas[i] || 0)));
  }
  const byFn = new Map();
  for (const [id, us] of self) {
    const f = nodes.get(id);
    if (!f) continue;
    const file = (f.url || '').split('/').pop().replace(/\?.*$/, '') || '(native)';
    const key = `${f.functionName || '(anonymous)'} · ${file}${f.lineNumber >= 0 ? ':' + (f.lineNumber + 1) : ''}`;
    byFn.set(key, (byFn.get(key) || 0) + us);
  }
  // Percentages are of busy time: idle samples are left out.
  const busy = [...byFn].filter(([k]) => !k.startsWith('(idle)')),
    total = busy.reduce((a, [, us]) => a + us, 0) || 1;
  return busy
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .map(([k, us]) => ({ fn: k, ms: +(us / 1000).toFixed(1), pct: +((100 * us) / total).toFixed(1) }));
}
// Main-thread time by trace event name (Layout, UpdateLayoutTree, Paint, FunctionCall, GPU tasks…).
function eventTotals(events) {
  const pid = events.find((e) => e.name === 'TracingStartedInBrowser')?.args?.data?.frames?.[0]?.processId;
  const totals = new Map();
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur) continue;
    if (
      ![
        'Layout',
        'UpdateLayoutTree',
        'Paint',
        'PrePaint',
        'Layerize',
        'Commit',
        'FunctionCall',
        'FireAnimationFrame',
        'RunTask',
        'GPUTask',
        'MajorGC',
        'MinorGC',
        'V8.GC_SCAVENGER',
        'ParseHTML',
        'HitTest',
      ].includes(e.name)
    )
      continue;
    if (e.name !== 'GPUTask' && pid && e.pid !== pid) continue;
    const t = totals.get(e.name) || { count: 0, ms: 0 };
    t.count++;
    t.ms += e.dur / 1000;
    totals.set(e.name, t);
  }
  return Object.fromEntries(
    [...totals].sort((a, b) => b[1].ms - a[1].ms).map(([k, v]) => [k, { count: v.count, ms: +v.ms.toFixed(1) }]),
  );
}

for (const [view, width, height, scale, throttle] of [
  ['desktop', 1440, 900, 2, 1],
  ['mobile', 390, 844, 3, 4],
]) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: scale,
    isMobile: view === 'mobile',
    hasTouch: view === 'mobile',
  });
  await page.addInitScript((v) => localStorage.setItem('chapter.identity', v), identity);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await page.goto(url, { waitUntil: 'networkidle' });
  // A first visit asks for a name before joining.
  if (await page.locator('#welcome-form').count()) {
    await page.fill('#welcome-form [name=name]', 'Pat');
    await page.click('#welcome-form [type=submit]');
  }
  await page.waitForTimeout(3000);
  if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  const metrics = async () =>
    Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  await cdp.send('HeapProfiler.collectGarbage');
  const before = await metrics();
  // Frame intervals from requestAnimationFrame during the scenario (long frames = jank).
  await page.evaluate(() => {
    window.__frames = [];
    let last = performance.now();
    const tick = (t) => {
      window.__frames.push(t - last);
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const heap = [];
  const sampler = setInterval(async () => {
    try {
      heap.push(+((await metrics()).JSHeapUsedSize / 1048576).toFixed(2));
    } catch {}
  }, 500);
  const tracePath = `${out}/trace-${view}.json`;
  await browser.startTracing(page, { path: tracePath, categories });
  const t0 = Date.now();
  // Scenario: idle, browse notes, scroll, write, select someone, idle.
  await page.waitForTimeout(4000);
  for (const i of [0, 1, 2]) {
    const box = await page.locator('article[data-note]').nth(i).boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
      await page.waitForTimeout(700);
    }
  }
  await page.locator('#notebook-scroll').evaluate((el) => el.scrollBy({ top: 400, behavior: 'smooth' }));
  await page.waitForTimeout(1200);
  await page.locator('#notebook-scroll').evaluate((el) => el.scrollBy({ top: -400, behavior: 'smooth' }));
  await page.waitForTimeout(1200);
  await page.click('[data-action=compose]');
  await page.waitForTimeout(500);
  await page.keyboard.type('A thought worth keeping.', { delay: 40 });
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  await page.click('.companion >> nth=1');
  await page.waitForTimeout(1500);
  await page.click('.companion >> nth=1');
  await page.waitForTimeout(2500);
  const seconds = (Date.now() - t0) / 1000;
  await browser.stopTracing();
  clearInterval(sampler);
  const after = await metrics();
  const frames = await page.evaluate(() => window.__frames.slice(1)),
    sortedFrames = [...frames].sort((a, b) => a - b);
  const events = JSON.parse(readFileSync(tracePath, 'utf8')).traceEvents;
  // Leak check: switch the question view back and forth to re-render the notebook, then compare heap and DOM.
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await cdp.send('HeapProfiler.collectGarbage');
  const snapshot = async () => {
    const m = await metrics();
    return { heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(2), nodes: m.Nodes, listeners: m.JSEventListeners };
  };
  const leakBefore = await snapshot();
  for (let i = 0; i < 30; i++) {
    await page.click(`[data-mode=${['one', 'all'][i % 2]}]`);
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(500);
  await cdp.send('HeapProfiler.collectGarbage');
  const leakAfter = await snapshot();
  summary[view] = {
    seconds: +seconds.toFixed(1),
    cpuThrottle: throttle,
    frames: {
      count: frames.length,
      medianMs: +sortedFrames[Math.floor(frames.length / 2)].toFixed(1),
      p95Ms: +sortedFrames[Math.floor(frames.length * 0.95)].toFixed(1),
      over50ms: frames.filter((f) => f > 50).length,
    },
    perSecond: {
      scriptMs: +(((after.ScriptDuration - before.ScriptDuration) * 1000) / seconds).toFixed(1),
      taskMs: +(((after.TaskDuration - before.TaskDuration) * 1000) / seconds).toFixed(1),
      layouts: +((after.LayoutCount - before.LayoutCount) / seconds).toFixed(1),
      styleRecalcs: +((after.RecalcStyleCount - before.RecalcStyleCount) / seconds).toFixed(1),
    },
    heapMB: { start: heap[0], end: heap.at(-1), max: Math.max(...heap), samples: heap },
    leakCheck: { before: leakBefore, after: leakAfter },
    mainThread: eventTotals(events),
    cpuSelfTime: cpuSelfTime(events),
  };
  console.log(
    `${view}: frames median ${summary[view].frames.medianMs} ms, p95 ${summary[view].frames.p95Ms} ms, script ${summary[view].perSecond.scriptMs} ms/s, layouts ${summary[view].perSecond.layouts}/s, heap ${summary[view].heapMB.max} MB`,
  );
  await page.close();
}
writeFileSync(`${out}/summary.json`, JSON.stringify(summary, null, 2));
await browser.close();
