import type {
  ExperimentLedger,
  Module2Molecule,
  MoleculeAdme,
  MoleculeIdentity,
  MoleculeProps,
  MoleculeRole,
  MoleculeRuleCheck,
  MoleculeSourceType,
  MoleculeValidationWarning,
} from '../types/experiment';

export interface ParsedAtom {
  id: number;
  el: string;
  aromatic: boolean;
  charge: number;
  explicitH: number;
  implicitH: number;
  x: number;
  y: number;
  z: number;
}

export interface ParsedBond {
  a: number;
  b: number;
  order: number; // 1, 2, 3, 1.5 (aromatic)
}

export interface ParsedMoleculeGraph {
  atoms: ParsedAtom[];
  bonds: ParsedBond[];
  fragments: number;
  warnings: MoleculeValidationWarning[];
}

export interface SaltOption {
  id: string;
  label: string;
  smilesFragment: string;
  counterionName: string;
  saltLabel: string;
  category: 'Inorganic' | 'Sulfonate' | 'Organic Acid' | 'Cation / Base' | 'Co-former';
}

export const SALT_OPTIONS: SaltOption[] = [
  // Inorganic Acids & Halides
  { id: 'hcl', label: '.HCl', smilesFragment: 'Cl', counterionName: 'Hydrochloride', saltLabel: 'HCl Salt', category: 'Inorganic' },
  { id: 'hbr', label: '.HBr', smilesFragment: 'Br', counterionName: 'Hydrobromide', saltLabel: 'HBr Salt', category: 'Inorganic' },
  { id: 'cl', label: '.Cl-', smilesFragment: '[Cl-]', counterionName: 'Chloride', saltLabel: 'Chloride Salt', category: 'Inorganic' },
  { id: 'br', label: '.Br-', smilesFragment: '[Br-]', counterionName: 'Bromide', saltLabel: 'Bromide Salt', category: 'Inorganic' },
  { id: 'sulfate', label: 'Sulfate', smilesFragment: 'OS(=O)(=O)O', counterionName: 'Sulfuric acid', saltLabel: 'Sulfate Salt', category: 'Inorganic' },
  { id: 'phosphate', label: 'Phosphate', smilesFragment: 'OP(=O)(O)O', counterionName: 'Phosphoric acid', saltLabel: 'Phosphate Salt', category: 'Inorganic' },
  { id: 'nitrate', label: 'Nitrate', smilesFragment: 'O=[N+]([O-])[O-]', counterionName: 'Nitrate', saltLabel: 'Nitrate Salt', category: 'Inorganic' },

  // Sulfonates
  { id: 'mesylate', label: 'Mesylate', smilesFragment: 'CS(=O)(=O)[O-]', counterionName: 'Methanesulfonate', saltLabel: 'Mesylate Salt', category: 'Sulfonate' },
  { id: 'besylate', label: 'Besylate', smilesFragment: 'O=S(=O)([O-])c1ccccc1', counterionName: 'Benzenesulfonate', saltLabel: 'Besylate Salt', category: 'Sulfonate' },
  { id: 'tosylate', label: 'Tosylate', smilesFragment: 'Cc1ccc(S(=O)(=O)[O-])cc1', counterionName: 'p-Toluenesulfonate', saltLabel: 'Tosylate Salt', category: 'Sulfonate' },
  { id: 'edisylate', label: 'Edisylate', smilesFragment: 'O=S(=O)([O-])CCS(=O)(=O)[O-]', counterionName: '1,2-Ethanedisulfonate', saltLabel: 'Edisylate Salt', category: 'Sulfonate' },

  // Organic Acids
  { id: 'fumarate', label: 'Fumarate', smilesFragment: 'OC(=O)/C=C/C(=O)O', counterionName: 'Fumaric acid', saltLabel: 'Fumarate Salt', category: 'Organic Acid' },
  { id: 'tartrate', label: 'Tartrate', smilesFragment: 'OC(C(O)C(=O)O)C(=O)O', counterionName: 'Tartaric acid', saltLabel: 'Tartrate Salt', category: 'Organic Acid' },
  { id: 'citrate', label: 'Citrate', smilesFragment: 'OC(CC(=O)O)(CC(=O)O)C(=O)O', counterionName: 'Citric acid', saltLabel: 'Citrate Salt', category: 'Organic Acid' },
  { id: 'maleate', label: 'Maleate', smilesFragment: 'OC(=O)/C=C\\C(=O)O', counterionName: 'Maleic acid', saltLabel: 'Maleate Salt', category: 'Organic Acid' },
  { id: 'succinate', label: 'Succinate', smilesFragment: 'OC(=O)CCC(=O)O', counterionName: 'Succinic acid', saltLabel: 'Succinate Salt', category: 'Organic Acid' },
  { id: 'acetate', label: 'Acetate', smilesFragment: 'CC(=O)[O-]', counterionName: 'Acetate', saltLabel: 'Acetate Salt', category: 'Organic Acid' },
  { id: 'malate', label: 'Malate', smilesFragment: 'OC(CC(=O)O)C(=O)O', counterionName: 'Malic acid', saltLabel: 'Malate Salt', category: 'Organic Acid' },
  { id: 'oxalate', label: 'Oxalate', smilesFragment: 'OC(=O)C(=O)O', counterionName: 'Oxalic acid', saltLabel: 'Oxalate Salt', category: 'Organic Acid' },
  { id: 'lactate', label: 'Lactate', smilesFragment: 'CC(O)C(=O)[O-]', counterionName: 'Lactate', saltLabel: 'Lactate Salt', category: 'Organic Acid' },
  { id: 'gluconate', label: 'Gluconate', smilesFragment: 'OCC(O)C(O)C(O)C(O)C(=O)[O-]', counterionName: 'Gluconate', saltLabel: 'Gluconate Salt', category: 'Organic Acid' },
  { id: 'benzoate', label: 'Benzoate', smilesFragment: 'O=C([O-])c1ccccc1', counterionName: 'Benzoate', saltLabel: 'Benzoate Salt', category: 'Organic Acid' },
  { id: 'salicylate', label: 'Salicylate', smilesFragment: 'O=C([O-])c1ccccc1O', counterionName: 'Salicylate', saltLabel: 'Salicylate Salt', category: 'Organic Acid' },

  // Bases / Cations
  { id: 'na', label: '.Na+', smilesFragment: '[Na+]', counterionName: 'Sodium', saltLabel: 'Sodium Salt', category: 'Cation / Base' },
  { id: 'k', label: '.K+', smilesFragment: '[K+]', counterionName: 'Potassium', saltLabel: 'Potassium Salt', category: 'Cation / Base' },
  { id: 'ca', label: '.Ca2+', smilesFragment: '[Ca+2]', counterionName: 'Calcium', saltLabel: 'Calcium Salt', category: 'Cation / Base' },
  { id: 'mg', label: '.Mg2+', smilesFragment: '[Mg+2]', counterionName: 'Magnesium', saltLabel: 'Magnesium Salt', category: 'Cation / Base' },
  { id: 'tris', label: 'Tromethamine', smilesFragment: 'NC(CO)(CO)CO', counterionName: 'Tromethamine (Tris)', saltLabel: 'Tris Salt', category: 'Cation / Base' },
  { id: 'meglumine', label: 'Meglumine', smilesFragment: 'CNCC(O)C(O)C(O)C(O)CO', counterionName: 'Meglumine', saltLabel: 'Meglumine Salt', category: 'Cation / Base' },
  { id: 'lysine', label: 'L-Lysine', smilesFragment: 'NCCCCC(N)C(=O)O', counterionName: 'L-Lysine', saltLabel: 'Lysinate Salt', category: 'Cation / Base' },
  { id: 'arginine', label: 'L-Arginine', smilesFragment: 'NC(=N)NCCCC(N)C(=O)O', counterionName: 'L-Arginine', saltLabel: 'Arginate Salt', category: 'Cation / Base' },
  { id: 'choline', label: 'Choline', smilesFragment: 'C[N+](C)(C)CCO', counterionName: 'Choline', saltLabel: 'Choline Salt', category: 'Cation / Base' },

  // Co-crystal Co-formers
  { id: 'saccharin', label: 'Saccharin', smilesFragment: 'O=C1NS(=O)(=O)c2ccccc12', counterionName: 'Saccharin', saltLabel: 'Saccharin Co-crystal', category: 'Co-former' },
  { id: 'nicotinamide', label: 'Nicotinamide', smilesFragment: 'NC(=O)c1cccnc1', counterionName: 'Nicotinamide', saltLabel: 'Nicotinamide Co-crystal', category: 'Co-former' },
  { id: 'urea', label: 'Urea', smilesFragment: 'NC(=O)N', counterionName: 'Urea', saltLabel: 'Urea Co-crystal', category: 'Co-former' },
  { id: 'proline', label: 'L-Proline', smilesFragment: 'OC(=O)C1CCCN1', counterionName: 'L-Proline', saltLabel: 'Proline Co-crystal', category: 'Co-former' },
  { id: 'glycine', label: 'Glycine', smilesFragment: 'NCC(=O)O', counterionName: 'Glycine', saltLabel: 'Glycine Co-crystal', category: 'Co-former' },
];

