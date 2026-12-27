import React, { useEffect, useRef, useState } from 'react';
import { Camera, Film, Pause, Play, RotateCcw, Volume2, VolumeX, ZoomIn, ZoomOut } from 'lucide-react';
import { INTERACTION_COLORS } from '../../data/module3DockingConfig';
import type { BindingSiteConfig, CameraKeyframe, LigandRefRecord, TargetDockingResult, TargetPanelRecord } from '../../types/module3';
import { sonificationEngine } from './sonificationEngine';
import { RealProteinViewer3D } from './RealProteinViewer3D';
import { HumanAnatomyAtlas3D } from './HumanAnatomyAtlas3D';

interface DockingViewport3DProps {
  runId: string;
  target: TargetPanelRecord;
  ligand: LigandRefRecord;
  bindingSite: BindingSiteConfig;
  result: TargetDockingResult;
  keyframes: CameraKeyframe[];
  onSaveKeyframe: (kf: CameraKeyframe) => void;
  audioEnabled: boolean;
  audioVolume: number;
  onToggleAudio: () => void;
  onChangeVolume: (v: number) => void;
  onVideoExported?: (url: string) => void;
  onSelectAtlasReceptor?: (target: TargetPanelRecord) => void;
  activeViewMode?: 'atlas' | 'webgl' | 'sim';
  onChangeViewMode?: (mode: 'atlas' | 'webgl' | 'sim') => void;
}

