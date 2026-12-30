import type { ExperimentLedger, NanoBatchData } from '../../types/experiment';
import type {
  CarrierRecommendation,
  GapAnalysisReport,
  GapDomainScore,
  Module8Assessment,
  NanoApiProfile,
  NanoCarrierType,
  NanoExcipient,
  NanoFormulationVariant,
  SimplerBenchmarkItem,
} from '../../types/module8';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const CARRIER_META: Record<
  NanoCarrierType,
  {
    label: string;
    short: string;
    color: string;
    shellColor: string;
    method: string;
    steps: string[];
    defaultExcipients: Omit<NanoExcipient, 'id'>[];
    pitfalls: string[];
    cost: 'LOW' | 'MODERATE' | 'HIGH';
  }
> = {
  SLN: {
    label: 'Solid Lipid Nanoparticle (SLN)',
    short: 'SLN',
    color: '#0284c7',
    shellColor: '#38bdf8',
    method: 'Hot High-Shear Homogenization + Probe Sonication',
    steps: [
      'Melt solid lipid (e.g., Glyceryl Monostearate / Precirol ATO 5) 5–10 °C above its melting point.',
      'Dissolve or uniformly disperse the API in the molten lipid phase.',
      'Prepare hot aqueous surfactant solution (Poloxamer 188 / Tween 80) at the same temperature.',
      'Add aqueous phase to lipid phase under high-shear homogenization (10,000–15,000 rpm, 5 min) to form primary o/w emulsion.',
      'Size-reduce by probe sonication (30–40% amplitude, 3–5 min, pulsed) or high-pressure homogenization (500–800 bar, 3 cycles).',
      'Cool rapidly in an ice bath (2–8 °C) to recrystallize lipid cores and lock the API payload.',
    ],
    defaultExcipients: [
      { name: 'Glyceryl Monostearate (GMS)', role: 'CORE_LIPID', massMg: 250, hlb: 3.8, notes: 'Solid lipid matrix' },
      { name: 'Poloxamer 188', role: 'SURFACTANT', massMg: 120, hlb: 29, notes: 'Steric stabilizer' },
      { name: 'Tween 80', role: 'CO_SURFACTANT', massMg: 40, hlb: 15, notes: 'Interfacial co-stabilizer' },
      { name: 'Trehalose', role: 'CRYOPROTECTANT', massMg: 100, notes: 'Optional lyophilization protectant' },
    ],
    pitfalls: [
      'Polymorphic transition (α → β) during storage can expel drug and lower %EE.',
      'Limited drug-loading capacity for highly crystalline lipophilic actives.',
    ],
    cost: 'LOW',
  },
  NLC: {
    label: 'Nanostructured Lipid Carrier (NLC)',
    short: 'NLC',
    color: '#0d9488',
    shellColor: '#5eead4',
    method: 'Hot Homogenization (Solid + Liquid Lipid Blend)',
    steps: [
      'Blend solid lipid (70–80%) with liquid lipid (20–30%, e.g., Capryol 90 / Miglyol 812) and melt at 70 °C.',
      'Dissolve API completely in the imperfect lipid matrix to maximize loading.',
      'Prepare aqueous surfactant phase (Tween 80 / Lecithin) heated to 70 °C.',
      'Emulsify under high-shear mixing (12,000 rpm, 5 min).',
      'Pass through high-pressure homogenizer (600 bar, 4 cycles) or probe-sonicate.',
      'Cool rapidly to ambient/4 °C to form amorphous-imperfect solid core preventing drug expulsion.',
    ],
    defaultExcipients: [
      { name: 'Compritol 888 ATO', role: 'CORE_LIPID', massMg: 180, hlb: 2.0, notes: 'Solid lipid scaffold' },
      { name: 'Capryol 90 (Liquid Lipid)', role: 'LIQUID_LIPID', massMg: 70, hlb: 6.0, notes: 'Imperfection oil for higher DL%' },
      { name: 'Tween 80', role: 'SURFACTANT', massMg: 110, hlb: 15.0, notes: 'Main emulsifier' },
      { name: 'Soy Lecithin', role: 'CO_SURFACTANT', massMg: 40, hlb: 8.0, notes: 'Biocompatible co-stabilizer' },
    ],
    pitfalls: [
      'Excess liquid lipid (>35%) can trigger phase separation or oil nanodroplet formation.',
      'Monitor free-drug adsorption to ultrafiltration membranes during %EE assay.',
    ],
    cost: 'LOW',
  },
  LIPOSOME: {
    label: 'Liposome (Phospholipid Bilayer)',
    short: 'LIPO',
    color: '#7c3aed',
    shellColor: '#c4b5fd',
    method: 'Thin-Film Hydration + Extrusion / Microfluidics',
    steps: [
      'Dissolve phospholipid (HSPC/DPPC), cholesterol, and lipophilic API (or PEG-lipid) in ethanol/chloroform.',
      'Remove organic solvent on rotary evaporator under vacuum to form a uniform thin lipid film.',
      'Desiccate film under high vacuum overnight to remove trace residual solvent.',
      'Hydrate film above lipid phase-transition temp (Tm) with aqueous buffer (containing hydrophilic API if applicable).',
      'Downsize multilamellar vesicles via polycarbonate membrane extrusion (200 nm → 100 nm) or microfluidic mixing.',
      'Purify unentrapped API via dialysis/SEC/TFF and sterile-filter (0.22 µm) if parenteral.',
    ],
    defaultExcipients: [
      { name: 'DPPC / HSPC Phospholipid', role: 'CORE_LIPID', massMg: 220, hlb: 8.0, notes: 'Bilayer former' },
      { name: 'Cholesterol', role: 'LIQUID_LIPID', massMg: 60, hlb: 2.0, notes: 'Membrane rigidity & stability' },
      { name: 'DSPE-PEG2000', role: 'STEALTH_PEG', massMg: 25, hlb: 13.5, notes: 'RES evasion / stealth corona' },
      { name: 'PBS Buffer (pH 7.4)', role: 'BUFFER', massMg: 100, notes: 'Isotonic hydration medium' },
    ],
    pitfalls: [
      'Hydrolysis/oxidation of unsaturated phospholipids limits liquid shelf life.',
      'High PEG density can trigger complement activation (CARPA) on repeat IV dosing.',
    ],
    cost: 'HIGH',
  },
  NIOSOME: {
    label: 'Niosome (Non-Ionic Surfactant Vesicle)',
    short: 'NIO',
    color: '#6366f1',
    shellColor: '#a5b4fc',
    method: 'Thin-Film Hydration / Ether Injection',
    steps: [
      'Dissolve non-ionic surfactant (Span 60 / Span 40) and cholesterol (1:1 to 2:1 molar) in ethanol.',
      'Add lipophilic API; evaporate solvent under reduced pressure to obtain dry film.',
      'Hydrate film at 60 °C with phosphate buffer under gentle swirling for 45–60 min.',
      'Sonicate dispersion (bath or probe) to reduce vesicle size below 250 nm.',
      'Separate unentrapped drug by ultracentrifugation or dialysis.',
    ],
    defaultExcipients: [
      { name: 'Span 60', role: 'SURFACTANT', massMg: 200, hlb: 4.7, notes: 'Non-ionic bilayer former' },
      { name: 'Cholesterol', role: 'CORE_LIPID', massMg: 100, hlb: 2.0, notes: 'Prevents bilayer leakage' },
      { name: 'Dicetyl Phosphate', role: 'CO_SURFACTANT', massMg: 15, hlb: 9.0, notes: 'Adds negative ζ stability' },
    ],
    pitfalls: [
      'Physical instability (aggregation/fusion) if cholesterol ratio is too low.',
      'Higher surfactant load may irritate ocular/mucosal surfaces if unoptimized.',
    ],
    cost: 'LOW',
  },
  PLGA_NP: {
    label: 'Polymeric Nanoparticle (PLGA)',
    short: 'PLGA',
    color: '#059669',
    shellColor: '#6ee7b7',
    method: 'Nanoprecipitation / Single- or Double-Emulsion (w/o/w)',
    steps: [
      'Dissolve PLGA (50:50 or 75:25) and hydrophobic API in acetone/acetonitrile (or DCM for emulsion).',
      'Prepare aqueous stabilizer solution (PVA 0.5–1% w/v or Poloxamer 188).',
      'Add organic phase dropwise into aqueous phase under magnetic stirring (or microfluidic chip) for spontaneous precipitation.',
      'Stir uncovered (or rotary-evaporate) for 3–4 h to fully evaporate organic solvent.',
      'Collect nanoparticles by centrifugation (15,000 rpm, 20 min), wash 2× to remove free PVA/API.',
      'Lyophilize with 5% trehalose/mannitol for long-term solid-state stability.',
    ],
    defaultExcipients: [
      { name: 'PLGA 50:50 (MW 30–60 kDa)', role: 'POLYMER', massMg: 240, notes: 'Biodegradable matrix' },
      { name: 'PVA (1% w/v)', role: 'SURFACTANT', massMg: 120, hlb: 18.0, notes: 'Stabilizer & size control' },
      { name: 'Acetone (Evaporated)', role: 'SOLVENT', massMg: 500, notes: 'ICH Q3C Class 3 solvent' },
      { name: 'Trehalose', role: 'CRYOPROTECTANT', massMg: 100, notes: 'Freeze-drying cake support' },
    ],
    pitfalls: [
      'Acidic degradation microclimate (lactic/glycolic acids) can degrade acid-labile peptides/APIs.',
      'Burst release within first 1–2 h from surface-adsorbed drug.',
    ],
    cost: 'MODERATE',
  },
  NANOEMULSION: {
    label: 'Nanoemulsion / Self-Emulsifying (SEDDS)',
    short: 'NE',
    color: '#d97706',
    shellColor: '#fcd34d',
    method: 'Low-Energy Phase Inversion / High-Pressure Homogenization',
    steps: [
      'Screen oil/lipid phase (Capmul MCM / Miglyol / Oleic acid) for maximum API equilibrium solubility.',
      'Blend surfactant (Tween 80 / Cremophor EL / Kolliphor RH40) and co-surfactant (Transcutol P / PEG 400) at optimal Smix ratio.',
      'Dissolve API completely in oil–Smix isotropic preconcentrate (for SEDDS) or emulsify into aqueous phase.',
      'Adjust HLB_mix to match Required HLB of the chosen oil phase.',
      'For ready-to-use nanoemulsion, pass through homogenizer (800 bar, 4 cycles) until clear/bluish opalescent (<100 nm).',
      'Verify absence of phase separation via freeze–thaw & 3,500 rpm centrifugation stress tests.',
    ],
    defaultExcipients: [
      { name: 'Capmul MCM / Oleic Acid', role: 'LIQUID_LIPID', massMg: 180, hlb: 5.5, notes: 'Drug solubilizing oil' },
      { name: 'Kolliphor RH40 / Tween 80', role: 'SURFACTANT', massMg: 220, hlb: 15.0, notes: 'Primary non-ionic emulsifier' },
      { name: 'Transcutol P / PEG 400', role: 'CO_SURFACTANT', massMg: 100, hlb: 11.5, notes: 'Interfacial film reducer' },
    ],
    pitfalls: [
      'High surfactant levels (>30% w/w) raise GI/mucosal irritation and hemolysis risk.',
      'Ostwald ripening in small oil droplets during long-term storage.',
    ],
    cost: 'LOW',
  },
  LNP: {
    label: 'Ionizable Lipid Nanoparticle (LNP)',
    short: 'LNP',
    color: '#ec4899',
    shellColor: '#f9a8d4',
    method: 'Microfluidic Rapid Mixing (Ethanol + Low-pH Buffer)',
    steps: [
      'Prepare ethanol lipid mix: Ionizable Lipid (50 mol%), DSPC (10 mol%), Cholesterol (38.5 mol%), DMG-PEG2000 (1.5 mol%).',
      'Dissolve payload (nucleic acid / peptide / amphiphilic API) in acidic buffer (pH 4.0 citrate/acetate).',
      'Mix aqueous and ethanol phases at 3:1 flow-rate ratio in a microfluidic herringbone/T-junction chip.',
      'Immediately dilute 10× with neutral PBS (pH 7.4) to neutralize ionizable lipid surface charge.',
      'Remove ethanol and concentrate via tangential flow filtration (TFF) or dialysis.',
      'Sterile-filter (0.22 µm) and store at 2–8 °C or –80 °C with sucrose cryoprotectant.',
    ],
    defaultExcipients: [
      { name: 'Ionizable Lipid (e.g., ALC-0315/SM-102 class)', role: 'CORE_LIPID', massMg: 180, notes: 'Endosomal escape driver' },
      { name: 'DSPC Helper Lipid', role: 'SURFACTANT', massMg: 40, notes: 'Structural stability' },
      { name: 'Cholesterol', role: 'LIQUID_LIPID', massMg: 100, notes: 'Bilayer packing' },
      { name: 'DMG-PEG2000', role: 'STEALTH_PEG', massMg: 20, notes: 'Prevents aggregation' },
    ],
    pitfalls: [
      'Strict cold-chain requirement and sensitivity to freeze–thaw without cryoprotectant.',
      'Endotoxin (LAL), complement activation, and hepatic accumulation require rigorous safety checks.',
    ],
    cost: 'HIGH',
  },
  MICELLE: {
    label: 'Polymeric / Surfactant Micelle',
    short: 'MIC',
    color: '#0891b2',
    shellColor: '#67e8f9',
    method: 'Direct Dissolution / Thin-Film Hydration above CMC',
    steps: [
      'Dissolve amphiphilic block copolymer (e.g., Poloxamer 407 / Soluplus / mPEG-PLA) above its CMC.',
      'Co-dissolve hydrophobic API in ethanol/methanol with copolymer (or stir directly in aqueous micellar phase).',
      'Evaporate organic solvent and rehydrate in warm buffer under vigorous stirring.',
      'Verify concentration remains >10× CMC to prevent premature dissociation on IV dilution.',
      'Filter through 0.22 µm syringe filter to remove unsolubilized drug crystals.',
    ],
    defaultExcipients: [
      { name: 'Poloxamer 407 / Soluplus', role: 'POLYMER', massMg: 250, hlb: 22.0, notes: 'Amphiphilic micelle former' },
      { name: 'TPGS (Vit E PEG)', role: 'SURFACTANT', massMg: 60, hlb: 13.2, notes: 'P-gp inhibitor & solubilizer' },
    ],
    pitfalls: [
      'Rapid dilution in blood below CMC causes premature drug precipitation.',
      'Lower physical entrapment capacity for very high-dose drugs.',
    ],
    cost: 'LOW',
  },
  NANOCRYSTAL: {
    label: 'Drug Nanocrystal / Nanosuspension',
    short: 'NC',
    color: '#475569',
    shellColor: '#cbd5e1',
    method: 'Wet Pearl Milling / High-Pressure Homogenization',
    steps: [
      'Disperse micronized API powder in aqueous stabilizer solution (HPMC E5 / SLS / Poloxamer 188).',
      'Pre-wet thoroughly with high-shear rotor-stator mixer to eliminate air/foaming.',
      'Mill with 0.2–0.5 mm yttria-stabilized zirconia beads (wet media milling) or HPH (1,500 bar, 15 cycles).',
      'Monitor Z-average and D90 via DLS/laser diffraction until plateau (<300 nm).',
      'Separate milling beads and stabilize as liquid nanosuspension or spray-dry/lyophilize.',
    ],
    defaultExcipients: [
      { name: 'HPMC E5 / PVP K30', role: 'POLYMER', massMg: 80, notes: 'Steric surface stabilizer' },
      { name: 'Sodium Lauryl Sulfate / Poloxamer 188', role: 'SURFACTANT', massMg: 25, hlb: 29.0, notes: 'Electrostatic/wetting aid' },
      { name: 'Mannitol', role: 'CRYOPROTECTANT', massMg: 120, notes: 'Redispersant for dry cake' },
    ],
    pitfalls: [
      'Ostwald ripening and crystal growth during storage if stabilizer choice is suboptimal.',
      'Cannot fix low permeability or severe first-pass metabolism on its own.',
    ],
    cost: 'LOW',
  },
};

