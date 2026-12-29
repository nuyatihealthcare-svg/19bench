import { fitLinearOLS } from '../../utils/math';
import type { CompatibilityRow } from '../../types/experiment';
import type {
  CompatAnalyticalInputs,
  CompatComponent,
  CompatComponentRole,
  CompatConditionConfig,
  CompatConditionTier,
  CompatDomainScores,
  CompatStatsSummary,
  CompatUnit,
  CompatVerdict,
  DscCurvePoint,
  DscTempRow,
  FtirAssignmentRow,
  FtirCurvePoint,
  Module6Study,
  PairwiseInteraction,
} from '../../types/module6';

export interface CompatPresetItem {
  id: string;
  name: string;
  role: CompatComponentRole;
  smiles: string;
  mw: number;
  clogp: number;
  meltingPointC: number;
  ph: number;
  densityGml: number;
  tags: string[];
}

export const COMPAT_UNITS: CompatUnit[] = ['mg', 'g', 'ug', 'mL', 'uL'];

export const COMPAT_LIBRARY: CompatPresetItem[] = [
  { id: 'lactose', name: 'Lactose Monohydrate', role: 'EXCIPIENT', smiles: 'OC[C@H]1O[C@@H](O[C@H]2[C@H](O)[C@@H](O)[C@H](O)O[C@@H]2CO)[C@H](O)[C@@H](O)[C@H]1O', mw: 360.31, clogp: -5.1, meltingPointC: 202, ph: 5.5, densityGml: 1.54, tags: ['reducing_sugar', 'hygroscopic', 'alcohol_oh'] },
  { id: 'mcc', name: 'Microcrystalline Cellulose (MCC)', role: 'EXCIPIENT', smiles: 'OC[C@H]1O[C@H](O)[C@H](O)[C@@H](O)[C@@H]1O', mw: 342.3, clogp: -3.2, meltingPointC: 260, ph: 6.5, densityGml: 1.5, tags: ['alcohol_oh', 'inert_filler'] },
  { id: 'mgst', name: 'Magnesium Stearate', role: 'EXCIPIENT', smiles: 'CCCCCCCCCCCCCCCCCC(=O)[O-].CCCCCCCCCCCCCCCCCC(=O)[O-].[Mg+2]', mw: 591.24, clogp: 12.0, meltingPointC: 126, ph: 8.8, densityGml: 1.09, tags: ['metal_salt', 'alkaline_basic', 'carboxylate'] },
  { id: 'pvp', name: 'Povidone K30 (PVP)', role: 'EXCIPIENT', smiles: 'CC(N1CCCC1=O)', mw: 111.14, clogp: 0.4, meltingPointC: 150, ph: 4.5, densityGml: 1.2, tags: ['peroxide_prone', 'hygroscopic', 'amide'] },
  { id: 'peg400', name: 'PEG 400', role: 'SOLVENT', smiles: 'OCCOCCOCCO', mw: 400.0, clogp: -1.8, meltingPointC: 6, ph: 6.8, densityGml: 1.13, tags: ['peroxide_prone', 'hygroscopic', 'ether', 'alcohol_oh'] },
  { id: 'tween80', name: 'Tween 80 (Polysorbate 80)', role: 'EXCIPIENT', smiles: 'CCCCCCCC/C=C\\CCCCCCCC(=O)OCCO', mw: 1310.0, clogp: 3.1, meltingPointC: -20, ph: 6.5, densityGml: 1.06, tags: ['peroxide_prone', 'ester_lactone', 'ether', 'alkene'] },
  { id: 'sls', name: 'Sodium Lauryl Sulfate (SLS)', role: 'EXCIPIENT', smiles: 'CCCCCCCCCCCCOS(=O)(=O)[O-].[Na+]', mw: 288.38, clogp: 1.6, meltingPointC: 206, ph: 7.5, densityGml: 1.01, tags: ['metal_salt', 'sulfate', 'hygroscopic'] },
  { id: 'nahco3', name: 'Sodium Bicarbonate (NaHCO3)', role: 'BUFFER', smiles: 'O=C(O)[O-].[Na+]', mw: 84.01, clogp: -0.9, meltingPointC: 270, ph: 8.4, densityGml: 2.2, tags: ['alkaline_carbonate', 'alkaline_basic', 'metal_salt'] },
  { id: 'caco3', name: 'Calcium Carbonate (CaCO3)', role: 'EXCIPIENT', smiles: 'O=C([O-])[O-].[Ca+2]', mw: 100.09, clogp: -1.5, meltingPointC: 825, ph: 9.2, densityGml: 2.71, tags: ['alkaline_carbonate', 'alkaline_basic', 'metal_salt'] },
  { id: 'citric', name: 'Citric Acid', role: 'BUFFER', smiles: 'OC(CC(=O)O)(CC(=O)O)C(=O)O', mw: 192.12, clogp: -1.6, meltingPointC: 153, ph: 2.2, densityGml: 1.66, tags: ['carboxylic_acid', 'alcohol_oh', 'hygroscopic'] },
  { id: 'ascorbic', name: 'Ascorbic Acid (Antioxidant)', role: 'SOLUTE', smiles: 'O=C1OC(C(O)CO)C(O)=C1O', mw: 176.12, clogp: -1.8, meltingPointC: 190, ph: 2.8, densityGml: 1.65, tags: ['antioxidant', 'ester_lactone', 'alcohol_oh'] },
  { id: 'mannitol', name: 'D-Mannitol', role: 'EXCIPIENT', smiles: 'OCC(O)C(O)C(O)C(O)CO', mw: 182.17, clogp: -3.1, meltingPointC: 166, ph: 6.2, densityGml: 1.52, tags: ['alcohol_oh', 'inert_filler'] },
  { id: 'hpmc', name: 'HPMC (Hypromellose)', role: 'EXCIPIENT', smiles: 'COCC(O)COC', mw: 1200.0, clogp: -1.0, meltingPointC: 245, ph: 6.5, densityGml: 1.39, tags: ['ether', 'alcohol_oh', 'inert_filler'] },
  { id: 'compritol', name: 'Compritol 888 (SLN Lipid)', role: 'NANOCARRIER', smiles: 'CCCCCCCCCCCCCCCCCCCCCC(=O)OCC(O)CO', mw: 697.0, clogp: 9.5, meltingPointC: 72, ph: 6.6, densityGml: 0.94, tags: ['ester_lactone', 'alcohol_oh'] },
  { id: 'ethanol', name: 'Ethanol (99.5%)', role: 'SOLVENT', smiles: 'CCO', mw: 46.07, clogp: -0.3, meltingPointC: -114, ph: 7.0, densityGml: 0.789, tags: ['alcohol_oh', 'volatile_solvent'] },
  { id: 'water', name: 'Purified Water', role: 'SOLVENT', smiles: 'O', mw: 18.02, clogp: -1.4, meltingPointC: 0, ph: 7.0, densityGml: 1.0, tags: ['aqueous_water', 'hygroscopic'] },
];

export const CONDITION_TIER_PRESETS: Record<
  CompatConditionTier,
  { label: string; shortLabel: string; badge: string; desc: string; defaults: Partial<CompatConditionConfig> }
