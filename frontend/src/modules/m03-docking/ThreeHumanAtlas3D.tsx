import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'meshoptimizer';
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
export type BodySex = 'male' | 'female';

const MODEL_URLS: Record<BodySex, string> = {
  male: 'https://cdn.jsdelivr.net/npm/open-anatomy-3d@0.1.0/models/anatomy-male.glb',
  female: 'https://cdn.jsdelivr.net/npm/open-anatomy-3d@0.1.0/models/anatomy-female.glb',
};

// Map each 19Bench node ID -> matching real GLB mesh name prefixes/exact names
const NODE_TO_MESH_KEYS: Record<string, string[]> = {
  adipose: ['breast_', 'abdominal_muscles'],
  aorta: ['aorta', 'carotid_', 'coronary_arteries'],
  bonemarrow: ['femur_', 'pelvis'],
  brain: ['brain', 'brainstem', 'cerebellum'],
  colon: ['colon', 'appendix', 'small_intestine', 'rectum'],
  heart: ['heart'],
  kidney: ['kidney_', 'adrenal_'],
  liver: ['liver', 'gallbladder'],
  lung: ['lung_', 'bronchi', 'trachea'],
  muscle: ['chest_muscles_', 'deltoid_', 'biceps_', 'quadriceps_', 'calf_', 'back_muscles_', 'gluteal_'],
  nerve: ['spinal_cord', 'cranial_nerves'],
  ovary: ['ovary_', 'uterus', 'fallopian_tubes'],
  pancreas: ['pancreas'],
  prostate: ['prostate', 'reproductive'],
  skin: ['skin'],
  spleen: ['spleen'],
  stomach: ['stomach', 'esophagus'],
  bladder: ['bladder', 'urinary_bladder'],
};

function classifyMeshSystem(name: string, parentName: string): AtlasSystemKey {
  const n = name.toLowerCase();
  const p = parentName.toLowerCase();
  if (n.includes('skin') || p.includes('skin')) return 'shell';
  if (n.includes('nerve') || n.includes('spinal_cord') || p.includes('nerve')) return 'nerves';
  if (n.includes('arter') || n.includes('aorta') || n.includes('carotid') || n.includes('coronary')) return 'arteries';
  if (n.includes('vein') || n.includes('vena_cava') || n.includes('pulmonary_vessels')) return 'veins';
  if (n.includes('cartilage') || n.includes('trachea') || n.includes('larynx') || n.includes('patella') || p.includes('joint')) return 'cartilage';
  if (n.includes('muscle') || n.includes('deltoid') || n.includes('calf') || n.includes('gluteal') || n.includes('hamstring') || n.includes('iliopsoas') || n.includes('adductor') || n.includes('intercostal') || n.includes('diaphragm') || n.includes('biceps') || n.includes('quadriceps') || p.includes('muscle')) return 'muscle';
  if (n.includes('skull') || n.includes('mandible') || n.includes('teeth') || n.includes('spine') || n.includes('clavicle') || n.includes('rib') || n.includes('sternum') || n.includes('scapula') || n.includes('pelvis') || n.includes('femur') || n.includes('leg') || n.includes('foot') || n.includes('forearm') || n.includes('hand') || n.includes('humerus') || p.includes('skeleton')) return 'skeleton';
  if (n.includes('lymph') || n.includes('spleen')) return 'lymph';
  return 'organs';
}

function matchMeshToNodeId(meshName: string): string | null {
  const n = meshName.toLowerCase();
  for (const [nodeId, patterns] of Object.entries(NODE_TO_MESH_KEYS)) {
    if (patterns.some((pat) => n.includes(pat))) return nodeId;
  }
  return null;
}

const CAMERA_PRESETS: Record<CameraPresetKey, { pos: [number, number, number]; target: [number, number, number] }> = {
  full: { pos: [0.35, 1.05, 2.85], target: [0.05, 0.9, 0] },
  head: { pos: [0.18, 1.62, 0.72], target: [0, 1.58, 0] },
  thorax: { pos: [0.22, 1.32, 0.95], target: [0, 1.28, 0.02] },
  abdomen: { pos: [0.22, 1.04, 0.95], target: [0, 1.02, 0.02] },
  posterior: { pos: [0.25, 1.1, -2.75], target: [0, 0.92, 0] },
};

