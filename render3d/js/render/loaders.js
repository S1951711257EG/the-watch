// Asset loading: GLTF with Draco and meshopt, textures with KTX2/Basis, and the unlit fix.
//
// The contract other lanes code against:
//
//   const entry = await assets.load('assets/models/house.glb');  // { scene, animations, url, dispose }
//   const obj   = assets.place(entry);                            // cheap, safe clone
//   assets.disposeEntry(url);
//
// - Paths resolve relative to this module, so file://, a Pages subpath and a local server all work.
// - GLB resource paths resolve relative to the model file itself, so a pack that ships
//   Textures/colormap.png next to the model just loads.
// - Draco, meshopt and KTX2 are handled in here. Nothing above this file knows they exist.
// - Failure is a rejected promise. Never a throw on construction: a missing model must not
//   take the game down, the caller's placeholder box is what keeps the screen lit.
// - The parse is cached per URL; placement clones it. No re-parse, no shared skeleton surprises.
//
// THE UNLIT FIX: every Kenney GLB ships KHR_materials_unlit, which ignores lights entirely and
// would render the whole village as flat glowing stickers. On load each unlit material becomes
// a MeshStandardMaterial carrying the same base colour, roughness 1, metalness 0, no
// environment contribution, flat shading on. That is what makes the night rig shape the
// geometry, and it is done here once, for every model, instead of in the world.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { nightGradeColor, nightMultiplier } from './theme-3d.js';

export const ADDONS_BASE = new URL('../../vendor/three/addons/', import.meta.url).href;

function dirOf(url) {
  const i = url.lastIndexOf('/');
  return i < 0 ? './' : url.slice(0, i + 1);
}

/**
 * Convert one unlit material into a lit, matte one carrying the NIGHT row, not the pack's
 * daylight albedo. The pack ships daylight; the palette row is that albedo with the night
 * multipliers applied exactly once, here, where the material is built. The rig then only lights
 * it. A second grade anywhere downstream is the bug this replaces.
 */
export function litFromUnlit(mat, family = 'default') {
  const out = new THREE.MeshStandardMaterial({
    name: (mat.name || 'unlit') + '_lit',
    color: mat.color ? nightGradeColor(mat.color, family) : new THREE.Color(0xffffff),
    map: mat.map || null,
    vertexColors: !!mat.vertexColors,
    transparent: mat.transparent,
    opacity: mat.opacity,
    side: mat.side,
    roughness: 1.0,
    metalness: 0.0,
    flatShading: true,
    dithering: true
  });
  out.envMapIntensity = 0.0;   // zero shine, per the art direction
  out.toneMapped = true;
  return out;
}

/** Material families by name, so the ratio table can find the right row. */
function familyOf(name) {
  const n = name.toLowerCase();
  // the wall family is chosen by which atlas block the part samples, which the geometry lane
  // sets; a name that says it wins, otherwise wall is the default for a plaster-ish part
  if (n.includes('cream')) return 'cream';
  if (n.includes('tan') || n.includes('sandstone')) return 'tan';
  if (n.includes('blue')) return 'blue';
  if (n.includes('grass') || n.includes('leaf') || n.includes('foliage')) return 'grass';
  if (n.includes('thatch') || n.includes('roof')) return 'thatch';
  if (n.includes('wood') || n.includes('plank') || n.includes('beam')) return 'wood';
  if (n.includes('stone') || n.includes('rock') || n.includes('brick')) return 'rock';
  if (n.includes('sand') || n.includes('dirt') || n.includes('path')) return 'sand';
  if (n.includes('wall') || n.includes('plaster') || n.includes('cream')) return 'wall';
  return 'default';
}

export class AssetLoader {
  constructor(renderer, { budgetBytes = 24 * 1024 * 1024 } = {}) {
    this.renderer = renderer;
    this.budgetBytes = budgetBytes;
    this.manager = new THREE.LoadingManager();
    this.manager.onError = (url) => console.warn('[assets] network error', url);

    this.draco = new DRACOLoader(this.manager)
      .setDecoderPath(ADDONS_BASE + 'libs/draco/gltf/');
    this.ktx2 = new KTX2Loader(this.manager)
      .setTranscoderPath(ADDONS_BASE + 'libs/basis/')
      .detectSupport(renderer);
    this.gltf = new GLTFLoader(this.manager)
      .setDRACOLoader(this.draco)
      .setKTX2Loader(this.ktx2)
      .setMeshoptDecoder(MeshoptDecoder);

    this.cache = new Map();      // url -> Promise<entry>
    this.textures = new Map();
    this.bytes = 0;
    this.unlitFixed = 0;
    this.loaded = 0;
    this.failed = 0;
  }

