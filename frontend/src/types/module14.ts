export type M14Section = 'formulation' | 'apparatus' | 'analytics' | 'guide';

export type M14Gate =
  | 'SIMULATED'
  | 'PASS_USP'
  | 'FAIL_USP'
  | 'CALIBRATED'
  | 'ASSAY_REQUIRED';

export type IngredientCategory =
  | 'api'
  | 'diluent'
  | 'binder'
  | 'disintegrant'
  | 'glidant'
  | 'lubricant'
  | 'polymer'
  | 'custom';

export interface Ingredient {
  id: string;
  name: string;
  category: IngredientCategory;
  efficiency: number;
  baseDTPrediction: number;
  kSwell: number;
  solubilityIndex: number;
  hygroscopicity: number;
  isSuperdisintegrant?: boolean;
  power?: number;
  hydrophobicity?: number;
}

export type DosageForm =
  | 'uncoated'
  | 'film-coated'
  | 'enteric-coated'
  | 'sugar-coated'
  | 'odt'
  | 'sublingual'
  | 'buccal'
  | 'effervescent'
  | 'dispersible'
  | 'chewable'
  | 'hard-capsule'
  | 'softgel'
  | 'er-matrix'
  | 'lozenge'
  | 'pellets'
  | 'suppository';

export type BufferType =
  | 'Water'
  | 'Phosphate Buffer (USP 6.8)'
  | 'Acetate Buffer (pH 4.5)'
  | 'Bicarbonate (Fasted)'
  | 'FaSSIF (Simulated Intestinal)'
  | '0.1N HCl (Acid Stage)'
  | 'Radium Orange Dye'
  | 'Radium Green Dye';

export const BUFFER_IMPACTS: Record<BufferType, number> = {
  Water: 1.0,
  'Phosphate Buffer (USP 6.8)': 1.0,
  'Acetate Buffer (pH 4.5)': 0.8,
  'Bicarbonate (Fasted)': 0.6,
  'FaSSIF (Simulated Intestinal)': 1.4,
  '0.1N HCl (Acid Stage)': 0.1,
  'Radium Orange Dye': 1.1,
  'Radium Green Dye': 1.15,
};

export const BUFFER_COLORS: Record<BufferType, string> = {
  Water: '#BAE6FD',
  'Phosphate Buffer (USP 6.8)': '#A7F3D0',
  'Acetate Buffer (pH 4.5)': '#FDE68A',
  'Bicarbonate (Fasted)': '#DDD6FE',
  'FaSSIF (Simulated Intestinal)': '#FED7AA',
  '0.1N HCl (Acid Stage)': '#FECACA',
  'Radium Orange Dye': '#FDBA74',
  'Radium Green Dye': '#86EFAC',
};

export const PHARMACOPOEIA_GUIDELINES: Record<
  DosageForm,
  { label: string; limit: number; media: string; temp: number; tip: string }
