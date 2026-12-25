// Perf overlay: off unless ?perf=1. ?tier=auto|high|medium|low|minimal picks a tier.
// The stack lane owns the real implementation; this mounts theirs when window.R3D.perf
// exists, otherwise it reports what the active renderer exposes.
window.PERF = (function () {
  const q = new URLSearchParams(location.search);
  const want = q.get('perf') === '1' || q.get('perf') === 'true';
  const tierArg = (q.get('tier') || 'auto').toLowerCase();
  const TIERS = ['minimal', 'low', 'medium', 'high'];
  const S = { enabled: want, tier: tierArg, frames: [], p95: 0, fps: 0, el: null, acc: 0, shown: 0 };

  function pickTier(p95) {
    if (tierArg !== 'auto') return TIERS.indexOf(tierArg) >= 0 ? tierArg : 'medium';
    if (p95 <= 12) return 'high';
    if (p95 <= 16.7) return 'medium';
    if (p95 <= 24) return 'low';
    return 'minimal';
  }

  function info() {
    const r3 = window.RENDER3D && window.RENDER3D.W3;
    const r = r3 && r3.renderer;
    const out = {
      renderer: r ? 'three' : 'canvas2d',
      calls: r && r.info ? r.info.render.calls : 0,
      tris: r && r.info ? r.info.render.triangles : 0,
      textures: r && r.info ? r.info.memory.textures : 0,
      megapixels: +(((r3 && r3.renderer && r3.renderer.domElement.width) || window.innerWidth * 2) *
        ((r3 && r3.renderer && r3.renderer.domElement.height) || window.innerHeight * 2) / 1e6).toFixed(2),
      shadows: r && r.shadowMap ? (r.shadowMap.enabled ? 'on' : 'off') : 'off',
      passes: (window.THEME && THEME.postPasses) || ['tone', 'bloom', 'vignette', 'grain', 'chroma']
    };
    return out;
  }

  function mount() {
    if (!S.enabled || S.el) return;
    const d = document.createElement('div');
    d.id = 'perf';
    d.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9;font:11px/1.35 ui-monospace,Menlo,monospace;' +
      'color:#dff1e2;background:rgba(4,8,12,0.72);border:1px solid rgba(255,255,255,0.14);border-radius:6px;' +
      'padding:6px 8px;white-space:pre;pointer-events:none;letter-spacing:0.02em';
    document.body.appendChild(d);
    S.el = d;
  }

  function frame(dt) {
    if (!S.enabled) return;
    mount();
    S.frames.push(dt);
    if (S.frames.length > 180) S.frames.shift();
    S.acc += dt; S.shown++;
    if (S.acc < 250) return;
    S.acc = 0;
    const sorted = S.frames.slice().sort((a, b) => a - b);
    S.p95 = sorted.length ? sorted[Math.floor(sorted.length * 0.95)] : 0;
    S.fps = Math.round(1000 / (S.frames.reduce((a, b) => a + b, 0) / Math.max(1, S.frames.length)));
    if (tierArg === 'auto' && S.shown > 60) S.tier = pickTier(S.p95);
    const i = info();
    const col = S.p95 <= 16.7 ? '#7fe08a' : (S.p95 <= 20 ? '#f0c060' : '#e2683f');
    S.el.style.color = col;
    S.el.textContent =
      'tier ' + S.tier + '  ' + i.renderer + '\n' +
      'p95 ' + S.p95.toFixed(1) + ' ms   fps ' + S.fps + '\n' +
      'calls ' + i.calls + '   tris ' + (i.tris > 9999 ? (i.tris / 1000).toFixed(1) + 'k' : i.tris) + '\n' +
      'mp ' + i.megapixels + '   tex ' + i.textures + '   shadow ' + i.shadows + '\n' +
      'passes ' + i.passes.join(',');
  }

  return { mount: mount, frame: frame, state: S };
})();
