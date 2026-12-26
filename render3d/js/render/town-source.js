// The seam between the render stack and the geometry lane.
//
// The geometry lane owns WHAT is on the board: the slot system, the six slots per house, the
// fourteen houses in six clusters, the landmark, the path, the interior trees. The stack owns
// HOW it is drawn. This file is the contract between them, and it is the only place the two
// shapes meet.
//
// The stack consumes exactly one thing: a town description.
//
//   {
//     version: 1,
//     board:    { width, depth, cx, cz },                     // board units, 1 unit = 1 metre
//     path:     [ { x, z }, ... ],                            // the road, enters and leaves the board
//     clusters: [ { x, z, yaw, houses: [ { slot, x, z, yaw, scale, model, kind } ] } ],
//     landmark: { slot, x, z, yaw, scale, model },
//     props:    [ { slot, x, z, yaw, scale, model } ],        // optional
//     trees:    [ { x, z, scale, yaw, variant } ],            // optional; gaps between clusters
//     fires:    [ { x, z, scale } ]                           // optional; warm practicals
//   }
//
// Every entry may name a `model` (a resolved path or a slot name the loader knows). If it does,
// the loader draws the model. If it does not, the stack draws its own primitive stand-in, which
// is why the scene is never empty while the packs are still landing.
//
// Nothing else in the stack reads a layout. If a position is not in this description, it does
// not exist.

export const TOWN_VERSION = 1;

const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
const str = (v, d = '') => (typeof v === 'string' ? v : d);

function normaliseHouse(h, ci, i) {
  if (!h) return null;
  // accept {x,z} or a slot index with the cluster's origin: the slot system places relative
  const x = h.x !== undefined ? num(h.x) : num(h.offsetX) + num(h.clusterX);
  const z = h.z !== undefined ? num(h.z) : num(h.offsetZ) + num(h.clusterZ);
  return {
    id: str(h.id, `c${ci}h${i}`),
    slot: num(h.slot, i),
    x, z,
    yaw: num(h.yaw, num(h.rotationY, 0)),
    scale: num(h.scale, 1),
    model: str(h.model, str(h.path, '')),
    kind: str(h.kind, 'house'),
    tint: h.tint === undefined ? null : h.tint
  };
}

/**
 * Accept the geometry lane's data in whatever shape it arrives and return the one shape the
 * stack draws. Tolerant on the way in, strict on the way out: a field it cannot find becomes a
 * documented default rather than a crash, because a missing field must never black the board.
 */
