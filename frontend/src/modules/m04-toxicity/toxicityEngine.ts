import type {
  AdministrationRoute,
  CarrierType,
  FormulationExcipient,
  Module4Assessment,
  NanoConfig,
  NanoFactorCard,
  RiskLevel,
  StructuralAlertHit,
  ToxEndpointRow,
} from '../../types/module4';

export interface ExcipientPreset {
  id: string;
  name: string;
  category: FormulationExcipient['category'];
  fdaIidStatus: FormulationExcipient['fdaIidStatus'];
  hemolysisRisk: boolean;
  carpaRisk: boolean;
  irritationNote: string;
  maxOralMgHint: number;
  maxIvMgHint: number;
  defaultConcPct: number;
}

export const EXCIPIENT_CATALOG: ExcipientPreset[] = [
  { id: 'compritol', name: 'Compritol 888 ATO', category: 'Lipid', fdaIidStatus: 'GRAS', hemolysisRisk: false, carpaRisk: false, irritationNote: 'Biodegradable solid lipid matrix; generally well tolerated orally.', maxOralMgHint: 1200, maxIvMgHint: 50, defaultConcPct: 4.0 },
  { id: 'precirol', name: 'Precirol ATO 5', category: 'Lipid', fdaIidStatus: 'GRAS', hemolysisRisk: false, carpaRisk: false, irritationNote: 'Glyceryl distearate solid lipid; low mucosal toxicity.', maxOralMgHint: 1000, maxIvMgHint: 40, defaultConcPct: 3.0 },
  { id: 'lecithin', name: 'Soybean Lecithin', category: 'Lipid', fdaIidStatus: 'GRAS', hemolysisRisk: false, carpaRisk: false, irritationNote: 'Biocompatible phospholipid; screen soy allergy for parenteral use.', maxOralMgHint: 2500, maxIvMgHint: 500, defaultConcPct: 2.0 },
  { id: 'cholesterol', name: 'Cholesterol', category: 'Lipid', fdaIidStatus: 'GRAS', hemolysisRisk: false, carpaRisk: false, irritationNote: 'Bilayer stabilizer for liposomes/niosomes; safe at standard molar ratios.', maxOralMgHint: 400, maxIvMgHint: 120, defaultConcPct: 0.8 },
  { id: 'plga', name: 'PLGA (50:50)', category: 'Polymer', fdaIidStatus: 'FDA-IID', hemolysisRisk: false, carpaRisk: false, irritationNote: 'Hydrolyzes to lactic & glycolic acid; mild local acidity possible.', maxOralMgHint: 1500, maxIvMgHint: 300, defaultConcPct: 2.5 },
  { id: 'chitosan', name: 'Chitosan (Cationic)', category: 'Polymer', fdaIidStatus: 'CAUTION', hemolysisRisk: true, carpaRisk: false, irritationNote: 'Cationic charge enhances mucoadhesion but can trigger RBC aggregation IV.', maxOralMgHint: 600, maxIvMgHint: 10, defaultConcPct: 0.5 },
  { id: 'tween80', name: 'Polysorbate 80 (Tween 80)', category: 'Surfactant', fdaIidStatus: 'FDA-IID', hemolysisRisk: true, carpaRisk: true, irritationNote: 'CARPA hypersensitivity & complement activation risk on IV bolus.', maxOralMgHint: 400, maxIvMgHint: 80, defaultConcPct: 1.5 },
  { id: 'cremophor', name: 'Cremophor EL', category: 'Surfactant', fdaIidStatus: 'RESTRICTED', hemolysisRisk: true, carpaRisk: true, irritationNote: 'High hypersensitivity / anaphylactoid (CARPA) & neurotoxicity alert IV.', maxOralMgHint: 150, maxIvMgHint: 15, defaultConcPct: 1.0 },
  { id: 'poloxamer188', name: 'Poloxamer 188', category: 'Surfactant', fdaIidStatus: 'FDA-IID', hemolysisRisk: false, carpaRisk: false, irritationNote: 'Low-irritation non-ionic stabilizer widely used in SLNs & IV emulsions.', maxOralMgHint: 900, maxIvMgHint: 250, defaultConcPct: 1.2 },
  { id: 'span60', name: 'Span 60', category: 'Surfactant', fdaIidStatus: 'GRAS', hemolysisRisk: false, carpaRisk: false, irritationNote: 'Non-ionic niosome vesicle former; low irritation orally/topically.', maxOralMgHint: 500, maxIvMgHint: 20, defaultConcPct: 1.0 },
  { id: 'sls', name: 'Sodium Lauryl Sulfate (SLS)', category: 'Surfactant', fdaIidStatus: 'CAUTION', hemolysisRisk: true, carpaRisk: false, irritationNote: 'Strong mucosal/dermal irritant & membrane lytic agent; avoid IV/ocular.', maxOralMgHint: 50, maxIvMgHint: 0, defaultConcPct: 0.5 },
  { id: 'peg2000', name: 'DSPE-PEG 2000', category: 'Stabilizer', fdaIidStatus: 'FDA-IID', hemolysisRisk: false, carpaRisk: true, irritationNote: 'Stealth coating lowers opsonization; monitor anti-PEG antibody / ABC effect.', maxOralMgHint: 300, maxIvMgHint: 120, defaultConcPct: 0.6 },
  { id: 'ethanol', name: 'Ethanol (Residual / Co-solvent)', category: 'Co-solvent', fdaIidStatus: 'CAUTION', hemolysisRisk: false, carpaRisk: false, irritationNote: 'ICH Q3C Class 3 solvent; ocular/mucosal stinging at high concentrations.', maxOralMgHint: 500, maxIvMgHint: 150, defaultConcPct: 1.0 },
  { id: 'dmso', name: 'DMSO (Co-solvent)', category: 'Co-solvent', fdaIidStatus: 'RESTRICTED', hemolysisRisk: true, carpaRisk: false, irritationNote: 'ICH Q3C Class 3; keep <0.5% in cell assays; cytotoxicity/hemolysis above 1%.', maxOralMgHint: 100, maxIvMgHint: 50, defaultConcPct: 0.5 },
  { id: 'bak', name: 'Benzalkonium Chloride', category: 'Preservative', fdaIidStatus: 'CAUTION', hemolysisRisk: true, carpaRisk: false, irritationNote: 'Corneal epithelial toxicity on chronic ocular dosing; avoid IV.', maxOralMgHint: 10, maxIvMgHint: 0, defaultConcPct: 0.02 },
];

