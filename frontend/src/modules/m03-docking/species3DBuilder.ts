import * as THREE from 'three';
import { type SpeciesKey } from './organProteomeService';
import { type TissueTextureSet } from './pbrTissueTextures';

export type AnimalSpeciesKey = Exclude<SpeciesKey, 'human'>;

export type AnatomyLayerKey =
  | 'skin'
  | 'skeleton'
  | 'cardiopulmonary'
  | 'hepatic_gi'
  | 'renal_urinary'
  | 'cns'
  | 'vascular';

export interface AnatomyLayerMeta {
  key: AnatomyLayerKey;
  label: string;
  color: string;
}

export const ANATOMY_LAYERS: AnatomyLayerMeta[] = [
  { key: 'skin', label: 'Body Shell', color: '#7dd3fc' },
  { key: 'skeleton', label: 'Skeleton', color: '#e5d5b7' },
  { key: 'cardiopulmonary', label: 'Heart & Lungs', color: '#f43f5e' },
  { key: 'hepatic_gi', label: 'Liver & GI', color: '#d97706' },
  { key: 'renal_urinary', label: 'Kidneys', color: '#c084fc' },
  { key: 'cns', label: 'Brain & Spine', color: '#facc15' },
  { key: 'vascular', label: 'Vessels', color: '#ef4444' },
];

export interface OrganEntry {
  nodeId: string;
  label: string;
  layer: AnatomyLayerKey;
  center: THREE.Vector3;
  focusDistance: number;
  meshes: THREE.Mesh[];
}

export interface BuiltSpeciesModel {
  root: THREE.Group;
  layers: Record<AnatomyLayerKey, THREE.Group>;
  skinMaterials: THREE.MeshPhysicalMaterial[];
  organs: OrganEntry[];
  heartGroup: THREE.Group | null;
  lungsGroup: THREE.Group | null;
  defaultCameraPos: THREE.Vector3;
  defaultTarget: THREE.Vector3;
  boundingRadius: number;
  dispose: () => void;
}

interface LoftStation {
  x: number; // cranial (+x) to caudal (-x)
  y: number; // dorsal (+y) to ventral (-y)
  ry: number; // half-height (vertical radius)
  rz: number; // half-width (lateral radius)
}

/**
 * Generates a smooth, closed organic lofted BufferGeometry along a sequence of elliptical
 * anatomical cross-sections. Produces real 3D organic silhouettes (unlike stacked primitives).
 */
function createLoftedBody(stations: LoftStation[], radialSegs = 28, axialSubdivs = 4): THREE.BufferGeometry {
  const n = stations.length;
  const xs = new THREE.CatmullRomCurve3(stations.map((s) => new THREE.Vector3(s.x, s.y, 0)));
  const rCurve = new THREE.CatmullRomCurve3(stations.map((s, i) => new THREE.Vector3(i / (n - 1), s.ry, s.rz)));

  const totalRings = (n - 1) * axialSubdivs + 1;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < totalRings; i++) {
    const t = i / (totalRings - 1);
    const p = xs.getPoint(t);
    const r = rCurve.getPoint(t);
    const ry = Math.max(0.002, r.y);
    const rz = Math.max(0.002, r.z);

    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const cy = Math.cos(theta) * ry;
      const cz = Math.sin(theta) * rz;
      // Slightly flatten ventral abdomen & gently round dorsal back for anatomical realism
      const bellyFlatten = cy < 0 ? cy * 0.88 : cy * 1.03;
      positions.push(p.x, p.y + bellyFlatten, cz);
      uvs.push(t, u);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < totalRings - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, c, b);
      indices.push(a, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

function makeTube(pts: Array<[number, number, number]>, radius: number, tubularSegs = 28, radialSegs = 10): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.TubeGeometry(curve, tubularSegs, radius, radialSegs, false);
}

function makeTaperedLimb(
  pts: Array<[number, number, number]>,
  rStart: number,
  rEnd: number,
  mat: THREE.Material
): THREE.Group {
  const grp = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const segs = 14;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const p0 = curve.getPoint(t0);
    const p1 = curve.getPoint(t1);
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    const r0 = THREE.MathUtils.lerp(rStart, rEnd, t0);
    const r1 = THREE.MathUtils.lerp(rStart, rEnd, t1);
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len * 1.15, 10), mat);
    cyl.position.copy(p0).addScaledVector(dir, 0.5);
    cyl.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    grp.add(cyl);
  }
  const paw = new THREE.Mesh(new THREE.SphereGeometry(rEnd * 1.45, 10, 8), mat);
  const end = curve.getPoint(1);
  paw.scale.set(1.5, 0.55, 1.05);
  paw.position.set(end.x + rEnd * 0.7, end.y, end.z);
  grp.add(paw);
  return grp;
}

function makeBeanKidney(scale: number, mat: THREE.Material): THREE.Mesh {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const a = t * Math.PI;
    const r = Math.sin(a) * scale * 0.58;
    const y = Math.cos(a) * scale * 0.92;
    pts.push(new THREE.Vector2(Math.max(0.002, r), y));
  }
  const g = new THREE.LatheGeometry(pts, 18);
  // Indent hilum slightly along +z
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const indent = Math.exp(-Math.pow(y / (scale * 0.45), 2)) * scale * 0.2;
    if (z > 0) pos.setZ(i, z * 0.65 - indent);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.rotation.z = Math.PI / 2;
  return m;
}

function tagOrgan(
  organs: OrganEntry[],
  nodeId: string,
  label: string,
  layer: AnatomyLayerKey,
  meshes: THREE.Mesh[],
  center: THREE.Vector3,
  focusDistance: number
) {
  meshes.forEach((m) => {
    m.userData.nodeId = nodeId;
    m.userData.organLabel = label;
    m.userData.layer = layer;
  });
  organs.push({ nodeId, label, layer, center, focusDistance, meshes });
}

