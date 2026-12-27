import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ArrowLeft,
  Crosshair,
  Grid3x3,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';
import { getSpeciesOption, SPECIES_CATALOG, type SpeciesKey } from './organProteomeService';

export type AnimalSpeciesKey = Exclude<SpeciesKey, 'human'>;

interface SpeciesMeta3D {
  glbPath: string;
  triLabel: string;
  isDissected: boolean;
  rotY: number; // default facing angle so head points slightly right-front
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
    triLabel: '19.2K TRIS',
    isDissected: false,
    rotY: Math.PI * 0.48,
    camPos: [1.0, 0.85, 3.7],
    organs: [
      { nodeId: 'brain', label: 'Brain', pos: [0.68, 0.42, 0.0], color: '#facc15' },
      { nodeId: 'lung', label: 'Lungs', pos: [0.22, 0.18, 0.12], color: '#fb7185' },
      { nodeId: 'heart', label: 'Heart', pos: [0.3, 0.06, 0.08], color: '#f43f5e' },
      { nodeId: 'liver', label: 'Liver', pos: [0.0, 0.08, 0.06], color: '#d97706' },
      { nodeId: 'kidney', label: 'Kidneys', pos: [-0.28, 0.2, 0.12], color: '#c084fc' },
      { nodeId: 'stomach', label: 'Stomach', pos: [-0.18, -0.02, 0.1], color: '#f59e0b' },
      { nodeId: 'colon', label: 'Intestine', pos: [-0.36, -0.08, 0.0], color: '#fb923c' },
      { nodeId: 'spleen', label: 'Spleen', pos: [-0.46, 0.08, 0.16], color: '#a855f7' },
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
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const loadedMaterialsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, 0, -1), 5.0));
  const lerpGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const beaconMeshesRef = useRef<Array<{ nodeId: string; mesh: THREE.Mesh; ring: THREE.Mesh }>>([]);
  const pinElsRef = useRef<Record<string, HTMLButtonElement | null>>({});

  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [showControls, setShowControls] = useState<boolean>(false);
  const [opacityPct, setOpacityPct] = useState<number>(cfg.isDissected ? 100 : 72);
  const [slicePct, setSlicePct] = useState<number>(100);
  const [showPins, setShowPins] = useState<boolean>(true);

  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const selectedNode = useMemo(
    () => HUMAN_ATLAS_NODES.find((n) => n.id === selectedId) || HUMAN_ATLAS_NODES[0],
    [selectedId]
  );

  // Reset opacity default when switching species
  useEffect(() => {
    setOpacityPct(cfg.isDissected ? 100 : 72);
    setSlicePct(100);
    setWireframe(false);
  }, [species, cfg.isDissected]);

  // Sync auto-rotate
  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  // Sync material opacity & wireframe
  useEffect(() => {
    const op = Math.max(0.08, Math.min(1, opacityPct / 100));
    loadedMaterialsRef.current.forEach((mat) => {
      mat.wireframe = wireframe;
      mat.transparent = op < 0.99;
      mat.opacity = op;
      mat.depthWrite = op > 0.55;
      mat.needsUpdate = true;
    });
  }, [opacityPct, wireframe, loading]);

  // Sync sagittal clipping plane
  useEffect(() => {
    clipPlaneRef.current.constant = slicePct >= 99 ? 5.0 : -0.9 + (slicePct / 99) * 1.8;
  }, [slicePct]);

  // Highlight active beacon
  useEffect(() => {
    beaconMeshesRef.current.forEach(({ nodeId, mesh, ring }) => {
      const active = nodeId === selectedId;
      const scale = active ? 1.45 : 1.0;
      mesh.scale.setScalar(scale);
      ring.scale.setScalar(active ? 1.7 : 1.0);
    });
  }, [selectedId, loading]);

  // Main Three.js GLTFLoader Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setLoadError('WebGL is unavailable in this browser.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);
    loadedMaterialsRef.current = [];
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

    // Studio HDRI reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.05, 60);
    camera.position.set(...cfg.camPos);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.1;
    controls.maxDistance = 9.0;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.05;
    controls.target.set(0, 0.15, 0);
    controls.update();
    controlsRef.current = controls;

    const stopLerp = () => {
      lerpGoalRef.current = null;
    };
    controls.addEventListener('start', stopLerp);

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

    // 3D organ marker beacons (visible inside translucent X-ray / peel mode or hovering)
    const beaconGroup = new THREE.Group();
    cfg.organs.forEach((org) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 16, 12),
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
        new THREE.RingGeometry(0.075, 0.098, 24),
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

    // Load real sculpted CC0 .glb model
    let disposed = false;
    let gltfRoot: THREE.Object3D | null = null;
    const loader = new GLTFLoader();
    loader.load(
      cfg.glbPath,
      (gltf) => {
        if (disposed) return;
        const root = gltf.scene;
        gltfRoot = root;

        // Normalize orientation & bounding box so every species sits neatly on the stage
        root.rotation.y = cfg.rotY;
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 2.35 / maxDim;
        root.scale.setScalar(scale);
        root.position.sub(center.multiplyScalar(scale));
        // Seat bottom cleanly on floor ring y = -0.92
        const scaledBox = new THREE.Box3().setFromObject(root);
        root.position.y += -0.9 - scaledBox.min.y;

        const initOp = (cfg.isDissected ? 100 : 72) / 100;
        const clipPlane = clipPlaneRef.current;

        root.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            mats.forEach((m) => {
              const sm = m as THREE.MeshStandardMaterial;
              if (sm) {
                sm.clippingPlanes = [clipPlane];
                sm.side = THREE.DoubleSide;
                sm.transparent = initOp < 0.99;
                sm.opacity = initOp;
                sm.depthWrite = initOp > 0.55;
                loadedMaterialsRef.current.push(sm);
              }
            });
          }
        });

        scene.add(root);
        setLoading(false);
      },
      undefined,
      (err) => {
        if (disposed) return;
        console.error('Failed to load GLB:', cfg.glbPath, err);
        setLoadError(`Could not load 3D model (${cfg.glbPath}).`);
        setLoading(false);
      }
    );

    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = Math.max(1, container.clientHeight || 420);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Animation loop + real-time 3D-to-2D projected organ pins
    let rafId = 0;
    const proj = new THREE.Vector3();
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Billboard beacon rings toward camera & pulse softly
      beaconMeshesRef.current.forEach(({ nodeId, ring }) => {
        ring.quaternion.copy(camera.quaternion);
        const pulse = nodeId === selectedIdRef.current ? 1.55 + Math.sin(t * 4.5) * 0.2 : 0.95 + Math.sin(t * 2.2) * 0.08;
        ring.scale.setScalar(pulse);
      });

      const goal = lerpGoalRef.current;
      if (goal) {
        camera.position.lerp(goal.pos, 0.09);
        controls.target.lerp(goal.target, 0.09);
        if (camera.position.distanceTo(goal.pos) < 0.03 && controls.target.distanceTo(goal.target) < 0.03) {
          lerpGoalRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Update floating 2D DOM pins from exact 3D coordinates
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
    animate();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', stopLerp);
      controls.dispose();
      if (gltfRoot) {
        gltfRoot.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const m = obj as THREE.Mesh;
            m.geometry?.dispose();
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            mats.forEach((mt) => mt?.dispose());
          }
        });
      }
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [species]);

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
        setAutoRotate(true);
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
  };

  const handleOrganClick = (nodeId: string) => {
    const found = HUMAN_ATLAS_NODES.find((n) => n.id === nodeId);
    const org = cfg.organs.find((o) => o.nodeId === nodeId);
    if (found) onSelectOrgan(found);
    if (org) {
      setAutoRotate(false);
      const target = new THREE.Vector3(...org.pos);
      lerpGoalRef.current = { target, pos: target.clone().add(new THREE.Vector3(0.4, 0.35, 1.9)) };
    }
  };

  return (
    <div
      className={`relative w-full overflow-hidden border border-[#1E2E3F] bg-[#040B12] ${heightClass} ${
        expanded ? 'min-h-[600px]' : ''
      }`}
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 50% 44%, rgba(14, 116, 144, 0.24) 0%, rgba(7, 20, 32, 0.96) 58%, rgba(4, 11, 18, 1) 100%)',
      }}
    >
      {/* WebGL Three.js Canvas Mount */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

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
            Loading sculpted 3D GLB ({spMeta.shortLabel} · {cfg.triLabel})…
          </div>
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#040B12]/90 text-xs font-mono text-amber-300 px-4 text-center">
          {loadError}
        </div>
      )}

      {/* Top Left Species Header */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5 flex-wrap max-w-[55%]">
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
          onClick={() => setShowControls((v) => !v)}
          className={`flex items-center gap-1 px-2 py-1 text-[10px] font-mono border ${
            showControls
              ? 'border-[#F5A623] bg-[#2D1F0B] text-[#F5A623]'
              : 'border-[#253B4B] bg-[#071520]/90 text-slate-200 hover:border-[#F5A623]'
          }`}
          title="Peel/X-Ray opacity, Sagittal slice & pin controls"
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
          title="Toggle 360° turntable rotation"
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

      {/* Collapsible Shader & Slice Drawer */}
      {showControls && (
        <div className="absolute top-12 left-2.5 z-20 w-[196px] bg-[#06121C]/95 border border-[#23394A] p-2.5 space-y-2.5 text-[10px] font-mono shadow-xl">
          <div>
            <div className="flex justify-between text-[9px] text-slate-300 mb-0.5">
              <span>X-Ray / Opacity</span>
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
            {cfg.isDissected ? 'SCULPTED 3D GLB ANATOMY' : 'SCULPTED 3D GLB + X-RAY PINS'} ·{' '}
            <span className="text-[#F5A623]">{cfg.triLabel}</span> · CC0 1.0
          </div>
        </div>
      </div>
    </div>
  );
};
