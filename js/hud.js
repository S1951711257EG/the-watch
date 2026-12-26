window.HUD = (function () {
  const C = CFG.col;
  const S = { night: 1, powder: 0, maxPowder: 0, spent: [], bell: 0, outcome: null, hint: 0 };
  const WORDS = ['', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE'];

  function setNight(n, powder) { S.night = n; S.powder = powder; S.maxPowder = powder; S.spent = []; }
  function setPowder(n) { S.powder = n; }
  function swingBell(v) { S.bell = Math.max(S.bell, v); }

  function cartPos(i, total) {
    const P = (window.THEME && THEME.layout.powder) || { x0: 0.315, span: 0.40, y: 0.812 };
    const n = Math.max(total, 1);
    const span = Math.min(W.w * P.span, n * W.w * 0.040);
    const x0 = W.w * P.x0;
    const step = span / Math.max(1, n - 1);
    return { x: x0 + i * step, y: W.h * P.y };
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

  function drawTeach(ctx, t, stage) {
    const w = W.w, h = W.h;
    const a = 0.55 + 0.25 * Math.sin(t * 0.003);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(226,232,240,0.92)';
    ctx.font = '400 ' + Math.round(w * 0.040) + 'px Georgia, serif';
    const lines = stage === 'gate'
      ? ['Hold anywhere on a raider.', 'Let the ring close.', 'Release to fire.']
      : ['Hold on a raider, then let go.', 'A quick tap does nothing.'];
    lines.forEach(function (ln, i) {
      ctx.fillText(ln, w / 2, h * 0.375 + i * w * 0.060);
    });
    ctx.fillStyle = 'rgba(232,184,119,' + a.toFixed(2) + ')';
    ctx.font = '600 ' + Math.round(w * 0.026) + 'px Georgia, serif';
    ctx.fillText(stage === 'gate' ? 'TAP TO BEGIN' : 'ONE CARTRIDGE, ONE RAIDER', w / 2, h * 0.605);
    ctx.restore();
  }

  function drawEmpty(ctx, t, v) {
    if (v <= 0) return;
    const w = W.w, h = W.h;
    ctx.save();
    ctx.globalAlpha = Math.min(1, v) * 0.9;
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(226,104,63,0.95)';
    ctx.font = '600 ' + Math.round(w * 0.034) + 'px Georgia, serif';
    ctx.fillText('EMPTY', w / 2, h * 0.885);
    ctx.restore();
  }

  function drawPowder(ctx, t) {
    const L = W.L;
    const total = S.maxPowder;
    const s = W.w * ((window.THEME && THEME.layout.powder.size) || 0.036);
    for (let i = 0; i < total; i++) {
      const p = cartPos(i, total);
      const alive = i < S.powder;
      if (alive) {
        drawCart(ctx, p.x, p.y, s, 1);
      } else if (!S.spent[total - 1 - i]) {
        ctx.save();
        ctx.globalAlpha = 0.18;
        ctx.strokeStyle = 'rgba(232,184,119,0.8)';
        ctx.lineWidth = 1;
        ctx.strokeRect(p.x - s * 0.5, p.y - s * 0.5, s, s * 1.1);
        ctx.restore();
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

  function siteObject(ctx, type, x, y, u, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    if (type === 'stake') {
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = Math.max(1.4, u * 0.055);
      for (let i = -1; i <= 1; i++) {
        const px = x + i * u * 0.30;
        ctx.beginPath(); ctx.moveTo(px - u * 0.16, y + u * 0.10); ctx.lineTo(px + u * 0.14, y - u * 0.30); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(206,168,112,0.95)';
      ctx.lineWidth = Math.max(1.1, u * 0.032);
      for (let i = -1; i <= 1; i++) {
        const px = x + i * u * 0.30;
        ctx.beginPath(); ctx.moveTo(px - u * 0.16, y + u * 0.08); ctx.lineTo(px + u * 0.14, y - u * 0.32); ctx.stroke();
      }
    } else if (type === 'trench') {
      ctx.fillStyle = 'rgba(2,4,9,0.92)';
      ctx.beginPath(); ctx.ellipse(x, y, u * 0.52, u * 0.16, 0, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(160,130,90,0.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.ellipse(x, y, u * 0.52, u * 0.16, 0, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = 'rgba(120,96,64,0.7)';
      ctx.lineWidth = Math.max(1.2, u * 0.05);
      ctx.beginPath(); ctx.moveTo(x - u * 0.44, y - u * 0.04); ctx.lineTo(x + u * 0.20, y - u * 0.20); ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(180,150,110,0.85)';
      ctx.lineWidth = Math.max(1.4, u * 0.045);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - u * 0.40); ctx.stroke();
      ctx.fillStyle = 'rgba(196,158,102,0.95)';
      ctx.beginPath();
      ctx.moveTo(x - u * 0.20, y - u * 0.34);
      ctx.quadraticCurveTo(x - u * 0.18, y - u * 0.62, x, y - u * 0.63);
      ctx.quadraticCurveTo(x + u * 0.18, y - u * 0.62, x + u * 0.20, y - u * 0.34);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(120,150,180,0.30)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x - u * 0.70, y + u * 0.02); ctx.lineTo(x + u * 0.70, y + u * 0.02); ctx.stroke();
    }
    ctx.restore();
  }

  function drawSites(ctx, t) {
    const L = W.L;
    CFG.sites.forEach(function (site) {
      const built = E.S.defs.some(function (d) { return d.x === L.px(site.x) && d.y === L.py(site.y); });
      if (built) return;
      const x = L.px(site.x), y = L.py(site.y);
      const u = W.w * 0.085;
      const slot = site.type === 'stake' ? 'siteStake' : (site.type === 'trench' ? 'siteTrench' : 'siteMine');
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.0028 + site.x * 5);
      W.glow(ctx, x, y, u * 1.5, 'rgba(143,184,218,0.10)', 0.5 + 0.35 * pulse);
      if (!ART.sprite(ctx, slot, x, y - u * 0.14, u * 1.9, u * 0.9, 0.92)) {
        siteObject(ctx, site.type, x, y, u, 0.82);
      }
      const cs = W.w * 0.011;
      const cost = CFG.costOf(site.type);
      for (let i = 0; i < cost; i++) {
        drawCart(ctx, x + (i - (cost - 1) / 2) * cs * 2.0, y + u * 0.34, cs, 0.6);
      }
    });
  }

  // THE SPEND. The powder the player will never fire leaves the sill and lands on the
  // site. It must be the loudest thing on screen for a third of a second.
  function drawSpend(ctx, sp, t) {
    const p = Math.min(1, sp.t / 460);
    const e = p * p * (3 - 2 * p);
    const s = W.w * 0.030;
    const cx = (sp.from[0] ? sp.from[0].x : W.w * 0.5 + (sp.to.x - W.w * 0.5) * e);
    const cy = (sp.from[0] ? sp.from[0].y : W.h * 0.812);
    for (let i = 0; i < sp.cost; i++) {
      const a = sp.from[i] || { x: cx, y: cy };
      const arc = -W.h * 0.10 * Math.sin(Math.PI * e);
      const x = a.x + (sp.to.x - a.x) * e;
      const y = a.y + (sp.to.y - a.y) * e + arc;
      drawCart(ctx, x, y, s * (1 - 0.25 * e), 1);
    }
    if (p > 0.75) {
      const k = (p - 0.75) / 0.25;
      W.glow(ctx, sp.to.x, sp.to.y, W.w * 0.09 * k, 'rgba(232,184,119,0.55)', 1 - k);
    }
    // the sill's own flash, so the eye learns where the cost is paid
    ctx.save();
    ctx.globalAlpha = 0.5 * (1 - p);
    ctx.fillStyle = 'rgba(232,184,119,0.10)';
    const P = (window.THEME && THEME.layout.powder) || { x0: 0.315, span: 0.40, y: 0.812 };
    ctx.fillRect(W.w * P.x0 - W.w * 0.05, W.h * P.y - W.h * 0.02, W.w * (P.span + 0.10), W.h * 0.05);
    ctx.restore();
  }

  function drawNightLabel(ctx, t, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    const T = (window.THEME && THEME.type) || { night: 0.046 };
    ctx.fillStyle = 'rgba(232,184,119,0.68)';
    ctx.font = '600 ' + Math.round(W.w * T.night) + 'px ' + ((window.THEME && THEME.fonts.display) || 'Georgia, serif');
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

  const WORDS_N = ['ZERO','ONE','TWO','THREE','FOUR','FIVE','SIX','SEVEN','EIGHT','NINE'];
  function wordN(n) { return WORDS_N[n] || String(n); }

  function drawHouseGlyph(ctx, x, y, w, h, lit, lostTonight) {
    ctx.fillStyle = lit ? '#f2a33c' : '#2a2724';
    ctx.fillRect(x, y, w, h);
    ctx.beginPath();
    ctx.moveTo(x - w * 0.12, y + 1);
    ctx.lineTo(x + w / 2, y - h * 0.45);
    ctx.lineTo(x + w * 1.12, y + 1);
    ctx.closePath(); ctx.fill();
    if (lit) {
      ctx.fillStyle = '#ffe9b8';
      ctx.fillRect(x + w * 0.22, y + h * 0.34, w * 0.20, h * 0.34);
      ctx.fillRect(x + w * 0.58, y + h * 0.34, w * 0.20, h * 0.34);
    } else {
      ctx.fillStyle = '#0a0806';
      ctx.fillRect(x + w * 0.22, y + h * 0.34, w * 0.20, h * 0.34);
      ctx.fillRect(x + w * 0.58, y + h * 0.34, w * 0.20, h * 0.34);
      // a dark house on a dark ground still has to be countable: one hairline silhouette
      ctx.strokeStyle = 'rgba(226,232,240,0.26)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.12, y + 1);
      ctx.lineTo(x + w / 2, y - h * 0.45);
      ctx.lineTo(x + w * 1.12, y + 1);
      ctx.lineTo(x + w * 1.12, y + h + 1);
      ctx.lineTo(x - w * 0.12, y + h + 1);
      ctx.closePath();
      ctx.stroke();
    }
    if (lostTonight) {
      ctx.strokeStyle = '#c2452d';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(x - w * 0.12, y + h + 3);
      ctx.lineTo(x + w * 1.12, y + h + 3);
      ctx.stroke();
    }
  }


  // The mute chip: the only reachable control for sound. Top right, small, quiet.
  function muteRect() {
    const w = W.w, u = Math.min(w * 0.062, 26);
    return { x: w - u * 1.9, y: u * 0.62, w: u * 1.5, h: u * 1.5 };
  }

  function drawMute(ctx) {
    const SND = window.SND;
    if (!SND) return;
    const r = muteRect();
    ctx.save();
    ctx.strokeStyle = 'rgba(226,232,240,0.34)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    if (ctx.roundRect) { ctx.roundRect(r.x, r.y, r.w, r.h, r.h * 0.28); } else { ctx.rect(r.x, r.y, r.w, r.h); }
    ctx.stroke();
    const on = !SND.muted;
    const cx = r.x + r.w * 0.34, cy = r.y + r.h * 0.5, u = r.w * 0.16;
    ctx.fillStyle = on ? 'rgba(232,184,119,0.9)' : 'rgba(226,232,240,0.42)';
    ctx.beginPath();
    ctx.moveTo(cx - u, cy - u * 0.55);
    ctx.lineTo(cx, cy - u * 0.55);
    ctx.lineTo(cx + u * 1.1, cy - u * 1.25);
    ctx.lineTo(cx + u * 1.1, cy + u * 1.25);
    ctx.lineTo(cx, cy + u * 0.55);
    ctx.lineTo(cx - u, cy + u * 0.55);
    ctx.closePath();
    ctx.fill();
    if (on) {
      ctx.strokeStyle = 'rgba(232,184,119,0.75)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(cx + u * 1.5, cy, u * 0.85, -0.8, 0.8);
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(226,232,240,0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(cx + u * 1.5, cy - u * 0.8);
      ctx.lineTo(cx + u * 2.6, cy + u * 0.8);
      ctx.moveTo(cx + u * 2.6, cy - u * 0.8);
      ctx.lineTo(cx + u * 1.5, cy + u * 0.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawOutcome(ctx, o, t) {
    const w = W.w, h = W.h;
    const a = Math.min(1, o.t / 500);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(3,5,10,0.86)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';

    ctx.fillStyle = 'rgba(232,184,119,0.92)';
    ctx.font = '600 ' + Math.round(w * 0.040) + 'px Georgia, serif';
    ctx.fillText(o.scope, w / 2, h * 0.145);

    // the town: nine houses, the primary information
    const n = (window.CFG && CFG.houseCount) || 9, hw = w * 0.062, hh = w * 0.052, gap = w * 0.018;
    const totalW = n * hw + (n - 1) * gap;
    const x0 = (w - totalW) / 2;
    const rowY = h * 0.235;
    // A band behind the row. The card sits over the live scene, and on the 3D route a lit house
    // stands right behind these glyphs: an unlit house is near-black and vanished into it, which
    // is how nine houses read as eight.
    const band = ctx.createLinearGradient(0, rowY - hh * 0.95, 0, rowY + hh * 1.05);
    band.addColorStop(0, 'rgba(3,5,10,0)');
    band.addColorStop(0.35, 'rgba(3,5,10,0.62)');
    band.addColorStop(0.65, 'rgba(3,5,10,0.62)');
    band.addColorStop(1, 'rgba(3,5,10,0)');
    ctx.fillStyle = band;
    ctx.fillRect(0, rowY - hh * 0.95, w, hh * 2.0);
    for (let i = 0; i < n; i++) {
      const lit = !o.rows.length ? true : true;
      const isLost = (function () {
        let c = 0;
        for (let k = 0; k < o.lostTotal; k++) c++;
        const N = (window.CFG && CFG.houseCount) || 9;
        return i >= (N - o.lit) && i < (N - o.lit) + o.lostTonight.length;
      })();
      const houseLit = i < o.lit;
      drawHouseGlyph(ctx, x0 + i * (hw + gap), rowY, hw, hh, houseLit, isLost);
    }

    ctx.fillStyle = 'rgba(226,232,240,0.96)';
    ctx.font = '600 ' + Math.round(w * 0.042) + 'px Georgia, serif';
    ctx.fillText(wordN(o.lit) + ' HOUSES LIT', w / 2, h * 0.365);

    ctx.fillStyle = 'rgba(226,232,240,0.66)';
    ctx.font = '400 ' + Math.round(w * 0.030) + 'px Georgia, serif';
    ctx.fillText(o.lostTotal + ' HOUSES LOST  ·  ' + o.stopped + ' RAIDERS STOPPED', w / 2, h * 0.405);

    if (o.best) {
      const bw = w * 0.24, bh = h * 0.030, bx = w / 2 - bw / 2, by = h * 0.435;
      ctx.strokeStyle = 'rgba(232,184,119,0.7)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = 'rgba(232,184,119,0.9)';
      ctx.font = '600 ' + Math.round(w * 0.022) + 'px Georgia, serif';
      ctx.fillText('BEST YET ' + o.bestN, w / 2, by + bh * 0.7);
    }

    // end of run: one row per night
    if (o.rows.length > 1) {
      const rh = h * 0.030;
      o.rows.forEach(function (row, r) {
        const y = h * 0.50 + r * rh * 1.5;
        ctx.textAlign = 'left';
        ctx.fillStyle = 'rgba(226,232,240,0.5)';
        ctx.font = '400 ' + Math.round(w * 0.022) + 'px Georgia, serif';
        ctx.fillText('NIGHT ' + wordN(row.night), x0 - w * 0.20, y + rh * 0.8);
        ctx.textAlign = 'center';
        for (let i = 0; i < n; i++) {
          const lit = i < row.lit;
          const lost = row.lost.indexOf(i) >= 0;
          drawHouseGlyph(ctx, x0 + i * (hw * 0.7 + gap * 0.6), y, hw * 0.7, hh * 0.7, lit, lost);
        }
      });
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(242,163,60,' + (0.78 + 0.2 * Math.sin(t * 0.004)).toFixed(2) + ')';
    ctx.font = '600 ' + Math.round(w * 0.030) + 'px Georgia, serif';
    ctx.fillText(o.button, w / 2, h * 0.82);
    ctx.restore();
  }

  return { S: S, muteRect: muteRect, drawMute: drawMute, drawTeach: drawTeach, drawEmpty: drawEmpty, setNight: setNight, setPowder: setPowder, swingBell: swingBell,
    drawPowder: drawPowder, drawBell: drawBell, drawSites: drawSites,
    drawNightLabel: drawNightLabel, drawHint: drawHint, drawOutcome: drawOutcome,
    drawSpend: drawSpend, cartPos: cartPos };
})();