export const CARRIER_META: Record<CarrierType, { label: string; baseScore: number; biodegradableDefault: boolean; note: string }> = {
  NONE_FREE_API: { label: 'Free API (No Carrier)', baseScore: 0, biodegradableDefault: true, note: 'Unformulated drug molecule — baseline toxicity only.' },
  SLN: { label: 'Solid Lipid NP (SLN)', baseScore: 14, biodegradableDefault: true, note: 'GRAS solid lipid core; generally low intrinsic cytotoxicity.' },
  NLC: { label: 'Nanostructured Lipid (NLC)', baseScore: 15, biodegradableDefault: true, note: 'Hybrid solid-liquid lipid matrix; favorable biocompatibility.' },
  LIPOSOME: { label: 'Liposome', baseScore: 12, biodegradableDefault: true, note: 'Phospholipid bilayer; watch cationic lipids & CARPA complement.' },
  NIOSOME: { label: 'Niosome', baseScore: 18, biodegradableDefault: true, note: 'Non-ionic surfactant vesicle; monitor surfactant load.' },
  PLGA_NP: { label: 'PLGA Polymeric NP', baseScore: 16, biodegradableDefault: true, note: 'FDA-precedent biodegradable polymer; mild acidic degradation.' },
  NANOEMULSION: { label: 'Nanoemulsion', baseScore: 26, biodegradableDefault: true, note: 'Often requires higher surfactant load — check GI/hemolysis.' },
  MICELLES: { label: 'Polymeric Micelles', baseScore: 20, biodegradableDefault: true, note: 'CMC dilution stability & surfactant hypersensitivity checks required.' },
  METALLIC_INORGANIC: { label: 'Metallic / Inorganic NP', baseScore: 54, biodegradableDefault: false, note: 'High oxidative stress (ROS), ion-leaching & long-term tissue persistence risk!' },
  POLYMER_CONJUGATE: { label: 'Polymer–Drug Conjugate', baseScore: 22, biodegradableDefault: true, note: 'Altered clearance; monitor renal cutoff & immunogenicity.' },
};

export interface Module4Preset {
  id: string;
  label: string;
  name: string;
  smiles: string;
  route: AdministrationRoute;
  nano: NanoConfig;
  excipientIds: Array<{ id: string; conc: number }>;
}

export const MODULE4_PRESETS: Module4Preset[] = [
  {
    id: 'curcumin_sln',
    label: 'Curcumin SLN (Oral)',
    name: 'Curcumin',
    smiles: 'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O',
    route: 'ORAL',
    nano: {
      carrierType: 'SLN',
      particleSizeNm: 148,
      pdi: 0.19,
      zetaPotentialMv: -24,
      pegylated: false,
      biodegradable: true,
      dailyApiDoseMg: 250,
    },
    excipientIds: [
      { id: 'compritol', conc: 4.0 },
      { id: 'poloxamer188', conc: 1.2 },
      { id: 'lecithin', conc: 1.5 },
    ],
  },
  {
    id: 'dox_liposome',
    label: 'Doxorubicin Liposome (IV)',
    name: 'Doxorubicin',
    smiles: 'COc1cccc2C(=O)c3c(O)c4c(c(O)c3C(=O)c12)CC(O)(CC(=O)CO)C(OC1CC(N)C(O)C(C)O1)C4',
    route: 'IV',
    nano: {
      carrierType: 'LIPOSOME',
      particleSizeNm: 92,
      pdi: 0.11,
      zetaPotentialMv: -14,
      pegylated: true,
      biodegradable: true,
      dailyApiDoseMg: 50,
    },
    excipientIds: [
      { id: 'lecithin', conc: 2.0 },
      { id: 'cholesterol', conc: 0.8 },
      { id: 'peg2000', conc: 0.6 },
    ],
  },
  {
    id: 'cationic_lnp',
    label: 'Cationic Nanoemulsion (IV Risk)',
    name: 'Curcumin Cationic NE',
    smiles: 'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O',
    route: 'IV',
    nano: {
      carrierType: 'NANOEMULSION',
      particleSizeNm: 540,
      pdi: 0.36,
      zetaPotentialMv: 38,
      pegylated: false,
      biodegradable: true,
      dailyApiDoseMg: 200,
    },
    excipientIds: [
      { id: 'cremophor', conc: 2.5 },
      { id: 'chitosan', conc: 0.8 },
      { id: 'dmso', conc: 1.2 },
    ],
  },
  {
    id: 'ag_np_inh',
    label: 'Metallic AgNP (Inhalation)',
    name: 'Silver Nanoparticle',
    smiles: '[Ag]',
    route: 'INHALATION',
    nano: {
      carrierType: 'METALLIC_INORGANIC',
      particleSizeNm: 22,
      pdi: 0.28,
      zetaPotentialMv: -8,
      pegylated: false,
      biodegradable: false,
      dailyApiDoseMg: 5,
    },
    excipientIds: [{ id: 'tween80', conc: 0.4 }],
  },
];

