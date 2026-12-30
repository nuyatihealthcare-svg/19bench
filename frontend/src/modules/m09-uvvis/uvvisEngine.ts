import type { ExperimentLedger } from '../../types/experiment';
import type {
  Module9Assessment,
  UvVisCalibrationInput,
  UvVisCalibrationResult,
  UvVisConcUnit,
  UvVisPredictiveInput,
  UvVisPredictiveResult,
  UvVisSolventSpec,
} from '../../types/module9';

export const UVVIS_SOLVENTS: UvVisSolventSpec[] = [
  { id: 'water', label: 'Water / Aqueous Buffer', uvCutoffNm: 190, polarityIndex: 10.2, shiftNm: 0, note: 'Best for polar/ionic APIs; pH controls ionization.' },
  { id: 'methanol', label: 'Methanol (MeOH)', uvCutoffNm: 205, polarityIndex: 5.1, shiftNm: 2, note: 'Standard UV solvent for phenolics & lipophilic APIs.' },
  { id: 'ethanol', label: 'Ethanol (EtOH)', uvCutoffNm: 210, polarityIndex: 4.3, shiftNm: 3, note: 'Low-toxicity polar protic solvent; watch <220 nm cutoff.' },
  { id: 'acn', label: 'Acetonitrile (ACN)', uvCutoffNm: 190, polarityIndex: 5.8, shiftNm: -2, note: 'Ultra-low UV cutoff; ideal for 200–230 nm chromophores.' },
  { id: 'dmso', label: 'DMSO', uvCutoffNm: 268, polarityIndex: 7.2, shiftNm: 6, note: 'High UV cutoff (268 nm) — avoid below 280 nm.' },
  { id: 'chloroform', label: 'Chloroform (CHCl₃)', uvCutoffNm: 245, polarityIndex: 4.1, shiftNm: 4, note: 'Useful for non-polar lipids & carotenoids.' },
  { id: 'hexane', label: 'n-Hexane', uvCutoffNm: 200, polarityIndex: 0.1, shiftNm: -5, note: 'Non-polar reference; minimal H-bonding shift.' },
  { id: 'pbs_74', label: 'PBS Buffer (pH 7.4)', uvCutoffNm: 195, polarityIndex: 10.0, shiftNm: 0, note: 'Physiological buffer; watch phosphate precipitation.' },
];

interface ReferenceEntry {
  key: string;
  label: string;
  smilesMatch: string[];
  mw: number;
  lambdaMaxNm: number;
  secondaryNm: number[];
  epsilon: number;
  baseSolvent: string;
  ionizableAcid?: boolean;
  ionizableBase?: boolean;
}