export interface ExcipientPreset {
  name: string;
  role: NanoExcipient['role'];
  massMg: number;
  hlb?: number;
  notes: string;
}

export const EXCIPIENT_PRESETS: ExcipientPreset[] = [
  // Solid & Core Lipids
  { name: 'Compritol 888 ATO', role: 'CORE_LIPID', massMg: 200, hlb: 2.0, notes: 'Glyceryl behenate (SLN/NLC)' },
  { name: 'Glyceryl Monostearate (GMS)', role: 'CORE_LIPID', massMg: 200, hlb: 3.8, notes: 'Solid lipid matrix' },
  { name: 'Precirol ATO 5', role: 'CORE_LIPID', massMg: 180, hlb: 2.0, notes: 'Glyceryl palmitostearate' },
  { name: 'Stearic Acid', role: 'CORE_LIPID', massMg: 150, hlb: 1.0, notes: 'Saturated fatty acid core' },
  { name: 'DPPC / HSPC Phospholipid', role: 'CORE_LIPID', massMg: 220, hlb: 8.0, notes: 'Liposome bilayer former' },
  { name: 'Cholesterol', role: 'LIQUID_LIPID', massMg: 60, hlb: 2.0, notes: 'Bilayer rigidity stabilizer' },
  // Liquid Lipids / Oils
  { name: 'Capryol 90', role: 'LIQUID_LIPID', massMg: 70, hlb: 6.0, notes: 'Propylene glycol monocaprylate' },
  { name: 'Miglyol 812 (MCT)', role: 'LIQUID_LIPID', massMg: 100, hlb: 1.5, notes: 'Medium-chain triglyceride' },
  { name: 'Capmul MCM', role: 'LIQUID_LIPID', massMg: 150, hlb: 5.5, notes: 'Mono/diglyceride oil (SEDDS)' },
  { name: 'Oleic Acid', role: 'LIQUID_LIPID', massMg: 120, hlb: 1.0, notes: 'Long-chain unsaturated oil' },
  { name: 'Labrafac Lipophile WL 1349', role: 'LIQUID_LIPID', massMg: 120, hlb: 1.0, notes: 'Neutral triglyceride oil' },
  // Polymers
  { name: 'PLGA 50:50 (30–60 kDa)', role: 'POLYMER', massMg: 240, notes: 'Biodegradable sustained-release' },
  { name: 'PLGA 75:25', role: 'POLYMER', massMg: 240, notes: 'Slower-degrading depot matrix' },
  { name: 'Chitosan (Low MW)', role: 'POLYMER', massMg: 100, notes: 'Mucoadhesive cationic polymer' },
  { name: 'HPMC E5', role: 'POLYMER', massMg: 80, notes: 'Steric nanocrystal stabilizer' },
  { name: 'Soluplus', role: 'POLYMER', massMg: 200, hlb: 14.0, notes: 'Amphiphilic graft copolymer' },
  // Surfactants & Co-Surfactants
  { name: 'Tween 80 (Polysorbate 80)', role: 'SURFACTANT', massMg: 110, hlb: 15.0, notes: 'Primary non-ionic O/W emulsifier' },
  { name: 'Tween 20 (Polysorbate 20)', role: 'SURFACTANT', massMg: 100, hlb: 16.7, notes: 'High-HLB O/W surfactant' },
  { name: 'Poloxamer 188 (Pluronic F68)', role: 'SURFACTANT', massMg: 120, hlb: 29.0, notes: 'Steric stabilizer (IV-compatible)' },
  { name: 'Poloxamer 407 (Pluronic F127)', role: 'SURFACTANT', massMg: 150, hlb: 22.0, notes: 'Thermo-sensitive / micelle former' },
  { name: 'Span 60 (Sorbitan Monostearate)', role: 'SURFACTANT', massMg: 180, hlb: 4.7, notes: 'Niosome bilayer surfactant' },
  { name: 'Kolliphor RH40', role: 'SURFACTANT', massMg: 180, hlb: 15.0, notes: 'SEDDS/nanoemulsion emulsifier' },
  { name: 'TPGS (Vitamin E PEG)', role: 'SURFACTANT', massMg: 60, hlb: 13.2, notes: 'P-gp inhibitor & solubilizer' },
  { name: 'Soy Lecithin', role: 'CO_SURFACTANT', massMg: 40, hlb: 8.0, notes: 'Biocompatible phospholipid' },
  { name: 'Transcutol P', role: 'CO_SURFACTANT', massMg: 80, hlb: 11.5, notes: 'Permeation enhancer & co-solvent' },
  // Stealth / Targeting / Cryo / Buffer
  { name: 'DSPE-PEG2000', role: 'STEALTH_PEG', massMg: 25, hlb: 13.5, notes: 'RES evasion / stealth corona' },
  { name: 'Trehalose', role: 'CRYOPROTECTANT', massMg: 100, notes: 'Lyophilization cake protectant' },
  { name: 'Mannitol', role: 'CRYOPROTECTANT', massMg: 100, notes: 'Bulking agent & redispersant' },
  { name: 'PBS Buffer (pH 7.4)', role: 'BUFFER', massMg: 100, notes: 'Isotonic hydration vehicle' },
];

