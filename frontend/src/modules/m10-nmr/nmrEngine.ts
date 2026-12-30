import type { ExperimentLedger } from '../../types/experiment';
import type {
  Module10Assessment,
  NmrAssignedPeak,
  NmrMeasuredPeak,
  NmrNucleus,
  NmrPredictedPeak,
  NmrPredictiveInput,
  NmrPredictiveResult,
  NmrQnmrInput,
  NmrQnmrResult,
  NmrSolventSpec,
} from '../../types/module10';
import { estimateMwFromSmiles } from '../m09-uvvis/uvvisEngine';

/**
 * Deuterated solvent residual peaks based on Fulmer et al., Organometallics 2010, 29, 2176–2179.
 */
export const NMR_SOLVENTS: NmrSolventSpec[] = [
  {
    id: 'cdcl3',
    label: 'CDCl₃ (Chloroform-d)',
    formula: 'CDCl₃',
    residual1H: [{ ppm: 7.26, mult: 's', note: 'Residual CHCl₃' }],
    h2o1H: 1.56,
    residual13C: [{ ppm: 77.16, mult: 't', note: 'CDCl₃ triplet (1:1:1)' }],
    note: 'Standard for lipophilic APIs & natural products; watch 7.26 ppm overlap with aromatics.',
  },
  {
    id: 'dmso',
    label: 'DMSO-d₆ (Dimethyl sulfoxide-d₆)',
    formula: '(CD₃)₂SO',
    residual1H: [{ ppm: 2.50, mult: 'quin', note: 'Residual DMSO-d₅' }],
    h2o1H: 3.33,
    residual13C: [{ ppm: 39.52, mult: 'sept', note: 'DMSO-d₆ septet' }],
    note: 'Excellent for polar APIs & H-bond donors (sharpens OH/NH signals); hygroscopic (H₂O at 3.33 ppm).',
  },
  {
    id: 'cd3od',
    label: 'CD₃OD (Methanol-d₄)',
    formula: 'CD₃OD',
    residual1H: [{ ppm: 3.31, mult: 'quin', note: 'Residual CHD₂OD' }],
    h2o1H: 4.87,
    residual13C: [{ ppm: 49.00, mult: 'sept', note: 'CD₃OD septet' }],
    note: 'Great for phenolics/glycosides; exchangeable OH/NH protons disappear (H/D exchange).',
  },
  {
    id: 'd2o',
    label: 'D₂O (Deuterium oxide)',
    formula: 'D₂O',
    residual1H: [{ ppm: 4.79, mult: 's', note: 'Residual HOD' }],
    h2o1H: 4.79,
    residual13C: [],
    note: 'For salts, peptides & aqueous formulations; exchangeable NH/OH vanish; use TSP/DSS reference.',
  },
  {
    id: 'acetone',
    label: 'Acetone-d₆',
    formula: '(CD₃)₂CO',
    residual1H: [{ ppm: 2.05, mult: 'quin', note: 'Residual acetone-d₅' }],
    h2o1H: 2.84,
    residual13C: [
      { ppm: 29.84, mult: 'sept', note: 'Acetone-d₆ methyl' },
      { ppm: 206.26, mult: 's', note: 'Acetone-d₆ carbonyl' },
    ],
    note: 'Volatile, clear aromatic window; H₂O appears sharply around 2.84 ppm.',
  },
  {
    id: 'cd3cn',
    label: 'CD₃CN (Acetonitrile-d₃)',
    formula: 'CD₃CN',
    residual1H: [{ ppm: 1.94, mult: 'quin', note: 'Residual CHD₂CN' }],
    h2o1H: 2.13,
    residual13C: [
      { ppm: 1.32, mult: 'sept', note: 'CD₃CN methyl' },
      { ppm: 118.26, mult: 's', note: 'CD₃CN nitrile' },
    ],
    note: 'Clean polar aprotic option for monitoring water & exchangeable protons.',
  },
];

const TRACE_SOLVENTS_1H: Array<{ name: string; ppm: number; tol: number }> = [
  { name: 'Silicone grease (PDMS)', ppm: 0.07, tol: 0.04 },
  { name: 'Hydrocarbon grease (CH₂)', ppm: 1.26, tol: 0.04 },
  { name: 'Hydrocarbon grease (CH₃)', ppm: 0.86, tol: 0.04 },
  { name: 'Ethyl acetate (CH₃CO)', ppm: 2.05, tol: 0.04 },
  { name: 'Acetone (trace)', ppm: 2.17, tol: 0.04 },
  { name: 'Dichloromethane (DCM)', ppm: 5.30, tol: 0.04 },
  { name: 'Ethanol (CH₂)', ppm: 3.72, tol: 0.05 },
  { name: 'Methanol (CH₃)', ppm: 3.49, tol: 0.04 },
];

