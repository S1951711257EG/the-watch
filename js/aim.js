window.A = (function () {
  const C = CFG.col;
  const A = {
    exhaling: false, breath: 1, held: 0, lock: 0, target: null,
    x: 0, y: 0, px: 0, py: 0, shot: null, gasp: 0, lastResult: null, shots: 0
  };

  function raiders() { return E.S.raiders.filter(function (r) { return r.state === 'walk'; }); }

  function pickTarget(x, y) {
    let best = null, bd = 1e9;
    raiders().forEach(function (r) {
      const s = W.L.scaleAt(r.y) * W.L.h * 0.030;
      const dx = r.x - x, dy = (r.y - s * 1.0) - y;
      const d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = r; }
    });
    return best;
  }

  function press(x, y) {
    if (A.exhaling) return;
    if (A.breath < 0.25) return;
    A.exhaling = true;
    A.held = 0;
    A.px = x; A.py = y;
    if (A.x === 0 && A.y === 0) { A.x = W.L.cx; A.y = W.L.py(0.52); }
    A.target = pickTarget(x, y);
    A.shot = null;
  }

  function release() {
    if (!A.exhaling) return null;
    A.exhaling = false;
    const out = { result: 'none', lock: A.lock, target: A.target, x: A.x, y: A.y };
    if (A.held < 260 && A.lock < CFG.lockGraze) {
      A.held = 0; A.lock = 0; A.target = null; A.breath = 0;
      A.shot = { t: 0, x: A.x, y: A.y, r: 'tap' };
      A.lastResult = 'tap';
      return { result: 'tap', lock: 0, target: null, x: A.x, y: A.y };
    }
    if (A.breath <= 0.02) {
      A.gasp = 1;
      out.result = Math.random() < 0.22 ? 'graze' : 'miss';
      A.lock = 0;
    } else if (A.lock >= CFG.lockKill && A.target) {
      out.result = 'kill';
    } else if (A.lock >= CFG.lockGraze && A.target) {
      out.result = 'graze';
    } else {
      out.result = 'miss';
    }
    A.shot = { t: 0, x: A.x, y: A.y, r: out.result };
    A.lastResult = out.result;
    A.shots++;
    A.breath = 0;
    A.lock = 0;
    A.target = null;
    return out;
  }

  function update(dtReal) {
    if (A.exhaling) {
      A.held += dtReal;
      A.breath = Math.max(0, 1 - A.held / CFG.breathMs);
      if (A.target && A.target.state !== 'walk') A.target = pickTarget(A.x, A.y);
      if (A.target) {
        const s = W.L.scaleAt(A.target.y) * W.L.h * 0.030;
        const tx = A.target.x, ty = A.target.y - s * 1.0;
        const k = Math.min(1, dtReal / 1000 * 3.6);
        A.x += (tx - A.x) * k;
        A.y += (ty - A.y) * k;
        const dist = Math.hypot(tx - A.x, ty - A.y);
        const want = Math.max(0, Math.min(1, 1 - dist / (W.L.w * 0.10)));
        A.lock += (want - A.lock) * Math.min(1, dtReal / 1000 * 5);
      } else {
        A.lock *= 0.9;
        const k = Math.min(1, dtReal / 1000 * 2.2);
        A.x += (A.px - A.x) * k;
        A.y += (A.py - A.y) * k;
      }
      if (A.breath <= 0) A.lock *= 0.86;
    } else {
      A.breath = Math.min(1, A.breath + dtReal / 1100);
      A.lock *= 0.85;
    }
    if (A.gasp > 0) A.gasp = Math.max(0, A.gasp - dtReal / 700);
    if (A.shot) { A.shot.t += dtReal; if (A.shot.t > 260) A.shot = null; }
  }

  function drawOverlay(ctx, t) {
    const L = W.L, w = W.w, h = W.h;
    if (A.exhaling) {
      const b = 1 - A.breath;
      const r = Math.max(w, h) * (0.92 - 0.30 * b);
      const g = ctx.createRadialGradient(L.cx, h * 0.52, r * 0.30, L.cx, h * 0.52, r);
      g.addColorStop(0, 'rgba(2,4,8,0)');
      g.addColorStop(0.55, 'rgba(2,4,8,' + (0.30 + 0.40 * b).toFixed(2) + ')');
      g.addColorStop(0.85, 'rgba(1,2,5,' + (0.78 + 0.16 * b).toFixed(2) + ')');
      g.addColorStop(1, 'rgba(1,2,5,0.95)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(8,18,32,' + (0.10 + 0.10 * b).toFixed(2) + ')';
      ctx.fillRect(0, 0, w, h);
    }
    if (A.gasp > 0) {
      ctx.fillStyle = 'rgba(150,190,230,' + (0.10 * A.gasp).toFixed(3) + ')';
      ctx.fillRect(0, 0, w, h);
    }

    if (A.shot) {
      const p = A.shot.t / 260;
      if (A.shot.r === 'miss' || A.shot.r === 'tap') {
        ctx.globalAlpha = (1 - p) * 0.7;
        ctx.strokeStyle = 'rgba(150,170,190,0.9)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(A.shot.x, A.shot.y, W.w * (0.02 + 0.05 * p), 0, 6.283); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const mx = W.L.w * 0.34, my = L.sillY + h * 0.072;
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = A.shot.r === 'kill' ? 'rgba(255,240,200,0.85)' : 'rgba(200,215,235,0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(A.shot.x, A.shot.y); ctx.stroke();
      if (A.shot.r !== 'miss') {
        W.glow(ctx, A.shot.x, A.shot.y, w * 0.06 * (1 - p) + 6, 'rgba(255,200,140,0.9)', 1 - p);
      }
      ctx.globalAlpha = 1;
    }

    const retA = A.exhaling ? 1 : 0.45;
    const shake = A.exhaling && A.breath < 0.3 ? (0.3 - A.breath) * w * 0.05 : 0;
    const jx = shake ? (Math.random() - 0.5) * shake : 0;
    const jy = shake ? (Math.random() - 0.5) * shake : 0;
    const cx = A.x + jx, cy = A.y + jy;
    const gap = (w * 0.030) * (1 - A.lock * 0.72);
    const rr = w * 0.030 + (1 - A.lock) * w * 0.016;
    ctx.globalAlpha = retA;
    ctx.strokeStyle = A.lock > 0.86 ? 'rgba(255,225,180,0.95)' : 'rgba(226,232,240,0.75)';
    ctx.lineWidth = 1.2;
    if (!ART.sprite(ctx, 'reticle', cx, cy, rr * 3.4, rr * 3.4, retA)) {
    ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 6.283); ctx.stroke();
    if (A.lock >= CFG.lockGraze) {
      ctx.fillStyle = A.lock >= CFG.lockKill ? 'rgba(255,225,180,0.95)' : 'rgba(240,200,120,0.7)';
      ctx.beginPath(); ctx.arc(cx, cy, 2.2, 0, 6.283); ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(cx - rr - gap * 0.5, cy); ctx.lineTo(cx - gap * 0.35, cy);
    ctx.moveTo(cx + gap * 0.35, cy); ctx.lineTo(cx + rr + gap * 0.5, cy);
    ctx.moveTo(cx, cy - rr - gap * 0.5); ctx.lineTo(cx, cy - gap * 0.35);
    ctx.moveTo(cx, cy + gap * 0.35); ctx.lineTo(cx, cy + rr + gap * 0.5);
    ctx.stroke();
    }
    if (A.exhaling) {
      const br = rr + w * 0.022;
      ctx.lineWidth = 2;
      ctx.strokeStyle = A.breath > 0.3 ? 'rgba(143,184,218,0.55)' : 'rgba(226,104,63,0.85)';
      ctx.beginPath();
      ctx.arc(cx, cy, br, -1.5708, -1.5708 + 6.283 * Math.max(0.001, A.breath));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function reset() { A.exhaling = false; A.breath = 1; A.held = 0; A.lock = 0; A.target = null; A.shot = null; A.gasp = 0; }

  return { st: A, press: press, release: release, update: update, drawOverlay: drawOverlay, reset: reset };
})();