> = {
  NOMINAL: {
    label: 'Nominal / Baseline (GOOD / SAFE)',
    shortLabel: 'Nominal',
    badge: 'CONTROL ARM',
    desc: 'Standard bench or storage window (25 °C, 60% RH, neutral pH 7.0, gentle mixing).',
    defaults: { tempC: 25, rhPct: 60, ph: 7.0, contactTimeDays: 14, shearRpm: 100, uvExposure: false, peroxideSpike: false, metalSpike: false, blankCalibrated: true, siteVerified: true },
  },
  ELEVATED: {
    label: 'Elevated / Stress (MODERATE / ELEVATED)',
    shortLabel: 'Elevated',
    badge: 'PERTURBATION',
    desc: 'Deliberate ICH intermediate stress (40 °C, 75% RH, mild pH shift, higher shear) to uncover hidden risks.',
    defaults: { tempC: 40, rhPct: 75, ph: 5.5, contactTimeDays: 30, shearRpm: 400, uvExposure: false, peroxideSpike: false, metalSpike: false, blankCalibrated: true, siteVerified: true },
  },
  ACCELERATED: {
    label: 'Accelerated / Boundary (SEVERE / EXTREME)',
    shortLabel: 'Accelerated',
    badge: 'FORCED DEG',
    desc: 'High-stress forced degradation (60 °C, 85% RH, UV light, peroxide/metal spiking, high RPM).',
    defaults: { tempC: 60, rhPct: 85, ph: 2.5, contactTimeDays: 90, shearRpm: 1200, uvExposure: true, peroxideSpike: true, metalSpike: false, blankCalibrated: true, siteVerified: true },
  },
  OUT_OF_SCOPE: {
    label: 'Refusal / Out-of-Scope (INVALID / UNVERIFIED)',
    shortLabel: 'Out-of-Scope',
    badge: 'SAFETY GATE',
    desc: 'Blocks simulation when critical metadata (temperature, blank calibration, or site verification) is missing or unsafe.',
    defaults: { tempC: null, rhPct: 95, ph: 15, contactTimeDays: 0, shearRpm: 0, uvExposure: false, peroxideSpike: false, metalSpike: false, blankCalibrated: false, siteVerified: false },
  },
};

export function compatUnitToMg(amount: number, unit: CompatUnit, densityGml = 1.0): number {
  const a = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const d = Number.isFinite(densityGml) && densityGml > 0 ? densityGml : 1.0;
  switch (unit) {
    case 'mg': return a;
    case 'g': return a * 1000;
    case 'ug': return a / 1000;
    case 'mL': return a * d * 1000;
    case 'uL': return a * d;
    default: return a;
  }
}

export function detectFunctionalGroups(name: string, smiles: string, extraTags: string[] = []): string[] {
  const groups = new Set<string>(extraTags);
  const s = (smiles || '').trim();
  const low = (name || '').toLowerCase();

  // Name-based excipient class cues
  if (/lactose|dextrose|glucose|maltose|fructose|reducing/.test(low)) groups.add('reducing_sugar');
  if (/carbonate|bicarbonate|nahco3|caco3|mgo|naoh|tromethamine|tris\b/.test(low)) {
    groups.add('alkaline_carbonate');
    groups.add('alkaline_basic');
  }
  if (/stearate|mgst|mg\s*st/.test(low)) {
    groups.add('metal_salt');
    groups.add('alkaline_basic');
  }
  if (/peg\b|polyethylene glycol|tween|polysorbate|povidone|pvp|crospovidone|poloxamer/.test(low)) groups.add('peroxide_prone');
  if (/ascorb|tocopherol|bht|bha|glutathione|cysteine|metabisulfite/.test(low)) groups.add('antioxidant');
  if (/water|pbs|buffer|sgf|fassif|fessif/.test(low)) groups.add('aqueous_water');
  if (/hygroscop|glycerol|sorbitol|lactose|pvp|peg|citric/.test(low)) groups.add('hygroscopic');
  if (/lauryl sulfate|sls|sds|docusate|oleate|anionic surfactant/.test(low)) groups.add('anionic_surfactant');
  if (/silica|aerosil|cab-o-sil|talc|kaolin|bentonite|clay/.test(low)) groups.add('silica_adsorbent');
  if (/penicillin|amoxicillin|cephalosporin|carbapenem|lactam/.test(low)) groups.add('beta_lactam');

  // SMILES-based deterministic detection
  if (s) {
    if (/C\(=O\)O(?:$|[).\]])|OC\(=O\)(?:$|[).\]])/.test(s)) groups.add('carboxylic_acid');
    if (/C\(=O\)O[A-Za-z0-9]/.test(s)) groups.add('ester_lactone');
    if (/C\(=O\)N/.test(s)) groups.add('amide');
    if (/c\d+.*\(O\)|c\d+O(?:$|[).\]])/.test(s)) groups.add('phenol_catechol');
    if (/\(O\)c\(O\)|c1ccc\(O\)c\(O\)|c\(O\)c\(O\)/.test(s)) groups.add('catechol');
    if (/O[H]|\(O\)|CO\b|CCO/.test(s)) groups.add('alcohol_oh');
    if (/S(?:$|[).\]])|SH|CSC|CSSC/.test(s)) groups.add('thiol_sulfide');
    if (/C=O|C\(=O\)[C]/.test(s)) groups.add('aldehyde_ketone');
    if (/C=C|\/C=C\\/.test(s)) groups.add('alkene');
    if (/C=CC\(=O\)|C=C\/C\(=O\)|\/C=C\/C\(=O\)|C\(=O\)C=C/.test(s)) groups.add('michael_acceptor');
    if (/OCO|OC\(.*\)O/.test(s)) groups.add('acetal');
    if (/COC|CCO[C]/.test(s)) groups.add('ether');
    if (/c1|c2/.test(s)) groups.add('aromatic');
    if (/N1C\(=O\)C\d?C1/.test(s)) groups.add('beta_lactam');

    // Primary / secondary amine (exclude amides, nitros, nitriles)
    const stripped = s
      .replace(/C\(=O\)N[A-Za-z0-9]*/g, '')
      .replace(/\[N\+\]\(=O\)\[O-\]/g, '')
      .replace(/N\(=O\)=O/g, '')
      .replace(/C#N/g, '');
    if (/NH2|\bN\b|CN|NC/.test(stripped)) groups.add('amine');
    if (/\[(?:Na|K|Ca|Mg|Zn|Fe)\+/.test(s)) groups.add('metal_salt');
  }

  return Array.from(groups);
}

export function normalizeMixtureComponents(components: CompatComponent[]): CompatComponent[] {
  const withMass = components.map((c) => {
    const massMg = compatUnitToMg(c.amount, c.unit, c.densityGml);
    const mw = c.mw > 0 ? c.mw : 200;
    const molesMmol = massMg / mw;
    return {
      ...c,
      massMg,
      molesMmol,
      functionalGroups: detectFunctionalGroups(c.name, c.smiles, c.functionalGroups),
    };
  });
  const totalMass = withMass.reduce((s, c) => s + c.massMg, 0);
  return withMass.map((c) => ({
    ...c,
    wtPct: totalMass > 0 ? (c.massMg / totalMass) * 100 : 0,
  }));
}