const STRUCTURAL_ALERTS: Array<{
  id: string;
  name: string;
  regex: RegExp;
  severity: RiskLevel;
  patternHint: string;
  impact: string;
}> = [
  { id: 'nitro_ar', name: 'Nitroaromatic Group', regex: /\[N\+\]\(=O\)\[O-\]|N\(=O\)=O/i, severity: 'HIGH', patternHint: 'NO2', impact: 'Strong Ames mutagenicity / hepatotoxicity & reactive metabolite alert.' },
  { id: 'epoxide', name: 'Epoxide / Aziridine Ring', regex: /C1OC1|C1NC1/i, severity: 'HIGH', patternHint: '3-ring C-O-C / C-N-C', impact: 'Electrophilic DNA-alkylating alert (carcinogenicity & cytotoxicity).' },
  { id: 'michael', name: 'Michael Acceptor (α,β-Unsaturated Carbonyl)', regex: /C=CC\(=O\)|C\/C=C\/C\(=O\)|C\(=O\)C=C/i, severity: 'MODERATE', patternHint: 'C=C-C(=O)', impact: 'Thiol-reactive electrophile; PAINS / sensitization / HepG2 stress alert.' },
  { id: 'quinone', name: 'Quinone / Anthraquinone Core', regex: /C\(=O\).*C\(=O\)/i, severity: 'MODERATE', patternHint: 'Diketone / Quinone', impact: 'Redox-cycling & reactive oxygen species (ROS) cardiotoxicity potential.' },
  { id: 'amine_ar', name: 'Primary Aromatic Amine / Aniline', regex: /Nc1ccc|c1ccc\(N\)|c1ccccc1N/i, severity: 'MODERATE', patternHint: 'Ar-NH2', impact: 'CYP activation may produce mutagenic hydroxylamines.' },
  { id: 'halogen', name: 'Polyhalogenated Motif', regex: /(Cl.*Cl)|(Br.*Br)|(F.*F.*F)/i, severity: 'LOW', patternHint: 'Multi-Halogen', impact: 'Higher lipophilicity, bioaccumulation & ecotoxicity persistence.' },
  { id: 'metal', name: 'Metal / Heavy-Element Core', regex: /\[(Ag|Au|Cu|Zn|Fe|Pt|Cd|Pb|Hg|As)\]/, severity: 'HIGH', patternHint: '[Metal]', impact: 'ROS generation, ion-leaching & long-term renal/hepatic accumulation.' },
  { id: 'hydrazine', name: 'Hydrazine / Azo Linkage', regex: /NN|N=N/, severity: 'HIGH', patternHint: '-N-N- / -N=N-', impact: 'Hepatotoxicity & potential mutagenic cleavage product alert.' },
  { id: 'phenol_polyp', name: 'Phenolic / Catechol Group', regex: /c\d+.*\(O\)/i, severity: 'LOW', patternHint: 'Ar-OH', impact: 'Phase II glucuronidation/sulfation; generally protective at low dose, oxidative at high dose.' },
];

export function scoreToLevel(score: number): RiskLevel {
  if (score >= 60) return 'HIGH';
  if (score >= 34) return 'MODERATE';
  return 'LOW';
}

export function buildExcipientInstance(presetId: string, concPct?: number, dailyApiDoseMg = 250, route: AdministrationRoute = 'ORAL'): FormulationExcipient {
  const p = EXCIPIENT_CATALOG.find((x) => x.id === presetId) || EXCIPIENT_CATALOG[0];
  const conc = concPct ?? p.defaultConcPct;
  const dailyDoseMg = Math.round(dailyApiDoseMg * (conc / 10));
  const limit = route === 'IV' ? p.maxIvMgHint : p.maxOralMgHint;
  const ratio = limit > 0 ? dailyDoseMg / limit : 9;
  let riskLevel: RiskLevel = 'LOW';
  if (p.fdaIidStatus === 'RESTRICTED' || (route === 'IV' && (p.carpaRisk || p.hemolysisRisk || limit === 0)) || ratio > 1.0) {
    riskLevel = 'HIGH';
  } else if (p.fdaIidStatus === 'CAUTION' || ratio > 0.5 || (route === 'OCULAR' && p.id === 'bak')) {
    riskLevel = 'MODERATE';
  }
  return {
    id: p.id,
    name: p.name,
    category: p.category,
    concentrationPct: conc,
    dailyDoseMg,
    fdaIidStatus: p.fdaIidStatus,
    riskLevel,
    hemolysisRisk: p.hemolysisRisk,
    carpaRisk: p.carpaRisk,
    irritationNote: p.irritationNote,
    maxOralMgHint: p.maxOralMgHint,
    maxIvMgHint: p.maxIvMgHint,
  };
}

