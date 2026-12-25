// The lighting rig (provisional).
//
// The light lane owns intensities, colours and placement and will replace this file's
// `createRig()` through stack.setRig(). What the stack keeps is the envelope: the shadow
// camera is fitted to the visible frustum every frame, only the key casts, and the number of
// shadow-casting lights is fixed at one no matter what the rig asks for.
//
// Night rules: one warm key low from the fires, a cool fill from the sky, no ambient wash.
// Ambient is what makes a night scene look like flat daylight with the brightness turned down.
import * as THREE from 'three';
import { LOOK } from './theme-3d.js';
import { normaliseLightColor } from './stack.js';

export function createRig({ renderer = null, focus = null, palette = {} } = {}) {
  const group = new THREE.Group();
  group.name = 'rig';

  // Untinted key, low and from the fire side. This is the only shadow caster. The light lane
  // measured that any tint on the key double-counts against the cold material rows, so the rig
  // hands the renderer white and lets the palette carry the colour.
  const key = new THREE.DirectionalLight(normaliseLightColor(LOOK.light.keyColor), LOOK.light.keyIntensity);
  // the light comes from the fire side, low, so the modelled shadow is short and reads
  key.position.set(-22, 16, -10);
  key.target.position.set(focus ? focus.x : 0, 0, focus ? focus.z : -25);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 120;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.035;
  key.shadow.radius = 3;
  key.shadow.blurSamples = 8;
  group.add(key, key.target);

  // Two lights, because the budget says two: the warm key that casts the only shadow, and a
  // hemisphere that models the cold sky above and the warm ground bounce below. There is no
  // third fill and no ambient: a hemisphere is the fill, and it keeps the face ratios inside
  // the spread the art lane set (lit 1.00, side 0.80, shadow 0.55).
  const hemi = new THREE.HemisphereLight(
    normaliseLightColor(LOOK.light.hemiSky),
    normaliseLightColor(LOOK.light.hemiGround),
    LOOK.light.hemiIntensity
  );
  group.add(hemi);
  const fill = hemi;

  const fires = [];

  return {
    name: 'provisional',
    focus,
    group,
    key,
    fill,
    hemi,
    shadowLight: key,
    fires,
    /** Fire lights are off by default: two live lights is the ceiling. The high tier may add
     *  them back, and they never cast shadows. */
    addFire(position, intensity = LOOK.light.fireIntensity) {
      const l = new THREE.PointLight(0xff8a3c, intensity, LOOK.light.fireDistance, 2);
      l.position.copy(position);
      l.castShadow = false;
      group.add(l);
      fires.push(l);
      return l;
    },
    clearFires() {
      fires.forEach(l => { l.parent && l.parent.remove(l); l.dispose && l.dispose(); });
      fires.length = 0;
    },
    /** MINIMAL: the key is baked into the geometry, so the real lights step out of the way. */
    setBaked(on) {
      key.intensity = on ? 0 : LOOK.light.keyIntensity;
      hemi.intensity = on ? 0.1 : LOOK.light.hemiIntensity;
    },
    update(dt, time) {
      // firelight is never steady
      for (let i = 0; i < fires.length; i++) {
        const l = fires[i];
        const f = 0.82 + 0.18 * Math.sin(time * 5.1 + i * 2.3) + 0.08 * Math.sin(time * 11.7 + i);
        l.intensity = l.userData.base * f;
      }
    },
    dispose() {
      group.traverse(o => { if (o.isLight) o.dispose && o.dispose(); });
      group.parent && group.parent.remove(group);
    }
  };
}
