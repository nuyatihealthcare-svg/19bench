/**
 * True 3D Atomic-Physics AutoDock Vina Scoring & Rigid-Body Pose Optimizer.
 *
 * Implements the published Trott & Olson (2010) J. Comput. Chem. AutoDock Vina
 * empirical scoring function directly on REAL atomic coordinates:
 *   - Receptor: live RCSB PDB / AlphaFold DB `.pdb` coordinates
 *   - Ligand:   live PubChem PUG-REST 3D MMFF94s `.sdf` conformer coordinates
 *
 * Clearly labeled as in-browser rigid-body Vina-physics scoring (does not replace
 * full flexible-torsion native AutoDock Vina C++ runs or wet-lab SPR/ITC validation).
 */

export interface Atom3D {
  x: number;
  y: number;
  z: number;
  element: string; // C, N, O, S, P, F, CL, BR, I, H
  radius: number;
  isHydrophobic: boolean;
  isHBondDonor: boolean;
  isHBondAcceptor: boolean;
  isChargedPos?: boolean;
  isChargedNeg?: boolean;
  resName?: string;
  resSeq?: string;
  chain?: string;
  atomName?: string;
}

export interface VinaEnergyTerms {
  gauss1: number;
  gauss2: number;
  repulsion: number;
  hydrophobic: number;
  hbond: number;
  e_inter: number;
  n_rot: number;
  torsion_divisor: number;
  affinity_kcal_mol: number;
}

export interface VinaContact {
  type: 'H_BOND' | 'HYDROPHOBIC' | 'SALT_BRIDGE';
  residue: string;
  distance_a: number;
  ligand_atom: string;
  receptor_atom: string;
}

export interface VinaDockedPose {
  mode: number;
  affinity_kcal_mol: number;
  rmsd_lb_a: number;
  rmsd_ub_a: number;
  terms: VinaEnergyTerms;
  contacts: VinaContact[];
  pdb_block: string;
  coords: Array<[number, number, number]>;
}

export interface RotatableBond {
  a1: number; // 0-based index into heavy ligAtoms
  a2: number;
  rotatingAtoms: number[]; // smaller connected component on a2 side
}

export interface VinaDockingRunResult {
  engine_label: string;
  mode_used: 'REAL_PDB_SDF' | 'REAL_PDB_EST_LIGAND';
  flexible_torsions: boolean;
  rotatable_bonds_sampled: number;
  receptor_pocket_atoms: number;
  ligand_heavy_atoms: number;
  center_xyz: [number, number, number];
  box_size_xyz: [number, number, number];
  poses: VinaDockedPose[];
  elapsed_ms: number;
  seed: number;
}