interface SpeciesProportions {
  stations: LoftStation[];
  tailPts: Array<[number, number, number]>;
  tailRadius: number;
  ears: 'round' | 'small_folded' | 'long_rabbit' | 'floppy_dog' | 'none';
  limbs?: {
    frontX: number;
    frontZ: number;
    frontTopY: number;
    backX: number;
    backZ: number;
    backTopY: number;
    groundY: number;
    rTop: number;
    rBot: number;
  };
  organs: {
    brain: [number, number, number, number]; // x, y, z, scale
    heart: [number, number, number, number];
    lung: [number, number, number, number];
    liver: [number, number, number, number];
    stomach: [number, number, number, number];
    kidneyL: [number, number, number, number];
    kidneyR: [number, number, number, number];
    spleen: [number, number, number, number];
    bladder: [number, number, number, number];
    intestineCenter: [number, number, number];
    intestineScale: number;
    cecumBoost?: number;
  };
  spinePts: Array<[number, number, number]>;
  ribCount: number;
  ribStartX: number;
  ribEndX: number;
  ribWidthZ: number;
  ribDropY: number;
  cameraPos: [number, number, number];
  cameraTarget: [number, number, number];
  skinTint: string;
}

const SPECIES_SPECS: Record<Exclude<AnimalSpeciesKey, 'zebrafish'>, SpeciesProportions> = {
  mouse: {
    stations: [
      { x: 1.85, y: 0.14, ry: 0.04, rz: 0.04 }, // snout tip
      { x: 1.55, y: 0.22, ry: 0.18, rz: 0.18 }, // nose
      { x: 1.18, y: 0.28, ry: 0.34, rz: 0.32 }, // cranium
      { x: 0.85, y: 0.22, ry: 0.32, rz: 0.30 }, // neck
      { x: 0.45, y: 0.12, ry: 0.46, rz: 0.43 }, // thorax
      { x: -0.15, y: 0.08, ry: 0.56, rz: 0.52 }, // mid-abdomen
      { x: -0.78, y: 0.06, ry: 0.54, rz: 0.49 }, // pelvis/haunch
      { x: -1.18, y: 0.04, ry: 0.24, rz: 0.22 }, // rump
      { x: -1.32, y: 0.02, ry: 0.06, rz: 0.06 },
    ],
    tailPts: [
      [-1.25, 0.03, 0],
      [-1.85, -0.12, 0.05],
      [-2.5, -0.26, -0.04],
      [-3.1, -0.18, 0.08],
    ],
    tailRadius: 0.045,
    ears: 'round',
    limbs: {
      frontX: 0.56,
      frontZ: 0.28,
      frontTopY: -0.18,
      backX: -0.76,
      backZ: 0.34,
      backTopY: -0.16,
      groundY: -0.78,
      rTop: 0.1,
      rBot: 0.045,
    },
    organs: {
      brain: [1.18, 0.34, 0, 0.24],
      heart: [0.46, -0.06, 0.04, 0.18],
      lung: [0.36, 0.08, 0.17, 0.24],
      liver: [-0.02, -0.02, 0, 0.34],
      stomach: [-0.26, -0.14, 0.13, 0.18],
      kidneyL: [-0.52, 0.18, 0.2, 0.13],
      kidneyR: [-0.42, 0.18, -0.2, 0.13],
      spleen: [-0.62, 0.04, 0.28, 0.12],
      bladder: [-0.88, -0.22, 0, 0.11],
      intestineCenter: [-0.46, -0.2, -0.02],
      intestineScale: 0.26,
    },
    spinePts: [
      [1.08, 0.28, 0],
      [0.65, 0.34, 0],
      [0.1, 0.44, 0],
      [-0.52, 0.4, 0],
      [-1.08, 0.18, 0],
    ],
    ribCount: 8,
    ribStartX: 0.62,
    ribEndX: -0.04,
    ribWidthZ: 0.34,
    ribDropY: 0.44,
    cameraPos: [0.8, 0.85, 4.4],
    cameraTarget: [0.1, 0.0, 0],
    skinTint: '#d8e9f2',
  },
  rat: {
    stations: [
      { x: 2.25, y: 0.12, ry: 0.05, rz: 0.05 },
      { x: 1.85, y: 0.22, ry: 0.2, rz: 0.19 },
      { x: 1.4, y: 0.3, ry: 0.33, rz: 0.31 },
      { x: 0.96, y: 0.24, ry: 0.36, rz: 0.34 },
      { x: 0.48, y: 0.14, ry: 0.5, rz: 0.46 },
      { x: -0.22, y: 0.1, ry: 0.62, rz: 0.56 },
      { x: -0.98, y: 0.08, ry: 0.6, rz: 0.54 },
      { x: -1.45, y: 0.04, ry: 0.28, rz: 0.25 },
      { x: -1.62, y: 0.02, ry: 0.08, rz: 0.08 },
    ],
    tailPts: [
      [-1.55, 0.02, 0],
      [-2.25, -0.14, 0.06],
      [-2.95, -0.32, -0.05],
      [-3.55, -0.28, 0.06],
    ],
    tailRadius: 0.068,
    ears: 'round',
    limbs: {
      frontX: 0.62,
      frontZ: 0.32,
      frontTopY: -0.2,
      backX: -0.95,
      backZ: 0.38,
      backTopY: -0.18,
      groundY: -0.88,
      rTop: 0.125,
      rBot: 0.055,
    },
    organs: {
      brain: [1.4, 0.36, 0, 0.26],
      heart: [0.54, -0.06, 0.04, 0.21],
      lung: [0.42, 0.09, 0.2, 0.27],
      liver: [-0.04, 0.0, 0, 0.4],
      stomach: [-0.36, -0.14, 0.15, 0.22],
      kidneyL: [-0.66, 0.2, 0.24, 0.16],
      kidneyR: [-0.52, 0.2, -0.24, 0.16],
      spleen: [-0.74, 0.06, 0.32, 0.14],
      bladder: [-1.08, -0.24, 0, 0.12],
      intestineCenter: [-0.56, -0.22, -0.02],
      intestineScale: 0.32,
    },
    spinePts: [
      [1.26, 0.32, 0],
      [0.72, 0.39, 0],
      [0.12, 0.5, 0],
      [-0.64, 0.46, 0],
      [-1.35, 0.22, 0],
    ],
    ribCount: 9,
    ribStartX: 0.72,
    ribEndX: -0.06,
    ribWidthZ: 0.39,
    ribDropY: 0.5,
    cameraPos: [0.9, 0.9, 5.1],
    cameraTarget: [0.0, 0.0, 0],
    skinTint: '#d6e4ed',
  },
  guinea_pig: {
    stations: [
      { x: 1.62, y: 0.18, ry: 0.14, rz: 0.15 },
      { x: 1.38, y: 0.24, ry: 0.32, rz: 0.33 },
      { x: 1.05, y: 0.28, ry: 0.44, rz: 0.44 },
      { x: 0.72, y: 0.2, ry: 0.46, rz: 0.46 },
      { x: 0.22, y: 0.12, ry: 0.62, rz: 0.6 },
      { x: -0.38, y: 0.08, ry: 0.72, rz: 0.72 },
      { x: -1.02, y: 0.06, ry: 0.68, rz: 0.64 },
      { x: -1.42, y: 0.02, ry: 0.38, rz: 0.34 },
      { x: -1.55, y: 0.0, ry: 0.1, rz: 0.1 },
    ],
    tailPts: [
      [-1.48, 0.02, 0],
      [-1.58, 0.0, 0],
    ],
    tailRadius: 0.04,
    ears: 'small_folded',
    limbs: {
      frontX: 0.44,
      frontZ: 0.36,
      frontTopY: -0.34,
      backX: -0.96,
      backZ: 0.42,
      backTopY: -0.32,
      groundY: -0.84,
      rTop: 0.13,
      rBot: 0.06,
    },
    organs: {
      brain: [1.06, 0.38, 0, 0.28],
      heart: [0.36, -0.08, 0.04, 0.24],
      lung: [0.24, 0.1, 0.24, 0.31],
      liver: [-0.14, 0.06, 0, 0.44],
      stomach: [-0.46, -0.1, 0.18, 0.25],
      kidneyL: [-0.82, 0.24, 0.28, 0.17],
      kidneyR: [-0.66, 0.24, -0.28, 0.17],
      spleen: [-0.95, 0.08, 0.36, 0.15],
      bladder: [-1.18, -0.24, 0, 0.14],
      intestineCenter: [-0.64, -0.22, -0.04],
      intestineScale: 0.39,
      cecumBoost: 1.35,
    },
    spinePts: [
      [0.98, 0.36, 0],
      [0.48, 0.48, 0],
      [-0.14, 0.56, 0],
      [-0.78, 0.5, 0],
      [-1.34, 0.2, 0],
    ],
    ribCount: 9,
    ribStartX: 0.54,
    ribEndX: -0.18,
    ribWidthZ: 0.49,
    ribDropY: 0.58,
    cameraPos: [0.7, 0.9, 4.4],
    cameraTarget: [0.0, 0.0, 0],
    skinTint: '#e2ecf0',
  },
  rabbit: {
    stations: [
      { x: 1.88, y: 0.44, ry: 0.08, rz: 0.09 },
      { x: 1.56, y: 0.5, ry: 0.24, rz: 0.22 },
      { x: 1.18, y: 0.56, ry: 0.38, rz: 0.34 },
      { x: 0.8, y: 0.36, ry: 0.36, rz: 0.34 },
      { x: 0.38, y: 0.18, ry: 0.54, rz: 0.48 },
      { x: -0.28, y: 0.16, ry: 0.72, rz: 0.62 },
      { x: -0.98, y: 0.12, ry: 0.76, rz: 0.66 },
      { x: -1.48, y: 0.04, ry: 0.4, rz: 0.36 },
      { x: -1.62, y: 0.0, ry: 0.12, rz: 0.12 },
    ],
    tailPts: [
      [-1.56, 0.08, 0],
      [-1.78, 0.14, 0],
    ],
    tailRadius: 0.14,
    ears: 'long_rabbit',
    limbs: {
      frontX: 0.48,
      frontZ: 0.32,
      frontTopY: -0.24,
      backX: -0.98,
      backZ: 0.44,
      backTopY: -0.2,
      groundY: -1.04,
      rTop: 0.16,
      rBot: 0.065,
    },
    organs: {
      brain: [1.18, 0.62, 0, 0.27],
      heart: [0.4, -0.06, 0.04, 0.24],
      lung: [0.28, 0.12, 0.22, 0.3],
      liver: [-0.14, 0.08, 0, 0.42],
      stomach: [-0.46, -0.1, 0.16, 0.26],
      kidneyL: [-0.84, 0.28, 0.26, 0.18],
      kidneyR: [-0.68, 0.28, -0.26, 0.18],
      spleen: [-0.94, 0.1, 0.34, 0.14],
      bladder: [-1.18, -0.28, 0, 0.15],
      intestineCenter: [-0.64, -0.22, -0.02],
      intestineScale: 0.38,
      cecumBoost: 1.4,
    },
    spinePts: [
      [1.08, 0.56, 0],
      [0.64, 0.44, 0],
      [0.08, 0.54, 0],
      [-0.64, 0.62, 0],
      [-1.34, 0.28, 0],
    ],
    ribCount: 10,
    ribStartX: 0.58,
    ribEndX: -0.16,
    ribWidthZ: 0.43,
    ribDropY: 0.56,
    cameraPos: [0.9, 1.0, 5.2],
    cameraTarget: [0.0, 0.15, 0],
    skinTint: '#dde8f0',
  },
  dog: {
    stations: [
      { x: 2.38, y: 0.96, ry: 0.12, rz: 0.11 }, // canine nose
      { x: 1.98, y: 0.98, ry: 0.22, rz: 0.2 }, // muzzle
      { x: 1.62, y: 1.08, ry: 0.36, rz: 0.33 }, // skull
      { x: 1.24, y: 0.82, ry: 0.38, rz: 0.34 }, // neck
      { x: 0.78, y: 0.42, ry: 0.56, rz: 0.48 }, // chest
      { x: 0.18, y: 0.22, ry: 0.66, rz: 0.54 }, // deep ribcage
      { x: -0.52, y: 0.26, ry: 0.5, rz: 0.44 }, // tucked waist
      { x: -1.16, y: 0.24, ry: 0.52, rz: 0.46 }, // hindquarters
      { x: -1.58, y: 0.18, ry: 0.24, rz: 0.22 },
      { x: -1.72, y: 0.16, ry: 0.08, rz: 0.08 },
    ],
    tailPts: [
      [-1.62, 0.24, 0],
      [-2.04, 0.56, 0],
      [-2.28, 1.0, 0],
    ],
    tailRadius: 0.095,
    ears: 'floppy_dog',
    limbs: {
      frontX: 0.68,
      frontZ: 0.32,
      frontTopY: -0.1,
      backX: -1.12,
      backZ: 0.34,
      backTopY: -0.02,
      groundY: -1.24,
      rTop: 0.16,
      rBot: 0.075,
    },
    organs: {
      brain: [1.58, 1.16, 0, 0.28],
      heart: [0.54, -0.04, 0.05, 0.28],
      lung: [0.34, 0.18, 0.24, 0.36],
      liver: [-0.08, 0.12, 0, 0.42],
      stomach: [-0.36, -0.04, 0.16, 0.24],
      kidneyL: [-0.74, 0.34, 0.22, 0.17],
      kidneyR: [-0.6, 0.34, -0.22, 0.17],
      spleen: [-0.78, 0.12, 0.28, 0.16],
      bladder: [-1.18, -0.08, 0, 0.15],
      intestineCenter: [-0.58, -0.08, -0.02],
      intestineScale: 0.31,
    },
    spinePts: [
      [1.42, 1.04, 0],
      [1.04, 0.72, 0],
      [0.44, 0.58, 0],
      [-0.36, 0.56, 0],
      [-1.12, 0.56, 0],
      [-1.56, 0.32, 0],
    ],
    ribCount: 11,
    ribStartX: 0.76,
    ribEndX: -0.12,
    ribWidthZ: 0.44,
    ribDropY: 0.62,
    cameraPos: [1.2, 1.0, 5.9],
    cameraTarget: [0.1, 0.2, 0],
    skinTint: '#d8e6ef',
  },
};

