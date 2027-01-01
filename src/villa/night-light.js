// Draws the villa in the light of the hour. Along the path of the pointer it opens the other side: the night by day, the day by night.
// When the pointer rests, it closes again.
// Both pictures have the same frame, 1344 x 756 in the numbers below.
const VERTEX = `#version 300 es
in vec2 corner;
uniform vec2 crop; // left edge and width of the visible part, from 0 to 1
out vec2 at;
void main() {
  at = vec2(crop.x + corner.x * crop.y, corner.y);
  gl_Position = vec4(corner.x * 2.0 - 1.0, 1.0 - corner.y * 2.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at;
uniform sampler2D day, night, trail;
uniform float time, hour;
out vec4 color;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  vec2 uv = at;
  vec2 p = at * vec2(1344.0, 756.0);

  // Ripples, only inside the pool
  float far = (p.y - 656.0) / 100.0;
  float water = step(0.0, far) * smoothstep(0.0, 8.0, mix(92.0, 219.0, far) - abs(p.x - 672.0));
  uv.x += water * sin(p.y * 0.55 / (0.35 + far) + time * 2.1) * 0.0017 * (0.3 + far);
  uv.y += water * sin(p.x * 0.11 + time * 1.5) * 0.0013;

  // How much night there is, with an uneven edge
  float n = noise(at * vec2(21.0, 12.0) + time * 0.12) * 0.65 + noise(at * vec2(55.0, 31.0) - time * 0.1) * 0.35;
  float painted = texture(trail, at).r;
  float opened = smoothstep(0.02, 0.95, painted + (n - 0.5) * 0.3 * smoothstep(0.0, 0.3, painted));

  vec3 light = texture(day, uv).rgb;
  vec3 dark = texture(night, uv).rgb;
  float star = smoothstep(0.42, 0.8, dark.b) * step(at.y, 0.38);
  dark *= 1.0 + star * (sin(time * (1.2 + hash(floor(p / 9.0)) * 3.0) + hash(floor(p / 9.0)) * 40.0) * 0.55);

  // Between day and night the light turns to evening
  float dusk = 4.0 * hour * (1.0 - hour);
  vec3 evening = light * vec3(1.22, 0.74, 0.52);
  vec3 now = mix(mix(light, evening, dusk * 0.75), dark, smoothstep(0.15, 1.0, hour));
  // What the pointer opens fades into it, a little warmer on the way, like lamp light that ends on a wall
  vec3 other = hour < 0.5 ? dark : light;
  float rim = 4.0 * opened * (1.0 - opened);
  color = vec4(mix(now, other, opened) * mix(vec3(1.0), vec3(1.07, 0.98, 0.84), rim), 1.0);
}`;

const TRAIL = { width: 256, height: 144 };
const TOO_SLOW = 80; // milliseconds for one picture
const TICK = 1000 / 60; // the speeds below are per tick, so they are the same on every screen
const REST = 50; // ticks after the last move of the pointer until the brush is lifted
const SHORTEST = 9.8; // milliseconds between two pictures

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}

// Returns null if the browser has no WebGL 2. The page then shows one picture or the other.
export function createNightLight(canvas, dayImage, nightImage) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  gl.useProgram(program);
  const uniform = Object.fromEntries(['crop', 'time', 'hour', 'day', 'night', 'trail'].map((n) => [n, gl.getUniformLocation(program, n)]));

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(gl.getAttribLocation(program, 'corner'));
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'corner'), 2, gl.FLOAT, false, 0, 0);

  const trail = Object.assign(document.createElement('canvas'), TRAIL);
  const brush = trail.getContext('2d', { willReadFrequently: true });
  const upload = (unit, source, hasMipmaps) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    if (hasMipmaps) gl.generateMipmap(gl.TEXTURE_2D);
  };
  [['day', dayImage, true], ['night', nightImage, true], ['trail', trail, false]].forEach(([name, source, hasMipmaps], unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, hasMipmaps ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    upload(unit, source, hasMipmaps);
    gl.uniform1i(uniform[name], unit);
  });

  let frame = 0;
  let goal = 0; // share of the night, from 0 to 1
  let share = 0;
  let last = null; // where the brush was, null if it is lifted
  let next = null;
  let ink = 0; // ticks until the trail has faded away
  let rest = 0; // ticks since the pointer moved
  let drawn = 0; // time of the last picture

  const stamp = (x, y) => {
    const r = TRAIL.height * 0.27;
    const spot = brush.createRadialGradient(x, y, 0, x, y, r);
    spot.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
    spot.addColorStop(0.55, 'rgba(255, 255, 255, 0.24)');
    spot.addColorStop(1, 'rgba(255, 255, 255, 0)');
    brush.fillStyle = spot;
    brush.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  const paint = (ticks) => {
    brush.fillStyle = `rgba(0, 0, 0, ${1 - 0.955 ** ticks})`;
    brush.fillRect(0, 0, TRAIL.width, TRAIL.height);
    rest += ticks;
    if (rest > REST) next = last = null;
    if (next) {
      const from = last ?? next;
      const steps = Math.max(1, Math.ceil(Math.hypot(next[0] - from[0], next[1] - from[1]) / 9));
      for (let i = 1; i <= steps; i++) stamp(from[0] + ((next[0] - from[0]) * i) / steps, from[1] + ((next[1] - from[1]) * i) / steps);
      last = next;
      ink = 130;
    }
    ink -= ticks;
    upload(2, trail, false);
  };

  const draw = (now) => {
    frame = requestAnimationFrame(draw);
    // Behind the reception nobody sees the villa.
    if (canvas.checkVisibility?.({ visibilityProperty: true }) === false) return;
    // Fast screens get 60 to 100 pictures a second: in smaller steps the trail would not fade away completely, because
    // its canvas has only 256 shades.
    if (now - drawn < SHORTEST) return;
    const ticks = Math.min(4, (now - drawn) / TICK);
    drawn = now;
    share += (goal - share) * (1 - 0.9 ** ticks);
    if (ink > 0) paint(ticks);
    gl.uniform1f(uniform.time, now / 1000);
    gl.uniform1f(uniform.hour, share);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  brush.fillRect(0, 0, TRAIL.width, TRAIL.height);
  return {
    // Position in the whole picture, from 0 to 1
    point(x, y) {
      next = [x * TRAIL.width, y * TRAIL.height];
      ink = 130;
      rest = 0;
    },
    lift() {
      next = last = null;
    },
    setNight(next, atOnce) {
      goal = next;
      if (atOnce) share = next;
    },
    resize(width, height, cropLeft, cropWidth) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(uniform.crop, cropLeft, cropWidth);
    },
    // Times the drawing itself. The time between two frames says nothing, because a covered window gets one per second.
    isSlow() {
      const pixel = new Uint8Array(4);
      const times = [];
      for (let i = 0; i < 4; i++) {
        const began = performance.now();
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // waits until the picture is done
        times.push(performance.now() - began);
      }
      return Math.min(...times.slice(1)) >= TOO_SLOW;
    },
    start() {
      if (!frame) frame = requestAnimationFrame(draw);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
    },
    destroy() {
      this.stop();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