export function createDefaultApiProfile(ledger?: ExperimentLedger): NanoApiProfile {
  const m1Name = ledger?.molecule_name || 'Curcumin';
  const smiles = ledger?.m2?.smiles || 'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O';
  const mw = ledger?.m5?.mw || 368.38;
  const sol = ledger?.m5?.baselineMgMl != null && ledger.m5.baselineMgMl > 0 ? ledger.m5.baselineMgMl : 0.011;
  return {
    name: m1Name,
    smiles,
    sourceLabel: ledger?.molecule_name ? 'Imported from Active Ledger' : 'Curcumin Reference Demo',
    mw,
    logP: 3.29,
    solubilityMgMl: sol,
    doseMg: 100,
    pKa: 8.38,
    meltingPointC: 183,
    tHalfHr: 1.5,
    permeabilityClass: 'HIGH',
    route: 'ORAL',
    dosingFrequency: 'BID',
    releaseGoal: 'SUSTAINED_12_24H',
    targetSite: 'SYSTEMIC',
    patientGroup: 'ADULT',
    targetPh: 6.8,
    dosageForm: 'CAPSULE_TABLET',
    effluxSubstrate: true,
    firstPassHigh: true,
    bbbOrTissueBarrier: true,
    intracellularTarget: false,
    chemicalLabile: true,
    cmaxToxicity: false,
    eprOrActiveTarget: true,
    resUptakeDesired: false,
    foodEffectHigh: true,
    polymorphRisk: true,
    excipientIncompat: false,
    coDeliveryNeeded: false,
    lowDosePotency: false,
    sterileRequired: false,
  };
}

/** Pull API properties seamlessly from Modules 1, 2, 5, 6, 7 in the live ledger. */
export function buildApiFromLedger(ledger: ExperimentLedger, prev: NanoApiProfile): NanoApiProfile {
  const lockedMol = ledger.module2_molecules?.find((m) => m.mol_id === ledger.locked_mol_id) || ledger.module2_molecules?.[0];
  const m5Sol = ledger.m5?.baselineMgMl > 0 ? ledger.m5.baselineMgMl : prev.solubilityMgMl;
  const mw = ledger.m5?.mw > 0 ? ledger.m5.mw : prev.mw;
  const name = ledger.molecule_name || prev.name;
  const smiles = lockedMol?.identity?.canonical_smiles || ledger.m2?.smiles || prev.smiles;
  return {
    ...prev,
    name,
    smiles,
    mw: Number(mw.toFixed(2)),
    solubilityMgMl: Number(m5Sol.toFixed(4)),
    sourceLabel: 'Synced from Modules 1 / 2 / 5',
  };
}