function buildZebrafish(tex: TissueTextureSet): BuiltSpeciesModel {
  const root = new THREE.Group();
  const layers: Record<AnatomyLayerKey, THREE.Group> = {
    skin: new THREE.Group(),
    skeleton: new THREE.Group(),
    cardiopulmonary: new THREE.Group(),
    hepatic_gi: new THREE.Group(),
    renal_urinary: new THREE.Group(),
    cns: new THREE.Group(),
    vascular: new THREE.Group(),
  };
  Object.values(layers).forEach((g) => root.add(g));
  const skinMaterials: THREE.MeshPhysicalMaterial[] = [];
  const organs: OrganEntry[] = [];

  // Fusiform laterally-compressed body
  const stations: LoftStation[] = [
    { x: 2.15, y: 0.0, ry: 0.05, rz: 0.04 },
    { x: 1.72, y: 0.02, ry: 0.26, rz: 0.18 },
    { x: 1.2, y: 0.04, ry: 0.46, rz: 0.28 },
    { x: 0.5, y: 0.02, ry: 0.58, rz: 0.32 },
    { x: -0.35, y: 0.0, ry: 0.52, rz: 0.26 },
    { x: -1.15, y: 0.0, ry: 0.32, rz: 0.16 },
    { x: -1.78, y: 0.0, ry: 0.18, rz: 0.08 },
    { x: -1.98, y: 0.0, ry: 0.12, rz: 0.04 },
  ];

  const skinMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#7dd3fc'),
    transparent: true,
    opacity: 0.28,
    roughness: 0.18,
    metalness: 0.05,
    transmission: 0.35,
    clearcoat: 0.8,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  skinMaterials.push(skinMat);
  const bodyMesh = new THREE.Mesh(createLoftedBody(stations, 30, 5), skinMat);
  layers.skin.add(bodyMesh);

  // Subtle horizontal stripes along outer skin
  const stripeMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#0284c7'),
    transparent: true,
    opacity: 0.22,
    roughness: 0.3,
    depthWrite: false,
  });
  skinMaterials.push(stripeMat);
  for (const sy of [0.16, 0.0, -0.16]) {
    const s = new THREE.Mesh(
      makeTube(
        [
          [1.3, sy * 0.7, 0.29],
          [0.4, sy, 0.33],
          [-0.6, sy * 0.85, 0.24],
          [-1.6, sy * 0.4, 0.1],
        ],
        0.022
      ),
      stripeMat
    );
    const sMirror = s.clone();
    sMirror.scale.z = -1;
    layers.skin.add(s, sMirror);
  }

  // Fins (caudal, dorsal, anal, pectoral)
  const finMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#bae6fd'),
    transparent: true,
    opacity: 0.34,
    roughness: 0.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  skinMaterials.push(finMat);

  const caudalShape = new THREE.Shape();
  caudalShape.moveTo(0, 0.14);
  caudalShape.quadraticCurveTo(-0.55, 0.48, -0.95, 0.62);
  caudalShape.quadraticCurveTo(-0.58, 0.0, -0.95, -0.62);
  caudalShape.quadraticCurveTo(-0.55, -0.48, 0, -0.14);
  caudalShape.closePath();
  const caudal = new THREE.Mesh(new THREE.ExtrudeGeometry(caudalShape, { depth: 0.02, bevelEnabled: false }), finMat);
  caudal.position.set(-1.82, 0, -0.01);
  layers.skin.add(caudal);

  const dorsalShape = new THREE.Shape();
  dorsalShape.moveTo(0.25, 0);
  dorsalShape.quadraticCurveTo(-0.05, 0.46, -0.62, 0.38);
  dorsalShape.lineTo(-0.55, -0.05);
  dorsalShape.closePath();
  const dorsal = new THREE.Mesh(new THREE.ExtrudeGeometry(dorsalShape, { depth: 0.018, bevelEnabled: false }), finMat);
  dorsal.position.set(0.0, 0.5, -0.009);
  layers.skin.add(dorsal);

  const analShape = new THREE.Shape();
  analShape.moveTo(0.2, 0);
  analShape.lineTo(-0.68, -0.26);
  analShape.quadraticCurveTo(-0.2, -0.34, 0.25, -0.08);
  analShape.closePath();
  const anal = new THREE.Mesh(new THREE.ExtrudeGeometry(analShape, { depth: 0.018, bevelEnabled: false }), finMat);
  anal.position.set(-0.45, -0.42, -0.009);
  layers.skin.add(anal);

  // Eyes
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.08, metalness: 0.4 });
  const irisMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.3, emissive: '#78350f', emissiveIntensity: 0.25 });
  for (const sz of [1, -1]) {
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.115, 16, 12), irisMat);
    iris.position.set(1.56, 0.1, sz * 0.21);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 12), eyeMat);
    pupil.position.set(1.59, 0.1, sz * 0.26);
    layers.skin.add(iris, pupil);
  }

  // Skeleton (vertebral column + neural/hemal spines)
  const boneMat = new THREE.MeshStandardMaterial({
    color: '#e6d8be',
    map: tex.boneColor,
    bumpMap: tex.boneBump,
    bumpScale: 0.015,
    roughness: 0.65,
  });
  const spineMesh = new THREE.Mesh(
    makeTube(
      [
        [1.35, 0.14, 0],
        [0.5, 0.18, 0],
        [-0.5, 0.1, 0],
        [-1.8, 0.02, 0],
      ],
      0.036
    ),
    boneMat
  );
  layers.skeleton.add(spineMesh);
  for (let i = 0; i < 18; i++) {
    const x = 1.0 - i * 0.155;
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.014, 0.42 - Math.abs(x + 0.3) * 0.12, 6), boneMat);
    rib.position.set(x, 0.26, 0);
    rib.rotation.z = 0.22;
    layers.skeleton.add(rib);
    if (x < 0.7 && x > -1.3) {
      const hRib = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.34, 6), boneMat);
      hRib.position.set(x, -0.06, 0);
      hRib.rotation.z = -0.2;
      layers.skeleton.add(hRib);
    }
  }
  tagOrgan(organs, 'muscle', 'Myotome / Spine', 'skeleton', [spineMesh], new THREE.Vector3(-0.3, 0.12, 0), 2.4);

  // CNS (Brain + Spinal cord)
  const cnsMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    bumpMap: tex.organBump,
    bumpScale: 0.018,
    roughness: 0.35,
    emissive: '#713f12',
    emissiveIntensity: 0.22,
  });
  const brainL = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), cnsMat);
  brainL.scale.set(1.5, 0.82, 0.72);
  brainL.position.set(1.38, 0.24, 0.05);
  const brainR = brainL.clone();
  brainR.position.z = -0.05;
  const cord = new THREE.Mesh(
    makeTube(
      [
        [1.25, 0.22, 0],
        [0.4, 0.25, 0],
        [-0.8, 0.14, 0],
        [-1.7, 0.05, 0],
      ],
      0.02
    ),
    cnsMat
  );
  layers.cns.add(brainL, brainR, cord);
  tagOrgan(organs, 'brain', 'Brain (Optic Tectum)', 'cns', [brainL, brainR], new THREE.Vector3(1.38, 0.24, 0), 2.0);

  // Heart & Swim Bladder / Gills
  const heartGroup = new THREE.Group();
  const heartMat = new THREE.MeshStandardMaterial({
    color: '#e11d48',
    bumpMap: tex.organBump,
    bumpScale: 0.02,
    roughness: 0.28,
    emissive: '#881337',
    emissiveIntensity: 0.22,
  });
  const heartMesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 16), heartMat);
  heartMesh.scale.set(1.15, 0.95, 0.85);
  heartGroup.position.set(0.95, -0.22, 0);
  heartGroup.add(heartMesh);
  layers.cardiopulmonary.add(heartGroup);
  tagOrgan(organs, 'heart', 'Heart (2-Chamber)', 'cardiopulmonary', [heartMesh], new THREE.Vector3(0.95, -0.22, 0), 1.9);

  const lungsGroup = new THREE.Group();
  const gillMat = new THREE.MeshStandardMaterial({ color: '#fb7185', roughness: 0.35, bumpMap: tex.organBump, bumpScale: 0.02 });
  const swimMat = new THREE.MeshPhysicalMaterial({ color: '#e0f2fe', roughness: 0.18, transmission: 0.45, opacity: 0.72, transparent: true });
  const gillL = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 10, 20, Math.PI), gillMat);
  gillL.position.set(1.12, -0.05, 0.16);
  gillL.rotation.set(0, Math.PI / 2, -Math.PI * 0.4);
  const gillR = gillL.clone();
  gillR.position.z = -0.16;
  const swim = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14), swimMat);
  swim.scale.set(2.3, 0.56, 0.65);
  swim.position.set(0.15, 0.08, 0);
  lungsGroup.add(gillL, gillR, swim);
  layers.cardiopulmonary.add(lungsGroup);
  tagOrgan(organs, 'lung', 'Gills / Swim Bladder', 'cardiopulmonary', [gillL, gillR, swim], new THREE.Vector3(0.75, 0.02, 0), 2.2);

  // Liver & Intestine
  const liverMat = new THREE.MeshStandardMaterial({ color: '#9a3412', bumpMap: tex.organBump, bumpScale: 0.025, roughness: 0.32 });
  const liver = new THREE.Mesh(new THREE.SphereGeometry(0.19, 20, 14), liverMat);
  liver.scale.set(1.45, 0.72, 0.8);
  liver.position.set(0.55, -0.22, 0.05);
  const giMat = new THREE.MeshStandardMaterial({ color: '#d97706', roughness: 0.42 });
  const gut = new THREE.Mesh(
    makeTube(
      [
        [0.45, -0.28, 0],
        [0.05, -0.34, 0.08],
        [-0.35, -0.3, -0.06],
        [-0.78, -0.3, 0],
      ],
      0.065
    ),
    giMat
  );
  layers.hepatic_gi.add(liver, gut);
  tagOrgan(organs, 'liver', 'Liver', 'hepatic_gi', [liver], new THREE.Vector3(0.55, -0.22, 0.05), 2.0);
  tagOrgan(organs, 'colon', 'Intestine', 'hepatic_gi', [gut], new THREE.Vector3(-0.18, -0.3, 0), 2.2);

  // Kidney
  const kidMat = new THREE.MeshStandardMaterial({ color: '#9333ea', bumpMap: tex.organBump, bumpScale: 0.018, roughness: 0.38 });
  const kidney = new THREE.Mesh(
    makeTube(
      [
        [0.65, 0.12, 0],
        [0.0, 0.14, 0],
        [-0.65, 0.08, 0],
      ],
      0.048
    ),
    kidMat
  );
  layers.renal_urinary.add(kidney);
  tagOrgan(organs, 'kidney', 'Pronephros / Kidney', 'renal_urinary', [kidney], new THREE.Vector3(0.0, 0.12, 0), 2.2);

  // Dorsal Aorta
  const aortaMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.28, emissive: '#7f1d1d', emissiveIntensity: 0.25 });
  const aorta = new THREE.Mesh(
    makeTube(
      [
        [1.08, -0.14, 0.03],
        [0.7, 0.06, 0.03],
        [-0.3, 0.04, 0.03],
        [-1.5, 0.0, 0.02],
      ],
      0.022
    ),
    aortaMat
  );
  layers.vascular.add(aorta);
  tagOrgan(organs, 'aorta', 'Dorsal Aorta', 'vascular', [aorta], new THREE.Vector3(0.1, 0.04, 0.03), 2.2);

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose());
      }
    });
  };

  return {
    root,
    layers,
    skinMaterials,
    organs,
    heartGroup,
    lungsGroup,
    defaultCameraPos: new THREE.Vector3(0.4, 0.65, 4.5),
    defaultTarget: new THREE.Vector3(0.0, 0.0, 0),
    boundingRadius: 2.3,
    dispose,
  };
}