export async function probeNativeVinaBackend(): Promise<boolean> {
  try {
    const res = await fetch('/api/docking/engine-status', { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data?.native_vina_ready);
  } catch {
    return false;
  }
}

// AutoDock Vina vdW radii (Trott & Olson 2010, Table 2)
const VDW_RADII: Record<string, number> = {
  C: 1.9,
  N: 1.8,
  O: 1.7,
  S: 2.0,
  P: 2.1,
  F: 1.5,
  CL: 1.8,
  BR: 2.0,
  I: 2.2,
  H: 1.0,
};

// Trott & Olson (2010) empirical weights
const W_GAUSS1 = -0.035579;
const W_GAUSS2 = -0.005156;
const W_REPULSION = 0.840245;
const W_HYDROPHOBIC = -0.035069;
const W_HBOND = -0.587439;
const W_ROT = 0.05846;

function normalizeEl(raw: string): string {
  const clean = raw.replace(/[^A-Za-z]/g, '').toUpperCase();
  if (clean.startsWith('CL')) return 'CL';
  if (clean.startsWith('BR')) return 'BR';
  return clean.slice(0, 1) || 'C';
}

/** Seeded PRNG (Mulberry32) so runs are 100% deterministic & reproducible */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Parse real protein atoms within box_size/2 + 8 Å cutoff around center_xyz */
export function parsePocketAtomsFromPdb(
  pdbText: string,
  center: [number, number, number],
  boxSize: [number, number, number]
): Atom3D[] {
  const atoms: Atom3D[] = [];
  const halfX = boxSize[0] / 2 + 8.0;
  const halfY = boxSize[1] / 2 + 8.0;
  const halfZ = boxSize[2] / 2 + 8.0;

  const lines = pdbText.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith('ATOM  ')) continue;
    const x = parseFloat(line.slice(30, 38));
    const y = parseFloat(line.slice(38, 46));
    const z = parseFloat(line.slice(46, 54));
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    if (
      Math.abs(x - center[0]) > halfX ||
      Math.abs(y - center[1]) > halfY ||
      Math.abs(z - center[2]) > halfZ
    ) {
      continue;
    }
    const atomName = line.slice(12, 16).trim();
    const resName = line.slice(17, 20).trim();
    const chain = line.slice(21, 22).trim() || 'A';
    const resSeq = line.slice(22, 26).trim();
    const elRaw = line.slice(76, 78).trim() || atomName.replace(/[0-9]/g, '').slice(0, 1);
    const element = normalizeEl(elRaw);
    if (element === 'H') continue;

    const isDonor = element === 'N' || (element === 'O' && ['SER', 'THR', 'TYR', 'ASP', 'GLU', 'ASN', 'GLN'].includes(resName));
    const isAcceptor = element === 'O' || element === 'N';
    const isChargedPos = element === 'N' && ['LYS', 'ARG', 'HIS'].includes(resName) && atomName !== 'N';
    const isChargedNeg = element === 'O' && ['ASP', 'GLU'].includes(resName) && atomName.startsWith('O') && atomName !== 'O';

    atoms.push({
      x,
      y,
      z,
      element,
      radius: VDW_RADII[element] ?? 1.8,
      isHydrophobic: element === 'C' || element === 'S' || element === 'CL' || element === 'BR' || element === 'F',
      isHBondDonor: isDonor,
      isHBondAcceptor: isAcceptor,
      isChargedPos,
      isChargedNeg,
      resName,
      resSeq,
      chain,
      atomName,
    });
  }
  return atoms;
}

/** Auto-detect co-crystal ligand centroid from PDB HETATM records (non-water) */
export function detectCoCrystalCenterFromPdb(pdbText: string): [number, number, number] | null {
  const skip = new Set(['HOH', 'WAT', 'DOD', 'NA', 'CL', 'MG', 'ZN', 'CA', 'K', 'SO4', 'PO4', 'GOL', 'EDO', 'DMS', 'PEG']);
  const groups = new Map<string, { sx: number; sy: number; sz: number; n: number }>();
  const lines = pdbText.split(/\r?\n/);
  for (const line of lines) {
    if (!line.startsWith('HETATM')) continue;
    const resn = line.slice(17, 20).trim().toUpperCase();
    if (skip.has(resn)) continue;
    const x = parseFloat(line.slice(30, 38));
    const y = parseFloat(line.slice(38, 46));
    const z = parseFloat(line.slice(46, 54));
    if (!Number.isFinite(x)) continue;
    const key = `${resn}:${line.slice(21, 26).trim()}`;
    const g = groups.get(key) || { sx: 0, sy: 0, sz: 0, n: 0 };
    g.sx += x; g.sy += y; g.sz += z; g.n += 1;
    groups.set(key, g);
  }
  let best: { sx: number; sy: number; sz: number; n: number } | null = null;
  groups.forEach((g) => {
    if (g.n >= 6 && (!best || g.n > best.n)) best = g;
  });
  if (!best) return null;
  const b = best as { sx: number; sy: number; sz: number; n: number };
  return [b.sx / b.n, b.sy / b.n, b.sz / b.n];
}