export interface PmidLinkedCandidate {
  name: string;
  kind: 'Chemical' | 'MeSH';
  pmid: string;
}

export interface PmidLookupResult {
  pmid: string;
  title: string;
  venue: string;
  year: string;
  candidates: PmidLinkedCandidate[];
  error?: string;
}

const ATOMIC_MASS: Record<string, number> = {
  H: 1.00794, C: 12.011, N: 14.0067, O: 15.9994, S: 32.065, P: 30.97376,
  F: 18.9984, Cl: 35.453, Br: 79.904, I: 126.90447, Na: 22.98977, K: 39.0983,
  Ca: 40.078, Mg: 24.305, Li: 6.941, B: 10.811, Si: 28.0855, Zn: 65.38, Fe: 55.845,
};

const EXACT_ATOMIC_MASS: Record<string, number> = {
  H: 1.007825, C: 12.0, N: 14.003074, O: 15.994915, S: 31.972071, P: 30.973762,
  F: 18.998403, Cl: 34.968853, Br: 78.918337, I: 126.904473, Na: 22.98977, K: 38.963707,
  Ca: 39.962591, Mg: 23.985042, Li: 7.016004, B: 11.009305, Si: 27.976927,
};

const TYPICAL_VALENCE: Record<string, number[]> = {
  C: [4], N: [3, 5], O: [2], S: [2, 4, 6], P: [3, 5],
  F: [1], Cl: [1], Br: [1], I: [1], H: [1], B: [3], Si: [4],
  Na: [1], K: [1], Li: [1], Ca: [2], Mg: [2],
};

export const ELEMENT_COLORS: Record<string, string> = {
  C: '#9aaaba', H: '#e2e8f0', O: '#f87171', N: '#38bdf8', S: '#facc15',
  P: '#fb923c', F: '#4ade80', Cl: '#22c55e', Br: '#d97706', I: '#c084fc',
  Na: '#a78bfa', K: '#a78bfa', Ca: '#94a3b8', Mg: '#94a3b8',
};

export const ELEMENT_RADII: Record<string, number> = {
  H: 0.28, C: 0.42, N: 0.40, O: 0.38, F: 0.36, S: 0.50, P: 0.49,
  Cl: 0.48, Br: 0.54, I: 0.60, Na: 0.56, K: 0.64,
};

interface OfflineCompound {
  name: string;
  cid: string;
  cas: string;
  smiles: string;
  iupac: string;
  role: MoleculeRole;
}

export const OFFLINE_PHARMA_LIBRARY: OfflineCompound[] = [
  {
    name: 'Curcumin',
    cid: '969516',
    cas: '458-37-7',
    smiles: 'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O',
    iupac: '(1E,6E)-1,7-bis(4-hydroxy-3-methoxyphenyl)hepta-1,6-diene-3,5-dione',
    role: 'BOTANICAL_MARKER',
  },
  {
    name: 'Ibuprofen',
    cid: '3672',
    cas: '15687-27-1',
    smiles: 'CC(C)Cc1ccc(C(C)C(=O)O)cc1',
    iupac: '2-[4-(2-methylpropyl)phenyl]propanoic acid',
    role: 'API_DRUG',
  },
  {
    name: 'Metformin',
    cid: '4091',
    cas: '657-24-9',
    smiles: 'CN(C)C(=N)N=C(N)N',
    iupac: '3-(diaminomethylidene)-1,1-dimethylguanidine',
    role: 'API_DRUG',
  },
  {
    name: 'Aspirin',
    cid: '2244',
    cas: '50-78-2',
    smiles: 'CC(=O)Oc1ccccc1C(=O)O',
    iupac: '2-acetyloxybenzoic acid',
    role: 'API_DRUG',
  },
  {
    name: 'Paracetamol',
    cid: '1983',
    cas: '103-90-2',
    smiles: 'CC(=O)Nc1ccc(O)cc1',
    iupac: 'N-(4-hydroxyphenyl)acetamide',
    role: 'API_DRUG',
  },
  {
    name: 'Ketoconazole',
    cid: '456201',
    cas: '65277-42-1',
    smiles: 'CC(=O)N1CCN(c2ccc(OCC3COC(Cn4ccnc4)(c4ccc(Cl)cc4Cl)O3)cc2)CC1',
    iupac: '1-[4-[4-[[(2R,4S)-2-(2,4-dichlorophenyl)-2-(imidazol-1-ylmethyl)-1,3-dioxolan-4-yl]methoxy]phenyl]piperazin-1-yl]ethanone',
    role: 'API_DRUG',
  },
  {
    name: 'Berberine',
    cid: '2353',
    cas: '2086-83-1',
    smiles: 'COc1ccc2cc3c(cc2c1OC)[n+]1ccc2cc4c(cc2c1C3)OCO4',
    iupac: '16,17-dimethoxy-5,7-dioxa-13-azoniapentacyclo[11.8.0.02,10.04,8.015,20]henicosa-1(13),2,4(8),9,14,16,18,20-octaene',
    role: 'BOTANICAL_MARKER',
  },
  {
    name: 'Quercetin',
    cid: '5280343',
    cas: '117-39-5',
    smiles: 'O=c1c(O)c(-c2ccc(O)c(O)c2)oc2cc(O)cc(O)c12',
    iupac: '2-(3,4-dihydroxyphenyl)-3,5,7-trihydroxychromen-4-one',
    role: 'BOTANICAL_MARKER',
  },
  {
    name: 'Beta-sitosterol',
    cid: '222284',
    cas: '83-46-5',
    smiles: 'CCC(CCC(C)C1CCC2C3CC=C4CC(O)CCC4(C)C3CCC12C)C(C)C',
    iupac: '17-(5-ethyl-6-methylheptan-2-yl)-10,13-dimethyl-2,3,4,7,8,9,11,12,14,15,16,17-dodecahydro-1H-cyclopenta[a]phenanthren-3-ol',
    role: 'BOTANICAL_MARKER',
  },
  {
    name: 'Citric acid',
    cid: '311',
    cas: '77-92-9',
    smiles: 'OC(CC(=O)O)(CC(=O)O)C(=O)O',
    iupac: '2-hydroxypropane-1,2,3-tricarboxylic acid',
    role: 'EXCIPIENT',
  },
];