/** 8-Dimension Weighted Gap Analysis Engine + Simpler-First Benchmark + Stop-Gates. */
export function computeGapAnalysis(api: NanoApiProfile): GapAnalysisReport {
  const doRatio = api.solubilityMgMl > 0 ? Number((api.doseMg / (api.solubilityMgMl * 250)).toFixed(2)) : 9999;
  const highSol = doRatio <= 1.0;
  const highPerm = api.permeabilityClass === 'HIGH';
  const bcsClass: 'I' | 'II' | 'III' | 'IV' =
    highSol && highPerm ? 'I' : !highSol && highPerm ? 'II' : highSol && !highPerm ? 'III' : 'IV';

  // 1. Biopharmaceutics & Solubility (weight 20%)
  const d1Drivers: string[] = [];
  let s1 = 15;
  if (doRatio > 100) { s1 += 55; d1Drivers.push(`Severe D₀ = ${doRatio.toFixed(0)} (>100, dissolution-limited)`); }
  else if (doRatio > 10) { s1 += 40; d1Drivers.push(`High D₀ = ${doRatio.toFixed(1)} (BCS ${bcsClass})`); }
  else if (doRatio > 1) { s1 += 20; d1Drivers.push(`Moderate D₀ = ${doRatio.toFixed(2)} (>1)`); }
  if (api.logP > 3.5) { s1 += 15; d1Drivers.push(`High lipophilicity (logP ${api.logP}) — poor wetting/sink risk`); }
  if (api.foodEffectHigh) { s1 += 15; d1Drivers.push('Significant fed/fasted food-effect swing'); }

  // 2. Permeability & Membrane Barriers (weight 15%)
  const d2Drivers: string[] = [];
  let s2 = 10;
  if (!highPerm) { s2 += 35; d2Drivers.push('Low passive membrane permeability'); }
  if (api.effluxSubstrate) { s2 += 25; d2Drivers.push('P-gp / BCRP / MRP efflux transporter liability'); }
  if (api.bbbOrTissueBarrier) { s2 += 20; d2Drivers.push(`Tissue barrier (${api.route === 'OCULAR' ? 'corneal/retinal' : 'BBB/dermal/mucus'})`); }
  if (api.intracellularTarget) { s2 += 20; d2Drivers.push('Intracellular / endosomal escape required'); }

  // 3. PK, Metabolism & Stability (weight 15%)
  const d3Drivers: string[] = [];
  let s3 = 10;
  if (api.firstPassHigh) { s3 += 35; d3Drivers.push('High hepatic/gut-wall first-pass metabolism'); }
  if (api.tHalfHr < 4) { s3 += 25; d3Drivers.push(`Short systemic t½ (${api.tHalfHr} h) — sustained release helpful`); }
  if (api.chemicalLabile) { s3 += 25; d3Drivers.push('Hydrolysis / oxidation / enzymatic lability'); }
  if (api.cmaxToxicity) { s3 += 20; d3Drivers.push('Cmax-driven toxicity / narrow therapeutic index'); }
  if (api.releaseGoal === 'SUSTAINED_12_24H' || api.releaseGoal === 'PULSATILE') {
    s3 += 18; d3Drivers.push(`Target release: ${api.releaseGoal === 'SUSTAINED_12_24H' ? 'sustained 12–24 h' : 'pulsatile'} kinetics`);
  }
  if (api.dosingFrequency === 'QD' || api.dosingFrequency === 'WEEKLY') {
    s3 += 14; d3Drivers.push(`Low dosing frequency (${api.dosingFrequency}) favors depot/extended release`);
  }

  // 4. Disease, Targeting & Route Drivers (weight 15%)
  const d4Drivers: string[] = [];
  let s4 = 15;
  if (api.eprOrActiveTarget) { s4 += 35; d4Drivers.push('EPR / active ligand-mediated targeting hypothesis'); }
  if (api.resUptakeDesired) { s4 += 25; d4Drivers.push('Macrophage / RES uptake targeted'); }
  if (api.route !== 'ORAL') { s4 += 30; d4Drivers.push(`Route-specific constraints (${api.route.replace(/_/g, ' ')})`); }
  if (api.targetSite && api.targetSite !== 'SYSTEMIC') {
    s4 += 22; d4Drivers.push(`Site-directed delivery to ${api.targetSite.replace(/_/g, ' ')}`);
  }
  if (api.releaseGoal === 'SITE_TRIGGERED') {
    s4 += 18; d4Drivers.push('Site/pH-triggered release required');
  }

  // 5. Solid-State & Physicochemical (weight 10%)
  const d5Drivers: string[] = [];
  let s5 = 10;
  if (api.meltingPointC > 200) { s5 += 45; d5Drivers.push(`High lattice energy (Tm = ${api.meltingPointC} °C)`); }
  else if (api.meltingPointC > 150) { s5 += 25; d5Drivers.push(`Moderate–high melting point (Tm = ${api.meltingPointC} °C)`); }
  if (api.polymorphRisk) { s5 += 30; d5Drivers.push('Polymorphic conversion / amorphous instability risk'); }
  if (api.mw > 500) { s5 += 15; d5Drivers.push(`Large footprint (MW = ${api.mw} Da)`); }

  // 6. Formulation & Compatibility (weight 8%)
  const d6Drivers: string[] = [];
  let s6 = 15;
  if (api.excipientIncompat) { s6 += 40; d6Drivers.push('Sensitivity to conventional pH/cosolvents'); }
  if (api.coDeliveryNeeded) { s6 += 35; d6Drivers.push('Synchronized co-delivery / bioenhancer required'); }
  if (api.chemicalLabile) { s6 += 15; d6Drivers.push('Microenvironment shielding (light/acid/metal)'); }
  if (api.targetPh != null && (api.targetPh <= 2.5 || api.targetPh <= 5.8)) {
    s6 += 16; d6Drivers.push(`Acidic target pH (${api.targetPh}) — precipitation / ionization risk`);
  }

  // 7. Manufacturing, Scale-Up & CMC (weight 9%)
  const d7Drivers: string[] = [];
  let s7 = 20;
  if (api.lowDosePotency) { s7 += 30; d7Drivers.push('High-potency content uniformity challenge'); }
  if (api.sterileRequired || api.route === 'IV_PARENTERAL' || api.route === 'OCULAR') {
    s7 += 30; d7Drivers.push('Sterile filtration / aseptic CMC stress requirement');
  }
  if (api.doseMg > 250) { s7 += 15; d7Drivers.push('High unit dose increases carrier mass & COGS burden'); }
  if (api.dosageForm === 'LYOPHILIZED_CAKE') {
    s7 += 18; d7Drivers.push('Lyophilized cake requires cryoprotectant & freeze–thaw control');
  } else if (api.dosageForm === 'EYE_DROPS' || api.dosageForm === 'INHALER') {
    s7 += 18; d7Drivers.push(`${api.dosageForm.replace(/_/g, ' ')} adds tonicity / aerodynamic CQA burden`);
  }

  // 8. Safety, Toxicology & Regulatory Gates (weight 8%)
  const d8Drivers: string[] = [];
  let s8 = 20;
  if (api.cmaxToxicity) { s8 += 30; d8Drivers.push('Narrow TI — carrier must not add acute toxicity'); }
  if (api.route === 'IV_PARENTERAL') { s8 += 30; d8Drivers.push('IV CARPA / hemolysis / endotoxin scrutiny'); }
  if (doRatio > 50) { s8 += 15; d8Drivers.push('High excipient load needed if conventional solubilization used'); }
  if (api.patientGroup === 'PEDIATRIC') {
    s8 += 25; d8Drivers.push('Pediatric population — strict surfactant/solvent safety & volume caps');
  } else if (api.patientGroup === 'GERIATRIC') {
    s8 += 12; d8Drivers.push('Geriatric population — altered clearance & swallowing/compliance needs');
  }

  const mkDomain = (id: string, domain: string, weight: number, raw: number, drivers: string[]): GapDomainScore => {
    const score = clamp(Math.round(raw), 0, 100);
    return {
      id,
      domain,
      weight,
      score,
      status: score >= 65 ? 'CRITICAL' : score >= 40 ? 'ELEVATED' : 'LOW',
      drivers: drivers.length ? drivers : ['Within nominal baseline window'],
    };
  };

  const domains: GapDomainScore[] = [
    mkDomain('bio', '1. Biopharmaceutics & Solubility', 20, s1, d1Drivers),
    mkDomain('perm', '2. Permeability & Membrane Barriers', 15, s2, d2Drivers),
    mkDomain('pk', '3. PK, Metabolism & Stability', 15, s3, d3Drivers),
    mkDomain('target', '4. Disease, Targeting & Route', 15, s4, d4Drivers),
    mkDomain('solid', '5. Solid-State & Physicochemical', 10, s5, d5Drivers),
    mkDomain('compat', '6. Formulation & Compatibility', 8, s6, d6Drivers),
    mkDomain('cmc', '7. Manufacturing, Scale-Up & CMC', 9, s7, d7Drivers),
    mkDomain('safety', '8. Safety, Toxicology & Regulatory', 8, s8, d8Drivers),
  ];

  const weightedScore = Math.round(domains.reduce((acc, d) => acc + d.score * (d.weight / 100), 0));

  // Simpler-First Benchmark
  const simplerBenchmarks: SimplerBenchmarkItem[] = [
    {
      option: 'Salt Selection',
      fitScore: api.pKa != null && !api.chemicalLabile && !api.eprOrActiveTarget ? clamp(72 - (api.firstPassHigh ? 25 : 0), 15, 90) : 22,
      pros: 'Lowest CMC cost, high dose capacity, straightforward scale-up.',
      limitation: 'Does not solve lipophilic permeability, P-gp efflux, or targeting needs.',
      verdict: api.pKa != null && weightedScore < 42 ? 'TRY FIRST' : 'INSUFFICIENT',
    },
    {
      option: 'Cocrystals',
      fitScore: api.polymorphRisk && !api.intracellularTarget ? 54 : 30,
      pros: 'Improves dissolution rate and solid-state stability without high excipient load.',
      limitation: 'Risk of supersaturation crash and still vulnerable to first-pass CYP clearance.',
      verdict: weightedScore < 40 ? 'TRY FIRST' : 'ALTERNATIVE',
    },
    {
      option: 'Cyclodextrin Complexation',
      fitScore: api.doseMg <= 50 && api.logP >= 2 ? 58 : 28,
      pros: 'Fast aqueous solubilization and clear regulatory precedent.',
      limitation: 'High host:guest mass ratio impractical for doses >100 mg; no targeting.',
      verdict: api.doseMg <= 50 && weightedScore < 48 ? 'TRY FIRST' : 'INSUFFICIENT',
    },
    {
      option: 'Amorphous Solid Dispersion (ASD)',
      fitScore: bcsClass === 'II' && !api.eprOrActiveTarget && !api.bbbOrTissueBarrier ? 76 : 45,
      pros: 'Commercial workhorse for BCS II oral bioavailability boost.',
      limitation: 'Limited protection against active efflux, Cmax spikes, or non-oral barriers.',
      verdict: bcsClass === 'II' && !api.eprOrActiveTarget && api.route === 'ORAL' && weightedScore < 55 ? 'TRY FIRST' : 'ALTERNATIVE',
    },
    {
      option: 'Simple Lipid Solution / Cosolvent',
      fitScore: api.logP >= 3 && !api.chemicalLabile && api.route === 'ORAL' ? 60 : 25,
      pros: 'Simple manufacturing and rapid lymphatic exposure.',
      limitation: 'Poor chemical/light protection, cosolvent toxicity, precipitation on dilution.',
      verdict: 'ALTERNATIVE',
    },
  ];

  const biologicalNeedPass = weightedScore >= 40 || domains.slice(0, 4).some((d) => d.score >= 60);
  const feasibilityPass = api.doseMg <= 1000 && !(api.route === 'IV_PARENTERAL' && api.doseMg > 500);
  const simplerFirstPass = !simplerBenchmarks.some((b) => b.verdict === 'TRY FIRST' && b.fitScore >= 72);

  const overallVerdict =
    biologicalNeedPass && feasibilityPass && simplerFirstPass
      ? 'NANO_RECOMMENDED'
      : biologicalNeedPass
        ? 'CONDITIONAL_NANO'
        : 'SIMPLER_FORM_FIRST';

  const topProblems = [...domains]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .flatMap((d) => d.drivers)
    .slice(0, 5);

  return {
    doRatio,
    bcsClass,
    weightedScore,
    domains,
    simplerBenchmarks,
    stopGates: {
      biologicalNeedPass,
      feasibilityPass,
      simplerFirstPass,
      overallVerdict,
      summary:
        overallVerdict === 'NANO_RECOMMENDED'
          ? `Weighted nano-need score ${weightedScore}/100 passes all 3 stop-gates. A nanocarrier addresses gaps that simpler salt/ASD/cosolvent forms cannot resolve.`
          : overallVerdict === 'CONDITIONAL_NANO'
            ? `Score ${weightedScore}/100 shows targeted nano benefit, but compare head-to-head against ASD or cyclodextrin before locking CMC investment.`
            : `Score ${weightedScore}/100 indicates simpler oral/solid-state forms (salt, cocrystal, ASD) should be screened first.`,
    },
    topProblems,
  };
}

