// Draws a rendered room. Every light lies in a picture of its own: the shader makes linear light of them, adds them up
// for the hour, moves the near things more than the far ones, and applies the film curve at the end.
import { along } from './hour.js';

export const LAYERS = ['morning', 'noon', 'evening', 'moon', 'lamps'];
const STEEP = 500; // as in render/pack.py
const TOO_SLOW = 30; // milliseconds for one picture

// How much of each light there is at which hour. The same table stands in render/pack.py.
const SHARES = [
  [[5.5, 0], [7, 0.7], [9, 1], [11, 0.35], [12.5, 0]],
  [[7, 0], [9.5, 0.35], [12.5, 1], [15, 0.6], [17.5, 0]],
  [[14, 0], [17.5, 1], [18.6, 0.75], [19.8, 0]],
  [[5, 1], [6.5, 0], [18.6, 0], [20.5, 1]],
  [[5, 0.5], [6.5, 0], [17.6, 0], [19.2, 0.8], [21, 1], [24, 0.8]],
];
export const shares = (hour) => SHARES.map((points) => along(points, hour));

const VERTEX = `#version 300 es
in vec2 corner;
out vec2 at;
void main() {
  at = corner;
  gl_Position = vec4(corner.x * 2.0 - 1.0, 1.0 - corner.y * 2.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at;
uniform sampler2D morning, noon, evening, moon, lamps, near;
uniform float shares[5];
uniform vec2 nearRange, part, start, side;
uniform float walk, seed;
out vec4 color;

float nearness(vec2 s) { return mix(nearRange.x, nearRange.y, texture(near, s).r); }
vec3 light(sampler2D picture, vec2 s, float share) { return (exp(texture(picture, s).rgb * ${Math.log1p(STEEP).toFixed(5)}) - 1.0) * share; }

// AgX by Troy Sobotka, in the short form by Benjamin Wrensch. The same numbers stand in render/pack.py.
vec3 film(vec3 x) {
  x = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051,
           0.0784335999999992, 0.878468636469772, 0.0784336,
           0.0792237451477643, 0.0791661274605434, 0.879142973793104) * x;
  vec3 v = clamp((log2(max(x, 1e-10)) + 12.47393) / 16.5, 0.0, 1.0);
  vec3 v2 = v * v, v4 = v2 * v2;
  v = 15.5 * v4 * v2 - 40.14 * v4 * v + 31.96 * v4 - 6.868 * v2 * v + 0.4298 * v2 + 0.1191 * v - 0.00232;
  float luma = dot(v, vec3(0.2126, 0.7152, 0.0722));
  v = max(luma + 1.25 * (pow(max(v, 0.0), vec3(1.18)) - luma), 0.0);
  return mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438,
              -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
              -0.0990297440797205, -0.0989611768448433, 1.15107367264116) * v;
}

void main() {
  vec2 uv = start + at * part;
  // Looks for the place of the picture that is seen here after a step to the side and a step forward.
  vec2 s = uv;
  for (int i = 0; i < 5; i++) {
    float n = nearness(s);
    s = vec2(0.5) + (uv - 0.5) * (1.0 - walk * n) + side * (n - nearRange.x);
  }
  vec3 sum = light(morning, s, shares[0]) + light(noon, s, shares[1]) + light(evening, s, shares[2])
           + light(moon, s, shares[3]) + light(lamps, s, shares[4]);
  // A little noise hides the steps of 8 bits on dark walls.
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  color = vec4(film(sum) + noise / 255.0, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}

// `room` is the entry of rooms.json. The five lights and the nearness come one by one with `add`. Null without WebGL 2.
export function createRoomLight(canvas, room) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  gl.useProgram(program);
  const place = (name) => gl.getUniformLocation(program, name);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);

  [...LAYERS, 'near'].forEach((name, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.uniform1i(place(name), unit);
  });
  gl.uniform2f(place('nearRange'), ...room.near);
  const at = { shares: place('shares'), part: place('part'), start: place('start'), side: place('side'), walk: place('walk') };

  return {
    add(unit, picture) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
      gl.generateMipmap(gl.TEXTURE_2D);
    },
    resize(width, height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      // Like object-fit: cover, and a little larger, so that a step to the side shows no edge.
      const ratio = width / height / (room.width / room.height);
      const part = [Math.min(1, ratio) * 0.955, Math.min(1, 1 / ratio) * 0.955];
      gl.uniform2f(at.part, ...part);
      gl.uniform2f(at.start, (1 - part[0]) / 2, (1 - part[1]) / 2);
    },
    // x and y from -1 to 1: where the visitor looks from. walk in metres.
    draw(hour, x, y, walk) {
      gl.uniform1fv(at.shares, shares(hour).map((share, i) => (share * room.scales[i]) / STEEP));
      gl.uniform2f(at.side, x * 0.055, y * 0.035);
      gl.uniform1f(at.walk, walk);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    // Times up to three pictures of the current size. The first one also prepares the shader.
    isSlow() {
      const pixel = new Uint8Array(4);
      for (let i = 0; i < 3; i++) {
        const began = performance.now();
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel); // waits until the picture is done
        if (performance.now() - began < TOO_SLOW) return false;
      }
      return true;
    },
    destroy() {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

let canDraw;

// Tries the shader once with empty pictures, before a room loads its real ones. Without a graphics card the real ones
// would block the page for seconds, and the still pictures are the better choice.
export function canDrawRooms() {
  if (canDraw === undefined) {
    const empty = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
    const room = { width: 16, height: 9, near: [0, 1], scales: LAYERS.map(() => 1) };
    const trial = createRoomLight(document.createElement('canvas'), room);
    [...LAYERS, 'near'].forEach((_, unit) => trial?.add(unit, empty));
    trial?.resize(1280, 720);
    trial?.draw(12, 0, 0, 0);
    canDraw = Boolean(trial) && !trial.isSlow();
    trial?.destroy();
  }
  return canDraw;
}