const REFERENCE_LIBRARY: ReferenceEntry[] = [
  {
    key: 'curcumin',
    label: 'Curcumin',
    smilesMatch: ['curcumin', 'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O'],
    mw: 368.38,
    lambdaMaxNm: 425,
    secondaryNm: [262],
    epsilon: 55000,
    baseSolvent: 'methanol',
    ionizableAcid: true,
  },
  {
    key: 'quercetin',
    label: 'Quercetin',
    smilesMatch: ['quercetin', 'O=c1c(O)c(-c2ccc(O)c(O)c2)oc2cc(O)cc(O)c12'],
    mw: 302.24,
    lambdaMaxNm: 372,
    secondaryNm: [256],
    epsilon: 21500,
    baseSolvent: 'methanol',
    ionizableAcid: true,
  },
  {
    key: 'resveratrol',
    label: 'Resveratrol',
    smilesMatch: ['resveratrol', 'Oc1ccc(/C=C/c2cc(O)cc(O)c2)cc1'],
    mw: 228.24,
    lambdaMaxNm: 306,
    secondaryNm: [216],
    epsilon: 31000,
    baseSolvent: 'ethanol',
    ionizableAcid: true,
  },
  {
    key: 'berberine',
    label: 'Berberine',
    smilesMatch: ['berberine'],
    mw: 336.36,
    lambdaMaxNm: 348,
    secondaryNm: [263, 422],
    epsilon: 24500,
    baseSolvent: 'methanol',
  },
  {
    key: 'piperine',
    label: 'Piperine',
    smilesMatch: ['piperine'],
    mw: 285.34,
    lambdaMaxNm: 343,
    secondaryNm: [244],
    epsilon: 34000,
    baseSolvent: 'methanol',
  },
  {
    key: 'doxorubicin',
    label: 'Doxorubicin',
    smilesMatch: ['doxorubicin'],
    mw: 543.52,
    lambdaMaxNm: 480,
    secondaryNm: [233, 253],
    epsilon: 11500,
    baseSolvent: 'water',
    ionizableAcid: true,
    ionizableBase: true,
  },
  {
    key: 'paracetamol',
    label: 'Paracetamol / Acetaminophen',
    smilesMatch: ['paracetamol', 'acetaminophen', 'CC(=O)Nc1ccc(O)cc1'],
    mw: 151.16,
    lambdaMaxNm: 243,
    secondaryNm: [295],
    epsilon: 13200,
    baseSolvent: 'water',
    ionizableAcid: true,
  },
  {
    key: 'ibuprofen',
    label: 'Ibuprofen',
    smilesMatch: ['ibuprofen', 'CC(C)Cc1ccc(C(C)C(=O)O)cc1'],
    mw: 206.28,
    lambdaMaxNm: 222,
    secondaryNm: [264],
    epsilon: 9800,
    baseSolvent: 'methanol',
    ionizableAcid: true,
  },
  {
    key: 'aspirin',
    label: 'Aspirin (Acetylsalicylic acid)',
    smilesMatch: ['aspirin', 'CC(=O)Oc1ccccc1C(=O)O'],
    mw: 180.16,
    lambdaMaxNm: 276,
    secondaryNm: [228],
    epsilon: 1200,
    baseSolvent: 'ethanol',
    ionizableAcid: true,
  },
  {
    key: 'caffeine',
    label: 'Caffeine',
    smilesMatch: ['caffeine', 'Cn1cnc2c1c(=O)n(C)c(=O)n2C'],
    mw: 194.19,
    lambdaMaxNm: 273,
    secondaryNm: [205],
    epsilon: 9700,
    baseSolvent: 'water',
  },
  {
    key: 'diclofenac',
    label: 'Diclofenac',
    smilesMatch: ['diclofenac'],
    mw: 296.15,
    lambdaMaxNm: 276,
    secondaryNm: [225],
    epsilon: 10500,
    baseSolvent: 'water',
    ionizableAcid: true,
  },
  {
    key: 'beta-sitosterol',
    label: 'β-Sitosterol',
    smilesMatch: ['beta-sitosterol', 'sitosterol', 'β-sitosterol'],
    mw: 414.71,
    lambdaMaxNm: 208,
    secondaryNm: [],
    epsilon: 3100,
    baseSolvent: 'ethanol',
  },
  {
    key: 'atorvastatin',
    label: 'Atorvastatin',
    smilesMatch: ['atorvastatin'],
    mw: 558.64,
    lambdaMaxNm: 244,
    secondaryNm: [282],
    epsilon: 32500,
    baseSolvent: 'methanol',
    ionizableAcid: true,
  },
  {
    key: 'metformin',
    label: 'Metformin',
    smilesMatch: ['metformin', 'CN(C)C(=N)NC(=N)N'],
    mw: 129.16,
    lambdaMaxNm: 233,
    secondaryNm: [],
    epsilon: 13800,
    baseSolvent: 'water',
    ionizableBase: true,
  },
];