export function validateConditionAndMixture(
  components: CompatComponent[],
  condition: CompatConditionConfig
): string[] {
  const reasons: string[] = [];
  if (condition.tier === 'OUT_OF_SCOPE') {
    reasons.push('Condition tier is explicitly set to Out-of-Scope / Refusal Gate.');
  }
  if (components.length < 2) {
    reasons.push('Mixture requires at least 2 components to evaluate pairwise compatibility.');
  }
  const totalMass = components.reduce((s, c) => s + compatUnitToMg(c.amount, c.unit, c.densityGml), 0);
  if (totalMass <= 0) {
    reasons.push('Total mixture mass is 0 mg — enter valid amounts (> 0) for components.');
  }
  if (condition.tempC === null || !Number.isFinite(condition.tempC)) {
    reasons.push('Missing incubation/storage temperature (°C).');
  } else if (condition.tempC < -20 || condition.tempC > 150) {
    reasons.push(`Temperature ${condition.tempC} °C is outside validated lab range (-20 to 150 °C).`);
  }
  if (condition.rhPct === null || !Number.isFinite(condition.rhPct) || condition.rhPct < 0 || condition.rhPct > 100) {
    reasons.push('Relative humidity (RH%) must be between 0% and 100%.');
  }
  if (condition.ph === null || !Number.isFinite(condition.ph) || condition.ph < 0 || condition.ph > 14) {
    reasons.push('Medium pH must be between 0.0 and 14.0.');
  }
  if (!Number.isFinite(condition.contactTimeDays) || condition.contactTimeDays <= 0) {
    reasons.push('Contact time must be > 0 days.');
  }
  if (!condition.blankCalibrated) {
    reasons.push('Analytical blank / baseline is marked UNCALIBRATED.');
  }
  if (!condition.siteVerified) {
    reasons.push('Study condition metadata / site is marked UNVERIFIED.');
  }
  return reasons;
}

function evaluatePair(
  a: CompatComponent,
  b: CompatComponent,
  cond: CompatConditionConfig
): PairwiseInteraction {
  const ga = new Set(a.functionalGroups);
  const gb = new Set(b.functionalGroups);
  const hasBoth = (x: string, y: string) => (ga.has(x) && gb.has(y)) || (ga.has(y) && gb.has(x));
  const either = (x: string) => ga.has(x) || gb.has(x);

  const tempC = cond.tempC ?? 25;
  const rh = cond.rhPct ?? 60;
  const ph = cond.ph ?? 7.0;
  const days = Math.max(1, cond.contactTimeDays || 14);

  // Stoichiometric contact weight: peaks at 1:1 mass ratio, tapers at extreme dilutions
  const minWt = Math.min(a.wtPct, b.wtPct);
  const maxWt = Math.max(a.wtPct, b.wtPct);
  const ratioBalance = maxWt > 0 ? Math.min(1, (minWt / maxWt) * 1.4 + 0.25) : 0.5;
  const envMult =
    (tempC >= 55 ? 1.45 : tempC >= 38 ? 1.2 : 1.0) *
    (rh >= 75 ? 1.25 : rh >= 65 ? 1.1 : 1.0) *
    (days >= 60 ? 1.25 : days >= 28 ? 1.1 : 1.0);

  let rawRisk = 4; // baseline physical contact
  const rules: string[] = [];
  const mechs: string[] = [];
  const mits: string[] = [];

  if (hasBoth('amine', 'reducing_sugar')) {
    rawRisk += 52;
    rules.push('MAILLARD_BROWNING');
    mechs.push('Primary/secondary amine reacts with reducing sugar carbonyl (Maillard condensation/browning).');
    mits.push('Replace lactose/dextrose with non-reducing MCC or D-mannitol; keep RH < 50%.');
  }
  if (hasBoth('ester_lactone', 'alkaline_basic') || (either('ester_lactone') && ph >= 8.2)) {
    rawRisk += 40;
    rules.push('ESTER_ALKALINE_HYDROLYSIS');
    mechs.push('Alkaline microenvironment accelerates nucleophilic hydrolysis of ester/lactone bond.');
    mits.push('Buffer near pH 4.5–6.5 or substitute neutral filler; minimize residual moisture.');
  }
  if (
    (hasBoth('phenol_catechol', 'peroxide_prone') || hasBoth('thiol_sulfide', 'peroxide_prone') || hasBoth('alkene', 'peroxide_prone')) &&
    !either('antioxidant')
  ) {
    rawRisk += 36;
    rules.push('PEROXIDE_OXIDATION');
    mechs.push('Trace hydroperoxides in PEG/Tween/PVP oxidize phenolic, thiol, or unsaturated moieties.');
    mits.push('Add 0.05–0.1% w/w antioxidant (ascorbic acid/BHT/tocopherol) and purge headspace with N2.');
  }
  if (hasBoth('carboxylic_acid', 'alkaline_carbonate')) {
    rawRisk += 46;
    rules.push('ACID_BASE_EFFERVESCENCE');
    mechs.push('Carboxylic acid + carbonate triggers salt disproportionation and CO2 gas evolution.');
    mits.push('Avoid carbonate excipients or separate layers via barrier coating.');
  }
  if ((hasBoth('carboxylic_acid', 'metal_salt') || hasBoth('amine', 'metal_salt')) && either('alkaline_basic')) {
    rawRisk += 28;
    rules.push('METAL_STEARATE_SHIFT');
    mechs.push('Surface alkaline metal salt (e.g., Mg stearate) induces salt displacement or hydrolysis.');
    mits.push('Limit Mg stearate ≤ 0.5–1% w/w or switch to sodium stearyl fumarate.');
  }
  if ((either('ester_lactone') || either('amide')) && ph <= 2.8) {
    rawRisk += 26;
    rules.push('ACID_HYDROLYSIS');
    mechs.push('Strong acidic medium (pH ≤ 2.8) promotes acid-catalyzed hydrolytic cleavage.');
    mits.push('Consider enteric protection or adjust formulation microenvironment pH.');
  }
  if (cond.uvExposure && (either('phenol_catechol') || either('aldehyde_ketone') || either('alkene'))) {
    rawRisk += 24;
    rules.push('PHOTODEGRADATION');
    mechs.push('UV exposure excites chromophoric carbonyl/phenolic bonds causing photo-oxidation.');
    mits.push('Package in amber glass/opaque blister per ICH Q1B photostability guidance.');
  }
  if ((cond.peroxideSpike || cond.metalSpike) && (either('phenol_catechol') || either('thiol_sulfide') || either('antioxidant'))) {
    rawRisk += cond.peroxideSpike && cond.metalSpike ? 38 : 24;
    rules.push(cond.peroxideSpike ? 'FORCED_PEROXIDE_STRESS' : 'METAL_CATALYZED_OXIDATION');
    mechs.push('Radical/metal-catalyzed redox chain degradation accelerates impurity formation.');
    mits.push('Use chelating agent (EDTA 0.05%) and low-peroxide compendial grade excipients.');
  }
  if (hasBoth('hygroscopic', 'aqueous_water') || (either('hygroscopic') && rh >= 75)) {
    rawRisk += 16;
    rules.push('MOISTURE_SORPTION_CAKING');
    mechs.push('High RH sorption creates liquid bridges, caking, and lowers local Tg.');
    mits.push('Use desiccant packaging and maintain ambient RH ≤ 45% during processing.');
  }
  if (Math.min(a.meltingPointC, b.meltingPointC) > 25 && Math.abs(a.meltingPointC - b.meltingPointC) <= 35 && tempC >= Math.min(a.meltingPointC, b.meltingPointC) - 25) {
    rawRisk += 20;
    rules.push('EUTECTIC_DEPRESSION');
    mechs.push('Similar/low melting points near storage T°C promote eutectic softening and tackiness.');
    mits.push('Verify DSC onset shift experimentally; consider high-Tg carrier dispersion.');
  }
  if (cond.shearRpm >= 800 && (a.role === 'NANOCARRIER' || b.role === 'NANOCARRIER')) {
    rawRisk += 14;
    rules.push('SHEAR_AGGREGATION');
    mechs.push('High mechanical shear risks Ostwald ripening, coalescence, or drug expulsion.');
    mits.push('Optimize homogenization RPM/time and verify PDI/zeta potential after stress.');
  }
  if (hasBoth('michael_acceptor', 'amine') || hasBoth('michael_acceptor', 'thiol_sulfide')) {
    rawRisk += 44;
    rules.push('MICHAEL_ACCEPTOR_ADDITION');
    mechs.push('Conjugate 1,4-addition between α,β-unsaturated carbonyl (Michael acceptor) and amine/thiol nucleophile.');
    mits.push('Eliminate nucleophilic excipients or protect reactive carbonyl under dry low-T storage.');
  }
  if (hasBoth('anionic_surfactant', 'amine') && ph <= 8.0) {
    rawRisk += 30;
    rules.push('ANIONIC_CATIONIC_ION_PAIR');
    mechs.push('Anionic surfactant (e.g., SLS) forms poorly soluble ion-pair precipitate with protonated amine API.');
    mits.push('Switch to non-ionic surfactant (Tween 80, Poloxamer 188) or adjust pH above amine pKa.');
  }
  if ((either('catechol') || either('phenol_catechol')) && (either('alkaline_basic') || ph >= 7.8)) {
    rawRisk += 34;
    rules.push('CATECHOL_ALKALINE_AUTOXIDATION');
    mechs.push('Phenolate/catecholate ions undergo rapid O₂ autoxidation to quinones/polymers at alkaline pH.');
    mits.push('Buffer below pH 6.0 and include chelating antioxidant (EDTA + ascorbic acid).');
  }
  if (hasBoth('ester_lactone', 'alcohol_oh') && (a.role === 'SOLVENT' || b.role === 'SOLVENT') && (tempC >= 38 || ph <= 3.5 || ph >= 7.8)) {
    rawRisk += 22;
    rules.push('TRANSESTERIFICATION_ALCOHOL');
    mechs.push('Alcohol solvent (ethanol/PG/PEG) promotes slow transesterification of ester/lactone APIs.');
    mits.push('Minimize alcoholic co-solvent fraction and monitor ethyl/propyl ester adducts by LC-MS.');
  }
  if (either('acetal') && ph <= 2.5) {
    rawRisk += 36;
    rules.push('ACETAL_ETHER_CLEAVAGE');
    mechs.push('Strong acidic pH (≤ 2.5) cleaves acid-labile acetal/ketal glycosidic linkages.');
    mits.push('Use alkaline stabilizer or enteric coating to shield from gastric fluid.');
  }
  if (either('amide') && (ph >= 9.0 || (either('alkaline_basic') && tempC >= 45))) {
    rawRisk += 24;
    rules.push('IMIDE_AMIDE_RING_OPENING');
    mechs.push('Strong alkaline microenvironment at elevated T°C hydrolyzes amide/cyclic imide bonds.');
    mits.push('Maintain neutral/weakly acidic pH (5.0–7.0) and exclude strongly basic fillers.');
  }
  if (either('antioxidant') && (cond.peroxideSpike || cond.metalSpike)) {
    rawRisk += 28;
    rules.push('REDUCING_OXIDIZING_REDOX');
    mechs.push('Rapid sacrificial depletion of antioxidant/reducing agent under peroxide or metal stress.');
    mits.push('Increase antioxidant headspace protection (N₂ purge) and verify peroxide value of excipients.');
  }
  if (either('beta_lactam') && (either('aqueous_water') || rh >= 70 || ph <= 4.0 || ph >= 8.0)) {
    rawRisk += 48;
    rules.push('BETA_LACTAM_HYDROLYSIS');
    mechs.push('Strained β-lactam ring rapidly hydrolyzes in moisture or off-neutral pH.');
    mits.push('Formulate as dry powder for reconstitution with desiccant blister packaging.');
  }
  if (either('silica_adsorbent') && Math.min(a.wtPct, b.wtPct) <= 10 && (a.role === 'API' || b.role === 'API')) {
    rawRisk += 18;
    rules.push('SILICA_SURFACE_ADSORPTION');
    mechs.push('High-surface-area silica/clay can irreversibly adsorb low-dose lipophilic API, lowering assay recovery.');
    mits.push('Verify HPLC extraction recovery (≥ 98%) with organic modifier during method validation.');
  }

  const finalRisk = Math.round(Math.max(0, Math.min(100, rawRisk * ratioBalance * envMult)));
  const compatScore = Math.max(0, Math.min(100, 100 - finalRisk));
  const severity: PairwiseInteraction['severity'] =
    finalRisk >= 65 ? 'INCOMPATIBLE' : finalRisk >= 40 ? 'SEVERE' : finalRisk >= 18 ? 'MODERATE' : 'SAFE';

  return {
    aId: a.id,
    bId: b.id,
    aName: a.name,
    bName: b.name,
    riskScore: finalRisk,
    compatScore,
    severity,
    rulesTriggered: rules.length ? rules : ['BASELINE_COMPATIBLE'],
    mechanism: mechs.length
      ? mechs.join(' ')
      : 'No strong reactive functional-group mismatch detected under the selected condition tier.',
    mitigation: mits.length
      ? mits.join(' ')
      : 'Maintain standard ICH Q1A storage and confirm with baseline HPLC + DSC/FTIR.',
    stoichWeight: Number(ratioBalance.toFixed(2)),
  };
}