/** Rank best-fit nanocarriers from the API profile & 8-dimension gap report. */
export function recommendCarriers(api: NanoApiProfile, gap: GapAnalysisReport): CarrierRecommendation[] {
  const scores: Record<NanoCarrierType, number> = {
    NLC: 55,
    SLN: 52,
    LIPOSOME: 42,
    PLGA_NP: 48,
    NANOEMULSION: 50,
    NIOSOME: 38,
    LNP: 28,
    MICELLE: 40,
    NANOCRYSTAL: 42,
  };

  if (api.logP >= 2.5) { scores.NLC += 22; scores.SLN += 18; scores.NANOEMULSION += 16; scores.MICELLE += 12; }
  if (api.chemicalLabile) { scores.NLC += 12; scores.SLN += 10; scores.PLGA_NP += 10; scores.LIPOSOME += 8; }
  if (api.firstPassHigh && api.route === 'ORAL') { scores.NLC += 15; scores.SLN += 12; scores.NANOEMULSION += 12; }
  if (api.eprOrActiveTarget || api.route === 'IV_PARENTERAL') { scores.LIPOSOME += 24; scores.PLGA_NP += 18; scores.LNP += 15; }
  if (api.intracellularTarget) { scores.LNP += 32; scores.LIPOSOME += 18; scores.PLGA_NP += 14; }
  if (api.effluxSubstrate) { scores.NLC += 10; scores.MICELLE += 12; scores.PLGA_NP += 8; }
  if (api.tHalfHr < 3) { scores.PLGA_NP += 16; scores.SLN += 10; scores.NLC += 10; }
  if (api.route === 'OCULAR' || api.route === 'TOPICAL_TRANSDERMAL') { scores.NLC += 16; scores.NIOSOME += 20; scores.NANOEMULSION += 14; scores.SLN += 10; }
  if (api.meltingPointC > 200 && api.permeabilityClass === 'HIGH') { scores.NANOCRYSTAL += 24; }
  if (api.doseMg > 200 && api.route === 'ORAL') { scores.NANOCRYSTAL += 18; scores.NLC -= 6; }
  if (gap.bcsClass === 'IV') { scores.NLC += 12; scores.PLGA_NP += 12; scores.LIPOSOME += 10; }

  // Step 2 clinical & dosage-design boosts
  if (api.releaseGoal === 'IMMEDIATE') { scores.NANOEMULSION += 18; scores.NANOCRYSTAL += 16; scores.MICELLE += 14; scores.PLGA_NP -= 8; }
  else if (api.releaseGoal === 'SUSTAINED_12_24H') { scores.PLGA_NP += 18; scores.SLN += 14; scores.NLC += 14; }
  else if (api.releaseGoal === 'PULSATILE') { scores.PLGA_NP += 14; scores.LIPOSOME += 10; }
  else if (api.releaseGoal === 'SITE_TRIGGERED') { scores.LNP += 16; scores.LIPOSOME += 16; scores.PLGA_NP += 12; }

  if (api.dosingFrequency === 'WEEKLY') { scores.PLGA_NP += 20; scores.SLN += 10; scores.NLC += 8; }
  else if (api.dosingFrequency === 'QD') { scores.PLGA_NP += 10; scores.NLC += 8; scores.SLN += 8; }

  if (api.targetSite === 'BRAIN_BBB') { scores.SLN += 14; scores.NLC += 14; scores.PLGA_NP += 12; scores.LIPOSOME += 12; }
  else if (api.targetSite === 'TUMOR') { scores.LIPOSOME += 18; scores.PLGA_NP += 16; scores.LNP += 12; }
  else if (api.targetSite === 'LIVER_RES') { scores.LNP += 18; scores.LIPOSOME += 14; scores.SLN += 12; }
  else if (api.targetSite === 'OCULAR' || api.targetSite === 'SKIN') { scores.NIOSOME += 16; scores.NLC += 14; scores.NANOEMULSION += 12; }
  else if (api.targetSite === 'LUNG') { scores.NANOCRYSTAL += 12; scores.LIPOSOME += 12; scores.PLGA_NP += 12; }

  if (api.patientGroup === 'PEDIATRIC') { scores.NLC += 8; scores.SLN += 8; scores.LIPOSOME += 6; scores.NANOEMULSION -= 8; }
  if (api.dosageForm === 'LYOPHILIZED_CAKE') { scores.PLGA_NP += 10; scores.NANOCRYSTAL += 10; scores.LIPOSOME += 8; }
  else if (api.dosageForm === 'GEL_CREAM') { scores.NLC += 14; scores.SLN += 12; scores.NIOSOME += 12; scores.NANOEMULSION += 10; }
  else if (api.dosageForm === 'EYE_DROPS') { scores.NANOEMULSION += 14; scores.NIOSOME += 12; scores.SLN += 10; }
  else if (api.dosageForm === 'INHALER') { scores.NANOCRYSTAL += 12; scores.PLGA_NP += 10; scores.LIPOSOME += 10; }

  if (api.targetPh != null && api.targetPh <= 5.8) { scores.PLGA_NP += 8; scores.NLC += 8; scores.LNP += 10; }

  const sorted = (Object.keys(scores) as NanoCarrierType[])
    .sort((a, b) => scores[b] - scores[a])
    .slice(0, 6);

  return sorted.map((carrier, idx) => {
    const meta = CARRIER_META[carrier];
    const baseSize = carrier === 'MICELLE' ? 45 : carrier === 'NANOEMULSION' ? 85 : carrier === 'LIPOSOME' ? 120 : carrier === 'LNP' ? 88 : carrier === 'NLC' ? 140 : carrier === 'SLN' ? 155 : carrier === 'PLGA_NP' ? 165 : carrier === 'NIOSOME' ? 190 : 240;
    const baseEe = carrier === 'NANOCRYSTAL' ? 98 : carrier === 'NANOEMULSION' ? 95 : carrier === 'NLC' ? 88 : carrier === 'LNP' ? 90 : carrier === 'SLN' ? 79 : carrier === 'PLGA_NP' ? 76 : carrier === 'MICELLE' ? 72 : 74;
    const baseDl = carrier === 'NANOCRYSTAL' ? 70 : carrier === 'NANOEMULSION' ? 12 : carrier === 'NLC' ? 14 : carrier === 'SLN' ? 8.5 : carrier === 'PLGA_NP' ? 10.5 : carrier === 'LIPOSOME' ? 7.5 : 9.0;
    const siteTag = api.targetSite && api.targetSite !== 'SYSTEMIC' ? `, target ${api.targetSite.replace(/_/g, ' ')}` : '';
    const relTag = api.releaseGoal ? `, ${api.releaseGoal.replace(/_/g, ' ').toLowerCase()} release` : '';
    return {
      carrier,
      label: meta.label,
      score: clamp(Math.round(scores[carrier] - idx * 1.5), 25, 99),
      rationale: `Matches ${api.route.replace(/_/g, ' ')} route, BCS Class ${gap.bcsClass} (D₀ = ${gap.doRatio}), logP ${api.logP}${siteTag}${relTag}.`,
      targetSizeNm: baseSize,
      targetPdi: carrier === 'NANOCRYSTAL' ? 0.24 : carrier === 'LNP' ? 0.14 : 0.19,
      targetZetaMv: carrier === 'LNP' ? -5 : carrier === 'LIPOSOME' ? -18 : -24,
      expectedEePct: baseEe,
      expectedDlPct: baseDl,
      primaryMethod: meta.method,
      processSteps: meta.steps,
      defaultExcipients: meta.defaultExcipients.map((e, i) => ({ ...e, id: `ex_${carrier}_${i}` })),
      pitfallWarnings: meta.pitfalls,
    };
  });
}