export function detectInputType(raw: string): MoleculeSourceType {
  const s = raw.trim();
  if (!s) return 'API_NAME';
  if (/^(pmid[:\s]*)?\d{6,9}$/i.test(s) && /^pmid/i.test(s)) return 'PMID_LINKED';
  if (/^(cid[:\s]*)?\d{1,10}$/i.test(s)) return 'PUBCHEM_CID';
  if (/^\d{2,7}-\d{2}-\d$/.test(s)) return 'CAS';
  if (/[=()[\]#@+\\/.]/.test(s) || (/^[BCNOPSFIbcnops0-9()=#[\]+\\/@.\-]+$/.test(s) && s.length >= 3 && !/\s/.test(s))) {
    return 'SMILES_INPUT';
  }
  return 'API_NAME';
}

export function looksLikeSmiles(raw: string): boolean {
  const s = raw.trim();
  if (!s || /\s/.test(s)) return false;
  return /^[A-Za-z0-9()[\]=#+\-\\/\.@%:]+$/.test(s) && /[BCNOPSFIbcnops]/.test(s);
}

/**
 * Real deterministic SMILES parser -> molecular graph with 2D & 3D coordinates
 */
export function parseSmilesToGraph(rawSmiles: string): ParsedMoleculeGraph {
  const smiles = (rawSmiles || '').trim();
  const atoms: ParsedAtom[] = [];
  const bonds: ParsedBond[] = [];
  const warnings: MoleculeValidationWarning[] = [];
  if (!smiles) return { atoms, bonds, fragments: 0, warnings };

  const branchStack: number[] = [];
  const ringMap = new Map<string, { atomId: number; order: number }>();
  let prevAtom: number | null = null;
  let pendingOrder: number | null = null;
  let fragments = 1;
  let i = 0;

  while (i < smiles.length) {
    const ch = smiles[i];
    if (ch === '/' || ch === '\\' || ch === '@' || ch === ':') {
      i++;
      continue;
    }
    if (ch === '.') {
      prevAtom = null;
      pendingOrder = null;
      fragments++;
      i++;
      continue;
    }
    if (ch === '(') {
      if (prevAtom !== null) branchStack.push(prevAtom);
      i++;
      continue;
    }
    if (ch === ')') {
      if (branchStack.length > 0) prevAtom = branchStack.pop()!;
      else warnings.push({ severity: 'WARN', message: 'Unmatched closing parenthesis ")" in SMILES.' });
      i++;
      continue;
    }
    if (ch === '=') { pendingOrder = 2; i++; continue; }
    if (ch === '#') { pendingOrder = 3; i++; continue; }
    if (ch === '-') { pendingOrder = 1; i++; continue; }
    if (ch === '%' || /\d/.test(ch)) {
      let ringKey = ch;
      if (ch === '%' && i + 2 < smiles.length) {
        ringKey = smiles.slice(i, i + 3);
        i += 3;
      } else {
        i++;
      }
      if (prevAtom !== null) {
        const open = ringMap.get(ringKey);
        if (open) {
          const order = pendingOrder ?? (atoms[open.atomId].aromatic && atoms[prevAtom].aromatic ? 1.5 : 1);
          bonds.push({ a: open.atomId, b: prevAtom, order });
          ringMap.delete(ringKey);
        } else {
          ringMap.set(ringKey, { atomId: prevAtom, order: pendingOrder ?? 1 });
        }
        pendingOrder = null;
      }
      continue;
    }

    let el = 'C';
    let aromatic = false;
    let charge = 0;
    let explicitH = 0;

    if (ch === '[') {
      const end = smiles.indexOf(']', i);
      if (end === -1) {
        warnings.push({ severity: 'VIOLATION', message: 'Unclosed atom bracket "[" in SMILES.' });
        break;
      }
      const inside = smiles.slice(i + 1, end);
      const m = inside.match(/^\d*([A-Z][a-z]?|[cnosp])(?:@{1,2})?(?:H(\d*))?([+-]\d*|\++|\-+)?/);
      if (m) {
        const sym = m[1];
        if (sym === sym.toLowerCase()) {
          aromatic = true;
          el = sym.toUpperCase();
        } else {
          el = sym;
        }
        if (m[2] !== undefined) explicitH = m[2] === '' ? 1 : Number(m[2]);
        if (m[3]) {
          const cs = m[3];
          if (/^\++$/.test(cs)) charge = cs.length;
          else if (/^\-+$/.test(cs)) charge = -cs.length;
          else if (cs[0] === '+') charge = Number(cs.slice(1) || 1);
          else if (cs[0] === '-') charge = -Number(cs.slice(1) || 1);
        }
      }
      i = end + 1;
    } else if (i + 1 < smiles.length && ((ch === 'C' && smiles[i + 1] === 'l') || (ch === 'B' && smiles[i + 1] === 'r'))) {
      el = smiles.slice(i, i + 2);
      i += 2;
    } else if (/[bcnops]/.test(ch)) {
      aromatic = true;
      el = ch.toUpperCase();
      i++;
    } else if (/[BCNOPSFIH]/.test(ch)) {
      el = ch;
      i++;
    } else {
      i++;
      continue;
    }

    const atomId = atoms.length;
    atoms.push({ id: atomId, el, aromatic, charge, explicitH, implicitH: 0, x: 0, y: 0, z: 0 });
    if (prevAtom !== null) {
      const order = pendingOrder ?? (aromatic && atoms[prevAtom].aromatic ? 1.5 : 1);
      bonds.push({ a: prevAtom, b: atomId, order });
      pendingOrder = null;
    }
    prevAtom = atomId;
  }

  if (ringMap.size > 0) {
    warnings.push({ severity: 'VIOLATION', message: `Unclosed ring closure(s): ${Array.from(ringMap.keys()).join(', ')}.` });
  }
  if (branchStack.length > 0) {
    warnings.push({ severity: 'WARN', message: 'Unclosed branch parenthesis "(" in SMILES.' });
  }
  if (fragments > 1) {
    warnings.push({ severity: 'WARN', message: `Disconnected multi-fragment entry detected (${fragments} fragments — e.g. salt or co-crystal).` });
  }

  // Compute implicit H & valence checks
  const bondSum = new Array(atoms.length).fill(0);
  for (const b of bonds) {
    bondSum[b.a] += b.order;
    bondSum[b.b] += b.order;
  }
  for (const a of atoms) {
    if (a.explicitH > 0 || a.charge !== 0 || ['Na', 'K', 'Ca', 'Mg', 'Li', 'Zn', 'Fe'].includes(a.el)) {
      a.implicitH = 0;
      continue;
    }
    const vals = TYPICAL_VALENCE[a.el] || [];
    const used = bondSum[a.id];
    const target = vals.find((v) => v >= used);
    if (target !== undefined) {
      a.implicitH = Math.max(0, Math.round(target - used));
    } else if (vals.length > 0 && used > Math.max(...vals) + 0.6) {
      warnings.push({ severity: 'VIOLATION', message: `Possible valence error on atom #${a.id + 1} (${a.el}, bond order ${used.toFixed(1)}).` });
    }
  }

  assignDeterministicCoords(atoms, bonds);
  return { atoms, bonds, fragments, warnings };
}

/**
 * Deterministic 2D/3D layout (spring-relaxed radial/chain embedding so structures always look crisp)
 */
function assignDeterministicCoords(atoms: ParsedAtom[], bonds: ParsedBond[]) {
  const n = atoms.length;
  if (n === 0) return;

  const adj: number[][] = Array.from({ length: n }, () => []);
  for (const b of bonds) {
    adj[b.a].push(b.b);
    adj[b.b].push(b.a);
  }

  const placed = new Set<number>();
  let fragOffsetX = 0;
  const bondLen = 1.5;

  for (let start = 0; start < n; start++) {
    if (placed.has(start)) continue;
    const queue: Array<{ id: number; angle: number }> = [{ id: start, angle: 0 }];
    atoms[start].x = fragOffsetX;
    atoms[start].y = 0;
    atoms[start].z = 0;
    placed.add(start);

    let maxFragX = fragOffsetX;
    while (queue.length > 0) {
      const curr = queue.shift()!;
      const nbrs = adj[curr.id].filter((nb) => !placed.has(nb));
      const spread = nbrs.length <= 1 ? 0 : Math.PI * 0.62;
      nbrs.forEach((nb, idx) => {
        const a = nbrs.length === 1
          ? curr.angle + ((curr.id % 2 === 0 ? 1 : -1) * Math.PI) / 5.5
          : curr.angle - spread / 2 + (idx / Math.max(1, nbrs.length - 1)) * spread;
        atoms[nb].x = atoms[curr.id].x + Math.cos(a) * bondLen;
        atoms[nb].y = atoms[curr.id].y + Math.sin(a) * bondLen;
        atoms[nb].z = Math.sin(nb * 1.15) * 0.65;
        if (atoms[nb].x > maxFragX) maxFragX = atoms[nb].x;
        placed.add(nb);
        queue.push({ id: nb, angle: a });
      });
    }
    fragOffsetX = maxFragX + 3.4;
  }

  // Light force relaxation (keeps bond lengths crisp and prevents ring/branch overlap)
  const iters = Math.min(90, Math.max(25, n * 3));
  for (let it = 0; it < iters; it++) {
    const fx = new Array(n).fill(0);
    const fy = new Array(n).fill(0);
    const fz = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = atoms[j].x - atoms[i].x;
        const dy = atoms[j].y - atoms[i].y;
        const dz = atoms[j].z - atoms[i].z;
        const d2 = dx * dx + dy * dy + dz * dz + 0.08;
        if (d2 < 14) {
          const rep = 0.42 / d2;
          const d = Math.sqrt(d2);
          fx[i] -= (dx / d) * rep; fy[i] -= (dy / d) * rep; fz[i] -= (dz / d) * rep * 0.5;
          fx[j] += (dx / d) * rep; fy[j] += (dy / d) * rep; fz[j] += (dz / d) * rep * 0.5;
        }
      }
    }
    for (const b of bonds) {
      const dx = atoms[b.b].x - atoms[b.a].x;
      const dy = atoms[b.b].y - atoms[b.a].y;
      const dz = atoms[b.b].z - atoms[b.a].z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) + 0.001;
      const target = b.order >= 2 ? 1.32 : b.order === 1.5 ? 1.4 : 1.5;
      const spring = (d - target) * 0.24;
      fx[b.a] += (dx / d) * spring; fy[b.a] += (dy / d) * spring; fz[b.a] += (dz / d) * spring * 0.4;
      fx[b.b] -= (dx / d) * spring; fy[b.b] -= (dy / d) * spring; fz[b.b] -= (dz / d) * spring * 0.4;
    }
    for (let i = 0; i < n; i++) {
      atoms[i].x += Math.max(-0.35, Math.min(0.35, fx[i]));
      atoms[i].y += Math.max(-0.35, Math.min(0.35, fy[i]));
      atoms[i].z += Math.max(-0.25, Math.min(0.25, fz[i]));
    }
  }

  // Center at origin
  let cx = 0, cy = 0, cz = 0;
  for (const a of atoms) { cx += a.x; cy += a.y; cz += a.z; }
  cx /= n; cy /= n; cz /= n;
  for (const a of atoms) { a.x -= cx; a.y -= cy; a.z -= cz; }
}