interface RefNmrEntry {
  key: string;
  label: string;
  matches: string[];
  peaks1H: NmrPredictedPeak[];
  peaks13C: NmrPredictedPeak[];
}

const REFERENCE_NMR: RefNmrEntry[] = [
  {
    key: 'curcumin',
    label: 'Curcumin',
    matches: ['curcumin', 'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O'],
    peaks1H: [
      { nucleus: '1H', deltaPpm: 16.05, relIntensity: 1, multiplicity: 's (br)', protonCount: 1, assignment: 'Enolic -OH (H-bonded)', region: 'Chelated OH' },
      { nucleus: '1H', deltaPpm: 9.65, relIntensity: 2, multiplicity: 's (br)', protonCount: 2, assignment: 'Phenolic -OH (×2)', region: 'Phenolic OH' },
      { nucleus: '1H', deltaPpm: 7.55, relIntensity: 2, multiplicity: 'd (J≈15.8 Hz)', protonCount: 2, assignment: 'trans-Alkene β-CH', region: 'Vinylic' },
      { nucleus: '1H', deltaPpm: 7.32, relIntensity: 2, multiplicity: 'd', protonCount: 2, assignment: 'Ar-H (ortho to OMe)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 7.15, relIntensity: 2, multiplicity: 'dd', protonCount: 2, assignment: 'Ar-H (ortho to OH)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.82, relIntensity: 2, multiplicity: 'd', protonCount: 2, assignment: 'Ar-H (meta to OMe)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.76, relIntensity: 2, multiplicity: 'd (J≈15.8 Hz)', protonCount: 2, assignment: 'trans-Alkene α-CH', region: 'Vinylic' },
      { nucleus: '1H', deltaPpm: 6.06, relIntensity: 1, multiplicity: 's', protonCount: 1, assignment: 'Enol =CH- (central)', region: 'Vinylic' },
      { nucleus: '1H', deltaPpm: 3.84, relIntensity: 6, multiplicity: 's', protonCount: 6, assignment: '-OCH₃ methoxy (×2)', region: 'Methoxy' },
    ],
    peaks13C: [
      { nucleus: '13C', deltaPpm: 183.2, relIntensity: 2, multiplicity: 's', assignment: 'C=O / enol carbonyl', region: 'Carbonyl' },
      { nucleus: '13C', deltaPpm: 149.4, relIntensity: 2, multiplicity: 's', assignment: 'Ar C-OH', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 148.0, relIntensity: 2, multiplicity: 's', assignment: 'Ar C-OMe', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 140.7, relIntensity: 2, multiplicity: 'd', assignment: 'Alkene β-CH', region: 'Olefinic' },
      { nucleus: '13C', deltaPpm: 126.4, relIntensity: 2, multiplicity: 's', assignment: 'Ar C-1', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 123.1, relIntensity: 2, multiplicity: 'd', assignment: 'Ar C-6', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 121.1, relIntensity: 2, multiplicity: 'd', assignment: 'Alkene α-CH', region: 'Olefinic' },
      { nucleus: '13C', deltaPpm: 115.7, relIntensity: 2, multiplicity: 'd', assignment: 'Ar C-5', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 111.3, relIntensity: 2, multiplicity: 'd', assignment: 'Ar C-2', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 100.9, relIntensity: 1, multiplicity: 'd', assignment: 'Central =CH- (enol)', region: 'Enol' },
      { nucleus: '13C', deltaPpm: 55.7, relIntensity: 2, multiplicity: 'q', assignment: '-OCH₃ methoxy', region: 'Aliphatic O' },
    ],
  },
  {
    key: 'aspirin',
    label: 'Aspirin (Acetylsalicylic Acid)',
    matches: ['aspirin', 'CC(=O)Oc1ccccc1C(=O)O'],
    peaks1H: [
      { nucleus: '1H', deltaPpm: 11.4, relIntensity: 1, multiplicity: 's (br)', protonCount: 1, assignment: '-COOH', region: 'Carboxylic acid' },
      { nucleus: '1H', deltaPpm: 8.12, relIntensity: 1, multiplicity: 'dd', protonCount: 1, assignment: 'Ar-H (C-6)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 7.62, relIntensity: 1, multiplicity: 'td', protonCount: 1, assignment: 'Ar-H (C-4)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 7.36, relIntensity: 1, multiplicity: 'td', protonCount: 1, assignment: 'Ar-H (C-5)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 7.14, relIntensity: 1, multiplicity: 'dd', protonCount: 1, assignment: 'Ar-H (C-3)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 2.35, relIntensity: 3, multiplicity: 's', protonCount: 3, assignment: '-OCOCH₃ acetyl', region: 'Acetyl CH₃' },
    ],
    peaks13C: [
      { nucleus: '13C', deltaPpm: 170.2, relIntensity: 1, multiplicity: 's', assignment: '-COOH', region: 'Carbonyl' },
      { nucleus: '13C', deltaPpm: 169.5, relIntensity: 1, multiplicity: 's', assignment: 'Ester C=O', region: 'Carbonyl' },
      { nucleus: '13C', deltaPpm: 151.1, relIntensity: 1, multiplicity: 's', assignment: 'Ar C-2 (OAc)', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 134.8, relIntensity: 1, multiplicity: 'd', assignment: 'Ar C-4', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 132.4, relIntensity: 1, multiplicity: 'd', assignment: 'Ar C-6', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 126.2, relIntensity: 1, multiplicity: 'd', assignment: 'Ar C-5', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 124.0, relIntensity: 1, multiplicity: 'd', assignment: 'Ar C-3', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 122.4, relIntensity: 1, multiplicity: 's', assignment: 'Ar C-1', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 21.0, relIntensity: 1, multiplicity: 'q', assignment: 'Acetyl CH₃', region: 'Aliphatic' },
    ],
  },
  {
    key: 'caffeine',
    label: 'Caffeine',
    matches: ['caffeine', 'Cn1cnc2c1c(=O)n(C)c(=O)n2C'],
    peaks1H: [
      { nucleus: '1H', deltaPpm: 7.51, relIntensity: 1, multiplicity: 's', protonCount: 1, assignment: 'Imidazole H-8', region: 'Heteroaromatic' },
      { nucleus: '1H', deltaPpm: 3.99, relIntensity: 3, multiplicity: 's', protonCount: 3, assignment: 'N7-CH₃', region: 'N-Methyl' },
      { nucleus: '1H', deltaPpm: 3.58, relIntensity: 3, multiplicity: 's', protonCount: 3, assignment: 'N3-CH₃', region: 'N-Methyl' },
      { nucleus: '1H', deltaPpm: 3.40, relIntensity: 3, multiplicity: 's', protonCount: 3, assignment: 'N1-CH₃', region: 'N-Methyl' },
    ],
    peaks13C: [
      { nucleus: '13C', deltaPpm: 155.4, relIntensity: 1, multiplicity: 's', assignment: 'C-6 (C=O)', region: 'Carbonyl' },
      { nucleus: '13C', deltaPpm: 151.7, relIntensity: 1, multiplicity: 's', assignment: 'C-2 (C=O)', region: 'Carbonyl' },
      { nucleus: '13C', deltaPpm: 148.7, relIntensity: 1, multiplicity: 's', assignment: 'C-4', region: 'Heteroaromatic' },
      { nucleus: '13C', deltaPpm: 141.4, relIntensity: 1, multiplicity: 'd', assignment: 'C-8 (CH)', region: 'Heteroaromatic' },
      { nucleus: '13C', deltaPpm: 107.6, relIntensity: 1, multiplicity: 's', assignment: 'C-5', region: 'Heteroaromatic' },
      { nucleus: '13C', deltaPpm: 33.6, relIntensity: 1, multiplicity: 'q', assignment: 'N7-CH₃', region: 'N-Methyl' },
      { nucleus: '13C', deltaPpm: 29.8, relIntensity: 1, multiplicity: 'q', assignment: 'N3-CH₃', region: 'N-Methyl' },
      { nucleus: '13C', deltaPpm: 27.9, relIntensity: 1, multiplicity: 'q', assignment: 'N1-CH₃', region: 'N-Methyl' },
    ],
  },
  {
    key: 'paracetamol',
    label: 'Paracetamol / Acetaminophen',
    matches: ['paracetamol', 'acetaminophen', 'CC(=O)Nc1ccc(O)cc1'],
    peaks1H: [
      { nucleus: '1H', deltaPpm: 9.65, relIntensity: 1, multiplicity: 's', protonCount: 1, assignment: 'Amide -NH-', region: 'Amide NH' },
      { nucleus: '1H', deltaPpm: 9.15, relIntensity: 1, multiplicity: 's', protonCount: 1, assignment: 'Phenolic -OH', region: 'Phenolic OH' },
      { nucleus: '1H', deltaPpm: 7.34, relIntensity: 2, multiplicity: 'd (J≈8.8 Hz)', protonCount: 2, assignment: 'Ar-H (ortho to NH)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.68, relIntensity: 2, multiplicity: 'd (J≈8.8 Hz)', protonCount: 2, assignment: 'Ar-H (ortho to OH)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 1.98, relIntensity: 3, multiplicity: 's', protonCount: 3, assignment: '-COCH₃', region: 'Acetyl CH₃' },
    ],
    peaks13C: [
      { nucleus: '13C', deltaPpm: 168.0, relIntensity: 1, multiplicity: 's', assignment: 'Amide C=O', region: 'Carbonyl' },
      { nucleus: '13C', deltaPpm: 153.5, relIntensity: 1, multiplicity: 's', assignment: 'Ar C-OH', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 131.5, relIntensity: 1, multiplicity: 's', assignment: 'Ar C-NH', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 121.2, relIntensity: 2, multiplicity: 'd', assignment: 'Ar C-2,6', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 115.4, relIntensity: 2, multiplicity: 'd', assignment: 'Ar C-3,5', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 24.1, relIntensity: 1, multiplicity: 'q', assignment: 'Acetyl CH₃', region: 'Aliphatic' },
    ],
  },
];

export function getNmrSolvent(id: string): NmrSolventSpec {
  return NMR_SOLVENTS.find((s) => s.id === id) ?? NMR_SOLVENTS[0];
}

function estimateNmrFromSmiles(smiles: string): { peaks1H: NmrPredictedPeak[]; peaks13C: NmrPredictedPeak[] } {
  const s = smiles.trim();
  const h: NmrPredictedPeak[] = [];
  const c: NmrPredictedPeak[] = [];

  const hasCooh = /C\(=O\)O(?!\w)/.test(s) || /C\(=O\)\[O-\]/.test(s);
  const hasAld = /C=O/.test(s) && /\[CH\]=O|^O=C/.test(s);
  const hasEster = /C\(=O\)OC|OC\(=O\)/.test(s);
  const hasAmide = /C\(=O\)N|NC\(=O\)/.test(s);
  const hasKetone = /C\(=O\)C/.test(s) && !hasCooh && !hasEster && !hasAmide;
  const hasArom = (s.match(/[cnos]/g) || []).length >= 5;
  const hasPhenolicOh = /c\d*[^)]*O|Oc\d/i.test(s);
  const hasAlkene = /C=C|\/C=C\//.test(s);
  const hasOme = /OC(?!\=)/.test(s);
  const hasNme = /NC(?!\=)|nC/.test(s);
  const hasNitrile = /C#N/.test(s);
  const hasAliph = /[C]/.test(s);

  if (hasCooh) {
    h.push({ nucleus: '1H', deltaPpm: 11.2, relIntensity: 1, multiplicity: 's (br)', protonCount: 1, assignment: '-COOH', region: 'Carboxylic acid' });
    c.push({ nucleus: '13C', deltaPpm: 173.5, relIntensity: 1, multiplicity: 's', assignment: '-COOH carbonyl', region: 'Carbonyl' });
  }
  if (hasAld) {
    h.push({ nucleus: '1H', deltaPpm: 9.85, relIntensity: 1, multiplicity: 's', protonCount: 1, assignment: '-CHO aldehyde', region: 'Aldehyde' });
    c.push({ nucleus: '13C', deltaPpm: 192.0, relIntensity: 1, multiplicity: 'd', assignment: '-CHO carbonyl', region: 'Carbonyl' });
  }
  if (hasPhenolicOh) {
    h.push({ nucleus: '1H', deltaPpm: 9.2, relIntensity: 1, multiplicity: 's (br)', protonCount: 1, assignment: 'Phenolic -OH', region: 'Phenolic OH' });
  }
  if (hasAmide) {
    h.push({ nucleus: '1H', deltaPpm: 8.1, relIntensity: 1, multiplicity: 's (br)', protonCount: 1, assignment: 'Amide -NH-', region: 'Amide NH' });
    c.push({ nucleus: '13C', deltaPpm: 168.5, relIntensity: 1, multiplicity: 's', assignment: 'Amide C=O', region: 'Carbonyl' });
  }
  if (hasEster) {
    c.push({ nucleus: '13C', deltaPpm: 170.0, relIntensity: 1, multiplicity: 's', assignment: 'Ester C=O', region: 'Carbonyl' });
  }
  if (hasKetone) {
    c.push({ nucleus: '13C', deltaPpm: 198.0, relIntensity: 1, multiplicity: 's', assignment: 'Ketone C=O', region: 'Carbonyl' });
  }
  if (hasNitrile) {
    c.push({ nucleus: '13C', deltaPpm: 118.0, relIntensity: 1, multiplicity: 's', assignment: '-C≡N nitrile', region: 'Nitrile' });
  }
  if (hasArom) {
    h.push({ nucleus: '1H', deltaPpm: 7.45, relIntensity: 2, multiplicity: 'm', protonCount: 2, assignment: 'Ar-H (deshielded)', region: 'Aromatic' });
    h.push({ nucleus: '1H', deltaPpm: 6.95, relIntensity: 2, multiplicity: 'm', protonCount: 2, assignment: 'Ar-H (shielded)', region: 'Aromatic' });
    c.push({ nucleus: '13C', deltaPpm: 145.0, relIntensity: 1, multiplicity: 's', assignment: 'Ar C-substituted', region: 'Aromatic' });
    c.push({ nucleus: '13C', deltaPpm: 128.5, relIntensity: 2, multiplicity: 'd', assignment: 'Ar CH', region: 'Aromatic' });
    c.push({ nucleus: '13C', deltaPpm: 116.0, relIntensity: 2, multiplicity: 'd', assignment: 'Ar CH (ortho-OR)', region: 'Aromatic' });
  }
  if (hasAlkene) {
    h.push({ nucleus: '1H', deltaPpm: 6.25, relIntensity: 2, multiplicity: 'd/dd', protonCount: 2, assignment: 'Olefinic =CH-', region: 'Vinylic' });
    c.push({ nucleus: '13C', deltaPpm: 132.0, relIntensity: 2, multiplicity: 'd', assignment: 'Olefinic =C-', region: 'Olefinic' });
  }
  if (hasOme) {
    h.push({ nucleus: '1H', deltaPpm: 3.78, relIntensity: 3, multiplicity: 's', protonCount: 3, assignment: '-OCH₃ / -OCH₂-', region: 'O-Aliphatic' });
    c.push({ nucleus: '13C', deltaPpm: 56.0, relIntensity: 1, multiplicity: 'q/t', assignment: 'C-O (methoxy/ether)', region: 'Aliphatic O' });
  }
  if (hasNme) {
    h.push({ nucleus: '1H', deltaPpm: 2.95, relIntensity: 3, multiplicity: 's', protonCount: 3, assignment: 'N-CH₃ / N-CH₂-', region: 'N-Aliphatic' });
    c.push({ nucleus: '13C', deltaPpm: 36.5, relIntensity: 1, multiplicity: 'q/t', assignment: 'C-N', region: 'Aliphatic N' });
  }
  if (hasAliph) {
    h.push({ nucleus: '1H', deltaPpm: 2.15, relIntensity: 2, multiplicity: 't/s', protonCount: 2, assignment: 'α-CH₂ / CH₃ (next to C=O/Ar)', region: 'Allylic/α-C=O' });
    h.push({ nucleus: '1H', deltaPpm: 1.32, relIntensity: 2, multiplicity: 'm', protonCount: 2, assignment: '-CH₂- aliphatic', region: 'Aliphatic' });
    h.push({ nucleus: '1H', deltaPpm: 0.90, relIntensity: 3, multiplicity: 't', protonCount: 3, assignment: '-CH₃ terminal', region: 'Aliphatic' });
    c.push({ nucleus: '13C', deltaPpm: 29.5, relIntensity: 2, multiplicity: 't', assignment: '-CH₂- aliphatic', region: 'Aliphatic' });
    c.push({ nucleus: '13C', deltaPpm: 14.5, relIntensity: 1, multiplicity: 'q', assignment: '-CH₃ terminal', region: 'Aliphatic' });
  }

  return { peaks1H: h, peaks13C: c };
}