export function buildSpeciesAnatomy3D(species: AnimalSpeciesKey, tex: TissueTextureSet): BuiltSpeciesModel {
  if (species === 'zebrafish') {
    return buildZebrafish(tex);
  }

  const spec = SPECIES_SPECS[species];
  const root = new THREE.Group();
  const layers: Record<AnatomyLayerKey, THREE.Group> = {
    skin: new THREE.Group(),
    skeleton: new THREE.Group(),
    cardiopulmonary: new THREE.Group(),
    hepatic_gi: new THREE.Group(),
    renal_urinary: new THREE.Group(),
    cns: new THREE.Group(),
    vascular: new THREE.Group(),
  };
  Object.values(layers).forEach((g) => root.add(g));
  const skinMaterials: THREE.MeshPhysicalMaterial[] = [];
  const organs: OrganEntry[] = [];

  // 1. Translucent outer anatomical shell (Fresnel glass aesthetic)
  const skinMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(spec.skinTint),
    transparent: true,
    opacity: 0.22,
    roughness: 0.26,
    metalness: 0.04,
    clearcoat: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  skinMaterials.push(skinMat);
  const bodyShell = new THREE.Mesh(createLoftedBody(spec.stations, 30, 5), skinMat);
  layers.skin.add(bodyShell);

  // Tail
  const tailGeo = makeTube(spec.tailPts, spec.tailRadius, 24, 10);
  const tailMesh = new THREE.Mesh(tailGeo, skinMat);
  layers.skin.add(tailMesh);

  // Limbs
  if (spec.limbs) {
    const l = spec.limbs;
    for (const sz of [1, -1]) {
      const fLeg = makeTaperedLimb(
        [
          [l.frontX, l.frontTopY, sz * l.frontZ],
          [l.frontX + 0.06, (l.frontTopY + l.groundY) * 0.52, sz * l.frontZ * 0.96],
          [l.frontX + 0.14, l.groundY, sz * l.frontZ * 0.92],
        ],
        l.rTop,
        l.rBot,
        skinMat
      );
      const bLeg = makeTaperedLimb(
        [
          [l.backX, l.backTopY, sz * l.backZ],
          [l.backX - 0.14, (l.backTopY + l.groundY) * 0.48, sz * l.backZ * 1.02],
          [l.backX + 0.1, l.groundY, sz * l.backZ * 0.94],
        ],
        l.rTop * 1.32,
        l.rBot * 1.05,
        skinMat
      );
      layers.skin.add(fLeg, bLeg);
    }
  }

  // Ears
  const headPos = spec.organs.brain;
  for (const sz of [1, -1]) {
    if (spec.ears === 'round') {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.035, 18), skinMat);
      ear.position.set(headPos[0] - 0.18, headPos[1] + 0.24, sz * 0.24);
      ear.rotation.set(sz * 0.45, 0.3, Math.PI * 0.42);
      layers.skin.add(ear);
    } else if (spec.ears === 'small_folded') {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), skinMat);
      ear.scale.set(0.9, 0.32, 0.72);
      ear.position.set(headPos[0] - 0.18, headPos[1] + 0.22, sz * 0.34);
      ear.rotation.x = sz * 0.55;
      layers.skin.add(ear);
    } else if (spec.ears === 'long_rabbit') {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), skinMat);
      ear.scale.set(0.55, 2.7, 0.28);
      ear.position.set(headPos[0] - 0.26, headPos[1] + 0.62, sz * 0.18);
      ear.rotation.z = 0.28;
      ear.rotation.x = sz * 0.18;
      layers.skin.add(ear);
    } else if (spec.ears === 'floppy_dog') {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), skinMat);
      ear.scale.set(0.65, 1.45, 0.22);
      ear.position.set(headPos[0] - 0.18, headPos[1] - 0.08, sz * 0.38);
      ear.rotation.z = -0.18;
      layers.skin.add(ear);
    }
  }

  // Eyes (gives immediate anatomical orientation)
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.1, metalness: 0.35 });
  for (const sz of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 10), eyeMat);
    eye.position.set(headPos[0] + 0.24, headPos[1] + 0.02, sz * (spec.ears === 'floppy_dog' ? 0.24 : 0.2));
    layers.skin.add(eye);
  }

  // 2. Skeleton Layer (Spine, Cranium, Ribcage, Pelvis)
  const boneMat = new THREE.MeshStandardMaterial({
    color: '#e6d8be',
    map: tex.boneColor,
    bumpMap: tex.boneBump,
    bumpScale: 0.02,
    roughness: 0.68,
  });
  const spineCurve = new THREE.CatmullRomCurve3(spec.spinePts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const spineTube = new THREE.Mesh(new THREE.TubeGeometry(spineCurve, 32, 0.042, 8, false), boneMat);
  layers.skeleton.add(spineTube);

  // Vertebral discs
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const p = spineCurve.getPoint(t);
    const tan = spineCurve.getTangent(t);
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.045, 8), boneMat);
    v.position.copy(p);
    v.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tan);
    layers.skeleton.add(v);
  }

  // Curved Ribcage embracing lungs & heart
  for (let i = 0; i < spec.ribCount; i++) {
    const f = i / Math.max(1, spec.ribCount - 1);
    const rx = THREE.MathUtils.lerp(spec.ribStartX, spec.ribEndX, f);
    const topP = spineCurve.getPoint(THREE.MathUtils.clamp(0.28 + f * 0.24, 0, 1));
    const widthFactor = 0.68 + Math.sin(f * Math.PI) * 0.36;
    const rz = spec.ribWidthZ * widthFactor;
    const dy = spec.ribDropY * (0.82 + Math.sin(f * Math.PI) * 0.22);
    for (const sz of [1, -1]) {
      const rib = new THREE.Mesh(
        makeTube(
          [
            [rx, topP.y - 0.02, 0],
            [rx - 0.04, topP.y - dy * 0.25, sz * rz * 0.92],
            [rx - 0.06, topP.y - dy * 0.68, sz * rz * 0.95],
            [rx + 0.02, topP.y - dy, sz * rz * 0.28],
          ],
          0.017,
          16,
          6
        ),
        boneMat
      );
      layers.skeleton.add(rib);
    }
  }

  // Pelvic girdle
  const pelvis = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.032, 8, 20), boneMat);
  pelvis.position.set(spec.organs.bladder[0] + 0.06, spec.organs.bladder[1] + 0.16, 0);
  pelvis.rotation.y = Math.PI / 2;
  pelvis.scale.set(1.25, 0.95, 1);
  layers.skeleton.add(pelvis);

  // Subtle cranial wireframe shell so brain remains clearly visible
  const craniumMat = new THREE.MeshStandardMaterial({
    color: '#e5d5b7',
    transparent: true,
    opacity: 0.28,
    roughness: 0.55,
    depthWrite: false,
  });
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(headPos[3] * 1.18, 20, 16), craniumMat);
  cranium.scale.set(1.28, 0.95, 0.92);
  cranium.position.set(headPos[0], headPos[1], headPos[2]);
  layers.skeleton.add(cranium);

  if (spec.limbs) {
    const l = spec.limbs;
    const boneRef = new THREE.Mesh(
      makeTube(
        [
          [l.backX, l.backTopY, l.backZ * 0.95],
          [l.backX - 0.08, (l.backTopY + l.groundY) * 0.5, l.backZ * 0.94],
        ],
        0.042
      ),
      boneMat
    );
    layers.skeleton.add(boneRef);
    tagOrgan(
      organs,
      'bonemarrow',
      'Bone Marrow (Femur)',
      'skeleton',
      [boneRef],
      new THREE.Vector3(l.backX - 0.05, (l.backTopY + l.groundY) * 0.4, l.backZ * 0.95),
      2.3
    );
  }

  // 3. CNS Layer (Brain hemispheres + cerebellum + spinal cord)
  const cnsMat = new THREE.MeshStandardMaterial({
    color: '#facc15',
    bumpMap: tex.organBump,
    bumpScale: 0.032,
    roughness: 0.36,
    emissive: '#854d0e',
    emissiveIntensity: 0.2,
  });
  const bScale = headPos[3];
  const hemiL = new THREE.Mesh(new THREE.SphereGeometry(bScale, 20, 16), cnsMat);
  hemiL.scale.set(1.22, 0.78, 0.58);
  hemiL.position.set(headPos[0], headPos[1], headPos[2] + bScale * 0.36);
  const hemiR = hemiL.clone();
  hemiR.position.z = headPos[2] - bScale * 0.36;
  const cerebellum = new THREE.Mesh(new THREE.SphereGeometry(bScale * 0.52, 16, 12), cnsMat);
  cerebellum.scale.set(0.85, 0.72, 1.18);
  cerebellum.position.set(headPos[0] - bScale * 0.95, headPos[1] - bScale * 0.14, 0);
  const spinalCord = new THREE.Mesh(new THREE.TubeGeometry(spineCurve, 28, 0.022, 8, false), cnsMat);
  layers.cns.add(hemiL, hemiR, cerebellum, spinalCord);
  tagOrgan(organs, 'brain', 'Brain', 'cns', [hemiL, hemiR, cerebellum], new THREE.Vector3(headPos[0], headPos[1], 0), 2.1);

  // 4. Cardiopulmonary Layer (Beating Heart + Bilateral Lungs)
  const heartGroup = new THREE.Group();
  const h = spec.organs.heart;
  const heartMat = new THREE.MeshStandardMaterial({
    color: '#e11d48',
    bumpMap: tex.organBump,
    bumpScale: 0.028,
    roughness: 0.26,
    metalness: 0.04,
    emissive: '#881337',
    emissiveIntensity: 0.25,
  });
  const heartMesh = new THREE.Mesh(new THREE.SphereGeometry(h[3], 22, 18), heartMat);
  heartMesh.scale.set(1.18, 0.96, 0.88);
  heartMesh.rotation.z = -0.35;
  heartGroup.position.set(h[0], h[1], h[2]);
  heartGroup.add(heartMesh);
  layers.cardiopulmonary.add(heartGroup);
  tagOrgan(organs, 'heart', 'Heart', 'cardiopulmonary', [heartMesh], new THREE.Vector3(h[0], h[1], h[2]), 1.9);

  const lungsGroup = new THREE.Group();
  const lu = spec.organs.lung;
  const lungMat = new THREE.MeshStandardMaterial({
    color: '#fb7185',
    bumpMap: tex.organBump,
    bumpScale: 0.036,
    roughness: 0.44,
    transparent: true,
    opacity: 0.86,
  });
  const lungL = new THREE.Mesh(new THREE.SphereGeometry(lu[3], 22, 18), lungMat);
  lungL.scale.set(1.32, 0.88, 0.68);
  lungL.position.set(lu[0], lu[1], lu[2]);
  const lungR = lungL.clone();
  lungR.position.z = -lu[2];
  lungsGroup.add(lungL, lungR);
  layers.cardiopulmonary.add(lungsGroup);
  tagOrgan(organs, 'lung', 'Lungs', 'cardiopulmonary', [lungL, lungR], new THREE.Vector3(lu[0], lu[1], 0), 2.3);

  // 5. Hepatic & GI Layer (Multi-lobed Liver, Stomach, Coiled Intestine/Cecum, Spleen)
  const lv = spec.organs.liver;
  const liverMat = new THREE.MeshStandardMaterial({
    color: '#991b1b',
    bumpMap: tex.organBump,
    bumpScale: 0.024,
    roughness: 0.28,
    emissive: '#450a0a',
    emissiveIntensity: 0.16,
  });
  const liverL = new THREE.Mesh(new THREE.SphereGeometry(lv[3] * 0.72, 22, 16), liverMat);
  liverL.scale.set(0.75, 0.92, 1.15);
  liverL.position.set(lv[0], lv[1], lv[2] + lv[3] * 0.25);
  const liverR = new THREE.Mesh(new THREE.SphereGeometry(lv[3] * 0.66, 22, 16), liverMat);
  liverR.scale.set(0.72, 0.85, 1.05);
  liverR.position.set(lv[0] + 0.06, lv[1] + 0.04, lv[2] - lv[3] * 0.34);
  layers.hepatic_gi.add(liverL, liverR);
  tagOrgan(organs, 'liver', 'Liver', 'hepatic_gi', [liverL, liverR], new THREE.Vector3(lv[0], lv[1], 0), 2.3);

  const st = spec.organs.stomach;
  const stomachMat = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    bumpMap: tex.organBump,
    bumpScale: 0.02,
    roughness: 0.38,
  });
  const stomachMesh = new THREE.Mesh(new THREE.SphereGeometry(st[3], 20, 16), stomachMat);
  stomachMesh.scale.set(1.32, 0.86, 0.92);
  stomachMesh.rotation.z = 0.28;
  stomachMesh.position.set(st[0], st[1], st[2]);
  layers.hepatic_gi.add(stomachMesh);
  tagOrgan(organs, 'stomach', 'Stomach', 'hepatic_gi', [stomachMesh], new THREE.Vector3(st[0], st[1], st[2]), 2.0);

  // Coiled tubular intestine / cecum
  const ic = spec.organs.intestineCenter;
  const is = spec.organs.intestineScale;
  const boost = spec.organs.cecumBoost ?? 1.0;
  const gutPts: Array<[number, number, number]> = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const ang = t * Math.PI * 5.2;
    const rx = (t - 0.5) * is * 1.9 * boost;
    const ry = Math.sin(ang) * is * 0.52;
    const rz = Math.cos(ang) * is * 0.72 * boost;
    gutPts.push([ic[0] + rx, ic[1] + ry, ic[2] + rz]);
  }
  const gutMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    bumpMap: tex.organBump,
    bumpScale: 0.018,
    roughness: 0.42,
  });
  const intestineMesh = new THREE.Mesh(makeTube(gutPts, is * 0.165, 64, 10), gutMat);
  layers.hepatic_gi.add(intestineMesh);
  tagOrgan(
    organs,
    'colon',
    spec.organs.cecumBoost ? 'Cecum / Intestine' : 'Intestine',
    'hepatic_gi',
    [intestineMesh],
    new THREE.Vector3(ic[0], ic[1], ic[2]),
    2.4
  );

  // Spleen
  const sp = spec.organs.spleen;
  const spleenMat = new THREE.MeshStandardMaterial({ color: '#7e22ce', roughness: 0.34, bumpMap: tex.organBump, bumpScale: 0.016 });
  const spleenMesh = new THREE.Mesh(new THREE.SphereGeometry(sp[3], 16, 12), spleenMat);
  spleenMesh.scale.set(1.75, 0.42, 0.35);
  spleenMesh.rotation.z = 0.22;
  spleenMesh.position.set(sp[0], sp[1], sp[2]);
  layers.hepatic_gi.add(spleenMesh);
  tagOrgan(organs, 'spleen', 'Spleen', 'hepatic_gi', [spleenMesh], new THREE.Vector3(sp[0], sp[1], sp[2]), 1.9);

  // 6. Renal & Urinary Layer (Left & Right Bean Kidneys + Bladder)
  const kMat = new THREE.MeshStandardMaterial({
    color: '#a855f7',
    bumpMap: tex.organBump,
    bumpScale: 0.022,
    roughness: 0.32,
    emissive: '#581c87',
    emissiveIntensity: 0.16,
  });
  const kl = spec.organs.kidneyL;
  const kr = spec.organs.kidneyR;
  const kidL = makeBeanKidney(kl[3], kMat);
  kidL.position.set(kl[0], kl[1], kl[2]);
  const kidR = makeBeanKidney(kr[3], kMat);
  kidR.position.set(kr[0], kr[1], kr[2]);
  layers.renal_urinary.add(kidL, kidR);
  tagOrgan(organs, 'kidney', 'Kidneys', 'renal_urinary', [kidL, kidR], new THREE.Vector3((kl[0] + kr[0]) * 0.5, kl[1], 0), 2.1);

  const bl = spec.organs.bladder;
  const blMat = new THREE.MeshStandardMaterial({ color: '#fbbf24', roughness: 0.32, transparent: true, opacity: 0.85 });
  const bladder = new THREE.Mesh(new THREE.SphereGeometry(bl[3], 16, 12), blMat);
  bladder.scale.set(1.15, 0.9, 0.95);
  bladder.position.set(bl[0], bl[1], bl[2]);
  layers.renal_urinary.add(bladder);
  tagOrgan(organs, 'bladder', 'Bladder', 'renal_urinary', [bladder], new THREE.Vector3(bl[0], bl[1], bl[2]), 1.9);

  // 7. Vascular Layer (Dorsal Aorta & Inferior Vena Cava)
  const aortaMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    roughness: 0.25,
    emissive: '#991b1b',
    emissiveIntensity: 0.28,
  });
  const cavaMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    roughness: 0.28,
    emissive: '#0c4a6e',
    emissiveIntensity: 0.22,
  });
  const aortaPts: Array<[number, number, number]> = [
    [headPos[0] - 0.12, headPos[1] - 0.08, 0.06],
    [h[0] + 0.1, h[1] + 0.24, 0.04],
    [lv[0], lv[1] + 0.28, 0.04],
    [kl[0], kl[1] + 0.08, 0.04],
    [bl[0], bl[1] + 0.24, 0.04],
  ];
  const cavaPts: Array<[number, number, number]> = aortaPts.map(([x, y, z]) => [x, y - 0.04, -z - 0.02]);
  const aorta = new THREE.Mesh(makeTube(aortaPts, 0.026, 32, 8), aortaMat);
  const cava = new THREE.Mesh(makeTube(cavaPts, 0.028, 32, 8), cavaMat);
  layers.vascular.add(aorta, cava);
  tagOrgan(organs, 'aorta', 'Aorta / Vena Cava', 'vascular', [aorta, cava], new THREE.Vector3(h[0] + 0.05, h[1] + 0.22, 0), 2.3);

  const dispose = () => {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose());
      }
    });
  };

  return {
    root,
    layers,
    skinMaterials,
    organs,
    heartGroup,
    lungsGroup,
    defaultCameraPos: new THREE.Vector3(...spec.cameraPos),
    defaultTarget: new THREE.Vector3(...spec.cameraTarget),
    boundingRadius: 2.5,
    dispose,
  };
}