function gaussian(x: number, mu: number, sigma: number, amp: number): number {
  const z = (x - mu) / Math.max(1e-6, sigma);
  return amp * Math.exp(-0.5 * z * z);
}

interface PeakSpec {
  mu: number;
  sigma: number;
  depth: number;
  bond: string;
  intensity: FtirAssignmentRow['intensity'];
  groupKey: string;
  compName: string;
}

function simulateFtir(
  components: CompatComponent[],
  pairwise: PairwiseInteraction[]
): { curve: FtirCurvePoint[]; table: FtirAssignmentRow[] } {
  const allRules = new Set(pairwise.flatMap((p) => p.rulesTriggered));
  const peaks: PeakSpec[] = [];

  for (const c of components) {
    const g = new Set(c.functionalGroups);
    const w = Math.max(0.25, Math.min(1.0, c.wtPct / 50));
    if (g.has('alcohol_oh') || g.has('phenol_catechol') || g.has('aqueous_water')) {
      peaks.push({ mu: 3360, sigma: 110, depth: 34 * w, bond: 'O–H stretch (H-bonded)', intensity: 'Broad', groupKey: 'oh', compName: c.name });
    }
    if (g.has('amine')) {
      peaks.push({ mu: 3290, sigma: 45, depth: 24 * w, bond: 'N–H stretch', intensity: 'Medium', groupKey: 'nh', compName: c.name });
    }
    if (g.has('alkene') || g.has('aromatic')) {
      peaks.push({ mu: 3040, sigma: 28, depth: 12 * w, bond: 'sp² =C–H stretch', intensity: 'Weak', groupKey: 'ch_ar', compName: c.name });
    }
    peaks.push({ mu: 2925, sigma: 32, depth: 22 * w, bond: 'sp³ C–H stretch', intensity: 'Medium', groupKey: 'ch', compName: c.name });
    if (g.has('carboxylic_acid') || g.has('ester_lactone') || g.has('aldehyde_ketone') || g.has('amide')) {
      const mu = g.has('ester_lactone') ? 1735 : g.has('carboxylic_acid') ? 1705 : g.has('amide') ? 1650 : 1685;
      peaks.push({ mu, sigma: 24, depth: 42 * w, bond: 'C=O carbonyl stretch', intensity: 'Strong', groupKey: 'co', compName: c.name });
    }
    if (g.has('aromatic')) {
      peaks.push({ mu: 1515, sigma: 22, depth: 26 * w, bond: 'Aromatic C=C skeletal', intensity: 'Medium', groupKey: 'cc_ar', compName: c.name });
    }
    if (g.has('alkaline_carbonate')) {
      peaks.push({ mu: 1410, sigma: 36, depth: 30 * w, bond: 'CO₃²⁻ asymmetric stretch', intensity: 'Strong', groupKey: 'co3', compName: c.name });
    }
    if (g.has('ether') || g.has('ester_lactone') || g.has('reducing_sugar')) {
      peaks.push({ mu: 1120, sigma: 35, depth: 32 * w, bond: 'C–O–C / C–O stretch', intensity: 'Strong', groupKey: 'coc', compName: c.name });
    }
    if (g.has('sulfate')) {
      peaks.push({ mu: 1218, sigma: 24, depth: 30 * w, bond: 'S=O sulfate stretch', intensity: 'Strong', groupKey: 'so', compName: c.name });
    }
  }

  // Deduplicate similar peaks keeping strongest per component/group
  const assignments: FtirAssignmentRow[] = [];
  const shiftedPeaks: Array<{ mu: number; sigma: number; depth: number }> = [];

  for (const pk of peaks.slice(0, 14)) {
    let shift = 0;
    let sigmaMult = 1.0;
    let depthMult = 1.0;
    let status: FtirAssignmentRow['status'] = 'UNCHANGED';
    let note = 'Characteristic band retained; no significant reactive shift predicted.';

    if (pk.groupKey === 'nh' && allRules.has('MAILLARD_BROWNING')) {
      shift = -28; depthMult = 0.6; sigmaMult = 1.45; status = 'DIMINISHED';
      note = 'Predicted N–H depletion due to Maillard condensation with reducing sugar.';
    } else if (pk.groupKey === 'co' && (allRules.has('ESTER_ALKALINE_HYDROLYSIS') || allRules.has('ACID_HYDROLYSIS'))) {
      shift = -18; depthMult = 0.72; sigmaMult = 1.3; status = 'SHIFTED';
      note = 'Carbonyl band shifts lower & weakens under hydrolytic cleavage stress.';
    } else if (pk.groupKey === 'oh' && (allRules.has('PEROXIDE_OXIDATION') || allRules.has('MOISTURE_SORPTION_CAKING'))) {
      shift = -35; sigmaMult = 1.35; status = 'BROADENED';
      note = 'Hydrogen-bonding broadening from moisture sorption or oxidative OH formation.';
    } else if (pk.groupKey === 'co3' && allRules.has('ACID_BASE_EFFERVESCENCE')) {
      shift = -15; depthMult = 0.55; status = 'DIMINISHED';
      note = 'Carbonate band decreases as acid–base reaction releases CO₂.';
    } else if (pk.groupKey === 'co' && allRules.has('EUTECTIC_DEPRESSION')) {
      shift = -8; sigmaMult = 1.15; status = 'SHIFTED';
      note = 'Minor intermolecular H-bond shift consistent with eutectic mixing.';
    }

    shiftedPeaks.push({ mu: pk.mu + shift, sigma: pk.sigma * sigmaMult, depth: pk.depth * depthMult });
    assignments.push({
      wavenumberCm1: Math.round(pk.mu),
      shiftedWavenumberCm1: Math.round(pk.mu + shift),
      deltaCm1: Math.round(shift),
      componentName: pk.compName,
      bondGroup: pk.bond,
      intensity: pk.intensity,
      status,
      interpretation: note,
    });
  }

  // Add emergent Maillard imine / peroxide carbonyl band when triggered
  if (allRules.has('MAILLARD_BROWNING')) {
    shiftedPeaks.push({ mu: 1622, sigma: 20, depth: 20 });
    assignments.push({
      wavenumberCm1: 0,
      shiftedWavenumberCm1: 1622,
      deltaCm1: 0,
      componentName: 'Reaction Product',
      bondGroup: 'C=N Schiff base / imine',
      intensity: 'Medium',
      status: 'NEW_BAND',
      interpretation: 'Emergent Maillard condensation band expected near 1620–1635 cm⁻¹.',
    });
  }
  if (allRules.has('PEROXIDE_OXIDATION')) {
    shiftedPeaks.push({ mu: 1712, sigma: 22, depth: 14 });
    assignments.push({
      wavenumberCm1: 0,
      shiftedWavenumberCm1: 1712,
      deltaCm1: 0,
      componentName: 'Degradant (Est.)',
      bondGroup: 'Oxidative C=O / quinone',
      intensity: 'Weak',
      status: 'NEW_BAND',
      interpretation: 'Potential oxidative carbonyl/quinone peak growth under peroxide stress.',
    });
  }

  const curve: FtirCurvePoint[] = [];
  for (let wn = 4000; wn >= 400; wn -= 20) {
    let dropIdeal = 0;
    let dropMix = 0;
    for (const pk of peaks.slice(0, 14)) dropIdeal += gaussian(wn, pk.mu, pk.sigma, pk.depth);
    for (const pk of shiftedPeaks) dropMix += gaussian(wn, pk.mu, pk.sigma, pk.depth);
    curve.push({
      wavenumber: wn,
      idealT: Number(Math.max(8, Math.min(99, 96 - dropIdeal * 0.72)).toFixed(1)),
      mixtureT: Number(Math.max(6, Math.min(99, 96 - dropMix * 0.72)).toFixed(1)),
    });
  }

  assignments.sort((a, b) => (b.shiftedWavenumberCm1 || b.wavenumberCm1) - (a.shiftedWavenumberCm1 || a.wavenumberCm1));
  return { curve, table: assignments };
}

