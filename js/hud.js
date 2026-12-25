window.HUD = (function () {
  const C = CFG.col;
  const S = { night: 1, powder: 0, maxPowder: 0, spent: [], bell: 0, outcome: null, hint: 0 };
  const WORDS = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'];

  function setNight(n, powder) { S.night = n; S.powder = powder; S.maxPowder = powder; S.spent = []; }
  function setPowder(n) { S.powder = n; }
  function swingBell(v) { S.bell = Math.max(S.bell, v); }

  function cartPos(i, total) {
    const L = W.L;
    const n = Math.max(total, 1);
    const span = Math.min(W.w * 0.44, n * W.w * 0.038);
    const x0 = W.w * 0.30;
    const step = span / Math.max(1, n - 1);
    return { x: x0 + i * step + W.w * 0.012, y: L.sillY + W.h * 0.042 };
  }

  function drawCart(ctx, x, y, s, a) {
    if (ART.sprite(ctx, 'cartridge', x, y, s * 2.6, s * 2.6, a)) return;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y);
    ctx.fillStyle = '#c9973f';
    ctx.fillRect(-s * 0.5, -s * 0.16, s, s * 0.62);
    ctx.fillStyle = '#8a6526';
    ctx.fillRect(-s * 0.5, s * 0.24, s, s * 0.12);
    ctx.fillStyle = '#3a2a12';
    ctx.beginPath();
    ctx.moveTo(-s * 0.36, -s * 0.16);
    ctx.lineTo(s * 0.36, -s * 0.16);
    ctx.lineTo(s * 0.26, -s * 0.52);
    ctx.lineTo(-s * 0.26, -s * 0.52);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,225,170,0.35)';
    ctx.fillRect(-s * 0.44, -s * 0.10, s * 0.14, s * 0.5);
    ctx.restore();
  }

  function drawPowder(ctx, t) {
    const L = W.L;
    const total = S.maxPowder;
    const s = W.w * 0.034;
    for (let i = 0; i < total; i++) {
      const p = cartPos(i, total);
      const alive = i < S.powder;
      if (alive) {
        drawCart(ctx, p.x, p.y, s, 1);
      } else {
        const sp = S.spent[total - 1 - i];
        if (sp) {
          const k = Math.min(1, sp.t / 420);
          drawCart(ctx, p.x + k * W.w * 0.10, p.y - k * W.h * 0.02, s, 1 - k);
        }
      }
    }
  }

  function drawBell(ctx, t) {
    const L = W.L;
    const x = W.w * 0.135, y = L.sillY + W.h * 0.055, r = W.w * 0.072;
    if (ART.sprite(ctx, 'flask', x, y, r * 2.4, r * 2.4)) return;
    if (ART.sprite(ctx, 'bell', x, y, r * 2.2, r * 2.2)) return;
    ctx.strokeStyle = 'rgba(232,184,119,0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.stroke();
    ctx.save();
    ctx.translate(x, y - r * 0.05);
    ctx.rotate(Math.sin(t * 0.02) * 0.10 * S.bell);
    ctx.fillStyle = 'rgba(232,184,119,0.92)';
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, r * 0.22);
    ctx.quadraticCurveTo(-r * 0.30, -r * 0.40, 0, -r * 0.42);
    ctx.quadraticCurveTo(r * 0.30, -r * 0.40, r * 0.34, r * 0.22);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(-r * 0.42, r * 0.22, r * 0.84, r * 0.07);
    ctx.beginPath(); ctx.arc(0, -r * 0.46, r * 0.06, 0, 6.283); ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(232,184,119,0.55)';
    ctx.font = '600 ' + Math.round(W.w * 0.022) + 'px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('B E L L', x, y + r * 1.12);
  }

  function drawSites(ctx, t) {
    const L = W.L;
    CFG.sites.forEach(function (site) {
      const built = E.S.defs.some(function (d) { return d.x === L.px(site.x) && d.y === L.py(site.y); });
      if (built) return;
      const x = L.px(site.x), y = L.py(site.y);
      const r = W.w * 0.044;
      const slot = site.type === 'stake' ? 'siteStake' : (site.type === 'trench' ? 'siteTrench' : 'siteMine');
      if (ART.sprite(ctx, slot, x, y, r * 2.1, r * 2.1, 0.9)) {
        const cs0 = W.w * 0.011;
        for (let i = 0; i < CFG.buildCost; i++) {
          drawCart(ctx, x + (i - (CFG.buildCost - 1) / 2) * cs0 * 1.9, y + r * 1.35, cs0, 0.55);
        }
        return;
      }
      const pulse = 0.30 + 0.14 * Math.sin(t * 0.003 + site.x * 6);
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = 'rgba(143,184,218,' + pulse.toFixed(2) + ')';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(143,184,218,0.85)';
      const g = r * 0.42;
      if (site.type === 'stake') {
        ctx.strokeStyle = 'rgba(143,184,218,0.9)';
        ctx.lineWidth = 1.3;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(x + i * g * 0.6 - g * 0.2, y + g * 0.4);
          ctx.lineTo(x + i * g * 0.6 + g * 0.2, y - g * 0.6);
          ctx.stroke();
        }
      } else if (site.type === 'trench') {
        ctx.beginPath(); ctx.ellipse(x, y, g * 0.9, g * 0.34, 0, 0, 6.283); ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(143,184,218,0.9)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(x, y + g * 0.5); ctx.lineTo(x, y - g * 0.1); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - g * 0.5, y + g * 0.1);
        ctx.quadraticCurveTo(x, y - g * 0.8, x + g * 0.5, y + g * 0.1);
        ctx.closePath(); ctx.fill();
      }
      const cs = W.w * 0.011;
      for (let i = 0; i < CFG.buildCost; i++) {
        drawCart(ctx, x + (i - (CFG.buildCost - 1) / 2) * cs * 1.9, y + r * 1.35, cs, 0.55);
      }
      ctx.restore();
    });
  }

  function drawNightLabel(ctx, t, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(232,184,119,0.62)';
    ctx.font = '600 ' + Math.round(W.w * 0.042) + 'px Georgia, serif';
    ctx.textAlign = 'left';
    const label = 'N I G H T   ' + (WORDS[S.night] || S.night);
    ctx.fillText(label, W.w * 0.085, W.h * 0.062);
    ctx.restore();
  }

  function drawHint(ctx, t) {
    if (S.hint <= 0) return;
    const a = Math.min(1, S.hint);
    const x = A.st.x, y = A.st.y;
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const p = ((t * 0.0006 + i * 0.5) % 1);
      const r = W.w * (0.045 + p * 0.085);
      ctx.globalAlpha = a * (1 - p) * 0.5;
      ctx.strokeStyle = 'rgba(226,232,240,0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283); ctx.stroke();
    }
    ctx.restore();
  }

  function drawOutcome(ctx, o, t) {
    const w = W.w, h = W.h;
    const a = Math.min(1, o.t / 700);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(3,5,10,0.42)';
    ctx.fillRect(0, 0, w, h);
    const g = ctx.createLinearGradient(0, h * 0.16, 0, h * 0.74);
    g.addColorStop(0, 'rgba(3,5,10,0)');
    g.addColorStop(0.25, 'rgba(3,5,10,0.82)');
    g.addColorStop(0.85, 'rgba(3,5,10,0.78)');
    g.addColorStop(1, 'rgba(3,5,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.16, w, h * 0.58);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(232,184,119,0.9)';
    ctx.font = '600 ' + Math.round(w * 0.040) + 'px Georgia, serif';
    ctx.fillText(o.title, w / 2, h * 0.315);
    ctx.strokeStyle = 'rgba(232,184,119,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.345); ctx.lineTo(w * 0.64, h * 0.345); ctx.stroke();
    ctx.fillStyle = 'rgba(226,232,240,0.88)';
    ctx.font = '400 ' + Math.round(w * 0.038) + 'px Georgia, serif';
    o.lines.forEach(function (line, i) {
      ctx.fillText(line, w / 2, h * 0.405 + i * w * 0.072);
    });
    ctx.fillStyle = 'rgba(232,184,119,' + (0.35 + 0.25 * Math.sin(t * 0.004)).toFixed(2) + ')';
    ctx.font = '600 ' + Math.round(w * 0.028) + 'px Georgia, serif';
    ctx.fillText(o.prompt, w / 2, h * 0.625);
    ctx.restore();
  }

  return { S: S, setNight: setNight, setPowder: setPowder, swingBell: swingBell,
    drawPowder: drawPowder, drawBell: drawBell, drawSites: drawSites,
    drawNightLabel: drawNightLabel, drawHint: drawHint, drawOutcome: drawOutcome };
})();