export function runPredictiveNmr(input: NmrPredictiveInput): NmrPredictiveResult {
  const solvent = getNmrSolvent(input.solventId);
  const nameKey = input.sampleName.trim().toLowerCase();
  const smilesKey = input.canonicalSmiles.trim().toLowerCase();

  const ref = REFERENCE_NMR.find(
    (e) =>
      e.matches.some((m) => m.toLowerCase() === nameKey) ||
      (smilesKey.length > 4 && e.matches.some((m) => m.toLowerCase() === smilesKey))
  );

  let method: NmrPredictiveResult['method'] = 'SMILES_HEURISTIC';
  let peaks1H: NmrPredictedPeak[] = [];
  let peaks13C: NmrPredictedPeak[] = [];

  if (ref) {
    method = 'REFERENCE_ANCHOR';
    peaks1H = ref.peaks1H;
    peaks13C = ref.peaks13C;
  } else {
    const est = estimateNmrFromSmiles(input.canonicalSmiles || input.sampleName);
    peaks1H = est.peaks1H;
    peaks13C = est.peaks13C;
  }

  const parsed = estimateMwFromSmiles(input.canonicalSmiles);
  const totalH = peaks1H.reduce((s, p) => s + (p.protonCount ?? 0), 0);
  const totalC = peaks13C.length;

  const warnings: string[] = [
    'ESTIMATED / SIMULATED triage only — chemical shifts are heuristic estimates (±0.3–0.8 ppm ¹H; ±3–10 ppm ¹³C), never a replacement for experimental NMR or DFT calculations.',
  ];
  if (solvent.id === 'cd3od' || solvent.id === 'd2o') {
    warnings.push(`Protic deuterated solvent (${solvent.label}): exchangeable -OH, -NH, and -COOH protons typically broaden or disappear due to H/D exchange.`);
  }
  for (const r of solvent.residual1H) {
    const overlap = peaks1H.find((p) => Math.abs(p.deltaPpm - r.ppm) <= 0.2);
    if (overlap) {
      warnings.push(`Possible ¹H signal overlap: ${overlap.assignment} (${overlap.deltaPpm.toFixed(2)} ppm) lies near residual ${r.note} (${r.ppm} ppm).`);
    }
  }

  return {
    tag: 'ESTIMATED / SIMULATED',
    method,
    matchedReference: ref?.label,
    peaks1H: [...peaks1H].sort((a, b) => b.deltaPpm - a.deltaPpm),
    peaks13C: [...peaks13C].sort((a, b) => b.deltaPpm - a.deltaPpm),
    estimatedTotalH: totalH || (parsed.ok ? parsed.heavyAtoms : 0),
    estimatedTotalC: totalC,
    uncertaintyNote:
      method === 'REFERENCE_ANCHOR'
        ? `Literature anchor (${ref?.label}) — expect ±0.05–0.25 ppm solvent/concentration shifts.`
        : 'SMILES functional-group heuristic — expect ±0.3–0.8 ppm (¹H) and ±3–10 ppm (¹³C).',
    warnings,
  };
}

