window.E = (function () {
  const C = CFG.col;
  const B = (window.BAL && window.BAL.defenses) || null;
  function D(t) { return (B && B[t]) || {}; }
  const S = { houses: [], raiders: [], defs: [], events: [] };
  let nextId = 1;

  let burnt = {};   // house index -> true, carried across nights

  function reset() {
    S.houses = []; S.raiders = []; S.defs = []; S.events = [];
    const L = W.L;
    const HB = (window.BAL && window.BAL.houses) || { count: 9, persistent: true };
    const n = HB.count;
    for (let i = 0; i < n; i++) {
      const x = L.w * (0.09 + i * 0.102);
      S.houses.push({
        id: i, x: x, y: L.townY + (i % 2) * L.h * 0.004,
        w: L.w * 0.098, h: L.h * 0.040 + (i % 3) * L.h * 0.004,
        burn: 0, dead: false, lit: !(HB.persistent && burnt[i])
      });
      if (HB.persistent && burnt[i]) { S.houses[i].burn = 1; S.houses[i].dead = true; }
    }
  }

  function spawnRaider(fx) {
    const L = W.L;
    const lane = 0.5 + (Math.random() - 0.5) * 0.30;
    S.raiders.push({
      id: nextId++, x: fx, y: L.pathTop + Math.random() * L.h * 0.01,
      lane: L.w * lane, hp: 1, state: 'walk', t: 0, wob: Math.random() * 6.283,
      wobA: 0.5 + Math.random() * 0.8, slow: 1, hitT: 0, sp: 0.85 + Math.random() * 0.35
    });
  }

  function addDef(site) {
    const d = D(site.type);
    S.defs.push({
      type: site.type, x: W.L.px(site.x), y: W.L.py(site.y),
      build: 0, active: false, used: false, t: 0, r: W.L.w * 0.10,
      charges: d.charges == null ? 0 : d.charges,
      slow: d.slow == null ? 0.42 : d.slow,
      halfW: (d.band && d.band.halfW) || 0.16,
      halfH: (d.band && d.band.halfH) || 0.030,
      exposure: d.exposureSec == null ? 0.45 : d.exposureSec,
      radius: d.radius == null ? 0.23 : d.radius,
      triggerCount: d.triggerCount == null ? 2 : d.triggerCount,
      lastChance: d.lastChanceH == null ? 0.03 : d.lastChanceH
    });
  }

  function inBand(r, d) {
    const dx = (r.x - d.x) / (W.L.w * d.halfW), dy = (r.y - d.y) / (W.L.h * d.halfH);
    return dx * dx + dy * dy < 1;
  }

  function killAllIn(x, y, rad, raiders) {
    let n = 0;
    raiders.forEach(function (r) {
      if (r.state !== 'walk') return;
      const dx = r.x - x, dy = r.y - y;
      if (dx * dx + dy * dy < rad * rad) { r.state = 'fall'; r.t = 0; n++; }
    });
    return n;
  }

  function update(dt, speed) {
    const L = W.L;
    // defenses build up
    S.defs.forEach(function (d) {
      d.t += dt;
      if (!d.active) {
        d.build = Math.min(1, d.build + dt / 1.6);
        if (d.build >= 1) { d.active = true; S.events.push({ type: 'built', d: d }); }
      }
    });

    // raiders
    for (let i = S.raiders.length - 1; i >= 0; i--) {
      const r = S.raiders[i];
      r.t += dt; r.wob += dt * 6;
      if (r.state === 'fall') { if (r.t > 1.1) S.raiders.splice(i, 1); continue; }
      if (r.state === 'gone') { if (r.t > 1.4) S.raiders.splice(i, 1); continue; }
      if (r.hitT > 0) r.hitT -= dt;
      if (r.stagT > 0) { r.stagT -= dt; if (r.stagT <= 0) r.stag = 0; }

      let mult = r.stag ? ((window.BAL && window.BAL.raider.staggerSlow) || 0.45) : 1;
      S.defs.forEach(function (d) {
        if (!d.active) return;
        const inside = inBand(r, d);
        if (!inside) return;
        if (d.type === 'trench') mult = Math.min(mult, d.slow);
        if (d.type === 'stake' && d.charges > 0) {
          r.exp = (r.exp || 0) + dt;
          if (r.state === 'walk' && r.exp > d.exposure) {
            r.state = 'fall'; r.t = 0; d.charges--;
            S.events.push({ type: 'staked', d: d });
          }
        }
      });
      // bell-mine: rings on a crowd, or on the last raider before the town line
      S.defs.forEach(function (d) {
        if (d.type !== 'mine' || !d.active || d.used) return;
        const rad = W.L.w * d.radius;
        let n = 0, close = false;
        S.raiders.forEach(function (q) {
          if (q.state !== 'walk') return;
          const dx = q.x - d.x, dy = q.y - d.y;
          if (dx * dx + dy * dy < rad * rad) n++;
          if (q.y > W.L.townY - W.L.h * d.lastChance) close = true;
        });
        if (n >= d.triggerCount || close) {
          d.used = true;
          const k = killAllIn(d.x, d.y, rad, S.raiders);
          S.events.push({ type: 'mine', x: d.x, y: d.y, kills: k });
        }
      });

      r.x += (r.lane - r.x) * Math.min(1, dt * 0.9) + Math.sin(r.wob) * r.wobA * dt * 7;
      r.y += speed * L.h * mult * (r.sp || 1) * dt;
      if (r.y >= L.townY + L.h * 0.004) {
        r.state = 'gone'; r.t = 0;
        let best = null, bd = 1e9;
        S.houses.forEach(function (hs) {
          if (hs.dead) return;
          const d = Math.abs(hs.x - r.x);
          if (d < bd) { bd = d; best = hs; }
        });
        if (best) {
          best.burn = 0.001; best.lit = false; best.dead = true; burnt[best.id] = true;
          S.events.push({ type: 'burn', house: best, x: best.x });
        }
        else S.events.push({ type: 'burn', house: null, x: r.x });
      }
    }

    const burnMs = (window.BAL && window.BAL.houses && window.BAL.houses.burnMs) || 1800;
    S.houses.forEach(function (hs) { if (hs.burn > 0 && hs.burn < 1) hs.burn = Math.min(1, hs.burn + dt * 1000 / burnMs); });
  }

  function drawHouses(ctx, t) {
    S.houses.forEach(function (hs) {
      const x = hs.x, y = hs.y, hw = hs.w, hh = hs.h;
      const dead = hs.burn >= 1;
      const roof = hh * 0.46;
      const slot = dead ? 'houseDark' : (hs.burn > 0 ? 'houseBurning' : 'house');
      if (ART.sprite(ctx, slot, x, y + hh * 0.345, hw * 1.16, hh * 1.72)) return;
      const base = y + hh * 1.15;
      const body = dead ? '#04060b' : '#0a1626';
      const roofC = dead ? '#050810' : '#0e1d31';
      ctx.fillStyle = body;
      ctx.fillRect(x - hw * 0.44, y, hw * 0.88, hh * 1.15);
      ctx.fillStyle = roofC;
      ctx.beginPath();
      ctx.moveTo(x - hw * 0.56, y + 1);
      ctx.lineTo(x, y - roof);
      ctx.lineTo(x + hw * 0.56, y + 1);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.fillRect(x - hw * 0.44, base - 2, hw * 0.88, 3);
      if (!dead && hs.burn === 0) {
        ctx.fillStyle = 'rgba(240,169,74,0.92)';
        for (let i = 0; i < 2; i++) {
          const wx = x - hw * 0.19 + i * hw * 0.26;
          ctx.fillRect(wx, y + hh * 0.34, hw * 0.12, hh * 0.26);
        }
        W.glow(ctx, x, y + hh * 0.5, hw * 0.5, 'rgba(240,169,74,0.09)', 1);
      }
      if (hs.burn > 0) {
        const b = hs.burn;
        const fl = 0.7 + 0.3 * Math.sin(t * 0.012 + x);
        W.glow(ctx, x, y - hh * 0.1, hw * (1.1 + b), 'rgba(255,120,50,0.55)', 0.75 * b * fl);
        ctx.fillStyle = 'rgba(255,150,70,' + (0.8 * b).toFixed(3) + ')';
        for (let i = 0; i < 5; i++) {
          const fx = x - hw * 0.26 + i * hw * 0.13 + Math.sin(t * 0.01 + i) * 2;
          const fh = hh * (0.5 + 0.6 * Math.abs(Math.sin(t * 0.008 + i * 1.7))) * b;
          ctx.beginPath();
          ctx.moveTo(fx - hw * 0.045, y + hh * 0.25);
          ctx.quadraticCurveTo(fx, y - fh, fx + hw * 0.045, y + hh * 0.25);
          ctx.fill();
        }
        if (dead) {
          ctx.fillStyle = 'rgba(22,14,10,0.96)';
          ctx.fillRect(x - hw * 0.44, y, hw * 0.88, hh * 1.15);
          ctx.beginPath();
          ctx.moveTo(x - hw * 0.56, y + 1);
          ctx.lineTo(x, y - roof);
          ctx.lineTo(x + hw * 0.56, y + 1);
          ctx.closePath(); ctx.fill();
        }
      }
    });
  }

  function drawRaiders(ctx, t) {
    const L = W.L;
    S.raiders.forEach(function (r) {
      const s = L.scaleAt(r.y) * L.h * 0.024;
      ctx.save();
      ctx.translate(r.x, r.y);
      if (r.state === 'fall') {
        ctx.globalAlpha = Math.max(0, 1 - r.t / 1.1);
        ctx.rotate(-1.2 * Math.min(1, r.t * 3));
      } else if (r.state === 'gone') {
        ctx.globalAlpha = Math.max(0, 1 - r.t / 1.4);
      }
      if (ART.sprite(ctx, 'raider', 0, -s * 1.15, s * 1.5, s * 2.6,
          r.state === 'fall' ? Math.max(0, 1 - r.t / 1.1) : (r.state === 'gone' ? Math.max(0, 1 - r.t / 1.4) : 1),
          r.state === 'fall' ? -1.2 * Math.min(1, r.t * 3) : 0)) { ctx.restore(); return; }
      ctx.fillStyle = 'rgba(0,0,0,0.30)';
      ctx.beginPath();
      ctx.ellipse(0, s * 0.04, s * 0.42, s * 0.12, 0, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = C.raider;
      const bob = Math.sin(r.wob) * s * 0.06;
      ctx.beginPath(); ctx.arc(0, -s * 1.52 + bob, s * 0.16, 0, 6.283); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-s * 0.26, -s * 1.30 + bob);
      ctx.lineTo(s * 0.26, -s * 1.30 + bob);
      ctx.lineTo(s * 0.19, -s * 0.28);
      ctx.lineTo(-s * 0.19, -s * 0.28);
      ctx.closePath(); ctx.fill();
      ctx.lineWidth = s * 0.14;
      ctx.strokeStyle = C.raider;
      ctx.beginPath();
      ctx.moveTo(-s * 0.16, -s * 1.18 + bob); ctx.lineTo(-s * 0.42, -s * 0.92 + bob);
      ctx.moveTo(s * 0.16, -s * 1.18 + bob); ctx.lineTo(s * 0.40, -s * 1.40 + bob);
      ctx.moveTo(-s * 0.12, -s * 0.30); ctx.lineTo(-s * 0.20, 0);
      ctx.moveTo(s * 0.12, -s * 0.30); ctx.lineTo(s * 0.22, 0);
      ctx.stroke();

      if (r.state === 'walk') {
        const tx = s * 0.40, ty = -s * 1.46 + bob;
        const fl = 0.8 + 0.2 * Math.sin(t * 0.02 + r.wob);
        W.glow(ctx, tx, ty, s * 0.95, 'rgba(255,150,60,0.6)', 0.55 * fl);
        ctx.fillStyle = 'rgba(255,205,140,' + (0.95 * fl).toFixed(2) + ')';
        ctx.beginPath(); ctx.arc(tx, ty, s * 0.13, 0, 6.283); ctx.fill();
      }
      ctx.restore();
      ctx.globalAlpha = 1;
    });
  }

  function drawDefs(ctx, t) {
    S.defs.forEach(function (d) {
      const a = d.active ? 1 : 0.55;
      const slot = d.type === 'stake' ? 'defStake' : (d.type === 'trench' ? 'defTrench' : 'defMine');
      if (ART.sprite(ctx, slot, d.x, d.y - W.L.h * 0.008, W.L.w * 0.155, W.L.h * 0.045, a)) return;
      ctx.save();
      ctx.globalAlpha = a;
      if (d.type === 'stake') {
        for (let i = -2; i <= 2; i++) {
          const x = d.x + i * W.L.w * 0.024;
          ctx.strokeStyle = 'rgba(0,0,0,0.5)';
          ctx.lineWidth = Math.max(1, W.L.w * 0.006);
          ctx.beginPath();
          ctx.moveTo(x - W.L.w * 0.010, d.y + W.L.h * 0.004);
          ctx.lineTo(x + W.L.w * 0.008, d.y - W.L.h * 0.012);
          ctx.stroke();
          ctx.strokeStyle = 'rgba(200,160,106,0.95)';
          ctx.lineWidth = Math.max(1, W.L.w * 0.0035);
          ctx.beginPath();
          ctx.moveTo(x - W.L.w * 0.010, d.y + W.L.h * 0.003);
          ctx.lineTo(x + W.L.w * 0.008, d.y - W.L.h * 0.012);
          ctx.stroke();
        }
      } else if (d.type === 'trench') {
        ctx.fillStyle = 'rgba(3,5,10,0.95)';
        ctx.beginPath();
        ctx.ellipse(d.x, d.y, W.L.w * 0.10, W.L.h * 0.011, 0, 0, 6.283);
        ctx.fill();
        ctx.strokeStyle = 'rgba(200,160,106,0.55)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(200,160,106,0.8)';
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x, d.y - W.L.h * 0.020); ctx.stroke();
        if (!d.used) {
          ctx.fillStyle = 'rgba(232,184,119,0.9)';
          ctx.beginPath();
          ctx.moveTo(d.x - W.L.w * 0.016, d.y);
          ctx.lineTo(d.x + W.L.w * 0.016, d.y);
          ctx.lineTo(d.x + W.L.w * 0.012, d.y + W.L.h * 0.011);
          ctx.lineTo(d.x - W.L.w * 0.012, d.y + W.L.h * 0.011);
          ctx.closePath(); ctx.fill();
          W.glow(ctx, d.x, d.y, W.L.w * 0.05, 'rgba(232,184,119,0.25)', 1);
        }
      }
      if (!d.active) {
        ctx.strokeStyle = 'rgba(232,184,119,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(d.x, d.y, W.L.w * 0.055, -1.57, -1.57 + 6.283 * d.build);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  function litCount() { return S.houses.filter(function (hs) { return hs.lit; }).length; }
  function resetTown() { burnt = {}; }

  return { S: S, reset: reset, resetTown: resetTown, litCount: litCount, spawnRaider: spawnRaider, addDef: addDef, update: update,
    drawHouses: drawHouses, drawRaiders: drawRaiders, drawDefs: drawDefs };
})();