function simulateDsc(
  components: CompatComponent[],
  pairwise: PairwiseInteraction[],
  cond: CompatConditionConfig,
  dscObservedShiftC: number | null
): { curve: DscCurvePoint[]; table: DscTempRow[]; eutecticDeltaTmC: number } {
  const maxRisk = pairwise.length ? Math.max(...pairwise.map((p) => p.riskScore)) : 0;
  const allRules = new Set(pairwise.flatMap((p) => p.rulesTriggered));
  const solids = components.filter((c) => c.meltingPointC >= 30 && c.meltingPointC <= 290);
  const totalSolidMoles = solids.reduce((s, c) => s + Math.max(1e-6, c.molesMmol), 0);
  const R_GAS = 8.31446; // J mol-1 K-1
  const DEFAULT_DH_FUSION = 25000; // typical organic API/excipient ΔHf ≈ 25 kJ/mol

  // Real Schröder–van Laar eutectic depression for each solid: 1/Tmix = 1/Tm - (R/ΔHf)*ln(x_i)
  const svlShiftById = new Map<string, number>();
  let primarySvlShift = 0;
  for (const c of solids) {
    if (solids.length < 2 || totalSolidMoles <= 0) {
      svlShiftById.set(c.id, 0);
      continue;
    }
    const xi = Math.max(0.08, Math.min(0.999, c.molesMmol / totalSolidMoles));
    const tmK = c.meltingPointC + 273.15;
    const invTmix = (1 / tmK) - (R_GAS / DEFAULT_DH_FUSION) * Math.log(xi);
    const tMixC = (1 / Math.max(1e-4, invTmix)) - 273.15;
    const delta = Math.max(-35, Math.min(0, tMixC - c.meltingPointC));
    svlShiftById.set(c.id, delta);
    if (c.role === 'API' || primarySvlShift === 0) primarySvlShift = delta;
  }

  const autoShift =
    dscObservedShiftC != null
      ? dscObservedShiftC
      : primarySvlShift - (maxRisk / 100) * 6.5 - (allRules.has('EUTECTIC_DEPRESSION') ? 4.0 : 0);

  const curve: DscCurvePoint[] = [];
  for (let t = 25; t <= 300; t += 2.5) {
    let ideal = 0;
    let mix = 0;

    for (const c of solids) {
      const w = Math.max(0.2, c.wtPct / 100);
      const amp = -10.5 * w;
      const sigma = 4.2 + (c.role === 'NANOCARRIER' ? 2.5 : 0);
      ideal += gaussian(t, c.meltingPointC, sigma, amp);

      const svlShift = svlShiftById.get(c.id) ?? 0;
      const chemShift = dscObservedShiftC != null ? dscObservedShiftC : -(maxRisk / 100) * 6.5;
      const shiftedTm = Math.max(30, c.meltingPointC + svlShift * 0.65 + chemShift * (c.role === 'API' ? 1.0 : 0.4));
      const broaden = sigma * (1 + (maxRisk / 100) * 0.75);
      mix += gaussian(t, shiftedTm, broaden, amp * (1 - (maxRisk / 100) * 0.25));
    }

    // Residual moisture loss endotherm around 85-100 °C
    if ((cond.rhPct ?? 60) >= 65 || components.some((c) => c.functionalGroups.includes('hygroscopic'))) {
      const mAmp = -2.2 * Math.min(1.5, (cond.rhPct ?? 60) / 70);
      ideal += gaussian(t, 92, 12, mAmp * 0.5);
      mix += gaussian(t, 95, 14, mAmp);
    }

    // Forced exothermic degradation event above 220 °C for severe/incompatible mixtures
    if (maxRisk >= 45 || cond.tier === 'ACCELERATED') {
      const exoT = allRules.has('MAILLARD_BROWNING') ? 195 : 238;
      mix += gaussian(t, exoT, 16, 4.2 * (maxRisk / 100 + 0.2));
    }

    curve.push({
      tempC: Number(t.toFixed(1)),
      idealHeatFlow: Number(ideal.toFixed(2)),
      mixtureHeatFlow: Number(mix.toFixed(2)),
    });
  }

  // Temperature-by-temperature table every 25 °C plus key thermal peak rows
  const checkpoints = [25, 50, 75, 95, 120, 145, 170, 195, 220, 245, 270, 295];
  const table: DscTempRow[] = checkpoints.map((temp) => {
    const pt = curve.reduce((best, cur) => (Math.abs(cur.tempC - temp) < Math.abs(best.tempC - temp) ? cur : best), curve[0]);
    const delta = pt.mixtureHeatFlow - pt.idealHeatFlow;
    const hitSolid = solids.find((s) => Math.abs(s.meltingPointC - temp) <= 18);
    let event = 'Baseline';
    let interp = 'Thermal baseline stable; no significant enthalpic transition predicted.';
    if (pt.mixtureHeatFlow <= -1.2 && hitSolid) {
      event = 'Endotherm (Melt)';
      interp = `${hitSolid.name} melting endotherm (est. ΔTm ≈ ${autoShift.toFixed(1)} °C).`;
    } else if (temp >= 85 && temp <= 105 && pt.mixtureHeatFlow <= -0.7) {
      event = 'Desolvation / Moisture';
      interp = 'Broad low-T endotherm indicative of adsorbed/crystal water loss.';
    } else if (pt.mixtureHeatFlow >= 0.8) {
      event = 'Exotherm (Degrad.)';
      interp = 'Potential exothermic decomposition / Maillard-like reaction onset — confirm by wet-lab DSC.';
    } else if (Math.abs(delta) >= 0.9) {
      event = 'Thermal Shift';
      interp = `Heat-flow deviation (${delta >= 0 ? '+' : ''}${delta.toFixed(2)} mW) relative to ideal physical mixture.`;
    }
    return {
      tempC: temp,
      idealMw: pt.idealHeatFlow,
      mixtureMw: pt.mixtureHeatFlow,
      deltaMw: Number(delta.toFixed(2)),
      event,
      interpretation: interp,
    };
  });

  return { curve, table, eutecticDeltaTmC: Number(primarySvlShift.toFixed(1)) };
}