function classify1HRegion(ppm: number): { region: string; assignment: string } {
  if (ppm >= 10.5) return { region: 'Carboxylic acid / enol', assignment: '-COOH or H-bonded enol -OH' };
  if (ppm >= 9.0) return { region: 'Aldehyde / phenol', assignment: '-CHO or phenolic -OH' };
  if (ppm >= 6.5) return { region: 'Aromatic / heteroaromatic', assignment: 'Ar-H / heteroaryl-H' };
  if (ppm >= 4.5) return { region: 'Vinylic / anomeric', assignment: 'Alkene =CH- or O-CH-O' };
  if (ppm >= 3.2) return { region: 'O-Aliphatic / methoxy', assignment: '-OCH₃, -OCH₂-, CH-O' };
  if (ppm >= 2.1) return { region: 'α-Carbonyl / benzylic / N-Me', assignment: 'CH₃-C=O, Ar-CH₂, N-CH₃' };
  return { region: 'Aliphatic', assignment: '-CH₃ / -CH₂- / -CH- saturated' };
}

function classify13CRegion(ppm: number): { region: string; assignment: string } {
  if (ppm >= 190) return { region: 'Ketone / aldehyde', assignment: 'C=O (ketone/aldehyde)' };
  if (ppm >= 160) return { region: 'Acid / ester / amide', assignment: 'C=O (carboxylic/ester/amide)' };
  if (ppm >= 110) return { region: 'Aromatic / olefinic', assignment: 'sp² C=C / Ar-C' };
  if (ppm >= 95) return { region: 'Anomeric / enol / alkyne', assignment: 'O-C-O or enol =CH-' };
  if (ppm >= 50) return { region: 'C-O / C-N', assignment: 'Alkoxy / alcohol / amine C' };
  return { region: 'Aliphatic', assignment: 'sp³ CH₃ / CH₂ / CH' };
}

