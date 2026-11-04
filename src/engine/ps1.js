/* ps1.js — the "PS1/PS2 look" renderer.
   - Vertex-snapped, affine-textured, Gouraud (per-vertex) lit materials
   - Low internal resolution, half-res bloom, quantized color with Bayer dither */
import * as THREE from 'three';

// Keep r149-style color handling: hex colors and canvas textures are used as-is (no sRGB conversion).
THREE.ColorManagement.enabled = false;
const T = THREE;
const PS1_ = {};
{
  const MAXL = 12; // per-vertex point lights per scene

  // Live "look dial". Every View reads from this each frame.
  const S = { lines: 480, jitter: 0, affine: 0, bloom: 1.15, bits: 6, dither: 1, fog: 1.05, filter: 'nearest', crt: 0 };
  const PRESETS = {
    ps1: { lines: 240, jitter: 1.5, affine: 1, bloom: 0.35, bits: 5, dither: 1, fog: 0.75, filter: 'nearest', crt: 0 },
    mix: { lines: 480, jitter: 0, affine: 0, bloom: 1.15, bits: 6, dither: 1, fog: 1.05, filter: 'nearest', crt: 0 },
    ps2: { lines: 448, jitter: 0, affine: 0, bloom: 1.25, bits: 6, dither: 1, fog: 1.3, filter: 'linear', crt: 1 },
  };

  /* ---------- textures ---------- */
  const textures = [];
  function applyFilter(t) {
    const lin = S.filter === 'linear' || t.userData.smooth;
    t.magFilter = lin ? T.LinearFilter : T.NearestFilter;
    t.minFilter = lin ? T.LinearMipmapLinearFilter : T.NearestFilter;
    t.generateMipmaps = lin;
    t.needsUpdate = true;
  }
  function tex(canvas, o = {}) {
    const t = new T.CanvasTexture(canvas);
    t.wrapS = t.wrapT = o.clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping;
    t.userData.smooth = !!o.smooth;
    t.name = o.name || '';
    applyFilter(t);
    textures.push(t);
    return t;
  }
  function refilter() { textures.forEach(applyFilter); }

  /* ---------- scene environment (shared uniforms) ---------- */
  function env(o = {}) {
    const lp = [], lc = [], lr = [];
    for (let i = 0; i < MAXL; i++) { lp.push(new T.Vector3(0, -9999, 0)); lc.push(new T.Color(0, 0, 0)); lr.push(1); }
    const u = {
      uRes: { value: new T.Vector2(320, 240) }, uJitter: { value: 1 }, uAffine: { value: 1 },
      uLightPos: { value: lp }, uLightCol: { value: lc }, uLightRange: { value: lr },
      uAmbient: { value: new T.Color(o.ambient ?? 0x1a1030) },
      uSky: { value: new T.Color(o.sky ?? 0x3a2a60) },
      uGround: { value: new T.Color(o.ground ?? 0x140a18) },
      uFogColor: { value: new T.Color(o.fogColor ?? 0x2a1040) },
      uFogNear: { value: o.fogNear ?? 20 }, uFogFar: { value: o.fogFar ?? 140 }, uFogMul: { value: 1 },
    };
    return { u, pool: [], fixed: [] };
  }
  // pool: static lights, nearest ones to `focus` win. fixed: always on (underglow, uplights...).
  function updateLights(e, focus) {
    const u = e.u; let n = 0;
    const set = (L) => {
      u.uLightPos.value[n].copy(L.pos);
      u.uLightCol.value[n].copy(L.color).multiplyScalar(L.intensity ?? 1);
      u.uLightRange.value[n] = L.range; n++;
    };
    for (const L of e.fixed) { if (n < MAXL) set(L); }
    if (e.pool.length && n < MAXL) {
      const arr = e.pool.map((L) => [L.pos.distanceToSquared(focus), L]).sort((a, b) => a[0] - b[0]);
      for (const p of arr) { if (n >= MAXL) break; set(p[1]); }
    }
    for (; n < MAXL; n++) { u.uLightCol.value[n].setRGB(0, 0, 0); u.uLightPos.value[n].set(0, -9999, 0); }
  }

  /* ---------- the PS1 material ---------- */
  const VS = `
  #define MAXL ${MAXL}
  uniform vec2 uRes; uniform float uJitter; uniform float uAffine;
  uniform vec3 uLightPos[MAXL]; uniform vec3 uLightCol[MAXL]; uniform float uLightRange[MAXL];
  uniform vec3 uAmbient; uniform vec3 uSky; uniform vec3 uGround;
  uniform float uFogNear; uniform float uFogFar; uniform float uFogMul;
  uniform vec2 uUvOff; uniform vec2 uUvScale; uniform float uSpec;
  varying vec3 vUvw; varying vec3 vLight; varying float vFog; varying vec3 vCol;
  varying vec3 vRefl; varying float vFres; varying vec3 vSpec;
  void main() {
    vec4 lp = vec4(position, 1.0); vec3 ln = normal;
    #ifdef USE_INSTANCING
      lp = instanceMatrix * lp; ln = mat3(instanceMatrix) * ln;   // instanced meshes (crowds)
    #endif
    vec4 wp = modelMatrix * lp;
    vec3 n = normalize(mat3(modelMatrix) * ln);
    vec3 V = normalize(wp.xyz - cameraPosition);
    vec3 L = uAmbient + mix(uGround, uSky, n.y * 0.5 + 0.5);
    vec3 Sp = vec3(0.0);
    for (int i = 0; i < MAXL; i++) {
      vec3 d = uLightPos[i] - wp.xyz; float dist = length(d) + 1e-4;
      float a = clamp(1.0 - dist / uLightRange[i], 0.0, 1.0); a *= a;
      L += uLightCol[i] * a * max(dot(n, d / dist) * 0.7 + 0.3, 0.0);
      if (uSpec > 0.0) Sp += uLightCol[i] * a * pow(max(dot(reflect(-d / dist, n), -V), 0.0), 24.0);
    }
    vLight = L; vSpec = Sp;
    vRefl = reflect(V, n);
    vFres = pow(1.0 - clamp(dot(-V, n), 0.0, 1.0), 2.0);
    #ifdef USE_COLOR
      vCol = color;
    #else
      vCol = vec3(1.0);
    #endif
    #ifdef USE_INSTANCING_COLOR
      vCol *= instanceColor;
    #endif
    vec4 mv = viewMatrix * wp;
    vec4 p = projectionMatrix * mv;
    if (uJitter > 0.0) {                       // snap vertices to a coarse screen grid
      vec2 g = uRes * 0.5 / uJitter;
      p.xy = floor(p.xy / p.w * g + 0.5) / g * p.w;
    }
    gl_Position = p;
    float w = mix(1.0, p.w, uAffine);          // affine (screen-space) texture warp
    vUvw = vec3((uv * uUvScale + uUvOff) * w, w);
    vFog = clamp((-mv.z - uFogNear * uFogMul) / ((uFogFar - uFogNear) * uFogMul), 0.0, 1.0);
  }`;
  const FS = `
  uniform sampler2D map; uniform sampler2D emap; uniform float uHasMap; uniform float uHasEmap;
  uniform vec3 uColor; uniform vec3 uEmissive; uniform float uBoost; uniform float uLit; uniform float uEmBoost;
  uniform float uAlphaTest; uniform float uOpacity; uniform float uAdd; uniform float uFogOn; uniform vec3 uFogColor;
  uniform sampler2D envMap; uniform float uEnvAmt; uniform float uSpec;
  varying vec3 vUvw; varying vec3 vLight; varying float vFog; varying vec3 vCol;
  varying vec3 vRefl; varying float vFres; varying vec3 vSpec;
  void main() {
    vec2 uv = vUvw.xy / vUvw.z;
    vec4 t = vec4(1.0);
    if (uHasMap > 0.5) t = texture2D(map, uv);
    if (t.a < uAlphaTest) discard;
    vec3 base = t.rgb * uColor * vCol;
    vec3 surf = base * vLight * uLit;                                  // lit surfaces
    vec3 glow = base * uBoost * (1.0 - uLit) + uEmissive;              // light sources
    if (uHasEmap > 0.5) glow += texture2D(emap, uv).rgb * uEmBoost;
    if (uEnvAmt > 0.0) {                       // fake glossy reflection (sphere-ish env lookup)
      vec3 r = normalize(vRefl);
      vec2 euv = vec2(atan(r.z, r.x) * 0.15915 + 0.5, asin(clamp(r.y, -1.0, 1.0)) * 0.31831 + 0.5);
      surf += texture2D(envMap, euv).rgb * uEnvAmt * (0.08 + 0.92 * vFres);
    }
    surf += vSpec * uSpec;
    float f = vFog * uFogOn;
    // haze swallows surfaces, but lights punch through it (city lights from a distance)
    vec3 c = uAdd > 0.5 ? (surf + glow) * (1.0 - f * 0.7) : mix(surf, uFogColor, f) + glow * (1.0 - f * 0.62);
    gl_FragColor = vec4(c, t.a * uOpacity);
  }`;

  function mat(e, o = {}) {
    const u = Object.assign({}, e.u, {
      map: { value: o.map || null }, emap: { value: o.emap || null },
      uHasMap: { value: o.map ? 1 : 0 }, uHasEmap: { value: o.emap ? 1 : 0 },
      uColor: { value: new T.Color(o.color ?? 0xffffff) },
      uEmissive: { value: new T.Color(o.emissive ?? 0x000000) },
      uBoost: { value: o.boost ?? 1 }, uEmBoost: { value: o.emBoost ?? 1 },
      uLit: { value: o.lit === false ? 0 : 1 },
      uAlphaTest: { value: o.alphaTest ?? 0 }, uOpacity: { value: o.opacity ?? 1 },
      uAdd: { value: o.additive ? 1 : 0 }, uFogOn: { value: o.fog ?? 1 },
      uUvOff: { value: new T.Vector2(0, 0) }, uUvScale: { value: new T.Vector2(o.rx ?? 1, o.ry ?? 1) },
      envMap: { value: o.envMap || null }, uEnvAmt: { value: o.envMap ? (o.envAmt ?? 0.5) : 0 }, uSpec: { value: o.spec ?? 0 },
    });
    const transparent = !!(o.additive || o.transparent || (o.opacity ?? 1) < 1);
    return new T.ShaderMaterial({
      uniforms: u, vertexShader: VS, fragmentShader: FS,
      vertexColors: !!o.vertexColors, transparent,
      depthWrite: o.depthWrite ?? !transparent,
      side: o.side ?? T.FrontSide,
      blending: o.additive ? T.AdditiveBlending : T.NormalBlending,
      polygonOffset: !!o.po, polygonOffsetFactor: o.po ? -1 : 0, polygonOffsetUnits: o.po ? -o.po : 0,
    });
  }

  /* ---------- post: bloom + quantize/dither ---------- */
  const VS_PASS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const FS_BRIGHT = `uniform sampler2D tIn; uniform float uThr; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tIn, vUv).rgb; float l = max(c.r, max(c.g, c.b));
    gl_FragColor = vec4(c * smoothstep(uThr, uThr + 0.35, l), 1.0); }`;
  const FS_BLUR = `uniform sampler2D tIn; uniform vec2 uDir; varying vec2 vUv;
    void main(){ vec3 c = texture2D(tIn, vUv).rgb * 0.227;
    c += (texture2D(tIn, vUv + uDir * 1.385).rgb + texture2D(tIn, vUv - uDir * 1.385).rgb) * 0.316;
    c += (texture2D(tIn, vUv + uDir * 3.231).rgb + texture2D(tIn, vUv - uDir * 3.231).rgb) * 0.070;
    gl_FragColor = vec4(c, 1.0); }`;
  const FS_COMP = `uniform sampler2D tScene; uniform sampler2D tBloom;
    uniform float uBloom; uniform float uBits; uniform float uDither; uniform vec3 uLift; varying vec2 vUv;
    float b2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
    float b4(vec2 a){ return b2(0.5 * a) * 0.25 + b2(a); }
    void main(){
      vec3 c = texture2D(tScene, vUv).rgb + texture2D(tBloom, vUv).rgb * uBloom;
      c = clamp(c + uLift * (1.0 - c), 0.0, 1.0);
      float lv = pow(2.0, uBits) - 1.0;
      float d = uDither > 0.5 ? b4(gl_FragCoord.xy) : 0.5;
      gl_FragColor = vec4(floor(c * lv + d) / lv, 1.0);
    }`;

  class View {
    constructor(canvas) {
      this.canvas = canvas;
      this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
      this.r.setPixelRatio(1);
      this.r.outputColorSpace = T.LinearSRGBColorSpace;
      this.ps = new T.Scene(); this.pc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.ps.add(this.quad);
      const sm = (uniforms, fs) => new T.ShaderMaterial({ uniforms, vertexShader: VS_PASS, fragmentShader: fs, depthTest: false, depthWrite: false });
      this.mBright = sm({ tIn: { value: null }, uThr: { value: 0.72 } }, FS_BRIGHT);
      this.mBlur = sm({ tIn: { value: null }, uDir: { value: new T.Vector2() } }, FS_BLUR);
      this.mComp = sm({ tScene: { value: null }, tBloom: { value: null }, uBloom: { value: 1 }, uBits: { value: 5 },
        uDither: { value: 1 }, uLift: { value: new T.Color(0x0c0016) } }, FS_COMP);
      this.w = this.h = 0;
    }
    get aspect() { return Math.max(0.5, (this.canvas.clientWidth || innerWidth) / (this.canvas.clientHeight || innerHeight)); }
    size() {
      const h = Math.round(S.lines), w = Math.round(h * this.aspect);
      if (w === this.w && h === this.h) return;
      this.w = w; this.h = h; this.r.setSize(w, h, false);
      const mk = (a, b, opt) => new T.WebGLRenderTarget(a, b, Object.assign({
        type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false }, opt));
      [this.rt, this.a, this.b].forEach((x) => x && x.dispose());
      this.rt = mk(w, h, { depthBuffer: true, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      this.a = mk(Math.max(1, w >> 1), Math.max(1, h >> 1));
      this.b = mk(Math.max(1, w >> 1), Math.max(1, h >> 1));
    }
    pass(m, target) { this.quad.material = m; this.r.setRenderTarget(target); this.r.render(this.ps, this.pc); }
    // def: { scene, camera, env, focus?, bloomThreshold?, lift? }
    render(d) {
      this.size();
      const u = d.env.u;
      if (d.camera.aspect !== this.w / this.h) { d.camera.aspect = this.w / this.h; d.camera.updateProjectionMatrix(); }
      u.uRes.value.set(this.w, this.h);
      u.uJitter.value = S.jitter; u.uAffine.value = S.affine; u.uFogMul.value = S.fog;
      updateLights(d.env, d.focus || d.camera.position);
      this.r.setRenderTarget(this.rt); this.r.render(d.scene, d.camera);
      this.stats = { calls: this.r.info.render.calls, tris: this.r.info.render.triangles };
      this.mBright.uniforms.uThr.value = d.bloomThreshold ?? 0.72;
      this.mBright.uniforms.tIn.value = this.rt.texture; this.pass(this.mBright, this.a);
      const bw = this.a.width, bh = this.a.height, bu = this.mBlur.uniforms;
      for (const s of [1, 2.2]) {
        bu.tIn.value = this.a.texture; bu.uDir.value.set(s / bw, 0); this.pass(this.mBlur, this.b);
        bu.tIn.value = this.b.texture; bu.uDir.value.set(0, s / bh); this.pass(this.mBlur, this.a);
      }
      const c = this.mComp.uniforms;
      c.tScene.value = this.rt.texture; c.tBloom.value = this.a.texture;
      c.uBloom.value = S.bloom; c.uBits.value = S.bits; c.uDither.value = S.dither;
      c.uLift.value.set(d.lift ?? 0x0c0016);
      this.pass(this.mComp, null);
    }
  }

  Object.assign(PS1_, { S, PRESETS, MAXL, tex, refilter, textures, env, mat, updateLights, View });
}
export const PS1 = PS1_;