function computeBiostats(
  pairwise: PairwiseInteraction[],
  cond: CompatConditionConfig,
  overallScore: number,
  hplcOverride: number | null,
  arrheniusPoints: Array<{ id: string; tempC: number; timeDays: number; retentionPct: number }> = []
): CompatStatsSummary {
  const scores = pairwise.length ? pairwise.map((p) => p.compatScore) : [overallScore];
  const n = scores.length;
  const mean = scores.reduce((a, b) => a + b, 0) / n;
  const variance = n > 1 ? scores.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1) : 0;
  const sd = Math.sqrt(variance);
  const se = n > 1 ? sd / Math.sqrt(n) : 0;
  const ciHalf = 1.96 * se;

  const R_GAS = 8.31446;
  const tempC = cond.tempC ?? 25;
  const tempK = tempC + 273.15;
  const days = Math.max(1, cond.contactTimeDays || 14);

  // Check for real multi-temperature Arrhenius points (≥2 distinct temperatures)
  const validArr = arrheniusPoints.filter(
    (p) =>
      Number.isFinite(p.tempC) &&
      p.tempC >= -20 &&
      p.tempC <= 150 &&
      Number.isFinite(p.timeDays) &&
      p.timeDays > 0 &&
      Number.isFinite(p.retentionPct) &&
      p.retentionPct > 0 &&
      p.retentionPct < 100
  );
  const distinctTemps = new Set(validArr.map((p) => p.tempC));

  let eaKj = Number(Math.max(42, Math.min(115, 55 + (overallScore / 100) * 52)).toFixed(1));
  let kDay = Math.max(0.0001, ((Math.max(1, 100 - overallScore)) / 100) * 0.0065 * Math.exp(((eaKj * 1000) / R_GAS) * (1 / 298.15 - 1 / tempK)));
  let k25C = Math.max(0.00005, ((Math.max(1, 100 - overallScore)) / 100) * 0.0065);
  let arrheniusMode: 'MEASURED_OLS' | 'ESTIMATED_PROXY' = 'ESTIMATED_PROXY';
  let arrheniusR2: number | null = null;
  let arrheniusSlope: number | null = null;
  let arrheniusIntercept: number | null = null;
  let arrheniusPlot: Array<{ invTKx1000: number; tempC: number; lnK: number; kDay: number }> = [];

  if (validArr.length >= 2 && distinctTemps.size >= 2) {
    arrheniusPlot = validArr
      .map((p) => {
        const tK = p.tempC + 273.15;
        const k = Math.max(1e-7, -Math.log(p.retentionPct / 100) / p.timeDays);
        return {
          invTKx1000: Number(((1000 / tK)).toFixed(4)),
          tempC: p.tempC,
          lnK: Number(Math.log(k).toFixed(4)),
          kDay: Number(k.toFixed(6)),
        };
      })
      .sort((a, b) => a.invTKx1000 - b.invTKx1000);

    const olsArr = fitLinearOLS(
      arrheniusPlot.map((p) => p.invTKx1000 / 1000),
      arrheniusPlot.map((p) => p.lnK)
    );
    // ln(k) = ln(A) - (Ea/R) * (1/T)  =>  Ea = -slope * R / 1000 (kJ/mol)
    const computedEa = (-olsArr.slope * R_GAS) / 1000;
    if (Number.isFinite(computedEa) && computedEa > 0) {
      arrheniusMode = 'MEASURED_OLS';
      arrheniusSlope = Number(olsArr.slope.toFixed(1));
      arrheniusIntercept = Number(olsArr.intercept.toFixed(3));
      arrheniusR2 = Number(olsArr.r2.toFixed(4));
      eaKj = Number(Math.max(10, Math.min(220, computedEa)).toFixed(1));
      k25C = Math.max(1e-6, Math.exp(olsArr.intercept + olsArr.slope / 298.15));
      kDay = Math.max(1e-6, Math.exp(olsArr.intercept + olsArr.slope / tempK));
    }
  } else {
    // Generate directional proxy Arrhenius curve at 25 / 40 / 60 °C for visual reference
    arrheniusPlot = [60, 40, 25].map((tC) => {
      const tK = tC + 273.15;
      const k = Math.max(1e-6, k25C * Math.exp(((eaKj * 1000) / R_GAS) * (1 / 298.15 - 1 / tK)));
      return {
        invTKx1000: Number((1000 / tK).toFixed(4)),
        tempC: tC,
        lnK: Number(Math.log(k).toFixed(4)),
        kDay: Number(k.toFixed(6)),
      };
    });
  }

  const timePts = [0, 0.25, 0.5, 0.75, 1.0].map((f) => Number((days * f).toFixed(1)));
  const stressSeries = timePts.map((day, idx) => {
    let ret = 100 * Math.exp(-kDay * day);
    if (hplcOverride != null && idx === timePts.length - 1) {
      ret = Math.max(1, Math.min(100, hplcOverride));
    }
    ret = Number(Math.max(5, Math.min(100, ret)).toFixed(2));
    return { day, retentionPct: ret, logRetention: Number(Math.log(ret / 100).toFixed(4)) };
  });

  const ols = fitLinearOLS(
    stressSeries.map((pt) => pt.day),
    stressSeries.map((pt) => pt.retentionPct)
  );
  const projectedShelfLifeDays = Number(Math.min(1825, Math.max(1, Math.log(100 / 90) / Math.max(1e-5, k25C))).toFixed(0));
  const relUnc = arrheniusMode === 'MEASURED_OLS' && (arrheniusR2 ?? 0) >= 0.9 ? 0.18 : 0.38;
  const shelfLife25CLowDays = Math.max(1, Math.round(projectedShelfLifeDays * (1 - relUnc)));
  const shelfLife25CHighDays = Math.min(2500, Math.round(projectedShelfLifeDays * (1 + relUnc)));

  return {
    nPairs: n,
    meanScore: Number(mean.toFixed(1)),
    sdScore: Number(sd.toFixed(1)),
    minScore: Number(Math.min(...scores).toFixed(1)),
    maxScore: Number(Math.max(...scores).toFixed(1)),
    ci95Low: Number(Math.max(0, mean - ciHalf).toFixed(1)),
    ci95High: Number(Math.min(100, mean + ciHalf).toFixed(1)),
    stressSeries,
    linearitySlope: Number(ols.slope.toFixed(4)),
    linearityIntercept: Number(ols.intercept.toFixed(2)),
    linearityR2: Number(ols.r2.toFixed(4)),
    activationEnergyKjMol: eaKj,
    projectedShelfLifeDays,
    predictedAssayRetentionPct: stressSeries[stressSeries.length - 1].retentionPct,
    arrheniusMode,
    arrheniusR2,
    arrheniusSlope,
    arrheniusIntercept,
    arrheniusPlot,
    shelfLife25CLowDays,
    shelfLife25CHighDays,
  };
}