export function analyzeMeasuredPeaks(
  peaks: NmrMeasuredPeak[],
  solventId: string
): NmrAssignedPeak[] {
  const solvent = getNmrSolvent(solventId);
  return [...peaks]
    .sort((a, b) => b.deltaPpm - a.deltaPpm)
    .map((p) => {
      if (p.nucleus === '1H') {
        const resMatch = solvent.residual1H.find((r) => Math.abs(p.deltaPpm - r.ppm) <= 0.08);
        if (resMatch) {
          return {
            ...p,
            flag: 'SOLVENT' as const,
            probableAssignment: resMatch.note,
            region: 'Residual Solvent',
            note: `Exclude from analyte integration (${solvent.label}).`,
          };
        }
        if (Math.abs(p.deltaPpm - solvent.h2o1H) <= 0.08) {
          return {
            ...p,
            flag: 'WATER' as const,
            probableAssignment: `Trace H₂O / HOD in ${solvent.label}`,
            region: 'Water Peak',
            note: 'Moisture trace; common in hygroscopic solvents (DMSO-d₆, CD₃OD).',
          };
        }
        const trace = TRACE_SOLVENTS_1H.find((t) => Math.abs(p.deltaPpm - t.ppm) <= t.tol);
        if (trace) {
          const isGrease = trace.name.toLowerCase().includes('grease');
          return {
            ...p,
            flag: isGrease ? ('GREASE' as const) : ('TRACE_SOLVENT' as const),
            probableAssignment: trace.name,
            region: isGrease ? 'Impurity (Grease)' : 'Trace Solvent',
            note: 'Verify against blank solvent spectrum.',
          };
        }
        const cls = classify1HRegion(p.deltaPpm);
        return {
          ...p,
          flag: 'ANALYTE' as const,
          probableAssignment: cls.assignment,
          region: cls.region,
          note: p.jHz ? `J = ${p.jHz.toFixed(1)} Hz` : 'Candidate analyte signal',
        };
      } else {
        const res13 = solvent.residual13C.find((r) => Math.abs(p.deltaPpm - r.ppm) <= 1.5);
        if (res13) {
          return {
            ...p,
            flag: 'SOLVENT' as const,
            probableAssignment: res13.note,
            region: 'Residual Solvent',
            note: `${solvent.label} lock/reference multiplet.`,
          };
        }
        const cls = classify13CRegion(p.deltaPpm);
        return {
          ...p,
          flag: 'ANALYTE' as const,
          probableAssignment: cls.assignment,
          region: cls.region,
          note: 'Candidate ¹³C resonance',
        };
      }
    });
}