export function parseSdfOrMolToGraph(text: string): ParsedMoleculeGraph | null {
  const lines = text.split(/\r?\n/);
  if (lines.length < 5) return null;
  const countsLine = lines.find((l) => /^\s*\d+\s+\d+.*V[23]000/.test(l)) || lines[3];
  const m = countsLine.match(/^\s*(\d+)\s+(\d+)/);
  if (!m) return null;
  const nAtoms = Number(m[1]);
  const nBonds = Number(m[2]);
  const countIdx = lines.indexOf(countsLine);
  const atoms: ParsedAtom[] = [];
  const bonds: ParsedBond[] = [];
  for (let i = 0; i < nAtoms; i++) {
    const l = lines[countIdx + 1 + i];
    if (!l) break;
    const parts = l.trim().split(/\s+/);
    const x = Number(parts[0]) || 0;
    const y = Number(parts[1]) || 0;
    const z = Number(parts[2]) || 0;
    const el = parts[3] || 'C';
    atoms.push({ id: i, el, aromatic: false, charge: 0, explicitH: 0, implicitH: 0, x, y, z });
  }
  for (let i = 0; i < nBonds; i++) {
    const l = lines[countIdx + 1 + nAtoms + i];
    if (!l) break;
    const parts = l.trim().split(/\s+/);
    const a = Number(parts[0]) - 1;
    const b = Number(parts[1]) - 1;
    const typ = Number(parts[2]) || 1;
    if (a >= 0 && b >= 0 && a < atoms.length && b < atoms.length) {
      bonds.push({ a, b, order: typ === 4 ? 1.5 : typ });
    }
  }
  if (!atoms.length) return null;
  let cx = 0, cy = 0, cz = 0;
  for (const a of atoms) { cx += a.x; cy += a.y; cz += a.z; }
  cx /= atoms.length; cy /= atoms.length; cz /= atoms.length;
  for (const a of atoms) { a.x -= cx; a.y -= cy; a.z -= cz; }
  return { atoms, bonds, fragments: 1, warnings: [] };
}

export function generateMolBlock(mol: Module2Molecule, graph: ParsedMoleculeGraph): string {
  const atoms = graph.atoms;
  const bonds = graph.bonds;
  const pad = (v: number, w = 10, d = 4) => v.toFixed(d).padStart(w, ' ');
  const i3 = (v: number) => String(v).padStart(3, ' ');
  const lines: string[] = [
    (mol.identity.common_name || mol.mol_id).slice(0, 60),
    '  19Bench  Module2-Deterministic3D',
    `Linked PS: ${mol.linked_ps_id} | Role: ${mol.role_classification}`,
    `${i3(atoms.length)}${i3(bonds.length)}  0  0  0  0  0  0  0  0999 V2000`,
  ];
  for (const a of atoms) {
    lines.push(`${pad(a.x)}${pad(a.y)}${pad(a.z)} ${a.el.padEnd(3, ' ')} 0  0  0  0  0  0  0  0  0  0  0  0`);
  }
  for (const b of bonds) {
    const bt = b.order >= 3 ? 3 : b.order >= 2 ? 2 : b.order === 1.5 ? 4 : 1;
    lines.push(`${i3(b.a + 1)}${i3(b.b + 1)}${i3(bt)}  0  0  0  0`);
  }
  lines.push('M  END');
  return lines.join('\n');
}