/** Deterministic mechanistic simulation for N1, N2, N3... carrier variants. */
export function simulateVariant(v: Omit<NanoFormulationVariant, 'predictedSizeNm' | 'predictedPdi' | 'predictedZetaMv' | 'predictedEePct' | 'predictedDlPct' | 'predictedYieldPct' | 'blendHlb' | 'lipidToDrug' | 'solidsPct' | 'riskScore' | 'estCostIndex' | 'releaseProfile'>): NanoFormulationVariant {
  const api = Math.max(0.01, v.apiMassMg);
  const coreMass = v.excipients.filter((e) => e.role === 'CORE_LIPID' || e.role === 'LIQUID_LIPID' || e.role === 'POLYMER').reduce((s, e) => s + Math.max(0, e.massMg), 0);
  const surfMass = v.excipients.filter((e) => e.role === 'SURFACTANT' || e.role === 'CO_SURFACTANT').reduce((s, e) => s + Math.max(0, e.massMg), 0);
  const hlbItems = v.excipients.filter((e) => e.hlb != null && e.massMg > 0);
  const hlbSumMass = hlbItems.reduce((s, e) => s + e.massMg, 0);
  const blendHlb = hlbSumMass > 0 ? Number((hlbItems.reduce((s, e) => s + (e.hlb ?? 0) * e.massMg, 0) / hlbSumMass).toFixed(2)) : 12.0;

  const totalNonSolvent = api + v.excipients.filter((e) => e.role !== 'SOLVENT' && e.role !== 'BUFFER').reduce((s, e) => s + Math.max(0, e.massMg), 0);
  const vol = Math.max(0.1, v.aqueousVolumeMl);
  const solidsPct = Number(((totalNonSolvent / (vol * 1000)) * 100).toFixed(2));
  const lipidToDrug = Number((coreMass / api).toFixed(2));

  const surfRatio = surfMass / Math.max(1, coreMass);
  const baseSize = v.carrier === 'MICELLE' ? 42 : v.carrier === 'NANOEMULSION' ? 80 : v.carrier === 'LNP' ? 85 : v.carrier === 'LIPOSOME' ? 115 : v.carrier === 'NLC' ? 138 : v.carrier === 'SLN' ? 158 : v.carrier === 'PLGA_NP' ? 168 : v.carrier === 'NIOSOME' ? 185 : 235;
  const predictedSizeNm = Number(clamp(baseSize * (1 + (solidsPct - 3) * 0.04) * (1 - (surfRatio - 0.45) * 0.35) + (v.pegylated ? 12 : 0) + (v.targeted ? 10 : 0), 25, 480).toFixed(1));
  const predictedPdi = Number(clamp(0.16 + Math.abs(surfRatio - 0.5) * 0.14 + Math.max(0, solidsPct - 5) * 0.015, 0.08, 0.48).toFixed(3));
  const predictedZetaMv = Number(clamp((v.pegylated ? -12 : -26) - (surfRatio * 6) + (v.carrier === 'LNP' ? 14 : 0), -48, 35).toFixed(1));

  const carrierEeCap = v.carrier === 'NANOCRYSTAL' ? 98 : v.carrier === 'NANOEMULSION' ? 96 : v.carrier === 'NLC' ? 93 : v.carrier === 'LNP' ? 94 : v.carrier === 'SLN' ? 86 : v.carrier === 'PLGA_NP' ? 85 : 82;
  const ratioBoost = Math.min(10, Math.log10(Math.max(1, lipidToDrug)) * 11);
  const predictedEePct = Number(clamp(carrierEeCap - 10 + ratioBoost - Math.max(0, 0.25 - surfRatio) * 18, 25, 99.2).toFixed(2));
  const entrapped = (api * predictedEePct) / 100;
  const predictedDlPct = Number(clamp((entrapped / Math.max(0.01, coreMass + entrapped)) * 100, 0.1, 90).toFixed(2));
  const predictedYieldPct = Number(clamp(100 - v.processLossPct - (v.carrier === 'PLGA_NP' ? 6 : 2), 45, 99).toFixed(1));

  let risk = 18;
  if (predictedPdi > 0.3) risk += 22;
  if (predictedSizeNm > 250 && v.route === 'IV_PARENTERAL') risk += 24;
  if (Math.abs(predictedZetaMv) < 12 && !v.pegylated) risk += 16;
  if (lipidToDrug < 1 && v.carrier !== 'NANOCRYSTAL') risk += 18;
  if (solidsPct > 8) risk += 12;
  const riskScore = clamp(Math.round(risk), 5, 95);

  const kRel = v.carrier === 'PLGA_NP' ? 0.12 : v.carrier === 'SLN' ? 0.18 : v.carrier === 'NLC' ? 0.16 : v.carrier === 'LIPOSOME' ? 0.22 : v.carrier === 'NANOEMULSION' ? 0.38 : 0.25;
  const nExp = v.carrier === 'PLGA_NP' ? 0.62 : v.carrier === 'NLC' ? 0.55 : v.carrier === 'NANOEMULSION' ? 0.45 : 0.5;
  const timePts = [0, 0.5, 1, 2, 4, 6, 8, 12, 18, 24];
  const releaseProfile = timePts.map((hr) => ({
    hr,
    pct: Number(clamp(hr === 0 ? 0 : 100 * (1 - Math.exp(-kRel * Math.pow(hr, nExp))), 0, 100).toFixed(1)),
  }));

  return {
    ...v,
    predictedSizeNm,
    predictedPdi,
    predictedZetaMv,
    predictedEePct,
    predictedDlPct,
    predictedYieldPct,
    blendHlb,
    lipidToDrug,
    solidsPct,
    riskScore,
    estCostIndex: CARRIER_META[v.carrier].cost,
    releaseProfile,
  };
}

