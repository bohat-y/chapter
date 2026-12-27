// Drawing in WebGL for the low-poly people and the library: one warm lamp at the upper left,
// real shadows, and a pattern for each material.
const M = {
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++)
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  },
  move: (x, y, z = 0) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]),
  size: (x, y = x, z = x) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]),
  rx(a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  },
  ry(a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  },
  rz(a) {
    const c = Math.cos(a),
      s = Math.sin(a);
    return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  },
  all: (...m) => m.reduce(M.mul),
  // Light comes from the upper left; this lays a shape flat where its shadow falls on depth z.
  shadow: (z, far = 1) =>
    new Float32Array([
      1,
      0,
      0,
      0,
      0,
      1,
      0,
      0,
      0.625 * far,
      -0.861 * far,
      0,
      0,
      -0.625 * z * far,
      0.861 * z * far,
      z,
      1,
    ]),
  at: (m, x, y, z) => [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ],
};
const VERTEX = `
attribute vec3 position, normal, color, made;
uniform mat4 model; uniform mat3 turn; uniform vec3 eye; uniform vec2 size;
varying vec3 vColor, vNormal, vAt, vMade;
void main() {
  vec4 p = model * vec4(position, 1.0);
  float w = (eye.z - p.z) / eye.z;
  vec2 s = eye.xy * w + p.xy - eye.xy;
  gl_Position = vec4(s.x * 2.0 / size.x - w, s.y * 2.0 / size.y + w, 1.2857 * w - 0.45714, w);
  vColor = color; vNormal = turn * normal; vAt = p.xyz; vMade = made;
}`;
const FRAGMENT = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec3 vColor, vNormal, vAt, vMade;
uniform float kind, soft, dark, texel, push; uniform vec4 tint, cell; uniform sampler2D words, depths; uniform mat4 lamp; uniform vec4 flame;
float hash(vec2 p) { p = fract(p * vec2(0.1231, 0.4567) + 0.137); p += dot(p, p.yx + 19.19); return fract(p.x * p.y * 7.13); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float far(vec2 p) { return dot(texture2D(depths, p), vec4(1.0, 1.0 / 255.0, 1.0 / 65025.0, 0.0)); }
// How much of the lamp reaches this spot: sixteen looks into the picture the lamp has of the scene.
float lit(vec3 at) {
  vec3 q = (lamp * vec4(at, 1.0)).xyz * 0.5 + 0.5; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return 1.0; float n = 0.0;
  for (int i = 0; i < 4; i++) for (int j = 0; j < 4; j++) n += step(q.z - 0.004, far(q.xy + (vec2(i, j) - 1.5) * texel)); return n / 16.0;
}
void main() {
  if (kind > 2.5) { gl_FragColor = vec4(tint.rgb * tint.a, tint.a); return; }
  if (kind > 1.5) { float d = max(0.0, 1.0 - length(vColor.xy * 2.0 - 1.0)); float a = tint.a * d * d * (3.0 - 2.0 * d); gl_FragColor = vec4(tint.rgb * a, a); return; }
  vec3 n = gl_FrontFacing ? vNormal : -vNormal, L = vec3(-0.4676, 0.6623, 0.5854); float whole = length(n); n = whole > 0.0001 ? n / whole : vec3(0.0, 0.0, 1.0);
  if (kind > 0.5) { float a = texture2D(words, cell.xy + cell.zw * vColor.xy).a * tint.a, l = 0.93 + 0.1 * max(0.0, dot(n, L)); gl_FragColor = vec4(min(tint.rgb * l, 1.0) * a, a); return; }
  float shadow = dark > 0.0 ? mix(1.0, lit(vAt + n * push), dark) : 1.0;
  // Surfaces. Each pattern fades out before it gets too fine to draw.
  vec2 u = vMade.xy; float stuff = floor(vMade.z + 0.5), fine = max(length(dFdx(u)), length(dFdy(u)));
  #define SEEN(size) (1.0 - smoothstep(0.22, 0.5, fine / (size)))
  float t = 1.0, shine = 0.0, sharp = 12.0, wrap = 0.12; vec3 fleck = vec3(0.0);
  if (stuff < 0.5) t += (noise(u * 0.5) - 0.5) * 0.05 * SEEN(2.0);
  else if (stuff < 1.5) { wrap = 0.34; shine = 0.07; sharp = 9.0; t += (noise(u * 0.7) - 0.5) * 0.025; }
  else if (stuff < 2.5) { vec2 q = u / vec2(2.5, 2.1); float c = abs(fract(q.x) - 0.5), v = fract(q.y + c * 1.1), k = smoothstep(0.0, 0.3, v) * (1.0 - smoothstep(0.62, 1.0, v)) * (1.0 - smoothstep(0.34, 0.5, c)); t += (k - 0.5) * 0.3 * SEEN(2.2); }
  else if (stuff < 3.5) { vec2 q = u / 1.5; float k = sin(q.x * 6.283) * sin(q.y * 6.283); t += (k * 0.045 + (noise(vec2(u.x * 0.25, u.y * 2.2)) + noise(vec2(u.x * 2.2, u.y * 0.25)) - 1.0) * 0.08) * SEEN(1.5); }
  else if (stuff < 4.5) { float k = noise(vec2(u.x * 1.15, u.y * 0.11)), g = noise(vec2(u.x * 2.6 + 9.0, u.y * 0.2)); t += (k - 0.5) * 0.23 * SEEN(1.2) + (g - 0.5) * 0.1 * SEEN(0.7); shine = 0.14 * (0.5 + k); sharp = 10.0; }
  else if (stuff < 5.5) { shine = 0.95; sharp = 26.0; t += (noise(u * 0.35) - 0.5) * 0.05 + 0.24 * smoothstep(0.2, 0.9, n.y) - 0.14 * smoothstep(0.0, -0.7, n.y); }
  else if (stuff < 6.5) { float k = noise(u * 0.85) * 0.6 + noise(u * 1.9) * 0.4; t += (k - 0.5) * 0.2 * SEEN(1.0) + (noise(u * 0.06) - 0.5) * 0.1; shine = 0.13 * (0.6 + k); sharp = 14.0; }
  else if (stuff < 7.5) { float k = noise(vec2(u.x * 0.03, u.y * 1.7)); t += (k - 0.5) * 0.3 * SEEN(1.0) + (noise(vec2(u.x * 0.02, u.y * 0.45)) - 0.5) * 0.12; }
  else if (stuff < 8.5) { float w = noise(vec2(u.x * 0.016, u.y * 0.09)) * 9.0 + noise(vec2(u.x * 0.05, u.y * 0.4)) * 1.6, k = 0.5 + 0.5 * sin((u.y * 0.55 + w) * 2.2); t += (k - 0.5) * 0.17 * SEEN(2.4) + (noise(vec2(u.x * 0.05, u.y * 2.4)) - 0.5) * 0.12 * SEEN(0.8); shine = 0.06; }
  else if (stuff < 9.5) { wrap = 0.5; t += (noise(u * 0.9) - 0.5) * 0.012; }
  else if (stuff > 10.5) { vec2 q = u / 4.2; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 i = floor(q), f = fract(q) - 0.5 + 0.2 * vec2(hash(i) - 0.5, hash(i + 7.0) - 0.5); float r = length(f), k = (0.5 + 0.5 * sin(r * 26.0 + atan(f.y, f.x))) * (1.0 - smoothstep(0.42, 0.62, r)); t += (k - 0.35) * 0.36 * SEEN(1.4); shine = 0.1 * k; }
  else { float h = abs(fract(u.x / 5.2) - 0.5) * 5.2, k = smoothstep(0.3, 0.7, abs(fract((u.y + h) / 1.9) - 0.5) * 2.0); t += (k - 0.5) * 0.22 * SEEN(1.9); fleck = (noise(u * 1.7) > 0.8 ? 1.0 : 0.0) * vec3(0.05, 0.035, 0.01) * SEEN(1.0); }
  // Every power is kept from going below nothing: a surface that faces you exactly may round to a little over 1, and a phone draws the power of a negative number as it likes.
  // Light, in linear colour: a warm lamp up on the left, a pale room above, warm wood below, a cool edge on the right.
  vec3 base = pow(max(vColor * t + fleck, 0.0), vec3(2.2)); float d = dot(n, L), key = max(0.0, (d + wrap) / (1.0 + wrap)) * shadow;
  vec3 room = mix(vec3(0.34, 0.27, 0.22), vec3(0.47, 0.5, 0.55), n.y * 0.5 + 0.5);
  vec3 light = room + key * vec3(1.02, 0.9, 0.73);
  if (stuff > 0.5 && stuff < 1.5) light += vec3(0.11, 0.028, 0.008) * (1.0 - smoothstep(0.0, 0.5, abs(d * shadow - 0.12))); // light glows a little through skin where it turns away
  if (flame.w > 0.0) { vec3 f = flame.xyz - vAt; float far1 = length(f); light += vec3(1.25, 0.62, 0.2) * flame.w * max(0.0, dot(n, f / far1) + 0.15) / (1.0 + far1 * far1 * 0.0022); }
  vec3 half1 = normalize(L + vec3(0.0, 0.0, 1.0)); vec3 c = base * light + shine * pow(max(0.0, dot(n, half1)), sharp) * (0.25 + 0.75 * shadow) * mix(vec3(1.0, 0.95, 0.86), base * 2.4, stuff > 4.5 && stuff < 5.5 ? 0.6 : 0.25);
  c += base * vec3(0.5, 0.56, 0.66) * pow(max(0.0, 1.0 - abs(n.z)), 2.5) * max(0.0, dot(n, vec3(0.86, 0.3, 0.1))) * 0.8;
  c = pow(c, vec3(1.0 / 2.2)); c = mix(c, c * c * (3.0 - 2.0 * c), 0.12);
  vec3 paper = vColor * t * mix(vec3(0.93, 0.87, 0.76), vec3(1.0, 0.985, 0.955), pow(abs(n.z), 0.8)) * (0.9 + 0.146 * max(0.0, dot(n, normalize(vec3(-0.45, 0.62, 0.72)))));
  gl_FragColor = vec4(min(mix(c, paper, soft), 1.0), 1.0) * tint.a; // paper: light comes through, so a page on its way over turns warm, never black
}`;
// The lamp's own picture: how far away the first thing is, wherever it looks.
const FAR_V =
  'attribute vec3 position; uniform mat4 model, lamp; varying float z; void main() { gl_Position = lamp * (model * vec4(position, 1.0)); z = gl_Position.z * 0.5 + 0.5; }';
const FAR_F =
  'precision highp float; varying float z; void main() { vec3 p = fract(z * vec3(1.0, 255.0, 65025.0)); p -= p.yzz * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0); gl_FragColor = vec4(p, 1.0); }';
const LAMP = [-0.4676, 0.6623, 0.5854];
// Everything within [rx, ry] of c, as the lamp sees it.
function lampAt(c, rx, ry, deep) {
  const l = Math.hypot(LAMP[2], LAMP[0]),
    r = [LAMP[2] / l, 0, -LAMP[0] / l],
    u = [LAMP[1] * r[2], LAMP[2] * r[0] - LAMP[0] * r[2], -LAMP[1] * r[0]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return new Float32Array([
    r[0] / rx,
    u[0] / ry,
    -LAMP[0] / deep,
    0,
    r[1] / rx,
    u[1] / ry,
    -LAMP[1] / deep,
    0,
    r[2] / rx,
    u[2] / ry,
    -LAMP[2] / deep,
    0,
    -dot(r, c) / rx,
    -dot(u, c) / ry,
    dot(LAMP, c) / deep,
    1,
  ]);
}
const FLAT = (() => {
  const out = [];
  for (const [x, y] of [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 0],
    [1, 1],
    [0, 1],
  ])
    out.push(x - 0.5, y - 0.5, 0, 0, 0, 1, x, y, 0, 0, 0, 0);
  return new Float32Array(out);
})();

// `words`: a picture with every word that lies on a book, and where each of them is.
function painter(canvas, { words, cells } = {}) {
  let gl,
    u,
    buffers,
    size = [1, 1],
    main,
    caster,
    far = null,
    ready = false;
  // A phone short of memory may take the drawing surface away at any moment, even twice in a row. Then nothing is drawn until it is back.
  const start = () => {
    ready = false;
    try {
      return set();
    } catch (e) {
      if (gl?.isContextLost()) return true;
      throw e;
    }
  };
  const set = () => {
    gl = canvas.getContext('webgl', { alpha: true, antialias: true, stencil: true, premultipliedAlpha: true });
    if (!gl) return false;
    gl.getExtension('OES_standard_derivatives');
    const build = (sources, names) => {
      const program = gl.createProgram();
      [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].forEach((type, i) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, sources[i].trim());
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost())
          throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(program, s);
      });
      ['position', 'normal', 'color', 'made'].forEach((n, i) => gl.bindAttribLocation(program, i, n));
      gl.linkProgram(program);
      return { program, ...Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(program, n)])) };
    };
    main = build(
      [VERTEX, FRAGMENT],
      [
        'model',
        'turn',
        'eye',
        'size',
        'kind',
        'soft',
        'dark',
        'texel',
        'push',
        'tint',
        'cell',
        'words',
        'depths',
        'lamp',
        'flame',
      ],
    );
    caster = build([FAR_V, FAR_F], ['model', 'lamp']);
    far = null;
    u = main;
    gl.useProgram(main.program);
    gl.uniform1i(main.words, 0);
    gl.uniform1i(main.depths, 1);
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    buffers = new Map();
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    ready = !gl.isContextLost();
    self.words();
    return true;
  };
  const use = (data, live) => {
    let buffer = buffers.get(live || data);
    if (!buffer) {
      if (!(buffer = gl.createBuffer())) return;
      buffers.set(live || data, buffer);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, live ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      if (live && buffer.data !== data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    }
    if (live) buffer.data = data;
    for (let i = 0; i < 4; i++) gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 48, i * 12);
  };
  const put = (data, model, eye, kind, tint, live) => {
    use(data, live);
    const [a, b, c] = [0, 4, 8].map((i) => [model[i], model[i + 1], model[i + 2]]),
      x = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    gl.uniformMatrix4fv(u.model, false, model);
    gl.uniformMatrix3fv(u.turn, false, [...x(b, c), ...x(c, a), ...x(a, b)]);
    gl.uniform3fv(u.eye, eye);
    gl.uniform1f(u.kind, kind);
    gl.uniform4fv(u.tint, tint);
    gl.drawArrays(gl.TRIANGLES, 0, data.length / 12);
  };
  const self = {
    words() {
      if (!gl || !words) return;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, words);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    fit(w, h, scale) {
      size = [w, h];
      const W = Math.round(w * scale),
        H = Math.round(h * scale),
        change = canvas.width !== W || canvas.height !== H;
      if (change) {
        canvas.width = W;
        canvas.height = H;
      }
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      return change;
    },
    clear() {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2fv(u.size, size);
      gl.clearColor(0, 0, 0, 0);
      gl.clearStencil(0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT | gl.STENCIL_BUFFER_BIT);
    },
    // First the lamp looks at whatever stands in its way, then the painting may begin. `dark`: how deep those shadows are.
    lamp(list, at, wide = 1024) {
      if (!far || far.wide !== wide) {
        far = { wide, texture: gl.createTexture(), frame: gl.createFramebuffer(), room: gl.createRenderbuffer() };
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, far.texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, wide, wide, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const [k, v] of [
          [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
          [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
          [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
          [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
        ])
          gl.texParameteri(gl.TEXTURE_2D, k, v);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindRenderbuffer(gl.RENDERBUFFER, far.room);
        gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, wide, wide);
        gl.bindFramebuffer(gl.FRAMEBUFFER, far.frame);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, far.texture, 0);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, far.room);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, far.frame);
      gl.viewport(0, 0, wide, wide);
      gl.disable(gl.BLEND);
      gl.clearColor(1, 1, 1, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(caster.program);
      gl.uniformMatrix4fv(caster.lamp, false, at);
      for (const [data, model, live] of list) {
        use(data, live);
        gl.uniformMatrix4fv(caster.model, false, model);
        gl.drawArrays(gl.TRIANGLES, 0, data.length / 12);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.enable(gl.BLEND);
      gl.useProgram(main.program);
      gl.uniformMatrix4fv(main.lamp, false, at);
      gl.viewport(0, 0, canvas.width, canvas.height);
    },
    mesh(data, model, eye, { alpha = 1, live, soft = 0, dark = 0, blur = 1, push = 1, flame } = {}) {
      gl.uniform4fv(u.flame, flame || [0, 0, 0, 0]);
      gl.uniform1f(u.push, push);
      gl.uniform1f(u.soft, soft);
      gl.uniform1f(u.dark, far ? dark : 0);
      gl.uniform1f(u.texel, far ? blur / far.wide : 0);
      put(data, model, eye, 0, [1, 1, 1, alpha], live);
      gl.uniform1f(u.soft, 0);
    },
    word(text, model, eye, color, alpha = 1) {
      const cell = cells?.get(text);
      if (!cell) return;
      gl.uniform4fv(u.cell, cell);
      gl.depthMask(false);
      put(FLAT, model, eye, 1, [...color, alpha]);
      gl.depthMask(true);
    },
    blob(model, eye, alpha) {
      gl.depthMask(false);
      put(FLAT, model, eye, 2, [0.2, 0.13, 0.06, alpha]);
      gl.depthMask(true);
    },
    // Several shapes, one even shadow: each spot is darkened once.
    shadow(list, z, eye, alpha, far) {
      if (alpha < 0.004) return;
      gl.enable(gl.STENCIL_TEST);
      gl.clear(gl.STENCIL_BUFFER_BIT);
      gl.stencilFunc(gl.EQUAL, 0, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      gl.depthMask(false);
      for (const [data, model, live] of list)
        put(data, M.mul(M.shadow(z, far), model), eye, 3, [0.2, 0.13, 0.06, alpha], live);
      gl.depthMask(true);
      gl.disable(gl.STENCIL_TEST);
    },
    // A softer one: four fainter shadows, each cast a little further.
    softly(list, z, eye, alpha, far) {
      for (let k = 0; k < 4; k++) self.shadow(list, z, eye, alpha * 0.32, far * (0.72 + k * 0.16));
    },
    // The same, but only where one shape (already drawn) is what you see: a turning page's shadow stays on the page.
    shadowOn([ground, at, name], list, z, eye, alpha, far) {
      gl.enable(gl.STENCIL_TEST);
      gl.clear(gl.STENCIL_BUFFER_BIT);
      gl.depthMask(false);
      gl.depthFunc(gl.LEQUAL);
      gl.stencilFunc(gl.ALWAYS, 1, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.REPLACE);
      put(ground, at, eye, 0, [1, 1, 1, 0], name);
      gl.depthFunc(gl.LESS);
      gl.disable(gl.DEPTH_TEST);
      gl.stencilFunc(gl.EQUAL, 1, 255);
      gl.stencilOp(gl.KEEP, gl.KEEP, gl.INCR);
      for (const [data, model, live] of list)
        put(data, M.mul(M.shadow(z, far), model), eye, 3, [0.2, 0.13, 0.06, alpha], live);
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.disable(gl.STENCIL_TEST);
    },
  };
  for (const [name, does] of Object.entries(self))
    if (name !== 'fit')
      self[name] = (...all) => {
        if (ready) does(...all);
      };
  self.lost = () => !ready || gl.isContextLost();
  self.end = () => {
    ready = false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  };
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    ready = false;
  });
  canvas.addEventListener('webglcontextrestored', () => {
    start();
    self.again?.();
  });
  return start() ? self : null;
}

export { M, painter, lampAt };
