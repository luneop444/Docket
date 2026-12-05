/**
 * Liquid glass on the graphics chip, so it bends the page live on every frame, scrolling
 * and sliding included, in every browser. It is Aave's glass ("Building glass for the
 * web") as a shader, as Aave itself runs it in Safari where SVG filters can't: for each
 * pixel, red and green in a lens map say where the page is read from (128 is still), each
 * colour reading a little further than the next (the colour split), and blue shades the rim.
 *
 * The page is a picture of the screen (taken once, see TabBar.web.tsx) uploaded as a
 * texture; each frame only says where the page, the bar and the pill are now.
 */

const VERT = `
attribute vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }
`;

const FRAG = `
precision highp float;
uniform sampler2D page;   // the frosted picture of the screen
uniform sampler2D barMap; // lens map over the bar
uniform sampler2D lensMap;// lens map over the pill
uniform vec2 pageOrigin;  // where the picture's top-left is now, viewport px
uniform vec2 pageSize;    // the picture's size, css px
uniform vec2 barOrigin;   // the bar's top-left, viewport px
uniform vec2 barSize;
uniform vec2 pillOrigin;  // the pill's top-left, viewport px
uniform vec2 pillSize;
uniform vec2 outOrigin;   // this canvas's top-left, viewport px
uniform vec2 outSize;     // this canvas, css px
uniform float scale;      // device px per css px
uniform vec2 barK;        // bar bend, px across and down
uniform vec2 lensK;       // pill bend, px across and down
uniform vec3 chroma;      // how far red, green and blue read (blue = 1)
uniform float spec;       // rim shading strength
uniform float pillSpec;   // the pill's own rim shading (0: none)
uniform vec4 barTint;     // colour and strength of the bar's tint
uniform vec4 pillTint;    // colour and strength of the pill's tint
uniform float isPill;     // 0 draws the bar, 1 draws the pill
uniform float pillR;      // the pill's corner radius, css px
uniform vec2 bufPx;       // this canvas's buffer, device px (it may be drawn stretched)
uniform float rimA;       // the pill's rim: a 1pt white line just inside its edge, this strong
uniform sampler2D tabs;   // the tabs in their selected look, which the pill shows bent and magnified
uniform vec2 tabsOrigin;  // where that picture's top-left is, viewport px
uniform vec2 tabsSize;
uniform float hasTabs;
uniform float mag;        // how much the pill magnifies what's in it
uniform float tabsBend;   // how much the pill's edge bends the tabs (0 at rest, 1 lifted)

// Signed distance to a rounded box, css px: negative inside.
float box(vec2 at, vec2 o, vec2 sz, float r) {
  vec2 q = abs(at - (o + sz * 0.5)) - (sz * 0.5 - vec2(r));
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

vec3 readPage(vec2 at) {
  // Past the picture (the screen's edge, or the end of a piece) the nearest edge carries on.
  vec2 uv = clamp((at - pageOrigin) / pageSize, vec2(0.0), vec2(1.0));
  return texture2D(page, uv).rgb;
}

// One colour channel through the bar's glass at a viewport point.
float throughBar(vec2 at, int ch, float k) {
  vec2 local = (at - barOrigin) / barSize;
  vec2 d = vec2(0.0);
  if (local.x >= 0.0 && local.y >= 0.0 && local.x <= 1.0 && local.y <= 1.0) {
    vec4 m = texture2D(barMap, local);
    d = (m.rg - 0.5) * barK * k;
  }
  vec3 c = readPage(at + d);
  return ch == 0 ? c.r : (ch == 1 ? c.g : c.b);
}

float barShade(vec2 at) {
  vec2 local = (at - barOrigin) / barSize;
  if (local.x < 0.0 || local.y < 0.0 || local.x > 1.0 || local.y > 1.0) return 1.0;
  return max(0.0, 1.0 + spec * 128.0 / 255.0 - spec * texture2D(barMap, local).b);
}

void main() {
  vec2 css = vec2(gl_FragCoord.x, bufPx.y - gl_FragCoord.y) / bufPx * outSize;
  vec2 at = outOrigin + css;
  vec3 col;
  float alpha = 1.0;
  if (isPill < 0.5) {
    col = vec3(throughBar(at, 0, chroma.r), throughBar(at, 1, chroma.g), throughBar(at, 2, chroma.b));
    col *= barShade(at);
    col = mix(col, barTint.rgb, barTint.a);
  } else {
    // Glass on glass: the pill bends what the bar shows, so a point goes through both lenses.
    vec4 m = texture2D(lensMap, (at - pillOrigin) / pillSize);
    vec2 d = (m.rg - 0.5) * lensK;
    // Magnified about its centre: it reads from nearer the centre than it draws.
    vec2 ctr = pillOrigin + pillSize * 0.5;
    vec2 src = ctr + (at - ctr) / mag;
    vec3 c;
    c.r = throughBar(src + d * chroma.r, 0, chroma.r);
    c.g = throughBar(src + d * chroma.g, 1, chroma.g);
    c.b = throughBar(src + d * chroma.b, 2, chroma.b);
    // Not the bar's rim shading: the pill sits 4pt inside the bar, right on the bar's bright rim
    // band, which then ran round the pill like an outline.
    if (pillSpec > 0.0) c *= barShade(at + d);
    // The bar's tint only where the bar is: lifted, the lens stands out above and below it.
    float inBar = clamp(0.5 - box(at, barOrigin, barSize, barSize.y * 0.5) * scale, 0.0, 1.0);
    c = mix(c, mix(c, barTint.rgb, barTint.a), inBar);
    c *= max(0.0, 1.0 + pillSpec * 128.0 / 255.0 - pillSpec * m.b);
    col = mix(c, pillTint.rgb, pillTint.a);
    // The selected tab, through the same glass: magnified, and bent round at the edge.
    // As in the recording: at rest the tab isn't bent at all; lifted, the middle is evenly
    // magnified and only an 8pt band at the edge bends it round.
    if (hasTabs > 0.5) {
      float edge = 1.0 - smoothstep(0.0, 8.0, -box(at, pillOrigin, pillSize, pillR));
      vec2 dt = d * edge * tabsBend;
      vec4 tr = texture2D(tabs, (src + dt * chroma.r - tabsOrigin) / tabsSize);
      vec4 tg = texture2D(tabs, (src + dt * chroma.g - tabsOrigin) / tabsSize);
      vec4 tb = texture2D(tabs, (src + dt * chroma.b - tabsOrigin) / tabsSize);
      // Only over the bar: where the lifted lens stands out above and below it, the recording
      // shows what's outside the bar there, not the tab.
      tr *= inBar; tg *= inBar; tb *= inBar;
      // Premultiplied (setTabs), so the soft edges of the glyphs don't pick up black.
      col = vec3(col.r * (1.0 - tr.a) + tr.r, col.g * (1.0 - tg.a) + tg.g, col.b * (1.0 - tb.a) + tb.b);
    }
    // The pill draws its own edge, so its canvas can be bigger than it and it can change shape.
    float sd = box(at, pillOrigin, pillSize, pillR);
    alpha = clamp(0.5 - sd * scale, 0.0, 1.0);
    float ring = alpha - clamp(0.5 - (sd + 1.0) * scale, 0.0, 1.0);
    col = mix(col, vec3(1.0), ring * rimA);
  }
  // Premultiplied: the pill's canvas is bigger than the pill, and iPhone Safari showed the
  // unpremultiplied colour of its see-through corners as a box round it.
  gl_FragColor = vec4(min(col, vec3(1.0)) * alpha, alpha);
}
`;