export function evaluateModule4Toxicity(params: {
  linkedMolId: string;
  moleculeName: string;
  smiles: string;
  route: AdministrationRoute;
  nano: NanoConfig;
  excipients: FormulationExcipient[];
  m3HergDg?: number | null;
  m3BestDg?: number | null;
  m3RunId?: string | null;
}): Module4Assessment {
  const { linkedMolId, moleculeName, smiles, route, nano, excipients, m3HergDg, m3BestDg } = params;
  const s = smiles || '';
  const clamp = (v: number) => Math.max(4, Math.min(96, Math.round(v)));

  // 1. Structural Alert Scan
  const alerts: StructuralAlertHit[] = [];
  for (const rule of STRUCTURAL_ALERTS) {
    if (rule.regex.test(s)) {
      alerts.push({
        id: rule.id,
        name: rule.name,
        severity: rule.severity,
        patternHint: rule.patternHint,
        impact: rule.impact,
      });
    }
  }

  const highAlertCount = alerts.filter((a) => a.severity === 'HIGH').length;
  const modAlertCount = alerts.filter((a) => a.severity === 'MODERATE').length;
  const hasMetal = alerts.some((a) => a.id === 'metal');
  const hasMichael = alerts.some((a) => a.id === 'michael');
  const hasNitroOrEpox = alerts.some((a) => a.id === 'nitro_ar' || a.id === 'epoxide' || a.id === 'hydrazine');
  const isAmine = /N/.test(s);
  const aromaticRings = (s.match(/c1|c2|c3/g) || []).length;
  const approxLogP = 1.6 + aromaticRings * 0.75 + (s.match(/Cl|Br|F/g) || []).length * 0.45 - (s.match(/O|N/g) || []).length * 0.14;
  const approxMw = Math.max(60, s.length * 9.5);

  // Module 3 off-target docking contribution (if present)
  const hergRiskBoost = m3HergDg !== undefined && m3HergDg !== null && m3HergDg <= -7.5 ? 24 : m3HergDg !== undefined && m3HergDg !== null && m3HergDg <= -6.2 ? 12 : 0;
  const offTargetBoost = m3BestDg !== undefined && m3BestDg !== null && m3BestDg <= -8.5 ? 10 : 0;

  // 2. Layer 1 — API Endpoints (ProTox 3.0-style 5 Organ + 8 Endpoints + 6 CYP)
  const hepatoScore = clamp(24 + highAlertCount * 22 + modAlertCount * 10 + (approxLogP > 3.5 ? 14 : 0) + (hasMetal ? 26 : 0));
  const cardioScore = clamp(18 + hergRiskBoost + (approxLogP > 3.0 && isAmine ? 22 : 0) + (alerts.some((a) => a.id === 'quinone') ? 22 : 0));
  const neuroScore = clamp(16 + (approxLogP > 2.2 && approxLogP < 5.0 && approxMw < 450 ? 18 : 0) + (hasMetal ? 28 : 0) + modAlertCount * 6);
  const nephroScore = clamp(20 + (hasMetal ? 34 : 0) + highAlertCount * 16 + (aromaticRings >= 3 ? 12 : 0));
  const respiScore = clamp(18 + (route === 'INHALATION' ? 20 : 0) + (hasMetal ? 28 : 0) + (hasMichael ? 14 : 0));

  const mutaScore = clamp(12 + (hasNitroOrEpox ? 58 : 0) + (alerts.some((a) => a.id === 'amine_ar') ? 28 : 0) + (hasMichael ? 16 : 0));
  const carcinoScore = clamp(14 + (hasNitroOrEpox ? 46 : 0) + (hasMetal ? 32 : 0) + modAlertCount * 10);
  const cytoScore = clamp(20 + highAlertCount * 24 + (alerts.some((a) => a.id === 'quinone') ? 26 : 0) + (hasMichael ? 14 : 0));
  const immunoScore = clamp(18 + (hasMetal ? 24 : 0) + modAlertCount * 10 + offTargetBoost);
  const bbbScore = clamp(approxLogP > 1.8 && approxLogP < 4.5 && approxMw < 480 ? 64 : 26);
  const ecoScore = clamp(22 + (hasMetal ? 48 : 0) + (approxLogP > 4.0 ? 22 : 0) + (alerts.some((a) => a.id === 'halogen') ? 24 : 0));
  const clinicalScore = clamp(18 + highAlertCount * 22 + (cardioScore > 55 ? 16 : 0) + (hepatoScore > 55 ? 16 : 0));
  const nutriScore = clamp(12 + (highAlertCount * 18) + (route === 'ORAL' && nano.dailyApiDoseMg > 500 ? 14 : 0));

  const endpoints: ToxEndpointRow[] = [
    // 5 Organ Toxicities
    { id: 'hepato', category: 'Organ', label: 'Hepatotoxicity (DILI)', shortCode: 'DILI', score: hepatoScore, level: scoreToLevel(hepatoScore), provenance: 'COMPUTED_ALERT', rationale: 'Lipophilicity + reactive metabolite alerts.', wetLabAssay: 'HepG2 MTT/ATP + Primary Hepatocyte ALT/AST' },
    { id: 'cardio', category: 'Organ', label: 'Cardiotoxicity (hERG)', shortCode: 'hERG', score: cardioScore, level: scoreToLevel(cardioScore), provenance: hergRiskBoost > 0 ? 'M3_DOCKING_LINK' : 'ESTIMATED_HEURISTIC', rationale: hergRiskBoost > 0 ? `Linked M3 docking ΔG=${m3HergDg} kcal/mol.` : 'Basic amine + cLogP / quinone ROS screening.', wetLabAssay: 'hERG Patch-Clamp (IC50 > 10 μM target)' },
    { id: 'neuro', category: 'Organ', label: 'Neurotoxicity', shortCode: 'NEURO', score: neuroScore, level: scoreToLevel(neuroScore), provenance: 'ESTIMATED_HEURISTIC', rationale: 'BBB access likelihood + metal/reactive alerts.', wetLabAssay: 'SH-SY5Y viability / Zebrafish locomotor assay' },
    { id: 'nephro', category: 'Organ', label: 'Nephrotoxicity', shortCode: 'NEPHRO', score: nephroScore, level: scoreToLevel(nephroScore), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Heavy-element & high-MW renal clearance stress.', wetLabAssay: 'HK-2 renal tubular assay / BUN & Creatinine' },
    { id: 'respi', category: 'Organ', label: 'Respiratory Toxicity', shortCode: 'RESPI', score: respiScore, level: scoreToLevel(respiScore), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Route exposure + electrophilic / metallic irritation.', wetLabAssay: 'A549 epithelial barrier / Bronchoalveolar LDH' },
    // 8 Toxicological Endpoints
    { id: 'muta', category: 'Endpoint', label: 'Mutagenicity (Ames)', shortCode: 'AMES', score: mutaScore, level: scoreToLevel(mutaScore), provenance: 'COMPUTED_ALERT', rationale: hasNitroOrEpox ? 'High-severity DNA-reactive alert detected.' : 'No nitro/epoxide/hydrazine alert found.', wetLabAssay: 'OECD TG 471 Ames Salmonella TA98/TA100' },
    { id: 'carcino', category: 'Endpoint', label: 'Carcinogenicity', shortCode: 'CARC', score: carcinoScore, level: scoreToLevel(carcinoScore), provenance: 'COMPUTED_ALERT', rationale: 'Genotoxic alert + chronic redox burden proxy.', wetLabAssay: 'Micronucleus OECD 487 / Long-term bioassay' },
    { id: 'cyto', category: 'Endpoint', label: 'Cytotoxicity', shortCode: 'CYTO', score: cytoScore, level: scoreToLevel(cytoScore), provenance: 'COMPUTED_ALERT', rationale: 'Electrophilic / ROS structural load.', wetLabAssay: 'ISO 10993-5 L929 / HepG2 IC50' },
    { id: 'immuno', category: 'Endpoint', label: 'Immunotoxicity', shortCode: 'IMMUNO', score: immunoScore, level: scoreToLevel(immunoScore), provenance: 'ESTIMATED_HEURISTIC', rationale: 'B/T-cell reactivity & off-target sensitization proxy.', wetLabAssay: 'PBMC cytokine release (IL-6 / TNF-α)' },
    { id: 'bbb', category: 'Endpoint', label: 'BBB Penetration', shortCode: 'BBB', score: bbbScore, level: scoreToLevel(bbbScore), provenance: 'ESTIMATED_HEURISTIC', rationale: `Approx cLogP=${approxLogP.toFixed(1)}, MW≈${Math.round(approxMw)}.`, wetLabAssay: 'PAMPA-BBB / MDCK-MDR1 permeability' },
    { id: 'eco', category: 'Endpoint', label: 'Ecotoxicity', shortCode: 'ECO', score: ecoScore, level: scoreToLevel(ecoScore), provenance: 'COMPUTED_ALERT', rationale: 'Persistence from lipophilicity/halogen/metal content.', wetLabAssay: 'Zebrafish embryo acute toxicity (OECD 236)' },
    { id: 'clinical', category: 'Endpoint', label: 'Clinical Toxicity Flag', shortCode: 'CLIN', score: clinicalScore, level: scoreToLevel(clinicalScore), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Combined DILI + hERG + severe alert risk.', wetLabAssay: 'Preclinical 2-species safety pharmacology' },
    { id: 'nutri', category: 'Endpoint', label: 'Nutritional / GI Tolerance', shortCode: 'GI/NUT', score: nutriScore, level: scoreToLevel(nutriScore), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Oral dose burden & mucosal reactivity.', wetLabAssay: 'Caco-2 TEER mucosal integrity assay' },
    // 6 CYP Metabolism Liability Flags
    { id: 'cyp1a2', category: 'Metabolism', label: 'CYP1A2 Inhibition Risk', shortCode: '1A2', score: clamp(20 + aromaticRings * 10), level: scoreToLevel(clamp(20 + aromaticRings * 10)), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Planar aromatic core favors CYP1A2 binding.', wetLabAssay: 'HLM CYP1A2 cocktail probe (phenacetin)' },
    { id: 'cyp2c9', category: 'Metabolism', label: 'CYP2C9 Inhibition Risk', shortCode: '2C9', score: clamp(22 + (s.includes('C(=O)O') ? 26 : 8) + (hasMichael ? 10 : 0)), level: scoreToLevel(clamp(22 + (s.includes('C(=O)O') ? 26 : 8) + (hasMichael ? 10 : 0))), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Acidic/lipophilic scaffold interaction.', wetLabAssay: 'HLM CYP2C9 probe (diclofenac)' },
    { id: 'cyp2c19', category: 'Metabolism', label: 'CYP2C19 Inhibition Risk', shortCode: '2C19', score: clamp(18 + aromaticRings * 8 + (isAmine ? 12 : 0)), level: scoreToLevel(clamp(18 + aromaticRings * 8 + (isAmine ? 12 : 0))), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Heteroatom/aromatic interaction proxy.', wetLabAssay: 'HLM CYP2C19 probe (S-mephenytoin)' },
    { id: 'cyp2d6', category: 'Metabolism', label: 'CYP2D6 Inhibition Risk', shortCode: '2D6', score: clamp(16 + (isAmine ? 26 : 4) + (approxLogP > 2.5 ? 14 : 0)), level: scoreToLevel(clamp(16 + (isAmine ? 26 : 4) + (approxLogP > 2.5 ? 14 : 0))), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Basic nitrogen + hydrophobic ring favors 2D6.', wetLabAssay: 'HLM CYP2D6 probe (dextromethorphan)' },
    { id: 'cyp3a4', category: 'Metabolism', label: 'CYP3A4 Inhibition Risk', shortCode: '3A4', score: clamp(26 + (approxMw > 350 ? 18 : 6) + (approxLogP > 3 ? 14 : 0) + (hasMichael ? 10 : 0)), level: scoreToLevel(clamp(26 + (approxMw > 350 ? 18 : 6) + (approxLogP > 3 ? 14 : 0) + (hasMichael ? 10 : 0))), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Large lipophilic ligands commonly inhibit CYP3A4.', wetLabAssay: 'HLM CYP3A4 probe (midazolam)' },
    { id: 'cyp2e1', category: 'Metabolism', label: 'CYP2E1 Bioactivation', shortCode: '2E1', score: clamp(14 + (approxMw < 180 ? 28 : 4) + (alerts.some((a) => a.id === 'halogen') ? 20 : 0)), level: scoreToLevel(clamp(14 + (approxMw < 180 ? 28 : 4) + (alerts.some((a) => a.id === 'halogen') ? 20 : 0))), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Small/halogenated xenobiotics risk CYP2E1 ROS.', wetLabAssay: 'CYP2E1 chlorzoxazone assay' },
  ];

  const apiRiskScore = clamp(
    hepatoScore * 0.22 + cardioScore * 0.22 + mutaScore * 0.18 + cytoScore * 0.18 + nephroScore * 0.1 + respiScore * 0.1
  );

  // GHS Class I–VI Acute Oral Estimate (clearly heuristic)
  let ghsClass: 1 | 2 | 3 | 4 | 5 | 6 = 5;
  let ld50Range = '2,000 – 5,000 mg/kg';
  if (apiRiskScore >= 76) { ghsClass = 2; ld50Range = '5 – 50 mg/kg'; }
  else if (apiRiskScore >= 62) { ghsClass = 3; ld50Range = '50 – 300 mg/kg'; }
  else if (apiRiskScore >= 46) { ghsClass = 4; ld50Range = '300 – 2,000 mg/kg'; }
  else if (apiRiskScore >= 28) { ghsClass = 5; ld50Range = '2,000 – 5,000 mg/kg'; }
  else { ghsClass = 6; ld50Range = '> 5,000 mg/kg'; }

  // 3. Layer 2 — Formulation & Excipient Safety Score
  const excHigh = excipients.filter((e) => e.riskLevel === 'HIGH').length;
  const excMod = excipients.filter((e) => e.riskLevel === 'MODERATE').length;
  const hasCarpa = excipients.some((e) => e.carpaRisk) && route === 'IV';
  const hasHemolysisExc = excipients.some((e) => e.hemolysisRisk) && route === 'IV';
  const formulationRiskScore = excipients.length === 0
    ? 8
    : clamp(14 + excHigh * 28 + excMod * 12 + (hasCarpa ? 18 : 0) + (hasHemolysisExc ? 16 : 0));

  // 4. Layer 3 — Nanotoxicology & Nano-Bio Interaction Engine
  const isFree = nano.carrierType === 'NONE_FREE_API';
  const carrierBase = CARRIER_META[nano.carrierType].baseScore;

  let sizeScore = 10;
  let sizeMech = 'No nanocarrier selected.';
  let sizeMit = 'Baseline free-API exposure.';
  if (!isFree) {
    if (nano.particleSizeNm < 15) {
      sizeScore = 68;
      sizeMech = 'Ultra-small (<15 nm): high surface-to-volume ROS, nuclear/mitochondrial access & rapid renal clearance.';
      sizeMit = 'Increase size to 60–180 nm or add biocompatible stealth shell.';
    } else if (nano.particleSizeNm < 100) {
      sizeScore = route === 'INHALATION' ? 62 : 34;
      sizeMech = '15–100 nm: deep tissue / EPR / potential BBB penetration & alveolar retention if inhaled.';
      sizeMit = 'Confirm organ biodistribution & cytotoxicity in target/off-target cell lines.';
    } else if (nano.particleSizeNm <= 300) {
      sizeScore = 20;
      sizeMech = '100–300 nm: optimal window; predictable hepatic/splenic MPS (RES) uptake.';
      sizeMit = 'Monitor liver/spleen clearance on repeat dosing.';
    } else if (nano.particleSizeNm <= 500) {
      sizeScore = route === 'IV' ? 48 : 26;
      sizeMech = '300–500 nm: accelerated splenic filtration & macrophage uptake.';
      sizeMit = 'Optimize homogenization/sonication to target <250 nm for IV.';
    } else {
      sizeScore = route === 'IV' ? 92 : 36;
      sizeMech = route === 'IV' ? '>500 nm IV: HIGH capillary embolism & microvascular occlusion risk!' : '>500 nm: rapid clearance / coarse dispersion.';
      sizeMit = 'Do NOT administer IV above 500 nm; reduce size or filter sterilize.';
    }
  }

  let zetaScore = 10;
  let zetaMech = 'N/A for free API.';
  let zetaMit = 'Measure zeta potential once formulated.';
  if (!isFree) {
    if (nano.zetaPotentialMv > 30) {
      zetaScore = route === 'IV' ? 86 : 58;
      zetaMech = `Strongly cationic (${nano.zetaPotentialMv} mV): electrostatic disruption of RBC/cell membranes → hemolysis, platelet aggregation & CARPA.`;
      zetaMit = 'Shift surface charge toward anionic (-20 to -35 mV) or PEGylate.';
    } else if (nano.zetaPotentialMv > 10) {
      zetaScore = 44;
      zetaMech = `Moderately cationic (+${nano.zetaPotentialMv} mV): improved mucoadhesion but mild membrane stress.`;
      zetaMit = 'Run ISO 10993-4 hemolysis test if parenteral.';
    } else if (nano.zetaPotentialMv >= -10) {
      zetaScore = 36;
      zetaMech = `Near-neutral (${nano.zetaPotentialMv} mV): low electrostatic repulsion → aggregation & protein corona instability.`;
      zetaMit = 'Add steric stabilizer (PEG / Poloxamer) or tune zeta below -20 mV.';
    } else {
      zetaScore = 14;
      zetaMech = `Anionic (${nano.zetaPotentialMv} mV): favorable colloidal stability & markedly lower hemolysis risk.`;
      zetaMit = 'Routine serum stability check recommended.';
    }
  }

  const pdiScore = isFree ? 10 : nano.pdi <= 0.2 ? 12 : nano.pdi <= 0.3 ? 32 : 68;
  const compScore = isFree ? 8 : clamp(carrierBase + (!nano.biodegradable ? 34 : 0) - (nano.pegylated && route === 'IV' ? 8 : 0));

  const nanoFactors: NanoFactorCard[] = [
    {
      id: 'size',
      label: 'Particle Size Regime',
      valueLabel: isFree ? 'Free API' : `${nano.particleSizeNm} nm`,
      level: scoreToLevel(sizeScore),
      score: sizeScore,
      mechanism: sizeMech,
      mitigation: sizeMit,
    },
    {
      id: 'zeta',
      label: 'Zeta Potential / Charge',
      valueLabel: isFree ? 'N/A' : `${nano.zetaPotentialMv >= 0 ? '+' : ''}${nano.zetaPotentialMv} mV`,
      level: scoreToLevel(zetaScore),
      score: zetaScore,
      mechanism: zetaMech,
      mitigation: zetaMit,
    },
    {
      id: 'pdi',
      label: 'Polydispersity (PDI)',
      valueLabel: isFree ? 'N/A' : nano.pdi.toFixed(2),
      level: scoreToLevel(pdiScore),
      score: pdiScore,
      mechanism: isFree ? 'No dispersion.' : nano.pdi <= 0.2 ? 'Monodisperse population — predictable PK/safety.' : nano.pdi <= 0.3 ? 'Moderately broad size spread.' : 'Polydisperse (>0.30) — unpredictable biodistribution & aggregation.',
      mitigation: 'Refine probe sonication / high-pressure homogenization cycles.',
    },
    {
      id: 'comp',
      label: 'Matrix & Biodegradability',
      valueLabel: CARRIER_META[nano.carrierType].label,
      level: scoreToLevel(compScore),
      score: compScore,
      mechanism: `${CARRIER_META[nano.carrierType].note}${nano.pegylated ? ' PEG stealth reduces opsonization.' : ''}`,
      mitigation: nano.biodegradable ? 'Confirm degradation products are GRAS/non-toxic.' : 'Chronic tissue persistence & ROS assay required!',
    },
  ];

  const nanoRiskScore = isFree
    ? 8
    : clamp(sizeScore * 0.32 + zetaScore * 0.32 + pdiScore * 0.14 + compScore * 0.22);

  // Encapsulation slightly buffers acute cardiotoxicity/DILI when using safe biodegradable negative nanocarriers
  const stealthBuffer = !isFree && nano.biodegradable && nano.zetaPotentialMv < -10 && nano.particleSizeNm >= 60 && nano.particleSizeNm <= 280 ? -10 : 0;

  const organScores = {
    liver: { api: hepatoScore, formulated: clamp(hepatoScore + (nano.particleSizeNm >= 100 && nano.particleSizeNm <= 300 ? 6 : 0) + (!nano.biodegradable ? 14 : 0) + stealthBuffer) },
    heart: { api: cardioScore, formulated: clamp(cardioScore + (hasCarpa ? 14 : 0) + (nano.zetaPotentialMv > 30 && route === 'IV' ? 12 : 0) + stealthBuffer) },
    brain: { api: neuroScore, formulated: clamp(neuroScore + (!isFree && nano.particleSizeNm < 80 ? 12 : 0) + (hasMetal ? 10 : 0)) },
    kidney: { api: nephroScore, formulated: clamp(nephroScore + (!isFree && nano.particleSizeNm < 20 ? 18 : 0) + (hasMetal ? 12 : 0)) },
    lung: { api: respiScore, formulated: clamp(respiScore + (route === 'INHALATION' && !nano.biodegradable ? 24 : 0) + (route === 'IV' && nano.particleSizeNm > 500 ? 28 : 0)) },
  };

  const compositeRiskScore = isFree
    ? clamp(apiRiskScore * 0.8 + formulationRiskScore * 0.2)
    : clamp(apiRiskScore * 0.44 + formulationRiskScore * 0.26 + nanoRiskScore * 0.30);

  // Auto-generated OECD / ISO 10993 Wet-Lab Validation Checklist
  const checklist: Module4Assessment['wet_lab_checklist'] = [
    { assay: 'Acute Oral Toxicity (Up-and-Down / Fixed Dose)', standard: 'OECD TG 423 / 425', priority: ghsClass <= 3 ? 'HIGH' : 'MODERATE', reason: `Verify estimated GHS Class ${ghsClass} (${ld50Range}).` },
    { assay: 'Cytotoxicity (HepG2 / L929 MTT or ATP)', standard: 'ISO 10993-5', priority: cytoScore >= 50 || !nano.biodegradable ? 'HIGH' : 'MODERATE', reason: 'Screen direct API + carrier cellular viability.' },
  ];
  if (mutaScore >= 34) checklist.push({ assay: 'Bacterial Reverse Mutation (Ames Test)', standard: 'OECD TG 471', priority: mutaScore >= 60 ? 'HIGH' : 'MODERATE', reason: 'Triggered by DNA-reactive / mutagenic structural alerts.' });
  if (cardioScore >= 40) checklist.push({ assay: 'hERG Potassium Channel Patch-Clamp', standard: 'ICH S7B', priority: cardioScore >= 60 ? 'HIGH' : 'MODERATE', reason: 'Evaluate QT prolongation liability.' });
  if (!isFree && (route === 'IV' || nano.zetaPotentialMv > 20 || hasHemolysisExc)) {
    checklist.push({ assay: 'Ex-Vivo Hemolysis & Platelet Aggregation', standard: 'ISO 10993-4', priority: 'HIGH', reason: 'Mandatory for IV/cationic or surfactant-rich nanocarriers.' });
  }
  if (hasCarpa || nano.pegylated) {
    checklist.push({ assay: 'Complement Activation (SC5b-9 / C3a ELISA)', standard: 'ISO/TS 10993-20', priority: hasCarpa ? 'HIGH' : 'MODERATE', reason: 'Detect CARPA hypersensitivity / anti-PEG response.' });
  }
  if (route === 'INHALATION') {
    checklist.push({ assay: 'Pulmonary Macrophage / A549 ROS & LDH', standard: 'OECD TG 412 / 413', priority: 'HIGH', reason: 'Evaluate alveolar persistence & oxidative stress.' });
  }

  return {
    assessment_id: `TOX-M4-${Date.now().toString().slice(-5)}`,
    timestamp: new Date().toISOString(),
    linked_mol_id: linkedMolId,
    molecule_name: moleculeName,
    smiles,
    route,
    nano,
    excipients,
    ghs_class: ghsClass,
    estimated_ld50_range_mg_kg: ld50Range,
    api_risk_score: apiRiskScore,
    formulation_risk_score: formulationRiskScore,
    nano_risk_score: nanoRiskScore,
    composite_risk_score: compositeRiskScore,
    composite_level: scoreToLevel(compositeRiskScore),
    alerts,
    endpoints,
    nano_factors: nanoFactors,
    organ_scores: organScores,
    wet_lab_checklist: checklist,
    locked_for_downstream: false,
  };
}

export function getCrossVerifyLinks(smiles: string, name: string) {
  const q = encodeURIComponent(name || smiles || 'curcumin');
  return [
    { label: 'ProTox 3.0 ↗', url: 'https://tox.charite.de/protox3/index.php?site=compound_input' },
    { label: 'ADMETlab 3.0 ↗', url: 'https://admetlab3.scbdd.com/server/screening' },
    { label: 'PubChem BioAssay ↗', url: `https://pubchem.ncbi.nlm.nih.gov/#query=${q}` },
    { label: 'ECHA Chem ↗', url: `https://chem.echa.europa.eu/` },
  ];
}