export const DockingViewport3D: React.FC<DockingViewport3DProps> = ({
  runId,
  target,
  ligand,
  bindingSite,
  result,
  keyframes,
  onSaveKeyframe,
  audioEnabled,
  audioVolume,
  onToggleAudio,
  onChangeVolume,
  onVideoExported,
  onSelectAtlasReceptor,
  activeViewMode,
  onChangeViewMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  const [internalViewMode, setInternalViewMode] = useState<'atlas' | 'webgl' | 'sim'>('atlas');
  const viewMode = activeViewMode ?? internalViewMode;
  const setViewMode = (m: 'atlas' | 'webgl' | 'sim') => {
    setInternalViewMode(m);
    onChangeViewMode?.(m);
  };
  const [rotX, setRotX] = useState(0.32);
  const [rotY, setRotY] = useState(0.55);
  const [zoom, setZoom] = useState(1.0);
  const [playing, setPlaying] = useState(true);
  const [phaseT, setPhaseT] = useState(0.65); // 0..1: approach -> entry -> lock -> contacts
  const [recording, setRecording] = useState(false);

  const stageLabel =
    phaseT < 0.25 ? 'APPROACH' : phaseT < 0.55 ? 'POCKET ENTRY' : phaseT < 0.8 ? 'CONFORMER LOCK' : 'CONTACT PULSES';

  // Playback animation loop (only runs in Animated Sim mode)
  useEffect(() => {
    if (viewMode !== 'sim' || !playing) return;
    let raf = 0;
    const tick = () => {
      if (!dragRef.current.active) {
        setRotY((y) => y + 0.005);
      }
      setPhaseT((t) => (t >= 1 ? 0.0 : t + 0.0032));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [viewMode, playing]);

  // Opt-in sonification trigger when playback starts/unmutes
  useEffect(() => {
    sonificationEngine.setEnabled(audioEnabled, audioVolume);
    if (audioEnabled && playing) {
      sonificationEngine.playSequenceArpeggio(result.sequence_sample);
      sonificationEngine.startAmbient();
    } else {
      sonificationEngine.stopAmbient();
    }
    return () => sonificationEngine.stopAmbient();
  }, [audioEnabled, playing, result.sequence_sample]);

  useEffect(() => {
    sonificationEngine.setVolume(audioVolume);
  }, [audioVolume]);

  // Render crisp 3D pocket + animated ligand + contacts onto canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Instrument dark-slate canvas + subtle coordinate grid
    ctx.fillStyle = '#090e14';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(45, 58, 72, 0.22)';
    ctx.lineWidth = 1;
    for (let x = 28; x < w; x += 28) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 28; y < h; y += 28) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);
    const scale = 28 * zoom;

    const project = (x: number, y: number, z: number) => {
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;
      const p = 1 / (1 - z2 * 0.05);
      return { sx: w / 2 + x1 * scale * p, sy: h / 2 + y2 * scale * p, z: z2, p };
    };

    // 1. Stylized protein cavity ribbon helices around origin
    for (let strand = 0; strand < 2; strand++) {
      ctx.beginPath();
      for (let i = 0; i <= 56; i++) {
        const a = (i / 56) * Math.PI * 3.2 + strand * Math.PI;
        const r = 3.2 + Math.sin(a * 0.7) * 0.45;
        const x = Math.cos(a) * r;
        const y = (i / 56 - 0.5) * 4.4;
        const z = Math.sin(a) * r;
        const pt = project(x, y, z);
        if (i === 0) ctx.moveTo(pt.sx, pt.sy);
        else ctx.lineTo(pt.sx, pt.sy);
      }
      ctx.strokeStyle = strand === 0 ? 'rgba(114, 220, 229, 0.35)' : 'rgba(56, 189, 248, 0.24)';
      ctx.lineWidth = 4.2;
      ctx.lineCap = 'round';
      ctx.stroke();
    }

    // 2. Wireframe binding-site grid box (tinted amber when USER_DEFINED_SITE)
    const bs = 1.95;
    const corners = [
      [-bs, -bs, -bs], [bs, -bs, -bs], [bs, bs, -bs], [-bs, bs, -bs],
      [-bs, -bs, bs], [bs, -bs, bs], [bs, bs, bs], [-bs, bs, bs],
    ].map(([x, y, z]) => project(x, y, z));
    const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    ctx.strokeStyle = bindingSite.is_user_defined_site
      ? 'rgba(245, 166, 35, 0.55)'
      : 'rgba(110, 224, 176, 0.38)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    for (const [a, b] of edges) {
      ctx.beginPath();
      ctx.moveTo(corners[a].sx, corners[a].sy);
      ctx.lineTo(corners[b].sx, corners[b].sy);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 3. Key pocket residue anchors (wider radius so labels never crowd ligand)
    const residuePts = result.contacts.map((c, idx) => {
      const ang = (idx * Math.PI * 2) / Math.max(1, result.contacts.length) + 0.35;
      const rx = Math.cos(ang) * 3.55;
      const ry = Math.sin(ang) * 2.15;
      const rz = Math.sin(ang * 1.1) * 1.8;
      return { contact: c, ...project(rx, ry, rz) };
    });

    // 4. Ligand approach -> pocket entry -> lock offset
    const approachFrac = Math.max(0, 1 - Math.min(1, phaseT / 0.65));
    const ease = approachFrac * approachFrac;
    const ligOffsetX = ease * 3.8;
    const ligOffsetY = -ease * 1.8;
    const ligOffsetZ = ease * 2.2;

    const ligNodes = [
      [0, 0, 0],
      [-0.75, 0.42, 0.1],
      [0.75, 0.35, -0.15],
      [-1.15, -0.35, 0.25],
      [1.1, -0.45, -0.2],
      [0, -0.78, 0.12],
      [0.35, 0.95, 0.2],
    ].map(([x, y, z]) => project(x + ligOffsetX, y + ligOffsetY, z + ligOffsetZ));

    const ligEdges = [[0,1],[0,2],[1,3],[2,4],[0,5],[2,6],[1,5]];

    // 5. Animated contact lines once ligand enters pocket
    if (phaseT >= 0.55) {
      const pulse = 0.55 + Math.sin(phaseT * Math.PI * 10) * 0.35;
      residuePts.forEach((rp, idx) => {
        const targetNode = ligNodes[idx % ligNodes.length];
        const col = INTERACTION_COLORS[rp.contact.interaction] || '#F5A623';
        ctx.strokeStyle = col;
        ctx.globalAlpha = pulse;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(rp.sx, rp.sy);
        ctx.lineTo(targetNode.sx, targetNode.sy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      });
    }

    // 6. Draw residue anchors & radially-offset pill labels (zero overlap)
    residuePts.forEach((rp) => {
      const col = INTERACTION_COLORS[rp.contact.interaction] || '#72dce5';
      ctx.beginPath();
      ctx.arc(rp.sx, rp.sy, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();

      const dx = rp.sx - w / 2;
      const dy = rp.sy - h / 2;
      const dLen = Math.hypot(dx, dy) || 1;
      const lx = Math.max(36, Math.min(w - 36, rp.sx + (dx / dLen) * 26));
      const ly = Math.max(28, Math.min(h - 24, rp.sy + (dy / dLen) * 18));

      ctx.font = 'bold 9.5px IBM Plex Mono, monospace';
      const tw = ctx.measureText(rp.contact.residue).width;
      ctx.fillStyle = 'rgba(9, 14, 20, 0.88)';
      ctx.fillRect(lx - tw / 2 - 4, ly - 8, tw + 8, 13);
      ctx.strokeStyle = col;
      ctx.lineWidth = 0.7;
      ctx.strokeRect(lx - tw / 2 - 4, ly - 8, tw + 8, 13);
      ctx.fillStyle = '#e4ebf2';
      ctx.textAlign = 'center';
      ctx.fillText(rp.contact.residue, lx, ly + 1.5);
    });

    // 7. Draw ligand backbone & glowing atoms
    ctx.strokeStyle = '#F5A623';
    ctx.lineWidth = 2.8;
    for (const [a, b] of ligEdges) {
      ctx.beginPath();
      ctx.moveTo(ligNodes[a].sx, ligNodes[a].sy);
      ctx.lineTo(ligNodes[b].sx, ligNodes[b].sy);
      ctx.stroke();
    }
    ligNodes.forEach((n, idx) => {
      ctx.beginPath();
      ctx.arc(n.sx, n.sy, idx === 0 ? 6.5 : 4.8, 0, Math.PI * 2);
      ctx.fillStyle = idx % 2 === 0 ? '#F5A623' : '#72dce5';
      ctx.fill();
      ctx.strokeStyle = '#090e14';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });

    // 8. Watermark telemetry overlay (preserved in exported video)
    ctx.font = '10px IBM Plex Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(228, 235, 242, 0.88)';
    ctx.fillText(`${runId} · ${ligand.ligand_id} → ${target.pdb_or_af_id} (${target.taxon_kingdom})`, 10, 16);
    ctx.fillStyle = '#F5A623';
    ctx.fillText(`ΔG Proxy: ${result.affinity_proxy_kcal_mol} kcal/mol · Stage: ${stageLabel}`, 10, h - 10);
  }, [rotX, rotY, zoom, phaseT, runId, target, ligand, bindingSite, result, stageLabel]);

  const handleExportVideo = () => {
    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') return;
    setRecording(true);
    // Auto-mute audio during formal exports
    sonificationEngine.stopAmbient();
    const stream = canvas.captureStream(30);
    const chunks: BlobPart[] = [];
    const rec = new MediaRecorder(stream, { mimeType: 'video/webm' });
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${runId}_${ligand.ligand_id}_${target.pdb_or_af_id}.webm`;
      a.click();
      onVideoExported?.(url);
      setRecording(false);
    };
    rec.start();
    setPlaying(true);
    setPhaseT(0);
    setTimeout(() => {
      if (rec.state !== 'inactive') rec.stop();
    }, 4500);
  };

  return (
    <div className="ws-panel p-2 space-y-1.5">
      {/* Primary Viewer Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-[#263340] pb-1.5">
        <div className="inline-flex border border-[#263340] bg-[#0b1016]">
          <button
            type="button"
            onClick={() => setViewMode('atlas')}
            className={`px-2 py-0.5 text-[9.5px] font-mono ${
              viewMode === 'atlas' ? 'bg-[#F5A623] text-[#101316] font-bold' : 'text-[#788b9e] hover:text-white'
            }`}
          >
            Human 3D Atlas
          </button>
          <button
            type="button"
            onClick={() => setViewMode('webgl')}
            className={`px-2 py-0.5 text-[9.5px] font-mono ${
              viewMode === 'webgl' ? 'bg-[#F5A623] text-[#101316] font-bold' : 'text-[#788b9e] hover:text-white'
            }`}
          >
            Real 3Dmol Ribbon
          </button>
          <button
            type="button"
            onClick={() => setViewMode('sim')}
            className={`px-2 py-0.5 text-[9.5px] font-mono ${
              viewMode === 'sim' ? 'bg-[#F5A623] text-[#101316] font-bold' : 'text-[#788b9e] hover:text-white'
            }`}
          >
            Animated Sim
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleAudio}
            className={`px-1.5 py-0.5 text-[9.5px] font-mono border inline-flex items-center gap-1 ${
              audioEnabled ? 'bg-[#102a21] border-[#266b51] text-[#6ee0b0]' : 'bg-[#141c24] border-[#263340] text-[#788b9e]'
            }`}
            title="Opt-in amino-acid sequence sonification (muted by default)"
          >
            {audioEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
            {audioEnabled ? 'Audio ON' : 'Muted'}
          </button>
          {audioEnabled && (
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={audioVolume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              className="w-14 accent-[#F5A623]"
              title="Sonification volume"
            />
          )}
        </div>
      </div>

      {viewMode === 'atlas' ? (
        <HumanAnatomyAtlas3D
          onSelectReceptor={(t) => {
            onSelectAtlasReceptor?.(t);
            setViewMode('webgl');
          }}
        />
      ) : viewMode === 'webgl' ? (
        <RealProteinViewer3D
          target={target}
          ligand={ligand}
          bindingSite={bindingSite}
          isUserDefinedSite={bindingSite.is_user_defined_site}
        />
      ) : (
        <>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            className="ws-btn px-2 py-0.5 text-[10px] font-mono inline-flex items-center gap-1"
          >
            {playing ? <Pause className="w-3 h-3 text-[#F5A623]" /> : <Play className="w-3 h-3 text-[#6ee0b0]" />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => onSaveKeyframe({
              id: `kf-${Date.now()}`,
              label: `Angle ${keyframes.length + 1} (${stageLabel})`,
              rotX: Number(rotX.toFixed(2)),
              rotY: Number(rotY.toFixed(2)),
              zoom: Number(zoom.toFixed(2)),
              phase: phaseT < 0.25 ? 'approach' : phaseT < 0.55 ? 'entry' : phaseT < 0.8 ? 'lock' : 'contacts',
            })}
            className="ws-btn px-2 py-0.5 text-[10px] font-mono inline-flex items-center gap-1"
            title="Save camera angle keyframe"
          >
            <Camera className="w-3 h-3 text-[#72dce5]" /> Keyframe ({keyframes.length})
          </button>
          <button
            type="button"
            onClick={handleExportVideo}
            disabled={recording}
            className="ws-btn-amber px-2 py-0.5 text-[10px] inline-flex items-center gap-1 disabled:opacity-50"
            title="Client-side WebM video export (auto-muted)"
          >
            <Film className="w-3 h-3" /> {recording ? 'Recording 4.5s…' : 'Export Video'}
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onToggleAudio}
            className={`px-1.5 py-0.5 text-[9.5px] font-mono border inline-flex items-center gap-1 ${
              audioEnabled ? 'bg-[#102a21] border-[#266b51] text-[#6ee0b0]' : 'bg-[#141c24] border-[#263340] text-[#788b9e]'
            }`}
            title="Opt-in amino-acid sequence sonification (muted by default)"
          >
            {audioEnabled ? <Volume2 className="w-3 h-3" /> : <VolumeX className="w-3 h-3" />}
            {audioEnabled ? 'Audio ON' : 'Muted'}
          </button>
          {audioEnabled && (
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={audioVolume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              className="w-14 accent-[#F5A623]"
              title="Sonification volume"
            />
          )}
          <button type="button" onClick={() => setZoom((z) => Math.min(2.0, z + 0.15))} className="ws-btn p-1"><ZoomIn className="w-3 h-3" /></button>
          <button type="button" onClick={() => setZoom((z) => Math.max(0.6, z - 0.15))} className="ws-btn p-1"><ZoomOut className="w-3 h-3" /></button>
          <button type="button" onClick={() => { setRotX(0.32); setRotY(0.55); setZoom(1.0); }} className="ws-btn p-1"><RotateCcw className="w-3 h-3" /></button>
        </div>
      </div>

      {/* 3D Canvas */}
      <div className="relative border border-[#263340] bg-[#090e14]">
        <canvas
          ref={canvasRef}
          width={560}
          height={265}
          className="w-full h-[260px] block cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => { dragRef.current = { active: true, x: e.clientX, y: e.clientY }; }}
          onPointerMove={(e) => {
            if (!dragRef.current.active) return;
            const dx = e.clientX - dragRef.current.x;
            const dy = e.clientY - dragRef.current.y;
            dragRef.current.x = e.clientX;
            dragRef.current.y = e.clientY;
            setRotY((y) => y + dx * 0.01);
            setRotX((x) => Math.max(-1.2, Math.min(1.2, x + dy * 0.01)));
          }}
          onPointerUp={() => { dragRef.current.active = false; }}
          onPointerLeave={() => { dragRef.current.active = false; }}
        />
        <span className={`absolute top-1.5 right-2 px-1.5 py-0.5 text-[9px] font-mono pointer-events-none ${
          bindingSite.is_user_defined_site ? 'ws-chip-warn' : 'ws-chip-ok'
        }`}>
          {bindingSite.is_user_defined_site ? 'USER_DEFINED_SITE' : bindingSite.mode}
        </span>
      </div>

      {/* Timeline Scrubber & Keyframes */}
      <div className="flex flex-wrap items-center gap-2 text-[9.5px] font-mono text-[#788b9e]">
        <span className="shrink-0 text-[#F5A623]">{stageLabel}</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={phaseT}
          onChange={(e) => { setPlaying(false); setPhaseT(Number(e.target.value)); }}
          className="flex-1 min-w-[120px] h-1.5 appearance-none rounded-none cursor-pointer accent-[#F5A623]"
          style={{
            background: `linear-gradient(to right, #F5A623 ${Math.round(phaseT * 100)}%, #1b2633 ${Math.round(phaseT * 100)}%)`,
          }}
        />
        <span className="shrink-0 text-[9px]">CLIENT FALLBACK VIDEO</span>
      </div>
      <div className="flex flex-wrap gap-1">
        {keyframes.map((kf) => (
          <button
            key={kf.id}
            type="button"
            onClick={() => {
              setRotX(kf.rotX);
              setRotY(kf.rotY);
              setZoom(kf.zoom);
              setPhaseT(kf.phase === 'approach' ? 0.1 : kf.phase === 'entry' ? 0.4 : kf.phase === 'lock' ? 0.68 : 0.92);
              setPlaying(false);
            }}
            className="px-1.5 py-0.5 text-[9px] font-mono bg-[#10171f] border border-[#263340] text-[#b5c3d1] hover:border-[#F5A623]"
          >
            {kf.label}
          </button>
        ))}
      </div>
        </>
      )}
    </div>
  );
};
