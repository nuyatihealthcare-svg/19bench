import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Eraser, Move, Undo2, Trash2 } from 'lucide-react';
import { ELEMENT_COLORS, parseSmilesToGraph, type ParsedAtom, type ParsedBond } from '../services/smilesEngine';

interface MoleculeSketcherProps {
  smiles: string;
  onChangeSmiles: (smiles: string) => void;
}

type ToolMode = 'add' | 'bond' | 'wedge' | 'dash' | 'move' | 'erase';
type StereoBond = ParsedBond & { stereo?: 'wedge' | 'dash' };
const ELEMENTS = ['C', 'N', 'O', 'S', 'F', 'Cl', 'Br', 'P'] as const;

const FUSED_TEMPLATES: Array<{ label: string; smiles: string }> = [
  { label: '+Naphth', smiles: 'c1ccc2ccccc2c1' },
  { label: '+Quin', smiles: 'c1ccc2ncccc2c1' },
  { label: '+Indole', smiles: 'c1ccc2[nH]ccc2c1' },
  { label: '+Coumarin', smiles: 'O=c1ccc2ccccc2o1' },
  { label: '+Biphenyl', smiles: 'c1ccc(-c2ccccc2)cc1' },
];

interface SketchGraph {
  atoms: ParsedAtom[];
  bonds: StereoBond[];
}

function serializeGraphToSmiles(graph: SketchGraph): string {
  const { atoms, bonds } = graph;
  if (atoms.length === 0) return '';

  const adj = new Map<number, Array<{ to: number; order: number }>>();
  for (const a of atoms) adj.set(a.id, []);
  for (const b of bonds) {
    adj.get(b.a)?.push({ to: b.b, order: b.order });
    adj.get(b.b)?.push({ to: b.a, order: b.order });
  }

  // Detect ring closure edges via DFS spanning tree
  const visited = new Set<number>();
  const ringClosures = new Map<string, number>();
  let nextRing = 1;
  const edgeKey = (u: number, v: number) => (u < v ? `${u}:${v}` : `${v}:${u}`);

  const findRings = (u: number, parent: number | null) => {
    visited.add(u);
    for (const { to } of adj.get(u) || []) {
      if (to === parent) continue;
      if (visited.has(to)) {
        const k = edgeKey(u, to);
        if (!ringClosures.has(k) && nextRing <= 9) {
          ringClosures.set(k, nextRing++);
        }
      } else {
        findRings(to, u);
      }
    }
  };
  for (const a of atoms) {
    if (!visited.has(a.id)) findRings(a.id, null);
  }

  const emitted = new Set<number>();
  const closedDone = new Set<string>();
  const atomToken = (a: ParsedAtom) => {
    const sym = a.aromatic ? a.el.toLowerCase() : a.el;
    if (a.charge !== 0) {
      const ch = a.charge > 0 ? `+${a.charge > 1 ? a.charge : ''}` : `-${a.charge < -1 ? -a.charge : ''}`;
      return `[${sym}${ch}]`;
    }
    return sym;
  };
  const bondSym = (order: number) => (order >= 3 ? '#' : order >= 2 ? '=' : '');

  const build = (u: number, parent: number | null): string => {
    emitted.add(u);
    const atom = atoms.find((x) => x.id === u)!;
    let out = atomToken(atom);

    const closuresHere: string[] = [];
    const children: Array<{ to: number; order: number }> = [];
    for (const e of adj.get(u) || []) {
      if (e.to === parent) continue;
      const k = edgeKey(u, e.to);
      if (ringClosures.has(k)) {
        const rNum = ringClosures.get(k)!;
        closuresHere.push(`${closedDone.has(k) ? '' : bondSym(e.order)}${rNum}`);
        closedDone.add(k);
      } else if (!emitted.has(e.to)) {
        children.push(e);
      }
    }
    out += closuresHere.join('');

    children.forEach((ch, idx) => {
      const sub = `${bondSym(ch.order)}${build(ch.to, u)}`;
      if (idx < children.length - 1) out += `(${sub})`;
      else out += sub;
    });
    return out;
  };

  const parts: string[] = [];
  for (const a of atoms) {
    if (!emitted.has(a.id)) parts.push(build(a.id, null));
  }
  return parts.join('.');
}