export function normaliseTown(raw) {
  const src = raw || {};
  const board = src.board || {};
  const out = {
    version: num(src.version, TOWN_VERSION),
    board: {
      width: num(board.width, 15),
      depth: num(board.depth, 50),
      cx: num(board.cx, 0),
      cz: num(board.cz, -25)
    },
    path: [],
    clusters: [],
    landmark: null,
    props: [],
    trees: [],
    fires: []
  };

  // `path` arrives either as an array of points or as {points, widthStart, widthEnd}. A shape we
  // do not recognise throws with the offending key named: a silent fallback here draws the wrong
  // town and nobody finds out for an hour.
  const rawPath = src.path !== undefined ? src.path : src.road;
  if (rawPath === undefined) {
    out.path = [];
  } else if (Array.isArray(rawPath)) {
    out.path = rawPath.map((p, i) => {
      if (Array.isArray(p)) return { x: num(p[0]), z: num(p[1]) };
      if (p && typeof p === 'object' && 'x' in p) return { x: num(p.x), z: num(p.z) };
      throw new Error(`town.path[${i}]: expected {x,z} or [x,z], got ${JSON.stringify(p)}`);
    });
  } else if (rawPath && Array.isArray(rawPath.points)) {
    out.path = rawPath.points.map((p, i) => {
      if (Array.isArray(p)) return { x: num(p[0]), z: num(p[1]) };
      if (p && typeof p === 'object' && 'x' in p) return { x: num(p.x), z: num(p.z) };
      throw new Error(`town.road.points[${i}]: expected {x,z} or [x,z], got ${JSON.stringify(p)}`);
    });
    out.pathWidth = { start: num(rawPath.widthStart, 1.2), end: num(rawPath.widthEnd, 1.2) };
  } else {
    throw new Error('town.path / town.road: expected an array or {points,widthStart,widthEnd}, got ' +
      JSON.stringify(rawPath).slice(0, 80));
  }

  const clusters = src.clusters || src.groups || [];
  if (src.clusters && !Array.isArray(src.clusters)) {
    throw new Error('town.clusters: expected an array, got ' + typeof src.clusters);
  }
  clusters.forEach((c, ci) => {
    const cx = num(c.x, num(c.cx, 0));
    const cz = num(c.z, num(c.cz, 0));
    const houses = (c.houses || c.slots || []).map((h, i) =>
      normaliseHouse(Object.assign({ clusterX: cx, clusterZ: cz }, h), ci, i)).filter(Boolean);
    out.clusters.push({
      id: str(c.id, `cluster${ci}`),
      x: cx, z: cz,
      yaw: num(c.yaw, num(c.rotationY, 0)),
      houses
    });
  });

  // a flat house list is accepted too: it becomes one cluster at the board centre
  if (!out.clusters.length && Array.isArray(src.houses)) {
    out.clusters.push({
      id: 'all', x: out.board.cx, z: out.board.cz, yaw: 0,
      houses: src.houses.map((h, i) => normaliseHouse(h, 0, i)).filter(Boolean)
    });
  }

  if (src.landmark) out.landmark = normaliseHouse(Object.assign({ kind: 'landmark' }, src.landmark), 0, 0);

  out.props = (src.props || []).map((p, i) => ({
    id: str(p.id, `prop${i}`),
    slot: num(p.slot, i),
    x: num(p.x), z: num(p.z),
    yaw: num(p.yaw, 0),
    scale: num(p.scale, 1),
    model: str(p.model, str(p.path, '')),
    kind: str(p.kind, 'prop')
  }));

  out.trees = (src.trees || []).map((t, i) => ({
    id: str(t.id, `tree${i}`),
    x: num(t.x), z: num(t.z),
    yaw: num(t.yaw, num(t.rotationY, 0)),
    scale: num(t.scale, 1),
    variant: num(t.variant, i % 2)
  }));

  out.fires = (src.fires || []).map((f, i) => ({
    id: str(f.id, `fire${i}`),
    x: num(f.x), z: num(f.z),
    scale: num(f.scale, 1)
  }));

  out.houseCount = out.clusters.reduce((n, c) => n + c.houses.length, 0) + (out.landmark ? 1 : 0);
  return out;
}

/**
 * The stack's own stand-in layout, in the same shape, generated from the simulation's screen
 * positions. This is what draws today. The moment a real town description arrives it replaces
 * this entirely, and this function becomes dead code that only exists so the board is never
 * empty during a load.
 */
export function fallbackTown(sim, point, groundY, { houseCount = 9, fires = [], sites = [] } = {}) {
  const houses = [];
  for (let i = 0; i < houseCount; i++) {
    const h = sim && sim.houses && sim.houses[i];
    if (!h) continue;
    const p = point(h.x / sim.w, h.y / sim.h);
    houses.push({
      id: 'h' + i, slot: i, x: p.x, z: p.z,
      yaw: ((i * 53) % 7) * 0.16 - 0.5,
      scale: 0.92 + ((i * 37) % 11) * 0.022,
      model: '', kind: 'house', tint: null
    });
  }
  return normaliseTown({
    version: TOWN_VERSION,
    board: { width: 15, depth: 50, cx: 0, cz: -25 },
    houses,
    fires: fires.map((f, i) => ({ id: 'f' + i, x: f.x, z: f.z, scale: 1 }))
  });
}