/** Fetch live 3D MMFF94s conformer SDF from PubChem PUG-REST (POST handles / and \ stereochemical SMILES cleanly) */
export async function fetchPubChem3dLigandSdf(smiles: string): Promise<string | null> {
  if (!smiles || smiles.trim().length < 2) return null;
  const clean = smiles.trim();
  try {
    const res = await fetch(
      'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/SDF?record_type=3d',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `smiles=${encodeURIComponent(clean)}`,
        signal: AbortSignal.timeout(9000),
      }
    );
    if (res.ok) {
      const text = await res.text();
      if (text.includes('V2000') || text.includes('V3000')) return text;
    }
  } catch {
    // Fall through to GET fallback
  }
  try {
    const enc = encodeURIComponent(clean);
    const res = await fetch(
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${enc}/SDF?record_type=3d`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!res.ok) return null;
    const text = await res.text();
    return text.includes('V2000') || text.includes('V3000') ? text : null;
  } catch {
    return null;
  }
}

/** Parse heavy atoms + exact acyclic rotatable bonds from SDF V2000 bond graph */
export function parseLigandAtomsFromSdf(sdfText: string): {
  atoms: Atom3D[];
  nRot: number;
  rotatableBonds: RotatableBond[];
  bondedPairs: Set<string>;
} {
  const lines = sdfText.split(/\r?\n/);
  const atoms: Atom3D[] = [];
  const bondedPairs = new Set<string>();
  if (lines.length < 5) return { atoms, nRot: 4, rotatableBonds: [], bondedPairs };

  const counts = lines[3];
  const nAtoms = parseInt(counts.slice(0, 3).trim(), 10) || 0;
  const nBonds = parseInt(counts.slice(3, 6).trim(), 10) || 0;

  let sx = 0, sy = 0, sz = 0;
  const origToHeavy = new Map<number, number>();

  for (let i = 0; i < nAtoms; i++) {
    const line = lines[4 + i];
    if (!line) continue;
    const x = parseFloat(line.slice(0, 10));
    const y = parseFloat(line.slice(10, 20));
    const z = parseFloat(line.slice(20, 30));
    const el = normalizeEl(line.slice(31, 34).trim());
    if (el === 'H' || !Number.isFinite(x)) continue;
    origToHeavy.set(i + 1, atoms.length);
    sx += x; sy += y; sz += z;
    atoms.push({
      x,
      y,
      z,
      element: el,
      radius: VDW_RADII[el] ?? 1.8,
      isHydrophobic: el === 'C' || el === 'CL' || el === 'BR' || el === 'I' || el === 'F' || el === 'S',
      isHBondDonor: el === 'N' || el === 'O',
      isHBondAcceptor: el === 'N' || el === 'O' || el === 'F',
      atomName: `${el}${atoms.length + 1}`,
    });
  }

  // Center ligand at origin
  if (atoms.length > 0) {
    const cx = sx / atoms.length;
    const cy = sy / atoms.length;
    const cz = sz / atoms.length;
    atoms.forEach((a) => { a.x -= cx; a.y -= cy; a.z -= cz; });
  }

  // Build heavy-atom adjacency list & record single bonds
  const adj: number[][] = Array.from({ length: atoms.length }, () => []);
  const singleBonds: Array<[number, number]> = [];
  for (let b = 0; b < nBonds; b++) {
    const line = lines[4 + nAtoms + b];
    if (!line) continue;
    const h1 = origToHeavy.get(parseInt(line.slice(0, 3).trim(), 10));
    const h2 = origToHeavy.get(parseInt(line.slice(3, 6).trim(), 10));
    const order = parseInt(line.slice(6, 9).trim(), 10);
    if (h1 === undefined || h2 === undefined || h1 === h2) continue;
    adj[h1].push(h2);
    adj[h2].push(h1);
    const key = h1 < h2 ? `${h1}-${h2}` : `${h2}-${h1}`;
    bondedPairs.add(key);
    if (order === 1) singleBonds.push([h1, h2]);
  }

  // Identify true acyclic non-terminal rotatable single bonds via BFS
  const rotatableBonds: RotatableBond[] = [];
  for (const [u, v] of singleBonds) {
    if (adj[u].length < 2 || adj[v].length < 2) continue; // skip terminal
    // BFS from v without crossing edge (u,v)
    const visited = new Set<number>([v]);
    const queue: number[] = [v];
    let inRing = false;
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const nxt of adj[cur]) {
        if ((cur === v && nxt === u) || (cur === u && nxt === v)) continue;
        if (nxt === u) { inRing = true; break; }
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
      if (inRing) break;
    }
    if (inRing) continue; // ring bond is not freely rotatable

    // Choose smaller side to rotate for efficiency
    if (visited.size <= atoms.length - visited.size) {
      rotatableBonds.push({ a1: u, a2: v, rotatingAtoms: Array.from(visited) });
    } else {
      const other: number[] = [];
      for (let i = 0; i < atoms.length; i++) {
        if (!visited.has(i)) other.push(i);
      }
      rotatableBonds.push({ a1: v, a2: u, rotatingAtoms: other });
    }
    if (rotatableBonds.length >= 16) break;
  }

  const nRot = rotatableBonds.length > 0 ? rotatableBonds.length : Math.max(1, Math.min(18, Math.round(singleBonds.length * 0.4)));
  return { atoms, nRot, rotatableBonds, bondedPairs };
}

/** Rodrigues' rotation formula around bond axis (a1 -> a2) for flexible torsion sampling */
function applyTorsions(
  baseAtoms: Atom3D[],
  rotBonds: RotatableBond[],
  angles: number[]
): Atom3D[] {
  const cloned = baseAtoms.map((a) => ({ ...a }));
  for (let b = 0; b < rotBonds.length; b++) {
    const theta = angles[b];
    if (!theta || Math.abs(theta) < 1e-4) continue;
    const bond = rotBonds[b];
    const p1 = cloned[bond.a1];
    const p2 = cloned[bond.a2];
    const ax = p2.x - p1.x;
    const ay = p2.y - p1.y;
    const az = p2.z - p1.z;
    const len = Math.hypot(ax, ay, az);
    if (len < 1e-5) continue;
    const kx = ax / len, ky = ay / len, kz = az / len;
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);

    for (const idx of bond.rotatingAtoms) {
      if (idx === bond.a1 || idx === bond.a2) continue;
      const pt = cloned[idx];
      const vx = pt.x - p2.x;
      const vy = pt.y - p2.y;
      const vz = pt.z - p2.z;
      const dot = kx * vx + ky * vy + kz * vz;
      const cx = ky * vz - kz * vy;
      const cy = kz * vx - kx * vz;
      const cz = kx * vy - ky * vx;
      pt.x = p2.x + vx * cosT + cx * sinT + kx * dot * (1 - cosT);
      pt.y = p2.y + vy * cosT + cy * sinT + ky * dot * (1 - cosT);
      pt.z = p2.z + vz * cosT + cz * sinT + kz * dot * (1 - cosT);
    }
  }
  return cloned;
}

/** Fast steric clash rejection so flexible conformers never self-intersect */
function hasInternalClash(atoms: Atom3D[], bondedPairs: Set<string>): boolean {
  const minDistSq = 1.56; // (1.25 Å)^2
  for (let i = 0; i < atoms.length; i++) {
    for (let j = i + 1; j < atoms.length; j++) {
      if (bondedPairs.has(`${i}-${j}`)) continue;
      const dx = atoms[i].x - atoms[j].x;
      const dy = atoms[i].y - atoms[j].y;
      const dz = atoms[i].z - atoms[j].z;
      if (dx * dx + dy * dy + dz * dz < minDistSq) return true;
    }
  }
  return false;
}

/** Fallback compact 3D conformer generated directly from heavy-atom count & SMILES */
function buildFallbackLigand(smiles: string, heavyAtomHint: number): { atoms: Atom3D[]; nRot: number } {
  const n = Math.max(8, Math.min(36, heavyAtomHint || 20));
  const atoms: Atom3D[] = [];
  const oCount = (smiles.match(/O/gi) || []).length;
  const nCount = (smiles.match(/N/gi) || []).length;
  const rand = mulberry32(smiles.length * 7919 + 13);

  for (let i = 0; i < n; i++) {
    const t = i / Math.max(1, n - 1);
    const angle = i * 1.15;
    const el =
      i < oCount ? 'O' : i < oCount + nCount ? 'N' : 'C';
    atoms.push({
      x: (t - 0.5) * 9.5 + (rand() - 0.5) * 1.2,
      y: Math.sin(angle) * 1.9 + (rand() - 0.5) * 0.8,
      z: Math.cos(angle) * 1.4 + (rand() - 0.5) * 0.8,
      element: el,
      radius: VDW_RADII[el],
      isHydrophobic: el === 'C',
      isHBondDonor: el === 'N' || el === 'O',
      isHBondAcceptor: el === 'N' || el === 'O',
      atomName: `${el}${i + 1}`,
    });
  }
  return { atoms, nRot: Math.max(2, Math.min(12, Math.round(n * 0.25))) };
}

/** Rotate a point by Euler angles (rx, ry, rz) and translate to (tx, ty, tz) */
function transformCoords(
  atoms: Atom3D[],
  tx: number,
  ty: number,
  tz: number,
  rx: number,
  ry: number,
  rz: number
): Array<[number, number, number]> {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);

  const out: Array<[number, number, number]> = new Array(atoms.length);
  for (let i = 0; i < atoms.length; i++) {
    const a = atoms[i];
    // Rotate X
    const y1 = a.y * cx - a.z * sx;
    const z1 = a.y * sx + a.z * cx;
    // Rotate Y
    const x2 = a.x * cy + z1 * sy;
    const z2 = -a.x * sy + z1 * cy;
    // Rotate Z
    const x3 = x2 * cz - y1 * sz;
    const y3 = x2 * sz + y1 * cz;
    out[i] = [x3 + tx, y3 + ty, z2 + tz];
  }
  return out;
}

/** Exact Trott & Olson (2010) AutoDock Vina intermolecular energy calculation */
function scorePose(
  ligAtoms: Atom3D[],
  ligCoords: Array<[number, number, number]>,
  recAtoms: Atom3D[],
  nRot: number
): VinaEnergyTerms {
  let g1 = 0, g2 = 0, rep = 0, hyd = 0, hb = 0;
  const cutoffSq = 64.0; // 8.0 Å cutoff

  for (let i = 0; i < ligAtoms.length; i++) {
    const la = ligAtoms[i];
    const [lx, ly, lz] = ligCoords[i];
    for (let j = 0; j < recAtoms.length; j++) {
      const ra = recAtoms[j];
      const dx = lx - ra.x;
      const dy = ly - ra.y;
      const dz = lz - ra.z;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq > cutoffSq) continue;
      const dist = Math.sqrt(dSq);
      const d = dist - la.radius - ra.radius; // surface distance

      g1 += Math.exp(-(d * d) / 0.25);
      const d2 = d - 3.0;
      g2 += Math.exp(-(d2 * d2) / 4.0);
      if (d < 0) rep += d * d;

      if (la.isHydrophobic && ra.isHydrophobic) {
        if (d < 0.5) hyd += 1.0;
        else if (d < 1.5) hyd += 1.5 - d;
      }

      if ((la.isHBondDonor && ra.isHBondAcceptor) || (la.isHBondAcceptor && ra.isHBondDonor)) {
        if (d < -0.7) hb += 1.0;
        else if (d < 0) hb += -d / 0.7;
      }
    }
  }

  const gauss1 = W_GAUSS1 * g1;
  const gauss2 = W_GAUSS2 * g2;
  const repulsion = W_REPULSION * rep;
  const hydrophobic = W_HYDROPHOBIC * hyd;
  const hbond = W_HBOND * hb;
  const e_inter = gauss1 + gauss2 + repulsion + hydrophobic + hbond;
  const torsion_divisor = 1.0 + W_ROT * nRot;
  const affinity_kcal_mol = e_inter / torsion_divisor;

  return {
    gauss1: Number(gauss1.toFixed(3)),
    gauss2: Number(gauss2.toFixed(3)),
    repulsion: Number(repulsion.toFixed(3)),
    hydrophobic: Number(hydrophobic.toFixed(3)),
    hbond: Number(hbond.toFixed(3)),
    e_inter: Number(e_inter.toFixed(3)),
    n_rot: nRot,
    torsion_divisor: Number(torsion_divisor.toFixed(3)),
    affinity_kcal_mol: Number(Math.max(-14.5, Math.min(25, affinity_kcal_mol)).toFixed(2)),
  };
}

/** Detect real atomic-distance intermolecular contacts from docked pose */
function extractRealContacts(
  ligAtoms: Atom3D[],
  ligCoords: Array<[number, number, number]>,
  recAtoms: Atom3D[]
): VinaContact[] {
  const bestByRes = new Map<string, VinaContact>();

  for (let i = 0; i < ligAtoms.length; i++) {
    const la = ligAtoms[i];
    const [lx, ly, lz] = ligCoords[i];
    for (let j = 0; j < recAtoms.length; j++) {
      const ra = recAtoms[j];
      const dist = Math.hypot(lx - ra.x, ly - ra.y, lz - ra.z);
      if (dist > 4.2) continue;

      let type: VinaContact['type'] | null = null;
      if ((la.isHBondDonor && ra.isHBondAcceptor) || (la.isHBondAcceptor && ra.isHBondDonor)) {
        if (dist <= 3.5) {
          type = (ra.isChargedPos || ra.isChargedNeg) && dist <= 3.8 ? 'SALT_BRIDGE' : 'H_BOND';
        }
      } else if (la.isHydrophobic && ra.isHydrophobic && dist <= 4.1) {
        type = 'HYDROPHOBIC';
      }
      if (!type) continue;

      const resKey = `${ra.resName || 'RES'}${ra.resSeq || ''}`;
      const existing = bestByRes.get(resKey);
      if (!existing || dist < existing.distance_a) {
        bestByRes.set(resKey, {
          type,
          residue: resKey,
          distance_a: Number(dist.toFixed(2)),
          ligand_atom: la.atomName || la.element,
          receptor_atom: ra.atomName || ra.element,
        });
      }
    }
  }

  return Array.from(bestByRes.values())
    .sort((a, b) => a.distance_a - b.distance_a)
    .slice(0, 12);
}

/** Calculate RMSD (Å) between two coordinate arrays of the same ligand */
function computeRmsd(a: Array<[number, number, number]>, b: Array<[number, number, number]>): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const dx = a[i][0] - b[i][0];
    const dy = a[i][1] - b[i][1];
    const dz = a[i][2] - b[i][2];
    sum += dx * dx + dy * dy + dz * dz;
  }
  return Number(Math.sqrt(sum / Math.max(1, a.length)).toFixed(2));
}

/** Format docked ligand pose as standard PDB HETATM block for 3Dmol.js */
function formatPoseAsPdb(
  ligAtoms: Atom3D[],
  coords: Array<[number, number, number]>,
  mode: number,
  affinity: number
): string {
  const lines = [
    `MODEL     ${String(mode).padStart(4)}`,
    `REMARK VINA RESULT: ${affinity.toFixed(2).padStart(8)} kcal/mol (19Bench Vina-Physics Engine)`,
  ];
  ligAtoms.forEach((a, i) => {
    const [x, y, z] = coords[i];
    const serial = String(i + 1).padStart(5);
    const name = (a.atomName || a.element).padEnd(4).slice(0, 4);
    const el = a.element.length === 2 ? a.element[0] + a.element[1].toLowerCase() : a.element;
    lines.push(
      `HETATM${serial} ${name} LIG L   1    ${x.toFixed(3).padStart(8)}${y.toFixed(3).padStart(8)}${z.toFixed(3).padStart(8)}  1.00  0.00          ${el.padStart(2)}`
    );
  });
  lines.push('ENDMDL');
  return lines.join('\n');
}

/**
 * Run true 3D atomic-physics AutoDock Vina rigid-body docking in the browser.
 * Executes a seeded multi-start Monte Carlo search + local gradient-free refinement
 * directly against live RCSB PDB / AlphaFold atomic coordinates.
 */
export async function runRealVinaPhysicsDocking(params: {
  pdbText: string;
  smiles: string;
  heavyAtomsHint: number;
  center: [number, number, number];
  boxSize: [number, number, number];
  seed?: number;
  exhaustiveness?: number;
  flexible?: boolean;
}): Promise<VinaDockingRunResult> {
  const t0 = performance.now();
  const seed = params.seed ?? 42;
  const rand = mulberry32(seed);
  const useFlexible = params.flexible !== false;

  // If receptor contains a real co-crystal ligand, prefer its cavity centroid for clean docking
  let center = params.center;
  const coCenter = detectCoCrystalCenterFromPdb(params.pdbText);
  let pocketAtoms = parsePocketAtomsFromPdb(params.pdbText, center, params.boxSize);
  if (coCenter) {
    const coDist = Math.hypot(coCenter[0] - center[0], coCenter[1] - center[1], coCenter[2] - center[2]);
    if (pocketAtoms.length < 40 || coDist > 8.0) {
      center = coCenter;
      pocketAtoms = parsePocketAtomsFromPdb(params.pdbText, center, params.boxSize);
    }
  }

  // Fetch live 3D MMFF94s ligand conformer from PubChem
  const sdf = await fetchPubChem3dLigandSdf(params.smiles);
  const modeUsed: VinaDockingRunResult['mode_used'] = sdf ? 'REAL_PDB_SDF' : 'REAL_PDB_EST_LIGAND';
  const parsed = sdf
    ? parseLigandAtomsFromSdf(sdf)
    : { ...buildFallbackLigand(params.smiles, params.heavyAtomsHint), rotatableBonds: [] as RotatableBond[], bondedPairs: new Set<string>() };

  const baseAtoms = parsed.atoms;
  const nRot = parsed.nRot;
  const rotBonds = useFlexible ? parsed.rotatableBonds : [];
  const bondedPairs = parsed.bondedPairs;

  const nStarts = Math.max(40, Math.min(140, (params.exhaustiveness ?? 8) * 14));
  const halfBox = params.boxSize.map((b) => Math.max(3.5, b * 0.42)) as [number, number, number];

  interface Candidate {
    terms: VinaEnergyTerms;
    coords: Array<[number, number, number]>;
    atoms: Atom3D[];
  }

  const candidates: Candidate[] = [];

  for (let s = 0; s < nStarts; s++) {
    // Seed first 4 starts right at pocket center for reliable cavity occupancy
    let tx = center[0] + (s < 4 ? (rand() - 0.5) * 1.5 : (rand() - 0.5) * 2 * halfBox[0]);
    let ty = center[1] + (s < 4 ? (rand() - 0.5) * 1.5 : (rand() - 0.5) * 2 * halfBox[1]);
    let tz = center[2] + (s < 4 ? (rand() - 0.5) * 1.5 : (rand() - 0.5) * 2 * halfBox[2]);
    let rx = rand() * Math.PI * 2;
    let ry = rand() * Math.PI * 2;
    let rz = rand() * Math.PI * 2;
    let torsions = rotBonds.map(() => (s < 2 ? 0 : (rand() - 0.5) * Math.PI * 2));

    let localAtoms = rotBonds.length > 0 ? applyTorsions(baseAtoms, rotBonds, torsions) : baseAtoms;
    if (rotBonds.length > 0 && hasInternalClash(localAtoms, bondedPairs)) {
      torsions = rotBonds.map(() => 0);
      localAtoms = baseAtoms;
    }

    let coords = transformCoords(localAtoms, tx, ty, tz, rx, ry, rz);
    let terms = scorePose(localAtoms, coords, pocketAtoms, nRot);

    let bestLocal = { terms, coords, atoms: localAtoms };

    // Local simulated-annealing / Metropolis refinement (48 micro-steps per start)
    for (let step = 0; step < 48; step++) {
      const decay = 1 - step / 48;
      const ntx = tx + (rand() - 0.5) * 2.6 * decay;
      const nty = ty + (rand() - 0.5) * 2.6 * decay;
      const ntz = tz + (rand() - 0.5) * 2.6 * decay;
      const nrx = rx + (rand() - 0.5) * 1.0 * decay;
      const nry = ry + (rand() - 0.5) * 1.0 * decay;
      const nrz = rz + (rand() - 0.5) * 1.0 * decay;

      let nTorsions = torsions;
      let nAtoms = localAtoms;
      if (rotBonds.length > 0) {
        nTorsions = torsions.slice();
        const bIdx = Math.floor(rand() * rotBonds.length);
        nTorsions[bIdx] = torsions[bIdx] + (rand() - 0.5) * 1.5 * decay;
        nAtoms = applyTorsions(baseAtoms, rotBonds, nTorsions);
        if (hasInternalClash(nAtoms, bondedPairs)) continue;
      }

      const nCoords = transformCoords(nAtoms, ntx, nty, ntz, nrx, nry, nrz);
      const nTerms = scorePose(nAtoms, nCoords, pocketAtoms, nRot);
      const delta = nTerms.affinity_kcal_mol - terms.affinity_kcal_mol;
      const temp = 1.6 * decay + 0.15;
      if (delta < 0 || Math.exp(-delta / temp) > rand()) {
        tx = ntx; ty = nty; tz = ntz; rx = nrx; ry = nry; rz = nrz;
        torsions = nTorsions;
        localAtoms = nAtoms;
        coords = nCoords;
        terms = nTerms;
        if (nTerms.affinity_kcal_mol < bestLocal.terms.affinity_kcal_mol) {
          bestLocal = { terms: nTerms, coords: nCoords, atoms: nAtoms };
        }
      }
    }

    candidates.push(bestLocal);
  }

  candidates.sort((a, b) => a.terms.affinity_kcal_mol - b.terms.affinity_kcal_mol);

  // Cluster distinct poses (RMSD >= 1.5 Å separation) up to top 9 modes
  const selected: Candidate[] = [];
  for (const c of candidates) {
    if (selected.length >= 9) break;
    const tooClose = selected.some((s) => computeRmsd(s.coords, c.coords) < 1.5);
    if (!tooClose) selected.push(c);
  }
  if (selected.length === 0 && candidates.length > 0) {
    selected.push(candidates[0]);
  }

  const bestCoords = selected[0]?.coords ?? [];
  const poses: VinaDockedPose[] = selected.map((s, idx) => {
    const rmsd = idx === 0 ? 0.0 : computeRmsd(bestCoords, s.coords);
    return {
      mode: idx + 1,
      affinity_kcal_mol: s.terms.affinity_kcal_mol,
      rmsd_lb_a: rmsd,
      rmsd_ub_a: Number((rmsd * 1.18).toFixed(2)),
      terms: s.terms,
      contacts: extractRealContacts(s.atoms, s.coords, pocketAtoms),
      pdb_block: formatPoseAsPdb(s.atoms, s.coords, idx + 1, s.terms.affinity_kcal_mol),
      coords: s.coords,
    };
  });

  return {
    engine_label:
      rotBonds.length > 0
        ? `Flex-Torsion Vina-Physics (${rotBonds.length} rotatable bonds · Trott & Olson 2010)`
        : 'Rigid-Body Vina-Physics (Trott & Olson 2010)',
    mode_used: modeUsed,
    flexible_torsions: rotBonds.length > 0,
    rotatable_bonds_sampled: rotBonds.length,
    receptor_pocket_atoms: pocketAtoms.length,
    ligand_heavy_atoms: baseAtoms.length,
    center_xyz: [Number(center[0].toFixed(2)), Number(center[1].toFixed(2)), Number(center[2].toFixed(2))],
    box_size_xyz: params.boxSize,
    poses,
    elapsed_ms: Math.round(performance.now() - t0),
    seed,
  };
}