export function generateSdfFile(mol: Module2Molecule, graph: ParsedMoleculeGraph): string {
  const block = mol.sdf_3d && mol.sdf_3d.includes('M  END')
    ? mol.sdf_3d.replace(/\$\$\$\$\s*$/, '').trim()
    : generateMolBlock(mol, graph);
  return `${block}
> <MOL_ID>
${mol.mol_id}

> <PARENT_MOL_ID>
${mol.parent_mol_id || 'NONE'}

> <CANONICAL_SMILES>
${mol.identity.canonical_smiles}

> <INCHIKEY>
${mol.identity.inchikey || 'ESTIMATED'}

> <LINKED_PS_ID>
${mol.linked_ps_id}

> <ROLE_CLASSIFICATION>
${mol.role_classification}

$$$$
`;
}

export function generatePdbFile(mol: Module2Molecule, graph: ParsedMoleculeGraph): string {
  const lines: string[] = [
    `HEADER    19BENCH LIGAND ${mol.mol_id.padEnd(10, ' ')} ${mol.linked_ps_id}`,
    `TITLE     ${(mol.identity.common_name || mol.mol_id).slice(0, 68)}`,
    `REMARK   1 SMILES: ${mol.identity.canonical_smiles}`,
  ];
  graph.atoms.forEach((a, idx) => {
    const serial = String(idx + 1).padStart(5, ' ');
    const name = `${a.el}${idx + 1}`.slice(0, 4).padEnd(4, ' ');
    const x = a.x.toFixed(3).padStart(8, ' ');
    const y = a.y.toFixed(3).padStart(8, ' ');
    const z = a.z.toFixed(3).padStart(8, ' ');
    const el = a.el.padStart(2, ' ');
    lines.push(`HETATM${serial} ${name} LIG A   1    ${x}${y}${z}  1.00  0.00          ${el}`);
  });
  for (const b of graph.bonds) {
    lines.push(`CONECT${String(b.a + 1).padStart(5, ' ')}${String(b.b + 1).padStart(5, ' ')}`);
  }
  lines.push('END');
  return lines.join('\n');
}

function buildFormula(atoms: ParsedAtom[]): string {
  const counts: Record<string, number> = {};
  for (const a of atoms) {
    counts[a.el] = (counts[a.el] || 0) + 1;
    const h = a.explicitH + a.implicitH;
    if (h > 0) counts.H = (counts.H || 0) + h;
  }
  const order = ['C', 'H', ...Object.keys(counts).filter((k) => k !== 'C' && k !== 'H').sort()];
  return order
    .filter((el) => counts[el] > 0)
    .map((el) => (counts[el] === 1 ? el : `${el}${counts[el]}`))
    .join('');
}

