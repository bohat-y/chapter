// Draws the planet with plain WebGL. Owns the camera (longitude/latitude it faces, zoom),
// drag with momentum, and flights to a place; the component places its pins with project().
import { buildPlanet, buildClouds, sunVector, toVector } from './planet.js';
import { LAND } from './land.js';

const VERTEX = `
attribute vec3 position, normal, color;
uniform mat3 turn;
uniform vec3 view; // scale x, scale y, camera distance
varying vec3 vColor, vNormal, vWorld;
varying float vRim;
void main() {
  vec3 p = turn * position, n = turn * normal;
  float w = view.z - p.z;
  gl_Position = vec4(p.x * view.x * view.z, p.y * view.y * view.z, (w - view.z) * 0.4 * w, w);
  vColor = color; vNormal = n; vWorld = p;
  vRim = pow(max(0.0, 1.0 - max(0.0, normalize(p).z)), 2.6);
}`;
const FRAGMENT = `
precision mediump float;
varying vec3 vColor, vNormal, vWorld;
varying float vRim;
uniform vec3 sun, haze;
void main() {
  vec3 up = normalize(vWorld);
  float day = smoothstep(-0.22, 0.3, dot(up, sun));
  // A fixed studio light keeps the facets readable; the real sun decides day and night.
  float studio = max(0.0, dot(vNormal, normalize(vec3(-0.45, 0.62, 0.72))));
  float lit = max(0.0, dot(vNormal, sun));
  vec3 daylight = vColor * (0.56 + 0.34 * studio + 0.24 * lit) * vec3(1.03, 1.0, 0.96);
  vec3 night = (vColor * vec3(0.62, 0.59, 0.5) + vec3(0.05, 0.03, 0.01)) * (0.72 + 0.5 * studio);
  vec3 c = mix(night, daylight, day);
  c = mix(c, haze * (0.35 + 0.65 * day), vRim * 0.62);
  gl_FragColor = vec4(min(c, 1.0), 1.0);
}`;

const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const RAD = Math.PI / 180;

