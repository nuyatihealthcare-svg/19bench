import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';
import { createTissueTextures } from './pbrTissueTextures';

export type AtlasSystemKey =
  | 'shell'
  | 'muscle'
  | 'skeleton'
  | 'cartilage'
  | 'organs'
  | 'arteries'
  | 'veins'
  | 'nerves'
  | 'lymph'
  | 'cells';

export type CameraPresetKey = 'full' | 'head' | 'thorax' | 'abdomen' | 'posterior';

interface ThreeHumanAtlas3DProps {
  selectedId: string;
  onSelectNode: (node: HumanAtlasNode) => void;
  onHoverNode: (node: HumanAtlasNode | null) => void;
  visibleLayers: Record<AtlasSystemKey, boolean>;
  peelAmount: number; // 0 = intact layered, 1 = deep internal peel / x-ray
  clipDepth: number; // 1.0 = no slice, -0.3 = deep coronal cutaway slice
  livePhysio: boolean;
  autoRotate: boolean;
  focusTrigger: number;
  resetTrigger: number;
  cameraPreset: { key: CameraPresetKey; seq: number };
  snapshotSeq: number;
  customGlbUrl: string | null;
  filteredIds: Set<string>;
  heightClass: string;
  onTelemetry?: (t: { yawDeg: number; dist: number }) => void;
  onGlbStatus?: (msg: string | null) => void;
}

interface OrganEntry {
  nodeId: string;
  group: THREE.Group;
  anchor: THREE.Vector3;
  baseMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  baseEmissive: number;
}

const CAMERA_PRESETS: Record<CameraPresetKey, { pos: [number, number, number]; target: [number, number, number] }> = {
  full: { pos: [0.35, 0.28, 4.9], target: [0.18, 0.05, 0] },
  head: { pos: [0.22, 1.48, 1.25], target: [0, 1.42, 0] },
  thorax: { pos: [0.28, 0.72, 1.65], target: [0, 0.68, 0.04] },
  abdomen: { pos: [0.26, 0.26, 1.75], target: [0, 0.24, 0.04] },
  posterior: { pos: [0.25, 0.35, -4.6], target: [0, 0.12, 0] },
};

function makeTube(
  points: Array<[number, number, number]>,
  radius: number,
  color: number,
  emissive = 0x000000,
  emissiveIntensity = 0.15,
  clippingPlanes: THREE.Plane[] = []
): { mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3 } {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const geom = new THREE.TubeGeometry(curve, Math.max(20, points.length * 10), radius, 10, false);
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness: 0.22,
    metalness: 0.08,
    clearcoat: 0.85,
    clearcoatRoughness: 0.16,
    clippingPlanes,
  });
  return { mesh: new THREE.Mesh(geom, mat), curve };
}

function addLimbSegment(
  parent: THREE.Group,
  a: [number, number, number],
  b: [number, number, number],
  rTop: number,
  rBot: number,
  mat: THREE.Material
) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const len = dir.length();
  const geom = new THREE.CylinderGeometry(rTop, rBot, len, 18, 1);
  const mesh = new THREE.Mesh(geom, mat);
  mesh.position.copy(va).add(vb).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(mesh);
  return mesh;
}