  /**
   * Load a model once and cache the parse.
   * @returns {Promise<{scene: THREE.Object3D, animations: THREE.AnimationClip[], url: string, dispose: Function}>}
   */
  load(url) {
    if (this.cache.has(url)) return this.cache.get(url);
    const p = new Promise((resolve, reject) => {
      this.gltf.setResourcePath(dirOf(url));
      this.gltf.load(url, (gltf) => {
        this._fixMaterials(gltf.scene);
        gltf.scene.traverse(o => {
          if (o.isMesh || o.isSkinnedMesh) { o.castShadow = true; o.receiveShadow = true; }
        });
        gltf.scene.updateMatrixWorld(true);
        const entry = {
          url,
          scene: gltf.scene,
          animations: gltf.animations || [],
          triangles: this._countTriangles(gltf.scene),
          dispose: () => this.disposeEntry(url)
        };
        this.loaded++;
        resolve(entry);
      }, undefined, (err) => {
        this.failed++;
        console.warn('[assets] failed to load', url, err && err.message);
        reject(err || new Error('load failed: ' + url));
      });
    });
    this.cache.set(url, p);
    // a failed load must not poison the cache for a later retry
    p.catch(() => this.cache.delete(url));
    return p;
  }

  /** Cheap, safe placement. Skinned models are rebound; static ones are plain clones. */
  place(entry, { castShadow = true, receiveShadow = true } = {}) {
    let obj;
    let skinned = false;
    entry.scene.traverse(o => { if (o.isSkinnedMesh) skinned = true; });
    obj = skinned ? cloneSkinned(entry.scene) : entry.scene.clone(true);
    obj.traverse(o => {
      if (o.isMesh || o.isSkinnedMesh) {
        o.castShadow = castShadow;
        o.receiveShadow = receiveShadow;
      }
    });
    return obj;
  }

  /** One hook per cached parse, so a slot can be swapped at runtime. */
  disposeEntry(url) {
    const p = this.cache.get(url);
    this.cache.delete(url);
    if (!p) return;
    Promise.resolve(p).then(entry => {
      entry.scene.traverse(o => {
        if (o.geometry) o.geometry.dispose();
        const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
        mats.forEach(m => { if (m.map) m.map.dispose(); m.dispose(); });
      });
    }).catch(() => {});
  }

  /**
   * Colormap atlases are flat swatch grids with a ramp inside each cell. Linear filtering bleeds
   * one swatch into its neighbour at UV seams, and generated mipmaps average a 48-value ramp down
   * to two or three values at phone size, which is indistinguishable from the face being flat.
   * So: nearest magnification, nearest minification, and no mip chain at all.
   */
  _fixTexture(tex) {
    if (!tex || tex.userData.__nearest) return tex;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.anisotropy = 1;
    tex.userData.__nearest = true;
    tex.needsUpdate = true;
    return tex;
  }

  _fixMaterials(root) {
    const seen = new Set();
    root.traverse(o => {
      if (!o.isMesh && !o.isSkinnedMesh) return;
      const fix = (m) => {
        if (seen.has(m.uuid)) return m.userData.__lit || m;
        seen.add(m.uuid);
        const unlit = m.isMeshBasicMaterial || m.userData.unlit === true ||
          (m.userData && m.userData.gltfExtensions && m.userData.gltfExtensions.KHR_materials_unlit);
        if (m.map) this._fixTexture(m.map);
        let out = m;
        if (unlit) {
          out = litFromUnlit(m, familyOf(m.name || ''));
          if (out.map) this._fixTexture(out.map);
          m.dispose();
          this.unlitFixed++;
        } else if (m.isMeshStandardMaterial) {
          // TEXTURED pack material: the albedo comes from the atlas, so the grade is the only
          // thing material.color may carry. Family stays the geometry lane's UV offset.
          if (m.map) {
            const k = nightMultiplier(familyOf(m.name || ''));
            m.color.setRGB(k[0], k[1], k[2]);
          } else {
            m.color.copy(nightGradeColor(m.color, familyOf(m.name || '')));
          }
          m.roughness = 1.0;
          m.metalness = 0.0;
          m.envMapIntensity = 0.0;
          m.flatShading = true;
          m.dithering = true;
          m.needsUpdate = true;
        }
        m.userData.__lit = out;
        return out;
      };
      o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
    });
  }

  _countTriangles(root) {
    let n = 0;
    root.traverse(o => {
      if (!o.geometry) return;
      const g = o.geometry;
      n += g.index ? g.index.count / 3 : (g.attributes.position ? g.attributes.position.count / 3 : 0);
    });
    return Math.round(n);
  }

  texture(url, { colorSpace = THREE.SRGBColorSpace, repeat = 1, anisotropy = 4 } = {}) {
    const key = url + '|' + colorSpace + '|' + repeat;
    if (this.textures.has(key)) return this.textures.get(key);
    const tex = new THREE.TextureLoader(this.manager).load(url);
    tex.colorSpace = colorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = Math.min(anisotropy, this.renderer.capabilities.getMaxAnisotropy());
    this.textures.set(key, tex);
    return tex;
  }

  report() {
    return {
      loaded: this.loaded,
      failed: this.failed,
      cached: this.cache.size,
      unlitConverted: this.unlitFixed,
      ktx2: !!this.ktx2,
      draco: !!this.draco
    };
  }

  dispose() {
    this.draco.dispose();
    this.ktx2.dispose();
    this.textures.forEach(t => t.dispose());
    this.textures.clear();
    this.cache.clear();
  }
}
