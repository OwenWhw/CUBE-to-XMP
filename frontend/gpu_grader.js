/* WebGL2 3D-LUT + real-time GPU color grader (120fps) & live RGB histogram.
 * Fragment shader math mirrors photo_grader.py 1:1 so live previews match
 * full-resolution batch exports accurately.
 */
(() => {
  'use strict';

  const VERT_SRC = `#version 300 es
  in vec2 aPos;
  out vec2 vUv;
  void main() {
    vUv = aPos * 0.5 + 0.5;
    gl_Position = vec4(aPos, 0.0, 1.0);
  }`;

  const FRAG_SRC = `#version 300 es
  precision highp float;
  precision highp sampler3D;

  in vec2 vUv;
  out vec4 fragColor;

  uniform sampler2D uPhoto;
  uniform sampler3D uLut;
  uniform float uHasLut;
  uniform float uLutSize;
  uniform float uStrength;
  uniform float uExposure;
  uniform float uContrast;
  uniform float uHighlights;
  uniform float uShadows;
  uniform float uWhites;
  uniform float uBlacks;
  uniform float uTemp;
  uniform float uTint;
  uniform float uVibrance;
  uniform float uSaturation;
  uniform float uHasHsl;
  uniform vec3 uHsl[6];
  uniform float uSplitHiHue;
  uniform float uSplitHiSat;
  uniform float uSplitShHue;
  uniform float uSplitShSat;
  uniform float uSharpen;
  uniform float uHalation;
  uniform float uAberration;
  uniform float uFade;
  uniform float uVignette;
  uniform float uGrain;
  uniform vec2 uResolution;

  vec3 hueToRgb(float deg) {
    float h = mod(deg, 360.0) / 60.0;
    float x = 1.0 - abs(mod(h, 2.0) - 1.0);
    if (h < 1.0) return vec3(1.0, x, 0.0);
    if (h < 2.0) return vec3(x, 1.0, 0.0);
    if (h < 3.0) return vec3(0.0, 1.0, x);
    if (h < 4.0) return vec3(0.0, x, 1.0);
    if (h < 5.0) return vec3(x, 0.0, 1.0);
    return vec3(1.0, 0.0, x);
  }

  vec3 rgbToHsl(vec3 c) {
    float cmax = max(c.r, max(c.g, c.b));
    float cmin = min(c.r, min(c.g, c.b));
    float d = cmax - cmin;
    float l = (cmax + cmin) * 0.5;
    if (d < 0.00001) return vec3(0.0, 0.0, l);
    float s = clamp(d / (1.0 - abs(2.0 * l - 1.0) + 0.000001), 0.0, 1.0);
    float h = 0.0;
    if (cmax == c.r) h = 60.0 * mod((c.g - c.b) / d, 6.0);
    else if (cmax == c.g) h = 60.0 * (((c.b - c.r) / d) + 2.0);
    else h = 60.0 * (((c.r - c.g) / d) + 4.0);
    return vec3(mod(h + 360.0, 360.0), s, l);
  }

  vec3 hslToRgb(vec3 hsl) {
    float c = (1.0 - abs(2.0 * hsl.z - 1.0)) * hsl.y;
    float hp = mod(hsl.x, 360.0) / 60.0;
    float x = c * (1.0 - abs(mod(hp, 2.0) - 1.0));
    float m = hsl.z - c * 0.5;
    vec3 rgb;
    if (hp < 1.0) rgb = vec3(c, x, 0.0);
    else if (hp < 2.0) rgb = vec3(x, c, 0.0);
    else if (hp < 3.0) rgb = vec3(0.0, c, x);
    else if (hp < 4.0) rgb = vec3(0.0, x, c);
    else if (hp < 5.0) rgb = vec3(x, 0.0, c);
    else rgb = vec3(c, 0.0, x);
    return clamp(rgb + m, 0.0, 1.0);
  }

  vec3 applyHsl6(vec3 c) {
    vec3 hsl = rgbToHsl(c);
    float satGate = smoothstep(0.03, 0.16, hsl.y);
    if (satGate <= 0.0001) return c;
    float centers[6] = float[6](0.0, 30.0, 60.0, 130.0, 215.0, 290.0);
    float widths[6] = float[6](35.0, 30.0, 35.0, 55.0, 55.0, 50.0);
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 6; i++) {
      float dist = abs(mod(hsl.x - centers[i] + 540.0, 360.0) - 180.0);
      if (dist < widths[i]) {
        float w = 0.5 * (1.0 + cos(3.14159265 * dist / widths[i]));
        acc += uHsl[i] * w;
      }
    }
    hsl.x = mod(hsl.x + acc.x * 32.0 * satGate + 360.0, 360.0);
    hsl.y = clamp(hsl.y * (1.0 + acc.y * 0.75 * satGate), 0.0, 1.0);
    hsl.z = clamp(hsl.z + acc.z * 0.28 * satGate * (1.0 - abs(2.0 * hsl.z - 1.0) * 0.65), 0.0, 1.0);
    return hslToRgb(hsl);
  }

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  void main() {
    vec3 c = texture(uPhoto, vUv).rgb;

    // 0a. Vintage lens chromatic aberration (subtle RGB edge dispersion)
    if (uAberration > 0.0001) {
      float shift = (min(uResolution.x, uResolution.y) * 0.0038 * uAberration) / max(uResolution.x, 1.0);
      c.r = texture(uPhoto, vec2(clamp(vUv.x - shift, 0.0, 1.0), vUv.y)).r;
      c.b = texture(uPhoto, vec2(clamp(vUv.x + shift, 0.0, 1.0), vUv.y)).b;
    }

    // 0. Micro-sharpen / clarity (4-tap unsharp mask before grading)
    if (uSharpen > 0.0001) {
      vec2 px = 1.0 / max(uResolution, vec2(1.0));
      vec3 blur = (
        texture(uPhoto, vUv + vec2(px.x, 0.0)).rgb +
        texture(uPhoto, vUv - vec2(px.x, 0.0)).rgb +
        texture(uPhoto, vUv + vec2(0.0, px.y)).rgb +
        texture(uPhoto, vUv - vec2(0.0, px.y)).rgb
      ) * 0.25;
      c = clamp(c + (c - blur) * (uSharpen * 1.45), 0.0, 1.0);
    }

    // 1. Exposure
    c *= exp2(uExposure * 0.65);

    // 2. White balance (Temperature & Tint)
    c.r += uTemp * 0.14 + uTint * 0.06;
    c.g += -uTint * 0.10;
    c.b += -uTemp * 0.14 + uTint * 0.06;

    // 3. Highlights, Shadows, Whites & Blacks
    if (abs(uHighlights) > 0.0001 || abs(uShadows) > 0.0001 || abs(uWhites) > 0.0001 || abs(uBlacks) > 0.0001) {
      vec3 c0 = clamp(c, 0.0, 1.0);
      float lum0 = dot(c0, vec3(0.2126, 0.7152, 0.0722));
      if (abs(uShadows) > 0.0001) {
        float sm = (1.0 - smoothstep(0.0, 0.55, lum0)) * uShadows * 0.30;
        c += sm * (1.0 - c0 * 0.5);
      }
      if (abs(uHighlights) > 0.0001) {
        float hm = smoothstep(0.45, 1.0, lum0) * uHighlights * 0.30;
        c += hm * (0.5 + c0 * 0.5);
      }
      if (abs(uBlacks) > 0.0001) {
        c += (1.0 - smoothstep(0.0, 0.28, lum0)) * uBlacks * 0.18;
      }
      if (abs(uWhites) > 0.0001) {
        c += smoothstep(0.72, 1.0, lum0) * uWhites * 0.18;
      }
    }

    // 4. Contrast
    if (abs(uContrast) > 0.0001) {
      c = (c - 0.5) * (1.0 + uContrast * 0.55) + 0.5;
    }

    // 5. Vibrance (protects already-saturated colors)
    if (abs(uVibrance) > 0.0001) {
      float cMax = max(c.r, max(c.g, c.b));
      float cMin = min(c.r, min(c.g, c.b));
      float satEst = clamp(cMax - cMin, 0.0, 1.0);
      float avg = (c.r + c.g + c.b) / 3.0;
      c += (c - avg) * (uVibrance * (1.0 - satEst) * 0.85);
    }

    // 6. Saturation
    if (abs(uSaturation) > 0.0001) {
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(lum), c, 1.0 + uSaturation);
    }

    c = clamp(c, 0.0, 1.0);

    // 6b. 6-band photographic HSL selective color
    if (uHasHsl > 0.5) {
      c = applyHsl6(c);
    }

    // 7. 3D LUT with hardware trilinear interpolation + strength blend
    if (uHasLut > 0.5 && uStrength > 0.0001 && uLutSize >= 2.0) {
      vec3 coord = (c * (uLutSize - 1.0) + 0.5) / uLutSize;
      vec3 lutColor = texture(uLut, coord).rgb;
      c = mix(c, lutColor, uStrength);
    }

    // 8. Filmic black lift (Fade)
    if (uFade > 0.0001) {
      float lift = uFade * 0.16;
      c = lift + c * (1.0 - lift * 0.65);
    }

    // 8b. Split toning (cinematic highlight & shadow tinting)
    if (uSplitHiSat > 0.0001 || uSplitShSat > 0.0001) {
      float lumSt = dot(c, vec3(0.2126, 0.7152, 0.0722));
      if (uSplitHiSat > 0.0001) {
        vec3 hiTint = hueToRgb(uSplitHiHue);
        float w = smoothstep(0.42, 0.96, lumSt) * uSplitHiSat * 0.28;
        c += (hiTint - 0.5) * w;
      }
      if (uSplitShSat > 0.0001) {
        vec3 shTint = hueToRgb(uSplitShHue);
        float w = (1.0 - smoothstep(0.04, 0.58, lumSt)) * uSplitShSat * 0.28;
        c += (shTint - 0.5) * w;
      }
      c = clamp(c, 0.0, 1.0);
    }

    // 8c. Cinematic warm highlight halation / Pro-Mist glow (8-tap radial bloom)
    if (uHalation > 0.0001) {
      vec2 rad = (min(uResolution.x, uResolution.y) * 0.011) / max(uResolution, vec2(1.0));
      vec3 bloom = vec3(0.0);
      vec2 dirs[8] = vec2[8](
        vec2(1.0, 0.0), vec2(-1.0, 0.0), vec2(0.0, 1.0), vec2(0.0, -1.0),
        vec2(0.707, 0.707), vec2(-0.707, 0.707), vec2(0.707, -0.707), vec2(-0.707, -0.707)
      );
      for (int i = 0; i < 8; i++) {
        vec3 s1 = texture(uPhoto, clamp(vUv + dirs[i] * rad, 0.0, 1.0)).rgb;
        vec3 s2 = texture(uPhoto, clamp(vUv + dirs[i] * rad * 2.1, 0.0, 1.0)).rgb;
        float l1 = dot(s1, vec3(0.2126, 0.7152, 0.0722));
        float l2 = dot(s2, vec3(0.2126, 0.7152, 0.0722));
        bloom += s1 * smoothstep(0.68, 0.98, l1) * 0.65 + s2 * smoothstep(0.70, 1.0, l2) * 0.35;
      }
      bloom = (bloom / 8.0) * vec3(1.0, 0.72, 0.42);
      vec3 screened = 1.0 - (1.0 - c) * (1.0 - clamp(bloom, 0.0, 1.0));
      c = mix(c, screened, min(0.85, uHalation * 0.78));
    }

    // 9. Radial vignette
    if (uVignette > 0.0001) {
      float d = distance(vUv, vec2(0.5)) * 1.41421356;
      float v = 1.0 - uVignette * 0.65 * smoothstep(0.32, 1.12, d);
      c *= v;
    }

    // 10. Fine monochrome film grain
    if (uGrain > 0.0001) {
      float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
      float weight = 0.45 + 0.55 * (1.0 - abs(lum - 0.5) * 2.0);
      float n = (hash12(vUv * uResolution) - 0.5) * uGrain * 0.16 * weight;
      c += n;
    }

    fragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
  }`;

  function decodeBase64Bytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function clamp01(v) { return v <= 0 ? 0 : v >= 1 ? 1 : v; }
  function smoothstep(e0, e1, x) {
    const t = clamp01((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  }

  class GpuGrader {
    constructor(canvas, histCanvas = null) {
      this.canvas = canvas;
      this.histCanvas = histCanvas;
      this.gl = null;
      this.supported = false;
      this.hasPhoto = false;
      this.hasLut = false;
      this.lutSize = 2;
      this.lutBytes = null;
      this.lutKey = null;
      this.samplePixels = null;
      this.rafId = 0;
      this.params = {
        strength: 1, exposure: 0, contrast: 0, highlights: 0, shadows: 0,
        whites: 0, blacks: 0, temp: 0, tint: 0, vibrance: 0, saturation: 0,
        splitHiHue: 38, splitHiSat: 0, splitShHue: 205, splitShSat: 0,
        sharpen: 0, halation: 0, aberration: 0, fade: 0, vignette: 0, grain: 0
      };
      this._sampleCanvas = document.createElement('canvas');
      this._sampleCanvas.width = 64;
      this._sampleCanvas.height = 44;
      this._sampleCtx = this._sampleCanvas.getContext('2d', {willReadFrequently: true});
      this._init();
    }

    _init() {
      if (!this.canvas) return;
      const gl = this.canvas.getContext('webgl2', {
        alpha: false, antialias: false, depth: false, stencil: false,
        preserveDrawingBuffer: false, powerPreference: 'high-performance'
      });
      if (!gl) return;

      const compile = (type, src) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          console.error('Shader error:', gl.getShaderInfoLog(shader));
          gl.deleteShader(shader);
          return null;
        }
        return shader;
      };

      const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
      if (!vs || !fs) return;
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error('Program link error:', gl.getProgramInfoLog(prog));
        return;
      }
      gl.useProgram(prog);

      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const posLoc = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

      this.photoTex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);

      this.lutTex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_3D, this.lutTex);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      const identity = new Uint8Array([
        0,0,0,255, 255,0,0,255, 0,255,0,255, 255,255,0,255,
        0,0,255,255, 255,0,255,255, 0,255,255,255, 255,255,255,255
      ]);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 2, 2, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, identity);

      gl.uniform1i(gl.getUniformLocation(prog, 'uPhoto'), 0);
      gl.uniform1i(gl.getUniformLocation(prog, 'uLut'), 1);

      this.gl = gl;
      this.prog = prog;
      this.u = {
        hasLut: gl.getUniformLocation(prog, 'uHasLut'),
        lutSize: gl.getUniformLocation(prog, 'uLutSize'),
        strength: gl.getUniformLocation(prog, 'uStrength'),
        exposure: gl.getUniformLocation(prog, 'uExposure'),
        contrast: gl.getUniformLocation(prog, 'uContrast'),
        highlights: gl.getUniformLocation(prog, 'uHighlights'),
        shadows: gl.getUniformLocation(prog, 'uShadows'),
        whites: gl.getUniformLocation(prog, 'uWhites'),
        blacks: gl.getUniformLocation(prog, 'uBlacks'),
        temp: gl.getUniformLocation(prog, 'uTemp'),
        tint: gl.getUniformLocation(prog, 'uTint'),
        vibrance: gl.getUniformLocation(prog, 'uVibrance'),
        saturation: gl.getUniformLocation(prog, 'uSaturation'),
        hasHsl: gl.getUniformLocation(prog, 'uHasHsl'),
        hsl: gl.getUniformLocation(prog, 'uHsl[0]'),
        splitHiHue: gl.getUniformLocation(prog, 'uSplitHiHue'),
        splitHiSat: gl.getUniformLocation(prog, 'uSplitHiSat'),
        splitShHue: gl.getUniformLocation(prog, 'uSplitShHue'),
        splitShSat: gl.getUniformLocation(prog, 'uSplitShSat'),
        sharpen: gl.getUniformLocation(prog, 'uSharpen'),
        halation: gl.getUniformLocation(prog, 'uHalation'),
        aberration: gl.getUniformLocation(prog, 'uAberration'),
        fade: gl.getUniformLocation(prog, 'uFade'),
        vignette: gl.getUniformLocation(prog, 'uVignette'),
        grain: gl.getUniformLocation(prog, 'uGrain'),
        resolution: gl.getUniformLocation(prog, 'uResolution')
      };
      this.supported = true;
    }

    setImage(img) {
      const srcW = img ? (img.naturalWidth || img.width || 0) : 0;
      const srcH = img ? (img.naturalHeight || img.height || 0) : 0;
      if (!this.supported || !srcW || !srcH) return false;
      const gl = this.gl;
      const maxDim = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 2048, 2560);
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const w = Math.max(1, Math.round(srcW * scale));
      const h = Math.max(1, Math.round(srcH * scale));
      if (this.canvas.width !== w || this.canvas.height !== h) {
        this.canvas.width = w;
        this.canvas.height = h;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.photoTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      // Sample compact 64x44 pixels once for stall-free real-time RGB histogram
      if (this._sampleCtx) {
        this._sampleCtx.drawImage(img, 0, 0, 64, 44);
        this.samplePixels = this._sampleCtx.getImageData(0, 0, 64, 44).data;
      }
      this.hasPhoto = true;
      this.scheduleRender();
      return true;
    }

    setLut(table) {
      if (!this.supported) return;
      if (!table || !table.rgba8 || !table.size) {
        this.clearLut();
        return;
      }
      const key = `${table.id || ''}:${table.size}`;
      const bytes = table._bytes || (table._bytes = decodeBase64Bytes(table.rgba8));
      if (this.lutKey !== key) {
        const gl = this.gl;
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_3D, this.lutTex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, table.size, table.size, table.size,
                      0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
        this.lutSize = table.size;
        this.lutBytes = bytes;
        this.lutKey = key;
      }
      this.hasLut = true;
      this.scheduleRender();
    }

    clearLut() {
      if (!this.supported) return;
      this.hasLut = false;
      this.lutBytes = null;
      this.lutKey = null;
      this.scheduleRender();
    }

    setParams(next) {
      Object.assign(this.params, next);
      this.scheduleRender();
    }

    scheduleRender() {
      if (!this.supported || !this.hasPhoto || this.rafId) return;
      this.rafId = requestAnimationFrame(() => {
        this.rafId = 0;
        this.render();
      });
    }

    render() {
      if (!this.supported || !this.hasPhoto) return;
      const gl = this.gl;
      const p = this.params;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.useProgram(this.prog);
      gl.uniform1f(this.u.hasLut, this.hasLut ? 1.0 : 0.0);
      gl.uniform1f(this.u.lutSize, this.lutSize);
      gl.uniform1f(this.u.strength, p.strength);
      gl.uniform1f(this.u.exposure, p.exposure);
      gl.uniform1f(this.u.contrast, p.contrast);
      gl.uniform1f(this.u.highlights, p.highlights);
      gl.uniform1f(this.u.shadows, p.shadows);
      gl.uniform1f(this.u.whites, p.whites);
      gl.uniform1f(this.u.blacks, p.blacks);
      gl.uniform1f(this.u.temp, p.temp);
      gl.uniform1f(this.u.tint, p.tint);
      gl.uniform1f(this.u.vibrance, p.vibrance);
      gl.uniform1f(this.u.saturation, p.saturation);
      const hslArr = new Float32Array([
        p.hslRedH || 0, p.hslRedS || 0, p.hslRedL || 0,
        p.hslOrangeH || 0, p.hslOrangeS || 0, p.hslOrangeL || 0,
        p.hslYellowH || 0, p.hslYellowS || 0, p.hslYellowL || 0,
        p.hslGreenH || 0, p.hslGreenS || 0, p.hslGreenL || 0,
        p.hslBlueH || 0, p.hslBlueS || 0, p.hslBlueL || 0,
        p.hslPurpleH || 0, p.hslPurpleS || 0, p.hslPurpleL || 0,
      ]);
      let hasHsl = 0.0;
      for (let i = 0; i < 18; i++) { if (Math.abs(hslArr[i]) > 0.0001) { hasHsl = 1.0; break; } }
      gl.uniform1f(this.u.hasHsl, hasHsl);
      gl.uniform3fv(this.u.hsl, hslArr);
      gl.uniform1f(this.u.splitHiHue, p.splitHiHue ?? 38);
      gl.uniform1f(this.u.splitHiSat, p.splitHiSat ?? 0);
      gl.uniform1f(this.u.splitShHue, p.splitShHue ?? 205);
      gl.uniform1f(this.u.splitShSat, p.splitShSat ?? 0);
      gl.uniform1f(this.u.sharpen, p.sharpen);
      gl.uniform1f(this.u.halation, p.halation ?? 0);
      gl.uniform1f(this.u.aberration, p.aberration ?? 0);
      gl.uniform1f(this.u.fade, p.fade);
      gl.uniform1f(this.u.vignette, p.vignette);
      gl.uniform1f(this.u.grain, p.grain);
      gl.uniform2f(this.u.resolution, this.canvas.width, this.canvas.height);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      this.drawHistogram();
    }

    drawHistogram() {
      if (!this.histCanvas || !this.samplePixels) return;
      const ctx = this.histCanvas.getContext('2d');
      if (!ctx) return;
      const bins = 64;
      const rBin = new Float32Array(bins);
      const gBin = new Float32Array(bins);
      const bBin = new Float32Array(bins);
      const p = this.params;
      const evMul = Math.pow(2, p.exposure * 0.65);
      const data = this.samplePixels;
      const lut = this.hasLut && p.strength > 0.0001 ? this.lutBytes : null;
      const n = this.lutSize;
      const n1 = n - 1;
      const n2 = n * n;

      for (let i = 0; i < data.length; i += 4) {
        let r = (data[i] / 255) * evMul;
        let g = (data[i + 1] / 255) * evMul;
        let b = (data[i + 2] / 255) * evMul;
        if (p.temp || p.tint) {
          r += p.temp * 0.14 + p.tint * 0.06;
          g += -p.tint * 0.10;
          b += -p.temp * 0.14 + p.tint * 0.06;
        }
        if (p.highlights || p.shadows || p.whites || p.blacks) {
          const r0 = clamp01(r), g0 = clamp01(g), b0 = clamp01(b);
          const l0 = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0;
          if (p.shadows) {
            const sm = (1 - smoothstep(0, 0.55, l0)) * p.shadows * 0.30;
            r += sm * (1 - r0 * 0.5); g += sm * (1 - g0 * 0.5); b += sm * (1 - b0 * 0.5);
          }
          if (p.highlights) {
            const hm = smoothstep(0.45, 1, l0) * p.highlights * 0.30;
            r += hm * (0.5 + r0 * 0.5); g += hm * (0.5 + g0 * 0.5); b += hm * (0.5 + b0 * 0.5);
          }
          if (p.blacks) { const bm = (1 - smoothstep(0, 0.28, l0)) * p.blacks * 0.18; r += bm; g += bm; b += bm; }
          if (p.whites) { const wm = smoothstep(0.72, 1, l0) * p.whites * 0.18; r += wm; g += wm; b += wm; }
        }
        if (p.contrast) {
          const cf = 1 + p.contrast * 0.55;
          r = (r - 0.5) * cf + 0.5; g = (g - 0.5) * cf + 0.5; b = (b - 0.5) * cf + 0.5;
        }
        if (p.vibrance) {
          const cMax = Math.max(r, g, b), cMin = Math.min(r, g, b);
          const avg = (r + g + b) / 3;
          const amt = p.vibrance * (1 - clamp01(cMax - cMin)) * 0.85;
          r += (r - avg) * amt; g += (g - avg) * amt; b += (b - avg) * amt;
        }
        if (p.saturation) {
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const sf = 1 + p.saturation;
          r = lum + (r - lum) * sf; g = lum + (g - lum) * sf; b = lum + (b - lum) * sf;
        }
        r = clamp01(r); g = clamp01(g); b = clamp01(b);
        if (lut && n >= 2) {
          const ri = Math.round(r * n1), gi = Math.round(g * n1), bi = Math.round(b * n1);
          const idx = (ri + gi * n + bi * n2) * 4;
          const lr = lut[idx] / 255, lg = lut[idx + 1] / 255, lb = lut[idx + 2] / 255;
          const s = p.strength;
          r = r + (lr - r) * s; g = g + (lg - g) * s; b = b + (lb - b) * s;
        }
        if (p.fade > 0.0001) {
          const lift = p.fade * 0.16, sc = 1 - lift * 0.65;
          r = lift + r * sc; g = lift + g * sc; b = lift + b * sc;
        }
        if ((p.splitHiSat || 0) > 0.0001 || (p.splitShSat || 0) > 0.0001) {
          const lumSt = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const hueRgb = deg => {
            const hh = (((deg % 360) + 360) % 360) / 60;
            const xx = 1 - Math.abs((hh % 2) - 1);
            if (hh < 1) return [1, xx, 0];
            if (hh < 2) return [xx, 1, 0];
            if (hh < 3) return [0, 1, xx];
            if (hh < 4) return [0, xx, 1];
            if (hh < 5) return [xx, 0, 1];
            return [1, 0, xx];
          };
          if ((p.splitHiSat || 0) > 0.0001) {
            const [tr, tg, tb] = hueRgb(p.splitHiHue ?? 38);
            const w = smoothstep(0.42, 0.96, lumSt) * p.splitHiSat * 0.28;
            r += (tr - 0.5) * w; g += (tg - 0.5) * w; b += (tb - 0.5) * w;
          }
          if ((p.splitShSat || 0) > 0.0001) {
            const [tr, tg, tb] = hueRgb(p.splitShHue ?? 205);
            const w = (1 - smoothstep(0.04, 0.58, lumSt)) * p.splitShSat * 0.28;
            r += (tr - 0.5) * w; g += (tg - 0.5) * w; b += (tb - 0.5) * w;
          }
        }
        rBin[Math.min(bins - 1, (clamp01(r) * bins) | 0)]++;
        gBin[Math.min(bins - 1, (clamp01(g) * bins) | 0)]++;
        bBin[Math.min(bins - 1, (clamp01(b) * bins) | 0)]++;
      }

      let peak = 1;
      for (let i = 1; i < bins - 1; i++) {
        peak = Math.max(peak, rBin[i], gBin[i], bBin[i]);
      }
      const w = this.histCanvas.width;
      const h = this.histCanvas.height;
      ctx.clearRect(0, 0, w, h);
      const isDark = document.documentElement.dataset.theme === 'dark';
      const drawCurve = (arr, fill) => {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let i = 0; i < bins; i++) {
          const x = (i / (bins - 1)) * w;
          const y = h - Math.min(1, Math.sqrt(arr[i] / peak)) * (h - 3);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
      };
      ctx.globalCompositeOperation = isDark ? 'screen' : 'multiply';
      drawCurve(rBin, isDark ? 'rgba(218,108,98,.48)' : 'rgba(196,86,78,.30)');
      drawCurve(gBin, isDark ? 'rgba(116,184,128,.48)' : 'rgba(84,148,96,.30)');
      drawCurve(bBin, isDark ? 'rgba(104,152,216,.48)' : 'rgba(78,124,186,.30)');
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  window.GpuGrader = GpuGrader;
})();
