import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  Camera,
  Crosshair,
  Download,
  Eye,
  EyeOff,
  FileText,
  Film,
  Grid3x3,
  Maximize2,
  Minimize2,
  Palette,
  Pause,
  Pen,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import { HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';
import { getSpeciesOption, SPECIES_CATALOG, type SpeciesKey } from './organProteomeService';
import {
  loadCustomGLBFile,
  loadSpeciesGLBCached,
  type CameraKeyframe,
} from './speciesAssetCache';
import {
  ATLAS_RENDER_THEMES,
  downloadArtistGLBSpec,
  type AtlasRenderTheme,
} from './atlasThemes';
import {
  AtlasAnnotationCanvas,
  type AtlasAnnotationCanvasHandle,
} from './AtlasAnnotationCanvas';

export type AnimalSpeciesKey = Exclude<SpeciesKey, 'human'>;

interface SpeciesMeta3D {
  glbPath: string;
  triLabel: string;
  isDissected: boolean;
  rotY: number;
  camPos: [number, number, number];
  organs: Array<{ nodeId: string; label: string; pos: [number, number, number]; color: string }>;
}

const SPECIES_GLB_CONFIG: Record<AnimalSpeciesKey, SpeciesMeta3D> = {
  dog: {
    glbPath: '/atlas/models/dog.glb',
    triLabel: '18.7K TRIS',
    isDissected: true,
    rotY: Math.PI * 0.48,
    camPos: [1.1, 0.9, 4.1],
    organs: [
      { nodeId: 'brain', label: 'Brain', pos: [0.95, 0.92, 0.0], color: '#facc15' },
      { nodeId: 'lung', label: 'Lungs', pos: [0.22, 0.42, 0.14], color: '#fb7185' },
      { nodeId: 'heart', label: 'Heart (hERG)', pos: [0.36, 0.22, 0.12], color: '#f43f5e' },
      { nodeId: 'liver', label: 'Liver', pos: [-0.08, 0.24, 0.08], color: '#d97706' },
      { nodeId: 'kidney', label: 'Kidneys', pos: [-0.45, 0.38, 0.12], color: '#c084fc' },
      { nodeId: 'stomach', label: 'Stomach', pos: [-0.25, 0.18, -0.06], color: '#f59e0b' },
      { nodeId: 'colon', label: 'Intestine', pos: [-0.52, 0.16, 0.0], color: '#fb923c' },
      { nodeId: 'bonemarrow', label: 'Bone Marrow', pos: [-0.72, -0.18, 0.22], color: '#e5d5b7' },
    ],
  },
  rat: {
    glbPath: '/atlas/models/rat.glb',
    triLabel: '18.7K TRIS',
    isDissected: true,
    rotY: Math.PI * 0.48,
    camPos: [1.0, 0.9, 3.8],
    organs: [
      { nodeId: 'brain', label: 'Brain', pos: [0.78, 0.48, 0.0], color: '#facc15' },
      { nodeId: 'lung', label: 'Lungs', pos: [0.28, 0.24, 0.14], color: '#fb7185' },
      { nodeId: 'heart', label: 'Heart', pos: [0.36, 0.08, 0.08], color: '#f43f5e' },
      { nodeId: 'liver', label: 'Liver', pos: [0.02, 0.06, 0.08], color: '#d97706' },
      { nodeId: 'stomach', label: 'Stomach', pos: [-0.18, -0.02, 0.1], color: '#f59e0b' },
      { nodeId: 'kidney', label: 'Kidneys', pos: [-0.36, 0.18, 0.14], color: '#c084fc' },
      { nodeId: 'colon', label: 'Intestine', pos: [-0.42, -0.06, 0.0], color: '#fb923c' },
      { nodeId: 'spleen', label: 'Spleen', pos: [-0.52, 0.04, 0.18], color: '#a855f7' },
    ],
  },
  rabbit: {
    glbPath: '/atlas/models/rabbit.glb',
    triLabel: '19.6K TRIS',
    isDissected: true,
    rotY: Math.PI * 0.48,
    camPos: [1.0, 0.9, 3.9],
    organs: [
      { nodeId: 'brain', label: 'Brain', pos: [0.68, 0.56, 0.0], color: '#facc15' },
      { nodeId: 'lung', label: 'Lungs', pos: [0.22, 0.26, 0.16], color: '#fb7185' },
      { nodeId: 'heart', label: 'Heart', pos: [0.3, 0.06, 0.1], color: '#f43f5e' },
      { nodeId: 'liver', label: 'Liver', pos: [-0.04, 0.12, 0.08], color: '#d97706' },
      { nodeId: 'kidney', label: 'Kidneys', pos: [-0.42, 0.24, 0.18], color: '#c084fc' },
      { nodeId: 'stomach', label: 'Stomach', pos: [-0.22, 0.0, 0.12], color: '#f59e0b' },
      { nodeId: 'colon', label: 'Cecum / Colon', pos: [-0.44, -0.06, 0.0], color: '#fb923c' },
      { nodeId: 'bladder', label: 'Bladder', pos: [-0.66, -0.18, 0.0], color: '#fde047' },
    ],
  },
  zebrafish: {
    glbPath: '/atlas/models/zebrafish.glb',
    triLabel: '19.7K TRIS',
    isDissected: true,
    rotY: Math.PI * 0.48,
    camPos: [0.9, 0.7, 3.7],
    organs: [
      { nodeId: 'brain', label: 'Brain', pos: [0.74, 0.34, 0.0], color: '#facc15' },
      { nodeId: 'lung', label: 'Gills / Swim Bl.', pos: [0.46, 0.16, 0.16], color: '#fb7185' },
      { nodeId: 'heart', label: 'Heart', pos: [0.44, -0.12, 0.08], color: '#f43f5e' },
      { nodeId: 'liver', label: 'Liver', pos: [0.16, -0.06, 0.08], color: '#d97706' },
      { nodeId: 'kidney', label: 'Kidney', pos: [0.0, 0.22, 0.0], color: '#c084fc' },
      { nodeId: 'colon', label: 'Intestine', pos: [-0.2, -0.12, 0.0], color: '#fb923c' },
      { nodeId: 'aorta', label: 'Dorsal Aorta', pos: [-0.15, 0.26, 0.0], color: '#ef4444' },
    ],
  },
  mouse: {
    glbPath: '/atlas/models/mouse.glb',
    triLabel: '82.9K TRIS',
    isDissected: true,
    rotY: 0,
    camPos: [0.3, 2.25, 2.55],
    organs: [
      { nodeId: 'brain', label: 'Brain', pos: [0.8, 0.08, 0.0], color: '#2dd4bf' },
      { nodeId: 'lung', label: 'Lungs', pos: [0.22, 0.08, 0.0], color: '#f472b6' },
      { nodeId: 'heart', label: 'Heart', pos: [0.3, -0.02, 0.0], color: '#e11d48' },
      { nodeId: 'liver', label: 'Liver', pos: [-0.05, -0.02, 0.0], color: '#991b1b' },
      { nodeId: 'stomach', label: 'Stomach', pos: [-0.2, -0.06, 0.14], color: '#f59e0b' },
      { nodeId: 'spleen', label: 'Spleen', pos: [-0.32, 0.04, 0.16], color: '#9333ea' },
      { nodeId: 'kidney', label: 'Kidneys', pos: [-0.38, 0.06, 0.0], color: '#c084fc' },
      { nodeId: 'pancreas', label: 'Pancreas', pos: [-0.26, -0.05, -0.08], color: '#facc15' },
      { nodeId: 'bladder', label: 'Bladder', pos: [-0.72, -0.08, 0.0], color: '#38bdf8' },
      { nodeId: 'bonemarrow', label: 'Skeleton', pos: [0.0, 0.18, 0.0], color: '#e5d5b7' },
    ],
  },
  guinea_pig: {
    glbPath: '/atlas/models/guinea_pig.glb',
    triLabel: '19.6K TRIS',
    isDissected: false,
    rotY: Math.PI * 0.48,
    camPos: [1.0, 0.85, 3.7],
    organs: [
      { nodeId: 'brain', label: 'Brain', pos: [0.7, 0.36, 0.0], color: '#facc15' },
      { nodeId: 'lung', label: 'Lung / Trachea', pos: [0.24, 0.18, 0.16], color: '#fb7185' },
      { nodeId: 'heart', label: 'Heart', pos: [0.34, 0.0, 0.1], color: '#f43f5e' },
      { nodeId: 'liver', label: 'Liver', pos: [-0.02, 0.08, 0.1], color: '#d97706' },
      { nodeId: 'kidney', label: 'Kidneys', pos: [-0.38, 0.2, 0.18], color: '#c084fc' },
      { nodeId: 'stomach', label: 'Stomach', pos: [-0.18, -0.06, 0.14], color: '#f59e0b' },
      { nodeId: 'colon', label: 'Cecum / Ileum', pos: [-0.4, -0.08, 0.0], color: '#fb923c' },
      { nodeId: 'spleen', label: 'Spleen', pos: [-0.56, 0.06, 0.2], color: '#a855f7' },
    ],
  },
};

const KF_STORAGE_KEY = '19bench_m3_species_keyframes_v1';

interface SpeciesAtlasViewProps {
  species: AnimalSpeciesKey;
  selectedId: string;
  onSelectOrgan: (node: HumanAtlasNode) => void;
  onSwitchSpecies: (sp: SpeciesKey) => void;
  expanded: boolean;
  onToggleExpand: () => void;
  heightClass: string;
}

export const SpeciesAtlasView: React.FC<SpeciesAtlasViewProps> = ({
  species,
  selectedId,
  onSelectOrgan,
  onSwitchSpecies,
  expanded,
  onToggleExpand,
  heightClass,
}) => {
  const spMeta = getSpeciesOption(species);
  const cfg = SPECIES_GLB_CONFIG[species];

  const mountRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const modelRootRef = useRef<THREE.Object3D | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const loadedMeshesRef = useRef<THREE.Mesh[]>([]);
  const loadedMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, 0, -1), 5.0));
  const lerpGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const targetOpacityRef = useRef<number>(cfg.isDissected ? 1 : 0.72);
  const currentOpacityRef = useRef<number>(cfg.isDissected ? 1 : 0.72);
  const targetSliceRef = useRef<number>(5.0);
  const currentSliceRef = useRef<number>(5.0);
  const invalidateRef = useRef<() => void>(() => {});
  const beaconMeshesRef = useRef<Array<{ nodeId: string; mesh: THREE.Mesh; ring: THREE.Mesh }>>([]);
  const pinElsRef = useRef<Record<string, HTMLButtonElement | null>>({});
  const onSelectOrganRef = useRef(onSelectOrgan);
  onSelectOrganRef.current = onSelectOrgan;

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState<boolean>(false); // demand-driven by default so GPUs stay cool
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [showControls, setShowControls] = useState<boolean>(false);
  const [opacityPct, setOpacityPct] = useState<number>(cfg.isDissected ? 100 : 72);
  const [slicePct, setSlicePct] = useState<number>(100);
  const [showPins, setShowPins] = useState<boolean>(true);
  const [assetStats, setAssetStats] = useState<{ tris: string; named: number; customName?: string }>({
    tris: cfg.triLabel,
    named: 0,
  });
  const [keyframes, setKeyframes] = useState<CameraKeyframe[]>(() => {
    try {
      const raw = localStorage.getItem(`${KF_STORAGE_KEY}_${species}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [isReplaying, setIsReplaying] = useState<boolean>(false);
  const replayTimerRef = useRef<number | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const annotationRef = useRef<AtlasAnnotationCanvasHandle | null>(null);
  const [renderTheme, setRenderTheme] = useState<AtlasRenderTheme>('pbr');
  const [drawMode, setDrawMode] = useState<boolean>(false);
  const [meshLayers, setMeshLayers] = useState<Array<{ key: string; label: string }>>([]);
  const [hiddenMeshes, setHiddenMeshes] = useState<Record<string, boolean>>({});

  const activeThemeMeta = useMemo(
    () => ATLAS_RENDER_THEMES.find((t) => t.id === renderTheme) || ATLAS_RENDER_THEMES[0],
    [renderTheme]
  );

  // Apply BioRender / Sketch / Art View / Bio X-Ray lighting & shader overrides live
  useEffect(() => {
    const r = rendererRef.current;
    if (r) {
      r.toneMappingExposure = activeThemeMeta.exposure;
    }
    loadedMeshesRef.current.forEach((mesh) => {
      const mName = mesh.name || mesh.parent?.name || '';
      const isOuter = /skin|epiderm|shell/i.test(mName);
      const isBone = /bone|skeleton|skull|rib|femur/i.test(mName);
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        const sm = m as THREE.MeshStandardMaterial;
        if (!sm) return;
        sm.wireframe = wireframe || activeThemeMeta.wireOverlay;
        if (renderTheme === 'xray') {
          if (isBone) {
            sm.transparent = false;
            sm.opacity = 1;
            sm.emissive?.set('#67e8f9');
            sm.emissiveIntensity = 0.55;
            sm.depthWrite = true;
          } else if (isOuter) {
            sm.transparent = true;
            sm.opacity = 0.14;
            sm.emissive?.set('#0891b2');
            sm.emissiveIntensity = 0.35;
            sm.depthWrite = false;
          } else {
            sm.transparent = true;
            sm.opacity = 0.65;
            sm.emissive?.set('#0e7490');
            sm.emissiveIntensity = 0.28;
            sm.depthWrite = false;
          }
        } else if (renderTheme === 'art') {
          sm.emissive?.set(isOuter ? '#0b2a30' : isBone ? '#3d2808' : '#000000');
          sm.emissiveIntensity = isOuter ? 0.18 : isBone ? 0.22 : 0;
        } else if (mesh.userData.organId !== selectedId) {
          sm.emissive?.set('#000000');
          sm.emissiveIntensity = 0;
        }
        sm.needsUpdate = true;
      });
    });
    invalidateRef.current();
  }, [renderTheme, activeThemeMeta, wireframe, selectedId, loading, meshLayers.length]);

  // Apply per-organ visibility checklist toggles
  useEffect(() => {
    loadedMeshesRef.current.forEach((mesh) => {
      const key = mesh.name || mesh.uuid;
      mesh.visible = !hiddenMeshes[key];
    });
    invalidateRef.current();
  }, [hiddenMeshes]);

  const exportFigurePNG = () => {
    const r = rendererRef.current;
    if (!r) return;
    const glCanvas = r.domElement;
    const out = document.createElement('canvas');
    out.width = glCanvas.width;
    out.height = glCanvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return;

    // 1. Background theme fill
    ctx.fillStyle = activeThemeMeta.bgHex;
    ctx.fillRect(0, 0, out.width, out.height);

    // 2. Live 3D WebGL frame
    ctx.drawImage(glCanvas, 0, 0, out.width, out.height);

    // 3. User Sketch & Paint annotation overlay
    const annCanvas = annotationRef.current?.getCanvas();
    if (annCanvas && annCanvas.width > 0 && annCanvas.height > 0) {
      ctx.drawImage(annCanvas, 0, 0, out.width, out.height);
    }

    // 4. Clean publication figure watermark
    const isLight = renderTheme === 'biorender' || renderTheme === 'sketch';
    ctx.font = '600 13px "IBM Plex Mono", monospace';
    ctx.fillStyle = isLight ? 'rgba(15,23,42,0.82)' : 'rgba(245,166,35,0.92)';
    ctx.fillText(
      `19BENCH · ${spMeta.shortLabel.toUpperCase()} (${spMeta.scientific}) · ${activeThemeMeta.label.toUpperCase()} · ${assetStats.tris}`,
      16,
      out.height - 16
    );

    const a = document.createElement('a');
    a.href = out.toDataURL('image/png');
    a.download = `19bench_${species}_${renderTheme}_figure.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const selectedNode = useMemo(
    () => HUMAN_ATLAS_NODES.find((n) => n.id === selectedId) || HUMAN_ATLAS_NODES[0],
    [selectedId]
  );

  // Load species keyframes from localStorage when switching species
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`${KF_STORAGE_KEY}_${species}`);
      setKeyframes(raw ? JSON.parse(raw) : []);
    } catch {
      setKeyframes([]);
    }
    const initOp = cfg.isDissected ? 100 : 72;
    setOpacityPct(initOp);
    targetOpacityRef.current = initOp / 100;
    currentOpacityRef.current = initOp / 100;
    setSlicePct(100);
    targetSliceRef.current = 5.0;
    currentSliceRef.current = 5.0;
    setWireframe(false);
    setAssetStats({ tris: cfg.triLabel, named: 0 });
  }, [species, cfg.isDissected, cfg.triLabel]);

  // Sync auto-rotate & wake render loop
  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate;
    if (autoRotate) invalidateRef.current();
  }, [autoRotate]);

  // Sync damped opacity target
  useEffect(() => {
    targetOpacityRef.current = Math.max(0.1, Math.min(1, opacityPct / 100));
    invalidateRef.current();
  }, [opacityPct]);

  // Sync wireframe immediately
  useEffect(() => {
    loadedMaterialsRef.current.forEach((mat) => {
      mat.wireframe = wireframe;
      mat.needsUpdate = true;
    });
    invalidateRef.current();
  }, [wireframe]);

  // Sync damped sagittal slice target
  useEffect(() => {
    targetSliceRef.current = slicePct >= 99 ? 5.0 : -0.9 + (slicePct / 99) * 1.8;
    invalidateRef.current();
  }, [slicePct]);

  // Highlight selected beacon & any matching named mesh in amber (#F5A623)
  useEffect(() => {
    beaconMeshesRef.current.forEach(({ nodeId, mesh, ring }) => {
      const active = nodeId === selectedId;
      mesh.scale.setScalar(active ? 1.45 : 1.0);
      ring.scale.setScalar(active ? 1.65 : 1.0);
    });
    loadedMeshesRef.current.forEach((mesh) => {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      const isMatch = Boolean(mesh.userData.organId && mesh.userData.organId === selectedId);
      mats.forEach((m) => {
        const sm = m as THREE.MeshStandardMaterial;
        if (sm && 'emissive' in sm) {
          if (isMatch) {
            sm.emissive.set('#f5a623');
            sm.emissiveIntensity = 0.42;
          } else {
            sm.emissive.set('#000000');
            sm.emissiveIntensity = 0;
          }
        }
      });
    });
    invalidateRef.current();
  }, [selectedId, loading, assetStats.customName]);

  const attachLoadedAsset = useCallback(
    (root: THREE.Object3D, triCount: number, namedCount: number, customName?: string) => {
      const scene = sceneRef.current;
      if (!scene) return;

      // Dispose previous root if any
      if (modelRootRef.current) {
        scene.remove(modelRootRef.current);
        modelRootRef.current.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.geometry?.dispose();
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            mats.forEach((mt) => mt?.dispose());
          }
        });
      }

      loadedMeshesRef.current = [];
      loadedMaterialsRef.current = [];

      root.rotation.y = cfg.rotY;
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const scale = 2.6 / maxDim;
      root.scale.setScalar(scale);
      root.position.sub(center.multiplyScalar(scale));
      const scaledBox = new THREE.Box3().setFromObject(root);
      root.position.y += -0.68 - scaledBox.min.y;

      const isMultiOrgan = namedCount >= 3;
      const initOp = targetOpacityRef.current;
      const clipPlane = clipPlaneRef.current;

      root.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          loadedMeshesRef.current.push(mesh);
          const isOuterLayer = /skin|epiderm|shell/i.test(mesh.name || mesh.parent?.name || '');
          const isMuscle = /muscle/i.test(mesh.name || mesh.parent?.name || '');
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            const sm = m as THREE.MeshStandardMaterial;
            if (sm) {
              sm.clippingPlanes = [clipPlane];
              sm.side = THREE.DoubleSide;
              sm.wireframe = wireframe;
              if (isMultiOrgan) {
                // Keep real micro-CT internal organs 100% solid & crisp; peel only skin/muscle shells
                if (isOuterLayer) {
                  sm.transparent = true;
                  sm.opacity = Math.min(0.22, initOp * 0.28);
                  sm.depthWrite = false;
                  loadedMaterialsRef.current.push(sm);
                } else if (isMuscle) {
                  sm.transparent = true;
                  sm.opacity = Math.min(0.45, initOp * 0.55);
                  sm.depthWrite = false;
                  loadedMaterialsRef.current.push(sm);
                } else {
                  sm.transparent = false;
                  sm.opacity = 1;
                  sm.depthWrite = true;
                }
              } else {
                sm.transparent = initOp < 0.99;
                sm.opacity = initOp;
                sm.depthWrite = initOp > 0.55;
                loadedMaterialsRef.current.push(sm);
              }
            }
          });
        }
      });

      // Hide floating glowing dot beacons when real multi-organ meshes are present
      beaconMeshesRef.current.forEach(({ mesh, ring }) => {
        mesh.visible = !isMultiOrgan;
        ring.visible = !isMultiOrgan;
      });
      if (isMultiOrgan) {
        setShowPins(false);
      }

      const layersFound = loadedMeshesRef.current
        .filter((m) => Boolean(m.name))
        .map((m) => ({
          key: m.name,
          label: m.name
            .replace(/^(organ_|bone_|tissue_|vessel_|nerve_)/i, '')
            .replace(/_/g, ' ')
            .replace(/\b\w/g, (ch) => ch.toUpperCase()),
        }));
      setMeshLayers(layersFound);
      setHiddenMeshes({});

      scene.add(root);
      modelRootRef.current = root;
      setAssetStats({
        tris: `${(triCount / 1000).toFixed(1)}K TRIS`,
        named: namedCount,
        customName,
      });
      invalidateRef.current();
    },
    [cfg.rotY, wireframe]
  );

  // Main Demand-Driven Three.js Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      rendererRef.current = renderer;
    } catch {
      setLoadError('WebGL is unavailable in this browser.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    beaconMeshesRef.current = [];

    const width = container.clientWidth || 640;
    const height = Math.max(1, container.clientHeight || 420);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.22;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.localClippingEnabled = true;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 60);
    camera.position.set(...cfg.camPos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.1;
    controls.maxDistance = 9.0;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.0;
    controls.target.set(0, 0.15, 0);
    controls.update();
    controlsRef.current = controls;

    // Balanced medical-atlas lighting rig
    scene.add(new THREE.HemisphereLight('#e0f2fe', '#0f172a', 1.15));
    const keyLight = new THREE.DirectionalLight('#fff8eb', 2.1);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight('#38bdf8', 0.9);
    fillLight.position.set(-5, 3, -3);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight('#f5a623', 0.75);
    rimLight.position.set(0, -2, -5);
    scene.add(rimLight);

    // Calibrated polar floor ring
    const floorGroup = new THREE.Group();
    floorGroup.position.y = -0.92;
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.75, 1.78, 72),
      new THREE.MeshBasicMaterial({ color: '#f5a623', transparent: true, opacity: 0.32, side: THREE.DoubleSide })
    );
    outerRing.rotation.x = -Math.PI / 2;
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.07, 72),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.2, side: THREE.DoubleSide })
    );
    innerRing.rotation.x = -Math.PI / 2;
    const grid = new THREE.PolarGridHelper(1.75, 8, 3, 64, '#1e3a4c', '#122836');
    const gMat = grid.material as THREE.Material;
    gMat.transparent = true;
    gMat.opacity = 0.28;
    floorGroup.add(outerRing, innerRing, grid);
    scene.add(floorGroup);

    // 3D organ marker beacons
    const beaconGroup = new THREE.Group();
    cfg.organs.forEach((org) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.052, 14, 10),
        new THREE.MeshStandardMaterial({
          color: org.color,
          emissive: org.color,
          emissiveIntensity: 0.85,
          roughness: 0.2,
          depthTest: false,
          transparent: true,
          opacity: 0.9,
        })
      );
      m.position.set(...org.pos);
      m.renderOrder = 20;

      const r = new THREE.Mesh(
        new THREE.RingGeometry(0.072, 0.094, 24),
        new THREE.MeshBasicMaterial({
          color: org.color,
          side: THREE.DoubleSide,
          depthTest: false,
          transparent: true,
          opacity: 0.65,
        })
      );
      r.position.set(...org.pos);
      r.renderOrder = 19;

      beaconGroup.add(m, r);
      beaconMeshesRef.current.push({ nodeId: org.nodeId, mesh: m, ring: r });
    });
    scene.add(beaconGroup);

    // Demand-driven animation loop (sleeps cleanly when settled, zero React setState per frame)
    let rafId = 0;
    let disposed = false;
    const proj = new THREE.Vector3();

    const updatePins = () => {
      const cw = renderer.domElement.clientWidth;
      const ch = renderer.domElement.clientHeight;
      cfg.organs.forEach((org) => {
        const el = pinElsRef.current[org.nodeId];
        if (!el) return;
        proj.set(...org.pos).project(camera);
        if (proj.z > 1 || proj.z < -1) {
          el.style.opacity = '0';
          return;
        }
        const x = (proj.x * 0.5 + 0.5) * cw;
        const y = (-proj.y * 0.5 + 0.5) * ch;
        el.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px)`;
        el.style.opacity = '1';
      });
    };

    const renderFrame = () => {
      if (disposed) return;
      rafId = 0;

      let needsMoreFrames = false;

      // Damped opacity interpolation
      const opDiff = targetOpacityRef.current - currentOpacityRef.current;
      if (Math.abs(opDiff) > 0.004) {
        currentOpacityRef.current += opDiff * 0.18;
        const op = currentOpacityRef.current;
        loadedMaterialsRef.current.forEach((mat) => {
          mat.transparent = op < 0.99;
          mat.opacity = op;
          mat.depthWrite = op > 0.55;
        });
        needsMoreFrames = true;
      }

      // Damped sagittal slice plane interpolation
      const sliceDiff = targetSliceRef.current - currentSliceRef.current;
      if (Math.abs(sliceDiff) > 0.006) {
        currentSliceRef.current += sliceDiff * 0.18;
        clipPlaneRef.current.constant = currentSliceRef.current;
        needsMoreFrames = true;
      }

      // Damped camera lerp
      const goal = lerpGoalRef.current;
      if (goal) {
        camera.position.lerp(goal.pos, 0.12);
        controls.target.lerp(goal.target, 0.12);
        if (camera.position.distanceTo(goal.pos) < 0.02 && controls.target.distanceTo(goal.target) < 0.02) {
          camera.position.copy(goal.pos);
          controls.target.copy(goal.target);
          lerpGoalRef.current = null;
        } else {
          needsMoreFrames = true;
        }
      }

      // Billboard beacons
      beaconMeshesRef.current.forEach(({ ring }) => {
        ring.quaternion.copy(camera.quaternion);
      });

      const changed = controls.update();
      if (changed || controls.autoRotate) {
        needsMoreFrames = true;
      }

      renderer.render(scene, camera);
      updatePins();

      if (needsMoreFrames) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const invalidate = () => {
      if (disposed || rafId !== 0) return;
      rafId = requestAnimationFrame(renderFrame);
    };
    invalidateRef.current = invalidate;

    const onControlChange = () => invalidate();
    const onControlStart = () => {
      lerpGoalRef.current = null;
      invalidate();
    };
    controls.addEventListener('change', onControlChange);
    controls.addEventListener('start', onControlStart);

    // Raycasted picking for named-layer Blender .GLB meshes (userData.organId)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const handlePointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      const namedMeshes = loadedMeshesRef.current.filter((m) => Boolean(m.userData.organId));
      if (namedMeshes.length === 0) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(namedMeshes, false);
      if (hits.length > 0) {
        const organId = hits[0].object.userData.organId as string;
        const found = HUMAN_ATLAS_NODES.find((n) => n.id === organId);
        if (found) {
          onSelectOrganRef.current(found);
          invalidate();
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Load cached GLB (0ms on revisit!)
    loadSpeciesGLBCached(cfg.glbPath)
      .then((asset) => {
        if (disposed) return;
        attachLoadedAsset(asset.scene, asset.triangleCount, asset.namedOrganMeshes);
        setLoading(false);
        invalidate();
      })
      .catch((err) => {
        if (disposed) return;
        console.error('Failed to load GLB:', cfg.glbPath, err);
        setLoadError(`Could not load 3D model (${cfg.glbPath}).`);
        setLoading(false);
      });

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = Math.max(1, container.clientHeight || 420);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      invalidate();
    });
    ro.observe(container);

    // Render initial frame
    invalidate();

    return () => {
      disposed = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (replayTimerRef.current) window.clearTimeout(replayTimerRef.current);
      ro.disconnect();
      controls.removeEventListener('change', onControlChange);
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      if (modelRootRef.current) {
        modelRootRef.current.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.geometry?.dispose();
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            mats.forEach((mt) => mt?.dispose());
          }
        });
        modelRootRef.current = null;
      }
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [species]);

  const handleUploadCustomGLB = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLoading(true);
    setLoadError(null);
    try {
      const asset = await loadCustomGLBFile(file);
      attachLoadedAsset(asset.scene, asset.triangleCount, asset.namedOrganMeshes, file.name);
    } catch {
      setLoadError(`Invalid .GLB file: ${file.name}`);
    } finally {
      setLoading(false);
      e.target.value = '';
    }
  };

  const setCameraPreset = (preset: 'lateral' | 'dorsal' | 'anterior' | 'focus' | 'reset') => {
    if (preset === 'reset' || preset === 'lateral') {
      lerpGoalRef.current = {
        pos: new THREE.Vector3(...cfg.camPos),
        target: new THREE.Vector3(0, 0.15, 0),
      };
      if (preset === 'reset') {
        setOpacityPct(cfg.isDissected ? 100 : 72);
        setSlicePct(100);
        setWireframe(false);
        setAutoRotate(false);
      }
    } else if (preset === 'dorsal') {
      setAutoRotate(false);
      lerpGoalRef.current = { pos: new THREE.Vector3(0, 4.1, 0.4), target: new THREE.Vector3(0, 0.15, 0) };
    } else if (preset === 'anterior') {
      setAutoRotate(false);
      lerpGoalRef.current = { pos: new THREE.Vector3(4.0, 0.65, 0.35), target: new THREE.Vector3(0, 0.15, 0) };
    } else if (preset === 'focus') {
      const org = cfg.organs.find((o) => o.nodeId === selectedId);
      if (org) {
        setAutoRotate(false);
        const target = new THREE.Vector3(...org.pos);
        lerpGoalRef.current = { target, pos: target.clone().add(new THREE.Vector3(0.4, 0.35, 1.9)) };
      }
    }
    invalidateRef.current();
  };

  const handleOrganClick = (nodeId: string) => {
    const found = HUMAN_ATLAS_NODES.find((n) => n.id === nodeId);
    const org = cfg.organs.find((o) => o.nodeId === nodeId);
    if (found) onSelectOrgan(found);
    if (org) {
      setAutoRotate(false);
      const target = new THREE.Vector3(...org.pos);
      lerpGoalRef.current = { target, pos: target.clone().add(new THREE.Vector3(0.4, 0.35, 1.9)) };
      invalidateRef.current();
    }
  };

  const saveKeyframe = () => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const kf: CameraKeyframe = {
      id: `KF-${Date.now()}`,
      label: `KF ${keyframes.length + 1} · ${selectedNode.name}`,
      camPos: [Number(cam.position.x.toFixed(2)), Number(cam.position.y.toFixed(2)), Number(cam.position.z.toFixed(2))],
      target: [Number(ctrl.target.x.toFixed(2)), Number(ctrl.target.y.toFixed(2)), Number(ctrl.target.z.toFixed(2))],
      opacityPct,
      slicePct,
      organId: selectedId,
      timestamp: new Date().toISOString(),
    };
    const next = [...keyframes, kf];
    setKeyframes(next);
    try {
      localStorage.setItem(`${KF_STORAGE_KEY}_${species}`, JSON.stringify(next));
    } catch {
      /* ignore quota */
    }
  };

  const replayKeyframes = () => {
    if (keyframes.length === 0 || isReplaying) return;
    setAutoRotate(false);
    setIsReplaying(true);
    const step = (idx: number) => {
      if (idx >= keyframes.length) {
        setIsReplaying(false);
        return;
      }
      const kf = keyframes[idx];
      lerpGoalRef.current = {
        pos: new THREE.Vector3(...kf.camPos),
        target: new THREE.Vector3(...kf.target),
      };
      setOpacityPct(kf.opacityPct);
      setSlicePct(kf.slicePct);
      const found = HUMAN_ATLAS_NODES.find((n) => n.id === kf.organId);
      if (found) onSelectOrgan(found);
      invalidateRef.current();
      replayTimerRef.current = window.setTimeout(() => step(idx + 1), 1600);
    };
    step(0);
  };

  const clearKeyframes = () => {
    if (replayTimerRef.current) window.clearTimeout(replayTimerRef.current);
    setIsReplaying(false);
    setKeyframes([]);
    try {
      localStorage.removeItem(`${KF_STORAGE_KEY}_${species}`);
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      className={`relative w-full overflow-hidden border border-[#1E2E3F] ${heightClass} ${
        expanded ? 'min-h-[600px]' : ''
      }`}
      style={{
        backgroundImage: activeThemeMeta.bgCss,
      }}
    >
      {/* Hidden Custom Named-Layer GLB File Picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf"
        onChange={handleUploadCustomGLB}
        className="hidden"
      />

      {/* WebGL Three.js Canvas Mount */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Interactive Sketch & Paint 2D Annotation Overlay */}
      <AtlasAnnotationCanvas
        ref={annotationRef}
        active={drawMode}
        isLightTheme={renderTheme === 'biorender' || renderTheme === 'sketch'}
      />

      {/* 3D-Projected Interactive Organ Pins */}
      {showPins && !loading && !loadError && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
          {cfg.organs.map((org) => {
            const active = org.nodeId === selectedId;
            return (
              <button
                key={org.nodeId}
                type="button"
                ref={(el) => {
                  pinElsRef.current[org.nodeId] = el;
                }}
                onClick={() => handleOrganClick(org.nodeId)}
                className={`pointer-events-auto absolute top-0 left-0 flex items-center gap-1 px-1.5 py-0.5 text-[9px] font-mono border transition-colors whitespace-nowrap ${
                  active
                    ? 'border-[#F5A623] bg-[#2D1F0B]/95 text-[#F5A623] font-semibold shadow-lg z-20'
                    : 'border-cyan-500/40 bg-[#05131E]/85 text-slate-200 hover:border-[#F5A623] hover:text-[#F5A623]'
                }`}
                style={{ willChange: 'transform, opacity' }}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: org.color }} />
                {org.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Loading Indicator */}
      {loading && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#040B12]/70 gap-2">
          <div className="w-7 h-7 border-2 border-[#F5A623]/30 border-t-[#F5A623] rounded-full animate-spin" />
          <div className="text-[10px] font-mono text-cyan-200">
            Loading 3D GLB ({spMeta.shortLabel} · {assetStats.tris})…
          </div>
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#040B12]/90 text-xs font-mono text-amber-300 px-4 text-center">
          {loadError}
        </div>
      )}

      {/* Top Left Species Header */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5 flex-wrap max-w-[50%]">
        <button
          type="button"
          onClick={() => onSwitchSpecies('human')}
          className="pointer-events-auto flex items-center gap-1 px-2 py-1 text-[10px] font-mono border border-[#2C4558] bg-[#071520]/90 text-cyan-200 hover:border-[#F5A623] hover:text-[#F5A623]"
        >
          <ArrowLeft className="w-3 h-3" />
          Human 3D
        </button>
        <div className="px-2 py-1 bg-[#071520]/88 border border-[#1F3545] text-[10px] font-mono">
          <span className="text-[#F5A623] font-semibold">{spMeta.shortLabel.toUpperCase()}</span>
          <span className="text-slate-400 italic ml-1.5">{spMeta.scientific}</span>
        </div>
      </div>

      {/* Top Right Controls */}
      <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1 flex-wrap justify-end">
        <button
          type="button"
          onClick={() => setDrawMode((d) => !d)}
          className={`flex items-center gap-1 px-2 py-1 text-[10px] font-mono border ${
            drawMode
              ? 'border-[#F5A623] bg-[#2D1F0B] text-[#F5A623]'
              : 'border-[#253B4B] bg-[#071520]/90 text-slate-200 hover:border-[#F5A623]'
          }`}
          title="Sketch, paint, arrows & text labels directly over 3D view"
        >
          <Pen className="w-3 h-3" />
          Draw
        </button>
        <button
          type="button"
          onClick={exportFigurePNG}
          className="flex items-center gap-1 px-2 py-1 text-[10px] font-mono border border-emerald-500/50 bg-emerald-950/70 text-emerald-200 hover:border-[#F5A623] hover:text-[#F5A623]"
          title="Export publication figure PNG (3D + annotations + title)"
        >
          <Download className="w-3 h-3" />
          PNG
        </button>
        <button
          type="button"
          onClick={() => setShowControls((v) => !v)}
          className={`flex items-center gap-1 px-2 py-1 text-[10px] font-mono border ${
            showControls
              ? 'border-[#F5A623] bg-[#2D1F0B] text-[#F5A623]'
              : 'border-[#253B4B] bg-[#071520]/90 text-slate-200 hover:border-[#F5A623]'
          }`}
          title="Peel/X-Ray opacity, Sagittal slice, Keyframes & Custom .GLB import"
        >
          <SlidersHorizontal className="w-3 h-3" />
          View
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('lateral')}
          className="px-1.5 py-1 text-[9.5px] font-mono border border-[#253B4B] bg-[#071520]/90 text-slate-300 hover:border-[#F5A623]"
        >
          LAT
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('dorsal')}
          className="px-1.5 py-1 text-[9.5px] font-mono border border-[#253B4B] bg-[#071520]/90 text-slate-300 hover:border-[#F5A623]"
        >
          DOR
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('anterior')}
          className="px-1.5 py-1 text-[9.5px] font-mono border border-[#253B4B] bg-[#071520]/90 text-slate-300 hover:border-[#F5A623]"
        >
          ANT
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('focus')}
          className="flex items-center gap-1 px-1.5 py-1 text-[9.5px] font-mono border border-[#F5A623]/60 bg-[#2A1D0A]/90 text-[#F5A623]"
          title={`Zoom into ${selectedNode.name}`}
        >
          <Crosshair className="w-3 h-3" />
          Focus
        </button>
        <button
          type="button"
          onClick={() => setAutoRotate((a) => !a)}
          className={`px-1.5 py-1 text-[9.5px] font-mono border ${
            autoRotate
              ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300'
              : 'border-[#253B4B] bg-[#071520]/90 text-slate-300'
          }`}
          title="Toggle continuous 360° turntable (idle sleeps GPU when off)"
        >
          {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('reset')}
          className="p-1 border border-[#253B4B] bg-[#071520]/90 text-slate-300 hover:border-[#F5A623]"
          title="Reset camera & shaders"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex items-center gap-1 px-2 py-1 text-[10px] font-mono border border-[#253B4B] bg-[#071520]/90 text-slate-200 hover:border-[#F5A623]"
        >
          {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          {expanded ? 'Shrink' : 'Expand'}
        </button>
      </div>

      {/* Collapsible Shader, Slice, Custom GLB & Keyframe Drawer */}
      {showControls && (
        <div className="absolute top-12 left-2.5 z-20 w-[212px] bg-[#06121C]/95 border border-[#23394A] p-2.5 space-y-2.5 text-[10px] font-mono shadow-xl">
          <div>
            <div className="flex justify-between text-[9px] text-slate-300 mb-0.5">
              <span>X-Ray / Peel</span>
              <span className="text-[#F5A623]">{opacityPct}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              value={opacityPct}
              onChange={(e) => setOpacityPct(Number(e.target.value))}
              className="w-full accent-[#F5A623] h-1 cursor-pointer"
            />
          </div>
          <div>
            <div className="flex justify-between text-[9px] text-slate-300 mb-0.5">
              <span>Sagittal Slice</span>
              <span className="text-cyan-300">{slicePct >= 99 ? 'Full' : `${slicePct}%`}</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={slicePct}
              onChange={(e) => setSlicePct(Number(e.target.value))}
              className="w-full accent-cyan-400 h-1 cursor-pointer"
            />
          </div>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setWireframe((w) => !w)}
              className={`flex-1 flex items-center justify-center gap-1 py-1 border text-[9px] ${
                wireframe
                  ? 'border-[#F5A623] bg-[#2D1F0B] text-[#F5A623]'
                  : 'border-[#23394A] bg-[#0A1A26] text-slate-300'
              }`}
            >
              <Grid3x3 className="w-3 h-3" />
              Wire
            </button>
            <button
              type="button"
              onClick={() => setShowPins((p) => !p)}
              className={`flex-1 py-1 border text-[9px] ${
                showPins
                  ? 'border-cyan-400/70 bg-cyan-950/60 text-cyan-200'
                  : 'border-[#23394A] bg-[#0A1A26] text-slate-400'
              }`}
            >
              Pins {showPins ? 'ON' : 'OFF'}
            </button>
          </div>

          {/* Scientific Render Theme Switcher */}
          <div className="pt-2 border-t border-[#1B2D3D] space-y-1.5">
            <div className="flex items-center gap-1 text-[9px] text-[#F5A623]">
              <Palette className="w-3 h-3" />
              Render Theme / Art View
            </div>
            <div className="grid grid-cols-2 gap-1">
              {ATLAS_RENDER_THEMES.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setRenderTheme(th.id)}
                  title={th.hint}
                  className={`px-1.5 py-0.5 text-[8.5px] border text-left truncate ${
                    renderTheme === th.id
                      ? 'border-[#F5A623] bg-[#2D1F0B] text-[#F5A623] font-semibold'
                      : 'border-[#23394A] bg-[#0A1A26] text-slate-300 hover:border-cyan-400'
                  }`}
                >
                  {th.label}
                </button>
              ))}
            </div>
          </div>

          {/* Live Per-Organ Visibility Checklist (for Digimouse & custom Blender GLBs) */}
          {meshLayers.length > 1 && (
            <div className="pt-2 border-t border-[#1B2D3D] space-y-1">
              <div className="flex items-center justify-between text-[9px] text-cyan-300">
                <span>Organ Layers ({meshLayers.length})</span>
                <button
                  type="button"
                  onClick={() => setHiddenMeshes({})}
                  className="text-slate-400 hover:text-[#F5A623]"
                >
                  All On
                </button>
              </div>
              <div className="max-h-28 overflow-y-auto space-y-0.5 pr-0.5">
                {meshLayers.map((ml) => {
                  const isHidden = Boolean(hiddenMeshes[ml.key]);
                  return (
                    <button
                      key={ml.key}
                      type="button"
                      onClick={() =>
                        setHiddenMeshes((prev) => ({ ...prev, [ml.key]: !prev[ml.key] }))
                      }
                      className={`w-full flex items-center justify-between px-1.5 py-0.5 border text-[8.5px] ${
                        isHidden
                          ? 'border-[#152430] bg-[#050E16] text-slate-500'
                          : 'border-[#2B4659] bg-[#0B2030] text-slate-100'
                      }`}
                    >
                      <span className="truncate">{ml.label}</span>
                      {isHidden ? (
                        <EyeOff className="w-2.5 h-2.5 shrink-0 text-slate-600" />
                      ) : (
                        <Eye className="w-2.5 h-2.5 shrink-0 text-cyan-300" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Blender Named-Layer GLB Import & Artist Spec */}
          <div className="pt-2 border-t border-[#1B2D3D] space-y-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-1.5 py-1 border border-cyan-500/40 bg-[#082030] text-cyan-200 hover:border-[#F5A623] hover:text-[#F5A623] text-[9px]"
            >
              <Upload className="w-3 h-3" />
              Import Named-Layer .GLB
            </button>
            <button
              type="button"
              onClick={downloadArtistGLBSpec}
              className="w-full flex items-center justify-center gap-1.5 py-1 border border-[#2B4659] bg-[#071520] text-slate-300 hover:border-[#F5A623] hover:text-[#F5A623] text-[8.5px]"
              title="Download Blender naming, compression & license spec"
            >
              <FileText className="w-3 h-3" />
              Download .GLB Artist Spec
            </button>
          </div>

          {/* Keyframe Capture / Replay for RUN-M3-k */}
          <div className="pt-2 border-t border-[#1B2D3D] space-y-1.5">
            <div className="flex items-center justify-between text-[9px] text-[#F5A623]">
              <span className="flex items-center gap-1">
                <Film className="w-3 h-3" />
                Keyframes ({keyframes.length})
              </span>
              {keyframes.length > 0 && (
                <button type="button" onClick={clearKeyframes} className="text-slate-500 hover:text-rose-400">
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={saveKeyframe}
                className="flex-1 flex items-center justify-center gap-1 py-1 border border-[#F5A623]/50 bg-[#2A1C0A] text-[#F5A623] hover:bg-[#3A270D] text-[9px]"
              >
                <Camera className="w-3 h-3" />
                Save
              </button>
              <button
                type="button"
                disabled={keyframes.length === 0 || isReplaying}
                onClick={replayKeyframes}
                className="flex-1 py-1 border border-emerald-500/40 bg-emerald-950/50 text-emerald-200 disabled:opacity-40 text-[9px]"
              >
                {isReplaying ? 'Playing…' : 'Replay'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Organ Chips + Species Bar + Provenance */}
      <div className="absolute bottom-2 left-2.5 right-2.5 z-20 flex flex-col gap-1.5 pointer-events-none">
        <div className="flex items-center gap-1 flex-wrap pointer-events-auto">
          {cfg.organs.map((org) => {
            const active = org.nodeId === selectedId;
            return (
              <button
                key={org.nodeId}
                type="button"
                onClick={() => handleOrganClick(org.nodeId)}
                className={`px-1.5 py-0.5 text-[9.5px] font-mono border transition-colors ${
                  active
                    ? 'border-[#F5A623] bg-[#2E1F0A] text-[#F5A623] font-semibold'
                    : 'border-[#1E3342] bg-[#06131E]/88 text-slate-300 hover:border-cyan-400 hover:text-cyan-200'
                }`}
              >
                {org.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="pointer-events-auto flex items-center gap-1 flex-wrap">
            {SPECIES_CATALOG.filter((s) => s.key !== 'human').map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => onSwitchSpecies(s.key)}
                className={`px-1.5 py-0.5 text-[9px] font-mono border ${
                  s.key === species
                    ? 'border-[#F5A623] bg-[#2A1C0A] text-[#F5A623]'
                    : 'border-[#1D303F] bg-[#06131E]/85 text-slate-400 hover:text-slate-200'
                }`}
              >
                {s.shortLabel}
              </button>
            ))}
          </div>
          <div className="px-2 py-0.5 text-[9px] font-mono bg-[#06131E]/88 border border-[#1B2F3D] text-cyan-300">
            {assetStats.customName
              ? `CUSTOM GLB · ${assetStats.named} NAMED MESHES`
              : species === 'mouse'
                ? `DIGIMOUSE MICRO-CT ATLAS (USC, CC BY-SA 4.0) · ${assetStats.named} ORGANS`
                : cfg.isDissected
                  ? 'CC0 3D ANATOMY GLB'
                  : 'CC0 3D SHELL + PINS'}{' '}
            · <span className="text-[#F5A623]">{assetStats.tris}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