function clamp(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

export function getSolventSpec(solventId: string): UvVisSolventSpec {
  return UVVIS_SOLVENTS.find((s) => s.id === solventId) ?? UVVIS_SOLVENTS[1];
}

export function convertConcToMolar(conc: number, unit: UvVisConcUnit, mw: number): number {
  const safeConc = Math.max(0, Number.isFinite(conc) ? conc : 0);
  const safeMw = Math.max(1, Number.isFinite(mw) ? mw : 250);
  switch (unit) {
    case 'uM':
      return safeConc * 1e-6;
    case 'mM':
      return safeConc * 1e-3;
    case 'ug/mL':
      // µg/mL = mg/L = (mg/L * 1e-3 g/mg) / MW(g/mol)
      return (safeConc * 1e-3) / safeMw;
    case 'mg/mL':
      // mg/mL = g/L / MW(g/mol)
      return safeConc / safeMw;
  }
}

const ATOMIC_WEIGHTS: Record<string, number> = {
  H: 1.008,
  B: 10.81,
  C: 12.011,
  N: 14.007,
  O: 15.999,
  F: 18.998,
  Na: 22.99,
  Mg: 24.305,
  Si: 28.085,
  P: 30.974,
  S: 32.06,
  Cl: 35.45,
  K: 39.098,
  Ca: 40.078,
  Se: 78.971,
  Br: 79.904,
  I: 126.904,
};

const ORGANIC_VALENCES: Record<string, number[]> = {
  B: [3],
  C: [4],
  N: [3],
  O: [2],
  P: [3, 5],
  S: [2, 4, 6],
  F: [1],
  Cl: [1],
  Br: [1],
  I: [1],
};

function implicitHydrogens(symbol: string, bondSum: number, aromatic = false): number {
  if (aromatic && (symbol === 'S' || symbol === 'O' || symbol === 'N')) {
    return 0;
  }
  const valences = ORGANIC_VALENCES[symbol];
  if (!valences) return 0;
  // Round aromatic half-orders up carefully: e.g. aromatic C with 2 ring bonds (3.0) -> 1 H; 3 bonds (4.0/4.5) -> 0 H
  const effBonds = Math.ceil(bondSum - 1e-6);
  for (const v of valences) {
    if (v >= effBonds) return v - effBonds;
  }
  return 0;
}

/**
 * Offline client-side SMILES parser that computes molecular weight (g/mol) and Hill-order formula
 * so truly novel molecules (not present in PubChem) still run without dead ends.
 */
export function estimateMwFromSmiles(rawSmiles: string): {
  ok: boolean;
  mw: number;
  formula: string;
  heavyAtoms: number;
} {
  const s = rawSmiles.trim();
  if (!s) return { ok: false, mw: 0, formula: '', heavyAtoms: 0 };

  interface AtomNode {
    symbol: string;
    aromatic: boolean;
    explicitH: number | null;
    bondSum: number;
  }

  const atoms: AtomNode[] = [];
  const stack: number[] = [];
  const rings = new Map<string, { atomIdx: number; bondOrder: number | null }>();
  let prevIdx: number | null = null;
  let pendingOrder: number | null = null;

  const connect = (aIdx: number, bIdx: number, order: number | null) => {
    const a = atoms[aIdx];
    const b = atoms[bIdx];
    const eff = order !== null ? order : a.aromatic && b.aromatic ? 1.5 : 1;
    a.bondSum += eff;
    b.bondSum += eff;
  };

  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (ch === ' ' || ch === '\t' || ch === '\n') break;
    if (ch === '.') {
      prevIdx = null;
      pendingOrder = null;
      i++;
      continue;
    }
    if (ch === '(') {
      if (prevIdx !== null) stack.push(prevIdx);
      pendingOrder = null;
      i++;
      continue;
    }
    if (ch === ')') {
      if (stack.length > 0) prevIdx = stack.pop()!;
      pendingOrder = null;
      i++;
      continue;
    }
    if (ch === '-' || ch === '/' || ch === '\\') {
      pendingOrder = 1;
      i++;
      continue;
    }
    if (ch === '=') {
      pendingOrder = 2;
      i++;
      continue;
    }
    if (ch === '#') {
      pendingOrder = 3;
      i++;
      continue;
    }
    if (ch === ':') {
      pendingOrder = 1.5;
      i++;
      continue;
    }
    if (ch === '%' || (ch >= '0' && ch <= '9')) {
      let ringId = ch;
      if (ch === '%' && i + 2 < s.length) {
        ringId = s.slice(i, i + 3);
        i += 3;
      } else {
        i++;
      }
      if (prevIdx !== null) {
        const open = rings.get(ringId);
        if (open) {
          connect(open.atomIdx, prevIdx, pendingOrder ?? open.bondOrder);
          rings.delete(ringId);
        } else {
          rings.set(ringId, { atomIdx: prevIdx, bondOrder: pendingOrder });
        }
      }
      pendingOrder = null;
      continue;
    }

    let node: AtomNode | null = null;
    if (ch === '[') {
      const close = s.indexOf(']', i + 1);
      if (close === -1) return { ok: false, mw: 0, formula: '', heavyAtoms: 0 };
      const inner = s.slice(i + 1, close);
      const m = inner.match(/^\d*([A-Z][a-z]?|[cnospb])(?:@{1,2})?(?:H(\d*))?/);
      if (!m) {
        i = close + 1;
        continue;
      }
      const rawSym = m[1];
      const aromatic = rawSym === rawSym.toLowerCase();
      const sym = aromatic ? rawSym[0].toUpperCase() + rawSym.slice(1) : rawSym;
      if (!(sym in ATOMIC_WEIGHTS)) {
        return { ok: false, mw: 0, formula: '', heavyAtoms: 0 };
      }
      const explicitH = inner.includes('H') ? (m[2] ? Number(m[2]) : 1) : 0;
      node = { symbol: sym, aromatic, explicitH, bondSum: 0 };
      i = close + 1;
    } else {
      const two = s.slice(i, i + 2);
      if (two === 'Cl' || two === 'Br') {
        node = { symbol: two, aromatic: false, explicitH: null, bondSum: 0 };
        i += 2;
      } else if ('BCNOPSFI'.includes(ch)) {
        node = { symbol: ch, aromatic: false, explicitH: null, bondSum: 0 };
        i += 1;
      } else if ('bcnops'.includes(ch)) {
        node = { symbol: ch.toUpperCase(), aromatic: true, explicitH: null, bondSum: 0 };
        i += 1;
      } else {
        return { ok: false, mw: 0, formula: '', heavyAtoms: 0 };
      }
    }

    if (node) {
      const idx = atoms.length;
      atoms.push(node);
      if (prevIdx !== null) connect(prevIdx, idx, pendingOrder);
      prevIdx = idx;
      pendingOrder = null;
    }
  }

  if (atoms.length === 0) return { ok: false, mw: 0, formula: '', heavyAtoms: 0 };

  const counts: Record<string, number> = {};
  let mw = 0;
  let totalH = 0;
  for (const a of atoms) {
    counts[a.symbol] = (counts[a.symbol] || 0) + 1;
    mw += ATOMIC_WEIGHTS[a.symbol] || 0;
    const h = a.explicitH !== null ? a.explicitH : implicitHydrogens(a.symbol, a.bondSum, a.aromatic);
    totalH += h;
  }
  if (totalH > 0) {
    counts.H = (counts.H || 0) + totalH;
    mw += totalH * ATOMIC_WEIGHTS.H;
  }

  // Hill-order molecular formula: C, H, then alphabetical
  const keys = Object.keys(counts).filter((k) => k !== 'C' && k !== 'H').sort();
  const ordered = [
    ...(counts.C ? ['C'] : []),
    ...(counts.H ? ['H'] : []),
    ...keys,
  ];
  const formula = ordered.map((k) => `${k}${counts[k] > 1 ? counts[k] : ''}`).join('');

  return {
    ok: true,
    mw: Number(mw.toFixed(2)),
    formula,
    heavyAtoms: atoms.length,
  };
}

