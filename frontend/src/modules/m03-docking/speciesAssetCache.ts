import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
import { HUMAN_ATLAS_NODES } from './humanAtlasData';

export interface CachedSpeciesAsset {
  scene: THREE.Group;
  triangleCount: number;
  namedOrganMeshes: number;
  detectedOrganIds: string[];
}

export interface CameraKeyframe {
  id: string;
  label: string;
  camPos: [number, number, number];
  target: [number, number, number];
  opacityPct: number;
  slicePct: number;
  organId: string;
  timestamp: string;
}

const NODE_PATTERNS: Array<{ match: RegExp; nodeId: string }> = [
  { match: /brain|cerebr|cortex|cerebell|optic_tect/i, nodeId: 'brain' },
  { match: /heart|ventric|atrium|cardiac|myocard/i, nodeId: 'heart' },
  { match: /lung|pulmon|trachea|gill|swim_bl/i, nodeId: 'lung' },
  { match: /liver|hepat/i, nodeId: 'liver' },
  { match: /kidney|renal|proneph/i, nodeId: 'kidney' },
  { match: /stomach|gastr/i, nodeId: 'stomach' },
  { match: /colon|intestin|cecum|ileum|bowel|gut/i, nodeId: 'colon' },
  { match: /spleen|splen/i, nodeId: 'spleen' },
  { match: /bladder|urinar/i, nodeId: 'bladder' },
  { match: /aorta|arter|cava|vessel|vascul/i, nodeId: 'aorta' },
  { match: /marrow|femur|bone|skeleton|spine|rib|pelvis|skull/i, nodeId: 'bonemarrow' },
  { match: /muscle|myotome|skeletal_m/i, nodeId: 'muscle' },
  { match: /pancreas/i, nodeId: 'pancreas' },
  { match: /ovary|uter|reprod/i, nodeId: 'ovary' },
  { match: /prostate/i, nodeId: 'prostate' },
  { match: /skin|epiderm|shell/i, nodeId: 'skin' },
];

export function mapMeshNameToOrganId(name: string): string | null {
  if (!name) return null;
  const cleaned = name.replace(/^(organ_|bone_|vessel_|muscle_|tissue_)/i, '');
  const exact = HUMAN_ATLAS_NODES.find((n) => n.id.toLowerCase() === cleaned.toLowerCase());
  if (exact) return exact.id;
  for (const rule of NODE_PATTERNS) {
    if (rule.match.test(name)) return rule.nodeId;
  }
  return null;
}

const sharedLoader = new GLTFLoader();
sharedLoader.setMeshoptDecoder(MeshoptDecoder);

const glbCache = new Map<string, Promise<CachedSpeciesAsset>>();

function inspectAndTagScene(root: THREE.Group): {
  triangleCount: number;
  namedOrganMeshes: number;
  detectedOrganIds: string[];
} {
  let triangleCount = 0;
  let namedOrganMeshes = 0;
  const detectedSet = new Set<string>();

  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      const geom = mesh.geometry;
      if (geom) {
        triangleCount += geom.index
          ? Math.round(geom.index.count / 3)
          : geom.attributes.position
            ? Math.round(geom.attributes.position.count / 3)
            : 0;
      }
      const mapped = mapMeshNameToOrganId(mesh.name) || mapMeshNameToOrganId(mesh.parent?.name || '');
      if (mapped) {
        mesh.userData.organId = mapped;
        namedOrganMeshes += 1;
        detectedSet.add(mapped);
      }
    }
  });

  return {
    triangleCount,
    namedOrganMeshes,
    detectedOrganIds: Array.from(detectedSet),
  };
}

/**
 * Loads and caches a GLB (supports Meshopt compression + deterministic Blender node naming).
 * Returns a fresh cloned scene graph so clipping planes and material opacity remain isolated.
 */
export async function loadSpeciesGLBCached(url: string): Promise<CachedSpeciesAsset> {
  let promise = glbCache.get(url);
  if (!promise) {
    promise = new Promise<CachedSpeciesAsset>((resolve, reject) => {
      sharedLoader.load(
        url,
        (gltf) => {
          const stats = inspectAndTagScene(gltf.scene);
          resolve({
            scene: gltf.scene,
            ...stats,
          });
        },
        undefined,
        (err) => {
          glbCache.delete(url);
          reject(err);
        }
      );
    });
    glbCache.set(url, promise);
  }
  const base = await promise;
  const cloned = base.scene.clone(true);
  // Clone materials per mounted view so opacity/wireframe/highlight edits stay isolated
  cloned.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      if (Array.isArray(mesh.material)) {
        mesh.material = mesh.material.map((m) => m.clone());
      } else if (mesh.material) {
        mesh.material = mesh.material.clone();
      }
      // Preserve mapped organId on cloned mesh
      const mapped = mapMeshNameToOrganId(mesh.name) || mapMeshNameToOrganId(mesh.parent?.name || '');
      if (mapped) mesh.userData.organId = mapped;
    }
  });
  return {
    scene: cloned,
    triangleCount: base.triangleCount,
    namedOrganMeshes: base.namedOrganMeshes,
    detectedOrganIds: base.detectedOrganIds,
  };
}

/**
 * Parses a user-uploaded custom Blender .GLB file (with organ_*, bone_*, vessel_* named nodes).
 */
export async function loadCustomGLBFile(file: File): Promise<CachedSpeciesAsset> {
  const buf = await file.arrayBuffer();
  return new Promise<CachedSpeciesAsset>((resolve, reject) => {
    sharedLoader.parse(
      buf,
      '',
      (gltf) => {
        const stats = inspectAndTagScene(gltf.scene);
        resolve({
          scene: gltf.scene,
          ...stats,
        });
      },
      (err) => reject(err)
    );
  });
}

export function clearGLBCacheEntry(url: string) {
  glbCache.delete(url);
}