/**
 * USP <761> / IUPAC qNMR purity equation:
 * P_x = (I_x / I_s) * (N_s / N_x) * (M_x / M_s) * (m_s / m_x) * P_s
 */
export function calculateQnmr(inp: NmrQnmrInput): NmrQnmrResult {
  const warnings: string[] = [];
  if (
    inp.analyteIntegral <= 0 ||
    inp.analyteProtons <= 0 ||
    inp.analyteMw <= 0 ||
    inp.analyteMassMg <= 0 ||
    inp.stdIntegral <= 0 ||
    inp.stdProtons <= 0 ||
    inp.stdMw <= 0 ||
    inp.stdMassMg <= 0 ||
    inp.stdPurityPct <= 0
  ) {
    return {
      valid: false,
      purityPct: 0,
      mgAnalyteFound: 0,
      molarRatio: 0,
      status: 'INVALID_INPUT',
      interpretation: 'All qNMR integrals, proton counts, molecular weights, masses, and standard purity must be strictly > 0.',
      warnings: ['Enter strictly positive numbers for all qNMR fields.'],
    };
  }

  const molarRatio = (inp.analyteIntegral / inp.analyteProtons) / (inp.stdIntegral / inp.stdProtons);
  const purityPct =
    (inp.analyteIntegral / inp.stdIntegral) *
    (inp.stdProtons / inp.analyteProtons) *
    (inp.analyteMw / inp.stdMw) *
    (inp.stdMassMg / inp.analyteMassMg) *
    inp.stdPurityPct;
  const mgAnalyteFound = (purityPct / 100) * inp.analyteMassMg;

  let status: NmrQnmrResult['status'] = 'PASS_ASSAY';
  let interpretation = `Measured purity of ${inp.analyteLabel} is ${purityPct.toFixed(2)}% w/w (${mgAnalyteFound.toFixed(3)} mg active per ${inp.analyteMassMg.toFixed(3)} mg weighed sample).`;
  if (purityPct > 102) {
    status = 'HIGH_RECOVERY';
    warnings.push('Purity > 102%: suspect overlapping impurity/solvent under analyte peak, wrong proton count N_x, or insufficient relaxation delay (D1 ≥ 5×T₁).');
    interpretation += ' Apparent over-recovery suggests peak overlap or incomplete relaxation.';
  } else if (purityPct < 95) {
    status = 'LOW_PURITY';
    warnings.push('Purity < 95%: possible residual solvent, moisture, salt counter-ion, or degradation impurity.');
    interpretation += ' Below typical 95% API purity threshold — check residual solvent peaks.';
  }

  return {
    valid: true,
    purityPct: Number(purityPct.toFixed(2)),
    mgAnalyteFound: Number(mgAnalyteFound.toFixed(3)),
    molarRatio: Number(molarRatio.toFixed(4)),
    status,
    interpretation,
    warnings,
  };
}