function estimateChromophoreFromSmiles(smiles: string): {
  lambdaMaxNm: number;
  secondaryNm: number[];
  epsilon: number;
  summary: string;
  hasAcidicOh: boolean;
  hasBasicN: boolean;
} {
  const s = smiles.trim();
  const aromLower = (s.match(/[cnos]/g) || []).length;
  const ringDigits = new Set((s.match(/\d/g) || [])).size;
  const hasNitro = /\[N\+\]\(=O\)\[O-\]|N\(=O\)=O/.test(s);
  const hasAzo = /N=N/.test(s);
  const hasCarbonyl = /=O/.test(s);
  const hasAlkene = /C=C|\/C=C\\|\/C=C\//.test(s);
  const conjTokens = (s.match(/C=C|C=O|C#C|C#N/g) || []).length;
  const hasPhenolicOh = /c\d*[^)]*O|Oc\d/i.test(s) || (aromLower >= 5 && s.includes('O'));
  const hasBasicN = /N(?!\()|\(N\)|n/.test(s) && !hasNitro;
  const hasHalogen = /Cl|Br|I/.test(s);
  const hasQuinone = /O=C1.*C=O|c1.*=O.*=O/i.test(s);

  let lambdaMax = 205;
  let epsilon = 2800;
  const secondary: number[] = [];
  const parts: string[] = [];

  if (aromLower >= 6) {
    const estRings = Math.max(1, Math.min(4, Math.floor(aromLower / 5)));
    if (estRings === 1) {
      lambdaMax = 254;
      epsilon = 10500;
      secondary.push(210);
      parts.push('1 aromatic ring (π→π*)');
    } else if (estRings === 2) {
      lambdaMax = 285;
      epsilon = 16500;
      secondary.push(228);
      parts.push('~2 aromatic/fused rings');
    } else if (estRings === 3) {
      lambdaMax = 355;
      epsilon = 24000;
      secondary.push(252);
      parts.push('~3 aromatic/extended rings');
    } else {
      lambdaMax = 415;
      epsilon = 36000;
      secondary.push(265);
      parts.push('polyaromatic/highly conjugated scaffold');
    }
  } else if (hasAlkene || hasCarbonyl) {
    lambdaMax = 212 + Math.min(180, conjTokens * 28);
    epsilon = 6000 + Math.min(28000, conjTokens * 4200);
    parts.push(`${conjTokens || 1} conjugated unsaturation unit(s)`);
  } else {
    parts.push('Weak/isolated σ or n→π* chromophore');
  }

  // Auxochrome & substituent increments (Woodward–Fieser style heuristic)
  if (hasCarbonyl && aromLower >= 5) {
    lambdaMax += 18;
    epsilon += 3500;
    parts.push('aryl carbonyl');
  }
  if (hasAlkene && aromLower >= 5) {
    lambdaMax += 38;
    epsilon += 11000;
    parts.push('stilbene/enone extension');
  }
  if (hasPhenolicOh && aromLower >= 5) {
    lambdaMax += 12;
    epsilon += 2200;
    parts.push('phenolic -OH auxochrome');
  }
  if (hasNitro) {
    lambdaMax += 55;
    epsilon += 8000;
    parts.push('-NO₂ bathochromic shift');
  }
  if (hasAzo) {
    lambdaMax = Math.max(lambdaMax + 80, 410);
    epsilon = Math.max(epsilon, 22000);
    parts.push('azo (-N=N-) chromophore');
  }
  if (hasQuinone) {
    lambdaMax = Math.max(lambdaMax, 420);
    epsilon = Math.max(epsilon, 12000);
    parts.push('quinone core');
  }
  if (hasHalogen) {
    lambdaMax += 6;
    epsilon += 800;
  }
  if (ringDigits >= 3 && aromLower >= 10) {
    lambdaMax += 14;
  }

  return {
    lambdaMaxNm: Math.round(clamp(lambdaMax, 200, 680)),
    secondaryNm: secondary,
    epsilon: Math.round(clamp(epsilon, 500, 120000)),
    summary: parts.join(' + '),
    hasAcidicOh: hasPhenolicOh,
    hasBasicN,
  };
}

/**
 * Section 1: Predictive / Triage UV-Vis Estimator (always tagged ESTIMATED / SIMULATED).
 */
export function runPredictiveUvVis(input: UvVisPredictiveInput): UvVisPredictiveResult {
  const solvent = getSolventSpec(input.solventId);
  const nameKey = input.sampleName.trim().toLowerCase();
  const smilesKey = input.canonicalSmiles.trim();
  const pathCm = Math.max(0.01, Number.isFinite(input.pathlengthCm) ? input.pathlengthCm : 1.0);
  const mw = Math.max(1, Number.isFinite(input.mw) ? input.mw : 250);
  const ph = clamp(Number.isFinite(input.ph) ? input.ph : 7.0, 0, 14);

  const ref = REFERENCE_LIBRARY.find(
    (entry) =>
      entry.smilesMatch.some((m) => m.toLowerCase() === nameKey) ||
      (smilesKey.length > 4 && entry.smilesMatch.some((m) => m.toLowerCase() === smilesKey.toLowerCase()))
  );

  let method: UvVisPredictiveResult['method'] = 'CHROMOPHORE_HEURISTIC';
  let baseLambda = 240;
  let secondaryPeaks: number[] = [];
  let baseEps = 10000;
  let summary = '';
  let acidic = false;
  let basic = false;

  if (ref) {
    method = 'REFERENCE_LOOKUP';
    baseLambda = ref.lambdaMaxNm;
    secondaryPeaks = [...ref.secondaryNm];
    baseEps = ref.epsilon;
    summary = `Matched reference UV-Vis chromophore (${ref.label}, ${ref.baseSolvent} baseline).`;
    acidic = Boolean(ref.ionizableAcid);
    basic = Boolean(ref.ionizableBase);
  } else {
    const est = estimateChromophoreFromSmiles(smilesKey || input.sampleName);
    baseLambda = est.lambdaMaxNm;
    secondaryPeaks = est.secondaryNm;
    baseEps = est.epsilon;
    summary = `Woodward–Fieser / chromophore SMILES heuristic: ${est.summary}.`;
    acidic = est.hasAcidicOh;
    basic = est.hasBasicN;
  }

  // Solvent solvatochromic shift
  const solventShift = ref
    ? solvent.shiftNm - getSolventSpec(ref.baseSolvent).shiftNm
    : solvent.shiftNm;

  // pH shift heuristic for ionizable phenolics / amines
  let phShiftNm = 0;
  if (acidic && ph >= 9.0) {
    phShiftNm += 18;
  } else if (acidic && ph >= 7.5 && ref?.key === 'curcumin') {
    phShiftNm += 12;
  }
  if (basic && ph <= 4.0) {
    phShiftNm -= 6;
  }

  const estimatedLambdaMaxNm = Math.round(clamp(baseLambda + solventShift + phShiftNm, 195, 700));
  const shiftedSecondaries = secondaryPeaks
    .map((nm) => Math.round(clamp(nm + solventShift * 0.5, 195, 680)))
    .filter((nm) => Math.abs(nm - estimatedLambdaMaxNm) >= 18);

  const estimatedEpsilon = Math.round(clamp(baseEps * (phShiftNm > 0 ? 1.06 : 1.0), 300, 150000));
  const estimatedA1Pct1Cm = Number(((estimatedEpsilon * 10) / mw).toFixed(1));
  const molarConcM = convertConcToMolar(input.concentration, input.concUnit, mw);
  const estimatedAbsorbance = Number((estimatedEpsilon * pathCm * molarConcM).toFixed(4));

  const solventCutoffRisk = estimatedLambdaMaxNm < solvent.uvCutoffNm + 12;

  let beerLambertWindow: UvVisPredictiveResult['beerLambertWindow'] = 'OPTIMAL';
  let windowNote = 'Ideal linear Beer–Lambert range (0.20–0.80 AU) for minimal photometric error.';
  if (estimatedAbsorbance < 0.1) {
    beerLambertWindow = 'LOW_SIGNAL';
    windowNote = 'Estimated A < 0.10 AU — increase sample concentration or use a longer-pathlength cuvette.';
  } else if (estimatedAbsorbance < 0.2) {
    beerLambertWindow = 'ACCEPTABLE';
    windowNote = 'Usable signal (0.10–0.20 AU), though slightly higher concentration improves precision.';
  } else if (estimatedAbsorbance <= 0.8) {
    beerLambertWindow = 'OPTIMAL';
    windowNote = 'Optimal Beer–Lambert operating window (0.20–0.80 AU). Lowest relative photometric error.';
  } else if (estimatedAbsorbance <= 1.5) {
    beerLambertWindow = 'ACCEPTABLE';
    windowNote = 'Elevated absorbance (0.80–1.50 AU) — consider 2× dilution if linearity begins to curve.';
  } else {
    beerLambertWindow = 'SATURATED';
    windowNote = 'Estimated A > 1.50 AU — outside linear Beer–Lambert zone (stray light / detector saturation). Dilute sample before measuring.';
  }

  const warnings: string[] = [
    'ESTIMATED / SIMULATED triage only — never use these values to replace a wet-lab standard calibration curve.',
  ];
  if (solventCutoffRisk) {
    warnings.push(
      `Solvent UV cutoff warning: ${solvent.label} cuts off near ${solvent.uvCutoffNm} nm, which is too close to estimated λmax (${estimatedLambdaMaxNm} nm). Consider ACN or water.`
    );
  }
  if (phShiftNm > 0) {
    warnings.push(
      `Alkaline pH (${ph.toFixed(1)}) may deprotonate phenolic/acidic groups, producing an estimated +${phShiftNm} nm bathochromic shift.`
    );
  }
  if (phShiftNm < 0) {
    warnings.push(
      `Acidic pH (${ph.toFixed(1)}) may protonate basic nitrogens, producing an estimated ${phShiftNm} nm hypsochromic shift.`
    );
  }
  if (beerLambertWindow === 'SATURATED') {
    const targetConc = (0.5 / Math.max(1e-9, estimatedEpsilon * pathCm));
    const suggestedDf = Math.max(2, Math.ceil(molarConcM / Math.max(1e-12, targetConc)));
    warnings.push(`Suggested pre-dilution: ~${suggestedDf}× to bring absorbance near ~0.50 AU.`);
  }

  // Generate Gaussian-broadened simulated spectrum (200–700 nm, step 5 nm)
  const peakAmp = Math.min(2.6, Math.max(0.05, estimatedAbsorbance));
  const sigmaMain = method === 'REFERENCE_LOOKUP' ? 24 : 28;
  const spectrum: Array<{ nm: number; absorbance: number }> = [];
  for (let nm = 200; nm <= 700; nm += 5) {
    let a = peakAmp * Math.exp(-0.5 * Math.pow((nm - estimatedLambdaMaxNm) / sigmaMain, 2));
    for (const sec of shiftedSecondaries) {
      a += peakAmp * 0.42 * Math.exp(-0.5 * Math.pow((nm - sec) / 18, 2));
    }
    // Solvent cutoff rise near uvCutoffNm
    if (nm <= solvent.uvCutoffNm + 15) {
      const rise = Math.max(0, (solvent.uvCutoffNm + 15 - nm) / 15);
      a = Math.min(2.8, a + rise * rise * 1.1);
    }
    spectrum.push({ nm, absorbance: Number(a.toFixed(4)) });
  }

  return {
    tag: 'ESTIMATED / SIMULATED',
    method,
    matchedReference: ref?.label,
    chromophoreSummary: summary,
    estimatedLambdaMaxNm,
    secondaryPeaksNm: shiftedSecondaries,
    estimatedEpsilon,
    estimatedA1Pct1Cm,
    molarConcM,
    estimatedAbsorbance,
    beerLambertWindow,
    windowNote,
    solventCutoffNm: solvent.uvCutoffNm,
    solventCutoffRisk,
    phShiftNm,
    warnings,
    spectrum,
    confidenceNote:
      method === 'REFERENCE_LOOKUP'
        ? 'High-confidence literature anchor (±5–10 nm); still verify on your spectrophotometer in the exact buffer.'
        : 'Heuristic SMILES estimate (±15–35 nm, ±30–50% ε). Run a full wavelength scan before selecting assay λmax.',
  };
}

/**
 * Section 2: Wet-Lab Beer–Lambert Calibration Engine (always tagged CALIBRATED).
 */
export function runWetLabCalibration(input: UvVisCalibrationInput): UvVisCalibrationResult {
  const pathCm = Math.max(0.01, Number.isFinite(input.pathlengthCm) ? input.pathlengthCm : 1.0);
  const df = Math.max(0.001, Number.isFinite(input.dilutionFactor) ? input.dilutionFactor : 1.0);
  const mw = Math.max(1, Number.isFinite(input.mw) ? input.mw : 250);
  const blank = Number.isFinite(input.blankAbsorbance) ? input.blankAbsorbance : 0;
  const measA = Number.isFinite(input.measuredAbsorbance) ? input.measuredAbsorbance : 0;
  const netAbsorbance = Number((measA - blank).toFixed(5));

  const validStds = input.standards.filter(
    (s) => Number.isFinite(s.conc) && Number.isFinite(s.absorbance)
  );
  const n = validStds.length;
  const xs = validStds.map((s) => s.conc);
  const ys = validStds.map((s) => s.absorbance - blank);

  const meanX = n > 0 ? xs.reduce((a, b) => a + b, 0) / n : 0;
  const meanY = n > 0 ? ys.reduce((a, b) => a + b, 0) / n : 0;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }

  const slope = sxx > 1e-12 ? sxy / sxx : 0;
  const intercept = meanY - slope * meanX;

  let sse = 0;
  const preds = xs.map((x) => intercept + slope * x);
  for (let i = 0; i < n; i++) {
    const err = ys[i] - preds[i];
    sse += err * err;
  }
  const r2 = syy > 1e-12 ? clamp(1 - sse / syy, 0, 1) : 0;
  const adjR2 = n > 2 ? clamp(1 - ((1 - r2) * (n - 1)) / (n - 2), 0, 1) : r2;
  const seY = n > 2 ? Math.sqrt(sse / (n - 2)) : 0;
  const absSlope = Math.max(1e-12, Math.abs(slope));
  const lod = n > 2 && slope > 0 ? (3.3 * seY) / absSlope : 0;
  const loq = n > 2 && slope > 0 ? (10 * seY) / absSlope : 0;

  // Convert OLS slope (AU per concUnit) to A(1%, 1cm) and molar absorptivity ε
  // 1% w/v = 1 g/100 mL = 10 mg/mL = 10,000 µg/mL
  const factorTo1Pct = input.concUnit === 'ug/mL' ? 10000 : 10;
  const trueA1Pct1Cm = slope > 0 ? Number(((slope / pathCm) * factorTo1Pct).toFixed(2)) : 0;
  const trueEpsilon = slope > 0 ? Number(((trueA1Pct1Cm * mw) / 10).toFixed(1)) : 0;

  const rawConc = Math.abs(slope) > 1e-12 ? (netAbsorbance - intercept) / slope : 0;
  const dfAdjustedConc = rawConc * df;

  const minStd = n > 0 ? Math.min(...xs) : 0;
  const maxStd = n > 0 ? Math.max(...xs) : 0;
  const rangeTol = Math.max(1e-6, (maxStd - minStd) * 1e-6);
  const inCalibratedRange =
    n >= 2 && slope > 0 && rawConc >= minStd - rangeTol && rawConc <= maxStd + rangeTol;
  const rangeNote =
    n < 2
      ? 'Add at least 3 calibration points to verify range.'
      : slope <= 0
        ? 'Cannot validate sample range without a strictly positive calibration slope (m > 0).'
        : inCalibratedRange
          ? `Sample sits inside the calibrated range (${minStd}–${maxStd} ${input.concUnit}).`
          : rawConc < minStd - rangeTol
            ? `Extrapolated BELOW lowest standard (${minStd} ${input.concUnit}) — concentrate sample or extend curve.`
            : `Extrapolated ABOVE highest standard (${maxStd} ${input.concUnit}) — increase dilution factor (DF).`;

  const linearityStatus: UvVisCalibrationResult['linearityStatus'] =
    n < 3 || slope <= 0
      ? 'FAIL'
      : r2 >= 0.999
        ? 'PASS_ICH_Q2'
        : r2 >= 0.995
          ? 'ACCEPTABLE'
          : 'FAIL';

  const linearityNote =
    n < 3
      ? 'Insufficient calibration points (minimum 3 required; ICH Q2(R1) recommends ≥ 5).'
      : slope <= 0
        ? `Linearity gate FAILED: Beer–Lambert calibration requires a strictly positive slope (got m = ${slope.toFixed(6)}).`
        : linearityStatus === 'PASS_ICH_Q2'
          ? `Excellent ICH Q2(R1) linearity (R² = ${r2.toFixed(5)} ≥ 0.999).`
          : linearityStatus === 'ACCEPTABLE'
            ? `Acceptable screening linearity (R² = ${r2.toFixed(5)} ≥ 0.995); verify residuals before release testing.`
            : `Linearity gate FAILED (R² = ${r2.toFixed(5)} < 0.995). Inspect pipetting, blank stability, or saturation.`;

  // Externally studentized (leave-one-out) residual to prevent small-n outlier masking
  const residuals = validStds.map((s, i) => {
    const net = ys[i];
    const pred = preds[i];
    const res = net - pred;
    const h = n > 0 ? 1 / n + (sxx > 1e-12 ? Math.pow(xs[i] - meanX, 2) / sxx : 0) : 0;
    const oneMinusH = Math.max(1e-6, 1 - h);
    let z = 0;
    if (n > 3 && sse > 1e-18) {
      const sseExcl = Math.max(0, sse - (res * res) / oneMinusH);
      const sExcl = Math.sqrt(sseExcl / (n - 3));
      z = sExcl > 1e-12 ? res / (sExcl * Math.sqrt(oneMinusH)) : seY > 1e-12 ? res / (seY * Math.sqrt(oneMinusH)) : 0;
    } else if (seY > 1e-12) {
      z = res / (seY * Math.sqrt(oneMinusH));
    }
    z = clamp(z, -99, 99);
    return {
      id: s.id,
      conc: s.conc,
      rawAbs: s.absorbance,
      netAbs: Number(net.toFixed(5)),
      predicted: Number(pred.toFixed(5)),
      residual: Number(res.toFixed(5)),
      zResidual: Number(z.toFixed(2)),
    };
  });

  const warnings: string[] = [];
  if (n < 5) {
    warnings.push('ICH Q2(R1) recommends at least 5 concentration levels across 80–120% of the target assay.');
  }
  if (netAbsorbance > 1.5) {
    warnings.push('Net sample absorbance > 1.5 AU — risk of stray-light curvature. Dilute and re-measure.');
  }
  if (netAbsorbance < 0) {
    warnings.push('Net absorbance is negative (A < A_blank) — re-zero spectrophotometer with matched cuvette/solvent.');
  }
  if (slope <= 0 && n >= 2) {
    warnings.push('Non-positive calibration slope — verify concentration ordering and absorbance inputs.');
  }
  const outliers = residuals.filter((r) => Math.abs(r.zResidual) > 2.5);
  if (outliers.length > 0) {
    warnings.push(`Potential outlier standard(s) (|z| > 2.5): ${outliers.map((o) => o.id).join(', ')}.`);
  }

  return {
    tag: 'CALIBRATED',
    netAbsorbance,
    slope: Number(slope.toFixed(6)),
    intercept: Number(intercept.toFixed(6)),
    r2: Number(r2.toFixed(5)),
    adjR2: Number(adjR2.toFixed(5)),
    seY: Number(seY.toFixed(5)),
    lod: Number(lod.toFixed(4)),
    loq: Number(loq.toFixed(4)),
    trueEpsilon,
    trueA1Pct1Cm,
    rawConc: Number(rawConc.toFixed(4)),
    dfAdjustedConc: Number(dfAdjustedConc.toFixed(4)),
    inCalibratedRange,
    rangeNote,
    linearityStatus,
    linearityNote,
    residuals,
    warnings,
  };
}

export function createInitialModule9Assessment(ledger?: ExperimentLedger): Module9Assessment {
  const sampleName = ledger?.molecule_name?.trim() || 'Curcumin';
  const smiles =
    ledger?.m2?.smiles?.trim() ||
    'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O';
  const mw = ledger?.m5?.mw && ledger.m5.mw > 0 ? ledger.m5.mw : 368.38;

  const existingStds = (ledger?.m9 || [])
    .filter((p) => !p.isUnknown)
    .map((p, idx) => ({
      id: p.id || `STD-${idx + 1}`,
      conc: p.conc,
      absorbance: p.absorbance,
    }));

  const defaultStds =
    existingStds.length >= 3
      ? existingStds
      : [
          { id: 'STD-1', conc: 2, absorbance: 0.148 },
          { id: 'STD-2', conc: 4, absorbance: 0.294 },
          { id: 'STD-3', conc: 6, absorbance: 0.441 },
          { id: 'STD-4', conc: 8, absorbance: 0.588 },
          { id: 'STD-5', conc: 10, absorbance: 0.735 },
          { id: 'STD-6', conc: 12, absorbance: 0.879 },
        ];

  const firstUnknown = (ledger?.m9 || []).find((p) => p.isUnknown);

  return {
    version: 1,
    activeSection: 'predictive',
    predictive: {
      sampleName,
      canonicalSmiles: smiles,
      mw,
      solventId: 'methanol',
      ph: 7.0,
      concentration: 5.0,
      concUnit: 'ug/mL',
      pathlengthCm: 1.0,
    },
    calibration: {
      sampleLabel: firstUnknown?.label || `${sampleName} Sample`,
      measuredAbsorbance: firstUnknown?.absorbance ?? 0.515,
      blankAbsorbance: 0.002,
      pathlengthCm: 1.0,
      dilutionFactor: 10,
      mw,
      wavelengthNm: 425,
      concUnit: 'ug/mL',
      standards: defaultStds,
    },
    updatedAt: new Date().toISOString(),
  };
}