> = {
  uncoated: { label: 'Uncoated Tablet', limit: 15 * 60, media: 'Water', temp: 37, tip: 'Include API + diluent (MCC/Lactose) + binder + 2–5% superdisintegrant + 0.5–1.5% lubricant.' },
  'film-coated': { label: 'Film-Coated Tablet', limit: 30 * 60, media: 'Water', temp: 37, tip: 'Core formulation + HPMC/PVA film coat (typically 20–40 µm thickness).' },
  'enteric-coated': { label: 'Enteric-Coated Tablet', limit: 60 * 60, media: '0.1N HCl → pH 6.8', temp: 37, tip: 'Use ≥ 45 µm Eudragit L / CAP coat to hold intact in 0.1N HCl acid stage.' },
  'sugar-coated': { label: 'Sugar-Coated Tablet', limit: 60 * 60, media: 'Water', temp: 37, tip: 'Multi-layer sucrose/seal coat; account for higher lag time prior to core wetting.' },
  odt: { label: 'ODT (Orally Disintegrating)', limit: 30, media: 'Water', temp: 37, tip: 'Pair mannitol/SMCC with 5–10% crospovidone and low compression force (high porosity).' },
  sublingual: { label: 'Sublingual Tablet', limit: 3 * 60, media: 'Water / Saliva', temp: 37, tip: 'Rapid wicking with water-soluble diluent (mannitol/lactose) & minimal hydrophobic lubricant.' },
  buccal: { label: 'Buccal Tablet', limit: 4 * 60 * 60, media: 'Water / Saliva', temp: 37, tip: 'Use mucoadhesive polymers (Carbopol 974P, HPMC K100, Guar/Xanthan) for prolonged residence.' },
  effervescent: { label: 'Effervescent Tablet', limit: 5 * 60, media: 'Water (15–25 °C)', temp: 20, tip: 'Combine API with soluble diluent + organic acid/bicarbonate couple + water-soluble lubricant (PEG 6000/Na-benzoate).' },
  dispersible: { label: 'Dispersible Tablet', limit: 3 * 60, media: 'Water (15–25 °C)', temp: 20, tip: 'Uniform dispersion within 3 min using crospovidone/CCS + low-viscosity diluent.' },
  chewable: { label: 'Chewable Tablet', limit: 15 * 60, media: 'Water / Saliva', temp: 37, tip: 'High mannitol/sorbitol/isomalt base with low hardness and minimal swelling polymer.' },
  'hard-capsule': { label: 'Hard Gelatin Capsule', limit: 30 * 60, media: 'Water / 0.1N HCl', temp: 37, tip: 'Powder blend: API + MCC/Lactose + glidant (Aerosil) + low-level lubricant + gelatin shell.' },
  softgel: { label: 'Soft Gelatin Capsule', limit: 30 * 60, media: 'Water / 0.1N HCl', temp: 37, tip: 'Lipid/PEG-based liquid fill inside plasticized gelatin shell; watch shell cross-linking.' },
  'er-matrix': { label: 'Extended-Release (ER) Matrix', limit: 12 * 60 * 60, media: 'pH 6.8 Buffer', temp: 37, tip: '20–40% hydrophilic polymer (HPMC K100, Xanthan, Carbopol) controls diffusion/erosion.' },
  lozenge: { label: 'Lozenge / Troche', limit: 30 * 60, media: 'Saliva / Water', temp: 37, tip: 'Slow dissolution in oral cavity using isomalt/sorbitol/PEG/acacia base (no superdisintegrant).' },
  pellets: { label: 'Multiparticulate Pellets / MUPS', limit: 15 * 60, media: 'Water / pH 6.8', temp: 37, tip: 'High surface-area MCC cores with optional functional polymer film coating.' },
  suppository: { label: 'Suppository / Ovule', limit: 30 * 60, media: 'Water (37 °C)', temp: 37, tip: 'Lipophilic (softening) or PEG 6000 water-soluble base tested at 37 °C.' },
};

