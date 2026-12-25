(function () {
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d', { alpha: true });
  let W0 = 0, H0 = 0, dpr = 1;
  let R3 = null, use3D = false;
  const G = {
    state: 'idle', t: 0, night: 0, clock: 0, telegraph: 0, clearT: 0,
    fires: [], intensity: 0, spawnQ: [], spawnT: 0, killed: 0, lost: 0,
    outcome: null, nightStartPowder: 0, flash: 0, lastT: 0
  };

  function resize() {
    W0 = Math.max(280, window.innerWidth);
    H0 = Math.max(420, window.innerHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W0 * dpr);
    cv.height = Math.round(H0 * dpr);
    cv.style.width = W0 + 'px';
    cv.style.height = H0 + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    W.resize(W0, H0, dpr);
    if (use3D && R3) R3.resize(W0, H0);
    A.st.x = W.L.cx; A.st.y = W.L.py(0.52);
  }

  function startNight(n) {
    G.night = n;
    const cfg = CFG.nights[Math.min(n - 1, CFG.nights.length - 1)];
    E.reset();
    HUD.setNight(n, cfg.cart);
    HUD.S.outcome = null;
    HUD.S.spent = [];
    A.reset();
    G.fires = W.firePositions(cfg.raiders);
    G.intensity = 0;
    G.telegraph = 0;
    G.killed = 0; G.lost = 0; G.clearT = 0; G.spawnT = 0;
    G.spawnQ = [];
    for (let i = 0; i < cfg.raiders; i++) {
      G.spawnQ.push({ at: 0.4 + i * (0.85 + Math.random() * 0.5), fire: G.fires[i % G.fires.length] });
    }
    G.speed = cfg.speed;
    G.state = 'telegraph';
    HUD.swingBell(1);
    if (window.SND) { SND.loop('night_bed'); SND.loop('fire_distant', { gain: 0.35 }); SND.play('bell_warn'); SND.march(false); }
    if (n === 1) HUD.S.hint = 1;
  }

  function spendShot() {
    if (HUD.S.powder <= 0) return false;
    HUD.S.powder--;
    HUD.S.spent.push({ t: 0 });
    if (window.SND) SND.play('cartridge');
    return true;
  }

  function siteAt(x, y) {
    const L = W.L;
    let hit = null;
    CFG.sites.forEach(function (s) {
      const sx = L.px(s.x), sy = L.py(s.y);
      if (Math.hypot(sx - x, sy - y) < W.w * 0.075) hit = s;
    });
    if (!hit) return null;
    const built = E.S.defs.some(function (d) { return d.x === L.px(hit.x) && d.y === L.py(hit.y); });
    return built ? null : hit;
  }

  function buildSite(site) {
    if (!site) return;
    if (HUD.S.powder < CFG.buildCost) { G.flash = 1; return; }
    for (let i = 0; i < CFG.buildCost; i++) {
      HUD.S.powder--;
      HUD.S.spent.push({ t: 0 });
    }
    E.addDef(site);
    if (window.SND) SND.play('build_' + site.type);
  }

  function nightLines() {
    const cfg = CFG.nights[Math.min(G.night - 1, CFG.nights.length - 1)];
    const spent = HUD.S.maxPowder - HUD.S.powder;
    const lines = [];
    if (G.lost === 0) lines.push('No house was lost.');
    else if (G.lost === 1) lines.push('One house stands dark.');
    else lines.push(G.lost + ' houses stand dark.');
    lines.push(G.killed + ' of them fell on the pass.');
    if (HUD.S.powder === 0) lines.push('The sill is empty.');
    else if (HUD.S.powder === 1) lines.push('One cartridge left on the sill.');
    else lines.push(HUD.S.powder + ' cartridges left on the sill.');
    return { title: 'N I G H T   ' + ['', 'ONE', 'TWO', 'THREE', 'FOUR'][G.night], lines: lines,
      prompt: G.night >= 4 ? 'TAP TO BEGIN AGAIN' : 'TAP TO TAKE UP THE WATCH', t: 0 };
  }

  function endNight() {
    G.state = 'outcome';
    if (window.SND) { SND.march(false); SND.stop('house_burn', 1.0); SND.gain('fire_distant', 0.2, 1.5); SND.play('night_end'); }
    G.outcome = nightLines();
    HUD.S.outcome = G.outcome;
  }

  function onShot(res) {
    if (!spendShot()) return;
    G.flash = 1;
    HUD.S.hint = 0;
    if (res.target) {
      if (res.result === 'kill' && res.target.state === 'walk') {
        res.target.state = 'fall'; res.target.t = 0; G.killed++;
        if (window.SND) SND.play('raider_die');
      } else if (res.result === 'graze' && res.target.state === 'walk') {
        res.target.stag = 1;
      }
    }
  }

  let downAt = 0, downX = 0, downY = 0, pendingSite = null, holdTimer = null;

  function cancelHold() {
    if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
  }

  function pointer(e, kind) {
    const r = cv.getBoundingClientRect();
    const x = (e.clientX - r.left), y = (e.clientY - r.top);
    if (kind === 'down') {
      downAt = performance.now(); downX = x; downY = y;
      if (G.state === 'outcome') {
        if (G.outcome && G.outcome.t > 500) {
          if (G.night >= 4) { G.state = 'over'; } else startNight(G.night + 1);
        }
        return;
      }
      if (G.state === 'over') { startNight(1); return; }
      if (G.state !== 'wave' && G.state !== 'telegraph') return;
      if (HUD.S.powder <= 0) { G.flash = 1; if (window.SND) SND.play('empty'); return; }
      pendingSite = siteAt(x, y);
      if (pendingSite) {
        holdTimer = setTimeout(function () {
          holdTimer = null; pendingSite = null; if (window.SND) SND.play('breath_in'); A.press(x, y);
        }, 170);
      } else {
        if (window.SND) SND.play('breath_in');
        A.press(x, y);
      }
    } else if (kind === 'move') {
      if (pendingSite && Math.hypot(x - downX, y - downY) > 12) {
        cancelHold(); pendingSite = null; if (window.SND) SND.play('breath_in'); A.press(x, y);
      }
      if (A.st.exhaling) { A.st.px = x; A.st.py = y; A.st.target = null; }
    } else if (kind === 'up') {
      cancelHold();
      if (pendingSite) { const s = pendingSite; pendingSite = null; buildSite(s); return; }
      if (A.st.exhaling) {
        const res = A.release();
        if (window.SND) { SND.play(A.st.gasp > 0.5 ? 'gasp' : 'breath_out'); SND.play('rifle'); }
        if (res) onShot(res);
      }
    }
  }

  cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); pointer(e, 'down'); e.preventDefault(); });
  cv.addEventListener('pointermove', function (e) { pointer(e, 'move'); e.preventDefault(); });
  cv.addEventListener('pointerup', function (e) { pointer(e, 'up'); e.preventDefault(); });
  cv.addEventListener('pointercancel', function (e) { pointer(e, 'up'); });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });

  function step(dtReal) {
    const dt = dtReal * (A.st.exhaling ? CFG.slow : 1);
    G.clock += dt;
    A.update(dtReal);
    HUD.S.spent.forEach(function (s) { s.t += dtReal; });
    if (HUD.S.hint > 0 && !A.st.exhaling) HUD.S.hint = Math.max(0, HUD.S.hint - dtReal / 9000);
    if (HUD.S.bell > 0) HUD.S.bell = Math.max(0, HUD.S.bell - dtReal / 900);
    if (G.flash > 0) G.flash = Math.max(0, G.flash - dtReal / 260);

    if (G.state === 'telegraph') {
      G.telegraph += dtReal;
      G.intensity = Math.min(1, G.telegraph / 1800);
      if (window.SND) SND.gain('fire_distant', 0.35 + 0.55 * G.intensity, 0.2);
      if (G.telegraph > 2200) { G.state = 'wave'; G.spawnT = 0; }
    } else if (G.state === 'wave') {
      G.intensity = 1;
      if (window.SND) SND.march(E.S.raiders.length > 0);
      G.spawnT += dt;
      while (G.spawnQ.length && G.spawnQ[0].at <= G.spawnT) {
        const s = G.spawnQ.shift();
        E.spawnRaider(s.fire.x);
      }
    } else if (G.state === 'outcome') {
      if (G.outcome) G.outcome.t += dtReal;
    }

    if (G.state === 'wave' || G.state === 'telegraph') {
      E.update(dt / 1000, G.speed);
      E.S.events.forEach(function (ev) {
        if (ev.type === 'burn') {
          G.lost++;
          HUD.swingBell(1);
          if (window.SND) { SND.play('house_ignite'); SND.play('bell_alarm'); SND.loop('house_burn'); }
        }
        if (ev.type === 'mine') { HUD.swingBell(0.7); if (window.SND) SND.play('mine_blast'); }
      });
      E.S.events.length = 0;
      if (G.state === 'wave' && G.spawnQ.length === 0 && E.S.raiders.length === 0) {
        G.clearT += dtReal;
        if (G.clearT > 900) endNight();
      }
    }
  }

  const DRAW = {
    fires: function (t) {
      W.drawFires(ctx, t, G.fires, G.intensity * (G.state === 'telegraph' ? 0.55 + 0.45 * G.intensity : 1));
    },
    houses: function (t) { E.drawHouses(ctx, t); },
    sites: function (t) {
      if (G.state === 'wave' || G.state === 'telegraph') HUD.drawSites(ctx, t);
    },
    raiders: function (t) { E.drawRaiders(ctx, t); },
    defs: function (t) { E.drawDefs(ctx, t); },
    sill: function (t) { W.drawSill(ctx, t); },
    powder: function (t) { HUD.drawPowder(ctx, t); },
    bell: function (t) { HUD.drawBell(ctx, t); },
    rifle: function (t) { W.drawRifle(ctx, t, A.st); },
    overlay: function (t) {
      if (G.state !== 'outcome' && G.state !== 'over') A.drawOverlay(ctx, t);
    },
    nightLabel: function (t) { HUD.drawNightLabel(ctx, t, G.state === 'outcome' ? 0 : 0.9); },
    outcome: function (t) { if (G.state === 'outcome' && G.outcome) HUD.drawOutcome(ctx, G.outcome, t); }
  };

  function render() {
    const t = G.clock;
    const hud = (window.THEME && THEME.hudLayers) || ['overlay', 'nightLabel', 'outcome'];
    let drew3D = false;
    if (use3D && R3 && R3.W3.ready) {
      ctx.clearRect(0, 0, W.w, W.h);
      try {
        R3.frame(G, A, E, HUD, t, G.lastDt || 16);
        drew3D = true;
        window.__fcount = (window.__fcount || 0) + 1;
      } catch (e) {
        window.__ferr = String((e && e.message) || e);
        if (!window.__boot) window.__boot = {};
        window.__boot.path = '2d';
        window.__boot.reason = 'frame threw: ' + window.__ferr;
        use3D = false;
        console.warn('3D frame threw, dropping to 2D:', window.__ferr);
      }
    }
    if (!drew3D) {
      A.noVignette = true;
      for (let i = 0; i < hud.length; i++) {
        const fn = DRAW[hud[i]];
        if (fn) fn(t);
      }
      A.noVignette = false;
      W.drawBase(ctx);
      const order = (window.THEME && THEME.layers) || Object.keys(DRAW);
      for (let i = 0; i < order.length; i++) {
        const fn = DRAW[order[i]];
        if (fn) fn(t);
      }
    }
    if (HUD.S.hint > 0 && G.state !== 'outcome') HUD.drawHint(ctx, t);
    if (G.flash > 0) {
      ctx.fillStyle = 'rgba(255,120,80,' + (0.05 * G.flash).toFixed(3) + ')';
      ctx.fillRect(0, 0, W.w, W.h);
    }
  }

  function frame(ts) {
    if (!G.lastT) G.lastT = ts;
    let dt = ts - G.lastT;
    G.lastT = ts;
    if (dt > 60) dt = 60;
    if (dt < 0) dt = 0;
    G.lastDt = dt;
    if (window.PERF) PERF.frame(dt);
    step(dt);
    render();
    requestAnimationFrame(frame);
  }

  ART.load();
  resize();
  window.__boot = { path: 'pending', reason: null };
  import('./render3d.js').then(function (m) {
    try {
      m.build();
      R3 = m; use3D = true;
      window.__boot.path = '3d';
      R3.resize(W0, H0);
      if (m.loadModules) m.loadModules();
    } catch (e) {
      window.__boot = { path: '2d', reason: 'build failed: ' + (e && e.message) };
      console.warn('3D unavailable, using 2D:', e && e.message);
    }
  }).catch(function (e) {
    window.__boot = { path: '2d', reason: 'module failed: ' + (e && e.message) };
    console.warn('3D module failed, using 2D:', e && e.message);
  });
  startNight(1);
  window.__WATCH = G;
  window.__WATCH.startNight = startNight;
  requestAnimationFrame(frame);
})();
