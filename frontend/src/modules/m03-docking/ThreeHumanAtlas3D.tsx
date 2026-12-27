import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { HUMAN_ATLAS_NODES, type HumanAtlasNode } from './humanAtlasData';

export type ThreeAtlasLayer = 'cutaway' | 'organs' | 'vascular' | 'skeletal';

interface ThreeHumanAtlas3DProps {
  selectedId: string;
  onSelectNode: (node: HumanAtlasNode) => void;
  onHoverNode: (node: HumanAtlasNode | null) => void;
  layer: ThreeAtlasLayer;
  livePhysio: boolean;
  autoRotate: boolean;
  focusTrigger: number;
  resetTrigger: number;
  filteredIds: Set<string>;
  heightClass: string;
  onTelemetry?: (t: { yawDeg: number; dist: number }) => void;
}

interface OrganEntry {
  nodeId: string;
  group: THREE.Group;
  anchor: THREE.Vector3;
  baseMat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  baseEmissive: number;
}

function makeTube(
  points: Array<[number, number, number]>,
  radius: number,
  color: number,
  emissive = 0x000000,
  emissiveIntensity = 0.15,
  opacity = 1
): { mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3 } {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const geom = new THREE.TubeGeometry(curve, Math.max(20, points.length * 10), radius, 10, false);
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    emissive,
    emissiveIntensity,
    roughness: 0.3,
    metalness: 0.08,
    clearcoat: 0.55,
    transparent: opacity < 1,
    opacity,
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
  layer,
  livePhysio,
  autoRotate,
  focusTrigger,
  resetTrigger,
  filteredIds,
  heightClass,
  onTelemetry,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef({
    selectedId,
    layer,
    livePhysio,
    autoRotate,
    filteredIds,
    onSelectNode,
    onHoverNode,
    onTelemetry,
  });

  stateRef.current = {
    selectedId,
    layer,
    livePhysio,
    autoRotate,
    filteredIds,
    onSelectNode,
    onHoverNode,
    onTelemetry,
  };

  const controlsRef = useRef<OrbitControls | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const organsRef = useRef<Map<string, OrganEntry>>(new Map());
  const desiredCamRef = useRef<{ pos: THREE.Vector3; target: THREE.Vector3 } | null>(null);
  const layerGroupsRef = useRef<{
    shell: THREE.Group;
    skeleton: THREE.Group;
    muscles: THREE.Group;
    organs: THREE.Group;
    vascular: THREE.Group;
    nerves: THREE.Group;
    lymph: THREE.Group;
    cells: THREE.Group;
  } | null>(null);

  // Trigger camera fly-to when Focus is pressed
  useEffect(() => {
    if (focusTrigger === 0) return;
    const entry = organsRef.current.get(selectedId);
    if (!entry) return;
    const tgt = entry.anchor.clone();
    const isPosterior = selectedId === 'kidney' || selectedId === 'nerve';
    const offset = isPosterior ? new THREE.Vector3(0.45, 0.2, -1.65) : new THREE.Vector3(0.45, 0.18, 1.65);
    desiredCamRef.current = { pos: tgt.clone().add(offset), target: tgt };
  }, [focusTrigger, selectedId]);

  // Reset camera when Reset is pressed
  useEffect(() => {
    if (resetTrigger === 0) return;
    desiredCamRef.current = {
      pos: new THREE.Vector3(0.35, 0.28, 4.9),
      target: new THREE.Vector3(0.18, 0.05, 0),
    };
  }, [resetTrigger]);

  // Update layer visibility immediately without rebuilding scene
  useEffect(() => {
    const g = layerGroupsRef.current;
    if (!g) return;
    g.shell.visible = true;
    g.organs.visible = layer === 'cutaway' || layer === 'organs' || layer === 'vascular';
    g.skeleton.visible = layer === 'cutaway' || layer === 'skeletal' || layer === 'organs';
    g.muscles.visible = layer === 'cutaway';
    g.vascular.visible = layer === 'cutaway' || layer === 'organs' || layer === 'vascular';
    g.nerves.visible = layer === 'cutaway' || layer === 'vascular' || layer === 'organs';
    g.lymph.visible = layer === 'cutaway' || layer === 'vascular' || layer === 'organs';
    g.cells.visible = true;

    // Modulate shell & organ opacity per mode
    g.shell.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshPhysicalMaterial) {
        obj.material.opacity = layer === 'organs' ? 0.14 : layer === 'vascular' ? 0.10 : layer === 'skeletal' ? 0.12 : 0.16;
      }
    });
    g.skeleton.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.transparent = layer !== 'skeletal';
        obj.material.opacity = layer === 'skeletal' ? 1.0 : layer === 'organs' ? 0.32 : layer === 'vascular' ? 0.22 : 0.88;
      }
    });
    g.organs.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshPhysicalMaterial) {
        if (obj.userData.isOrgan) {
          obj.material.transparent = layer === 'vascular';
          obj.material.opacity = layer === 'vascular' ? 0.24 : 0.96;
        }
      }
    });
  }, [layer]);

  // Main Three.js WebGL Scene Setup
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = Math.max(260, container.clientWidth);
    const height = Math.max(260, container.clientHeight);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x052126);
    scene.fog = new THREE.FogExp2(0x052126, 0.085);

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(0.35, 0.28, 4.9);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 1.2;
    controls.maxDistance = 8.5;
    controls.target.set(0.18, 0.05, 0);
    controls.update();
    controlsRef.current = controls;

    controls.addEventListener('start', () => {
      desiredCamRef.current = null;
    });

    // Studio 3-point medical lighting
    const hemi = new THREE.HemisphereLight(0x88e8f2, 0x0a1c22, 0.95);
    scene.add(hemi);
    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.55);
    keyLight.position.set(3.2, 4.5, 4.0);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x4fd1e8, 1.2);
    rimLight.position.set(-3.5, 2.2, -3.0);
    scene.add(rimLight);
    const warmFill = new THREE.PointLight(0xf5a623, 0.55, 10);
    warmFill.position.set(1.8, -1.0, 2.6);
    scene.add(warmFill);

    // Subtle scientific floor calibration rings
    const floorGroup = new THREE.Group();
    floorGroup.position.y = -1.62;
    const grid = new THREE.PolarGridHelper(1.9, 12, 5, 64, 0x1e6c78, 0x103b43);
    floorGroup.add(grid);
    scene.add(floorGroup);

    // Create anatomical layer groups
    const shell = new THREE.Group();
    const skeleton = new THREE.Group();
    const muscles = new THREE.Group();
    const organs = new THREE.Group();
    const vascular = new THREE.Group();
    const nerves = new THREE.Group();
    const lymph = new THREE.Group();
    const cells = new THREE.Group();
    scene.add(shell, skeleton, muscles, organs, vascular, nerves, lymph, cells);
    layerGroupsRef.current = { shell, skeleton, muscles, organs, vascular, nerves, lymph, cells };

    // ─── 1. Translucent Glass Human Shell ─────────────────────────────────
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: 0x4cc9d8,
      roughness: 0.25,
      metalness: 0.05,
      transmission: 0.0,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    // Head & Neck shell
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 32, 24), shellMat);
    headMesh.scale.set(0.88, 1.12, 0.96);
    headMesh.position.set(0, 1.44, 0.01);
    shell.add(headMesh);
    addLimbSegment(shell, [0, 1.19, 0], [0, 0.96, 0], 0.095, 0.115, shellMat);

    // Sculpted Torso using LatheGeometry (shoulders -> chest -> waist -> hips)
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
    shell.add(torsoMesh);

    // Limbs shell (arms + legs)
    addLimbSegment(shell, [-0.42, 0.88, 0], [-0.54, 0.42, 0.03], 0.09, 0.072, shellMat);
    addLimbSegment(shell, [-0.54, 0.42, 0.03], [-0.64, -0.04, 0.09], 0.068, 0.048, shellMat);
    addLimbSegment(shell, [0.42, 0.88, 0], [0.54, 0.42, 0.03], 0.09, 0.072, shellMat);
    addLimbSegment(shell, [0.54, 0.42, 0.03], [0.64, -0.04, 0.09], 0.068, 0.048, shellMat);
    addLimbSegment(shell, [-0.18, -0.14, 0], [-0.21, -0.84, 0.02], 0.135, 0.095, shellMat);
    addLimbSegment(shell, [-0.21, -0.84, 0.02], [-0.23, -1.52, 0.04], 0.09, 0.058, shellMat);
    addLimbSegment(shell, [0.18, -0.14, 0], [0.21, -0.84, 0.02], 0.135, 0.095, shellMat);
    addLimbSegment(shell, [0.21, -0.84, 0.02], [0.23, -1.52, 0.04], 0.09, 0.058, shellMat);

    // ─── 2. Skeletal System (Ivory Bone PBR) ─────────────────────────────
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xdccbb0,
      roughness: 0.62,
      metalness: 0.05,
      emissive: 0x1a140d,
      emissiveIntensity: 0.15,
    });

    // Skull (cutaway on viewer's left for cutaway mode)
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.185, 24, 20), boneMat);
    skull.scale.set(0.86, 1.0, 0.94);
    skull.position.set(0, 1.47, -0.01);
    skeleton.add(skull);
    const jaw = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.08, 0.12, 14), boneMat);
    jaw.position.set(0, 1.30, 0.04);
    skeleton.add(jaw);

    // Segmented vertebral spine (C1 -> L5)
    for (let i = 0; i < 22; i++) {
      const t = i / 21;
      const y = 1.18 - t * 1.18;
      const z = -0.115 + Math.sin(t * Math.PI * 1.7) * 0.025;
      const v = new THREE.Mesh(new THREE.CylinderGeometry(0.036 + t * 0.018, 0.038 + t * 0.018, 0.042, 10), boneMat);
      v.position.set(0, y, z);
      skeleton.add(v);
    }

    // Sternum + 10 pairs of curved ribs
    const sternum = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.34, 0.024), boneMat);
    sternum.position.set(0, 0.68, 0.175);
    skeleton.add(sternum);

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
        const rib = new THREE.Mesh(new THREE.TubeGeometry(ribCurve, 16, 0.0115, 7, false), boneMat);
        skeleton.add(rib);
      });
    }

    // Clavicles
    [-1, 1].forEach((side) => {
      addLimbSegment(skeleton, [0, 0.90, 0.12], [side * 0.37, 0.89, 0.01], 0.014, 0.014, boneMat);
    });

    // Pelvis iliac bowls
    [-1, 1].forEach((side) => {
      const ilium = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.035, 10, 18, Math.PI * 1.2), boneMat);
      ilium.position.set(side * 0.14, -0.06, 0.01);
      ilium.rotation.set(0.35, side * 0.5, side * 1.0);
      skeleton.add(ilium);
    });

    // Long bones (Humeri, Radii, Femurs, Tibias)
    [-1, 1].forEach((side) => {
      addLimbSegment(skeleton, [side * 0.39, 0.86, 0], [side * 0.52, 0.43, 0.02], 0.028, 0.024, boneMat);
      addLimbSegment(skeleton, [side * 0.52, 0.43, 0.02], [side * 0.62, -0.02, 0.08], 0.020, 0.016, boneMat);
      addLimbSegment(skeleton, [side * 0.17, -0.11, 0], [side * 0.21, -0.82, 0.01], 0.036, 0.030, boneMat);
      addLimbSegment(skeleton, [side * 0.21, -0.82, 0.01], [side * 0.23, -1.50, 0.03], 0.026, 0.022, boneMat);
    });

    // ─── 3. Striated Right-Side Cutaway Skeletal Muscle Layer ────────────
    const muscleMat = new THREE.MeshStandardMaterial({
      color: 0xb94a38,
      roughness: 0.48,
      metalness: 0.06,
      emissive: 0x260906,
      emissiveIntensity: 0.18,
    });
    const pec = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 14), muscleMat);
    pec.scale.set(1.0, 0.68, 0.46);
    pec.position.set(0.18, 0.72, 0.155);
    muscles.add(pec);
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), muscleMat);
    deltoid.scale.set(0.95, 1.35, 0.9);
    deltoid.position.set(0.41, 0.84, 0.01);
    muscles.add(deltoid);
    addLimbSegment(muscles, [0.43, 0.76, 0.01], [0.53, 0.44, 0.03], 0.065, 0.052, muscleMat);
    addLimbSegment(muscles, [0.53, 0.44, 0.03], [0.62, 0.06, 0.08], 0.048, 0.034, muscleMat);
    // Right quadricep + calf cutaway
    addLimbSegment(muscles, [0.19, -0.14, 0.02], [0.21, -0.78, 0.03], 0.095, 0.068, muscleMat);
    addLimbSegment(muscles, [0.21, -0.84, -0.02], [0.23, -1.42, 0.02], 0.062, 0.038, muscleMat);
    // Right facial cheek muscle strip
    const faceMuscle = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), muscleMat);
    faceMuscle.scale.set(0.55, 0.95, 0.68);
    faceMuscle.position.set(0.085, 1.39, 0.09);
    muscles.add(faceMuscle);

    // ─── 4. Sculpted Raycast-Interactive Internal Organs ─────────────────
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
      organs.add(group);
      organMap.set(nodeId, {
        nodeId,
        group,
        anchor: new THREE.Vector3(...anchor),
        baseMat,
        baseEmissive: baseMat.emissiveIntensity,
      });
    };

    const makeOrganMat = (color: number, roughness = 0.28) =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness,
        metalness: 0.04,
        clearcoat: 0.55,
        clearcoatRoughness: 0.25,
        emissive: color,
        emissiveIntensity: 0.14,
      });

    // Brain (#4)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0xdca8a0, 0.36);
      const l = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), mat);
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

    // Heart (#6) — animated 72 BPM beat!
    const heartGroup = new THREE.Group();
    heartGroup.position.set(0.04, 0.66, 0.085);
    {
      const mat = makeOrganMat(0xd62839, 0.22);
      const body = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.175, 20), mat);
      body.rotation.set(Math.PI * 0.92, 0.1, -0.35);
      const atrium = new THREE.Mesh(new THREE.SphereGeometry(0.072, 16, 14), mat);
      atrium.position.set(-0.02, 0.055, -0.01);
      heartGroup.add(body, atrium);
      registerOrgan('heart', heartGroup, [0.04, 0.66, 0.085], mat);
    }

    // Lungs (#9) — animated gentle breathing!
    const lungsGroup = new THREE.Group();
    lungsGroup.position.set(0, 0.67, 0.03);
    {
      const mat = makeOrganMat(0xd88c9a, 0.42);
      const lLung = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 16), mat);
      lLung.scale.set(0.95, 1.55, 0.92);
      lLung.position.set(-0.145, 0.02, 0);
      const rLung = new THREE.Mesh(new THREE.SphereGeometry(0.105, 20, 16), mat);
      rLung.scale.set(0.88, 1.48, 0.88);
      rLung.position.set(0.145, 0.03, 0);
      lungsGroup.add(lLung, rLung);
      registerOrgan('lung', lungsGroup, [-0.15, 0.68, 0.06], mat);
    }

    // Liver (#8)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0x8a2c24, 0.26);
      const main = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14), mat);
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
      const mat = makeOrganMat(0xd4a373, 0.34);
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.03, 0.44, 0.075),
        new THREE.Vector3(0.12, 0.39, 0.085),
        new THREE.Vector3(0.11, 0.29, 0.075),
        new THREE.Vector3(0.02, 0.28, 0.055),
      ]);
      const st = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.058, 12, false), mat);
      g.add(st);
      registerOrgan('stomach', g, [0.10, 0.36, 0.09], mat);
    }

    // Spleen (#16)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0x6b3a70, 0.3);
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.058, 14, 12), mat);
      sp.scale.set(0.8, 1.15, 0.7);
      sp.position.set(0.20, 0.41, -0.02);
      g.add(sp);
      registerOrgan('spleen', g, [0.20, 0.41, -0.02], mat);
    }

    // Pancreas (#13)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0xe9c46a, 0.44);
      const pan = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.16, 6, 12), mat);
      pan.rotation.z = Math.PI / 2 - 0.12;
      pan.position.set(0.03, 0.29, 0.01);
      g.add(pan);
      registerOrgan('pancreas', g, [0.03, 0.29, 0.01], mat);
    }

    // Kidneys (#7) — retroperitoneal (posterior visible too!)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0x9e3b2e, 0.28);
      [-1, 1].forEach((side) => {
        const k = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.068, 8, 12), mat);
        k.position.set(side * 0.105, 0.28 + (side > 0 ? 0.02 : 0), -0.06);
        k.rotation.z = side * 0.18;
        g.add(k);
      });
      registerOrgan('kidney', g, [0.105, 0.29, -0.06], mat);
    }

    // Colon (#5) — ascending / transverse / descending frame
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0xc88d7b, 0.42);
      const col = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.145, 0.04, 0.06),
        new THREE.Vector3(-0.15, 0.24, 0.075),
        new THREE.Vector3(0.0, 0.255, 0.095),
        new THREE.Vector3(0.15, 0.23, 0.075),
        new THREE.Vector3(0.145, 0.03, 0.05),
        new THREE.Vector3(0.0, -0.04, 0.03),
      ]);
      const colonMesh = new THREE.Mesh(new THREE.TubeGeometry(col, 32, 0.040, 12, false), mat);
      g.add(colonMesh);
      // Inner coiled small intestine
      const si = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-0.08, 0.18, 0.07),
        new THREE.Vector3(0.08, 0.15, 0.09),
        new THREE.Vector3(-0.07, 0.10, 0.085),
        new THREE.Vector3(0.08, 0.07, 0.08),
        new THREE.Vector3(-0.05, 0.02, 0.075),
      ]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(si, 26, 0.028, 10, false), makeOrganMat(0xdca08e, 0.45)));
      registerOrgan('colon', g, [-0.14, 0.18, 0.08], mat);
    }

    // Bladder (#18)
    {
      const g = new THREE.Group();
      const mat = makeOrganMat(0x2dd4bf, 0.3);
      const bl = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 14), mat);
      bl.position.set(0, -0.095, 0.085);
      g.add(bl);
      registerOrgan('bladder', g, [0, -0.095, 0.085], mat);
    }

    // Additional Atlas Targets (Aorta, Adipose, Bone Marrow, Muscle, Nerve, Ovary, Prostate, Skin)
    const addPinOrgan = (id: string, pos: [number, number, number], r: number, color: number) => {
      const g = new THREE.Group();
      const mat = makeOrganMat(color, 0.25);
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

    // ─── 5. Vascular Tree (Arterial Red + Venous Blue) + Animated Flow ───
    const arterialCurves: THREE.CatmullRomCurve3[] = [];
    const venousCurves: THREE.CatmullRomCurve3[] = [];
    const neuralCurves: THREE.CatmullRomCurve3[] = [];

    const addArt = (pts: Array<[number, number, number]>, r = 0.013) => {
      const { mesh, curve } = makeTube(pts, r, 0xef4444, 0x7f1d1d, 0.28);
      vascular.add(mesh);
      arterialCurves.push(curve);
    };
    const addVein = (pts: Array<[number, number, number]>, r = 0.012) => {
      const { mesh, curve } = makeTube(pts, r, 0x3b82f6, 0x1e3a8a, 0.25);
      vascular.add(mesh);
      venousCurves.push(curve);
    };
    const addNerve = (pts: Array<[number, number, number]>, r = 0.0085) => {
      const { mesh, curve } = makeTube(pts, r, 0xf5a623, 0x78350f, 0.35);
      nerves.add(mesh);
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

    // Emerald lymph node clusters
    const lymphMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x064e3b, emissiveIntensity: 0.45, roughness: 0.35 });
    [[-0.08, 1.05, 0.06], [0.08, 1.05, 0.06], [-0.30, 0.76, 0.06], [0.30, 0.76, 0.06], [-0.12, -0.06, 0.09], [0.12, -0.06, 0.09]].forEach((p) => {
      const node = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 10), lymphMat);
      node.position.set(p[0], p[1], p[2]);
      lymph.add(node);
    });

    // Animated hemodynamic & neural impulse particles
    const flowParticles: Array<{ mesh: THREE.Mesh; curve: THREE.CatmullRomCurve3; speed: number; offset: number }> = [];
    const addFlow = (curves: THREE.CatmullRomCurve3[], color: number, size: number, speed: number, countPerCurve: number) => {
      const g = new THREE.SphereGeometry(size, 8, 8);
      const m = new THREE.MeshBasicMaterial({ color });
      curves.forEach((curve, ci) => {
        for (let k = 0; k < countPerCurve; k++) {
          const s = new THREE.Mesh(g, m);
          vascular.add(s);
          flowParticles.push({ mesh: s, curve, speed: speed + ci * 0.02, offset: k / countPerCurve });
        }
      });
    };
    addFlow(arterialCurves, 0xff9a9a, 0.021, 0.28, 3);
    addFlow(venousCurves, 0x93c5fd, 0.019, 0.22, 2);
    addFlow(neuralCurves, 0xfde68a, 0.018, 0.42, 2);

    // ─── 6. Floating 3D Blood & Immune Cell Atlas Column (CELLS 19–26) ───
    const cellNodes = HUMAN_ATLAS_NODES.filter((n) => n.kind === 'CELL');
    cellNodes.forEach((node, idx) => {
      const y = 0.88 - idx * 0.25;
      const pos: [number, number, number] = [1.06, y, 0.04];
      const g = new THREE.Group();
      const colorHex = new THREE.Color(node.color).getHex();
      const mat = makeOrganMat(colorHex, 0.26);
      const mesh =
        node.id === 'erythrocytes'
          ? new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.022, 10, 18), mat)
          : node.id === 'platelets'
            ? new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), mat)
            : new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 1), mat);
      mesh.position.set(...pos);
      mesh.userData = { nodeId: node.id, isOrgan: true };
      g.add(mesh);
      cells.add(g);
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
    const haloGeom = new THREE.RingGeometry(0.095, 0.125, 32);
    const haloMat = new THREE.MeshBasicMaterial({ color: 0xf5a623, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
    const halo = new THREE.Mesh(haloGeom, haloMat);
    scene.add(halo);

    // Raycasting for 3D click & hover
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
      if (!nid) return null;
      return HUMAN_ATLAS_NODES.find((n) => n.id === nid) || null;
    };

    const onDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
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

    // ResizeObserver so Theater Mode & pane resizing stay razor-sharp
    const ro = new ResizeObserver(() => {
      const nw = Math.max(260, container.clientWidth);
      const nh = Math.max(260, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    });
    ro.observe(container);

    // Animation loop
    let raf = 0;
    const start = performance.now();
    let lastTelem = 0;

    const animate = (now: number) => {
      raf = requestAnimationFrame(animate);
      const t = (now - start) / 1000;
      const st = stateRef.current;

      controls.autoRotate = st.autoRotate;
      controls.autoRotateSpeed = 1.1;

      // Smooth fly-to transition
      if (desiredCamRef.current) {
        camera.position.lerp(desiredCamRef.current.pos, 0.08);
        controls.target.lerp(desiredCamRef.current.target, 0.08);
        if (camera.position.distanceTo(desiredCamRef.current.pos) < 0.03) {
          desiredCamRef.current = null;
        }
      }

      controls.update();

      // Real-time 72 BPM heartbeat & gentle lung breathing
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
        flowParticles.forEach((fp) => {
          fp.mesh.visible = false;
        });
      }

      // Highlight active organ halo & dim non-filtered matches
      const activeEntry = organMap.get(st.selectedId);
      if (activeEntry) {
        halo.visible = true;
        halo.position.copy(activeEntry.anchor);
        halo.lookAt(camera.position);
        const s = 1 + Math.sin(t * 4) * 0.18;
        halo.scale.setScalar(s);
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
        const yawDeg = Math.round((Math.atan2(dx, dz) * 180) / Math.PI);
        const dist = Number(camera.position.distanceTo(controls.target).toFixed(2));
        st.onTelemetry({ yawDeg, dist });
      }
    };

    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.dispose();
      container.innerHTML = '';
    };
  }, []);

  return <div ref={mountRef} className={`w-full ${heightClass} relative`} />;
};