export const INGREDIENTS: Ingredient[] = [
  // 1. Disintegrants & Superdisintegrants
  { id: 'starch_corn', name: 'Corn Starch', category: 'disintegrant', efficiency: 0.6, baseDTPrediction: -10, kSwell: 1.1, solubilityIndex: 0.1, hygroscopicity: 0.5, power: 0.5 },
  { id: 'alginic', name: 'Alginic Acid', category: 'disintegrant', efficiency: 0.7, baseDTPrediction: -12, kSwell: 2.5, solubilityIndex: 0.05, hygroscopicity: 0.6, power: 0.8 },
  { id: 'amberlite', name: 'Amberlite IPR 88', category: 'disintegrant', efficiency: 0.75, baseDTPrediction: -18, kSwell: 3.0, solubilityIndex: 0.0, hygroscopicity: 0.4, power: 0.9 },
  { id: 'bentonite', name: 'Bentonite Clay', category: 'disintegrant', efficiency: 0.5, baseDTPrediction: -8, kSwell: 10.0, solubilityIndex: 0.0, hygroscopicity: 0.9, power: 0.4 },
  { id: 'ssg', name: 'Sodium Starch Glycolate (Primojel/Explotab)', category: 'disintegrant', efficiency: 0.95, baseDTPrediction: -30, kSwell: 12.0, solubilityIndex: 0.0, hygroscopicity: 0.8, isSuperdisintegrant: true, power: 1.6 },
  { id: 'ccs', name: 'Croscarmellose Sodium (Ac-Di-Sol)', category: 'disintegrant', efficiency: 0.98, baseDTPrediction: -35, kSwell: 6.0, solubilityIndex: 0.0, hygroscopicity: 0.7, isSuperdisintegrant: true, power: 1.6 },
  { id: 'crosp', name: 'Crospovidone (Kollidon CL/Polyplasdone XL)', category: 'disintegrant', efficiency: 0.99, baseDTPrediction: -38, kSwell: 2.0, solubilityIndex: 0.0, hygroscopicity: 0.5, isSuperdisintegrant: true, power: 1.9 },
  { id: 'lhpc', name: 'L-HPC (Low-Substituted HPC)', category: 'disintegrant', efficiency: 0.85, baseDTPrediction: -22, kSwell: 4.5, solubilityIndex: 0.05, hygroscopicity: 0.4, power: 1.1 },

  // 2. Lubricants, Glidants & Antiadherents
  { id: 'magst', name: 'Magnesium Stearate', category: 'lubricant', efficiency: 0.9, baseDTPrediction: 40, kSwell: 0, solubilityIndex: 0.0, hygroscopicity: 0.05, hydrophobicity: 1.9 },
  { id: 'calst', name: 'Calcium Stearate', category: 'lubricant', efficiency: 0.85, baseDTPrediction: 35, kSwell: 0, solubilityIndex: 0.0, hygroscopicity: 0.05, hydrophobicity: 1.7 },
  { id: 'stearic', name: 'Stearic Acid', category: 'lubricant', efficiency: 0.85, baseDTPrediction: 30, kSwell: 0, solubilityIndex: 0.01, hygroscopicity: 0.02, hydrophobicity: 1.5 },
  { id: 'pruv', name: 'Sodium Stearyl Fumarate (Pruv)', category: 'lubricant', efficiency: 0.95, baseDTPrediction: 15, kSwell: 0, solubilityIndex: 0.1, hygroscopicity: 0.1, hydrophobicity: 0.3 },
  { id: 'sls', name: 'Sodium Lauryl Sulfate (SLS)', category: 'lubricant', efficiency: 0.4, baseDTPrediction: -15, kSwell: 0, solubilityIndex: 0.9, hygroscopicity: 0.3, hydrophobicity: -0.8 },
  { id: 'peg6000', name: 'PEG 6000', category: 'lubricant', efficiency: 0.6, baseDTPrediction: 5, kSwell: 0, solubilityIndex: 0.95, hygroscopicity: 0.2, hydrophobicity: 0.1 },
  { id: 'sodium_benz', name: 'Sodium Benzoate', category: 'lubricant', efficiency: 0.5, baseDTPrediction: -5, kSwell: 0, solubilityIndex: 0.9, hygroscopicity: 0.4, hydrophobicity: -0.5 },
  { id: 'silica', name: 'Colloidal Silicon Dioxide (Aerosil/Cab-O-Sil)', category: 'glidant', efficiency: 0.95, baseDTPrediction: 2, kSwell: 0, solubilityIndex: 0.0, hygroscopicity: 0.1 },
  { id: 'talc', name: 'Talc', category: 'glidant', efficiency: 0.8, baseDTPrediction: 5, kSwell: 0, solubilityIndex: 0.0, hygroscopicity: 0.02 },
  { id: 'leucine', name: 'DL-Leucine', category: 'glidant', efficiency: 0.7, baseDTPrediction: 8, kSwell: 0, solubilityIndex: 0.2, hygroscopicity: 0.1 },

  // 3. Binders & Adhesives
  { id: 'acacia', name: 'Acacia', category: 'binder', efficiency: 0.7, baseDTPrediction: 40, kSwell: 1.5, solubilityIndex: 0.8, hygroscopicity: 0.7 },
  { id: 'gelatin', name: 'Gelatin', category: 'binder', efficiency: 0.75, baseDTPrediction: 45, kSwell: 2.0, solubilityIndex: 0.4, hygroscopicity: 0.8 },
  { id: 'starch_paste', name: 'Starch Paste', category: 'binder', efficiency: 0.8, baseDTPrediction: 15, kSwell: 1.0, solubilityIndex: 0.5, hygroscopicity: 0.5 },
  { id: 'pvp', name: 'Povidone (PVP K30)', category: 'binder', efficiency: 0.9, baseDTPrediction: 20, kSwell: 0.2, solubilityIndex: 0.9, hygroscopicity: 0.6 },
  { id: 'hpmc_e5', name: 'HPMC E5', category: 'binder', efficiency: 0.85, baseDTPrediction: 25, kSwell: 0.5, solubilityIndex: 0.7, hygroscopicity: 0.5 },
  { id: 'hpc', name: 'Hydroxypropyl Cellulose (HPC)', category: 'binder', efficiency: 0.88, baseDTPrediction: 30, kSwell: 0.8, solubilityIndex: 0.8, hygroscopicity: 0.4 },
  { id: 'va64', name: 'Kollidon VA 64', category: 'binder', efficiency: 0.92, baseDTPrediction: 18, kSwell: 0.3, solubilityIndex: 0.95, hygroscopicity: 0.5 },

  // 4. Fillers & Diluents
  { id: 'lac', name: 'Lactose Monohydrate', category: 'diluent', efficiency: 0.5, baseDTPrediction: 10, kSwell: 0, solubilityIndex: 0.8, hygroscopicity: 0.1 },
  { id: 'mcc', name: 'Microcrystalline Cellulose (Avicel)', category: 'diluent', efficiency: 0.8, baseDTPrediction: -5, kSwell: 1.1, solubilityIndex: 0.05, hygroscopicity: 0.4 },
  { id: 'mannitol', name: 'Mannitol (Pearlitol)', category: 'diluent', efficiency: 0.6, baseDTPrediction: 5, kSwell: 0, solubilityIndex: 0.9, hygroscopicity: 0.05 },
  { id: 'sorbitol', name: 'Sorbitol', category: 'diluent', efficiency: 0.55, baseDTPrediction: 12, kSwell: 0, solubilityIndex: 0.95, hygroscopicity: 0.8 },
  { id: 'dcp', name: 'Dicalcium Phosphate (DCP)', category: 'diluent', efficiency: 0.4, baseDTPrediction: 15, kSwell: 0, solubilityIndex: 0.02, hygroscopicity: 0.02 },
  { id: 'calcarb', name: 'Calcium Carbonate', category: 'diluent', efficiency: 0.45, baseDTPrediction: 10, kSwell: 0, solubilityIndex: 0.01, hygroscopicity: 0.05 },
  { id: 'smcc', name: 'Silicified MCC (Prosolv)', category: 'diluent', efficiency: 0.9, baseDTPrediction: -12, kSwell: 1.5, solubilityIndex: 0.05, hygroscopicity: 0.3 },
  { id: 'isomalt', name: 'Isomalt (GalenIQ)', category: 'diluent', efficiency: 0.7, baseDTPrediction: 15, kSwell: 0, solubilityIndex: 0.6, hygroscopicity: 0.02 },

  // 5. Polymers & Gums
  { id: 'xanthan', name: 'Xanthan Gum', category: 'polymer', efficiency: 0.4, baseDTPrediction: 250, kSwell: 20.0, solubilityIndex: 0.1, hygroscopicity: 0.8 },
  { id: 'guar', name: 'Guar Gum', category: 'polymer', efficiency: 0.45, baseDTPrediction: 200, kSwell: 18.0, solubilityIndex: 0.15, hygroscopicity: 0.7 },
  { id: 'carbopol', name: 'Carbopol 974P', category: 'polymer', efficiency: 0.2, baseDTPrediction: 400, kSwell: 50.0, solubilityIndex: 0.05, hygroscopicity: 0.9 },
  { id: 'hpmc_k100', name: 'HPMC K100 (Matrix)', category: 'polymer', efficiency: 0.3, baseDTPrediction: 300, kSwell: 15.0, solubilityIndex: 0.2, hygroscopicity: 0.6 },
  { id: 'pva', name: 'Polyvinyl Alcohol (PVA)', category: 'polymer', efficiency: 0.5, baseDTPrediction: 50, kSwell: 1.0, solubilityIndex: 0.9, hygroscopicity: 0.5 },
  { id: 'cap', name: 'Cellulose Acetate Phthalate (CAP)', category: 'polymer', efficiency: 0.2, baseDTPrediction: 120, kSwell: 0, solubilityIndex: 0.0, hygroscopicity: 0.3 },
  { id: 'eudragit', name: 'Methacrylic Acid Copolymers (Eudragit L)', category: 'polymer', efficiency: 0.1, baseDTPrediction: 180, kSwell: 0, solubilityIndex: 0.0, hygroscopicity: 0.2 },
];