export const ThreeHumanAtlas3D: React.FC<ThreeHumanAtlas3DProps> = ({
  selectedId,
  onSelectNode,
  onHoverNode,
  visibleLayers,
  peelAmount,
  clipDepth,
  livePhysio,
  autoRotate,
  focusTrigger,
  resetTrigger,
  cameraPreset,
  snapshotSeq,
  customGlbUrl,
  filteredIds,
  heightClass,
  onTelemetry,
  onGlbStatus,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    selectedId,
    livePhysio,
    autoRotate,
    filteredIds,
    onSelectNode,
    onHoverNode,
    onTelemetry,
  });
  stateRef.current = {
    selectedId,
    livePhysio,
    autoRotate,
    filteredIds,
    onSelectNode,
    onHoverNode,
    onTelemetry,
  };

  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const clipPlaneRef = useRef<THREE.Plane | null>(null);
  const customGlbGroupRef = useRef<THREE.Group | null>(null);
  const organsRef = useRef<Map<string, OrganEntry>>(new Map());
  const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const groupsRef = useRef<Record<AtlasSystemKey, THREE.Group> | null>(null);

  // Sync camera fly-to on Focus
  useEffect(() => {
    if (focusTrigger === 0) return;
    const entry = organsRef.current.get(selectedId);
    if (!entry) return;
    const tgt = entry.anchor.clone();
    const isPosterior = selectedId === 'kidney' || selectedId === 'nerve';
    const offset = isPosterior ? new THREE.Vector3(0.45, 0.2, -1.65) : new THREE.Vector3(0.45, 0.18, 1.65);
    desiredCamRef.current = { pos: tgt.clone().add(offset), target: tgt };
  }, [focusTrigger, selectedId]);

  // Sync camera preset transitions
  useEffect(() => {
    if (cameraPreset.seq === 0) return;
    const p = CAMERA_PRESETS[cameraPreset.key];
    desiredCamRef.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
  }, [cameraPreset]);

  // Sync Reset
  useEffect(() => {
    if (resetTrigger === 0) return;
    const p = CAMERA_PRESETS.full;
    desiredCamRef.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
  }, [resetTrigger]);

  // Export clean PNG snapshot
  useEffect(() => {
    if (snapshotSeq === 0 || !rendererRef.current) return;
    try {
      const dataUrl = rendererRef.current.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `19Bench-Human3DAtlas-${selectedId}.png`;
      a.click();
    } catch {
      // Ignore snapshot failures
    }
  }, [snapshotSeq, selectedId]);

  // Sync clipping plane depth in real time
  useEffect(() => {
    if (clipPlaneRef.current) {
      clipPlaneRef.current.constant = clipDepth;
    }
  }, [clipDepth]);

  // Sync independent layer visibility + Peel / X-Ray slider
  useEffect(() => {
    const groups = groupsRef.current;
    if (!groups) return;
    (Object.keys(visibleLayers) as AtlasSystemKey[]).forEach((k) => {
      groups[k].visible = visibleLayers[k];
    });

    // Smoothly peel outer layers as peelAmount moves 0 -> 1
    const shellOp = Math.max(0.03, 0.18 * (1 - peelAmount * 0.85));
    const muscleOp = Math.max(0.08, 1.0 - peelAmount * 0.92);
    const skelOp = Math.max(0.18, 1.0 - peelAmount * 0.72);

    groups.shell.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshPhysicalMaterial) {
        o.material.opacity = shellOp;
      }
    });
    groups.muscle.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshPhysicalMaterial) {
        o.material.transparent = muscleOp < 0.99;
        o.material.opacity = muscleOp;
      }
    });
    groups.skeleton.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshStandardMaterial) {
        o.material.transparent = skelOp < 0.99;
        o.material.opacity = skelOp;
      }
    });
  }, [visibleLayers, peelAmount]);

  // Optional user-loaded .GLB rig via GLTFLoader
  useEffect(() => {
    const glbGroup = customGlbGroupRef.current;
    const groups = groupsRef.current;
    if (!glbGroup || !groups) return;

    // Clear previous custom GLB
    while (glbGroup.children.length > 0) {
      glbGroup.remove(glbGroup.children[0]);
    }
    if (!customGlbUrl) {
      onGlbStatus?.(null);
      return;
    }

    onGlbStatus?.('Loading .GLB rig…');
    const loader = new GLTFLoader();
    loader.load(
      customGlbUrl,
      (gltf) => {
        const root = gltf.scene;
        const box = new THREE.Box3().setFromObject(root);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 3.1 / maxDim;
        root.scale.setScalar(scale);
        root.position.sub(center.multiplyScalar(scale));

        if (clipPlaneRef.current) {
          root.traverse((obj) => {
            if (obj instanceof THREE.Mesh && obj.material) {
              const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
              mats.forEach((m) => {
                m.clippingPlanes = [clipPlaneRef.current!];
              });
            }
          });
        }

        glbGroup.add(root);
        // Hide procedural body layers so custom .GLB rig takes center stage cleanly
        (['shell', 'muscle', 'skeleton', 'cartilage', 'organs', 'arteries', 'veins', 'nerves', 'lymph'] as AtlasSystemKey[]).forEach((k) => {
          groups[k].visible = false;
        });
        onGlbStatus?.(`Loaded .GLB (${Math.round(scale * 100)}% fit)`);
      },
      undefined,
      () => {
        onGlbStatus?.('Failed to parse .GLB file');
      }
    );
  }, [customGlbUrl, onGlbStatus]);

  // Main Three.js WebGL PBR Scene Setup
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(260, container.clientWidth);
    const height = Math.max(260, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x041d22);
    scene.fog = new THREE.FogExp2(0x041d22, 0.075);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(0.35, 0.28, 4.9);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.localClippingEnabled = true;
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // PMREM Studio HDRI Environment for realistic wet/specular tissue reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    // Coronal clipping plane (normal points backward -Z; moving constant slices into anatomy)
    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1.0);
    clipPlaneRef.current = clipPlane;
    const clipPlanes = [clipPlane];

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.0;
    controls.maxDistance = 8.5;
    controls.target.set(0.18, 0.05, 0);
    controls.update();
    controls.addEventListener('start', () => {
      desiredCamRef.current = null;
    });

    // Studio 3-point medical lighting complementing PMREM
    scene.add(new THREE.HemisphereLight(0x88e8f2, 0x0a1c22, 0.85));
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.45);
    keyLight.position.set(3.2, 4.5, 4.0);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x4fd1e8, 1.35);
    rimLight.position.set(-3.5, 2.2, -3.0);
    scene.add(rimLight);
    const warmFill = new THREE.PointLight(0xf5a623, 0.5, 10);
    warmFill.position.set(1.8, -1.0, 2.6);
    scene.add(warmFill);

    // Floor calibration grid
    const floorGroup = new THREE.Group();
    floorGroup.position.y = -1.62;
    floorGroup.add(new THREE.PolarGridHelper(1.9, 12, 5, 64, 0x1e6c78, 0x0f373e));
    scene.add(floorGroup);

    // Procedural PBR tissue texture maps
    const tex = createTissueTextures();

    // Independent anatomical system groups
    const groups: Record<AtlasSystemKey, THREE.Group> = {
      shell: new THREE.Group(),
      muscle: new THREE.Group(),
      skeleton: new THREE.Group(),
      cartilage: new THREE.Group(),
      organs: new THREE.Group(),
      arteries: new THREE.Group(),
      veins: new THREE.Group(),
      nerves: new THREE.Group(),
      lymph: new THREE.Group(),
      cells: new THREE.Group(),
    };
    const customGlbGroup = new THREE.Group();
    customGlbGroupRef.current = customGlbGroup;
    Object.values(groups).forEach((g) => scene.add(g));
    scene.add(customGlbGroup);
    groupsRef.current = groups;

    // ─── 1. Translucent Glass Body Shell ──────────────────────────────────
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x5ed7e6,
      roughness: 0.16,
      metalness: 0.04,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      clippingPlanes: clipPlanes,
    });
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 24), shellMat);
    headMesh.scale.set(0.88, 1.12, 0.96);
    headMesh.position.set(0, 1.44, 0.01);
    groups.shell.add(headMesh);
    addLimbSegment(groups.shell, [0, 1.19, 0], [0, 0.96, 0], 0.095, 0.115, shellMat);

    const torsoProfile = [
      new THREE.Vector2(0.01, -0.22),
      new THREE.Vector2(0.26, -0.18),
      new THREE.Vector2(0.32, 0.0),
      new THREE.Vector2(0.28, 0.28),
      new THREE.Vector2(0.35, 0.62),
      new THREE.Vector2(0.41, 0.88),
      new THREE.Vector2(0.18, 1.00),
      new THREE.Vector2(0.01, 1.02),
    ];
    const torsoMesh = new THREE.Mesh(new THREE.LatheGeometry(torsoProfile, 36), shellMat);
    torsoMesh.scale.set(1.0, 1.0, 0.64);
    groups.shell.add(torsoMesh);
    addLimbSegment(groups.shell, [-0.42, 0.88, 0], [-0.54, 0.42, 0.03], 0.09, 0.072, shellMat);
    addLimbSegment(groups.shell, [-0.54, 0.42, 0.03], [-0.64, -0.04, 0.09], 0.068, 0.048, shellMat);
    addLimbSegment(groups.shell, [0.42, 0.88, 0], [0.54, 0.42, 0.03], 0.09, 0.072, shellMat);
    addLimbSegment(groups.shell, [0.54, 0.42, 0.03], [0.64, -0.04, 0.09], 0.068, 0.048, shellMat);
    addLimbSegment(groups.shell, [-0.18, -0.14, 0], [-0.21, -0.84, 0.02], 0.135, 0.095, shellMat);
    addLimbSegment(groups.shell, [-0.21, -0.84, 0.02], [-0.23, -1.52, 0.04], 0.09, 0.058, shellMat);
    addLimbSegment(groups.shell, [0.18, -0.14, 0], [0.21, -0.84, 0.02], 0.135, 0.095, shellMat);
    addLimbSegment(groups.shell, [0.21, -0.84, 0.02], [0.23, -1.52, 0.04], 0.09, 0.058, shellMat);

    // ─── 2. Porous Weathered Ivory Skeleton PBR ───────────────────────────
    const boneMat = new THREE.MeshStandardMaterial({
      map: tex.boneColor,
      bumpMap: tex.boneBump,
      bumpScale: 0.015,
      roughness: 0.62,
      metalness: 0.04,
      emissive: 0x1a140d,
      emissiveIntensity: 0.12,
      clippingPlanes: clipPlanes,
    });
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.185, 28, 22), boneMat);
    skull.scale.set(0.86, 1.0, 0.94);
    skull.position.set(0, 1.47, -0.01);
    groups.skeleton.add(skull);
    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.08, 0.12, 14), boneMat);
    jaw.position.set(0, 1.30, 0.04);
    groups.skeleton.add(jaw);

    for (let i = 0; i < 22; i++) {
      const t = i / 21;
      const y = 1.18 - t * 1.18;
      const z = -0.115 + Math.sin(t * Math.PI * 1.7) * 0.025;
      const v = new THREE.Mesh(new THREE.CylinderGeometry(0.036 + t * 0.018, 0.038 + t * 0.018, 0.042, 12), boneMat);
      v.position.set(0, y, z);
      groups.skeleton.add(v);
    }
    const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.024), boneMat);
    sternum.position.set(0, 0.68, 0.175);
    groups.skeleton.add(sternum);

    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      const y = 0.87 - t * 0.43;
      const rx = 0.24 + Math.sin(t * Math.PI) * 0.085;
      const rz = 0.175 + Math.sin(t * Math.PI) * 0.03;
      [-1, 1].forEach((side) => {
        const ribCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, y, -0.11),
          new THREE.Vector3(side * rx * 0.85, y - 0.02, -0.05),
          new THREE.Vector3(side * rx, y - 0.04, 0.06),
          new THREE.Vector3(side * (i > 6 ? rx * 0.5 : 0.03), y - 0.02, i > 6 ? rz * 0.72 : rz),
        ]);
        groups.skeleton.add(new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 16, 0.0115, 8, false), boneMat));
      });
    }
    [-1, 1].forEach((side) => {
      addLimbSegment(groups.skeleton, [0, 0.90, 0.12], [side * 0.37, 0.89, 0.01], 0.014, 0.014, boneMat);
      const ilium = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.035, 10, 18, Math.PI * 1.2), boneMat);
      ilium.position.set(side * 0.14, -0.06, 0.01);
      ilium.rotation.set(0.35, side * 0.5, side * 1.0);
      groups.skeleton.add(ilium);
      addLimbSegment(groups.skeleton, [side * 0.39, 0.86, 0], [side * 0.52, 0.43, 0.02], 0.028, 0.024, boneMat);
      addLimbSegment(groups.skeleton, [side * 0.52, 0.43, 0.02], [side * 0.62, -0.02, 0.08], 0.020, 0.016, boneMat);
      addLimbSegment(groups.skeleton, [side * 0.17, -0.11, 0], [side * 0.21, -0.82, 0.01], 0.036, 0.030, boneMat);
      addLimbSegment(groups.skeleton, [side * 0.21, -0.82, 0.01], [side * 0.23, -1.50, 0.03], 0.026, 0.022, boneMat);
    });

    // ─── 3. Cool Translucent Hyaline Cartilage (Trachea, Nose & Joints) ───
    const cartMat = new THREE.MeshPhysicalMaterial({
      map: tex.cartilageColor,
      roughness: 0.18,
      metalness: 0.02,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.88,
      clippingPlanes: clipPlanes,
    });
    const noseCart = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.08, 12), cartMat);
    noseCart.rotation.x = Math.PI * 0.35;
    noseCart.position.set(0, 1.41, 0.195);
    groups.cartilage.add(noseCart);
    // Tracheal cartilage rings
    for (let i = 0; i < 6; i++) {
      const tr = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.008, 8, 16), cartMat);
      tr.rotation.x = Math.PI / 2;
      tr.position.set(0, 1.12 - i * 0.035, 0.055);
      groups.cartilage.add(tr);
    }
    // Knee menisci / shoulder articular cartilage caps
    [-1, 1].forEach((side) => {
      const knee = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 12), cartMat);
      knee.scale.set(1.0, 0.55, 0.9);
      knee.position.set(side * 0.21, -0.82, 0.02);
      groups.cartilage.add(knee);
    });

    // ─── 4. Striated Skeletal Muscle PBR (Directional Fibers & Sheen) ────
    const muscleMat = new THREE.MeshPhysicalMaterial({
      map: tex.muscleColor,
      bumpMap: tex.muscleBump,
      bumpScale: 0.028,
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.32,
      clearcoatRoughness: 0.38,
      emissive: 0x260906,
      emissiveIntensity: 0.14,
      clippingPlanes: clipPlanes,
    });
    const pec = new THREE.Mesh(new THREE.SphereGeometry(0.18, 22, 16), muscleMat);
    pec.scale.set(1.0, 0.68, 0.46);
    pec.position.set(0.18, 0.72, 0.155);
    groups.muscle.add(pec);
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.105, 18, 14), muscleMat);
    deltoid.scale.set(0.95, 1.35, 0.9);
    deltoid.position.set(0.41, 0.84, 0.01);
    groups.muscle.add(deltoid);
    addLimbSegment(groups.muscle, [0.43, 0.76, 0.01], [0.53, 0.44, 0.03], 0.065, 0.052, muscleMat);
    addLimbSegment(groups.muscle, [0.53, 0.44, 0.03], [0.62, 0.06, 0.08], 0.048, 0.034, muscleMat);
    addLimbSegment(groups.muscle, [0.19, -0.14, 0.02], [0.21, -0.78, 0.03], 0.095, 0.068, muscleMat);
    addLimbSegment(groups.muscle, [0.21, -0.84, -0.02], [0.23, -1.42, 0.02], 0.062, 0.038, muscleMat);
    const faceMuscle = new THREE.Mesh(new THREE.SphereGeometry(0.11, 16, 12), muscleMat);
    faceMuscle.scale.set(0.55, 0.95, 0.68);
    faceMuscle.position.set(0.085, 1.39, 0.09);
    groups.muscle.add(faceMuscle);

    // ─── 5. Raycast-Interactive Wet PBR Internal Organs ───────────────────
    const organMap = new Map<string, OrganEntry>();
    const clickableMeshes: THREE.Object3D[] = [];

    const registerOrgan = (
      nodeId: string,
      group: THREE.Group,
      anchor: [number, number, number],
      baseMat: THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial
    ) => {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.userData = { nodeId, isOrgan: true };
          clickableMeshes.push(obj);
        }
      });
      groups.organs.add(group);
      organMap.set(nodeId, {
        nodeId,
        group,
        anchor: new THREE.Vector3(...anchor),
        baseMat,
        baseEmissive: baseMat.emissiveIntensity,
      });
    };

    const makeOrganMat = (color: number, roughness = 0.22) =>
      new THREE.MeshPhysicalMaterial({
        color,
        bumpMap: tex.organBump,
        bumpScale: 0.016,
        roughness,
        metalness: 0.04,
        clearcoat: 0.78,
        clearcoatRoughness: 0.18,
        emissive: color,
        emissiveIntensity: 0.12,
        clippingPlanes: clipPlanes,
      });

    // Brain (#4)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0xdca8a0, 0.30);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.115, 24, 18), mat);
      l.scale.set(0.75, 0.95, 1.12);
      l.position.set(-0.068, 1.49, -0.01);
      const r = l.clone();
      r.position.x = 0.068;
      const cereb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 16, 12), mat);
      cereb.scale.set(1.25, 0.65, 0.8);
      cereb.position.set(0, 1.37, -0.09);
      g.add(l, r, cereb);
      registerOrgan('brain', g, [0, 1.47, 0.04], mat);
    }

    // Heart (#6) — beating 72 BPM
    const heartGroup = new THREE.Group();
    heartGroup.position.set(0.04, 0.66, 0.085);
    {
      const mat = makeOrganMat(0xd62839, 0.18);
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.175, 22), mat);
      body.rotation.set(Math.PI * 0.92, 0.1, -0.35);
      const atrium = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 14), mat);
      atrium.position.set(-0.02, 0.055, -0.01);
      heartGroup.add(body, atrium);
      registerOrgan('heart', heartGroup, [0.04, 0.66, 0.085], mat);
    }

    // Lungs (#9) — breathing
    const lungsGroup = new THREE.Group();
    lungsGroup.position.set(0, 0.67, 0.03);
    {
      const mat = makeOrganMat(0xd88c9a, 0.36);
      const lLung = new THREE.Mesh(new THREE.SphereGeometry(0.115, 22, 16), mat);
      lLung.scale.set(0.95, 1.55, 0.92);
      lLung.position.set(-0.145, 0.02, 0);
      const rLung = new THREE.Mesh(new THREE.SphereGeometry(0.105, 22, 16), mat);
      rLung.scale.set(0.88, 1.48, 0.88);
      rLung.position.set(0.145, 0.03, 0);
      lungsGroup.add(lLung, rLung);
      registerOrgan('lung', lungsGroup, [-0.15, 0.68, 0.06], mat);
    }

    // Liver (#8)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0x8a2c24, 0.2);
      const main = new THREE.Mesh(new THREE.SphereGeometry(0.14, 22, 16), mat);
      main.scale.set(1.22, 0.56, 0.78);
      main.position.set(-0.09, 0.41, 0.065);
      main.rotation.z = 0.16;
      const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.085, 16, 12), mat);
      lobe.scale.set(1.1, 0.5, 0.7);
      lobe.position.set(0.035, 0.43, 0.08);
      g.add(main, lobe);
      registerOrgan('liver', g, [-0.09, 0.42, 0.08], mat);
    }

    // Stomach (#17)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0xd4a373, 0.28);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.03, 0.44, 0.075),
        new THREE.Vector3(0.12, 0.39, 0.085),
        new THREE.Vector3(0.11, 0.29, 0.075),
        new THREE.Vector3(0.02, 0.28, 0.055),
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.058, 12, false), mat));
      registerOrgan('stomach', g, [0.10, 0.36, 0.09], mat);
    }

    // Spleen (#16)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0x6b3a70, 0.24);
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), mat);
      sp.scale.set(0.8, 1.15, 0.7);
      sp.position.set(0.20, 0.41, -0.02);
      g.add(sp);
      registerOrgan('spleen', g, [0.20, 0.41, -0.02], mat);
    }

    // Pancreas (#13)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0xe9c46a, 0.36);
      const pan = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.16, 6, 12), mat);
      pan.rotation.z = Math.PI / 2 - 0.12;
      pan.position.set(0.03, 0.29, 0.01);
      g.add(pan);
      registerOrgan('pancreas', g, [0.03, 0.29, 0.01], mat);
    }

    // Kidneys (#7)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0x9e3b2e, 0.22);
      [-1, 1].forEach((side) => {
        const k = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.068, 8, 12), mat);
        k.position.set(side * 0.105, 0.28 + (side > 0 ? 0.02 : 0), -0.06);
        k.rotation.z = side * 0.18;
        g.add(k);
      });
      registerOrgan('kidney', g, [0.105, 0.29, -0.06], mat);
    }

    // Colon (#5) + Small Intestine
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0xc88d7b, 0.34);
      const col = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.145, 0.04, 0.06),
        new THREE.Vector3(-0.15, 0.24, 0.075),
        new THREE.Vector3(0.0, 0.255, 0.095),
        new THREE.Vector3(0.15, 0.23, 0.075),
        new THREE.Vector3(0.145, 0.03, 0.05),
        new THREE.Vector3(0.0, -0.04, 0.03),
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(col, 32, 0.040, 12, false), mat));
      const si = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, 0.18, 0.07),
        new THREE.Vector3(0.08, 0.15, 0.09),
        new THREE.Vector3(-0.07, 0.10, 0.085),
        new THREE.Vector3(0.08, 0.07, 0.08),
        new THREE.Vector3(-0.05, 0.02, 0.075),
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(si, 26, 0.028, 10, false), makeOrganMat(0xdca08e, 0.36)));
      registerOrgan('colon', g, [-0.14, 0.18, 0.08], mat);
    }

    // Bladder (#18)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0x2dd4bf, 0.22);
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 14), mat);
      bl.position.set(0, -0.095, 0.085);
      g.add(bl);
      registerOrgan('bladder', g, [0, -0.095, 0.085], mat);
    }

    const addPinOrgan = (id: string, pos: [number, number, number], r: number, color: number) => {
      const g = new THREE.Group();
      const mat = makeOrganMat(color, 0.22);
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), mat);
      s.position.set(...pos);
      g.add(s);
      registerOrgan(id, g, pos, mat);
    };
    addPinOrgan('aorta', [-0.01, 0.80, 0.05], 0.036, 0xef4444);
    addPinOrgan('adipose', [0.22, 0.18, 0.07], 0.036, 0x60a5fa);
    addPinOrgan('bonemarrow', [-0.19, -0.52, 0.02], 0.038, 0x38bdf8);
    addPinOrgan('muscle', [0.43, 0.62, 0.05], 0.038, 0xc26538);
    addPinOrgan('nerve', [0.19, -0.45, -0.06], 0.034, 0xfb7185);
    addPinOrgan('ovary', [0.09, -0.08, 0.05], 0.032, 0xe879f9);
    addPinOrgan('prostate', [0, -0.17, 0.07], 0.030, 0xf9a8d4);
    addPinOrgan('skin', [-0.30, 0.20, 0.10], 0.034, 0x94a3b8);

    // ─── 6. Separate Vascular, Neural & Lymphatic Systems ────────────────
    const arterialCurves: THREE.CatmullRomCurve3[] = [];
    const venousCurves: THREE.CatmullRomCurve3[] = [];
    const neuralCurves: THREE.CatmullRomCurve3[] = [];

    const addArt = (pts: Array<[number, number, number]>, r = 0.013) => {
      const { mesh, curve } = makeTube(pts, r, 0xef4444, 0x7f1d1d, 0.24, clipPlanes);
      groups.arteries.add(mesh);
      arterialCurves.push(curve);
    };
    const addVein = (pts: Array<[number, number, number]>, r = 0.012) => {
      const { mesh, curve } = makeTube(pts, r, 0x3b82f6, 0x1e3a8a, 0.22, clipPlanes);
      groups.veins.add(mesh);
      venousCurves.push(curve);
    };
    const addNerve = (pts: Array<[number, number, number]>, r = 0.0085) => {
      const { mesh, curve } = makeTube(pts, r, 0xf5a623, 0x78350f, 0.34, clipPlanes);
      groups.nerves.add(mesh);
      neuralCurves.push(curve);
    };

    addArt([[0.03, 0.72, 0.06], [0.01, 0.85, 0.04], [-0.02, 0.50, 0.02], [-0.02, 0.02, 0.01], [-0.17, -0.78, 0.01], [-0.21, -1.42, 0.02]], 0.018);
    addArt([[-0.02, 0.02, 0.01], [0.17, -0.78, 0.01], [0.21, -1.42, 0.02]], 0.015);
    addArt([[0.01, 0.85, 0.04], [-0.04, 1.15, 0.03], [-0.06, 1.44, 0.02]], 0.011);
    addArt([[0.01, 0.85, 0.04], [0.36, 0.84, 0.02], [0.51, 0.42, 0.03], [0.60, 0.02, 0.08]], 0.011);
    addArt([[-0.02, 0.84, 0.04], [-0.36, 0.84, 0.02], [-0.51, 0.42, 0.03], [-0.60, 0.02, 0.08]], 0.011);

    addVein([[0.05, 1.42, 0.01], [0.05, 1.14, 0.02], [-0.05, 0.74, 0.05]], 0.011);
    addVein([[-0.18, -1.42, 0.0], [-0.15, -0.78, 0.0], [-0.05, 0.02, 0.0], [-0.05, 0.74, 0.05]], 0.015);
    addVein([[0.18, -1.42, 0.0], [0.15, -0.78, 0.0], [-0.05, 0.02, 0.0]], 0.014);
    addVein([[-0.58, 0.02, 0.07], [-0.48, 0.42, 0.01], [-0.34, 0.82, 0.0], [-0.05, 0.74, 0.05]], 0.010);

    addNerve([[0, 1.38, -0.09], [0, 0.65, -0.10], [0, 0.02, -0.09]], 0.010);
    addNerve([[0, 0.02, -0.09], [0.15, -0.45, -0.07], [0.19, -1.25, -0.03]], 0.008);
    addNerve([[0, 0.02, -0.09], [-0.15, -0.45, -0.07], [-0.19, -1.25, -0.03]], 0.008);
    addNerve([[0, 0.90, -0.09], [0.34, 0.82, -0.02], [0.49, 0.42, 0.01]], 0.0075);

    const lymphMat = new THREE.MeshPhysicalMaterial({
      color: 0x22c55e,
      emissive: 0x064e3b,
      emissiveIntensity: 0.45,
      roughness: 0.2,
      clearcoat: 0.9,
      clippingPlanes: clipPlanes,
    });
    [[-0.08, 1.05, 0.06], [0.08, 1.05, 0.06], [-0.30, 0.76, 0.06], [0.30, 0.76, 0.06], [-0.12, -0.06, 0.09], [0.12, -0.06, 0.09]].forEach((p) => {
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 12), lymphMat);
      node.position.set(p[0], p[1], p[2]);
      groups.lymph.add(node);
    });

    // Live physiological flow particles
    const flowParticles: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; speed: number; offset: number }> = [];
    const addFlow = (targetGroup: THREE.Group, curves: THREE.CatmullRomCurve3[], color: number, size: number, speed: number, countPerCurve: number) => {
      const g = new THREE.SphereGeometry(size, 8, 8);
      const m = new THREE.MeshBasicMaterial({ color });
      curves.forEach((curve, ci) => {
        for (let k = 0; k < countPerCurve; k++) {
          const s = new THREE.Mesh(g, m);
          targetGroup.add(s);
          flowParticles.push({ mesh: s, curve, speed: speed + ci * 0.02, offset: k / countPerCurve });
        }
      });
    };
    addFlow(groups.arteries, arterialCurves, 0xff9a9a, 0.021, 0.28, 3);
    addFlow(groups.veins, venousCurves, 0x93c5fd, 0.019, 0.22, 2);
    addFlow(groups.nerves, neuralCurves, 0xfde68a, 0.018, 0.42, 2);

    // ─── 7. Floating 3D Blood & Immune Cell Atlas Column (CELLS 19–26) ───
    const cellNodes = HUMAN_ATLAS_NODES.filter((n) => n.kind === 'CELL');
    cellNodes.forEach((node, idx) => {
      const y = 0.88 - idx * 0.25;
      const pos: [number, number, number] = [1.06, y, 0.04];
      const g = new THREE.Group();
      const colorHex = new THREE.Color(node.color).getHex();
      const mat = new THREE.MeshPhysicalMaterial({
        color: colorHex,
        roughness: 0.24,
        clearcoat: 0.8,
        emissive: colorHex,
        emissiveIntensity: 0.16,
      });
      const mesh =
        node.id === 'erythrocytes'
          ? new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.022, 10, 18), mat)
          : node.id === 'platelets'
            ? new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), mat)
            : new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 1), mat);
      mesh.position.set(...pos);
      mesh.userData = { nodeId: node.id, isOrgan: true };
      g.add(mesh);
      groups.cells.add(g);
      clickableMeshes.push(mesh);
      organMap.set(node.id, {
        nodeId: node.id,
        group: g,
        anchor: new THREE.Vector3(...pos),
        baseMat: mat,
        baseEmissive: mat.emissiveIntensity,
      });
    });

    organsRef.current = organMap;

    // Selection glowing halo ring
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.095, 0.125, 32),
      new THREE.MeshBasicMaterial({ color: 0xf5a623, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
    );
    scene.add(halo);

    // Raycasting
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const getHitNode = (clientX: number, clientY: number): HumanAtlasNode | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, true);
      if (!hits.length) return null;
      const nid = hits[0].object.userData?.nodeId as string | undefined;
      return nid ? HUMAN_ATLAS_NODES.find((n) => n.id === nid) || null : null;
    };

    const onDown = (e: PointerEvent) => { downPos = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
      const hit = getHitNode(e.clientX, e.clientY);
      if (hit) stateRef.current.onSelectNode(hit);
    };
    const onMove = (e: PointerEvent) => {
      const hit = getHitNode(e.clientX, e.clientY);
      renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
      stateRef.current.onHoverNode(hit);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);
    renderer.domElement.addEventListener('pointermove', onMove);

    const ro = new ResizeObserver(() => {
      const nw = Math.max(260, container.clientWidth);
      const nh = Math.max(260, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    let raf = 0;
    const start = performance.now();
    let lastTelem = 0;

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const t = (now - start) / 1000;
      const st = stateRef.current;

      controls.autoRotate = st.autoRotate;
      controls.autoRotateSpeed = 1.0;

      if (desiredCamRef.current) {
        camera.position.lerp(desiredCamRef.current.pos, 0.08);
        controls.target.lerp(desiredCamRef.current.target, 0.08);
        if (camera.position.distanceTo(desiredCamRef.current.pos) < 0.03) {
          desiredCamRef.current = null;
        }
      }
      controls.update();

      if (st.livePhysio) {
        const beat = (t * 1.2) % 1;
        const pulse =
          Math.exp(-Math.pow((beat - 0.14) / 0.055, 2)) +
          0.6 * Math.exp(-Math.pow((beat - 0.28) / 0.045, 2));
        heartGroup.scale.setScalar(1 + pulse * 0.085);
        const breath = 1 + Math.sin(t * 1.15) * 0.032;
        lungsGroup.scale.set(breath, 1 + Math.sin(t * 1.15) * 0.015, breath);
        flowParticles.forEach((fp) => {
          const u = ((t * fp.speed + fp.offset) % 1 + 1) % 1;
          fp.mesh.position.copy(fp.curve.getPointAt(u));
          fp.mesh.visible = true;
        });
      } else {
        flowParticles.forEach((fp) => { fp.mesh.visible = false; });
      }

      const activeEntry = organMap.get(st.selectedId);
      if (activeEntry) {
        halo.visible = true;
        halo.position.copy(activeEntry.anchor);
        halo.lookAt(camera.position);
        halo.scale.setScalar(1 + Math.sin(t * 4) * 0.18);
      } else {
        halo.visible = false;
      }

      organMap.forEach((entry, id) => {
        const isSel = id === st.selectedId;
        const isMatch = st.filteredIds.has(id);
        entry.baseMat.emissiveIntensity = isSel ? 0.55 + Math.sin(t * 5) * 0.18 : isMatch ? entry.baseEmissive : 0.02;
      });

      renderer.render(scene, camera);

      if (st.onTelemetry && now - lastTelem > 160) {
        lastTelem = now;
        const dx = camera.position.x - controls.target.x;
        const dz = camera.position.z - controls.target.z;
        st.onTelemetry({
          yawDeg: Math.round((Math.atan2(dx, dz) * 180) / Math.PI),
          dist: Number(camera.position.distanceTo(controls.target).toFixed(2)),
        });
      }
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      tex.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.dispose();
      container.innerHTML = '';
    };
  }, []);

  return <div ref={mountRef} className={`w-full ${heightClass} relative`} />;
};