export function parseNmrPeakListText(raw: string, nucleus: NmrNucleus): NmrMeasuredPeak[] {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: NmrMeasuredPeak[] = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(/[,\t; ]+/).filter(Boolean);
    const ppm = Number(parts[0]);
    if (!Number.isFinite(ppm)) continue;
    const integ = parts.length >= 2 && Number.isFinite(Number(parts[1])) ? Number(parts[1]) : 1;
    const jVal = parts.length >= 3 && Number.isFinite(Number(parts[2])) ? Number(parts[2]) : undefined;
    const mult = parts.length >= 4 ? parts[3] : undefined;
    out.push({
      id: `${nucleus}-${out.length + 1}`,
      nucleus,
      deltaPpm: ppm,
      integration: Math.max(0, integ),
      jHz: jVal,
      multiplicity: mult,
    });
  }
  return out;
}

export function createInitialModule10Assessment(ledger?: ExperimentLedger): Module10Assessment {
  const sampleName = ledger?.molecule_name?.trim() || 'Curcumin';
  const smiles =
    ledger?.m2?.smiles?.trim() ||
    'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O';
  const mw = ledger?.m5?.mw && ledger.m5.mw > 0 ? ledger.m5.mw : 368.38;

  return {
    version: 1,
    activeSection: 'predictive',
    predictive: {
      sampleName,
      canonicalSmiles: smiles,
      mw,
      molecularFormula: 'C21H20O6',
      solventId: 'dmso',
      nucleus: '1H',
      inputMode: 'name',
    },
    wetlabSolventId: 'dmso',
    wetlabNucleus: '1H',
    measuredPeaks: [
      { id: '1H-1', nucleus: '1H', deltaPpm: 9.66, integration: 1.98, multiplicity: 's' },
      { id: '1H-2', nucleus: '1H', deltaPpm: 7.55, integration: 2.01, jHz: 15.8, multiplicity: 'd' },
      { id: '1H-3', nucleus: '1H', deltaPpm: 7.32, integration: 2.00, multiplicity: 's' },
      { id: '1H-4', nucleus: '1H', deltaPpm: 6.82, integration: 2.02, jHz: 8.2, multiplicity: 'd' },
      { id: '1H-5', nucleus: '1H', deltaPpm: 6.06, integration: 0.99, multiplicity: 's' },
      { id: '1H-6', nucleus: '1H', deltaPpm: 3.84, integration: 6.05, multiplicity: 's' },
      { id: '1H-7', nucleus: '1H', deltaPpm: 3.33, integration: 1.40, multiplicity: 's' },
      { id: '1H-8', nucleus: '1H', deltaPpm: 2.50, integration: 0.35, multiplicity: 'quin' },
    ],
    qnmr: {
      enabled: true,
      analyteLabel: sampleName,
      analyteIntegral: 6.05,
      analyteProtons: 6,
      analyteMw: mw,
      analyteMassMg: 10.2,
      stdLabel: 'Maleic acid (IS)',
      stdIntegral: 2.00,
      stdProtons: 2,
      stdMw: 116.07,
      stdMassMg: 3.16,
      stdPurityPct: 99.8,
    },
    updatedAt: new Date().toISOString(),
  };
}