export interface Formulation {
  id: string;
  name: string;
  dosageForm: DosageForm;
  bufferType: BufferType;
  ingredients: Array<{
    ingredientId: string;
    concentration: number;
    customName?: string;
    smiles?: string;
    mw?: number;
    role?: IngredientCategory;
  }>;
  compressionForce: number; // kN
  averageWeight: number;    // mg
  diameter: number;         // mm
  hardness: number;         // kp
  particleSize: number;     // µm (can pull directly from Module 13!)
  porosity: number;         // %  (can pull directly from Module 13!)
  tensileStrength: number;  // MPa
  bondStrength: number;     // MPa
  adhesionForce: number;    // nN
  poreClosureFactor: number;// 0–1
  coatingThickness?: number;// µm
  lubricantFilmFactor?: number; // 0–1
  is3DPrinted: boolean;
  sinteringEnergy?: number; // J/cm²
  batchNotes?: string;
}

export interface SimulationResult {
  provenanceHash: string;
  executionTier: 'CACHE' | 'MAIN';
  activeGates: M14Gate[];
  formulationId: string;
  predictedDT: number;      // seconds
  uspLimitSec: number;
  uspPass: boolean;
  internalStress: number;
  swellingStress: number;   // MPa
  bondStrengthRatio: number;// swellingStress / (bondStrength + 0.1)
  poreStabilityIndex: number;// 0–1
  agingDrift: number;       // seconds
  digitalTwinDeviation: number; // %
  isNonOptimal: boolean;
  totalConcentration: number;
  superdisintegrantPct: number;
  conclusion: string;
  scientificStudy: string;
  scholarUrl: string;
  actualDT?: number;
  actualErrorPct?: number;
  status: 'pending' | 'success' | 'failed';
  timestamp: number;
}

export interface M14RunHistoryItem {
  id: string;
  name: string;
  dosageForm: DosageForm;
  bufferType: BufferType;
  predictedDT: number;
  uspLimitSec: number;
  uspPass: boolean;
  bondStrengthRatio: number;
  provenanceHash: string;
  timestamp: number;
}

export interface Module14Assessment {
  version: number;
  activeSection: M14Section;
  formulation: Formulation;
  actualDT?: number;
  assayConfirmed: boolean;
  history: M14RunHistoryItem[];
  updatedAt: string;
}
