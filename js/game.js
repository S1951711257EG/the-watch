(function () {
  const GAP_FALLBACK = 1.2;      // only used when the balance file supplies no usable gap
  const cv = document.getElementById('cv');
  // alpha: the 3D route composites this HUD canvas over the WebGL stage, so it has to be
  // transparent where nothing is drawn. The 2D route paints its own sky over the whole canvas.
  const ctx = cv.getContext('2d', { alpha: true });
  let W0 = 0, H0 = 0, dpr = 1;
  const G = {
    state: 'idle', t: 0, night: 0, clock: 0, telegraph: 0, clearT: 0, spend: null, lostRun: false,
    fires: [], intensity: 0, spawnQ: [], spawnT: 0, killed: 0, lost: 0,
    outcome: null, nightStartPowder: 0, flash: 0, lastT: 0
  };

  // Sound is asked for by name, never by path, and every call is silent-safe: if the module is
  // missing, still decoding, or was never unlocked by a real touch, these do nothing and the
  // game plays on. The names are the entries in assets/audio/manifest.json and nothing else.
  function snd(name, o) { if (window.SND && SND.play) SND.play(name, o); }
  function loopSnd(name, o) { if (window.SND && SND.loop) SND.loop(name, o); }
  function stopSnd(name, fade) { if (window.SND && SND.stop) SND.stop(name, fade); }
  function marchSnd(on) { if (window.SND && SND.march) SND.march(on); }
  // The treeline can light before the manifest has decoded, which is the first few hundred
  // milliseconds of the first night. That one ambient cue waits for ready instead of being lost.
  // Everything the player causes is played at the instant it happens.
  function sndSoon(name, o) {
    if (!window.SND) return;
    if (SND.ready) { SND.play(name, o); return; }
    if (SND.onReady) SND.onReady(function () { SND.play(name, o); });
  }
  let bedOn = false;
  function startBed() {
    if (bedOn || !(window.SND && SND.ready)) return;
    bedOn = true;
    loopSnd('night_bed');
  }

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
    A.st.x = W.L.cx; A.st.y = W.L.py(0.52);
    if (window.R3D && R3D.active) R3D.resize(W0, H0);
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
    G.tonightLost = [];
    if (n === 1) { G.runLost = []; G.nightRows = []; }
    HUD.S.bestLit = HUD.S.bestLit == null ? null : HUD.S.bestLit; G.lostRun = false; G.spend = null;
    // Spawn spacing is the balance lane's, and config.js has carried it all along as gap0/gap1.
    // The queue is in SECONDS; the wave clock that consumes it is converted to seconds in step().
    // A missing or nonsense gap is a loud error, not a quiet substitute.
    let gap0 = Number(cfg.gap0), gap1 = Number(cfg.gap1);
    if (!isFinite(gap0) || !isFinite(gap1) || gap0 <= 0 || gap1 < gap0) {
      console.error('[watch] CFG.nights[' + n + '] has no usable spawn gap (gap0=' + cfg.gap0 +
        ', gap1=' + cfg.gap1 + '); falling back to a named 1.2 s constant. This is a bug in balance.js.');
      gap0 = gap1 = GAP_FALLBACK;
    }
    G.spawnQ = [];
    let at = 0.4;
    for (let i = 0; i < cfg.raiders; i++) {
      G.spawnQ.push({ at: at, fire: G.fires[i % G.fires.length] });
      at += gap0 + Math.random() * (gap1 - gap0);
    }
    G.speed = cfg.speed;
    G.state = (n === 1) ? 'gate' : 'telegraph';
    G.teach = (n === 1);
    G.teachStage = 'gate';
    HUD.swingBell(1);
    if (n === 1) HUD.S.hint = 1;
    // The bed runs under the whole night and the previous night's loops are closed out here,
    // because a night can end early and restart inside the same page load.
    stopSnd('house_burn', 0.5);
    marchSnd(false);
    bedOn = false;
    startBed();
    if (G.state === 'telegraph') sndSoon('fire_ignite');
  }

  function spendShot() {
    if (HUD.S.powder <= 0) return false;
    HUD.S.powder--;
    HUD.S.spent.push({ t: 0 });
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
    const cost = CFG.costOf(site.type);
    if (HUD.S.powder < cost) { G.flash = 1; return; }
    const from = [];
    for (let i = 0; i < cost; i++) {
      const p = HUD.cartPos(HUD.S.powder - 1 - i, HUD.S.maxPowder);
      from.push({ x: p.x, y: p.y });
      HUD.S.powder--;
      HUD.S.spent.push({ t: 0 });
    }
    E.addDef(site);
    snd('build_' + site.type);
    // THE SPEND: the cartridges the player will never fire, crossing the screen
    G.spend = { t: 0, cost: cost, type: site.type, from: from,
      to: { x: W.L.px(site.x), y: W.L.py(site.y) } };
  }

  function nightLines() {
    const endOfRun = !!(G.lostRun || G.night >= 4);
    const lit = Math.max(0, CFG.houseCount - G.runLost.length);
    const tonight = G.tonightLost.length;
    return {
      scope: 'NIGHT ' + ['', 'ONE', 'TWO', 'THREE', 'FOUR'][G.night],
      lit: lit,
      lostTonight: G.tonightLost.slice(),
      lostTotal: G.runLost.length,
      stopped: G.killed,
      best: HUD.S.bestLit == null || lit > HUD.S.bestLit,
      bestN: Math.max(lit, HUD.S.bestLit == null ? 0 : HUD.S.bestLit),
      rows: G.nightRows.slice(),
      button: endOfRun ? 'BEGIN AGAIN' : 'NEXT NIGHT',
      t: 0
    };
  }

  function endNight() {
    G.lostRun = G.lost >= CFG.loseAt || (CFG.houseCount - G.runLost.length) < CFG.townFloor;
    G.nightRows.push({ night: G.night, lit: Math.max(0, CFG.houseCount - G.runLost.length),
      lost: G.tonightLost.slice(), stopped: G.killed });
    G.state = 'outcome';
    G.outcome = nightLines();
    HUD.S.outcome = G.outcome;
    stopSnd('night_bed', 0.8);
    stopSnd('house_burn', 0.6);
    marchSnd(false);
    bedOn = false;
    snd('night_end');
  }

  function onShot(res) {
    if (res && res.result === 'tap') {
      if (G.teach) { G.teachHint = 1; return; }
      return;
    }
    if (!spendShot()) return;
    snd('rifle');
    snd('cartridge');
    if (res && res.result === 'kill') { G.teach = false; }
    G.flash = 1;
    HUD.S.hint = 0;
    if (res.target) {
      if (res.result === 'kill' && res.target.state === 'walk') {
        res.target.state = 'fall'; res.target.t = 0; G.killed++;
        snd('raider_die');
      } else if (res.result === 'graze' && res.target.state === 'walk') {
        res.target.stag = 1;
        res.target.stagT = ((window.BAL && BAL.raider.staggerMs) || 6000) / 1000;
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
    // The first touch is the only thing that can start audio on a phone: the context is created
    // suspended and only a real gesture may resume it.
    if (kind === 'down' && window.SND && SND.unlock) SND.unlock();
    if (kind === 'down') {
      const mr = HUD.muteRect();
      if (x >= mr.x && x <= mr.x + mr.w && y >= mr.y && y <= mr.y + mr.h) {
        if (window.SND) { SND.toggleMute(); if (SND.unlock) SND.unlock(); if (SND.play) SND.play('ui_tap'); }
        return;
      }
      downAt = performance.now(); downX = x; downY = y;
      if (G.state === 'outcome') {
        if (G.outcome && G.outcome.t > 500) {
          if (G.lostRun || G.night >= 4) { G.lostRun = false; G.state = 'over'; } else startNight(G.night + 1);
        }
        return;
      }
      if (G.state === 'over') { startNight(1); return; }
      if (G.state === 'gate') { G.state = 'telegraph'; G.teachStage = 'play'; sndSoon('fire_ignite'); return; }
      if (G.state !== 'wave' && G.state !== 'telegraph') return;
      if (HUD.S.powder <= 0) { G.flash = 1; G.emptyFlash = 1; snd('empty'); return; }
      pendingSite = siteAt(x, y);
      if (pendingSite) {
        holdTimer = setTimeout(function () {
          holdTimer = null; pendingSite = null; A.press(x, y);
          if (A.st.exhaling) snd('breath_in');
        }, 170);
      } else {
        A.press(x, y);
        if (A.st.exhaling) snd('breath_in');
      }
    } else if (kind === 'move') {
      if (pendingSite && Math.hypot(x - downX, y - downY) > 12) {
        cancelHold(); pendingSite = null; A.press(x, y);
      }
      if (A.st.exhaling) { A.st.px = x; A.st.py = y; A.st.target = null; }
    } else if (kind === 'up') {
      cancelHold();
      if (pendingSite) { const s = pendingSite; pendingSite = null; buildSite(s); return; }
      if (A.st.exhaling) {
        const res = A.release();
        if (res) {
          if (A.st.gasp > 0.9) snd('gasp'); else snd('breath_out');
          onShot(res);
        }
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
    if (G.emptyFlash > 0) G.emptyFlash = Math.max(0, G.emptyFlash - dtReal / 900);
    if (G.teachHint > 0) G.teachHint = Math.max(0, G.teachHint - dtReal / 1200);
    if (G.teach && (G.teachFade || 0) < 1) {
      const thrown = HUD.S.spent.length > 0 || G.killed > 0;
      const inVillage = E.S.raiders.some(function (r) { return r.state === 'walk' && r.y > W.L.py(0.40); });
      if (thrown || inVillage) G.teachFade = Math.min(1, (G.teachFade || 0) + dtReal / 600);
    }
    if (G.spend) { G.spend.t += dtReal; if (G.spend.t > 460) G.spend = null; }

    if (G.state === 'telegraph') {
      G.telegraph += dtReal;
      G.intensity = Math.min(1, G.telegraph / 1800);
      if (G.telegraph > 2200) { G.state = 'wave'; G.spawnT = 0; snd('bell_warn'); marchSnd(true); }
    } else if (G.state === 'wave') {
      G.intensity = 1;
      G.spawnT += dt / 1000;      // the queue is in seconds; dt is milliseconds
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
          if (ev.house) G.lost++;
          const id = ev.house ? ev.house.id : null;
          if (id != null && G.tonightLost.indexOf(id) < 0) G.tonightLost.push(id);
          if (id != null && G.runLost.indexOf(id) < 0 && G.runLost.length < CFG.houseCount) G.runLost.push(id);
          HUD.swingBell(1);
          snd('bell_alarm');
          if (ev.house) { snd('house_ignite'); loopSnd('house_burn'); }
        }
        if (ev.type === 'mine') { HUD.swingBell(0.7); snd('mine_blast'); }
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
    powder: function (t) { if (G.state !== 'outcome') HUD.drawPowder(ctx, t); },
    bell: function (t) { if (G.state !== 'outcome') HUD.drawBell(ctx, t); },
    rifle: function (t) { W.drawRifle(ctx, t, A.st); },
    overlay: function (t) {
      if (G.state !== 'outcome' && G.state !== 'over') A.drawOverlay(ctx, t);
      // The teaching text lives where the raiders walk, which is right while the gate is up and
      // wrong the moment the pass is live. It fades the first time the player throws a cartridge
      // or the first raider reaches the village, whichever comes first.
      if (G.teach && (G.state === 'gate' || G.state === 'telegraph' || G.state === 'wave')) {
        const fade = 1 - (G.teachFade || 0);
        if (fade > 0.01) {
          ctx.save();
          ctx.globalAlpha = fade;
          HUD.drawTeach(ctx, t, G.teachStage);
          ctx.restore();
        }
      }
      if (G.emptyFlash > 0) HUD.drawEmpty(ctx, t, G.emptyFlash);
      if (G.spend) HUD.drawSpend(ctx, G.spend, t);
      HUD.drawMute(ctx);
    },
    nightLabel: function (t) { HUD.drawNightLabel(ctx, t, G.state === 'outcome' ? 0 : 0.9); },
    outcome: function (t) { if (G.state === 'outcome' && G.outcome) HUD.drawOutcome(ctx, G.outcome, t); }
  };

  function render() {
    const t = G.clock;
    // On the 3D route the world layers belong to the WebGL stage: this canvas is cleared and
    // only the layers R3D does not own are drawn on top of it.
    const gl = !!(window.R3D && R3D.active);
    if (gl) ctx.clearRect(0, 0, W0, H0); else W.drawBase(ctx);
    const order = (window.THEME && THEME.layers) || Object.keys(DRAW);
    for (let i = 0; i < order.length; i++) {
      if (gl && R3D.owns(order[i])) continue;
      const fn = DRAW[order[i]];
      if (fn) fn(t);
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
    if (window.PERF) PERF.frame(dt);
    step(dt);
    render();
    if (window.R3D && R3D.active) R3D.frame(dt / 1000);
    requestAnimationFrame(frame);
  }

  ART.load();
  if (window.SND && SND.onReady) SND.onReady(startBed);
  resize();
  startNight(1);
  window.__WATCH = G;
  window.__WATCH.startNight = startNight;
  requestAnimationFrame(frame);
})();
