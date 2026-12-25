// Named art slots. Drop a PNG at assets/<slot>.png and it replaces the drawn shape.
// Nothing here changes the look when a file is missing: every slot falls back to the
// procedural version in world.js / entities.js / hud.js / aim.js.
window.ART = (function () {
  const SLOTS = (window.THEME && THEME.assets) || {};
  const img = {};
  const status = {};
  const texCache = {};
  let loaded = false;

  function kebab(s) { return s.replace(/[A-Z]/g, function (c) { return '-' + c.toLowerCase(); }); }

  function load() {
    if (loaded) return;
    loaded = true;
    Object.keys(SLOTS).forEach(function (slot) {
      const i = new Image();
      status[slot] = 'loading';
      i.onload = function () { status[slot] = 'ok'; };
      i.onerror = function () {
        if (i.dataset.tried) { status[slot] = 'missing'; return; }
        i.dataset.tried = '1';
        i.src = 'assets/' + kebab(slot) + '.png';
      };
      i.src = 'assets/' + slot + '.png';
      img[slot] = i;
    });
  }

  function ready(slot) {
    const i = img[slot];
    return !!(i && status[slot] === 'ok' && i.naturalWidth > 0);
  }

  // draw a background plate into its rect; returns true when an asset was used
  function plate(ctx, slot) {
    if (!ready(slot)) return false;
    const r = SLOTS[slot].rect, L = W.L;
    ctx.drawImage(img[slot], r[0] * L.w, r[1] * L.h, r[2] * L.w, r[3] * L.h);
    return true;
  }

  // draw a sprite centred at (x, y) with the given width and height
  function sprite(ctx, slot, x, y, w, h, alpha, rot) {
    if (!ready(slot)) return false;
    ctx.save();
    if (alpha !== undefined) ctx.globalAlpha = alpha;
    if (rot) { ctx.translate(x, y); ctx.rotate(rot); x = 0; y = 0; }
    ctx.drawImage(img[slot], x - w / 2, y - h / 2, w, h);
    ctx.restore();
    return true;
  }

  function report() {
    const out = {};
    Object.keys(SLOTS).forEach(function (s) { out[s] = status[s] || 'idle'; });
    return out;
  }

  function texture(slot) {
    if (!ready(slot)) return null;
    if (!texCache[slot] && window.THREE) {
      const t = new window.THREE.Texture(img[slot]);
      t.needsUpdate = true;
      t.colorSpace = window.THREE.SRGBColorSpace;
      texCache[slot] = t;
    }
    return texCache[slot] || null;
  }

  return { SLOTS: SLOTS, load: load, ready: ready, plate: plate, sprite: sprite, report: report, texture: texture };
})();
