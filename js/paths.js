// Where the game's files live.
//
// Every asset path in the game goes through PATHS.url(). The base is resolved once, at load,
// from this script's own URL, so it is correct on the 2D route at /the-watch/ and on the 3D
// route at /the-watch/render3d/, and on any route added later that loads this file. Nothing
// else in the game is allowed to write a relative asset path: a relative path resolves against
// whatever page is showing, which is how the 3D route lost its sound and its sprites.
window.PATHS = (function () {
  'use strict';

  function selfSrc() {
    var s = document.currentScript;
    if (s && s.src) return s.src;
    // currentScript is null for a deferred or async evaluation; find our own tag instead.
    var all = document.getElementsByTagName('script');
    for (var i = all.length - 1; i >= 0; i--) {
      if (/(^|\/)js\/paths\.js([?#]|$)/.test(all[i].src)) return all[i].src;
    }
    return '';
  }

  var base = selfSrc().replace(/js\/paths\.js([?#].*)?$/, '');
  if (!base) base = './';

  // url('assets/audio/rifle.ogg') -> <base>assets/audio/rifle.ogg
  function url(rel) {
    rel = String(rel == null ? '' : rel).replace(/^\.?\//, '');
    return base + rel;
  }

  return { base: base, url: url };
})();
