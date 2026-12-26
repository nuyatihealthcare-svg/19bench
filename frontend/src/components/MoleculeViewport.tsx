import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Pause, Play, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { Module2Molecule } from '../types/experiment';
import {
  ELEMENT_COLORS,
  ELEMENT_RADII,
  generateMolBlock,
  generatePdbFile,
  generateSdfFile,
  parseSdfOrMolToGraph,
  parseSmilesToGraph,
} from '../services/smilesEngine';

type ViewMode = '2d' | 'ball_stick' | 'stick' | 'cpk';

interface MoleculeViewportProps {
  molecule: Module2Molecule;
  rdkitSvg?: string;
  rdkitVersion?: string;
  onFetch3d?: () => void;
  fetching3d?: boolean;
}

function downloadBlob(content: string, filename: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const MoleculeViewport: React.FC<MoleculeViewportProps> = ({
  molecule,
  rdkitSvg,
  rdkitVersion,
  onFetch3d,
  fetching3d,
}) => {
  const [mode, setMode] = useState<ViewMode>('2d');
  const [rotX, setRotX] = useState(0.32);
  const [rotY, setRotY] = useState(0.45);
  const [zoom, setZoom] = useState(1);
  const [autoSpin, setAutoSpin] = useState(true);
  const [copied, setCopied] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  const graph = useMemo(() => {
    if (molecule.sdf_3d) {
      const sdfGraph = parseSdfOrMolToGraph(molecule.sdf_3d);
      if (sdfGraph && sdfGraph.atoms.length > 0) return sdfGraph;
    }
    return parseSmilesToGraph(molecule.identity.canonical_smiles);
  }, [molecule.identity.canonical_smiles, molecule.sdf_3d]);

  // Compute bounding radius so any molecule fits cleanly inside the viewport
  const maxR = useMemo(() => {
    let m = 1;
    for (const a of graph.atoms) {
      const d = Math.hypot(a.x, a.y, a.z);
      if (d > m) m = d;
    }
    return m;
  }, [graph]);

  // Gentle 3D auto-spin
  useEffect(() => {
    if (mode === '2d' || !autoSpin) return;
    let raf = 0;
    const tick = () => {
      if (!dragRef.current.active) setRotY((y) => y + 0.008);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mode, autoSpin]);

  // Draw 3D modes onto crisp dark slate canvas
  useEffect(() => {
    if (mode === '2d') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Subtle instrument grid
    ctx.fillStyle = '#0b1016';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(45, 58, 72, 0.25)';
    ctx.lineWidth = 1;
    for (let x = 24; x < w; x += 24) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 24; y < h; y += 24) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }

    if (graph.atoms.length === 0) {
      ctx.fillStyle = '#788b9e';
      ctx.font = '12px IBM Plex Mono, monospace';
      ctx.textAlign = 'center';
      ctx.fillText('No parseable atoms — check SMILES', w / 2, h / 2);
      return;
    }

    const scale = (Math.min(w, h) * 0.36 * zoom) / maxR;
    const cosX = Math.cos(rotX), sinX = Math.sin(rotX);
    const cosY = Math.cos(rotY), sinY = Math.sin(rotY);

    const proj = graph.atoms.map((a) => {
      const x1 = a.x * cosY - a.z * sinY;
      const z1 = a.x * sinY + a.z * cosY;
      const y2 = a.y * cosX - z1 * sinX;
      const z2 = a.y * sinX + z1 * cosX;
      const persp = 1 / (1 - z2 * 0.045);
      return {
        atom: a,
        sx: w / 2 + x1 * scale * persp,
        sy: h / 2 + y2 * scale * persp,
        z: z2,
        persp,
      };
    });

    // Draw translucent surface shell behind CPK spheres
    if (mode === 'cpk') {
      const grd = ctx.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, Math.min(w, h) * 0.42 * zoom);
      grd.addColorStop(0, 'rgba(245, 166, 35, 0.08)');
      grd.addColorStop(0.65, 'rgba(11, 42, 48, 0.25)');
      grd.addColorStop(1, 'rgba(11, 42, 48, 0)');
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.42 * zoom, 0, Math.PI * 2);
      ctx.fill();
    }

    // Build painter-sorted render items (bonds + atoms)
    const items: Array<{ z: number; draw: () => void }> = [];

    if (mode !== 'cpk') {
      for (const b of graph.bonds) {
        const p1 = proj[b.a];
        const p2 = proj[b.b];
        if (!p1 || !p2) continue;
        const zAvg = (p1.z + p2.z) / 2;
        items.push({
          z: zAvg - 0.05,
          draw: () => {
            const dx = p2.sx - p1.sx;
            const dy = p2.sy - p1.sy;
            const len = Math.hypot(dx, dy) || 1;
            const nx = (-dy / len) * 2.6;
            const ny = (dx / len) * 2.6;
            const isHet = p1.atom.el !== 'C' || p2.atom.el !== 'C';
            ctx.strokeStyle =
              mode === 'stick'
                ? isHet ? '#72dce5' : '#F5A623'
                : isHet ? 'rgba(114, 220, 229, 0.85)' : 'rgba(181, 195, 209, 0.8)';
            ctx.lineWidth = mode === 'stick' ? 2.4 : 2.8;
            ctx.lineCap = 'round';
            if (b.order >= 2) {
              ctx.beginPath(); ctx.moveTo(p1.sx + nx, p1.sy + ny); ctx.lineTo(p2.sx + nx, p2.sy + ny); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(p1.sx - nx, p1.sy - ny); ctx.lineTo(p2.sx - nx, p2.sy - ny); ctx.stroke();
              if (b.order >= 3) {
                ctx.beginPath(); ctx.moveTo(p1.sx, p1.sy); ctx.lineTo(p2.sx, p2.sy); ctx.stroke();
              }
            } else if (b.order === 1.5) {
              ctx.beginPath(); ctx.moveTo(p1.sx, p1.sy); ctx.lineTo(p2.sx, p2.sy); ctx.stroke();
              ctx.save();
              ctx.setLineDash([3, 3]);
              ctx.strokeStyle = 'rgba(245, 166, 35, 0.75)';
              ctx.lineWidth = 1.4;
              ctx.beginPath(); ctx.moveTo(p1.sx + nx, p1.sy + ny); ctx.lineTo(p2.sx + nx, p2.sy + ny); ctx.stroke();
              ctx.restore();
            } else {
              ctx.beginPath(); ctx.moveTo(p1.sx, p1.sy); ctx.lineTo(p2.sx, p2.sy); ctx.stroke();
            }
          },
        });
      }
    }

    for (const p of proj) {
      if (mode === 'stick' && p.atom.el === 'C') continue;
      items.push({
        z: p.z,
        draw: () => {
          const baseRad = (ELEMENT_RADII[p.atom.el] || 0.42) * scale * p.persp;
          const rad =
            mode === 'cpk'
              ? Math.max(8, baseRad * 1.45)
              : mode === 'stick'
              ? Math.max(4, baseRad * 0.45)
              : Math.max(5, baseRad * 0.58);
          const col = ELEMENT_COLORS[p.atom.el] || '#9aaaba';
          const grad = ctx.createRadialGradient(p.sx - rad * 0.32, p.sy - rad * 0.32, rad * 0.1, p.sx, p.sy, rad);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.28, col);
          grad.addColorStop(1, '#10171f');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = mode === 'cpk' ? 'rgba(245, 166, 35, 0.25)' : 'rgba(0,0,0,0.45)';
          ctx.lineWidth = 0.8;
          ctx.stroke();

          if (mode !== 'stick' && p.atom.el !== 'C' && rad >= 6) {
            ctx.fillStyle = '#0b1016';
            ctx.font = `bold ${Math.max(8, Math.min(11, rad * 0.9))}px IBM Plex Mono, monospace`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.atom.el, p.sx, p.sy + 0.5);
          }
        },
      });
    }

    items.sort((a, b) => a.z - b.z);
    for (const it of items) it.draw();
  }, [mode, graph, rotX, rotY, zoom, maxR]);

  // 2D Skeletal SVG bounds
  const svg2d = useMemo(() => {
    const w = 480;
    const h = 250;
    if (graph.atoms.length === 0) return { w, h, scale: 1, atoms: [], bonds: [] };
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const a of graph.atoms) {
      if (a.x < minX) minX = a.x; if (a.x > maxX) maxX = a.x;
      if (a.y < minY) minY = a.y; if (a.y > maxY) maxY = a.y;
    }
    const spanX = Math.max(2, maxX - minX);
    const spanY = Math.max(2, maxY - minY);
    const scale = Math.min((w - 88) / spanX, (h - 76) / spanY) * zoom;
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const mapped = graph.atoms.map((a) => ({
      ...a,
      sx: w / 2 + (a.x - cx) * scale,
      sy: h / 2 + (a.y - cy) * scale,
    }));
    return { w, h, scale, atoms: mapped, bonds: graph.bonds };
  }, [graph, zoom]);

  const safeBase = (molecule.mol_id || 'molecule').toLowerCase().replace(/\W+/g, '_');

  return (
    <div className="ws-well p-2 space-y-2">
      {/* Mode Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {([
            { id: '2d' as const, label: '2D Skeletal' },
            { id: 'ball_stick' as const, label: '3D Ball & Stick' },
            { id: 'stick' as const, label: '3D Stick / Backbone' },
            { id: 'cpk' as const, label: 'CPK / Surface' },
          ]).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMode(t.id)}
              className={`px-2 py-1 text-[10px] font-mono border rounded-[2px] transition ${
                mode === t.id
                  ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                  : 'bg-[#141c24] text-[#b5c3d1] border-[#263340] hover:border-[#F5A623]/60'
              }`}
            >
              [ {t.label} ]
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          {mode !== '2d' && onFetch3d && (
            <button
              type="button"
              onClick={onFetch3d}
              disabled={fetching3d}
              className="px-2 py-0.5 text-[9.5px] font-mono bg-[#0B2A30] border border-[#19515a] text-[#72dce5] hover:border-[#F5A623] disabled:opacity-50"
              title="Fetch real MMFF94s energy-minimized 3D conformer SDF from PubChem"
            >
              {fetching3d ? 'Minimizing…' : 'Fetch 3D (MMFF94s)'}
            </button>
          )}
          {mode !== '2d' && (
            <button
              type="button"
              onClick={() => setAutoSpin((s) => !s)}
              className="ws-btn p-1"
              title={autoSpin ? 'Pause Rotation' : 'Auto Rotate'}
            >
              {autoSpin ? <Pause className="w-3 h-3 text-[#F5A623]" /> : <Play className="w-3 h-3" />}
            </button>
          )}
          <button type="button" onClick={() => setZoom((z) => Math.min(2.2, z + 0.2))} className="ws-btn p-1" title="Zoom In">
            <ZoomIn className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))} className="ws-btn p-1" title="Zoom Out">
            <ZoomOut className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => { setZoom(1); setRotX(0.32); setRotY(0.45); }}
            className="ws-btn p-1"
            title="Reset View"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Viewport Surface */}
      <div className="relative border border-[#263340] bg-[#0b1016] overflow-hidden">
        {mode === '2d' && rdkitSvg && (
          <span className="absolute top-1.5 right-2 z-10 px-1.5 py-0.5 text-[9px] font-mono ws-chip-ok pointer-events-none">
            RDKIT WASM {rdkitVersion ? `v${rdkitVersion}` : '2D'}
          </span>
        )}
        {mode !== '2d' && (
          <span
            className={`absolute top-1.5 right-2 z-10 px-1.5 py-0.5 text-[9px] font-mono pointer-events-none ${
              molecule.conformer_source === 'PUBCHEM_MMFF94S'
                ? 'ws-chip-ok'
                : molecule.sdf_3d
                  ? 'ws-chip-info'
                  : 'ws-chip-warn'
            }`}
          >
            {molecule.conformer_source === 'PUBCHEM_MMFF94S'
              ? 'PUBCHEM 3D · MMFF94s'
              : molecule.sdf_3d
                ? 'SDF 3D IMPORTED'
                : 'HEURISTIC 3D'}
          </span>
        )}
        {mode === '2d' ? (
          rdkitSvg ? (
            <div
              className="w-full h-[250px] flex items-center justify-center bg-[#0b1016] [&>svg]:max-w-full [&>svg]:max-h-[250px] [&>svg]:w-auto [&>svg]:h-auto"
              style={{ transform: zoom !== 1 ? `scale(${zoom})` : undefined, transformOrigin: 'center' }}
              dangerouslySetInnerHTML={{ __html: rdkitSvg }}
            />
          ) : (
          <svg viewBox={`0 0 ${svg2d.w} ${svg2d.h}`} className="w-full h-[250px] block">
            <defs>
              <pattern id="m2Grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(45,58,72,0.22)" strokeWidth="1" />
              </pattern>
            </defs>
            <rect width="100%" height="100%" fill="url(#m2Grid)" />
            {svg2d.atoms.length === 0 ? (
              <text x="240" y="125" textAnchor="middle" fill="#788b9e" fontSize="11">
                Enter a valid SMILES or resolve a compound
              </text>
            ) : (
              <>
                {svg2d.bonds.map((b, idx) => {
                  const a1 = svg2d.atoms[b.a];
                  const a2 = svg2d.atoms[b.b];
                  if (!a1 || !a2) return null;
                  const dx = a2.sx - a1.sx;
                  const dy = a2.sy - a1.sy;
                  const len = Math.hypot(dx, dy) || 1;
                  const nx = (-dy / len) * 2.8;
                  const ny = (dx / len) * 2.8;
                  const stroke = a1.el !== 'C' || a2.el !== 'C' ? '#72dce5' : '#d5e0eb';
                  if (b.order >= 2) {
                    return (
                      <g key={idx}>
                        <line x1={a1.sx + nx} y1={a1.sy + ny} x2={a2.sx + nx} y2={a2.sy + ny} stroke={stroke} strokeWidth={1.7} />
                        <line x1={a1.sx - nx} y1={a1.sy - ny} x2={a2.sx - nx} y2={a2.sy - ny} stroke={stroke} strokeWidth={1.7} />
                        {b.order >= 3 && (
                          <line x1={a1.sx} y1={a1.sy} x2={a2.sx} y2={a2.sy} stroke={stroke} strokeWidth={1.5} />
                        )}
                      </g>
                    );
                  }
                  if (b.order === 1.5) {
                    return (
                      <g key={idx}>
                        <line x1={a1.sx} y1={a1.sy} x2={a2.sx} y2={a2.sy} stroke="#e4ebf2" strokeWidth={1.8} />
                        <line x1={a1.sx + nx} y1={a1.sy + ny} x2={a2.sx + nx} y2={a2.sy + ny} stroke="#F5A623" strokeWidth={1.2} strokeDasharray="3 2.5" />
                      </g>
                    );
                  }
                  return <line key={idx} x1={a1.sx} y1={a1.sy} x2={a2.sx} y2={a2.sy} stroke={stroke} strokeWidth={1.8} />;
                })}
                {svg2d.atoms.map((a) => {
                  const showLabel = a.el !== 'C' || a.charge !== 0;
                  if (!showLabel) return null;
                  const col = ELEMENT_COLORS[a.el] || '#F5A623';
                  const lbl = `${a.el}${a.explicitH + a.implicitH > 0 ? (a.explicitH + a.implicitH === 1 ? 'H' : `H${a.explicitH + a.implicitH}`) : ''}${a.charge > 0 ? '+' : a.charge < 0 ? '−' : ''}`;
                  return (
                    <g key={a.id}>
                      <circle cx={a.sx} cy={a.sy} r={9} fill="#0b1016" />
                      <text x={a.sx} y={a.sy + 3.5} textAnchor="middle" fill={col} fontSize="10" fontWeight="bold">
                        {lbl}
                      </text>
                    </g>
                  );
                })}
              </>
            )}
          </svg>
          )
        ) : (
          <canvas
            ref={canvasRef}
            width={520}
            height={250}
            className="w-full h-[250px] block cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => {
              dragRef.current = { active: true, x: e.clientX, y: e.clientY };
            }}
            onPointerMove={(e) => {
              if (!dragRef.current.active) return;
              const dx = e.clientX - dragRef.current.x;
              const dy = e.clientY - dragRef.current.y;
              dragRef.current.x = e.clientX;
              dragRef.current.y = e.clientY;
              setRotY((y) => y + dx * 0.012);
              setRotX((x) => x + dy * 0.012);
            }}
            onPointerUp={() => { dragRef.current.active = false; }}
            onPointerLeave={() => { dragRef.current.active = false; }}
            onWheel={(e) => {
              e.preventDefault();
              setZoom((z) => Math.max(0.5, Math.min(2.2, z - e.deltaY * 0.001)));
            }}
          />
        )}

        <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between pointer-events-none text-[9.5px] font-mono text-[#788b9e]">
          <span>
            {molecule.sdf_3d ? '3D SOURCE: PUBCHEM CONFORMER' : '3D SOURCE: DETERMINISTIC GRAPH EMBED'} · {graph.atoms.length} ATOMS · {graph.bonds.length} BONDS
          </span>
          {mode !== '2d' && <span>DRAG TO ROTATE · SCROLL TO ZOOM</span>}
        </div>
      </div>

      {/* Export Bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => downloadBlob(generateSdfFile(molecule, graph), `${safeBase}.sdf`)}
          className="ws-btn px-2 py-1 inline-flex items-center gap-1"
        >
          <Download className="w-3 h-3 text-[#F5A623]" /> Export .SDF
        </button>
        <button
          type="button"
          onClick={() => downloadBlob(generateMolBlock(molecule, graph), `${safeBase}.mol`)}
          className="ws-btn px-2 py-1 inline-flex items-center gap-1"
        >
          <Download className="w-3 h-3 text-[#72dce5]" /> Export .MOL
        </button>
        <button
          type="button"
          onClick={() => downloadBlob(generatePdbFile(molecule, graph), `${safeBase}.pdb`)}
          className="ws-btn px-2 py-1 inline-flex items-center gap-1"
        >
          <Download className="w-3 h-3 text-[#6ee0b0]" /> Export .PDB
        </button>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(molecule.identity.canonical_smiles).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 1600);
          }}
          className="ws-btn px-2 py-1 inline-flex items-center gap-1 ml-auto"
        >
          {copied ? <Check className="w-3 h-3 text-[#2ea873]" /> : <Copy className="w-3 h-3" />}
          {copied ? 'Copied SMILES' : 'Copy Canonical SMILES'}
        </button>
      </div>
    </div>
  );
};