export function runCompatibilityStudy(params: {
  cs_id: string;
  label: string;
  components: CompatComponent[];
  condition: CompatConditionConfig;
  analytical: CompatAnalyticalInputs;
  locked?: boolean;
}): Module6Study {
  const components = normalizeMixtureComponents(params.components);
  const refusalReasons = validateConditionAndMixture(components, params.condition);
  const isInvalid = refusalReasons.length > 0;

  const pairwise: PairwiseInteraction[] = [];
  for (let i = 0; i < components.length; i++) {
    for (let j = i + 1; j < components.length; j++) {
      pairwise.push(evaluatePair(components[i], components[j], params.condition));
    }
  }

  const maxRisk = pairwise.length ? Math.max(...pairwise.map((p) => p.riskScore)) : 0;
  const avgCompat = pairwise.length ? pairwise.reduce((s, p) => s + p.compatScore, 0) / pairwise.length : 100;
  let overallScore = isInvalid ? 0 : Math.round(Math.max(0, Math.min(100, avgCompat * 0.55 + (100 - maxRisk) * 0.45)));

  // Wet-lab analytical override adjustment when user supplies measured HPLC / LC-MS
  if (!isInvalid && params.analytical.hplcRetentionPct != null) {
    const h = params.analytical.hplcRetentionPct;
    if (h < 85) overallScore = Math.min(overallScore, 42);
    else if (h < 95) overallScore = Math.min(overallScore, 72);
  }
  if (!isInvalid && params.analytical.lcmsDegradantPct != null && params.analytical.lcmsDegradantPct > 1.0) {
    overallScore = Math.max(0, overallScore - Math.round(Math.min(35, params.analytical.lcmsDegradantPct * 4)));
  }

  const verdict: CompatVerdict = isInvalid
    ? 'INVALID_OUT_OF_SCOPE'
    : overallScore >= 75
    ? 'COMPATIBLE'
    : overallScore >= 50
    ? 'CAUTION'
    : 'INCOMPATIBLE';

  const chemPenalty = pairwise.some((p) => p.rulesTriggered.some((r) => /MAILLARD|HYDROLYSIS|EFFERVESCENCE|OXIDATION/.test(r))) ? 25 : 0;
  const tempPenalty = (params.condition.tempC ?? 25) >= 55 ? 22 : (params.condition.tempC ?? 25) >= 38 ? 10 : 0;
  const procPenalty = (params.condition.rhPct ?? 60) >= 75 ? 16 : 0;
  const hasWetLab =
    params.analytical.hplcRetentionPct != null ||
    params.analytical.lcmsDegradantPct != null ||
    Boolean(params.analytical.pxrdObservation.trim()) ||
    Boolean(params.analytical.ftirObservedShift.trim()) ||
    params.analytical.dscObservedShiftC != null;

  const domainScores: CompatDomainScores = isInvalid
    ? { physicochemical: 0, molecularChemistry: 0, thermodynamics: 0, processEnvironment: 0, analyticalScreening: 0, biologicalPerformance: 0 }
    : {
        physicochemical: Math.round(Math.max(10, Math.min(100, overallScore + 4))),
        molecularChemistry: Math.round(Math.max(5, Math.min(100, 100 - maxRisk - chemPenalty * 0.35))),
        thermodynamics: Math.round(Math.max(10, Math.min(100, 100 - maxRisk * 0.55 - tempPenalty))),
        processEnvironment: Math.round(Math.max(10, Math.min(100, 100 - tempPenalty - procPenalty - (params.condition.uvExposure ? 12 : 0)))),
        analyticalScreening: Math.round(Math.max(10, Math.min(100, params.analytical.hplcRetentionPct != null ? params.analytical.hplcRetentionPct : overallScore - 4))),
        biologicalPerformance: Math.round(Math.max(15, Math.min(100, overallScore + (params.condition.tier === 'NOMINAL' ? 6 : -6)))),
      };

  const ftir = isInvalid ? { curve: [], table: [] } : simulateFtir(components, pairwise);
  const dsc = isInvalid
    ? { curve: [], table: [], eutecticDeltaTmC: 0 }
    : simulateDsc(components, pairwise, params.condition, params.analytical.dscObservedShiftC);
  const stats = isInvalid
    ? {
        nPairs: 0, meanScore: 0, sdScore: 0, minScore: 0, maxScore: 0, ci95Low: 0, ci95High: 0,
        stressSeries: [], linearitySlope: 0, linearityIntercept: 0, linearityR2: 0,
        activationEnergyKjMol: 0, projectedShelfLifeDays: 0, predictedAssayRetentionPct: 0,
        arrheniusMode: 'ESTIMATED_PROXY' as const,
        arrheniusR2: null,
        arrheniusSlope: null,
        arrheniusIntercept: null,
        arrheniusPlot: [],
        shelfLife25CLowDays: 0,
        shelfLife25CHighDays: 0,
      }
    : computeBiostats(
        pairwise,
        params.condition,
        overallScore,
        params.analytical.hplcRetentionPct,
        params.analytical.arrheniusPoints || []
      );

  // Calibrated uncertainty band shrinks with real measured wet-lab & multi-T Arrhenius data
  const wetLabEvidenceCount =
    (params.analytical.hplcRetentionPct != null ? 1 : 0) +
    (params.analytical.lcmsDegradantPct != null ? 1 : 0) +
    (params.analytical.dscObservedShiftC != null ? 1 : 0) +
    (params.analytical.pxrdObservation.trim() ? 1 : 0) +
    (params.analytical.ftirObservedShift.trim() ? 1 : 0);
  const hasCalibratedArr = stats.arrheniusMode === 'MEASURED_OLS' && (stats.arrheniusR2 ?? 0) >= 0.9;
  const scoreUncertainty = isInvalid
    ? 0
    : hasCalibratedArr && wetLabEvidenceCount >= 1
    ? 4
    : hasCalibratedArr || wetLabEvidenceCount >= 2
    ? 6
    : wetLabEvidenceCount === 1
    ? 9
    : 14;
  const confidenceTier: Module6Study['confidenceTier'] = isInvalid
    ? 'SCREENING'
    : scoreUncertainty <= 4
    ? 'CALIBRATED'
    : scoreUncertainty <= 9
    ? 'MODERATE'
    : 'SCREENING';

  const severePairs = pairwise.filter((p) => p.severity === 'INCOMPATIBLE' || p.severity === 'SEVERE');
  const conclusionSummary = isInvalid
    ? `Study ${params.cs_id} was halted by the Refusal / Out-of-Scope Safety Gate: ${refusalReasons.join(' ')}`
    : `${params.cs_id} (${components.length} components, ${params.condition.tier} tier @ ${params.condition.tempC} °C / ${params.condition.rhPct}% RH / ${params.condition.contactTimeDays} d) achieved a Compatibility Index of ${overallScore} ± ${scoreUncertainty}/100 (${verdict} · ${confidenceTier}). ${
        severePairs.length
          ? `${severePairs.length} high-risk pair(s) flagged (${severePairs.map((p) => `${p.aName} ↔ ${p.bName}`).join(', ')}).`
          : 'No severe chemical incompatibilities triggered in 20-rule screening.'
      } Arrhenius ${stats.arrheniusMode === 'MEASURED_OLS' ? `OLS (R² = ${stats.arrheniusR2})` : 'proxy'}: Ea = ${stats.activationEnergyKjMol} kJ/mol, t₉₀(25 °C) ≈ ${stats.projectedShelfLifeDays} d (${stats.shelfLife25CLowDays}–${stats.shelfLife25CHighDays} d), SvL ΔTm ≈ ${dsc.eutecticDeltaTmC} °C.`;

  const recommendations = isInvalid
    ? ['Resolve the listed out-of-scope / unverified metadata errors above and re-run the compatibility engine.']
    : Array.from(
        new Set(
          severePairs.length
            ? severePairs.map((p) => `${p.aName} ↔ ${p.bName}: ${p.mitigation}`)
            : ['Proceed to Module 7 (DoE Optimization) and execute baseline ICH Q1A accelerated stability (40 °C / 75% RH) with HPLC + DSC/FTIR confirmation.']
        )
      );

  return {
    cs_id: params.cs_id,
    label: params.label,
    timestamp: new Date().toISOString(),
    components,
    condition: params.condition,
    analytical: params.analytical,
    verdict,
    compatibilityScore: overallScore,
    scoreUncertainty,
    confidenceTier,
    eutecticDeltaTmC: dsc.eutecticDeltaTmC,
    refusalReasons,
    domainScores,
    pairwise,
    ftirCurve: ftir.curve,
    ftirTable: ftir.table,
    dscCurve: dsc.curve,
    dscTable: dsc.table,
    stats,
    conclusionSummary,
    recommendations,
    wetLabChecklist: [
      'Isothermal binary/ternary compatibility HPLC-PDA assay (t=0, 14, 30 days) [WET_LAB_REQUIRED]',
      'DSC heating scan (10 °C/min, 25–300 °C, N₂ purge) for ΔTm / new exotherm [WET_LAB_REQUIRED]',
      'ATR-FTIR overlay (4000–400 cm⁻¹, 4 cm⁻¹ resolution) vs. individual references [WET_LAB_REQUIRED]',
      'PXRD pattern check for polymorph conversion or amorphous halo [WET_LAB_REQUIRED]',
      'LC-MS impurity profiling if assay retention drops below 95% [WET_LAB_REQUIRED]',
    ],
    provenance: hasWetLab ? 'MIXED (ESTIMATED + WET-LAB)' : 'ESTIMATED / SIMULATED',
    locked_for_downstream: Boolean(params.locked),
  };
}

/**
 * Sync Module 6 study summary rows into legacy `ledger.m6: CompatibilityRow[]`
 * so downstream modules (M7–M18) remain 100% backward compatible.
 */
export function toLegacyCompatibilityRows(study: Module6Study): CompatibilityRow[] {
  if (!study.pairwise.length) return [];
  return study.pairwise.slice(0, 12).map((p, idx) => ({
    id: `${study.cs_id}-${idx + 1}`,
    excipient: `${p.aName} ↔ ${p.bName}`,
    ratio: `w=${p.stoichWeight}`,
    condition: `${study.condition.tier} (${study.condition.tempC ?? '—'}°C/${study.condition.rhPct ?? '—'}%RH)`,
    physicalObs: p.rulesTriggered.join(', '),
    assayRetentionPct: study.stats.predictedAssayRetentionPct || study.compatibilityScore,
    status: p.severity === 'SAFE' ? 'Compatible' : p.severity === 'MODERATE' ? 'Caution' : 'Incompatible',
    notes: p.mechanism,
  }));
}
