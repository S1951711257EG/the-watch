/* THE WATCH - sound.
   Names, never paths: the game asks for 'rifle' and the manifest says where it lives.
   Silent-safe: no manifest, no audio device, autoplay blocked, a file that will not
   decode - every call here is a no-op and the game plays on without sound. */
(function () {
  'use strict';

  var MANIFEST = 'assets/audio/manifest.json';
  var MUTE_KEY = 'watch.sound.muted';

  // Every path here is root-relative through PATHS. A bare relative path resolves against the
  // page, so on the 3D route it pointed at render3d/assets/audio/ and 404'd: the game had no
  // sound at all there while working on the 2D route.
  function P(p) { return window.PATHS ? PATHS.url(p) : p; }

  // Called once when the manifest is decoded. Loops and anything that must survive the first
  // touch wait for this instead of racing it.
  var readyFns = [];
  function onReady(fn) {
    if (typeof fn !== 'function') return function () {};
    if (S.ready) { fn(); return function () {}; }
    readyFns.push(fn);
    return function () { var i = readyFns.indexOf(fn); if (i >= 0) readyFns.splice(i, 1); };
  }

  var S = {
    ctx: null, master: null, comp: null, manifest: null, ready: false, muted: false,
    buffers: {}, failed: {}, loops: {}, voices: {}, marchTimer: null, marchOn: false,
    loading: null, masterLevel: 0.85, unlocked: false
  };

  function log() {
    if (window.__SND_DEBUG) {
      var a = ['[snd]'].concat([].slice.call(arguments));
      console.log.apply(console, a);
    }
  }
  function safe(fn, fallback) { try { return fn(); } catch (e) { log('error', e); return fallback; } }

  S.muted = safe(function () { return localStorage.getItem(MUTE_KEY) === '1'; }, false);

  function ensureCtx() {
    if (S.ctx) return S.ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    S.ctx = new AC();
    S.master = S.ctx.createGain();
    S.master.gain.value = S.muted ? 0 : S.masterLevel;
    /* a rifle and a bell struck together should not clip on a phone speaker */
    if (S.ctx.createDynamicsCompressor) {
      var c = S.ctx.createDynamicsCompressor();
      c.threshold.value = -10; c.knee.value = 6; c.ratio.value = 6;
      c.attack.value = 0.003; c.release.value = 0.25;
      S.master.connect(c); c.connect(S.ctx.destination); S.comp = c;
    } else {
      S.master.connect(S.ctx.destination);
    }
    return S.ctx;
  }

  function applyMaster(fade) {
    if (!S.master || !S.ctx) return;
    var v = S.muted ? 0 : S.masterLevel;
    var t = S.ctx.currentTime;
    safe(function () {
      S.master.gain.cancelScheduledValues(t);
      S.master.gain.setValueAtTime(S.master.gain.value, t);
      S.master.gain.linearRampToValueAtTime(v, t + (fade == null ? 0.08 : fade));
    });
  }

  function url(file) {
    return P(((S.manifest && S.manifest.base) || 'assets/audio/') + file.src);
  }

  function loadBuffer(file) {
    if (!file || !file.src) return Promise.resolve(null);
    if (S.buffers[file.src]) return Promise.resolve(S.buffers[file.src]);
    if (S.failed[file.src]) return Promise.resolve(null);
    var ctx = ensureCtx();
    if (!ctx) return Promise.resolve(null);
    return fetch(url(file)).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    }).then(function (bytes) {
      return new Promise(function (res, rej) { ctx.decodeAudioData(bytes, res, rej); });
    }).then(function (buf) {
      S.buffers[file.src] = buf;
      return buf;
    }).catch(function (e) {
      S.failed[file.src] = true;
      log('could not load', file.src, e && e.message);
      return null;
    });
  }

  function init() {
    if (S.loading) return S.loading;
    if (!ensureCtx()) return Promise.resolve(null);
    S.loading = fetch(P(MANIFEST)).then(function (r) {
      if (!r.ok) throw new Error('manifest HTTP ' + r.status);
      return r.json();
    }).then(function (m) {
      S.manifest = m;
      if (m.master != null) S.masterLevel = m.master;
      applyMaster(0);
      var jobs = [], name, def, i;
      for (name in m.sounds) {
        def = m.sounds[name];
        for (i = 0; i < def.files.length; i++) jobs.push(loadBuffer(def.files[i]));
      }
      return Promise.all(jobs);
    }).then(function () {
      S.ready = true;
      log('ready', Object.keys(S.buffers).length, 'buffers');
      var waiters = readyFns.splice(0);
      for (var w = 0; w < waiters.length; w++) safe(waiters[w]);
      return S.manifest;
    }).catch(function (e) {
      S.ready = false;
      log('init failed', e && e.message);
      return null;
    });
    return S.loading;
  }

  function unlock() {
    var ctx = ensureCtx();
    if (!ctx) return;
    S.unlocked = true;
    if (ctx.state === 'suspended' && ctx.resume) safe(function () { ctx.resume(); });
    init();
  }

  function arm() {
    var evs = ['pointerdown', 'touchstart', 'keydown', 'click'];
    function once() {
      for (var i = 0; i < evs.length; i++) document.removeEventListener(evs[i], once, true);
      unlock();
    }
    for (var i = 0; i < evs.length; i++) document.addEventListener(evs[i], once, true);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden && S.ctx && S.ctx.state === 'suspended') safe(function () { S.ctx.resume(); });
    });
  }

  function def(name) {
    return S.manifest && S.manifest.sounds ? S.manifest.sounds[name] : null;
  }

  function play(name, o) {
    o = o || {};
    if (!S.ready || S.muted) return null;
    var d = def(name);
    if (!d) { log('no such sound', name); return null; }
    var limit = d.max || 4;
    if ((S.voices[name] || 0) >= limit) return null;
    var file = d.files[(Math.random() * d.files.length) | 0];
    var buf = S.buffers[file.src];
    if (!buf) { loadBuffer(file); return null; }
    var ctx = S.ctx, out;
    return safe(function () {
      var src = ctx.createBufferSource();
      src.buffer = buf;
      var g = ctx.createGain();
      g.gain.value = (d.gain == null ? 1 : d.gain) * (o.gain == null ? 1 : o.gain);
      src.connect(g);
      out = g;
      if (ctx.createStereoPanner) {
        var pan = o.pan != null ? o.pan : 0;
        if (pan) { var p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); out = p; }
      }
      out.connect(S.master);
      src.playbackRate.value = (o.rate || 1) * (1 + (d.vary ? (Math.random() * 2 - 1) * d.vary : 0));
      S.voices[name] = (S.voices[name] || 0) + 1;
      src.onended = function () { S.voices[name] = Math.max(0, (S.voices[name] || 1) - 1); };
      src.start(0);
      return src;
    }, null);
  }

  function loop(name, o) {
    o = o || {};
    if (!S.manifest) { init(); return null; }
    var d = def(name);
    if (!d) { log('no such sound', name); return null; }
    if (S.loops[name]) {
      if (o.gain != null) setLoopGain(name, o.gain);
      return S.loops[name];
    }
    if (!S.ready) return null;
    var file = d.files[0], buf = S.buffers[file.src];
    if (!buf) { loadBuffer(file); return null; }
    var ctx = S.ctx;
    return safe(function () {
      var src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      var g = ctx.createGain();
      var target = (d.gain == null ? 1 : d.gain) * (o.gain == null ? 1 : o.gain);
      var fade = o.fade != null ? o.fade : (d.fade || 1);
      var t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(target, t + fade);
      src.connect(g); g.connect(S.master);
      src.start(0);
      S.loops[name] = { src: src, gain: g, target: target, fade: fade };
      return S.loops[name];
    }, null);
  }

  function setLoopGain(name, gain, time) {
    var L = S.loops[name];
    if (!L || !S.ctx) return;
    var d = def(name);
    var base = d && d.gain != null ? d.gain : 1;
    var t = S.ctx.currentTime, dur = time == null ? 0.25 : time;
    safe(function () {
      L.gain.gain.cancelScheduledValues(t);
      L.gain.gain.setValueAtTime(L.gain.gain.value, t);
      L.gain.gain.linearRampToValueAtTime(base * gain, t + dur);
      L.target = base * gain;
    });
  }

  function stop(name, fade) {
    var L = S.loops[name];
    if (!L || !S.ctx) return;
    delete S.loops[name];
    var t = S.ctx.currentTime, dur = fade == null ? 0.6 : fade;
    safe(function () {
      L.gain.gain.cancelScheduledValues(t);
      L.gain.gain.setValueAtTime(L.gain.gain.value, t);
      L.gain.gain.linearRampToValueAtTime(0.0001, t + dur);
      L.src.stop(t + dur + 0.02);
    });
  }

  function stopAll(fade) {
    for (var name in S.loops) stop(name, fade);
  }

  /* footfalls on a cadence: the game says march on, the module keeps time */
  function marchTick() {
    S.marchTimer = null;
    if (!S.marchOn) return;
    play('raider_step', { gain: 0.5 + Math.random() * 0.7, pan: (Math.random() * 2 - 1) * 0.55 });
    if (Math.random() < 0.35) {
      setTimeout(function () {
        if (S.marchOn) play('raider_step', { gain: 0.4 + Math.random() * 0.5, pan: (Math.random() * 2 - 1) * 0.7 });
      }, 90 + Math.random() * 90);
    }
    S.marchTimer = setTimeout(marchTick, 240 + Math.random() * 340);
  }

  function march(on) {
    S.marchOn = !!on;
    if (on) { if (!S.marchTimer) marchTick(); }
    else if (S.marchTimer) { clearTimeout(S.marchTimer); S.marchTimer = null; }
  }

  function setMuted(v) {
    S.muted = !!v;
    safe(function () { localStorage.setItem(MUTE_KEY, S.muted ? '1' : '0'); });
    applyMaster();
    return S.muted;
  }

  function toggleMute() { return setMuted(!S.muted); }
  function setMaster(v) { S.masterLevel = Math.max(0, Math.min(1, v)); applyMaster(); return S.masterLevel; }

  var api = {
    init: init, unlock: unlock, play: play, loop: loop, stop: stop, stopAll: stopAll,
    gain: setLoopGain, march: march, setMuted: setMuted, toggleMute: toggleMute,
    setMaster: setMaster, onReady: onReady,
    get muted() { return S.muted; },
    get ready() { return S.ready; },
    get manifest() { return S.manifest; },
    get buffers() { return S.buffers; },
    get loops() { return S.loops; },
    get context() { return S.ctx; },
    names: function () { return S.manifest ? Object.keys(S.manifest.sounds) : []; }
  };
  window.SND = api;
  safe(arm);
})();