export function createInitialModule8Assessment(ledger?: ExperimentLedger): Module8Assessment {
  const api = createDefaultApiProfile(ledger);
  const gapReport = computeGapAnalysis(api);
  const recommendations = recommendCarriers(api, gapReport);
  const top = recommendations[0];
  const second = recommendations[1] || top;

  const v1 = simulateVariant({
    id: 'N1',
    label: `${CARRIER_META[top.carrier].short} Baseline`,
    carrier: top.carrier,
    route: api.route,
    apiMassMg: ledger?.m8?.drugMassMg || api.doseMg,
    aqueousVolumeMl: ledger?.m8?.aqueousVolumeMl || 20,
    overagePct: ledger?.m8?.overagePct || 5,
    processLossPct: 4,
    scaleFactor: ledger?.m8?.scaleFactor || 10,
    excipients: top.defaultExcipients.map((e) => ({ ...e })),
    pegylated: false,
    targeted: api.eprOrActiveTarget,
  });

  const v2 = simulateVariant({
    id: 'N2',
    label: `${CARRIER_META[second.carrier].short} Alternative`,
    carrier: second.carrier,
    route: api.route,
    apiMassMg: ledger?.m8?.drugMassMg || api.doseMg,
    aqueousVolumeMl: ledger?.m8?.aqueousVolumeMl || 20,
    overagePct: ledger?.m8?.overagePct || 5,
    processLossPct: 5,
    scaleFactor: ledger?.m8?.scaleFactor || 10,
    excipients: second.defaultExcipients.map((e) => ({ ...e })),
    pegylated: second.carrier === 'LIPOSOME' || second.carrier === 'LNP',
    targeted: false,
  });

  return {
    api,
    gapReport,
    recommendations,
    variants: [v1, v2],
    activeVariantId: v1.id,
    literature: [],
    updatedAt: new Date().toISOString(),
  };
}

export function toLegacyNanoBatch(v: NanoFormulationVariant): NanoBatchData {
  const lipid = v.excipients.filter((e) => e.role === 'CORE_LIPID' || e.role === 'LIQUID_LIPID' || e.role === 'POLYMER').reduce((s, e) => s + e.massMg, 0);
  const surf = v.excipients.filter((e) => e.role === 'SURFACTANT' || e.role === 'CO_SURFACTANT').reduce((s, e) => s + e.massMg, 0);
  const unentrapped = v.apiMassMg * (1 - v.predictedEePct / 100);
  return {
    batchName: `${v.id} — ${v.label}`,
    drugMassMg: v.apiMassMg,
    lipidMassMg: Math.round(lipid),
    surfactantMassMg: Math.round(surf),
    aqueousVolumeMl: v.aqueousVolumeMl,
    unentrappedDrugMg: Number(unentrapped.toFixed(2)),
    overagePct: v.overagePct,
    scaleFactor: v.scaleFactor,
  };
}

/* ==========================================================================
 * CORE NANOTECHNOLOGY FORMULAS & EVALUATION SUITE
 * ========================================================================== */
export const calcPdi = (sdNm: number, meanNm: number) => (meanNm > 0 ? Math.pow(sdNm / meanNm, 2) : 0);
export const calcSsa = (densityGCm3: number, diameterNm: number) => (densityGCm3 > 0 && diameterNm > 0 ? 6 / (densityGCm3 * (diameterNm / 1000)) : 0); // m²/g
export const calcAreaToVolume = (radiusNm: number) => (radiusNm > 0 ? 3 / radiusNm : 0); // nm⁻¹
export const calcEePct = (wTotal: number, wFree: number) => (wTotal > 0 ? ((wTotal - wFree) / wTotal) * 100 : 0);
export const calcDlPct = (wEntrapped: number, wCarrier: number) => (wCarrier + wEntrapped > 0 ? (wEntrapped / (wCarrier + wEntrapped)) * 100 : 0);
export const calcYieldPct = (wRecovered: number, wApi: number, wExcipients: number) => (wApi + wExcipients > 0 ? (wRecovered / (wApi + wExcipients)) * 100 : 0);
export const calcDaviesHlb = (sumHydrophilic: number, sumLipophilic: number) => 7 + sumHydrophilic - sumLipophilic;
export const calcOsmolarity = (concGL: number, mwDa: number, ions: number) => (mwDa > 0 ? (concGL / mwDa) * ions * 1000 : 0);
export const calcF2Similarity = (ref: number[], test: number[]) => {
  const n = Math.min(ref.length, test.length);
  if (n === 0) return 0;
  const sse = ref.slice(0, n).reduce((s, r, i) => s + Math.pow(r - test[i], 2), 0);
  return 50 * Math.log10(100 / Math.sqrt(1 + sse / n));
};
export const calcArrheniusK = (A: number, eaKjMol: number, tempC: number) => {
  const R = 8.314e-3; // kJ/(mol·K)
  return A * Math.exp(-eaKjMol / (R * (tempC + 273.15)));
};
export const calcT90 = (kPerDay: number) => (kPerDay > 0 ? 0.105 / kPerDay : 0);

export interface ReleaseKineticsFit {
  zeroOrderR2: number;
  zeroOrderK: number;
  firstOrderR2: number;
  firstOrderK: number;
  higuchiR2: number;
  higuchiK: number;
  peppasR2: number;
  peppasK: number;
  peppasN: number;
  bestModel: 'Zero-Order' | 'First-Order' | 'Higuchi' | 'Korsmeyer–Peppas';
  bestR2: number;
  mechanism: string;
}