export const MoleculeSketcher: React.FC<MoleculeSketcherProps> = ({ smiles, onChangeSmiles }) => {
  const [graph, setGraph] = useState<SketchGraph>(() => {
    const p = parseSmilesToGraph(smiles);
    return { atoms: p.atoms, bonds: p.bonds };
  });
  const [history, setHistory] = useState<SketchGraph[]>([]);
  const [tool, setTool] = useState<ToolMode>('add');
  const [element, setElement] = useState<string>('C');
  const [bondOrder, setBondOrder] = useState<number>(1);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [lastEmitted, setLastEmitted] = useState<string>(smiles);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<{ atomId: number; active: boolean } | null>(null);

  // Sync external SMILES changes into the sketcher graph
  useEffect(() => {
    if (smiles === lastEmitted) return;
    const p = parseSmilesToGraph(smiles);
    setGraph({ atoms: p.atoms, bonds: p.bonds });
    setLastEmitted(smiles);
    setSelectedId(null);
  }, [smiles, lastEmitted]);

  const commit = (next: SketchGraph) => {
    setHistory((h) => [...h.slice(-14), graph]);
    setGraph(next);
    const out = serializeGraphToSmiles(next);
    setLastEmitted(out);
    onChangeSmiles(out);
  };

  const view = useMemo(() => {
    const w = 480;
    const h = 230;
    if (graph.atoms.length === 0) {
      return { w, h, scale: 32, cx: 0, cy: 0, atoms: [] as Array<ParsedAtom & { sx: number; sy: number }>, bonds: [] as StereoBond[] };
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const a of graph.atoms) {
      if (a.x < minX) minX = a.x; if (a.x > maxX) maxX = a.x;
      if (a.y < minY) minY = a.y; if (a.y > maxY) maxY = a.y;
    }
    const scale = Math.min((w - 86) / Math.max(2.5, maxX - minX), (h - 70) / Math.max(2.5, maxY - minY));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    return {
      w,
      h,
      scale,
      cx,
      cy,
      atoms: graph.atoms.map((a) => ({
        ...a,
        sx: w / 2 + (a.x - cx) * scale,
        sy: h / 2 + (a.y - cy) * scale,
      })),
      bonds: graph.bonds,
    };
  }, [graph]);

  const nextId = () => (graph.atoms.length ? Math.max(...graph.atoms.map((a) => a.id)) + 1 : 0);

  const handleAddTemplate = (tplSmiles: string) => {
    const parsed = parseSmilesToGraph(tplSmiles);
    if (!parsed.atoms.length) return;
    const startId = nextId();
    const anchor = selectedId !== null ? graph.atoms.find((a) => a.id === selectedId) : graph.atoms[graph.atoms.length - 1];
    const offsetX = anchor ? anchor.x + 2.8 : 0;
    const offsetY = anchor ? anchor.y : 0;
    const idMap = new Map<number, number>();
    const newAtoms = parsed.atoms.map((a, idx) => {
      const nid = startId + idx;
      idMap.set(a.id, nid);
      return { ...a, id: nid, x: a.x + offsetX, y: a.y + offsetY };
    });
    const newBonds: StereoBond[] = parsed.bonds.map((b) => ({
      a: idMap.get(b.a)!,
      b: idMap.get(b.b)!,
      order: b.order,
    }));
    if (anchor) {
      newBonds.push({ a: anchor.id, b: newAtoms[0].id, order: 1 });
    }
    setSelectedId(newAtoms[0].id);
    commit({ atoms: [...graph.atoms, ...newAtoms], bonds: [...graph.bonds, ...newBonds] });
  };

  const handleBondClick = (idx: number) => {
    if (tool !== 'wedge' && tool !== 'dash') return;
    const bonds = [...graph.bonds];
    const current = bonds[idx];
    bonds[idx] = { ...current, order: 1, stereo: current.stereo === tool ? undefined : tool };
    setHistory((h) => [...h.slice(-14), graph]);
    setGraph({ atoms: graph.atoms, bonds });
  };

  const handleAtomClick = (atomId: number) => {
    if (tool === 'move') return;
    if (tool === 'erase') {
      const atoms = graph.atoms.filter((a) => a.id !== atomId);
      const bonds = graph.bonds.filter((b) => b.a !== atomId && b.b !== atomId);
      setSelectedId(null);
      commit({ atoms, bonds });
      return;
    }

    if (tool === 'bond' || tool === 'wedge' || tool === 'dash') {
      if (selectedId === null) {
        setSelectedId(atomId);
        return;
      }
      if (selectedId === atomId) {
        setSelectedId(null);
        return;
      }
      const existingIdx = graph.bonds.findIndex(
        (b) => (b.a === selectedId && b.b === atomId) || (b.a === atomId && b.b === selectedId)
      );
      const bonds = [...graph.bonds];
      if (existingIdx >= 0) {
        if (tool === 'wedge' || tool === 'dash') {
          bonds[existingIdx] = {
            ...bonds[existingIdx],
            order: 1,
            stereo: bonds[existingIdx].stereo === tool ? undefined : tool,
          };
        } else {
          bonds[existingIdx] = { ...bonds[existingIdx], order: bonds[existingIdx].order >= 3 ? 1 : bonds[existingIdx].order + 1 };
        }
      } else {
        bonds.push({
          a: selectedId,
          b: atomId,
          order: tool === 'bond' ? bondOrder : 1,
          stereo: tool === 'wedge' || tool === 'dash' ? tool : undefined,
        });
      }
      setSelectedId(null);
      commit({ atoms: graph.atoms, bonds });
      return;
    }

    // Add mode: sprout a new atom off clicked atom, or re-label if Shift isn't needed
    const src = graph.atoms.find((a) => a.id === atomId);
    if (!src) return;
    if (element !== 'C' && src.el !== element && graph.bonds.filter((b) => b.a === atomId || b.b === atomId).length <= 1) {
      // Allow quick heteroatom swap on terminal atom
      const atoms = graph.atoms.map((a) => (a.id === atomId ? { ...a, el: element, aromatic: false } : a));
      setSelectedId(atomId);
      commit({ atoms, bonds: graph.bonds });
      return;
    }
    const id = nextId();
    const angle = ((id * 67) % 360) * (Math.PI / 180);
    const newAtom: ParsedAtom = {
      id,
      el: element,
      aromatic: false,
      charge: 0,
      explicitH: 0,
      implicitH: 0,
      x: src.x + Math.cos(angle) * 1.45,
      y: src.y + Math.sin(angle) * 1.45,
      z: 0,
    };
    setSelectedId(id);
    commit({
      atoms: [...graph.atoms, newAtom],
      bonds: [...graph.bonds, { a: atomId, b: id, order: bondOrder }],
    });
  };

  const handleAddRing = (size: 5 | 6, aromatic: boolean) => {
    const startId = nextId();
    const anchor = selectedId !== null ? graph.atoms.find((a) => a.id === selectedId) : graph.atoms[graph.atoms.length - 1];
    const baseX = anchor ? anchor.x + 2.2 : 0;
    const baseY = anchor ? anchor.y : 0;
    const radius = size === 6 ? 1.42 : 1.25;
    const newAtoms: ParsedAtom[] = [];
    const newBonds: ParsedBond[] = [];

    for (let i = 0; i < size; i++) {
      const th = (i * 2 * Math.PI) / size + Math.PI;
      newAtoms.push({
        id: startId + i,
        el: 'C',
        aromatic,
        charge: 0,
        explicitH: 0,
        implicitH: 0,
        x: baseX + Math.cos(th) * radius,
        y: baseY + Math.sin(th) * radius,
        z: 0,
      });
    }
    for (let i = 0; i < size; i++) {
      newBonds.push({
        a: startId + i,
        b: startId + ((i + 1) % size),
        order: aromatic ? 1.5 : 1,
      });
    }
    if (anchor) {
      newBonds.push({ a: anchor.id, b: startId, order: 1 });
    }
    setSelectedId(startId);
    commit({ atoms: [...graph.atoms, ...newAtoms], bonds: [...graph.bonds, ...newBonds] });
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setGraph(prev);
    const out = serializeGraphToSmiles(prev);
    setLastEmitted(out);
    onChangeSmiles(out);
  };

  return (
    <div className="space-y-1.5">
      {/* Sketcher Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 bg-[#0b1016] border border-[#263340] px-2 py-1.5">
        <div className="flex flex-wrap items-center gap-1">
          {ELEMENTS.map((el) => (
            <button
              key={el}
              type="button"
              onClick={() => { setTool('add'); setElement(el); }}
              className={`px-1.5 py-0.5 text-[10px] font-mono border rounded-[2px] ${
                tool === 'add' && element === el
                  ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold'
                  : 'bg-[#141c24] text-[#b5c3d1] border-[#263340] hover:border-[#F5A623]/60'
              }`}
            >
              {el}
            </button>
          ))}
          <span className="text-[#263340] mx-0.5">|</span>
          {([1, 2, 3] as const).map((ord) => (
            <button
              key={ord}
              type="button"
              onClick={() => setBondOrder(ord)}
              className={`px-1.5 py-0.5 text-[10px] font-mono border rounded-[2px] ${
                bondOrder === ord
                  ? 'bg-[#0B2A30] text-[#72dce5] border-[#19515a] font-bold'
                  : 'bg-[#141c24] text-[#788b9e] border-[#263340]'
              }`}
              title={`Bond order ${ord}`}
            >
              {ord === 1 ? '–' : ord === 2 ? '=' : '≡'}
            </button>
          ))}
          <button
            type="button"
            onClick={() => { setTool('bond'); setSelectedId(null); }}
            className={`px-1.5 py-0.5 text-[9.5px] font-mono border rounded-[2px] ${
              tool === 'bond' ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold' : 'bg-[#141c24] text-[#b5c3d1] border-[#263340]'
            }`}
          >
            Connect
          </button>
          <button
            type="button"
            onClick={() => { setTool('wedge'); setSelectedId(null); }}
            className={`px-1.5 py-0.5 text-[9.5px] font-mono border rounded-[2px] ${
              tool === 'wedge' ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold' : 'bg-[#141c24] text-[#72dce5] border-[#263340]'
            }`}
            title="Solid Wedge Stereobond (click any bond or 2 atoms)"
          >
            ▲ Wedge
          </button>
          <button
            type="button"
            onClick={() => { setTool('dash'); setSelectedId(null); }}
            className={`px-1.5 py-0.5 text-[9.5px] font-mono border rounded-[2px] ${
              tool === 'dash' ? 'bg-[#F5A623] text-[#101316] border-[#f9c870] font-bold' : 'bg-[#141c24] text-[#72dce5] border-[#263340]'
            }`}
            title="Hashed Dash Stereobond (click any bond or 2 atoms)"
          >
            ⋮ Dash
          </button>
          <button
            type="button"
            onClick={() => { setTool('move'); setSelectedId(null); }}
            className={`p-1 border rounded-[2px] ${
              tool === 'move' ? 'bg-[#F5A623] text-[#101316] border-[#f9c870]' : 'bg-[#141c24] text-[#b5c3d1] border-[#263340]'
            }`}
            title="Drag / Move Atoms"
          >
            <Move className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => setTool('erase')}
            className={`p-1 border rounded-[2px] ${
              tool === 'erase' ? 'ws-chip-err' : 'bg-[#141c24] text-[#b5c3d1] border-[#263340]'
            }`}
            title="Erase Atom"
          >
            <Eraser className="w-3 h-3" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button type="button" onClick={() => handleAddRing(6, true)} className="ws-btn px-1.5 py-0.5 text-[9.5px]">+Benzene</button>
          <button type="button" onClick={() => handleAddRing(6, false)} className="ws-btn px-1.5 py-0.5 text-[9.5px]">+C6</button>
          <button type="button" onClick={() => handleAddRing(5, false)} className="ws-btn px-1.5 py-0.5 text-[9.5px]">+C5</button>
          {FUSED_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              onClick={() => handleAddTemplate(tpl.smiles)}
              className="px-1.5 py-0.5 text-[9.5px] font-mono bg-[#0B2A30] border border-[#19515a] text-[#72dce5] hover:border-[#F5A623]"
              title={`Insert fused/scaffold template (${tpl.smiles})`}
            >
              {tpl.label}
            </button>
          ))}
          <button type="button" onClick={handleUndo} disabled={history.length === 0} className="ws-btn p-1 disabled:opacity-40" title="Undo">
            <Undo2 className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => commit({ atoms: [], bonds: [] })} className="ws-btn p-1 text-[#f28f9b]" title="Clear Canvas">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Interactive SVG Canvas */}
      <div className="relative bg-[#0b1016] border border-[#263340]">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${view.w} ${view.h}`}
          className={`w-full h-[220px] block select-none ${tool === 'move' ? 'cursor-grab' : ''}`}
          onPointerMove={(e) => {
            if (!dragRef.current?.active || !svgRef.current) return;
            const rect = svgRef.current.getBoundingClientRect();
            const sx = ((e.clientX - rect.left) / rect.width) * view.w;
            const sy = ((e.clientY - rect.top) / rect.height) * view.h;
            const nx = (sx - view.w / 2) / view.scale + view.cx;
            const ny = (sy - view.h / 2) / view.scale + view.cy;
            const id = dragRef.current.atomId;
            setGraph((g) => ({
              ...g,
              atoms: g.atoms.map((a) => (a.id === id ? { ...a, x: nx, y: ny } : a)),
            }));
          }}
          onPointerUp={() => { dragRef.current = null; }}
          onPointerLeave={() => { dragRef.current = null; }}
        >
          <defs>
            <pattern id="sketchGrid" width="22" height="22" patternUnits="userSpaceOnUse">
              <path d="M 22 0 L 0 0 0 22" fill="none" stroke="rgba(45,58,72,0.2)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#sketchGrid)" />
          {view.atoms.length === 0 ? (
            <text
              x={view.w / 2}
              y={view.h / 2}
              textAnchor="middle"
              fill="#788b9e"
              fontSize="11"
              className="cursor-pointer"
              onClick={() => handleAddRing(6, true)}
            >
              Click +Benzene, +Naphth, +Indole, or enter SMILES above to start sketching
            </text>
          ) : (
            <>
              {view.bonds.map((b, idx) => {
                const a1 = view.atoms.find((x) => x.id === b.a);
                const a2 = view.atoms.find((x) => x.id === b.b);
                if (!a1 || !a2) return null;
                const dx = a2.sx - a1.sx;
                const dy = a2.sy - a1.sy;
                const len = Math.hypot(dx, dy) || 1;
                const nx = (-dy / len) * 2.5;
                const ny = (dx / len) * 2.5;
                const stroke = a1.el !== 'C' || a2.el !== 'C' ? '#72dce5' : '#cbd5e1';
                const clickable = tool === 'wedge' || tool === 'dash';
                return (
                  <g
                    key={idx}
                    className={clickable ? 'cursor-pointer' : undefined}
                    onClick={() => handleBondClick(idx)}
                  >
                    {/* Wide invisible hit target for easy stereo clicks */}
                    {clickable && (
                      <line x1={a1.sx} y1={a1.sy} x2={a2.sx} y2={a2.sy} stroke="transparent" strokeWidth={10} />
                    )}
                    {b.stereo === 'wedge' ? (
                      <polygon
                        points={`${a1.sx},${a1.sy} ${a2.sx + nx * 1.9},${a2.sy + ny * 1.9} ${a2.sx - nx * 1.9},${a2.sy - ny * 1.9}`}
                        fill="#F5A623"
                      />
                    ) : b.stereo === 'dash' ? (
                      <line
                        x1={a1.sx}
                        y1={a1.sy}
                        x2={a2.sx}
                        y2={a2.sy}
                        stroke="#72dce5"
                        strokeWidth={3.8}
                        strokeDasharray="2 3"
                      />
                    ) : b.order >= 2 ? (
                      <>
                        <line x1={a1.sx + nx} y1={a1.sy + ny} x2={a2.sx + nx} y2={a2.sy + ny} stroke={stroke} strokeWidth={1.7} />
                        <line x1={a1.sx - nx} y1={a1.sy - ny} x2={a2.sx - nx} y2={a2.sy - ny} stroke={stroke} strokeWidth={1.7} />
                      </>
                    ) : b.order === 1.5 ? (
                      <>
                        <line x1={a1.sx} y1={a1.sy} x2={a2.sx} y2={a2.sy} stroke="#e4ebf2" strokeWidth={1.7} />
                        <line x1={a1.sx + nx} y1={a1.sy + ny} x2={a2.sx + nx} y2={a2.sy + ny} stroke="#F5A623" strokeWidth={1.2} strokeDasharray="3 2.5" />
                      </>
                    ) : (
                      <line x1={a1.sx} y1={a1.sy} x2={a2.sx} y2={a2.sy} stroke={stroke} strokeWidth={1.7} />
                    )}
                  </g>
                );
              })}
              {view.atoms.map((a) => {
                const isSel = selectedId === a.id;
                const col = ELEMENT_COLORS[a.el] || '#cbd5e1';
                return (
                  <g
                    key={a.id}
                    className={tool === 'move' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}
                    onClick={() => handleAtomClick(a.id)}
                    onPointerDown={() => {
                      if (tool === 'move') dragRef.current = { atomId: a.id, active: true };
                    }}
                  >
                    <circle
                      cx={a.sx}
                      cy={a.sy}
                      r={a.el === 'C' ? 7 : 9.5}
                      fill={a.el === 'C' ? (isSel ? '#F5A623' : '#1b2633') : '#0b1016'}
                      stroke={isSel ? '#F5A623' : col}
                      strokeWidth={isSel ? 2 : 1}
                    />
                    {a.el !== 'C' && (
                      <text x={a.sx} y={a.sy + 3.5} textAnchor="middle" fill={col} fontSize="9.5" fontWeight="bold">
                        {a.el}
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          )}
        </svg>
        <div className="px-2 py-1 border-t border-[#263340] text-[9.5px] font-mono text-[#788b9e] flex justify-between">
          <span>
            MODE:{' '}
            {tool === 'add'
              ? `ADD/SWAP ${element}`
              : tool === 'wedge'
                ? 'SOLID WEDGE ▲ (CLICK BOND)'
                : tool === 'dash'
                  ? 'HASHED DASH ⋮ (CLICK BOND)'
                  : tool === 'move'
                    ? 'DRAG ATOMS'
                    : tool === 'bond'
                      ? selectedId !== null ? 'CLICK 2ND ATOM' : 'CLICK 1ST ATOM'
                      : 'ERASE ATOM'}
          </span>
          <span>STEREO + FUSED TEMPLATES</span>
        </div>
      </div>
    </div>
  );
};