interface ThreeHumanAtlas3DProps {
  selectedId: string;
  onSelectNode: (node: HumanAtlasNode) => void;
  onHoverNode: (node: HumanAtlasNode | null) => void;
  visibleLayers: Record<AtlasSystemKey, boolean>;
  peelAmount: number;
  clipDepth: number;
  livePhysio: boolean;
  autoRotate: boolean;
  bodySex: BodySex;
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

interface MeshMeta {
  mesh: THREE.Mesh;
  system: AtlasSystemKey;
  nodeId: string | null;
  mat: THREE.MeshPhysicalMaterial;
  baseEmissive: number;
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
  bodySex,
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
    onGlbStatus,
  });
  stateRef.current = {
    selectedId,
    livePhysio,
    autoRotate,
    filteredIds,
    onSelectNode,
    onHoverNode,
    onTelemetry,
    onGlbStatus,
  };

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const clipPlaneRef = useRef<THREE.Plane | null>(null);
  const atlasRootRef = useRef<THREE.Group | null>(null);
  const cellsGroupRef = useRef<THREE.Group | null>(null);
  const metasRef = useRef<MeshMeta[]>([]);
  const nodeCentersRef = useRef<Map<string, THREE.Vector3>>(new Map());
  const heartMeshesRef = useRef<THREE.Mesh[]>([]);
  const lungMeshesRef = useRef<THREE.Mesh[]>([]);
  const clickableRef = useRef<THREE.Object3D[]>([]);
  const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const loadSeqRef = useRef(0);
  const texRef = useRef<ReturnType<typeof createTissueTextures> | null>(null);
  const [sceneReady, setSceneReady] = useState(0);

  // Focus camera fly-to
  useEffect(() => {
    if (focusTrigger === 0) return;
    const center = nodeCentersRef.current.get(selectedId);
    if (!center) return;
    const isPosterior = selectedId === 'kidney' || selectedId === 'nerve';
    const offset = isPosterior ? new THREE.Vector3(0.22, 0.08, -0.78) : new THREE.Vector3(0.22, 0.08, 0.78);
    desiredCamRef.current = { pos: center.clone().add(offset), target: center.clone() };
  }, [focusTrigger, selectedId]);

  // Camera presets
  useEffect(() => {
    if (cameraPreset.seq === 0) return;
    const p = CAMERA_PRESETS[cameraPreset.key];
    desiredCamRef.current = {
      pos: new THREE.Vector3(...p.pos),
      target: new THREE.Vector3(...p.target),
    };
  }, [cameraPreset]);

  // Reset camera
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
      // Ignore
    }
  }, [snapshotSeq, selectedId]);

  // Real-time coronal clipping plane
  useEffect(() => {
    if (clipPlaneRef.current) {
      // clipDepth in [-0.25..1] maps cleanly across the ~0.3m chest depth
      clipPlaneRef.current.constant = clipDepth * 0.42;
    }
  }, [clipDepth]);

  // Real-time independent layer toggles + continuous Peel / X-Ray fade
  useEffect(() => {
    if (cellsGroupRef.current) {
      cellsGroupRef.current.visible = visibleLayers.cells;
    }
    metasRef.current.forEach(({ mesh, system, mat }) => {
      mesh.visible = visibleLayers[system];
      if (!mesh.visible) return;
      if (system === 'shell') {
        const op = Math.max(0.03, 0.22 * (1 - peelAmount * 0.88));
        mat.transparent = true;
        mat.opacity = op;
        mat.depthWrite = false;
      } else if (system === 'muscle') {
        const op = Math.max(0.04, 1.0 - peelAmount * 0.96);
        mat.transparent = op < 0.98;
        mat.opacity = op;
        mat.depthWrite = op > 0.65;
      } else if (system === 'skeleton') {
        const op = Math.max(0.18, 1.0 - peelAmount * 0.72);
        mat.transparent = op < 0.98;
        mat.opacity = op;
        mat.depthWrite = op > 0.55;
      } else {
        mat.transparent = false;
        mat.opacity = 1.0;
        mat.depthWrite = true;
      }
    });
  }, [visibleLayers, peelAmount]);

  // Load real MRI-derived BodyParts3D / HuBMAP .GLB (or user custom .GLB)
  useEffect(() => {
    const root = atlasRootRef.current;
    const clipPlane = clipPlaneRef.current;
    const tex = texRef.current;
    if (!root || !clipPlane || !tex) return;

    const mySeq = ++loadSeqRef.current;
    const url = customGlbUrl || MODEL_URLS[bodySex];
    stateRef.current.onGlbStatus?.(customGlbUrl ? 'Loading custom .GLB…' : `Loading real 3D ${bodySex} atlas (7.6 MB)…`);

    // Dispose previous meshes cleanly
    while (root.children.length > 0) {
      root.remove(root.children[0]);
    }
    metasRef.current = [];
    heartMeshesRef.current = [];
    lungMeshesRef.current = [];
    nodeCentersRef.current.clear();
    // Preserve cell clickables
    const cellMeshes: THREE.Object3D[] = [];
    cellsGroupRef.current?.traverse((o) => {
      if (o instanceof THREE.Mesh && o.userData?.nodeId) cellMeshes.push(o);
    });
    clickableRef.current = cellMeshes;

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);

    loader.load(
      url,
      (gltf) => {
        if (mySeq !== loadSeqRef.current) return;
        const model = gltf.scene;

        // Normalize height to ~1.72m standing on y=0 if custom GLB
        const bbox = new THREE.Box3().setFromObject(model);
        const size = bbox.getSize(new THREE.Vector3());
        const center = bbox.getCenter(new THREE.Vector3());
        if (customGlbUrl && size.y > 0) {
          const s = 1.72 / size.y;
          model.scale.setScalar(s);
          model.position.set(-center.x * s, -bbox.min.y * s, -center.z * s);
        }

        const accum = new Map<string, THREE.Box3>();
        const clipPlanes = [clipPlane];

        model.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const parentName = obj.parent?.name || '';
          const system = classifyMeshSystem(obj.name, parentName);
          const nodeId = matchMeshToNodeId(obj.name);

          // Author physically-based tissue materials matching the reference look!
          let color = 0xd69a94;
          let roughness = 0.28;
          let clearcoat = 0.65;
          let bumpMap: THREE.Texture | null = tex.organBump;
          let bumpScale = 0.008;
          let emissive = 0x000000;
          let emissiveIntensity = 0.08;
          let map: THREE.Texture | null = null;
          let transparent = false;
          let opacity = 1.0;

          if (system === 'shell') {
            color = 0x62d4e2;
            roughness = 0.22;
            clearcoat = 0.85;
            bumpMap = null;
            transparent = true;
            opacity = 0.22;
          } else if (system === 'muscle') {
            color = 0xc24938;
            map = tex.muscleColor;
            bumpMap = tex.muscleBump;
            bumpScale = 0.015;
            roughness = 0.44;
            clearcoat = 0.28;
          } else if (system === 'skeleton') {
            color = 0xe2d2b5;
            map = tex.boneColor;
            bumpMap = tex.boneBump;
            bumpScale = 0.012;
            roughness = 0.58;
            clearcoat = 0.1;
          } else if (system === 'cartilage') {
            color = 0xc7e2e8;
            map = tex.cartilageColor;
            roughness = 0.2;
            clearcoat = 0.88;
            bumpMap = null;
          } else if (system === 'arteries') {
            color = 0xe63232;
            emissive = 0x6b1111;
            emissiveIntensity = 0.25;
            roughness = 0.2;
            clearcoat = 0.9;
            bumpMap = null;
          } else if (system === 'veins') {
            color = 0x2f7ae6;
            emissive = 0x102d66;
            emissiveIntensity = 0.22;
            roughness = 0.22;
            clearcoat = 0.85;
            bumpMap = null;
          } else if (system === 'nerves') {
            color = 0xf5c445;
            emissive = 0x73520c;
            emissiveIntensity = 0.35;
            roughness = 0.32;
            clearcoat = 0.4;
            bumpMap = null;
          } else if (system === 'lymph') {
            color = 0x34c759;
            emissive = 0x0b4f21;
            emissiveIntensity = 0.28;
            roughness = 0.26;
            clearcoat = 0.72;
          } else {
            // Specific organ colors
            const nm = obj.name.toLowerCase();
            if (nm.includes('heart')) { color = 0xc82333; emissive = 0x520c12; emissiveIntensity = 0.18; roughness = 0.2; clearcoat = 0.82; }
            else if (nm.includes('liver')) { color = 0x822b23; roughness = 0.22; clearcoat = 0.78; }
            else if (nm.includes('lung')) { color = 0xd68c9a; roughness = 0.4; clearcoat = 0.35; }
            else if (nm.includes('brain') || nm.includes('cerebell')) { color = 0xe0b2a8; roughness = 0.32; clearcoat = 0.6; }
            else if (nm.includes('kidney')) { color = 0x99352b; roughness = 0.22; clearcoat = 0.8; }
            else if (nm.includes('stomach')) { color = 0xd49f79; roughness = 0.3; clearcoat = 0.62; }
            else if (nm.includes('colon') || nm.includes('intestine') || nm.includes('appendix')) { color = 0xc98a7a; roughness = 0.36; clearcoat = 0.55; }
            else if (nm.includes('pancreas')) { color = 0xe8c568; roughness = 0.42; }
            else if (nm.includes('bladder')) { color = 0x2dd4bf; roughness = 0.24; clearcoat = 0.78; }
            else if (nm.includes('gallbladder')) { color = 0x3a9e52; roughness = 0.22; clearcoat = 0.8; }
            else if (nm.includes('eye')) { color = 0xf2f6f8; roughness = 0.08; clearcoat = 1.0; bumpMap = null; }
          }

          const mat = new THREE.MeshPhysicalMaterial({
            color,
            map,
            bumpMap,
            bumpScale,
            roughness,
            metalness: 0.03,
            clearcoat,
            clearcoatRoughness: 0.18,
            emissive,
            emissiveIntensity,
            transparent,
            opacity,
            depthWrite: !transparent,
            clippingPlanes: clipPlanes,
          });
          obj.material = mat;
          obj.userData = { nodeId, meshName: obj.name, system };

          if (system !== 'shell') {
            clickableRef.current.push(obj);
          }
          if (obj.name.toLowerCase().includes('heart')) heartMeshesRef.current.push(obj);
          if (obj.name.toLowerCase().includes('lung')) lungMeshesRef.current.push(obj);

          metasRef.current.push({ mesh: obj, system, nodeId, mat, baseEmissive: emissiveIntensity });

          if (nodeId) {
            const b = new THREE.Box3().setFromObject(obj);
            if (!accum.has(nodeId)) accum.set(nodeId, b.clone());
            else accum.get(nodeId)!.union(b);
          }
        });

        accum.forEach((b, id) => {
          const c = new THREE.Vector3();
          b.getCenter(c);
          nodeCentersRef.current.set(id, c);
        });

        root.add(model);

        // Apply current layer visibility & peel immediately
        metasRef.current.forEach(({ mesh, system, mat }) => {
          mesh.visible = visibleLayers[system];
          if (system === 'shell') {
            mat.opacity = Math.max(0.03, 0.22 * (1 - peelAmount * 0.88));
          } else if (system === 'muscle') {
            const op = Math.max(0.04, 1.0 - peelAmount * 0.96);
            mat.transparent = op < 0.98;
            mat.opacity = op;
            mat.depthWrite = op > 0.65;
          } else if (system === 'skeleton') {
            const op = Math.max(0.18, 1.0 - peelAmount * 0.72);
            mat.transparent = op < 0.98;
            mat.opacity = op;
            mat.depthWrite = op > 0.55;
          }
        });

        stateRef.current.onGlbStatus?.(
          customGlbUrl ? 'Custom .GLB Ready' : `BodyParts3D ${bodySex} · ${metasRef.current.length} real meshes`
        );
      },
      (prog) => {
        if (mySeq !== loadSeqRef.current) return;
        if (prog.total > 0) {
          const pct = Math.round((prog.loaded / prog.total) * 100);
          stateRef.current.onGlbStatus?.(`Downloading 3D anatomy… ${pct}%`);
        }
      },
      () => {
        if (mySeq !== loadSeqRef.current) return;
        stateRef.current.onGlbStatus?.('Failed to load GLB — check connection or upload local .GLB');
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bodySex, customGlbUrl, sceneReady]);

  // Main Three.js WebGL PMREM Studio Setup (runs once)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(260, container.clientWidth);
    const height = Math.max(260, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x041d22);
    scene.fog = new THREE.FogExp2(0x041d22, 0.085);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(35, width / height, 0.05, 50);
    camera.position.set(0.35, 1.05, 2.85);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.localClippingEnabled = true;
    rendererRef.current = renderer;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    // PMREM Studio HDRI Environment for wet/specular realism
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const clipPlane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0.42);
    clipPlaneRef.current = clipPlane;

    const tex = createTissueTextures();
    texRef.current = tex;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.45;
    controls.maxDistance = 6.5;
    controls.target.set(0.05, 0.9, 0);
    controls.update();
    controls.addEventListener('start', () => {
      desiredCamRef.current = null;
    });

    // Studio 3-point medical lighting
    scene.add(new THREE.HemisphereLight(0x88e8f2, 0x0a1c22, 0.9));
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.65);
    keyLight.position.set(2.5, 3.8, 3.2);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x4fd1e8, 1.45);
    rimLight.position.set(-2.8, 2.0, -2.5);
    scene.add(rimLight);
    const warmFill = new THREE.PointLight(0xf5a623, 0.55, 8);
    warmFill.position.set(1.4, 0.6, 2.0);
    scene.add(warmFill);

    // Subtle calibration floor ring (feet sit on y=0!)
    const grid = new THREE.PolarGridHelper(1.15, 12, 5, 64, 0x1e6c78, 0x0f373e);
    scene.add(grid);

    const atlasRoot = new THREE.Group();
    atlasRootRef.current = atlasRoot;
    scene.add(atlasRoot);
    setSceneReady((n) => n + 1);

    // Compact 3D Blood & Immune Cell Atlas column (CELLS 19–26) floating cleanly beside the real body
    const cellsGroup = new THREE.Group();
    cellsGroupRef.current = cellsGroup;
    scene.add(cellsGroup);
    const cellNodes = HUMAN_ATLAS_NODES.filter((n) => n.kind === 'CELL');
    cellNodes.forEach((node, idx) => {
      const y = 1.48 - idx * 0.145;
      const pos: [number, number, number] = [0.62, y, 0.02];
      const colorHex = new THREE.Color(node.color).getHex();
      const mat = new THREE.MeshPhysicalMaterial({
        color: colorHex,
        roughness: 0.2,
        clearcoat: 0.85,
        emissive: colorHex,
        emissiveIntensity: 0.2,
      });
      const mesh =
        node.id === 'erythrocytes'
          ? new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.012, 12, 24), mat)
          : node.id === 'platelets'
            ? new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), mat)
            : new THREE.Mesh(new THREE.IcosahedronGeometry(0.03, 2), mat);
      mesh.position.set(...pos);
      mesh.userData = { nodeId: node.id, meshName: node.name, system: 'cells' };
      cellsGroup.add(mesh);
      clickableRef.current.push(mesh);
      nodeCentersRef.current.set(node.id, new THREE.Vector3(...pos));
    });

    // Selection glowing halo
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.06, 0.075, 32),
      new THREE.MeshBasicMaterial({ color: 0xf5a623, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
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
      const visibleTargets = clickableRef.current.filter((o) => o.visible);
      const hits = raycaster.intersectObjects(visibleTargets, false);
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
        camera.position.lerp(desiredCamRef.current.pos, 0.085);
        controls.target.lerp(desiredCamRef.current.target, 0.085);
        if (camera.position.distanceTo(desiredCamRef.current.pos) < 0.015) {
          desiredCamRef.current = null;
        }
      }
      controls.update();

      // Subtle live 72 BPM heartbeat glow & gentle lung shimmer on real meshes
      if (st.livePhysio) {
        const beat = (t * 1.2) % 1;
        const pulse =
          Math.exp(-Math.pow((beat - 0.14) / 0.055, 2)) +
          0.6 * Math.exp(-Math.pow((beat - 0.28) / 0.045, 2));
        heartMeshesRef.current.forEach((m) => {
          const mat = m.material as THREE.MeshPhysicalMaterial;
          mat.emissiveIntensity = 0.2 + pulse * 0.55;
        });
        const breath = Math.sin(t * 1.15) * 0.08 + 0.08;
        lungMeshesRef.current.forEach((m) => {
          const mat = m.material as THREE.MeshPhysicalMaterial;
          mat.emissiveIntensity = 0.06 + breath;
        });
      }

      // Highlight selected anatomical organ meshes + halo
      metasRef.current.forEach((meta) => {
        if (!meta.nodeId) return;
        const isSel = meta.nodeId === st.selectedId;
        if (isSel) {
          meta.mat.emissiveIntensity = 0.45 + Math.sin(t * 5) * 0.16;
        } else if (!heartMeshesRef.current.includes(meta.mesh) && !lungMeshesRef.current.includes(meta.mesh)) {
          meta.mat.emissiveIntensity = st.filteredIds.has(meta.nodeId) ? meta.baseEmissive : 0.02;
        }
      });

      const activeCenter = nodeCentersRef.current.get(st.selectedId);
      if (activeCenter) {
        halo.visible = true;
        halo.position.copy(activeCenter);
        halo.lookAt(camera.position);
        halo.scale.setScalar(1 + Math.sin(t * 4) * 0.16);
      } else {
        halo.visible = false;
      }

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
