export function drawingSvg(strokes, labels = false) {
  const paths = (strokes || [])
    .map(
      (s) =>
        `<path d="${s.points.map((p, i) => `${i ? 'L' : 'M'}${(p[0] * 400).toFixed(2)},${(p[1] * 240).toFixed(2)}`).join(' ')}" fill="none" stroke="${['#293d35', '#8e4145', '#8b9365', '#a58255'].includes(s.color) ? s.color : '#293d35'}" stroke-width="${s.width === 5 ? 5 : 2.5}" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join('');
  return `<svg class="sketch-preview" viewBox="0 0 400 240" role="img" aria-label="A shared drawing">${paths}${labels ? '<text x="118" y="128" text-anchor="middle">belief</text><text x="282" y="128" text-anchor="middle">belonging</text>' : ''}</svg>`;
}
export function createDrawing(canvas, initial = []) {
  const ctx = canvas.getContext('2d');
  const strokes = structuredClone(initial);
  let active = null,
    color = '#293d35',
    width = 2.5;
  function paint() {
    const r = canvas.getBoundingClientRect(),
      dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    ctx.scale(dpr, dpr);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of strokes) {
      ctx.strokeStyle = s.color;
      ctx.lineWidth = (s.width * r.width) / 400;
      ctx.beginPath();
      s.points.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0] * r.width, p[1] * r.height));
      if (s.points.length === 1) {
        ctx.lineTo(s.points[0][0] * r.width + 0.1, s.points[0][1] * r.height + 0.1);
      }
      ctx.stroke();
    }
    const hint = canvas.parentElement.querySelector('.draw-hint');
    if (hint) hint.hidden = strokes.length > 0;
  }
  const point = (e) => {
    const r = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
      Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    ];
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (strokes.length >= 100) return;
    canvas.setPointerCapture(e.pointerId);
    active = { color, width, points: [point(e)] };
    strokes.push(active);
    paint();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!active || active.points.length >= 1900 || strokes.reduce((n, s) => n + s.points.length, 0) >= 7900) return;
    const p = point(e),
      last = active.points.at(-1);
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.003) return;
    active.points.push(p);
    paint();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    canvas.addEventListener(type, () => {
      active = null;
    });
  const observer = new ResizeObserver(paint);
  observer.observe(canvas);
  requestAnimationFrame(paint);
  return {
    get strokes() {
      return structuredClone(strokes);
    },
    setColor: (c) => (color = c),
    setWidth: (w) => (width = w),
    undo: () => {
      strokes.pop();
      paint();
    },
    clear: () => {
      strokes.length = 0;
      paint();
    },
    destroy: () => observer.disconnect(),
  };
}