export interface Frame {
  pageOrigin: [number, number];
  pageSize: [number, number];
  barOrigin: [number, number];
  barSize: [number, number];
  pillOrigin: [number, number];
  pillSize: [number, number];
  outOrigin: [number, number];
  outSize: [number, number];
  scale: number;
  barK: [number, number];
  lensK: [number, number];
  chroma: [number, number, number];
  spec: number;
  /** The selection pill's rim shading; defaults to spec. */
  pillSpec?: number;
  barTint: [number, number, number, number];
  pillTint: [number, number, number, number];
  isPill: boolean;
  /** The pill's corner radius; defaults to a capsule. */
  pillR?: number;
  /** The pill's rim line, 0 to 1 (white at that strength). */
  rimA?: number;
  /** The canvas's own size, css px, when it's drawn stretched (outSize is then its size on screen). */
  bufSize?: [number, number];
  /** Where the tabs' picture (setTabs) is, viewport px, and its size. */
  tabsOrigin?: [number, number];
  tabsSize?: [number, number];
  /** How much the pill magnifies; 1 by default. */
  mag?: number;
  /** How much the pill's edge bends the tabs: 0 at rest, 1 lifted. */
  tabsBend?: number;
}

export interface Glass {
  /** Uploads the page; returns the WebGL error code (0 when it went in). */
  setPage(src: TexImageSource): number;
  setMaps(bar: ImageData, lens: ImageData): void;
  /** The tabs in their selected look, for the pill to show through its glass. */
  setTabs(src: TexImageSource): void;
  draw(f: Frame): void;
  ready(): boolean;
}