function pseudoInchiKey(smiles: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x27d4eb2f;
  for (let i = 0; i < smiles.length; i++) {
    const c = smiles.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
  }
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const toAlpha = (seed: number, len: number) => {
    let s = '';
    let x = seed >>> 0;
    for (let i = 0; i < len; i++) {
      s += letters[x % 26];
      x = Math.imul(x ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
    }
    return s;
  };
  return `${toAlpha(h1, 14)}-${toAlpha(h2, 10)}-N`;
}

export function computeMoleculeMetrics(
  smiles: string,
  graph: ParsedMoleculeGraph,
  overrides?: Partial<MoleculeProps>
): {
  formula: string;
  props: MoleculeProps;
  drugLikeness: MoleculeRuleCheck[];
  painsAlerts: string[];
  adme: MoleculeAdme;
  formulationCues: Module2Molecule['formulation_cues'];
  synthesisNotes: Module2Molecule['synthesis_notes'];
} {
  const atoms = graph.atoms;
  const bonds = graph.bonds;
  const heavy = atoms.filter((a) => a.el !== 'H');

  let mw = 0;
  let exactMass = 0;
  let hbd = 0;
  let hba = 0;
  let formalCharge = 0;
  let sp3C = 0;
  let totalC = 0;
  let aromaticAtoms = 0;
  let mr = 0;
  let clogp = 0;
  let tpsa = 0;

  for (const a of atoms) {
    const hCount = a.explicitH + a.implicitH;
    mw += (ATOMIC_MASS[a.el] || 12.011) + hCount * ATOMIC_MASS.H;
    exactMass += (EXACT_ATOMIC_MASS[a.el] || 12.0) + hCount * EXACT_ATOMIC_MASS.H;
    formalCharge += a.charge;
    if (a.aromatic) aromaticAtoms++;
    if (a.el === 'C') {
      totalC++;
      if (!a.aromatic) {
        const hasUnsat = bonds.some((b) => (b.a === a.id || b.b === a.id) && b.order >= 1.5);
        if (!hasUnsat) sp3C++;
      }
      clogp += a.aromatic ? 0.25 : 0.36;
      mr += 2.6;
    } else if (a.el === 'N') {
      hba++;
      if (hCount > 0) hbd += hCount;
      tpsa += hCount >= 2 ? 26.02 : hCount === 1 ? 12.03 : 3.24;
      clogp -= 0.72;
      mr += 2.2;
    } else if (a.el === 'O') {
      hba++;
      if (hCount > 0) hbd += hCount;
      tpsa += hCount > 0 ? 20.23 : 17.07;
      clogp -= 0.58;
      mr += 1.55;
    } else if (a.el === 'S') {
      tpsa += 25.3;
      clogp += 0.65;
      mr += 7.5;
    } else if (a.el === 'F') {
      clogp += 0.28; mr += 1.05;
    } else if (a.el === 'Cl') {
      clogp += 0.72; mr += 5.9;
    } else if (a.el === 'Br') {
      clogp += 0.96; mr += 8.8;
    } else if (a.el === 'I') {
      clogp += 1.35; mr += 13.9;
    } else if (a.el === 'P') {
      clogp += 0.45; mr += 6.9;
    }
  }

  const aromaticRings = Math.max(0, Math.round(aromaticAtoms / 5.5));
  const rotBonds = bonds.filter((b) => {
    if (b.order !== 1) return false;
    const a1 = atoms[b.a];
    const a2 = atoms[b.b];
    if (!a1 || !a2) return false;
    if (a1.aromatic && a2.aromatic) return false;
    const deg1 = bonds.filter((x) => x.a === a1.id || x.b === a1.id).length;
    const deg2 = bonds.filter((x) => x.a === a2.id || x.b === a2.id).length;
    return deg1 > 1 && deg2 > 1;
  }).length;

  const finalMw = Number((overrides?.mw ?? mw).toFixed(2));
  const finalExact = Number((overrides?.exact_mass ?? exactMass).toFixed(4));
  const finalClogP = Number((overrides?.clogp ?? Math.max(-4, Math.min(9, clogp))).toFixed(2));
  const finalTpsa = Number((overrides?.tpsa ?? tpsa).toFixed(1));
  const finalHbd = overrides?.hbd ?? hbd;
  const finalHba = overrides?.hba ?? hba;
  const finalRot = overrides?.rotatable_bonds ?? rotBonds;
  const fCsp3 = totalC > 0 ? Number((sp3C / totalC).toFixed(2)) : 0;
  const finalMr = Number((mr).toFixed(1));

  // Synthetic Accessibility (SA) heuristic 1 (easy) -> 10 (hard)
  const saRaw = 1.5 + Math.min(3.5, heavy.length / 18) + Math.min(2.2, aromaticRings * 0.45) + (smiles.includes('@') ? 0.85 : 0) + (graph.fragments > 1 ? 0.35 : 0);
  const saScore = Number(Math.max(1.0, Math.min(9.5, saRaw)).toFixed(1));

  const props: MoleculeProps = {
    mw: finalMw,
    exact_mass: finalExact,
    clogp: finalClogP,
    tpsa: finalTpsa,
    hbd: finalHbd,
    hba: finalHba,
    rotatable_bonds: finalRot,
    fraction_csp3: fCsp3,
    aromatic_rings: aromaticRings,
    molar_refractivity: finalMr,
    formal_charge: overrides?.formal_charge ?? formalCharge,
    heavy_atoms: heavy.length,
    sa_score: saScore,
  };

  // Drug-likeness checks
  let lipViol = 0;
  if (finalMw > 500) lipViol++;
  if (finalClogP > 5) lipViol++;
  if (finalHbd > 5) lipViol++;
  if (finalHba > 10) lipViol++;

  const vebViol = (finalRot > 10 ? 1 : 0) + (finalTpsa > 140 ? 1 : 0);
  const ghoseViol =
    (finalMw < 160 || finalMw > 480 ? 1 : 0) +
    (finalClogP < -0.4 || finalClogP > 5.6 ? 1 : 0) +
    (finalMr < 40 || finalMr > 130 ? 1 : 0) +
    (heavy.length < 10 || heavy.length > 40 ? 1 : 0);

  const drugLikeness: MoleculeRuleCheck[] = [
    {
      name: 'Lipinski Ro5',
      status: lipViol === 0 ? 'PASS' : lipViol === 1 ? 'WARN' : 'VIOLATION',
      detail: `MW ${finalMw}, cLogP ${finalClogP}, HBD ${finalHbd}, HBA ${finalHba} (${lipViol} viol.)`,
      violations: lipViol,
    },
    {
      name: 'Veber Oral',
      status: vebViol === 0 ? 'PASS' : vebViol === 1 ? 'WARN' : 'VIOLATION',
      detail: `TPSA ${finalTpsa} Å², RotB ${finalRot} (${vebViol} viol.)`,
      violations: vebViol,
    },
    {
      name: 'Ghose Filter',
      status: ghoseViol === 0 ? 'PASS' : ghoseViol <= 2 ? 'WARN' : 'VIOLATION',
      detail: `MR ${finalMr}, Heavy ${heavy.length} (${ghoseViol} viol.)`,
      violations: ghoseViol,
    },
  ];

  // Structural alerts (PAINS / Brenk heuristic screening)
  const painsAlerts: string[] = [];
  if (/\[N\+\]\(=O\)\[O-\]|N\(=O\)=O/i.test(smiles)) painsAlerts.push('Brenk: Nitro group (mutagenicity / reactive metabolite alert)');
  if (/C=O.*C=C.*C=O|O=C.*C=C.*C(=O)/i.test(smiles)) painsAlerts.push('PAINS/Michael: Enone / β-diketone motif (promiscuous reactivity / pan-assay warning)');
  if (/c1ccc\(O\)c\(O\)cc1|c2ccc\(O\)c\(O\)c2/i.test(smiles)) painsAlerts.push('PAINS: Catechol motif (redox / metal-chelation alert)');
  if (/N=N/i.test(smiles)) painsAlerts.push('PAINS: Azo linkage (metabolic cleavage alert)');
  if (/S(=O)(=O)Cl|C(=O)Cl/i.test(smiles)) painsAlerts.push('Brenk: Acyl/sulfonyl halide (highly reactive intermediate)');

  // ESOL-like LogS solubility estimate
  const logS = Number((0.16 - 0.63 * finalClogP - 0.0062 * finalMw + 0.066 * finalRot - 0.74 * (aromaticRings / Math.max(1, heavy.length / 8))).toFixed(2));
  const solClass: MoleculeAdme['solubility_class'] =
    logS > -0.5 ? 'Highly Soluble' : logS > -2 ? 'Soluble' : logS > -4 ? 'Moderately Soluble' : logS > -6 ? 'Poorly Soluble' : 'Insoluble';

  const giAbs: MoleculeAdme['gi_absorption'] =
    finalTpsa <= 130 && finalClogP <= 5.2 && finalMw <= 550 ? 'High' : finalTpsa <= 155 ? 'Moderate' : 'Low';
  const bbb: MoleculeAdme['bbb_permeability'] =
    finalTpsa < 79 && finalClogP >= 0.4 && finalClogP <= 5.5 && finalMw < 450 ? 'Yes (Probable)' : 'Low / Unlikely';
  const pgp: MoleculeAdme['pgp_substrate'] =
    finalMw > 450 && finalHba >= 5 ? 'High Risk' : finalMw > 360 || finalHbd >= 3 ? 'Moderate Risk' : 'Low Risk';
  const cypFlags: string[] = [];
  if (finalClogP > 3.2 && aromaticRings >= 2) cypFlags.push('CYP3A4 (Lipophilic aromatic)');
  if (/[nN]1[cC][cC][nN][cC]1|c1ccncc1/i.test(smiles)) cypFlags.push('CYP2D6 / CYP2C9 (Basic N-heterocycle)');
  if (finalClogP > 3.8 && finalMw > 300) cypFlags.push('CYP2C19 (Screen recommended)');

  const bioav = Number(
    Math.max(0.15, Math.min(0.85, (lipViol === 0 ? 0.55 : lipViol === 1 ? 0.42 : 0.22) + (vebViol === 0 ? 0.15 : 0) + (logS > -4 ? 0.1 : -0.08))).toFixed(2)
  );

  const hasAcid = /C\(=O\)O(?!C)|S\(=O\)\(=O\)O/i.test(smiles);
  const hasBase = /N\(C\)|CN|CCN|N1CCN|n1ccnc1/i.test(smiles);
  const ionizableHint = hasAcid && hasBase
    ? 'Zwitterionic / amphoteric groups detected'
    : hasAcid
    ? 'Weak acid motif (carboxylic / sulfonic — higher solubility at pH ≥ 6.8)'
    : hasBase
    ? 'Weak base / ionizable amine (higher solubility at acidic pH 1.2–4.5)'
    : 'Predominantly neutral over GI pH 1.2–7.4';

  const carrierHint =
    finalClogP >= 3.5
      ? 'Lipophilic BCS II/IV trend: consider SLN, NLC, SMEDDS, or solid dispersion carriers.'
      : finalClogP >= 1.0
      ? 'Balanced amphiphilic window: compatible with conventional tablets, capsules, or polymeric matrices.'
      : 'Hydrophilic profile: evaluate permeability enhancers, mucoadhesive matrices, or controlled-release coating.';

  const handlingFlags: string[] = [];
  if (painsAlerts.length > 0) handlingFlags.push('Contains reactive / redox-sensitive group — protect from light/oxygen.');
  if (finalMw > 480) handlingFlags.push('Higher MW may slow dissolution; monitor particle size reduction.');
  if (graph.fragments > 1) handlingFlags.push('Salt/co-crystal form: verify stoichiometry & hygroscopicity.');

  return {
    formula: buildFormula(atoms),
    props,
    drugLikeness,
    painsAlerts,
    adme: {
      gi_absorption: giAbs,
      bbb_permeability: bbb,
      pgp_substrate: pgp,
      cyp_flags: cypFlags,
      log_s: logS,
      solubility_class: solClass,
      bioavailability_score: bioav,
    },
    formulationCues: {
      ionizable_hint: ionizableHint,
      ph_solubility_note: `Estimated LogS = ${logS} (${solClass}). Verify pH-solubility curve across pH 1.2, 4.5, and 6.8 in Module 5.`,
      carrier_hint: carrierHint,
      wet_lab_required: [
        'Polymorphism / crystallinity (XRPD & DSC — Module 12)',
        'Equilibrium solubility & salt disproportionation (Module 5)',
        'Hygroscopicity / DVS & forced degradation (Module 6)',
      ],
    },
    synthesisNotes: {
      sa_score: saScore,
      complexity_label: saScore <= 3.5 ? 'Simple' : saScore <= 6 ? 'Moderate' : 'Complex',
      route_notes: `Estimated SA ${saScore}/10 (${saScore <= 3.5 ? 'straightforward convergent/standard coupling' : saScore <= 6 ? 'multi-step synthesis or botanical extraction/isolation' : 'specialized asymmetric/multi-step route'}). Confirm retrosynthesis before pilot costing.`,
      handling_flags: handlingFlags.length ? handlingFlags : ['Standard GMP dry-storage precautions recommended.'],
      cmc_checks: ['Residual solvent GC check (ICH Q3C)', 'Assay / purity HPLC method (ICH Q2)', 'Salt/counterion stoichiometry confirmation'],
    },
  };
}

export function buildMoleculeEntity(params: {
  molId: string;
  version?: number;
  parentMolId?: string | null;
  sourceType: MoleculeSourceType;
  role: MoleculeRole;
  linkedPsId: string;
  smiles: string;
  commonName: string;
  iupacName?: string;
  pubchemCid?: string;
  cas?: string;
  inchi?: string;
  inchikey?: string;
  saltForm?: string;
  counterion?: string;
  matchStatus?: MoleculeIdentity['match_status'];
  nameProvenance?: MoleculeIdentity['name_provenance'];
  propOverrides?: Partial<MoleculeProps>;
  linkedPmids?: string[];
  sdf3d?: string;
  indicationNotes?: string;
  lockedForDownstream?: boolean;
}): Module2Molecule {
  const graph = parseSmilesToGraph(params.smiles);
  const calc = computeMoleculeMetrics(params.smiles, graph, params.propOverrides);
  const canonicalSmiles = params.smiles.trim();
  const isNovel = params.sourceType === 'DE_NOVO_USER_DESIGN' || !params.pubchemCid;

  return {
    mol_id: params.molId,
    version: params.version ?? 1,
    parent_mol_id: params.parentMolId ?? null,
    source_type: params.sourceType,
    role_classification: params.role,
    linked_ps_id: params.linkedPsId,
    identity: {
      canonical_smiles: canonicalSmiles,
      isomeric_smiles: canonicalSmiles,
      inchi: params.inchi || `InChI=1S/${calc.formula}/ESTIMATED`,
      inchikey: params.inchikey || pseudoInchiKey(canonicalSmiles),
      iupac_name: params.iupacName || `Estimated derivative of ${params.commonName || params.molId}`,
      common_name: params.commonName || params.molId,
      formula: calc.formula,
      exact_mass: calc.props.exact_mass,
      pubchem_cid: params.pubchemCid || '',
      cas: params.cas || '',
      salt_form: params.saltForm || (graph.fragments > 1 ? 'Salt / Multi-component' : 'Free base / Neutral'),
      counterion: params.counterion || 'None',
      match_status: params.matchStatus || (params.pubchemCid ? 'EXACT MATCH' : isNovel ? 'NOVEL / UNLISTED' : 'KNOWN ANALOG'),
      name_provenance: params.nameProvenance || (params.pubchemCid ? 'COMPUTED' : 'ESTIMATED'),
    },
    props: calc.props,
    drug_likeness: calc.drugLikeness,
    pains_brenk_alerts: calc.painsAlerts,
    adme: calc.adme,
    formulation_cues: calc.formulationCues,
    synthesis_notes: calc.synthesisNotes,
    indication_notes: params.indicationNotes || '',
    provenance: {
      identity: params.pubchemCid ? 'COMPUTED' : 'ESTIMATED',
      props: 'COMPUTED',
      drug_likeness: 'COMPUTED',
      adme: 'ESTIMATED',
      formulation_cues: 'ESTIMATED',
      synthesis: 'ESTIMATED',
    },
    validation_warnings: graph.warnings,
    linked_pmids: params.linkedPmids || [],
    locked_for_downstream: params.lockedForDownstream ?? false,
    sdf_3d: params.sdf3d,
    updated_at: new Date().toISOString(),
  };
}

/**
 * Live PubChem PUG-REST lookup (Name, CAS, CID, or SMILES) + 3D SDF conformer fetch
 */
export async function resolveFromPubChem(
  rawQuery: string,
  forcedType?: MoleculeSourceType
): Promise<{
  ok: boolean;
  source: 'PubChem Live' | 'Offline Library';
  sourceType: MoleculeSourceType;
  data?: {
    cid: string;
    smiles: string;
    isomeric_smiles: string;
    iupac: string;
    inchi: string;
    inchikey: string;
    commonName: string;
    cas: string;
    overrides: Partial<MoleculeProps>;
    sdf3d?: string;
    role?: MoleculeRole;
  };
  error?: string;
}> {
  const q = rawQuery.trim();
  const sType = forcedType || detectInputType(q);
  const propList =
    'CanonicalSMILES,IsomericSMILES,MolecularFormula,MolecularWeight,ExactMass,IUPACName,InChI,InChIKey,XLogP,TPSA,HBondDonorCount,HBondAcceptorCount,RotatableBondCount,Charge';

  const cleanCid = q.replace(/^cid[:\s]*/i, '').trim();
  const url =
    sType === 'PUBCHEM_CID'
      ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${encodeURIComponent(cleanCid)}/property/${propList}/JSON`
      : sType === 'SMILES_INPUT'
      ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(q)}/property/${propList}/JSON`
      : `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(q)}/property/${propList}/JSON`;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`PubChem HTTP ${res.status}`);
    const json = await res.json();
    const p = json?.PropertyTable?.Properties?.[0];
    if (!p) throw new Error('No compound returned');
    const cid = String(p.CID || '');
    const smiles = String(p.CanonicalSMILES || p.ConnectivitySMILES || p.IsomericSMILES || q);
    let sdf3d: string | undefined;
    if (cid) {
      try {
        const c2 = new AbortController();
        const t2 = setTimeout(() => c2.abort(), 4500);
        const sdfRes = await fetch(
          `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/SDF?record_type=3d`,
          { signal: c2.signal }
        );
        clearTimeout(t2);
        if (sdfRes.ok) {
          const text = await sdfRes.text();
          if (text.includes('M  END')) sdf3d = text;
        }
      } catch {
        // Ignore 3D fetch error; fallback to deterministic 3D coords
      }
    }
    return {
      ok: true,
      source: 'PubChem Live',
      sourceType: sType,
      data: {
        cid,
        smiles,
        isomeric_smiles: String(p.IsomericSMILES || smiles),
        iupac: String(p.IUPACName || ''),
        inchi: String(p.InChI || ''),
        inchikey: String(p.InChIKey || ''),
        commonName: sType === 'API_NAME' ? q : sType === 'PUBCHEM_CID' ? `PubChem CID ${cid}` : String(p.IUPACName || q).slice(0, 42),
        cas: sType === 'CAS' ? q : '',
        overrides: {
          mw: p.MolecularWeight !== undefined ? Number(p.MolecularWeight) : undefined,
          exact_mass: p.ExactMass !== undefined ? Number(p.ExactMass) : undefined,
          clogp: p.XLogP !== undefined ? Number(p.XLogP) : undefined,
          tpsa: p.TPSA !== undefined ? Number(p.TPSA) : undefined,
          hbd: p.HBondDonorCount !== undefined ? Number(p.HBondDonorCount) : undefined,
          hba: p.HBondAcceptorCount !== undefined ? Number(p.HBondAcceptorCount) : undefined,
          rotatable_bonds: p.RotatableBondCount !== undefined ? Number(p.RotatableBondCount) : undefined,
          formal_charge: p.Charge !== undefined ? Number(p.Charge) : undefined,
        },
        sdf3d,
      },
    };
  } catch (err) {
    // Offline curated library fallback (deterministic, never hallucinates)
    const lower = q.toLowerCase();
    const hit = OFFLINE_PHARMA_LIBRARY.find(
      (c) =>
        c.name.toLowerCase() === lower ||
        c.cid === cleanCid ||
        c.cas === q ||
        c.smiles.toLowerCase() === lower
    );
    if (hit) {
      return {
        ok: true,
        source: 'Offline Library',
        sourceType: sType,
        data: {
          cid: hit.cid,
          smiles: hit.smiles,
          isomeric_smiles: hit.smiles,
          iupac: hit.iupac,
          inchi: '',
          inchikey: pseudoInchiKey(hit.smiles),
          commonName: hit.name,
          cas: hit.cas,
          overrides: {},
          role: hit.role,
        },
      };
    }
    return {
      ok: false,
      source: 'Offline Library',
      sourceType: sType,
      error: err instanceof Error ? err.message : 'Unable to resolve compound',
    };
  }
}

