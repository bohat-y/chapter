// The globe as a model on a table: the planet, the rings that hold it, and its foot. Owns the
// camera (longitude/latitude it faces, zoom), drag with momentum, and flights to a place; the
// component places its pins with project().
import { buildPlanet, buildClouds, sunVector, toVector } from './planet.js';
import { meridian, cradle, hoop, foot, train, table, FLOOR, REACH } from './gimbal.js';
import { M, painter, lampAt } from './lowpoly/draw.js';
import { LAND } from './land.js';

const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const RAD = Math.PI / 180;
const TALL = 1.4; // to the knob on top
const EYE = [1.05, 6.4]; // how far above the globe's middle you look from, and from how far away

export function createGlobe(
  canvas,
  { onFrame, onIdle, spin = true, pace = () => 1, room, start = { lat: 20, lon: 10 } } = {},
) {
  const brush = painter(canvas);
  if (!brush) return null;
  const parts = { clouds: buildClouds(), meridian: meridian(), cradle: cradle(), foot: foot() };
  // Night and the sun follow the clock for as long as the map is open.
  const OFTEN = 6e5;
  let told = 0;
  function tell() {
    const now = new Date();
    told = +now;
    parts.planet = buildPlanet(bytes(LAND));
    parts.hoop = hoop(sunVector(now), sunVector(new Date(told + 91 * 864e5), now));
  }
  tell();
  const wheels = train();

  const camera = { lat: start.lat, lon: start.lon, zoom: 1 };
  let velocity = [0, 0];
  let swing = 0,
    swung = 0; // the outer ring lags behind your hand, then settles
  let flight = null;
  let turning = spin;
  let drag = null;
  let raf = 0;
  let last = 0;
  let drift = 0;
  let intro = 0;
  let size = { width: 1, height: 1, radius: 1, x: 0, y: 0 };

  function resize() {
    const r = canvas.parentElement.getBoundingClientRect(),
      width = r.width,
      height = r.height;
    if (!width || !height) return;
    // It fills the part of the picture that is free, from the knob on top to the front of its
    // foot; the table goes on to the edge of the picture.
    const free = { left: 0, right: width, top: 0, bottom: height, ...room?.() },
      wide = free.right - free.left,
      high = free.bottom - free.top;
    const radius = Math.min(wide / 2 / 1.35, high / (TALL + REACH), 330);
    size = {
      width,
      height,
      radius,
      x: (free.left + free.right) / 2,
      y: free.bottom - REACH * radius - Math.max(0, high - (TALL + REACH) * radius) * 0.42,
    };
    brush.fit(width, height, Math.min(devicePixelRatio || 1, width > 700 ? 1.6 : 2));
    const edge = (height - size.y) / radius + EYE[0],
      front = EYE[1] - ((EYE[0] - FLOOR) * EYE[1]) / edge;
    parts.table = table((Math.max(size.x, width - size.x) * 2.4) / radius, front + 0.3);
    raf ? cancelAnimationFrame(raf) : 0;
    raf = 0;
    frame(performance.now()); // a resized canvas is empty: never let that be seen
  }

  const scale = () => size.radius * camera.zoom * (0.94 + 0.06 * intro);
  const place = () => {
    const s = scale(),
      whole = M.all(M.move(size.x, -size.y, 0), M.size(s));
    const ring = M.mul(whole, M.ry(swing)),
      poles = M.mul(ring, M.rx(camera.lat * RAD));
    return {
      whole,
      ring,
      poles,
      globe: M.mul(poles, M.ry(-camera.lon * RAD)),
      eye: [size.x, -size.y + EYE[0] * size.radius, EYE[1] * size.radius],
    };
  };

  // Screen position of a place, and whether it faces us.
  function project(lat, lon, height = 1.02) {
    const { globe, eye } = place(),
      v = toVector(lat, lon);
    const p = M.at(globe, ...v.map((n) => n * height)),
      o = M.at(globe, 0, 0, 0),
      n = p.map((a, i) => a - o[i]),
      to = eye.map((a, i) => a - p[i]);
    const facing = (n[0] * to[0] + n[1] * to[1] + n[2] * to[2]) / (Math.hypot(...n) * Math.hypot(...to));
    const w = (eye[2] - p[2]) / eye[2];
    return { x: eye[0] + (p[0] - eye[0]) / w, y: -(eye[1] + (p[1] - eye[1]) / w), facing, visible: facing > 0.3 };
  }

  function draw(now) {
    if (brush.lost()) return;
    const { whole, ring, poles, globe, eye } = place(),
      s = scale(),
      r = size.radius;
    const list = [
      [parts.planet, globe, 'planet'],
      [parts.hoop, globe, 'hoop'],
      [parts.meridian, poles],
      [parts.cradle, ring],
      [parts.foot, whole],
    ];
    for (const w of wheels) list.push([w.shape, M.all(whole, M.move(w.x, w.y, w.z), M.ry(w.turned(camera.lon * RAD)))]);
    const light = { dark: 0.72, blur: 1.6, push: 0.02 * s };
    brush.clear();
    brush.lamp(
      [...list, [parts.clouds, M.mul(poles, M.ry((drift - camera.lon) * RAD))]],
      lampAt([size.x, -size.y - 0.35 * r, 0], 2.1 * r, 2.3 * r, 3.6 * r),
      1024,
    );
    brush.blob(M.all(whole, M.move(0.62, -0.3, -1.04), M.size(3.7)), eye, 0.2); // its shadow on the wall
    brush.mesh(parts.table, whole, eye, light);
    for (const [shape, at, live] of list) brush.mesh(shape, at, eye, { ...light, live });
    brush.mesh(parts.clouds, M.mul(poles, M.ry((drift - camera.lon) * RAD)), eye, { ...light, dark: 0.3 });
    onFrame?.(now);
  }

  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  function frame(now) {
    raf = 0;
    const real = clamp(now - (last || now - 16), 1, 48),
      dt = real * pace();
    const before = camera.lon;
    last = now;
    let moving = false;
    if (intro < 1) {
      intro = spin ? Math.min(1, intro + dt / 900) : 1;
      moving = true;
    }
    if (flight) {
      const t = Math.min(1, ((now - flight.at) * pace()) / flight.time);
      const k = ease(t);
      camera.lat = flight.from.lat + (flight.to.lat - flight.from.lat) * k;
      camera.lon = flight.from.lon + (flight.to.lon - flight.from.lon) * k;
      camera.zoom = flight.from.zoom + (flight.to.zoom - flight.from.zoom) * k;
      if (t === 1) flight = null;
      moving = true;
    } else if (drag) moving = true;
    else if (Math.hypot(...velocity) > 0.004) {
      camera.lon += velocity[0] * dt;
      camera.lat = clamp(camera.lat + velocity[1] * dt, -60, 60);
      velocity = velocity.map((v) => v * Math.pow(0.994, dt));
      moving = true;
    } else if (turning) {
      camera.lon -= dt * 0.0032;
      moving = true;
    }
    if (turning) drift += dt * 0.0011;
    if (spin) {
      const pull = clamp(-((drag ? (drag.lon ?? before) : camera.lon) - before) / real, -0.4, 0.4) * 0.55;
      if (drag) drag.lon = camera.lon;
      for (let i = 0; i < 4; i++) {
        swung += ((pull - swing) * 34 - swung * 4.2) * (dt / 4000);
        swing += swung * (dt / 4000);
      }
      if (Math.abs(swing) + Math.abs(swung) > 0.002) moving = true;
      else swing = swung = 0;
    }
    if (!drag && !flight && Date.now() - told >= OFTEN) tell();
    draw(now);
    if (moving && !document.hidden) wake();
    else {
      last = 0;
      onIdle?.();
    }
  }
  const wake = () => (raf ||= requestAnimationFrame(frame));
  brush.again = wake;
  const clock = setInterval(wake, OFTEN);

  // Dragging: the ground follows the finger, and keeps going a little when let go.
  const down = (e) => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button)) return;
    canvas.setPointerCapture(e.pointerId);
    flight = null;
    velocity = [0, 0];
    drag = { x: e.clientX, y: e.clientY, at: performance.now(), lon: camera.lon };
    wake();
  };
  const move = (e) => {
    if (!drag || !e.isPrimary) return;
    const now = performance.now(),
      dt = Math.max(1, now - drag.at);
    const k = 57.3 / (size.radius * camera.zoom);
    const dx = (-(e.clientX - drag.x) * k) / Math.max(0.35, Math.cos(camera.lat * RAD)),
      dy = (e.clientY - drag.y) * k;
    camera.lon += dx;
    camera.lat = clamp(camera.lat + dy, -60, 60);
    velocity = [velocity[0] * 0.6 + (dx / dt) * 0.4, velocity[1] * 0.6 + (dy / dt) * 0.4];
    Object.assign(drag, { x: e.clientX, y: e.clientY, at: now });
  };
  const up = () => {
    if (!drag) return;
    if (performance.now() - drag.at > 80 || !spin) velocity = [0, 0];
    drag = null;
    wake();
  };
  const listeners = new AbortController();
  const on = (target, type, fn, options) => target.addEventListener(type, fn, { ...options, signal: listeners.signal });
  on(canvas, 'pointerdown', down);
  on(canvas, 'pointermove', move);
  on(canvas, 'pointerup', up);
  on(canvas, 'pointercancel', up);
  on(document, 'visibilitychange', () => document.hidden || wake());
  const observer = new ResizeObserver(resize);
  observer.observe(canvas.parentElement);
  resize();

  return {
    camera,
    project,
    wake,
    // Pixels from its middle to its edge, zoomed in or not.
    get radius() {
      return size.radius * camera.zoom;
    },
    get turning() {
      return turning;
    },
    setTurning(value) {
      turning = value;
      wake();
    },
    turnBy(lon, lat = 0) {
      this.flyTo(clamp(camera.lat + lat, -60, 60), camera.lon + lon, { zoom: camera.zoom, time: 420 });
    },
    flyTo(lat, lon, { zoom = 1, time } = {}) {
      let to = lon;
      while (to - camera.lon > 180) to -= 360;
      while (to - camera.lon < -180) to += 360;
      const far = Math.hypot(to - camera.lon, lat - camera.lat);
      velocity = [0, 0];
      if (!spin) Object.assign(camera, { lat, lon: to, zoom });
      else
        flight = {
          from: { ...camera },
          to: { lat, lon: to, zoom },
          at: performance.now(),
          time: time ?? clamp(500 + far * 7, 650, 1500),
        };
      wake();
    },
    destroy() {
      cancelAnimationFrame(raf);
      clearInterval(clock);
      listeners.abort();
      observer.disconnect();
      brush.end();
    },
  };
}
