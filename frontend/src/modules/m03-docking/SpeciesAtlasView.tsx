import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  Crosshair,
  Eye,
  EyeOff,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';
import { getSpeciesOption, SPECIES_CATALOG, type SpeciesKey } from './organProteomeService';
import { createTissueTextures } from './pbrTissueTextures';
import {
  ANATOMY_LAYERS,
  buildSpeciesAnatomy3D,
  type AnatomyLayerKey,
  type AnimalSpeciesKey,
  type BuiltSpeciesModel,
} from './species3DBuilder';

interface SpeciesAtlasViewProps {
  species: AnimalSpeciesKey;
  selectedId: string;
  onSelectOrgan: (node: HumanAtlasNode) => void;
  onSwitchSpecies: (sp: SpeciesKey) => void;
  expanded: boolean;
  onToggleExpand: () => void;
  heightClass: string;
}

const DEFAULT_LAYER_VISIBILITY: Record<AnatomyLayerKey, boolean> = {
  skin: true,
  skeleton: true,
  cardiopulmonary: true,
  hepatic_gi: true,
  renal_urinary: true,
  cns: true,
  vascular: true,
};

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
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modelRef = useRef<BuiltSpeciesModel | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(0, 0, -1), 2.5));
  const lerpGoalRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const onSelectOrganRef = useRef(onSelectOrgan);
  onSelectOrganRef.current = onSelectOrgan;

  const [layerVis, setLayerVis] = useState<Record<AnatomyLayerKey, boolean>>(DEFAULT_LAYER_VISIBILITY);
  const [showLayerDrawer, setShowLayerDrawer] = useState<boolean>(false);
  const [shellOpacity, setShellOpacity] = useState<number>(22); // %
  const [sliceZ, setSliceZ] = useState<number>(100); // % (100 = uncut)
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [hoveredOrgan, setHoveredOrgan] = useState<{ label: string; x: number; y: number } | null>(null);
  const [organList, setOrganList] = useState<Array<{ nodeId: string; label: string }>>([]);
  const [webglError, setWebglError] = useState<string | null>(null);

  const selectedIdRef = useRef(selectedId);
  selectedIdRef.current = selectedId;

  const selectedNode = useMemo(
    () => HUMAN_ATLAS_NODES.find((n) => n.id === selectedId) || HUMAN_ATLAS_NODES[0],
    [selectedId]
  );

  // Sync auto-rotate with OrbitControls
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Sync layer visibility
  useEffect(() => {
    const model = modelRef.current;
    if (!model) return;
    (Object.keys(layerVis) as AnatomyLayerKey[]).forEach((k) => {
      model.layers[k].visible = layerVis[k];
    });
  }, [layerVis]);

  // Sync outer body shell peel opacity
  useEffect(() => {
    const model = modelRef.current;
    if (!model) return;
    const op = Math.max(0, Math.min(1, shellOpacity / 100));
    model.skinMaterials.forEach((m) => {
      m.opacity = op;
      m.visible = op > 0.01;
    });
  }, [shellOpacity]);

  // Sync sagittal cutaway clipping plane
  useEffect(() => {
    const plane = clipPlaneRef.current;
    if (sliceZ >= 99) {
      plane.constant = 5.0;
    } else {
      // Maps 0..99% to -0.85..+0.85 along Z axis (cuts right through ribcage/organs)
      const zCut = -0.85 + (sliceZ / 99) * 1.7;
      plane.constant = zCut;
    }
  }, [sliceZ]);

  // Apply emissive highlight to selected organ whenever selectedId changes
  useEffect(() => {
    const model = modelRef.current;
    if (!model) return;
    model.organs.forEach((org) => {
      const isSelected = org.nodeId === selectedId;
      org.meshes.forEach((mesh) => {
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat && 'emissiveIntensity' in mat) {
          mat.emissiveIntensity = isSelected ? 0.58 : 0.18;
        }
      });
    });
  }, [selectedId, organList]);

  // Main Three.js WebGL Scene Setup & Species Rebuild
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      setWebglError('WebGL is unavailable in this browser context.');
      return;
    }
    setWebglError(null);

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 640, container.clientHeight || 420);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.localClippingEnabled = true;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio HDRI reflections via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;

    const camera = new THREE.PerspectiveCamera(
      38,
      (container.clientWidth || 640) / Math.max(1, container.clientHeight || 420),
      0.1,
      50
    );
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = true;
    controls.minDistance = 1.1;
    controls.maxDistance = 11.5;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 1.1;
    controlsRef.current = controls;

    // Cancel camera lerp if user starts dragging
    const stopLerp = () => {
      lerpGoalRef.current = null;
    };
    controls.addEventListener('start', stopLerp);

    // Medical-atlas studio lighting rig (dark phosphor-teal stage + warm amber rim)
    scene.add(new THREE.HemisphereLight('#c5e8f2', '#0b1822', 0.9));
    const keyLight = new THREE.DirectionalLight('#fff6e5', 1.85);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight('#38bdf8', 0.72);
    fillLight.position.set(-5, 2, -4);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight('#f59e0b', 0.65);
    rimLight.position.set(0, -3, -5);
    scene.add(rimLight);

    // Subtle calibrated polar floor ring
    const floorGroup = new THREE.Group();
    floorGroup.position.y = species === 'zebrafish' ? -0.92 : species === 'dog' ? -1.32 : species === 'rabbit' ? -1.12 : -0.92;
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 2.08, 64),
      new THREE.MeshBasicMaterial({ color: '#f5a623', transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    outerRing.rotation.x = -Math.PI / 2;
    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(1.18, 1.2, 64),
      new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.18, side: THREE.DoubleSide })
    );
    innerRing.rotation.x = -Math.PI / 2;
    const grid = new THREE.PolarGridHelper(2.05, 8, 3, 64, '#1e3a4c', '#122836');
    const gridMat = grid.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.25;
    floorGroup.add(outerRing, innerRing, grid);
    scene.add(floorGroup);

    // Build real procedural 3D anatomy model
    const tex = createTissueTextures();
    const model = buildSpeciesAnatomy3D(species, tex);
    modelRef.current = model;
    scene.add(model.root);

    // Attach sagittal clipping plane to internal + outer meshes
    const clipPlane = clipPlaneRef.current;
    model.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mats = Array.isArray((obj as THREE.Mesh).material)
          ? ((obj as THREE.Mesh).material as THREE.Material[])
          : [(obj as THREE.Mesh).material as THREE.Material];
        mats.forEach((mat) => {
          mat.clippingPlanes = [clipPlane];
          mat.clipShadows = false;
        });
      }
    });

    // Apply initial visibility & shell opacity
    (Object.keys(layerVis) as AnatomyLayerKey[]).forEach((k) => {
      model.layers[k].visible = layerVis[k];
    });
    const initOp = Math.max(0, Math.min(1, shellOpacity / 100));
    model.skinMaterials.forEach((m) => {
      m.opacity = initOp;
      m.visible = initOp > 0.01;
    });

    camera.position.copy(model.defaultCameraPos);
    controls.target.copy(model.defaultTarget);
    controls.update();

    setOrganList(model.organs.map((o) => ({ nodeId: o.nodeId, label: o.label })));

    // Raycaster for direct 3D organ hover & click picking
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const pickableMeshes: THREE.Mesh[] = model.organs.flatMap((o) => o.meshes);
    let pointerDownPos = { x: 0, y: 0 };

    const handlePointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickableMeshes.filter((m) => m.visible && m.parent?.visible), false);
      if (hits.length > 0) {
        const hit = hits[0].object as THREE.Mesh;
        renderer.domElement.style.cursor = 'pointer';
        setHoveredOrgan({
          label: hit.userData.organLabel || 'Organ',
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
      } else {
        renderer.domElement.style.cursor = 'grab';
        setHoveredOrgan(null);
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dist > 6) return; // Drag orbit, not a click
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(pickableMeshes.filter((m) => m.visible && m.parent?.visible), false);
      if (hits.length > 0) {
        const nodeId = hits[0].object.userData.nodeId as string;
        const found = HUMAN_ATLAS_NODES.find((n) => n.id === nodeId);
        const org = model.organs.find((o) => o.nodeId === nodeId);
        if (found) {
          setAutoRotate(false);
          onSelectOrganRef.current(found);
        }
        if (org) {
          const dir = camera.position.clone().sub(org.center).normalize();
          if (dir.lengthSq() < 0.01) dir.set(0.3, 0.25, 1).normalize();
          lerpGoalRef.current = {
            target: org.center.clone(),
            pos: org.center.clone().addScaledVector(dir, org.focusDistance),
          };
        }
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Resize observer
    const ro = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth || 640;
      const h = Math.max(1, container.clientHeight || 420);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    // Animation loop (beating heart + breathing lungs + smooth camera lerping)
    let rafId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      // Physiological heartbeat (lub-dub curve)
      if (model.heartGroup) {
        const beatPhase = (t * 1.45) % 1;
        const pulse =
          Math.exp(-Math.pow((beatPhase - 0.14) / 0.055, 2)) * 0.08 +
          Math.exp(-Math.pow((beatPhase - 0.3) / 0.06, 2)) * 0.045;
        const s = 1 + pulse;
        model.heartGroup.scale.set(s, s, s);
      }

      // Gentle lung respiration
      if (model.lungsGroup) {
        const breath = 1 + Math.sin(t * 1.8) * 0.032;
        model.lungsGroup.scale.set(breath, breath, breath);
      }

      // Smooth focus camera lerp
      const goal = lerpGoalRef.current;
      if (goal) {
        camera.position.lerp(goal.pos, 0.09);
        controls.target.lerp(goal.target, 0.09);
        if (camera.position.distanceTo(goal.pos) < 0.04 && controls.target.distanceTo(goal.target) < 0.04) {
          lerpGoalRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      controls.removeEventListener('start', stopLerp);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      controls.dispose();
      model.dispose();
      tex.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [species]);

  const setCameraPreset = (preset: 'lateral' | 'dorsal' | 'anterior' | 'focus' | 'reset') => {
    const model = modelRef.current;
    if (!model) return;
    if (preset === 'reset' || preset === 'lateral') {
      lerpGoalRef.current = {
        pos: model.defaultCameraPos.clone(),
        target: model.defaultTarget.clone(),
      };
      if (preset === 'reset') {
        setSliceZ(100);
        setShellOpacity(22);
        setLayerVis(DEFAULT_LAYER_VISIBILITY);
        setAutoRotate(true);
      }
    } else if (preset === 'dorsal') {
      setAutoRotate(false);
      lerpGoalRef.current = {
        pos: new THREE.Vector3(0, 4.9, 0.6),
        target: model.defaultTarget.clone(),
      };
    } else if (preset === 'anterior') {
      setAutoRotate(false);
      lerpGoalRef.current = {
        pos: new THREE.Vector3(4.9, 0.8, 0.4),
        target: model.defaultTarget.clone(),
      };
    } else if (preset === 'focus') {
      const org = model.organs.find((o) => o.nodeId === selectedId);
      if (org) {
        setAutoRotate(false);
        lerpGoalRef.current = {
          target: org.center.clone(),
          pos: org.center.clone().add(new THREE.Vector3(0.45, 0.35, org.focusDistance)),
        };
      }
    }
  };

  const focusOrganChip = (nodeId: string) => {
    const found = HUMAN_ATLAS_NODES.find((n) => n.id === nodeId);
    const org = modelRef.current?.organs.find((o) => o.nodeId === nodeId);
    if (found) onSelectOrgan(found);
    if (org) {
      setAutoRotate(false);
      lerpGoalRef.current = {
        target: org.center.clone(),
        pos: org.center.clone().add(new THREE.Vector3(0.45, 0.35, org.focusDistance)),
      };
    }
  };

  return (
    <div
      className={`relative w-full overflow-hidden border border-[#1E2E3F] bg-[#040B12] ${heightClass} ${
        expanded ? 'min-h-[600px]' : ''
      }`}
      style={{
        backgroundImage:
          'radial-gradient(ellipse at 50% 42%, rgba(14, 116, 144, 0.24) 0%, rgba(7, 20, 32, 0.96) 58%, rgba(4, 11, 18, 1) 100%)',
      }}
    >
      {/* WebGL Three.js Canvas Mount */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#061019]/90 text-xs font-mono text-amber-300 px-4 text-center">
          {webglError}
        </div>
      )}

      {/* Top Left Species Header */}
      <div className="pointer-events-none absolute top-2.5 left-2.5 z-20 flex items-center gap-1.5 flex-wrap max-w-[60%]">
        <button
          type="button"
          onClick={() => onSwitchSpecies('human')}
          className="pointer-events-auto flex items-center gap-1 px-2 py-1 text-[10px] font-mono border border-[#2C4558] bg-[#071520]/90 text-cyan-200 hover:border-[#F5A623] hover:text-[#F5A623] transition-colors"
        >
          <ArrowLeft className="w-3 h-3" />
          Human 3D
        </button>
        <div className="px-2 py-1 bg-[#071520]/88 border border-[#1F3545] text-[10px] font-mono">
          <span className="text-[#F5A623] font-semibold">{spMeta.shortLabel.toUpperCase()}</span>
          <span className="text-slate-400 italic ml-1.5">{spMeta.scientific}</span>
        </div>
      </div>

      {/* Top Right Camera Controls */}
      <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1 flex-wrap justify-end">
        <button
          type="button"
          onClick={() => setShowLayerDrawer((v) => !v)}
          className={`flex items-center gap-1 px-2 py-1 text-[10px] font-mono border transition-colors ${
            showLayerDrawer
              ? 'border-[#F5A623] bg-[#2D1F0B] text-[#F5A623]'
              : 'border-[#253B4B] bg-[#071520]/90 text-slate-200 hover:border-[#F5A623]'
          }`}
          title="Toggle anatomical layers, peel & slice"
        >
          <Layers className="w-3 h-3" />
          Layers
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('lateral')}
          className="px-1.5 py-1 text-[9.5px] font-mono border border-[#253B4B] bg-[#071520]/90 text-slate-300 hover:border-[#F5A623] hover:text-[#F5A623]"
          title="Lateral view"
        >
          LAT
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('dorsal')}
          className="px-1.5 py-1 text-[9.5px] font-mono border border-[#253B4B] bg-[#071520]/90 text-slate-300 hover:border-[#F5A623] hover:text-[#F5A623]"
          title="Dorsal (top) view"
        >
          DOR
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('anterior')}
          className="px-1.5 py-1 text-[9.5px] font-mono border border-[#253B4B] bg-[#071520]/90 text-slate-300 hover:border-[#F5A623] hover:text-[#F5A623]"
          title="Anterior (front) view"
        >
          ANT
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('focus')}
          className="flex items-center gap-1 px-1.5 py-1 text-[9.5px] font-mono border border-[#F5A623]/60 bg-[#2A1D0A]/90 text-[#F5A623] hover:bg-[#3A280D]"
          title={`Zoom into ${selectedNode.name}`}
        >
          <Crosshair className="w-3 h-3" />
          Focus
        </button>
        <button
          type="button"
          onClick={() => setAutoRotate((a) => !a)}
          className={`flex items-center gap-1 px-1.5 py-1 text-[9.5px] font-mono border transition-colors ${
            autoRotate
              ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-300'
              : 'border-[#253B4B] bg-[#071520]/90 text-slate-300 hover:border-[#F5A623]'
          }`}
          title="Toggle smooth 360° turntable rotation"
        >
          {autoRotate ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
        </button>
        <button
          type="button"
          onClick={() => setCameraPreset('reset')}
          className="p-1 border border-[#253B4B] bg-[#071520]/90 text-slate-300 hover:border-[#F5A623]"
          title="Reset camera, peel & slice"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onToggleExpand}
          className="flex items-center gap-1 px-2 py-1 text-[10px] font-mono border border-[#253B4B] bg-[#071520]/90 text-slate-200 hover:border-[#F5A623] hover:text-[#F5A623]"
          title={expanded ? 'Exit Theater View' : 'Expand Theater View'}
        >
          {expanded ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          {expanded ? 'Shrink' : 'Expand'}
        </button>
      </div>

      {/* Collapsible Left Layers, Peel & Sagittal Slice Drawer */}
      {showLayerDrawer && (
        <div className="absolute top-12 left-2.5 z-20 w-[196px] bg-[#06121C]/94 border border-[#23394A] p-2 space-y-2 text-[10px] font-mono shadow-xl">
          <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-[#F5A623] font-semibold border-b border-[#1B2D3D] pb-1">
            <span>Anatomical Layers</span>
            <button
              type="button"
              onClick={() => setLayerVis(DEFAULT_LAYER_VISIBILITY)}
              className="text-slate-400 hover:text-cyan-200 normal-case"
            >
              All On
            </button>
          </div>

          <div className="space-y-1">
            {ANATOMY_LAYERS.map((layer) => {
              const on = layerVis[layer.key];
              return (
                <button
                  key={layer.key}
                  type="button"
                  onClick={() => setLayerVis((prev) => ({ ...prev, [layer.key]: !prev[layer.key] }))}
                  className={`w-full flex items-center justify-between px-1.5 py-1 border transition-colors ${
                    on
                      ? 'border-[#2B4659] bg-[#0B2030] text-slate-100'
                      : 'border-[#152430] bg-[#050E16] text-slate-500'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span
                      className="w-2 h-2 rounded-full inline-block"
                      style={{ backgroundColor: on ? layer.color : '#334155' }}
                    />
                    {layer.label}
                  </span>
                  {on ? <Eye className="w-3 h-3 text-cyan-300" /> : <EyeOff className="w-3 h-3 text-slate-600" />}
                </button>
              );
            })}
          </div>

          <div className="pt-1 border-t border-[#1B2D3D] space-y-1.5">
            <div>
              <div className="flex justify-between text-[9px] text-slate-300">
                <span>Body Shell Peel</span>
                <span className="text-[#F5A623]">{shellOpacity}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={85}
                value={shellOpacity}
                onChange={(e) => setShellOpacity(Number(e.target.value))}
                className="w-full accent-[#F5A623] h-1 cursor-pointer"
              />
            </div>
            <div>
              <div className="flex justify-between text-[9px] text-slate-300">
                <span>Sagittal Slice</span>
                <span className="text-cyan-300">{sliceZ >= 99 ? 'Full' : `${sliceZ}%`}</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={sliceZ}
                onChange={(e) => setSliceZ(Number(e.target.value))}
                className="w-full accent-cyan-400 h-1 cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* Floating 3D Hover Tooltip */}
      {hoveredOrgan && (
        <div
          className="pointer-events-none absolute z-30 px-2 py-0.5 text-[10px] font-mono bg-[#071824]/95 border border-[#F5A623] text-[#F5A623] whitespace-nowrap"
          style={{ left: hoveredOrgan.x + 12, top: Math.max(8, hoveredOrgan.y - 24) }}
        >
          {hoveredOrgan.label} <span className="text-slate-400">· click to inspect</span>
        </div>
      )}

      {/* Bottom Interactive Organ Strip + Species Switcher */}
      <div className="absolute bottom-2 left-2.5 right-2.5 z-20 flex flex-col gap-1.5 pointer-events-none">
        {/* Direct 1-click organ focus chips */}
        <div className="flex items-center gap-1 flex-wrap pointer-events-auto">
          {organList.map((org) => {
            const active = org.nodeId === selectedId;
            return (
              <button
                key={`${org.nodeId}-${org.label}`}
                type="button"
                onClick={() => focusOrganChip(org.nodeId)}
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

        {/* Bottom Status Bar */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="pointer-events-auto flex items-center gap-1 flex-wrap">
            {SPECIES_CATALOG.filter((s) => s.key !== 'human').map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => onSwitchSpecies(s.key)}
                className={`px-1.5 py-0.5 text-[9px] font-mono border transition-colors ${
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
            VIRTUAL 3D ANATOMY · WEBGL (THREE.JS) · <span className="text-slate-400">DRAG 360° · CLICK ORGAN</span>
          </div>
        </div>
      </div>
    </div>
  );
};