/**
 * PubMed PMID Guardrail Lookup: extracts article title, MeSH & Chemical names.
 * NEVER fabricates a structure directly from a PMID!
 */
export async function lookupPmidChemicals(rawPmid: string): Promise<PmidLookupResult> {
  const pmid = rawPmid.replace(/^pmid[:\s]*/i, '').replace(/\D+/g, '').trim();
  if (!pmid) {
    return { pmid: rawPmid, title: '', venue: '', year: '', candidates: [], error: 'Invalid PMID format.' };
  }
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    const res = await fetch(
      `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${encodeURIComponent(pmid)}&retmode=xml`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) throw new Error(`PubMed HTTP ${res.status}`);
    const xmlText = await res.text();
    const doc = new DOMParser().parseFromString(xmlText, 'text/xml');
    const title = doc.querySelector('ArticleTitle')?.textContent?.trim() || `PubMed Record ${pmid}`;
    const venue = doc.querySelector('Journal > Title')?.textContent?.trim() || 'PubMed';
    const year = doc.querySelector('PubDate > Year')?.textContent?.trim() || '';

    const seen = new Set<string>();
    const candidates: PmidLinkedCandidate[] = [];
    doc.querySelectorAll('Chemical > NameOfSubstance').forEach((n) => {
      const name = n.textContent?.trim() || '';
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        candidates.push({ name, kind: 'Chemical', pmid });
      }
    });
    doc.querySelectorAll('MeshHeading > DescriptorName').forEach((n) => {
      const name = n.textContent?.trim() || '';
      if (name && !seen.has(name.toLowerCase()) && candidates.length < 14) {
        seen.add(name.toLowerCase());
        candidates.push({ name, kind: 'MeSH', pmid });
      }
    });
    return { pmid, title, venue, year, candidates };
  } catch (err) {
    return {
      pmid,
      title: `PubMed Record ${pmid}`,
      venue: 'PubMed',
      year: '',
      candidates: [],
      error: err instanceof Error ? err.message : 'Unable to fetch PubMed record',
    };
  }
}