function olsR2(xs: number[], ys: number[]): { r2: number; slope: number; intercept: number } {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return { r2: 0, slope: 0, intercept: 0 };
  const mx = xs.slice(0, n).reduce((s, v) => s + v, 0) / n;
  const my = ys.slice(0, n).reduce((s, v) => s + v, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mx;
    const dy = ys[i] - my;
    sxx += dx * dx;
    sxy += dx * dy;
    syy += dy * dy;
  }
  const slope = sxx > 1e-12 ? sxy / sxx : 0;
  const intercept = my - slope * mx;
  if (syy <= 1e-12) return { r2: 1, slope, intercept };
  let sse = 0;
  for (let i = 0; i < n; i++) {
    const err = ys[i] - (intercept + slope * xs[i]);
    sse += err * err;
  }
  return { r2: clamp(1 - sse / syy, 0, 1), slope, intercept };
}

/**
 * Fit all 4 classical pharmaceutical release kinetic models via OLS regression
 * (Zero-Order, First-Order, Higuchi, and Korsmeyer–Peppas on initial <= 60% release).
 */
export function fitReleaseKinetics(profile: Array<{ hr: number; pct: number }>): ReleaseKineticsFit {
  const pts = profile.filter((p) => Number.isFinite(p.hr) && Number.isFinite(p.pct));
  const tAll = pts.map((p) => p.hr);
  const qAll = pts.map((p) => p.pct);

  // 1. Zero-Order: Q_t = Q_0 + K_0 * t
  const zo = olsR2(tAll, qAll);

  // 2. First-Order: ln(100 - Q_t) = ln(100) - K_1 * t
  const foPts = pts.filter((p) => p.pct < 99.5);
  const fo = olsR2(foPts.map((p) => p.hr), foPts.map((p) => Math.log(Math.max(0.5, 100 - p.pct))));

  // 3. Higuchi: Q_t = K_H * sqrt(t)
  const hig = olsR2(tAll.map((t) => Math.sqrt(Math.max(0, t))), qAll);

  // 4. Korsmeyer-Peppas: ln(Q_t / 100) = ln(K_KP) + n * ln(t), strictly t > 0 and Q_t <= 60% (fallback: first 4 t>0 pts)
  let kpPts = pts.filter((p) => p.hr > 0 && p.pct > 0 && p.pct <= 60);
  if (kpPts.length < 3) kpPts = pts.filter((p) => p.hr > 0 && p.pct > 0).slice(0, 4);
  const kp = olsR2(kpPts.map((p) => Math.log(p.hr)), kpPts.map((p) => Math.log(Math.max(1e-4, p.pct / 100))));

  const candidates: Array<{ name: ReleaseKineticsFit['bestModel']; r2: number }> = [
    { name: 'Korsmeyer–Peppas', r2: kp.r2 },
    { name: 'Higuchi', r2: hig.r2 },
    { name: 'First-Order', r2: fo.r2 },
    { name: 'Zero-Order', r2: zo.r2 },
  ];
  candidates.sort((a, b) => b.r2 - a.r2);
  const best = candidates[0];

  const nExp = kp.slope;
  const mechanism =
    nExp <= 0.45
      ? 'Fickian diffusion'
      : nExp < 0.89
        ? 'Anomalous (diffusion + erosion)'
        : Math.abs(nExp - 0.89) <= 0.05
          ? 'Case-II / Zero-Order transport'
          : 'Super Case-II erosion';

  return {
    zeroOrderR2: Number(zo.r2.toFixed(4)),
    zeroOrderK: Number(zo.slope.toFixed(3)),
    firstOrderR2: Number(fo.r2.toFixed(4)),
    firstOrderK: Number(Math.abs(fo.slope).toFixed(4)),
    higuchiR2: Number(hig.r2.toFixed(4)),
    higuchiK: Number(hig.slope.toFixed(3)),
    peppasR2: Number(kp.r2.toFixed(4)),
    peppasK: Number(Math.exp(kp.intercept).toFixed(4)),
    peppasN: Number(nExp.toFixed(3)),
    bestModel: best.name,
    bestR2: Number(best.r2.toFixed(4)),
    mechanism,
  };
}

export const EVALUATION_TEST_MATRIX = [
  { category: 'Particle & Colloid Metrics', tests: 'DLS (Z-avg, PDI), NTA, Laser Diffraction', purpose: 'Mean size, multimodal aggregates, fines, batch drift' },
  { category: 'Surface Charge & Stability', tests: 'Zeta Potential (ζ), pH-titration ζ', purpose: 'Electrostatic repulsion, flocculation risk, salt screening' },
  { category: 'Morphology & Ultrastructure', tests: 'TEM / Cryo-TEM, SEM, AFM', purpose: 'Shape, core–shell lamellae, surface roughness' },
  { category: 'Solid State & Crystallinity', tests: 'DSC, TGA, PXRD, FTIR / Raman', purpose: 'Polymorphism, amorphization, drug–carrier interactions' },
  { category: 'Encapsulation & Assay', tests: 'HPLC / UPLC / LC-MS, ultrafiltration/SEC', purpose: 'True assay, free vs. bound fraction, mass balance' },
  { category: 'Release & Permeation', tests: 'Dialysis bag, USP 1/2/4, Franz cell, PAMPA/Caco-2', purpose: 'Burst vs. sustained release, sink maintenance, flux' },
  { category: 'Rheology & Interfacial', tests: 'Rotational/oscillatory rheometry, tensiometry', purpose: 'Viscosity, yield stress, thixotropy, spreadability' },
  { category: 'Stability & Stress', tests: 'ICH Q1A, freeze–thaw, centrifugal, photostability', purpose: 'Ostwald ripening, phase separation, %EE retention' },
  { category: 'Biocompatibility & Safety', tests: 'Hemolysis, MTT/resazurin, LAL endotoxin, irritation', purpose: 'Carrier-induced toxicity prior to in vivo dosing' },
];

export const PRACTICAL_PITFALLS = [
  { title: 'Separation Artifacts in %EE', detail: 'Unbound drug trapped on ultrafiltration membranes inflates apparent %EE — always run blank recovery controls.' },
  { title: 'DLS Blind Spots', detail: 'Intensity-weighted Z-average over-weights large dust/aggregates; pair with volume/number plots or TEM when PDI > 0.25.' },
  { title: 'Dialysis-Bag Rate Limits', detail: 'The membrane itself can become rate-limiting instead of the nanocarrier — validate free-drug diffusion separately.' },
  { title: 'Analytical Interference', detail: 'Lipids, surfactants, or botanical pigments mask UV-Vis peaks; prefer HPLC/UPLC or blank-subtracted validated curves.' },
];

export function formatScaledMass(mg: number): string {
  if (mg >= 1_000_000) return `${(mg / 1_000_000).toFixed(3)} kg`;
  if (mg >= 1_000) return `${(mg / 1_000).toFixed(3)} g`;
  return `${mg.toFixed(2)} mg`;
}

export function formatScaledVol(ml: number): string {
  if (ml >= 1_000) return `${(ml / 1_000).toFixed(3)} L`;
  return `${ml.toFixed(2)} mL`;
}

export function exportNanoBmrCsv(v: NanoFormulationVariant, scale: number): string {
  const overMult = 1 + v.overagePct / 100;
  const rows = [
    ['Ingredient', 'Role', 'Lab_1x_mg', `Scaled_${scale}x_with_${v.overagePct}pct_overage`, 'HLB', 'Notes'],
    [v.label + ' (API)', 'API', v.apiMassMg.toFixed(2), formatScaledMass(v.apiMassMg * scale * overMult), '', 'Active'],
    ...v.excipients.map((e) => [e.name, e.role, e.massMg.toFixed(2), formatScaledMass(e.massMg * scale * overMult), e.hlb ?? '', e.notes || '']),
    ['Aqueous Vehicle / Buffer', 'VEHICLE', `${v.aqueousVolumeMl} mL`, formatScaledVol(v.aqueousVolumeMl * scale), '', 'QS to volume'],
  ];
  return rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
}
