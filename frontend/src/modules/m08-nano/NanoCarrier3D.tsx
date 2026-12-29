import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { NanoFormulationVariant } from '../../types/module8';
import { CARRIER_META } from './nanoEngine';

interface Props {
  variant: NanoFormulationVariant;
}

/**
 * Real interactive 360° Three.js rotating nanocarrier visualizer.
 * Morphs core/shell bilayer, drug payload spheres, surfactant corona,
 * PEG stealth halo, and active targeting ligands dynamically from the active N1/N2/N3 variant.
 */
export const NanoCarrier3D: React.FC<Props> = ({ variant }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rotRef = useRef({ yaw: 0.4, pitch: 0.25, dragging: false, lastX: 0, lastY: 0 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const width = el.clientWidth || 440;
    const height = 340;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#ffffff');

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.4, 5.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    // Studio Lighting (clean white publication backdrop)
    scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(5, 6, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x38bdf8, 0.45);
    rim.position.set(-5, -3, -4);
    scene.add(rim);

    const group = new THREE.Group();
    scene.add(group);

    const meta = CARRIER_META[variant.carrier];
    const isVesicle = variant.carrier === 'LIPOSOME' || variant.carrier === 'NIOSOME';
    const isCrystal = variant.carrier === 'NANOCRYSTAL';
    const radius = THREE.MathUtils.clamp(1.0 + (variant.predictedSizeNm - 120) / 380, 0.85, 1.45);

    // Core geometry (cutaway half-sphere feel using transparent physical shell)
    const coreGeo = isCrystal
      ? new THREE.OctahedronGeometry(radius * 0.78, 0)
      : new THREE.SphereGeometry(radius * (isVesicle ? 0.62 : 0.82), 36, 36);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: isVesicle ? '#e0f2fe' : meta.color,
      transparent: true,
      opacity: isVesicle ? 0.45 : 0.78,
      roughness: isCrystal ? 0.18 : 0.35,
      metalness: 0.05,
      clearcoat: 0.6,
    });
    group.add(new THREE.Mesh(coreGeo, coreMat));

    // Outer bilayer / matrix shell
    const shellGeo = new THREE.SphereGeometry(radius, 36, 36);
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: meta.shellColor,
      transparent: true,
      opacity: isVesicle ? 0.34 : 0.24,
      roughness: 0.15,
      metalness: 0.02,
      clearcoat: 1.0,
      wireframe: false,
    });
    group.add(new THREE.Mesh(shellGeo, shellMat));

    // Subtle meridian ring to emphasize 3D depth on white background
    const ringGeo = new THREE.TorusGeometry(radius * 1.01, 0.012, 12, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: meta.color, transparent: true, opacity: 0.35 });
    const ring1 = new THREE.Mesh(ringGeo, ringMat);
    const ring2 = new THREE.Mesh(ringGeo, ringMat);
    ring2.rotation.x = Math.PI / 2;
    group.add(ring1, ring2);

    // API payload dots inside core (scaled with predicted DL%)
    const payloadCount = Math.min(48, Math.max(12, Math.round(12 + variant.predictedDlPct * 1.1)));
    const drugGeo = new THREE.SphereGeometry(0.068, 12, 12);
    const drugMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.25, metalness: 0.15 });
    for (let i = 0; i < payloadCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / payloadCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i;
      const rFactor = isVesicle ? 0.78 + (i % 2) * 0.08 : 0.28 + ((i * 17) % 10) * 0.048;
      const rr = radius * rFactor;
      const m = new THREE.Mesh(drugGeo, drugMat);
      m.position.set(rr * Math.sin(phi) * Math.cos(theta), rr * Math.cos(phi), rr * Math.sin(phi) * Math.sin(theta));
      group.add(m);
    }

    // Surfactant corona beads (Fibonacci sphere)
    const surfCount = 42;
    const headGeo = new THREE.SphereGeometry(0.052, 10, 10);
    const headMat = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.35 });
    for (let i = 0; i < surfCount; i++) {
      const phi = Math.acos(1 - (2 * (i + 0.5)) / surfCount);
      const theta = Math.PI * (1 + Math.sqrt(5)) * i + 0.4;
      const rr = radius * 1.03;
      const m = new THREE.Mesh(headGeo, headMat);
      m.position.set(rr * Math.sin(phi) * Math.cos(theta), rr * Math.cos(phi), rr * Math.sin(phi) * Math.sin(theta));
      group.add(m);
    }

    // PEG stealth corona (soft translucent wavy filaments)
    if (variant.pegylated) {
      const pegMat = new THREE.MeshStandardMaterial({ color: '#10b981', roughness: 0.4 });
      const pegGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.36, 6);
      const pegCount = 24;
      for (let i = 0; i < pegCount; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / pegCount);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i + 1.1;
        const dir = new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta)
        ).normalize();
        const rod = new THREE.Mesh(pegGeo, pegMat);
        rod.position.copy(dir.clone().multiplyScalar(radius + 0.19));
        rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        group.add(rod);
      }
    }

    // Active targeting ligands (crimson spikes with diamond tips)
    if (variant.targeted) {
      const ligMat = new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.25 });
      const tipGeo = new THREE.ConeGeometry(0.075, 0.16, 6);
      const ligCount = 14;
      for (let i = 0; i < ligCount; i++) {
        const phi = Math.acos(1 - (2 * (i + 0.5)) / ligCount);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i + 2.1;
        const dir = new THREE.Vector3(
          Math.sin(phi) * Math.cos(theta),
          Math.cos(phi),
          Math.sin(phi) * Math.sin(theta)
        ).normalize();
        const tip = new THREE.Mesh(tipGeo, ligMat);
        tip.position.copy(dir.clone().multiplyScalar(radius + (variant.pegylated ? 0.4 : 0.22)));
        tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        group.add(tip);
      }
    }

    // Pointer rotation controls
    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    const onDown = (e: PointerEvent) => {
      rotRef.current.dragging = true;
      rotRef.current.lastX = e.clientX;
      rotRef.current.lastY = e.clientY;
      dom.style.cursor = 'grabbing';
    };
    const onMove = (e: PointerEvent) => {
      if (!rotRef.current.dragging) return;
      rotRef.current.yaw += (e.clientX - rotRef.current.lastX) * 0.012;
      rotRef.current.pitch = THREE.MathUtils.clamp(
        rotRef.current.pitch + (e.clientY - rotRef.current.lastY) * 0.012,
        -1.3,
        1.3
      );
      rotRef.current.lastX = e.clientX;
      rotRef.current.lastY = e.clientY;
    };
    const onUp = () => {
      rotRef.current.dragging = false;
      dom.style.cursor = 'grab';
    };
    dom.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let rafId = 0;
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (!rotRef.current.dragging) rotRef.current.yaw += 0.0055;
      group.rotation.y = rotRef.current.yaw;
      group.rotation.x = rotRef.current.pitch;
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      dom.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      renderer.dispose();
    };
  }, [variant.carrier, variant.predictedSizeNm, variant.predictedDlPct, variant.pegylated, variant.targeted]);

  const downloadSnapshot = () => {
    const canvas = containerRef.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${variant.id}_${variant.carrier}_3D_carrier.png`;
    a.click();
  };

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="w-full h-[340px] rounded-xl overflow-hidden border border-slate-300 bg-white shadow-inner"
      />
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-slate-700">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> API Payload</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" /> Surfactant Corona</span>
          <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: CARRIER_META[variant.carrier].color }} /> Core / Matrix</span>
          {variant.pegylated && <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> PEG Stealth</span>}
          {variant.targeted && <span className="inline-flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" /> Targeting Ligand</span>}
          <span className="text-slate-500">· Drag to rotate</span>
        </div>
        <button
          type="button"
          onClick={downloadSnapshot}
          className="px-2.5 py-1 rounded bg-slate-900 hover:bg-slate-700 text-white text-[10px] font-mono shrink-0"
        >
          Snapshot PNG
        </button>
      </div>
    </div>
  );
};