export function createGlobe(canvas, { onFrame, onIdle, haze = [0.97, 0.94, 0.87], spin = true, pace = () => 1, start = { lat: 20, lon: 10 } } = {}) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const compile = (type, source) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  gl.useProgram(program);
  const at = (name) => gl.getUniformLocation(program, name);
  const u = { turn: at('turn'), view: at('view'), sun: at('sun'), haze: at('haze') };
  const shapes = [buildPlanet(bytes(LAND)), buildClouds()].map((data) => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return { buffer, count: data.length / 9 };
  });
  for (const [i, name] of ['position', 'normal', 'color'].entries()) {
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    u[name] = [location, i * 12];
  }
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.uniform3fv(u.haze, haze);

  const camera = { lat: start.lat, lon: start.lon, zoom: 1, distance: 5 };
  let velocity = [0, 0];
  let flight = null;
  let turning = spin;
  let drag = null;
  let raf = 0;
  let last = 0;
  let drift = 0;
  let intro = 0;
  let size = { width: 1, height: 1, radius: 1 };

  // World → view: first turn the chosen longitude to the front, then tip its latitude level.
  const rotation = (extra = 0) => {
    const a = -(camera.lon - extra) * RAD, b = camera.lat * RAD;
    const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
    return [ca, sb * sa, -cb * sa, 0, cb, sb, sa, -sb * ca, cb * ca];
  };
  const apply = (m, [x, y, z]) => [m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z];

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    size = { width: r.width, height: r.height, radius: Math.min(r.width, r.height) * 0.43 };
    gl.viewport(0, 0, canvas.width, canvas.height);
    wake();
  }

  // Screen position of a place, and whether it faces us.
  function project(lat, lon, height = 1.02) {
    const p = apply(rotation(), toVector(lat, lon).map((n) => n * height));
    const s = (size.radius * camera.zoom * camera.distance) / (camera.distance - p[2]);
    return { x: size.width / 2 + p[0] * s, y: size.height / 2 - p[1] * s, facing: p[2], visible: p[2] > 0.24 };
  }

  function draw(now) {
    const m = rotation();
    const s = size.radius * camera.zoom * (0.86 + 0.14 * intro);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform3f(u.view, (s * 2) / size.width, (s * 2) / size.height, camera.distance);
    gl.uniform3fv(u.sun, apply(m, sunVector()));
    shapes.forEach(({ buffer, count }, i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      for (const name of ['position', 'normal', 'color']) gl.vertexAttribPointer(u[name][0], 3, gl.FLOAT, false, 36, u[name][1]);
      gl.uniformMatrix3fv(u.turn, false, i ? rotation(drift) : m);
      gl.drawArrays(gl.TRIANGLES, 0, count);
    });
    onFrame?.(now);
  }

  const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
  function frame(now) {
    raf = 0;
    const real = Math.min(48, now - (last || now - 16)), dt = real * pace();
    last = now;
    let moving = false;
    if (intro < 1) {
      intro = Math.min(1, intro + dt / 900);
      moving = true;
    }
    if (flight) {
      const t = Math.min(1, ((now - flight.at) * pace()) / flight.time);
      const k = ease(t);
      camera.lat = flight.from.lat + (flight.to.lat - flight.from.lat) * k;
      camera.lon = flight.from.lon + (flight.to.lon - flight.from.lon) * k;
      camera.zoom = flight.from.zoom + (flight.to.zoom - flight.from.zoom) * k - Math.sin(Math.PI * k) * flight.lift;
      if (t === 1) flight = null;
      moving = true;
    } else if (drag) moving = true;
    else if (Math.hypot(...velocity) > 0.004) {
      camera.lon += velocity[0] * dt;
      camera.lat = clamp(camera.lat + velocity[1] * dt, -72, 72);
      velocity = velocity.map((v) => v * Math.pow(0.994, dt));
      moving = true;
    } else if (turning) {
      camera.lon -= dt * 0.0032;
      moving = true;
    }
    if (turning) drift += dt * 0.0011;
    draw(now);
    if (moving && !document.hidden) wake();
    else {
      last = 0;
      onIdle?.();
    }
  }
  const wake = () => (raf ||= requestAnimationFrame(frame));

  // Dragging: the ground follows the finger, and keeps going a little when let go.
  const down = (e) => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button)) return;
    canvas.setPointerCapture(e.pointerId);
    flight = null;
    velocity = [0, 0];
    drag = { x: e.clientX, y: e.clientY, at: performance.now(), moved: 0 };
    wake();
  };
  const move = (e) => {
    if (!drag || !e.isPrimary) return;
    const now = performance.now(), dt = Math.max(1, now - drag.at);
    const k = 57.3 / (size.radius * camera.zoom);
    const dx = -(e.clientX - drag.x) * k / Math.max(0.35, Math.cos(camera.lat * RAD)), dy = (e.clientY - drag.y) * k;
    camera.lon += dx;
    camera.lat = clamp(camera.lat + dy, -72, 72);
    velocity = [velocity[0] * 0.6 + (dx / dt) * 0.4, velocity[1] * 0.6 + (dy / dt) * 0.4];
    drag = { x: e.clientX, y: e.clientY, at: now, moved: drag.moved + Math.hypot(dx, dy) };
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
  observer.observe(canvas);
  resize();

  return {
    camera,
    project,
    wake,
    get turning() {
      return turning;
    },
    setTurning(value) {
      turning = value;
      wake();
    },
    turnBy(lon, lat = 0) {
      this.flyTo(clamp(camera.lat + lat, -72, 72), camera.lon + lon, { zoom: camera.zoom, time: 420, lift: 0 });
    },
    flyTo(lat, lon, { zoom = 1.12, time, lift } = {}) {
      let to = lon;
      while (to - camera.lon > 180) to -= 360;
      while (to - camera.lon < -180) to += 360;
      const far = Math.hypot(to - camera.lon, lat - camera.lat);
      velocity = [0, 0];
      if (!spin) Object.assign(camera, { lat, lon: to, zoom });
      else flight = { from: { ...camera }, to: { lat, lon: to, zoom }, at: performance.now(), time: time ?? clamp(500 + far * 7, 650, 1500), lift: lift ?? Math.min(0.16, far / 700) };
      wake();
    },
    destroy() {
      cancelAnimationFrame(raf);
      listeners.abort();
      observer.disconnect();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