export function getLockedModule1Scope(ledger: ExperimentLedger): { psId: string; apiName: string; indication: string } {
  const scope = ledger.module_1_scope;
  const targetPsId = scope?.locked_primary_ps_id || scope?.active_ps_id || 'PS-1';
  const cand =
    scope?.candidates.find((c) => c.ps_id === targetPsId) || scope?.candidates[0];
  return {
    psId: cand?.ps_id || 'PS-1',
    apiName: (cand?.fields.api_or_extract || ledger.m2.compoundName || ledger.molecule_name || 'Curcumin').trim(),
    indication: (cand?.fields.target_indication || ledger.m1.targetDisease || '').trim(),
  };
}

export function createInitialModule2Entities(ledger: ExperimentLedger): Module2Molecule[] {
  const locked = getLockedModule1Scope(ledger);
  const existingSmiles = (ledger.m2.smiles || '').trim();
  const baseCompound = existingSmiles
    ? existingSmiles
    : OFFLINE_PHARMA_LIBRARY.find((c) => c.name.toLowerCase() === locked.apiName.toLowerCase())?.smiles ||
      'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O';
  const libHit = OFFLINE_PHARMA_LIBRARY.find(
    (c) => c.name.toLowerCase() === locked.apiName.toLowerCase() || c.smiles === baseCompound
  );

  return [
    buildMoleculeEntity({
      molId: 'L-1',
      version: 1,
      parentMolId: null,
      sourceType: libHit ? 'API_NAME' : 'SMILES_INPUT',
      role: libHit?.role || 'API_DRUG',
      linkedPsId: locked.psId,
      smiles: baseCompound,
      commonName: locked.apiName || libHit?.name || 'Candidate API',
      iupacName: libHit?.iupac,
      pubchemCid: libHit?.cid,
      cas: libHit?.cas,
      matchStatus: libHit ? 'EXACT MATCH' : 'KNOWN ANALOG',
      indicationNotes: locked.indication ? `Inherited from Module 1 (${locked.psId}): ${locked.indication}` : '',
      lockedForDownstream: ledger.locked_mol_id === 'L-1',
    }),
  ];
}

export function nextMolId(entities: Module2Molecule[]): string {
  let max = 0;
  for (const e of entities) {
    const m = e.mol_id.match(/\d+/);
    if (m) max = Math.max(max, Number(m[0]));
  }
  return `L-${max + 1}`;
}

export function getMolColor(molId: string, fallbackIndex = 0) {
  const m = molId.match(/\d+/);
  const idx = m ? Math.max(0, Number(m[0]) - 1) : fallbackIndex;
  const hue = Math.round((38 + idx * 137.508) % 360);
  return {
    solid: `hsl(${hue} 84% 58%)`,
    text: `hsl(${hue} 90% 74%)`,
    bg: `hsla(${hue}, 82%, 52%, 0.14)`,
    border: `hsla(${hue}, 84%, 58%, 0.52)`,
  };
}
