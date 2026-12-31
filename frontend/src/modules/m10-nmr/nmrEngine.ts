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
  { name: 'Hydrocarbon grease (CH₃)', ppm: 0.86, tol: 0.04 },
  { name: 'n-Hexane (CH₃ / CH₂)', ppm: 0.88, tol: 0.04 },
  { name: 'Hydrocarbon grease (CH₂)', ppm: 1.26, tol: 0.04 },
  { name: 'Diethyl ether (CH₃)', ppm: 1.21, tol: 0.04 },
  { name: 'THF (β-CH₂)', ppm: 1.85, tol: 0.04 },
  { name: 'Ethyl acetate (CH₃CO)', ppm: 2.05, tol: 0.04 },
  { name: 'Acetone (trace)', ppm: 2.17, tol: 0.04 },
  { name: 'Toluene (CH₃)', ppm: 2.36, tol: 0.04 },
  { name: 'DMSO (trace)', ppm: 2.62, tol: 0.04 },
  { name: 'DMF (N-CH₃)', ppm: 2.88, tol: 0.04 },
  { name: 'DMF (N-CH₃)', ppm: 2.96, tol: 0.04 },
  { name: 'Methanol (CH₃)', ppm: 3.49, tol: 0.04 },
  { name: 'Diethyl ether (CH₂)', ppm: 3.48, tol: 0.04 },
  { name: 'THF (α-CH₂)', ppm: 3.76, tol: 0.04 },
  { name: 'Ethanol (CH₂)', ppm: 3.72, tol: 0.05 },
  { name: 'Ethyl acetate (CH₂)', ppm: 4.12, tol: 0.04 },
  { name: 'Dichloromethane (DCM)', ppm: 5.30, tol: 0.04 },
  { name: 'Toluene (Ar-H)', ppm: 7.20, tol: 0.04 },
  { name: 'DMF (CHO)', ppm: 8.02, tol: 0.04 },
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
  {
    key: 'ibuprofen',
    label: 'Ibuprofen',
    matches: ['ibuprofen', 'CC(C)Cc1ccc(C(C)C(=O)O)cc1'],
    peaks1H: [
      { nucleus: '1H', deltaPpm: 12.2, relIntensity: 1, multiplicity: 's (br)', protonCount: 1, assignment: '-COOH carboxylic acid', region: 'Carboxylic acid' },
      { nucleus: '1H', deltaPpm: 7.21, relIntensity: 2, multiplicity: 'd (J≈8.0 Hz)', protonCount: 2, assignment: 'Ar-H (meta to iBu)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 7.09, relIntensity: 2, multiplicity: 'd (J≈8.0 Hz)', protonCount: 2, assignment: 'Ar-H (ortho to iBu)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 3.68, relIntensity: 1, multiplicity: 'q (J≈7.1 Hz)', protonCount: 1, assignment: 'α-CH (CH-COOH)', region: 'α-Carbonyl' },
      { nucleus: '1H', deltaPpm: 2.44, relIntensity: 2, multiplicity: 'd (J≈7.2 Hz)', protonCount: 2, assignment: 'Benzylic -CH₂-', region: 'Benzylic' },
      { nucleus: '1H', deltaPpm: 1.84, relIntensity: 1, multiplicity: 'm', protonCount: 1, assignment: 'iBu -CH(CH₃)₂', region: 'Aliphatic' },
      { nucleus: '1H', deltaPpm: 1.48, relIntensity: 3, multiplicity: 'd (J≈7.1 Hz)', protonCount: 3, assignment: 'α-CH₃', region: 'Aliphatic' },
      { nucleus: '1H', deltaPpm: 0.89, relIntensity: 6, multiplicity: 'd (J≈6.6 Hz)', protonCount: 6, assignment: 'iBu -CH(CH₃)₂', region: 'Aliphatic' },
    ],
    peaks13C: [
      { nucleus: '13C', deltaPpm: 175.6, relIntensity: 1, multiplicity: 's', assignment: '-COOH', region: 'Carbonyl' },
      { nucleus: '13C', deltaPpm: 140.5, relIntensity: 1, multiplicity: 's', assignment: 'Ar C-4 (iBu)', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 137.8, relIntensity: 1, multiplicity: 's', assignment: 'Ar C-1', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 129.3, relIntensity: 2, multiplicity: 'd', assignment: 'Ar CH', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 127.3, relIntensity: 2, multiplicity: 'd', assignment: 'Ar CH', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 45.0, relIntensity: 2, multiplicity: 'd/t', assignment: 'α-CH & benzylic CH₂', region: 'Aliphatic' },
      { nucleus: '13C', deltaPpm: 30.1, relIntensity: 1, multiplicity: 'd', assignment: 'iBu CH', region: 'Aliphatic' },
      { nucleus: '13C', deltaPpm: 22.3, relIntensity: 2, multiplicity: 'q', assignment: 'iBu (CH₃)₂', region: 'Aliphatic' },
      { nucleus: '13C', deltaPpm: 18.5, relIntensity: 1, multiplicity: 'q', assignment: 'α-CH₃', region: 'Aliphatic' },
    ],
  },
  {
    key: 'quercetin',
    label: 'Quercetin',
    matches: ['quercetin', 'O=c1c(O)c(-c2ccc(O)c(O)c2)oc2cc(O)cc(O)c12'],
    peaks1H: [
      { nucleus: '1H', deltaPpm: 12.49, relIntensity: 1, multiplicity: 's', protonCount: 1, assignment: '5-OH (chelated to C=O)', region: 'Chelated OH' },
      { nucleus: '1H', deltaPpm: 10.78, relIntensity: 1, multiplicity: 's (br)', protonCount: 1, assignment: '7-OH phenolic', region: 'Phenolic OH' },
      { nucleus: '1H', deltaPpm: 9.59, relIntensity: 1, multiplicity: 's (br)', protonCount: 1, assignment: '3-OH / 4\'-OH', region: 'Phenolic OH' },
      { nucleus: '1H', deltaPpm: 9.35, relIntensity: 1, multiplicity: 's (br)', protonCount: 1, assignment: '3\'-OH catechol', region: 'Phenolic OH' },
      { nucleus: '1H', deltaPpm: 7.67, relIntensity: 1, multiplicity: 'd (J≈2.2 Hz)', protonCount: 1, assignment: 'H-2\' (B-ring)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 7.53, relIntensity: 1, multiplicity: 'dd', protonCount: 1, assignment: 'H-6\' (B-ring)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.88, relIntensity: 1, multiplicity: 'd (J≈8.5 Hz)', protonCount: 1, assignment: 'H-5\' (B-ring)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.40, relIntensity: 1, multiplicity: 'd (J≈2.0 Hz)', protonCount: 1, assignment: 'H-8 (A-ring)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.18, relIntensity: 1, multiplicity: 'd (J≈2.0 Hz)', protonCount: 1, assignment: 'H-6 (A-ring)', region: 'Aromatic' },
    ],
    peaks13C: [
      { nucleus: '13C', deltaPpm: 175.8, relIntensity: 1, multiplicity: 's', assignment: 'C-4 carbonyl', region: 'Carbonyl' },
      { nucleus: '13C', deltaPpm: 163.9, relIntensity: 1, multiplicity: 's', assignment: 'C-7 (A-ring)', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 160.7, relIntensity: 1, multiplicity: 's', assignment: 'C-5 (A-ring)', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 156.1, relIntensity: 1, multiplicity: 's', assignment: 'C-9', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 147.7, relIntensity: 1, multiplicity: 's', assignment: 'C-4\'', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 146.8, relIntensity: 1, multiplicity: 's', assignment: 'C-2', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 145.0, relIntensity: 1, multiplicity: 's', assignment: 'C-3\'', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 135.7, relIntensity: 1, multiplicity: 's', assignment: 'C-3', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 121.9, relIntensity: 1, multiplicity: 's', assignment: 'C-1\'', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 115.6, relIntensity: 2, multiplicity: 'd', assignment: 'C-2\' / C-5\'', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 103.0, relIntensity: 1, multiplicity: 's', assignment: 'C-10', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 98.2, relIntensity: 1, multiplicity: 'd', assignment: 'C-6', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 93.3, relIntensity: 1, multiplicity: 'd', assignment: 'C-8', region: 'Aromatic' },
    ],
  },
  {
    key: 'resveratrol',
    label: 'Resveratrol',
    matches: ['resveratrol', 'Oc1ccc(/C=C/c2cc(O)cc(O)c2)cc1'],
    peaks1H: [
      { nucleus: '1H', deltaPpm: 9.52, relIntensity: 1, multiplicity: 's (br)', protonCount: 1, assignment: '4\'-OH phenolic', region: 'Phenolic OH' },
      { nucleus: '1H', deltaPpm: 9.18, relIntensity: 2, multiplicity: 's (br)', protonCount: 2, assignment: '3,5-OH phenolic (×2)', region: 'Phenolic OH' },
      { nucleus: '1H', deltaPpm: 7.38, relIntensity: 2, multiplicity: 'd (J≈8.5 Hz)', protonCount: 2, assignment: 'H-2\',6\' (B-ring)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.91, relIntensity: 1, multiplicity: 'd (J≈16.3 Hz)', protonCount: 1, assignment: 'trans-Alkene CH', region: 'Vinylic' },
      { nucleus: '1H', deltaPpm: 6.80, relIntensity: 1, multiplicity: 'd (J≈16.3 Hz)', protonCount: 1, assignment: 'trans-Alkene CH', region: 'Vinylic' },
      { nucleus: '1H', deltaPpm: 6.74, relIntensity: 2, multiplicity: 'd (J≈8.5 Hz)', protonCount: 2, assignment: 'H-3\',5\' (B-ring)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.37, relIntensity: 2, multiplicity: 'd (J≈2.1 Hz)', protonCount: 2, assignment: 'H-2,6 (A-ring)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.10, relIntensity: 1, multiplicity: 't (J≈2.1 Hz)', protonCount: 1, assignment: 'H-4 (A-ring)', region: 'Aromatic' },
    ],
    peaks13C: [
      { nucleus: '13C', deltaPpm: 158.6, relIntensity: 2, multiplicity: 's', assignment: 'C-3,5 (OH)', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 157.3, relIntensity: 1, multiplicity: 's', assignment: 'C-4\' (OH)', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 139.4, relIntensity: 1, multiplicity: 's', assignment: 'C-1', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 127.9, relIntensity: 3, multiplicity: 'd', assignment: 'C-2\',6\' & α-CH', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 125.7, relIntensity: 1, multiplicity: 'd', assignment: 'β-CH alkene', region: 'Olefinic' },
      { nucleus: '13C', deltaPpm: 115.6, relIntensity: 2, multiplicity: 'd', assignment: 'C-3\',5\'', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 104.4, relIntensity: 2, multiplicity: 'd', assignment: 'C-2,6', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 101.9, relIntensity: 1, multiplicity: 'd', assignment: 'C-4', region: 'Aromatic' },
    ],
  },
  {
    key: 'metformin',
    label: 'Metformin',
    matches: ['metformin', 'CN(C)C(=N)NC(=N)N'],
    peaks1H: [
      { nucleus: '1H', deltaPpm: 7.15, relIntensity: 4, multiplicity: 's (br)', protonCount: 4, assignment: 'Biguanide -NH/-NH₂', region: 'Amine / NH' },
      { nucleus: '1H', deltaPpm: 2.95, relIntensity: 6, multiplicity: 's', protonCount: 6, assignment: 'N(CH₃)₂ dimethyl', region: 'N-Methyl' },
    ],
    peaks13C: [
      { nucleus: '13C', deltaPpm: 159.4, relIntensity: 1, multiplicity: 's', assignment: 'C=NH guanidine', region: 'Guanidine' },
      { nucleus: '13C', deltaPpm: 158.3, relIntensity: 1, multiplicity: 's', assignment: 'C=NH guanidine', region: 'Guanidine' },
      { nucleus: '13C', deltaPpm: 37.8, relIntensity: 2, multiplicity: 'q', assignment: 'N(CH₃)₂', region: 'Aliphatic N' },
    ],
  },
  {
    key: 'diclofenac',
    label: 'Diclofenac',
    matches: ['diclofenac', 'O=C(O)Cc1ccccc1Nc1c(Cl)cccc1Cl'],
    peaks1H: [
      { nucleus: '1H', deltaPpm: 12.6, relIntensity: 1, multiplicity: 's (br)', protonCount: 1, assignment: '-COOH', region: 'Carboxylic acid' },
      { nucleus: '1H', deltaPpm: 7.51, relIntensity: 2, multiplicity: 'd (J≈8.1 Hz)', protonCount: 2, assignment: 'Ar-H (meta to Cl)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 7.18, relIntensity: 2, multiplicity: 'm', protonCount: 2, assignment: 'Ar-H (phenylacetic)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 7.05, relIntensity: 1, multiplicity: 't', protonCount: 1, assignment: 'Ar-H (para to N)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.84, relIntensity: 1, multiplicity: 't', protonCount: 1, assignment: 'Ar-H', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.26, relIntensity: 1, multiplicity: 'd', protonCount: 1, assignment: 'Ar-H (ortho to NH)', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 3.70, relIntensity: 2, multiplicity: 's', protonCount: 2, assignment: 'Ar-CH₂-COOH', region: 'Benzylic' },
    ],
    peaks13C: [
      { nucleus: '13C', deltaPpm: 173.4, relIntensity: 1, multiplicity: 's', assignment: '-COOH', region: 'Carbonyl' },
      { nucleus: '13C', deltaPpm: 142.8, relIntensity: 1, multiplicity: 's', assignment: 'Ar C-NH', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 137.4, relIntensity: 1, multiplicity: 's', assignment: 'Ar C-NH (Cl₂)', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 130.9, relIntensity: 2, multiplicity: 's', assignment: 'Ar C-Cl (×2)', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 129.1, relIntensity: 2, multiplicity: 'd', assignment: 'Ar CH', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 127.6, relIntensity: 2, multiplicity: 'd', assignment: 'Ar CH', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 116.2, relIntensity: 1, multiplicity: 'd', assignment: 'Ar CH (ortho-NH)', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 37.8, relIntensity: 1, multiplicity: 't', assignment: 'Ar-CH₂-COOH', region: 'Aliphatic' },
    ],
  },
  {
    key: 'berberine',
    label: 'Berberine',
    matches: ['berberine'],
    peaks1H: [
      { nucleus: '1H', deltaPpm: 9.90, relIntensity: 1, multiplicity: 's', protonCount: 1, assignment: 'H-8 (iminium)', region: 'Heteroaromatic' },
      { nucleus: '1H', deltaPpm: 8.95, relIntensity: 1, multiplicity: 's', protonCount: 1, assignment: 'H-13', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 8.20, relIntensity: 1, multiplicity: 'd (J≈9.1 Hz)', protonCount: 1, assignment: 'H-11', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 8.01, relIntensity: 1, multiplicity: 'd (J≈9.1 Hz)', protonCount: 1, assignment: 'H-12', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 7.80, relIntensity: 1, multiplicity: 's', protonCount: 1, assignment: 'H-1', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 7.09, relIntensity: 1, multiplicity: 's', protonCount: 1, assignment: 'H-4', region: 'Aromatic' },
      { nucleus: '1H', deltaPpm: 6.18, relIntensity: 2, multiplicity: 's', protonCount: 2, assignment: '-OCH₂O- methylenedioxy', region: 'O-CH₂-O' },
      { nucleus: '1H', deltaPpm: 4.94, relIntensity: 2, multiplicity: 't', protonCount: 2, assignment: 'H-6 (CH₂-N⁺)', region: 'N-Aliphatic' },
      { nucleus: '1H', deltaPpm: 4.09, relIntensity: 3, multiplicity: 's', protonCount: 3, assignment: '9-OCH₃', region: 'Methoxy' },
      { nucleus: '1H', deltaPpm: 4.07, relIntensity: 3, multiplicity: 's', protonCount: 3, assignment: '10-OCH₃', region: 'Methoxy' },
      { nucleus: '1H', deltaPpm: 3.21, relIntensity: 2, multiplicity: 't', protonCount: 2, assignment: 'H-5 (Ar-CH₂)', region: 'Benzylic' },
    ],
    peaks13C: [
      { nucleus: '13C', deltaPpm: 150.4, relIntensity: 1, multiplicity: 's', assignment: 'C-10 (OMe)', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 149.8, relIntensity: 1, multiplicity: 's', assignment: 'C-3', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 147.7, relIntensity: 1, multiplicity: 's', assignment: 'C-2', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 145.5, relIntensity: 1, multiplicity: 'd', assignment: 'C-8 (iminium)', region: 'Heteroaromatic' },
      { nucleus: '13C', deltaPpm: 143.6, relIntensity: 1, multiplicity: 's', assignment: 'C-9 (OMe)', region: 'Aromatic' },
      { nucleus: '13C', deltaPpm: 102.1, relIntensity: 1, multiplicity: 't', assignment: '-OCH₂O-', region: 'O-CH₂-O' },
      { nucleus: '13C', deltaPpm: 62.0, relIntensity: 1, multiplicity: 'q', assignment: '9-OCH₃', region: 'Aliphatic O' },
      { nucleus: '13C', deltaPpm: 57.1, relIntensity: 1, multiplicity: 'q', assignment: '10-OCH₃', region: 'Aliphatic O' },
      { nucleus: '13C', deltaPpm: 55.2, relIntensity: 1, multiplicity: 't', assignment: 'C-6 (N⁺-CH₂)', region: 'Aliphatic N' },
      { nucleus: '13C', deltaPpm: 26.4, relIntensity: 1, multiplicity: 't', assignment: 'C-5 (Ar-CH₂)', region: 'Aliphatic' },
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
        const TRACE_SOLVENTS_13C: Array<{ name: string; ppm: number; tol: number; isGrease?: boolean }> = [
          { name: 'Silicone grease (PDMS)', ppm: 1.0, tol: 0.4, isGrease: true },
          { name: 'Hydrocarbon grease (CH₂)', ppm: 29.7, tol: 0.4, isGrease: true },
          { name: 'Dichloromethane (DCM)', ppm: 53.5, tol: 0.6 },
          { name: 'Methanol (trace)', ppm: 50.4, tol: 0.5 },
          { name: 'Ethanol (CH₂)', ppm: 58.3, tol: 0.5 },
          { name: 'Ethanol (CH₃)', ppm: 18.4, tol: 0.5 },
          { name: 'Ethyl acetate (C=O)', ppm: 171.4, tol: 0.6 },
          { name: 'Ethyl acetate (CH₂)', ppm: 60.5, tol: 0.5 },
          { name: 'Ethyl acetate (CH₃CO)', ppm: 21.0, tol: 0.5 },
          { name: 'Ethyl acetate (CH₃)', ppm: 14.2, tol: 0.5 },
          { name: 'Acetone (C=O)', ppm: 207.1, tol: 0.8 },
          { name: 'Acetone (CH₃)', ppm: 30.9, tol: 0.5 },
          { name: 'THF (α-CH₂)', ppm: 68.0, tol: 0.5 },
          { name: 'THF (β-CH₂)', ppm: 25.6, tol: 0.5 },
          { name: 'DMSO (trace)', ppm: 40.9, tol: 0.5 },
          { name: 'Toluene (CH₃)', ppm: 21.5, tol: 0.4 },
        ];
        const trace13 = TRACE_SOLVENTS_13C.find((t) => Math.abs(p.deltaPpm - t.ppm) <= t.tol);
        if (trace13) {
          return {
            ...p,
            flag: trace13.isGrease ? ('GREASE' as const) : ('TRACE_SOLVENT' as const),
            probableAssignment: trace13.name,
            region: trace13.isGrease ? 'Impurity (Grease)' : 'Trace Solvent',
            note: 'Fulmer et al. (2010) ¹³C impurity reference shift.',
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
  const isPos = (v: number) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (
    !isPos(inp.analyteIntegral) ||
    !isPos(inp.analyteProtons) ||
    !isPos(inp.analyteMw) ||
    !isPos(inp.analyteMassMg) ||
    !isPos(inp.stdIntegral) ||
    !isPos(inp.stdProtons) ||
    !isPos(inp.stdMw) ||
    !isPos(inp.stdMassMg) ||
    !isPos(inp.stdPurityPct) ||
    inp.stdPurityPct > 100
  ) {
    return {
      valid: false,
      purityPct: 0,
      uncertaintyPct: 0,
      mgAnalyteFound: 0,
      molarRatio: 0,
      status: 'INVALID_INPUT',
      interpretation:
        inp.stdPurityPct > 100
          ? 'Internal standard certified purity (P_s) cannot exceed 100%.'
          : 'All qNMR integrals, proton counts, molecular weights, masses, and standard purity must be finite numbers > 0.',
      warnings: [
        inp.stdPurityPct > 100
          ? 'Enter a valid certified IS purity (0 < P_s ≤ 100%).'
          : 'Enter strictly positive finite numbers for all qNMR fields.',
      ],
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

  // Typical combined standard uncertainty (RSS: weighing 0.2% ea, integration 0.5% ea, IS cert 0.2%)
  const relU = Math.sqrt(0.002 ** 2 + 0.002 ** 2 + 0.005 ** 2 + 0.005 ** 2 + 0.002 ** 2);
  const uncertaintyPct = Number((purityPct * relU).toFixed(2));

  let status: NmrQnmrResult['status'] = 'PASS_ASSAY';
  let interpretation = `Measured purity of ${inp.analyteLabel} is ${purityPct.toFixed(2)}% ± ${uncertaintyPct.toFixed(2)}% w/w (${mgAnalyteFound.toFixed(3)} mg active per ${inp.analyteMassMg.toFixed(3)} mg weighed sample).`;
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
    uncertaintyPct,
    mgAnalyteFound: Number(mgAnalyteFound.toFixed(3)),
    molarRatio: Number(molarRatio.toFixed(4)),
    status,
    interpretation,
    warnings,
  };
}

export function parseNmrPeakListText(raw: string, nucleus: NmrNucleus): NmrMeasuredPeak[] {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const out: NmrMeasuredPeak[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Preserve empty columns when delimited by comma, tab, or semicolon (e.g. "3.84, 6.05, , s")
    const parts = /[,\t;]/.test(line)
      ? line.split(/[,\t;]/).map((c) => c.trim())
      : line.split(/\s+/).filter(Boolean);
    const ppmStr = parts[0];
    if (!ppmStr) continue;
    const ppm = Number(ppmStr);
    if (!Number.isFinite(ppm)) continue;
    const integ = parts.length >= 2 && parts[1] !== '' && Number.isFinite(Number(parts[1])) ? Number(parts[1]) : 1;
    const jVal = parts.length >= 3 && parts[2] !== '' && Number.isFinite(Number(parts[2])) ? Number(parts[2]) : undefined;
    const mult = parts.length >= 4 && parts[3] !== '' ? parts[3] : undefined;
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

export interface NmrComparisonResult {
  verdict: 'CONSISTENT' | 'PARTIAL_MATCH' | 'LOW_MATCH' | 'NO_DATA';
  matchPct: number;
  matchedCount: number;
  expectedCount: number;
  exchangedSkippedCount: number;
  matchedPairs: Array<{ predPpm: number; measPpm: number; diffPpm: number; assignment: string }>;
  missingPeaks: Array<{ predPpm: number; assignment: string }>;
  extraAnalytePeaks: Array<{ measPpm: number; id: string; assignment: string }>;
  plainEnglishSummary: string;
}

/**
 * Automatically compares predicted resonances against measured ANALYTE peaks
 * (ignoring solvent, water, grease, and exchangeable -OH/-NH/-COOH in CD3OD/D2O).
 */
export function comparePredictedVsMeasured(
  predicted: NmrPredictedPeak[],
  assigned: NmrAssignedPeak[],
  nucleus: NmrNucleus,
  solventId: string,
  method: NmrPredictiveResult['method']
): NmrComparisonResult {
  const analyteMeas = assigned.filter((a) => a.flag === 'ANALYTE' && a.nucleus === nucleus);
  if (predicted.length === 0 || analyteMeas.length === 0) {
    return {
      verdict: 'NO_DATA',
      matchPct: 0,
      matchedCount: 0,
      expectedCount: predicted.length,
      exchangedSkippedCount: 0,
      matchedPairs: [],
      missingPeaks: [],
      extraAnalytePeaks: [],
      plainEnglishSummary:
        analyteMeas.length === 0
          ? 'No analyte peaks entered yet. Paste or upload your peak list to compare against the predicted structure.'
          : 'No predicted signals available for this nucleus.',
    };
  }

  const isProtic = solventId === 'cd3od' || solventId === 'd2o';
  const tol = nucleus === '1H' ? (method === 'REFERENCE_ANCHOR' ? 0.25 : 0.65) : method === 'REFERENCE_ANCHOR' ? 2.5 : 8.0;

  let exchangedSkippedCount = 0;
  const testablePred = predicted.filter((p) => {
    const isExch = nucleus === '1H' && /\b(-OH|-NH|COOH|NH₂|enolic|phenolic|amine|amide)\b/i.test(p.assignment);
    if (isProtic && isExch) {
      exchangedSkippedCount++;
      return false;
    }
    return true;
  });

  // Strict 1-to-1 optimal peak matching (sort all candidate pairs by smallest |Δppm| first)
  const candidatePairs: Array<{ predIdx: number; meas: NmrAssignedPeak; diff: number }> = [];
  testablePred.forEach((pp, predIdx) => {
    for (const mp of analyteMeas) {
      const diff = Math.abs(mp.deltaPpm - pp.deltaPpm);
      if (diff <= tol) {
        candidatePairs.push({ predIdx, meas: mp, diff });
      }
    }
  });
  candidatePairs.sort((a, b) => a.diff - b.diff);

  const usedPred = new Set<number>();
  const usedMeas = new Set<string>();
  const matchedPairs: NmrComparisonResult['matchedPairs'] = [];

  for (const cand of candidatePairs) {
    if (usedPred.has(cand.predIdx) || usedMeas.has(cand.meas.id)) continue;
    usedPred.add(cand.predIdx);
    usedMeas.add(cand.meas.id);
    const pp = testablePred[cand.predIdx];
    matchedPairs.push({
      predPpm: pp.deltaPpm,
      measPpm: cand.meas.deltaPpm,
      diffPpm: Number((cand.meas.deltaPpm - pp.deltaPpm).toFixed(2)),
      assignment: pp.assignment,
    });
  }

  const missingPeaks: NmrComparisonResult['missingPeaks'] = testablePred
    .filter((_, idx) => !usedPred.has(idx))
    .map((pp) => ({ predPpm: pp.deltaPpm, assignment: pp.assignment }));

  const extraAnalytePeaks = analyteMeas
    .filter((m) => !usedMeas.has(m.id))
    .map((m) => ({ measPpm: m.deltaPpm, id: m.id, assignment: m.probableAssignment }));

  const expectedCount = testablePred.length || 1;
  const matchPct = Math.round((matchedPairs.length / expectedCount) * 100);
  const verdict: NmrComparisonResult['verdict'] =
    matchPct >= 75 && extraAnalytePeaks.length <= 2
      ? 'CONSISTENT'
      : matchPct >= 45
        ? 'PARTIAL_MATCH'
        : 'LOW_MATCH';

  let plainEnglishSummary = '';
  if (verdict === 'CONSISTENT') {
    plainEnglishSummary = `Your measured ${nucleus} peaks match ${matchedPairs.length} of ${testablePred.length} expected signal(s) (${matchPct}%). The spectrum is CONSISTENT with this structure${extraAnalytePeaks.length ? `; inspect ${extraAnalytePeaks.length} minor extra peak(s) for possible trace impurities` : ''}.`;
  } else if (verdict === 'PARTIAL_MATCH') {
    plainEnglishSummary = `${matchedPairs.length} of ${testablePred.length} expected signal(s) matched (${matchPct}%). This is a PARTIAL MATCH — check whether solvent choice, broad overlapping signals, or impurities explain the ${missingPeaks.length} missing / ${extraAnalytePeaks.length} extra peak(s).`;
  } else {
    plainEnglishSummary = `Only ${matchedPairs.length} of ${testablePred.length} expected signal(s) matched (${matchPct}%). Low agreement — verify you entered the correct nucleus (${nucleus}), solvent, and sample identity.`;
  }
  if (exchangedSkippedCount > 0) {
    plainEnglishSummary += ` (${exchangedSkippedCount} exchangeable -OH/-NH/-COOH peak(s) were ignored due to H/D exchange in ${getNmrSolvent(solventId).formula}.)`;
  }

  return {
    verdict,
    matchPct,
    matchedCount: matchedPairs.length,
    expectedCount: testablePred.length,
    exchangedSkippedCount,
    matchedPairs,
    missingPeaks,
    extraAnalytePeaks,
    plainEnglishSummary,
  };
}

/**
 * Generates a realistic Lorentzian NMR trace with multiplet splitting (d, dd, t, q, quin, sept)
 * scaled physically by spectrometer frequency (Δδ = J / ν₀).
 */
export function buildLorentzianSpectrum(
  peaks: Array<{ ppm: number; intensity: number; multiplicity?: string; jHz?: number }>,
  nucleus: NmrNucleus,
  maxPpm: number,
  numPoints = 420,
  fieldMhz = 400
): Array<{ ppm: number; y: number }> {
  const safeFreq = Math.max(60, Number.isFinite(fieldMhz) ? fieldMhz : 400);
  const safeMax = Math.max(nucleus === '1H' ? 10 : 180, maxPpm);
  const fwhm = nucleus === '1H' ? 0.05 * (400 / safeFreq) : 1.0 * (400 / safeFreq);
  const half = fwhm / 2;
  const half2 = half * half;

  const subLines: Array<{ ppm: number; amp: number }> = [];
  for (const pk of peaks) {
    const mult = (pk.multiplicity || 's').toLowerCase().trim();
    const jPpm = pk.jHz && pk.jHz > 0 ? pk.jHz / safeFreq : nucleus === '1H' ? 7.0 / safeFreq : 0;
    const base = Math.max(0.05, Number.isFinite(pk.intensity) ? pk.intensity : 1);
    if (nucleus === '1H' && mult.startsWith('dd')) {
      const j2 = 2.0 / safeFreq;
      subLines.push(
        { ppm: pk.ppm - jPpm / 2 - j2 / 2, amp: base * 0.28 },
        { ppm: pk.ppm - jPpm / 2 + j2 / 2, amp: base * 0.28 },
        { ppm: pk.ppm + jPpm / 2 - j2 / 2, amp: base * 0.28 },
        { ppm: pk.ppm + jPpm / 2 + j2 / 2, amp: base * 0.28 }
      );
    } else if (nucleus === '1H' && mult.startsWith('d')) {
      subLines.push({ ppm: pk.ppm - jPpm / 2, amp: base * 0.55 }, { ppm: pk.ppm + jPpm / 2, amp: base * 0.55 });
    } else if (nucleus === '1H' && mult.startsWith('t')) {
      subLines.push(
        { ppm: pk.ppm - jPpm, amp: base * 0.3 },
        { ppm: pk.ppm, amp: base * 0.6 },
        { ppm: pk.ppm + jPpm, amp: base * 0.3 }
      );
    } else if (nucleus === '1H' && mult.startsWith('quin')) {
      const sp = jPpm * 0.5;
      [1, 4, 6, 4, 1].forEach((wt, k) => subLines.push({ ppm: pk.ppm + (k - 2) * sp, amp: base * (wt / 10) }));
    } else if (nucleus === '1H' && mult.startsWith('sept')) {
      const sp = jPpm * 0.5;
      [1, 6, 15, 20, 15, 6, 1].forEach((wt, k) => subLines.push({ ppm: pk.ppm + (k - 3) * sp, amp: base * (wt / 32) }));
    } else if (nucleus === '1H' && mult.startsWith('q')) {
      subLines.push(
        { ppm: pk.ppm - jPpm * 1.5, amp: base * 0.16 },
        { ppm: pk.ppm - jPpm * 0.5, amp: base * 0.48 },
        { ppm: pk.ppm + jPpm * 0.5, amp: base * 0.48 },
        { ppm: pk.ppm + jPpm * 1.5, amp: base * 0.16 }
      );
    } else {
      subLines.push({ ppm: pk.ppm, amp: base });
    }
  }

  const pts: Array<{ ppm: number; y: number }> = [];
  let maxY = 1e-6;
  for (let i = 0; i <= numPoints; i++) {
    const ppm = (i / numPoints) * safeMax;
    let sum = 0;
    for (const sl of subLines) {
      const d = ppm - sl.ppm;
      sum += (sl.amp * half2) / (d * d + half2);
    }
    if (sum > maxY) maxY = sum;
    pts.push({ ppm, y: sum });
  }
  return pts.map((p) => ({ ppm: p.ppm, y: p.y / maxY }));
}