/** A WebGL glass on one canvas; null where WebGL isn't available. */
/** The glass on a canvas, or null where it can't run (no WebGL, a lost context): the CSS stand-in shows instead. */
export function createGlass(canvas: HTMLCanvasElement): Glass | null {
  try {
    return makeGlass(canvas);
  } catch {
    return null;
  }
}

function makeGlass(canvas: HTMLCanvasElement): Glass | null {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: false });
  if (!gl || gl.isContextLost()) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'link');
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);

  const tex = (unit: number) => {
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  };
  const pageT = tex(0), barT = tex(1), lensT = tex(2), tabsT = tex(3);
  gl.uniform1i(u('page'), 0);
  gl.uniform1i(u('barMap'), 1);
  gl.uniform1i(u('lensMap'), 2);
  gl.uniform1i(u('tabs'), 3);
  let hasPage = false, hasMaps = false, hasTabs = false;

  const upload = (unit: number, t: WebGLTexture, src: TexImageSource) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  };

  return {
    setPage(src) {
      upload(0, pageT, src);
      const err = gl.getError();
      // A page that didn't go in (out of memory on iPhone) must not leave the previous screen's
      // picture showing: the stand-in shows until the next one does.
      hasPage = err === gl.NO_ERROR;
      return err;
    },
    setMaps(bar, lens) {
      upload(1, barT, bar);
      upload(2, lensT, lens);
      hasMaps = true;
    },
    setTabs(src) {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      upload(3, tabsT, src);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      hasTabs = gl.getError() === gl.NO_ERROR;
    },
    ready: () => hasPage && hasMaps,
    draw(f) {
      const bs = f.bufSize ?? f.outSize;
      const w = Math.max(1, Math.round(bs[0] * f.scale)), h = Math.max(1, Math.round(bs[1] * f.scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(u('pageOrigin'), ...f.pageOrigin);
      gl.uniform2f(u('pageSize'), ...f.pageSize);
      gl.uniform2f(u('barOrigin'), ...f.barOrigin);
      gl.uniform2f(u('barSize'), ...f.barSize);
      gl.uniform2f(u('pillOrigin'), ...f.pillOrigin);
      gl.uniform2f(u('pillSize'), ...f.pillSize);
      gl.uniform2f(u('outOrigin'), ...f.outOrigin);
      gl.uniform2f(u('outSize'), ...f.outSize);
      gl.uniform1f(u('scale'), f.scale);
      gl.uniform2f(u('barK'), ...f.barK);
      gl.uniform2f(u('lensK'), ...f.lensK);
      gl.uniform3f(u('chroma'), ...f.chroma);
      gl.uniform1f(u('spec'), f.spec);
      gl.uniform1f(u('pillSpec'), f.pillSpec ?? f.spec);
      gl.uniform4f(u('barTint'), ...f.barTint);
      gl.uniform4f(u('pillTint'), ...f.pillTint);
      gl.uniform1f(u('isPill'), f.isPill ? 1 : 0);
      gl.uniform1f(u('pillR'), f.pillR ?? f.pillSize[1] / 2);
      gl.uniform2f(u('bufPx'), w, h);
      gl.uniform1f(u('rimA'), f.rimA ?? 0);
      gl.uniform1f(u('hasTabs'), hasTabs && f.tabsOrigin ? 1 : 0);
      gl.uniform2f(u('tabsOrigin'), ...(f.tabsOrigin ?? [0, 0]));
      gl.uniform2f(u('tabsSize'), ...(f.tabsSize ?? [1, 1]));
      gl.uniform1f(u('mag'), f.mag ?? 1);
      gl.uniform1f(u('tabsBend'), f.tabsBend ?? 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
  };
}
