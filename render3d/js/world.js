window.W = (function () {
  const C = CFG.col;
  let w = 0, h = 0, dpr = 1, base = null, L = {};
  let stars = [], trees = [], ridge = [];

  function rnd(seed) {
    let s = seed;
    return function () { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
  }

  function layout() {
    const town = h * 0.665;
    L = {
      w: w, h: h,
      horizon: h * 0.372,
      ridgeY: h * 0.330,
      townY: town,
      townBase: h * 0.724,
      pathTop: h * 0.408,
      pathBot: town + h * 0.012,
      sillY: h * 0.768,
      cx: w * 0.5,
      padTop: h * 0.045
    };
    L.px = function (nx) { return nx * w; };
    L.py = function (ny) { return ny * h; };
    L.scaleAt = function (y) {
      const t = Math.max(0, Math.min(1, (y - L.pathTop) / (L.pathBot - L.pathTop)));
      return 0.42 + t * 0.85;
    };
    return L;
  }

  function buildStatic() {
    base = document.createElement('canvas');
    base.width = Math.round(w * dpr);
    base.height = Math.round(h * dpr);
    const g = base.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const R = rnd(20261226);

    if (!ART.plate(g, 'sky')) {
      const sky = g.createLinearGradient(0, 0, 0, L.horizon);
      sky.addColorStop(0, C.sky0);
      sky.addColorStop(0.55, C.sky1);
      sky.addColorStop(1, C.sky2);
      g.fillStyle = sky;
      g.fillRect(0, 0, w, L.horizon + 2);

      stars = [];
      for (let i = 0; i < 90; i++) {
        stars.push({ x: R() * w, y: R() * L.ridgeY * 0.92, r: 0.4 + R() * 1.0, a: 0.15 + R() * 0.55 });
      }
      g.fillStyle = '#cfe0f0';
      stars.forEach(function (s) { g.globalAlpha = s.a; g.beginPath(); g.arc(s.x, s.y, s.r, 0, 6.283); g.fill(); });
      g.globalAlpha = 1;

    }
    if (!ART.plate(g, 'ridgeFar')) {
      ridge = [];
      for (let x = 0; x <= w + 8; x += 8) {
        const y = L.ridgeY - Math.sin(x / w * 3.1) * h * 0.012 - Math.sin(x / w * 7.3 + 1.2) * h * 0.006;
        ridge.push([x, y]);
      }
      g.fillStyle = C.ridgeFar;
      g.beginPath(); g.moveTo(0, L.ridgeY + h * 0.06);
      ridge.forEach(function (p) { g.lineTo(p[0], p[1]); });
      g.lineTo(w, L.ridgeY + h * 0.06); g.closePath(); g.fill();
    }

    if (!ART.plate(g, 'ridgeMid')) {
      g.fillStyle = C.ridgeMid;
      g.beginPath(); g.moveTo(0, L.horizon);
      for (let x = 0; x <= w + 10; x += 10) {
        const y = L.horizon - Math.sin(x / w * 2.2 + 0.7) * h * 0.008 - Math.sin(x / w * 5.9) * h * 0.004;
        g.lineTo(x, y);
      }
      g.lineTo(w, L.horizon + h * 0.05); g.lineTo(0, L.horizon + h * 0.05); g.closePath(); g.fill();
    }

    if (!ART.plate(g, 'pass')) {
      const valley = g.createLinearGradient(0, L.horizon, 0, L.townBase);
      valley.addColorStop(0, '#0a1728');
      valley.addColorStop(0.45, '#0b1929');
      valley.addColorStop(1, '#070e1b');
      g.fillStyle = valley;
      g.fillRect(0, L.horizon - 1, w, L.townBase - L.horizon + 2);

      const low = g.createLinearGradient(0, L.townBase, 0, h);
      low.addColorStop(0, '#060c17');
      low.addColorStop(0.35, '#04070f');
      low.addColorStop(1, '#020409');
      g.fillStyle = low;
      g.fillRect(0, L.townBase - 1, w, h - L.townBase + 2);
    }

    if (!ART.plate(g, 'treeline')) {
      trees = [];
      const band = L.horizon + h * 0.004;
      for (let i = 0; i < 46; i++) {
        trees.push({ x: R() * w, y: band + R() * h * 0.006, s: 0.16 + R() * 0.22, near: false });
      }
      for (let i = 0; i < 6; i++) {
        trees.push({ x: R() * w * 0.16, y: L.horizon + h * 0.012 + R() * h * 0.055, s: 0.55 + R() * 0.55, near: true });
        trees.push({ x: w - R() * w * 0.16, y: L.horizon + h * 0.012 + R() * h * 0.055, s: 0.55 + R() * 0.55, near: true });
      }
      const tl = g.createLinearGradient(0, L.horizon - h * 0.012, 0, L.horizon + h * 0.02);
      tl.addColorStop(0, 'rgba(3,6,11,0.0)');
      tl.addColorStop(0.45, 'rgba(3,6,11,0.85)');
      tl.addColorStop(1, 'rgba(3,6,11,1)');
      g.fillStyle = tl;
      g.fillRect(0, L.horizon - h * 0.012, w, h * 0.033);
      trees.sort(function (a, b) { return a.s - b.s; });
      g.fillStyle = C.tree;
      trees.forEach(function (t) { pine(g, t.x, t.y, h * 0.055 * t.s); });
    }

    const pc = document.createElement('canvas');
    pc.width = Math.round(w * dpr); pc.height = Math.round(h * dpr);
    const pgx = pc.getContext('2d');
    pgx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const hg = pgx.createLinearGradient(L.cx - w * 0.24, 0, L.cx + w * 0.24, 0);
    hg.addColorStop(0, 'rgba(20,42,68,0)');
    hg.addColorStop(0.30, 'rgba(22,46,74,0.85)');
    hg.addColorStop(0.5, 'rgba(25,52,82,1)');
    hg.addColorStop(0.70, 'rgba(22,46,74,0.85)');
    hg.addColorStop(1, 'rgba(20,42,68,0)');
    pgx.fillStyle = hg;
    pgx.beginPath();
    pgx.moveTo(L.cx - w * 0.055, L.pathTop - h * 0.03);
    pgx.lineTo(L.cx + w * 0.055, L.pathTop - h * 0.03);
    pgx.lineTo(L.cx + w * 0.225, L.townY + h * 0.012);
    pgx.lineTo(L.cx - w * 0.225, L.townY + h * 0.012);
    pgx.closePath(); pgx.fill();
    const vg = pgx.createLinearGradient(0, L.pathTop - h * 0.05, 0, L.townY + h * 0.012);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.30, 'rgba(0,0,0,0.35)');
    vg.addColorStop(0.70, 'rgba(0,0,0,0.75)');
    vg.addColorStop(1, 'rgba(0,0,0,0.95)');
    pgx.globalCompositeOperation = 'destination-in';
    pgx.fillStyle = vg;
    pgx.fillRect(0, L.pathTop - h * 0.06, w, L.townY - L.pathTop + h * 0.08);
    g.globalAlpha = 0.55;
    g.drawImage(pc, 0, 0, w, h);
    g.globalAlpha = 1;
    for (let i = 0; i < 3; i++) {
      const hy = L.horizon + h * (0.045 + i * 0.055);
      const hz = g.createLinearGradient(0, hy - h * 0.02, 0, hy + h * 0.02);
      hz.addColorStop(0, 'rgba(20,40,64,0)');
      hz.addColorStop(0.5, 'rgba(20,40,64,0.28)');
      hz.addColorStop(1, 'rgba(20,40,64,0)');
      g.fillStyle = hz;
      g.fillRect(0, hy - h * 0.02, w, h * 0.04);
    }
    g.strokeStyle = 'rgba(120,150,180,0.13)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, L.townY - h * 0.004);
    g.lineTo(w, L.townY - h * 0.004);
    g.stroke();
    const shade = g.createLinearGradient(0, L.horizon, 0, L.horizon + h * 0.09);
    shade.addColorStop(0, 'rgba(4,7,13,0.55)');
    shade.addColorStop(1, 'rgba(4,7,13,0)');
    g.fillStyle = shade;
    g.fillRect(0, L.horizon, w, h * 0.09);
    ART.plate(g, 'town');
    ART.plate(g, 'nearSlope');
  }

  function pine(g, x, y, s) {
    const hh = s * 2.6;
    g.beginPath();
    g.moveTo(x, y - hh);
    g.lineTo(x + s * 0.62, y);
    g.lineTo(x - s * 0.62, y);
    g.closePath(); g.fill();
    g.beginPath();
    g.moveTo(x, y - hh * 0.62);
    g.lineTo(x + s * 0.82, y + hh * 0.16);
    g.lineTo(x - s * 0.82, y + hh * 0.16);
    g.closePath(); g.fill();
  }

  function resize(nw, nh, ndpr) {
    w = nw; h = nh; dpr = ndpr;
    layout();
    buildStatic();
  }

  function drawBase(ctx) {
    ctx.drawImage(base, 0, 0, w, h);
  }

  function glow(ctx, x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(0.35, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function firePositions(n) {
    const out = [];
    const span = 0.80;
    for (let i = 0; i < n; i++) {
      const f = n === 1 ? 0.5 : i / (n - 1);
      const x = (0.10 + f * span) * w + (i % 2 ? 1 : -1) * w * 0.012;
      out.push({ x: x, y: L.horizon + h * 0.003 + (i % 3) * h * 0.0035 });
    }
    return out;
  }

  function drawFires(ctx, t, fires, intensity) {
    for (let i = 0; i < fires.length; i++) {
      const f = fires[i];
      const fl0 = 0.75 + 0.25 * Math.sin(t * 0.006 + i * 2.1);
      if (ART.sprite(ctx, 'fire', f.x, f.y, w * 0.085, w * 0.085, Math.min(1, intensity * fl0))) continue;
      const fl = 0.75 + 0.25 * Math.sin(t * 0.006 + i * 2.1) + 0.12 * Math.sin(t * 0.017 + i);
      const a = intensity * fl;
      glow(ctx, f.x, f.y, w * 0.055, 'rgba(255,150,60,0.55)', 0.55 * a);
      glow(ctx, f.x, f.y, w * 0.018, 'rgba(255,205,140,0.95)', 0.9 * a);
      ctx.fillStyle = 'rgba(255,180,90,' + (0.9 * a).toFixed(3) + ')';
      ctx.beginPath(); ctx.arc(f.x, f.y, 1.5 + fl * 1.1, 0, 6.283); ctx.fill();
      for (let k = 0; k < 3; k++) {
        const ex = f.x + Math.sin(t * 0.002 + i * 3 + k * 2.3) * w * 0.022;
        const ey = f.y + Math.cos(t * 0.0017 + i + k) * h * 0.004;
        ctx.fillStyle = 'rgba(255,150,70,' + (0.55 * a).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(ex, ey, 1.0, 0, 6.283); ctx.fill();
      }
    }
  }

  function drawSill(ctx, t) {
    const y = L.sillY;
    if (ART.plate(ctx, 'sill')) return;
    const g = ctx.createLinearGradient(0, y - h * 0.012, 0, h);
    g.addColorStop(0, '#080c15');
    g.addColorStop(0.25, '#050810');
    g.addColorStop(1, '#020308');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - h * 0.012, w, h - y + h * 0.012);
    ctx.strokeStyle = 'rgba(232,184,119,0.20)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, y - h * 0.012 + 0.5); ctx.lineTo(w, y - h * 0.012 + 0.5); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,150,180,0.10)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, y - h * 0.055); ctx.lineTo(w, y - h * 0.055); ctx.stroke();
    const sh = ctx.createLinearGradient(0, y, 0, y + h * 0.06);
    sh.addColorStop(0, 'rgba(6,10,18,0.85)');
    sh.addColorStop(1, 'rgba(6,10,18,0)');
    ctx.fillStyle = sh;
    ctx.fillRect(0, y, w, h * 0.06);
  }

  function drawRifle(ctx, t, aim) {
    if (ART.sprite(ctx, 'rifle', w * 0.28 + (aim.x - w * 0.5) * 0.02, L.sillY + h * 0.115, w * 0.78, h * 0.20)) return;
    const y0 = L.sillY + h * 0.058;
    ctx.save();
    ctx.translate((aim.x - w * 0.5) * 0.03, 0);
    ctx.strokeStyle = '#0b0f16';
    ctx.lineWidth = h * 0.011;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-w * 0.04, h * 1.02);
    ctx.lineTo(w * 0.545, y0 - h * 0.004);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150,180,210,0.16)';
    ctx.lineWidth = h * 0.0035;
    ctx.beginPath();
    ctx.moveTo(-w * 0.02, h * 0.985);
    ctx.lineTo(w * 0.53, y0 - h * 0.012);
    ctx.stroke();
    ctx.fillStyle = '#241a12';
    ctx.beginPath();
    ctx.moveTo(-w * 0.05, h * 1.03);
    ctx.lineTo(w * 0.20, h * 0.905);
    ctx.lineTo(w * 0.235, h * 0.945);
    ctx.lineTo(w * 0.02, h * 1.03);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(150,120,80,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-w * 0.05, h * 1.03); ctx.lineTo(w * 0.20, h * 0.905); ctx.stroke();
    ctx.restore();
  }

  return {
    get L() { return L; }, get w() { return w; }, get h() { return h; },
    resize: resize, layout: layout, drawBase: drawBase, glow: glow,
    firePositions: firePositions, drawFires: drawFires, drawSill: drawSill, drawRifle: drawRifle,
    pine: pine
  };
})();
