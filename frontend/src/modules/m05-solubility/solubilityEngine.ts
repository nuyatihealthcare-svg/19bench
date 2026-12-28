import { fitLinearOLS } from '../../utils/math';
import {
  computeMoleculeMetrics,
  detectInputType,
  looksLikeSmiles,
  parseSmilesToGraph,
} from '../../services/smilesEngine';
import type {
  AmountUnit,
  IonizableType,
  LiteratureSolubilityHit,
  OlsFitSummary,
  PhCurvePoint,
  SimulatedSolventResult,
  SimulatorInputs,
  SolubilityMethod,
  SolventPreset,
  SolventSelection,
  UspSolubilityClass,
  WetLabProtocol,
  WetLabSampleRow,
} from '../../types/module5';

export const SOLUBILITY_METHODS: Array<{ id: SolubilityMethod; label: string; note: string }> = [
  { id: 'SHAKE_FLASK', label: 'Shake-Flask Equilibrium (OECD 105)', note: 'Gold-standard thermodynamic solubility in sealed vials at controlled T°C.' },
  { id: 'UV_SPECTRO', label: 'UV-Vis Spectrophotometry', note: 'Beer–Lambert quantification via calibration curve, ε, or A(1%,1cm).' },
  { id: 'HPLC_EQUILIBRIUM', label: 'HPLC / UPLC Equilibrium', note: 'Stability-indicating assay — preferred for degrading APIs or nano-formulations.' },
  { id: 'TURBIDIMETRIC', label: 'Turbidimetric (Kinetic)', note: 'High-throughput kinetic precipitation screen (may overestimate thermodynamic S).' },
  { id: 'POTENTIOMETRIC', label: 'Potentiometric (CheqSol / pKa)', note: 'Titration-based intrinsic & pH-dependent solubility for ionizable APIs.' },
  { id: 'MICRO_DISSOLUTION', label: 'Micro-Dissolution / Mini-Vessel', note: 'Small-volume biorelevant screening (SGF / FaSSIF / FeSSIF).' },
  { id: 'NANO_DIALYSIS', label: 'Nano-Carrier Dialysis / Ultrafiltration', note: 'Separates free dissolved API from encapsulated nanocarrier fraction.' },
  { id: 'CUSTOM', label: 'Custom User Method', note: 'Describe your wet-lab protocol in Section 2 to parse parameters.' },
];

export const SOLVENT_CATALOG: SolventPreset[] = [
  { id: 'water', name: 'Purified Water (pH 7.0)', category: 'Water', ph: 7.0, sigmaCosolvent: 0.0, dielectric: 78.4, densityGml: 1.0, isBuffer: false },
  { id: 'sgf_12', name: 'SGF / 0.1 N HCl (pH 1.2)', category: 'Aqueous Buffer', ph: 1.2, sigmaCosolvent: 0.0, dielectric: 78.0, densityGml: 1.0, isBuffer: true },
  { id: 'acetate_45', name: 'Acetate Buffer (pH 4.5)', category: 'Aqueous Buffer', ph: 4.5, sigmaCosolvent: 0.0, dielectric: 77.5, densityGml: 1.0, isBuffer: true },
  { id: 'pbs_68', name: 'PBS / SIF (pH 6.8)', category: 'Aqueous Buffer', ph: 6.8, sigmaCosolvent: 0.0, dielectric: 76.8, densityGml: 1.01, isBuffer: true },
  { id: 'pbs_74', name: 'Physiological PBS (pH 7.4)', category: 'Aqueous Buffer', ph: 7.4, sigmaCosolvent: 0.0, dielectric: 76.5, densityGml: 1.01, isBuffer: true },
  { id: 'fassif', name: 'FaSSIF (Biorelevant, pH 6.5)', category: 'Surfactant Media', ph: 6.5, sigmaCosolvent: 1.15, dielectric: 74.0, densityGml: 1.01, isBuffer: true },
  { id: 'fessif', name: 'FeSSIF (Biorelevant, pH 5.0)', category: 'Surfactant Media', ph: 5.0, sigmaCosolvent: 1.65, dielectric: 72.0, densityGml: 1.02, isBuffer: true },
  { id: 'tween80_1', name: '1% Tween 80 in Water', category: 'Surfactant Media', ph: 6.8, sigmaCosolvent: 1.55, dielectric: 73.5, densityGml: 1.01, isBuffer: false },
  { id: 'sls_05', name: '0.5% SLS in Water', category: 'Surfactant Media', ph: 7.0, sigmaCosolvent: 1.75, dielectric: 73.0, densityGml: 1.01, isBuffer: false },
  { id: 'ethanol', name: 'Ethanol (99.5%)', category: 'Co-solvent', ph: 7.0, sigmaCosolvent: 3.1, dielectric: 24.5, densityGml: 0.789, isBuffer: false },
  { id: 'pg', name: 'Propylene Glycol', category: 'Co-solvent', ph: 7.0, sigmaCosolvent: 2.35, dielectric: 32.0, densityGml: 1.036, isBuffer: false },
  { id: 'peg400', name: 'PEG 400', category: 'Co-solvent', ph: 6.8, sigmaCosolvent: 2.8, dielectric: 12.4, densityGml: 1.128, isBuffer: false },
  { id: 'glycerol', name: 'Glycerol', category: 'Co-solvent', ph: 7.0, sigmaCosolvent: 1.4, dielectric: 42.5, densityGml: 1.261, isBuffer: false },
  { id: 'dmso', name: 'DMSO', category: 'Co-solvent', ph: 7.0, sigmaCosolvent: 3.3, dielectric: 46.7, densityGml: 1.1, isBuffer: false },
  { id: 'methanol', name: 'Methanol', category: 'Co-solvent', ph: 7.0, sigmaCosolvent: 3.0, dielectric: 32.7, densityGml: 0.792, isBuffer: false },
  { id: 'capmul', name: 'Capmul MCM (Lipid Vehicle)', category: 'Lipid / Oil', ph: 6.5, sigmaCosolvent: 2.65, dielectric: 7.2, densityGml: 0.99, isBuffer: false },
  { id: 'oleic', name: 'Oleic Acid', category: 'Lipid / Oil', ph: 5.5, sigmaCosolvent: 2.45, dielectric: 2.5, densityGml: 0.895, isBuffer: false },
];

export const DEFAULT_SOLVENTS: SolventSelection[] = [
  { ...SOLVENT_CATALOG[1], volumeMl: 250 }, // SGF pH 1.2
  { ...SOLVENT_CATALOG[2], volumeMl: 250 }, // Acetate pH 4.5
  { ...SOLVENT_CATALOG[3], volumeMl: 250 }, // PBS pH 6.8
  { ...SOLVENT_CATALOG[4], volumeMl: 250 }, // PBS pH 7.4
  { ...SOLVENT_CATALOG[9], volumeMl: 25 },  // Ethanol
];

export function classifyUspSolubility(mgMl: number): UspSolubilityClass {
  if (!Number.isFinite(mgMl) || mgMl <= 0) return 'Practically insoluble';
  if (mgMl >= 1000) return 'Very soluble';
  if (mgMl >= 100) return 'Freely soluble';
  if (mgMl >= 33) return 'Soluble';
  if (mgMl >= 10) return 'Sparingly soluble';
  if (mgMl >= 1) return 'Slightly soluble';
  if (mgMl >= 0.1) return 'Very slightly soluble';
  return 'Practically insoluble';
}

export function amountToMg(amount: number, unit: AmountUnit, densityGml = 1.0): number {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  switch (unit) {
    case 'g': return safe * 1000;
    case 'mg': return safe;
    case 'ug': return safe / 1000;
    case 'mL': return safe * densityGml * 1000;
    case 'uL': return safe * densityGml;
    default: return safe;
  }
}

export function convertMgMlUnits(mgMl: number, mw: number) {
  const safeMgMl = Math.max(0, Number.isFinite(mgMl) ? mgMl : 0);
  const safeMw = mw > 0 ? mw : 1;
  return {
    mgMl: safeMgMl,
    ugMl: safeMgMl * 1000,
    mM: (safeMgMl * 1000) / safeMw,
    pctWv: safeMgMl / 10, // 1% w/v = 10 mg/mL
    ppm: safeMgMl * 1000, // 1 mg/L = 1 ppm = 0.001 mg/mL
  };
}

/**
 * Yalkowsky General Solubility Equation (GSE) for intrinsic aqueous solubility at 25 °C:
 *   log10(S0, mol/L) = 0.5 - 0.01 * max(0, Tm - 25) - logP
 */
export function calcIntrinsicGseMgMl(logP: number, meltingPointC: number, mw: number): number {
  const safeMw = mw > 0 ? mw : 250;
  const tmTerm = 0.01 * Math.max(0, meltingPointC - 25);
  const logS_molL = Math.max(-10, Math.min(2, 0.5 - tmTerm - logP));
  const molL = Math.pow(10, logS_molL);
  return molL * safeMw; // mol/L * g/mol = g/L = mg/mL
}

/**
 * Henderson-Hasselbalch multiplier for pH-dependent solubility relative to S0.
 * Clamped to a realistic salt-solubility factor (max 1000x) to avoid unphysical infinities.
 */
export function hhMultiplier(ph: number, type: IonizableType, pka1: number, pka2: number): number {
  const clampPow = (x: number) => Math.pow(10, Math.max(-6, Math.min(3, x)));
  if (type === 'WEAK_ACID') return Math.min(1000, 1 + clampPow(ph - pka1));
  if (type === 'WEAK_BASE') return Math.min(1000, 1 + clampPow(pka1 - ph));
  if (type === 'AMPHOLYTE') return Math.min(1000, 1 + clampPow(pka1 - ph) + clampPow(ph - pka2));
  return 1;
}

/**
 * van 't Hoff temperature adjustment relative to 25 °C (298.15 K).
 */
export function vantHoffMultiplier(tempC: number, enthalpyKjMol: number): number {
  const R = 8.314e-3; // kJ mol-1 K-1
  const T1 = 298.15;
  const T2 = Math.max(273.15, tempC + 273.15);
  const exponent = -(enthalpyKjMol / R) * (1 / T2 - 1 / T1);
  return Math.max(0.2, Math.min(12, Math.exp(exponent)));
}

/**
 * Ostwald-Freundlich apparent solubility enhancement factor for nanocarriers (ESTIMATED).
 */
export function calcNanoBoostFactor(sampleCategory: SimulatorInputs['sampleCategory'], particleSizeNm: number): number {
  if (sampleCategory !== 'NANO_FORMULA') return 1.0;
  const size = Math.max(10, Math.min(2000, particleSizeNm || 150));
  // Smooth, physically modest Kelvin-like curve: 50nm -> ~3.2x, 150nm -> ~1.7x, 500nm -> ~1.2x
  const boost = 1 + Math.min(5, 110 / size);
  return Math.round(boost * 100) / 100;
}

/**
 * Contact-time equilibration factor for shake-flask/dissolution kinetics.
 * Reaches ~100% thermodynamic equilibrium around >= 24 h (slower for dense/low-porosity solids).
 */
export function calcEquilibrationFraction(timeH: number, porosityPct: number): number {
  const t = Math.max(0.1, timeH);
  const porFactor = 0.65 + (Math.max(5, Math.min(95, porosityPct)) / 100) * 0.7;
  const k = 0.16 * porFactor;
  return Math.max(0.15, Math.min(1.0, 1 - Math.exp(-k * t)));
}

export interface MethodEngineEvaluation {
  method: SolubilityMethod;
  label: string;
  shortLabel: string;
  regime: 'Thermodynamic' | 'Kinetic' | 'Biorelevant' | 'Free-Fraction' | 'Titration' | 'Assay-Specific' | 'Custom';
  equationLabel: string;
  factor: number;
  eqFracOverride: number | null;
  interpretation: string;
  warnings: string[];
  severity: 'OK' | 'WARN' | 'ALERT';
}

export interface MethodComparisonRow {
  method: SolubilityMethod;
  label: string;
  shortLabel: string;
  regime: MethodEngineEvaluation['regime'];
  equationLabel: string;
  factor: number;
  mgMl: number;
  ugMl: number;
  mM: number;
  doseNumberDo: number;
  ratioVsShakeFlask: number;
  severity: MethodEngineEvaluation['severity'];
  interpretation: string;
}

/**
 * Computes the REAL equation switch for the selected solubility method.
 * SHAKE_FLASK is the canonical 1.00x thermodynamic reference (OECD 105).
 */
export function getMethodEngineEvaluation(inputs: SimulatorInputs): MethodEngineEvaluation {
  const lp = Number.isFinite(inputs.logP) ? inputs.logP : 2;
  const tm = Number.isFinite(inputs.meltingPointC) ? inputs.meltingPointC : 150;
  const isNano = inputs.sampleCategory === 'NANO_FORMULA';
  const t = Math.max(0, inputs.contactTimeH || 0);
  const warnings: string[] = [];

  switch (inputs.method) {
    case 'SHAKE_FLASK': {
      if (t < 24 && inputs.physicalState !== 'LIQUID') {
        warnings.push(`Equilibration time is ${t} h (< 24 h) — solid may not yet have reached OECD 105 thermodynamic equilibrium.`);
      }
      if (isNano) {
        warnings.push('Intact nanoparticles can pass through 0.45 µm filters; use Nano-Dialysis or ultracentrifugation to separate free API.');
      }
      return {
        method: 'SHAKE_FLASK',
        label: 'Shake-Flask Equilibrium (OECD 105)',
        shortLabel: 'Shake-Flask',
        regime: 'Thermodynamic',
        equationLabel: 'S = S₀ × f(T) × f(pH) × f(σ) × f(t,ε)',
        factor: 1.0,
        eqFracOverride: null,
        interpretation: 'Gold-standard thermodynamic saturation solubility at controlled T°C after equilibration.',
        warnings,
        severity: warnings.length > 0 ? 'WARN' : 'OK',
      };
    }
    case 'HPLC_EQUILIBRIUM': {
      if (t < 24 && inputs.physicalState !== 'LIQUID') {
        warnings.push(`Contact time is ${t} h (< 24 h) — confirm plateau stability between two timepoints.`);
      }
      return {
        method: 'HPLC_EQUILIBRIUM',
        label: 'HPLC / UPLC Equilibrium',
        shortLabel: 'HPLC Equil.',
        regime: 'Thermodynamic',
        equationLabel: 'S_true = 1.00 × S_eq (chromatographically separated)',
        factor: 1.0,
        eqFracOverride: null,
        interpretation: 'Stability-indicating separation removes excipient, surfactant, and degradant interference.',
        warnings: warnings.length ? warnings : ['Verify peak purity & retention match against reference standard.'],
        severity: warnings.length > 0 ? 'WARN' : 'OK',
      };
    }
    case 'UV_SPECTRO': {
      const excBias = isNano ? 1.12 : inputs.sampleCategory === 'EXCIPIENT' ? 1.0 : 1.06;
      warnings.push('UV-Vis measures total chromophore absorbance — excipients, cosolvents, or turbidity can inflate readings.');
      if (isNano) warnings.push('Nanocarrier scattering inflates apparent UV reading (+12% modeled bias) unless corrected.');
      return {
        method: 'UV_SPECTRO',
        label: 'UV-Vis Spectrophotometry',
        shortLabel: 'UV-Vis',
        regime: 'Assay-Specific',
        equationLabel: `S_UV = ${excBias.toFixed(2)} × S_eq (chromophore bias factor)`,
        factor: excBias,
        eqFracOverride: null,
        interpretation: 'Beer–Lambert total absorbance estimate; verify blank subtraction and keep raw Abs ≤ 1.2.',
        warnings,
        severity: 'WARN',
      };
    }
    case 'TURBIDIMETRIC': {
      // Kinetic DMSO-crash / precipitation screens typically overestimate crystalline thermodynamic S0 by ~1.8–2.8x
      const crystalBias = Math.min(2.8, Math.max(1.6, 1.45 + Math.max(0, tm - 80) * 0.004 + Math.max(0, lp) * 0.06));
      const f = Math.round(crystalBias * 100) / 100;
      warnings.push(`KINETIC OVERESTIMATE RISK (${f}×): measures transient supersaturation before crystal nucleation.`);
      warnings.push('Do NOT use turbidimetric values for final BCS Class or regulatory claims.');
      return {
        method: 'TURBIDIMETRIC',
        label: 'Turbidimetric (Kinetic)',
        shortLabel: 'Turbidimetric',
        regime: 'Kinetic',
        equationLabel: `S_kin = ${f.toFixed(2)} × S_thermo (no solid-eq lag)`,
        factor: f,
        eqFracOverride: 1.0,
        interpretation: 'High-throughput kinetic precipitation screen — typically reads 1.6×–2.8× above equilibrium solubility.',
        warnings,
        severity: 'ALERT',
      };
    }
    case 'POTENTIOMETRIC': {
      if (inputs.ionizableType === 'NEUTRAL') {
        warnings.push('Selected sample is NEUTRAL — potentiometric pH titration (CheqSol) gives limited pH-shift sensitivity.');
      }
      if (inputs.pka1 <= 1.5 || inputs.pka1 >= 12.5) {
        warnings.push(`pKa1 (${inputs.pka1}) is outside the standard titration window (2–11).`);
      }
      return {
        method: 'POTENTIOMETRIC',
        label: 'Potentiometric (CheqSol / pKa)',
        shortLabel: 'Potentiometric',
        regime: 'Titration',
        equationLabel: 'S_pot = S₀ × HH(pH, pKa) (full eq.)',
        factor: 1.0,
        eqFracOverride: 1.0,
        interpretation: 'Extrapolates true intrinsic S₀ and full Henderson–Hasselbalch pH curve from supersaturated titration.',
        warnings,
        severity: warnings.length > 0 ? 'WARN' : 'OK',
      };
    }
    case 'MICRO_DISSOLUTION': {
      // Biorelevant bile-salt / mixed-micelle enhancement in aqueous GI fluids (strongest for lipophilic drugs)
      const micelleBoost = lp > 1.5 ? Math.min(2.6, 1.0 + (lp - 1.0) * 0.28) : 1.08;
      const f = Math.round(micelleBoost * 100) / 100;
      warnings.push(`Biorelevant GI mixed-micelle factor (${f}×) applied based on cLogP = ${lp.toFixed(1)}.`);
      return {
        method: 'MICRO_DISSOLUTION',
        label: 'Micro-Dissolution / Mini-Vessel',
        shortLabel: 'Micro-Diss.',
        regime: 'Biorelevant',
        equationLabel: `S_bio = ${f.toFixed(2)} × S_eq (micellar solubilization)`,
        factor: f,
        eqFracOverride: 1.0,
        interpretation: 'Approximates dynamic GI biorelevant media (FaSSIF/FeSSIF) micellar solubilization for lipophilic APIs.',
        warnings,
        severity: 'OK',
      };
    }
    case 'NANO_DIALYSIS': {
      // Dialysis / ultrafiltration quantifies FREE dissolved API separate from encapsulated carrier fraction
      const freeFrac = isNano
        ? Math.max(0.28, Math.min(0.82, 0.78 - Math.max(0, lp) * 0.06))
        : 0.96;
      const f = Math.round(freeFrac * 100) / 100;
      if (isNano) {
        warnings.push(`Measures FREE dissolved API only (~${Math.round(f * 100)}% of total apparent). Encapsulated drug stays inside the carrier.`);
      } else {
        warnings.push('Sample is not set to NANO_FORMULA — dialysis behaves near-equivalent to equilibrium filtration.');
      }
      return {
        method: 'NANO_DIALYSIS',
        label: 'Nano-Carrier Dialysis / Ultrafiltration',
        shortLabel: 'Nano-Dialysis',
        regime: 'Free-Fraction',
        equationLabel: `S_free = ${f.toFixed(2)} × S_app (carrier-separated)`,
        factor: f,
        eqFracOverride: null,
        interpretation: 'Quantifies bioavailable free drug released across membrane cutoff without intact nanocarrier carryover.',
        warnings,
        severity: isNano ? 'WARN' : 'OK',
      };
    }
    case 'CUSTOM':
    default:
      warnings.push('Custom user method active — baseline 1.00× thermodynamic model applied. Document steps in Section 2.');
      return {
        method: 'CUSTOM',
        label: 'Custom User Method',
        shortLabel: 'Custom',
        regime: 'Custom',
        equationLabel: 'S_custom = 1.00 × S_eq (user-defined)',
        factor: 1.0,
        eqFracOverride: null,
        interpretation: 'Uses standard thermodynamic baseline; verify method bias experimentally.',
        warnings,
        severity: 'WARN',
      };
  }
}

export function runSolubilitySimulation(inputs: SimulatorInputs): {
  intrinsicMgMl: number;
  nanoBoostFactor: number;
  methodEval: MethodEngineEvaluation;
  results: SimulatedSolventResult[];
  phCurve: PhCurvePoint[];
  bcsWorstDo: number;
  bcsClass: 'HIGH (Do ≤ 1)' | 'LOW (Do > 1)';
} {
  const mw = inputs.mw > 0 ? inputs.mw : 250;
  const doseMg = Math.max(0.1, inputs.doseMg || 100);
  const intrinsicMgMl = calcIntrinsicGseMgMl(inputs.logP, inputs.meltingPointC, mw);
  const tempMult = vantHoffMultiplier(inputs.tempC, inputs.enthalpyKjMol || 20);
  const nanoBoostFactor = calcNanoBoostFactor(inputs.sampleCategory, inputs.nanoParticleSizeNm);
  const methodEval = getMethodEngineEvaluation(inputs);
  const rawEqFrac = inputs.physicalState === 'LIQUID' ? 1.0 : calcEquilibrationFraction(inputs.contactTimeH, inputs.porosityPct);
  const eqFrac = methodEval.eqFracOverride != null ? methodEval.eqFracOverride : rawEqFrac;

  const waterBase = intrinsicMgMl * tempMult * nanoBoostFactor * eqFrac * methodEval.factor;

  const results: SimulatedSolventResult[] = inputs.solvents.map((sol) => {
    // Pure buffer/water uses Henderson-Hasselbalch; cosolvents/surfactants apply Yalkowsky log-linear boost
    const isAqueousIonizable = sol.isBuffer || sol.category === 'Water' || sol.category === 'Surfactant Media';
    const phMult = isAqueousIonizable ? hhMultiplier(sol.ph, inputs.ionizableType, inputs.pka1, inputs.pka2) : 1.0;
    const cosolventMult = sol.sigmaCosolvent > 0 ? Math.pow(10, Math.min(4.2, sol.sigmaCosolvent * 0.85)) : 1.0;
    const predMgMl = Math.min(2000, Math.max(1e-6, waterBase * phMult * cosolventMult));

    const units = convertMgMlUnits(predMgMl, mw);
    const volMl = Math.max(1, sol.volumeMl || 250);
    const doseNumberDo = (doseMg / 250) / predMgMl;
    const sinkVolumeMl = (3 * doseMg) / predMgMl;
    const pctSaturation = (doseMg / (predMgMl * volMl)) * 100;

    return {
      solventId: sol.id,
      name: sol.name,
      category: sol.category,
      ph: sol.ph,
      tempC: inputs.tempC,
      volumeMl: volMl,
      predMgMl,
      predUgMl: units.ugMl,
      predMM: units.mM,
      pctWv: units.pctWv,
      ppm: units.ppm,
      enhancementVsWater: waterBase > 0 ? predMgMl / waterBase : 1,
      uspClass: classifyUspSolubility(predMgMl),
      doseNumberDo,
      sinkVolumeMl,
      pctSaturation,
      sinkOk: pctSaturation <= 33.33,
      provenance: 'ESTIMATED',
    };
  });

  // Henderson-Hasselbalch pH-Solubility Curve across pH 1.0 -> 10.0
  const phSteps = [1.0, 1.2, 2.0, 3.0, 4.0, 4.5, 5.0, 5.5, 6.0, 6.8, 7.4, 8.0, 9.0, 10.0];
  const phCurve: PhCurvePoint[] = phSteps.map((ph) => {
    const mgMl = Math.min(2000, Math.max(1e-6, waterBase * hhMultiplier(ph, inputs.ionizableType, inputs.pka1, inputs.pka2)));
    const u = convertMgMlUnits(mgMl, mw);
    return {
      ph,
      mgMl,
      ugMl: u.ugMl,
      mM: u.mM,
      doseNumberDo: (doseMg / 250) / mgMl,
    };
  });

  // FDA/USP BCS solubility uses highest Dose Number (lowest solubility) across pH 1.2 to 6.8
  const bcsPts = phCurve.filter((p) => p.ph >= 1.2 && p.ph <= 6.8);
  const bcsWorstDo = bcsPts.length ? Math.max(...bcsPts.map((p) => p.doseNumberDo)) : 99;
  const bcsClass: 'HIGH (Do ≤ 1)' | 'LOW (Do > 1)' = bcsWorstDo <= 1.0 ? 'HIGH (Do ≤ 1)' : 'LOW (Do > 1)';

  return { intrinsicMgMl, nanoBoostFactor, methodEval, results, phCurve, bcsWorstDo, bcsClass };
}

/**
 * Evaluates the EXACT SAME sample across all 7 scientific solubility methods
 * for comparative trend analysis at the selected reference solvent.
 */
export function compareAllMethodsForSample(
  inputs: SimulatorInputs,
  refSolventId?: string
): { referenceSolvent: string; rows: MethodComparisonRow[] } {
  const refSol =
    inputs.solvents.find((s) => s.id === refSolventId) ||
    inputs.solvents.find((s) => s.ph === 6.8) ||
    inputs.solvents[0] ||
    DEFAULT_SOLVENTS[2];

  const methods: SolubilityMethod[] = [
    'SHAKE_FLASK',
    'HPLC_EQUILIBRIUM',
    'UV_SPECTRO',
    'TURBIDIMETRIC',
    'POTENTIOMETRIC',
    'MICRO_DISSOLUTION',
    'NANO_DIALYSIS',
  ];

  const shakeRun = runSolubilitySimulation({ ...inputs, method: 'SHAKE_FLASK', solvents: [refSol] });
  const shakeMgMl = Math.max(1e-6, shakeRun.results[0]?.predMgMl || 1e-6);

  const rows: MethodComparisonRow[] = methods.map((m) => {
    const sim = runSolubilitySimulation({ ...inputs, method: m, solvents: [refSol] });
    const r = sim.results[0];
    return {
      method: m,
      label: sim.methodEval.label,
      shortLabel: sim.methodEval.shortLabel,
      regime: sim.methodEval.regime,
      equationLabel: sim.methodEval.equationLabel,
      factor: sim.methodEval.factor,
      mgMl: r.predMgMl,
      ugMl: r.predUgMl,
      mM: r.predMM,
      doseNumberDo: r.doseNumberDo,
      ratioVsShakeFlask: r.predMgMl / shakeMgMl,
      severity: sim.methodEval.severity,
      interpretation: sim.methodEval.interpretation,
    };
  });

  return { referenceSolvent: `${refSol.name} (pH ${refSol.ph})`, rows };
}

/**
 * Compute OLS regression fit for Section 2 calibration standards (ICH Q2(R1) R² >= 0.995 gate).
 */
export function computeWetLabFit(protocol: WetLabProtocol): OlsFitSummary | null {
  const valid = protocol.standards.filter((s) => Number.isFinite(s.concMgMl) && Number.isFinite(s.abs) && s.concMgMl >= 0);
  if (valid.length < 2) return null;
  const fit = fitLinearOLS(valid.map((s) => s.concMgMl), valid.map((s) => s.abs));
  return {
    n: fit.n,
    slope: fit.slope,
    intercept: fit.intercept,
    r2: fit.r2,
    adjR2: fit.adjR2,
    seY: fit.seY,
    lod: fit.lod,
    loq: fit.loq,
    ichQ2Pass: fit.r2 >= 0.995,
  };
}

/**
 * Calculate wet-lab saturated solubility from raw absorbance using active Beer-Lambert mode.
 */
export function evaluateWetLabSample(
  raw: Omit<WetLabSampleRow, 'measuredMgMl' | 'satMgMl' | 'satUgMl' | 'satMM' | 'pctWv' | 'ppm' | 'uspClass' | 'outsideLinearRange' | 'errorPct'>,
  protocol: WetLabProtocol,
  fit: OlsFitSummary | null,
  mw: number
): WetLabSampleRow {
  const safeAbsNet = Math.max(0, raw.rawAbs - raw.blankAbs);
  const pathB = Math.max(0.05, protocol.pathLengthCm || 1.0);
  const df = Math.max(1, raw.dilutionFactor || 1);
  const safeMw = mw > 0 ? mw : 250;

  let measuredMgMl = 0;
  if (protocol.calibrationMode === 'CURVE_OLS' && fit && Math.abs(fit.slope) > 1e-12) {
    measuredMgMl = Math.max(0, (safeAbsNet - fit.intercept) / fit.slope);
  } else if (protocol.calibrationMode === 'MOLAR_EPS' && protocol.molarAbsorptivity > 0) {
    // Beer-Lambert: C (mol/L) = A_net / (epsilon * b); mg/mL = C * MW
    const molL = safeAbsNet / (protocol.molarAbsorptivity * pathB);
    measuredMgMl = molL * safeMw;
  } else if (protocol.calibrationMode === 'SPECIFIC_A1PCT' && protocol.specificA1Pct > 0) {
    // A(1%, 1 cm): C (g/100 mL) = A_net / (A1pct * b); mg/mL = C * 10
    const pctWv = safeAbsNet / (protocol.specificA1Pct * pathB);
    measuredMgMl = pctWv * 10;
  }

  const satMgMl = measuredMgMl * df;
  const units = convertMgMlUnits(satMgMl, safeMw);
  const errorPct =
    raw.simMgMl && raw.simMgMl > 0 ? ((satMgMl - raw.simMgMl) / raw.simMgMl) * 100 : undefined;

  return {
    ...raw,
    measuredMgMl,
    satMgMl,
    satUgMl: units.ugMl,
    satMM: units.mM,
    pctWv: units.pctWv,
    ppm: units.ppm,
    uspClass: classifyUspSolubility(satMgMl),
    outsideLinearRange: raw.rawAbs > 1.2,
    errorPct,
  };
}

/**
 * Free-text wet-lab protocol parser: extracts method, pH, temp, time, RPM, dilution factor, λmax, path length, filter µm.
 */
export function parseWetLabProtocol(text: string): Partial<WetLabProtocol> & { detectedPh?: number } {
  const s = (text || '').trim();
  const low = s.toLowerCase();
  const out: Partial<WetLabProtocol> & { detectedPh?: number } = {};

  if (/shake[- ]?flask/.test(low)) out.method = 'SHAKE_FLASK';
  else if (/hplc|uplc/.test(low)) out.method = 'HPLC_EQUILIBRIUM';
  else if (/turbid/.test(low)) out.method = 'TURBIDIMETRIC';
  else if (/dialys/.test(low)) out.method = 'NANO_DIALYSIS';
  else if (/potentiom|cheqsol/.test(low)) out.method = 'POTENTIOMETRIC';
  else if (/micro[- ]?diss/.test(low)) out.method = 'MICRO_DISSOLUTION';
  else if (/uv|spectro|absorb/.test(low)) out.method = 'UV_SPECTRO';

  const phMatch = s.match(/\bpH\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  if (phMatch) out.detectedPh = Number(phMatch[1]);

  const tempMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:°\s*C|deg\s*C|celsius|C\b)/i);
  if (tempMatch) out.tempC = Number(tempMatch[1]);

  const timeMatch = s.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours)\b/i);
  if (timeMatch) out.equilibrationTimeH = Number(timeMatch[1]);

  const rpmMatch = s.match(/(\d{2,5})\s*rpm\b/i);
  if (rpmMatch) out.shakingRpm = Number(rpmMatch[1]);

  const dfRatio = s.match(/\b1\s*:\s*(\d+(?:\.\d+)?)\b/);
  const dfWord = s.match(/(?:df|dilution(?:\s+factor)?|diluted)\s*[:=]?\s*(\d+(?:\.\d+)?)\s*x?/i);
  if (dfRatio) out.defaultDilutionFactor = Number(dfRatio[1]);
  else if (dfWord) out.defaultDilutionFactor = Number(dfWord[1]);

  const lamMatch = s.match(/(\d{3})\s*nm\b/i);
  if (lamMatch) out.wavelengthNm = Number(lamMatch[1]);

  const filterMatch = s.match(/(0\.22|0\.45|0\.2|0\.5)\s*(?:µm|um|micron)/i);
  if (filterMatch) {
    out.filterUm = Number(filterMatch[1]);
    out.separation = `${filterMatch[1]} µm syringe filter`;
  } else if (/centrifug/i.test(low)) {
    out.separation = 'Centrifugation';
  }

  return out;
}

/**
 * Live Europe PMC solubility literature lookup (zero API key required)
 */
export async function searchLiveSolubilityLiterature(compoundName: string): Promise<LiteratureSolubilityHit[]> {
  const q = compoundName.trim();
  if (!q) return [];
  const epmcQuery = `"${q}" AND (solubility OR "mg/mL" OR "ug/mL" OR "µg/mL") AND (aqueous OR buffer OR pH OR BCS)`;
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(epmcQuery)}&format=json&pageSize=6&resultType=core`;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return [];
    const data = await resp.json();
    const list: Array<Record<string, unknown>> = Array.isArray(data?.resultList?.result) ? data.resultList.result : [];
    return list.slice(0, 5).map((r) => {
      const text = `${r.title || ''} ${r.abstractText || ''}`;
      const m = text.match(/(\d+(?:\.\d+)?\s*(?:mg\/mL|µg\/mL|ug\/mL|μg\/mL|mg\/L))/i);
      return {
        source: 'EUROPE_PMC' as const,
        title: String(r.title || 'Untitled study'),
        year: String(r.pubYear || '—'),
        snippet: String(r.abstractText || '').slice(0, 180) + (String(r.abstractText || '').length > 180 ? '…' : ''),
        extractedMgMl: m ? m[1] : undefined,
      };
    });
  } catch {
    return [];
  }
}

export interface LiveSolubilityCompoundHit {
  id: string;
  name: string;
  smiles: string;
  formula: string;
  mw: number;
  logP: number | null;
  source: 'PUBCHEM' | 'CHEMBL' | 'SMILES_LOCAL' | 'MODULE_1' | 'MODULE_2';
  sourceId: string;
  ionizableGuess: IonizableType;
  pka1Guess: number;
  pka2Guess: number;
}

/**
 * Returns true when a user query in Step 2 looks like a pasted SMILES string
 * rather than a plain compound name (e.g. "CC(=O)Oc1ccccc1C(=O)O" or "CCO.Cl").
 */
export function isSmilesQuery(raw: string): boolean {
  const q = (raw || '').trim();
  if (!q || q.length < 2 || /\s/.test(q)) return false;
  if (/^(PS|L|RUN-M3)-\d+$/i.test(q)) return false;
  if (detectInputType(q) !== 'SMILES_INPUT') return false;
  return looksLikeSmiles(q) && (/[=()[\]#@+\\/.1-9]/.test(q) || q.length >= 2);
}

/**
 * Compute deterministic local MW, cLogP, formula, and ionization guess from a
 * raw SMILES string (used for novel/de-novo analogs and salts not yet in PubChem).
 */
export function buildLocalSmilesHit(rawSmiles: string, label?: string): LiveSolubilityCompoundHit | null {
  const smiles = (rawSmiles || '').trim();
  if (!smiles) return null;
  const graph = parseSmilesToGraph(smiles);
  if (!graph.atoms.length) return null;
  const metrics = computeMoleculeMetrics(smiles, graph);
  const mw = Number(metrics.props.mw);
  if (!Number.isFinite(mw) || mw <= 0) return null;
  const ion = guessIonizationFromSmiles(smiles);
  return {
    id: `local_${smiles.slice(0, 24)}`,
    name: label || `Custom SMILES (${metrics.formula})`,
    smiles,
    formula: metrics.formula || '—',
    mw: Math.round(mw * 100) / 100,
    logP: Number.isFinite(metrics.props.clogp) ? Number(metrics.props.clogp.toFixed(2)) : null,
    source: 'SMILES_LOCAL',
    sourceId: 'LOCAL_CALC',
    ionizableGuess: ion.type,
    pka1Guess: ion.pka1,
    pka2Guess: ion.pka2,
  };
}

/**
 * Lightweight SMILES ionization heuristic to auto-select Henderson–Hasselbalch class.
 * User should always confirm exact experimental pKa when available.
 */
export function guessIonizationFromSmiles(smiles: string): {
  type: IonizableType;
  pka1: number;
  pka2: number;
} {
  const s = (smiles || '').trim();
  if (!s) return { type: 'NEUTRAL', pka1: 7.0, pka2: 9.0 };
  const hasCarboxyl = /C\(=O\)O(?!C)|OC\(=O\)(?!C)/i.test(s) && /C\(=O\)O(?:$|[)\]])|OC\(=O\)(?:$|[)\]])/i.test(s) || /C\(=O\)O$/.test(s) || /\(=O\)O\b/.test(s);
  const hasSulfonic = /S\(=O\)\(=O\)O/.test(s);
  const hasPhenol = /c\d+.*\(O\)|c\d+O$/.test(s);
  const hasAcid = hasCarboxyl || hasSulfonic;

  // Strip amides/nitros/nitriles before checking for basic aliphatic/aromatic amines
  const noNonBasicN = s
    .replace(/C\(=O\)N[A-Za-z0-9]*/g, '')
    .replace(/\[N\+\]\(=O\)\[O-\]/g, '')
    .replace(/N\(=O\)=O/g, '')
    .replace(/C#N/g, '');
  const hasBasicN = /N/.test(noNonBasicN);

  if (hasAcid && hasBasicN) return { type: 'AMPHOLYTE', pka1: 4.0, pka2: 8.8 };
  if (hasAcid) return { type: 'WEAK_ACID', pka1: hasSulfonic ? 2.0 : 4.4, pka2: 9.5 };
  if (hasBasicN) return { type: 'WEAK_BASE', pka1: 8.2, pka2: 9.5 };
  if (hasPhenol) return { type: 'WEAK_ACID', pka1: 9.2, pka2: 10.5 };
  return { type: 'NEUTRAL', pka1: 7.0, pka2: 9.0 };
}

/**
 * Live PubChem + ChEMBL resolver for Module 5 Find & Auto-Fill.
 * Accepts compound names OR raw pasted SMILES strings (with local fallback for novel/de-novo SMILES).
 */
export async function resolveCompoundForSolubility(query: string): Promise<LiveSolubilityCompoundHit[]> {
  const q = query.trim();
  if (!q) return [];

  const smilesMode = isSmilesQuery(q);
  const pubchemUrl = smilesMode
    ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(q)}/property/SMILES,ConnectivitySMILES,IsomericSMILES,MolecularWeight,XLogP,MolecularFormula,Title/JSON`
    : `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(q)}/property/SMILES,ConnectivitySMILES,IsomericSMILES,MolecularWeight,XLogP,MolecularFormula,Title/JSON`;
  const chemblUrl = smilesMode
    ? `https://www.ebi.ac.uk/chembl/api/data/molecule.json?molecule_structures__canonical_smiles__flexmatch=${encodeURIComponent(q)}&limit=4`
    : `https://www.ebi.ac.uk/chembl/api/data/molecule/search.json?q=${encodeURIComponent(q)}&limit=6`;

  const [pcRes, cbRes] = await Promise.allSettled([
    fetch(pubchemUrl).then((r) => (r.ok ? r.json() : null)),
    fetch(chemblUrl).then((r) => (r.ok ? r.json() : null)),
  ]);

  const hits: LiveSolubilityCompoundHit[] = [];
  const seen = new Set<string>();

  if (pcRes.status === 'fulfilled' && Array.isArray(pcRes.value?.PropertyTable?.Properties)) {
    for (const p of pcRes.value.PropertyTable.Properties as Array<Record<string, unknown>>) {
      const smiles = String(p.SMILES || p.CanonicalSMILES || p.IsomericSMILES || p.ConnectivitySMILES || '').trim();
      const cid = String(p.CID ?? '');
      const title = String(p.Title || q);
      const mw = Number(p.MolecularWeight);
      const logP = p.XLogP != null && Number.isFinite(Number(p.XLogP)) ? Number(p.XLogP) : null;
      const key = smiles || `pc_${cid}`;
      if (Number.isFinite(mw) && mw > 0 && !seen.has(key)) {
        seen.add(key);
        const ion = guessIonizationFromSmiles(smiles);
        hits.push({
          id: `pc_${cid}`,
          name: title,
          smiles,
          formula: String(p.MolecularFormula || '—'),
          mw: Math.round(mw * 100) / 100,
          logP,
          source: 'PUBCHEM',
          sourceId: cid ? `CID:${cid}` : 'PUBCHEM',
          ionizableGuess: ion.type,
          pka1Guess: ion.pka1,
          pka2Guess: ion.pka2,
        });
      }
    }
  }

  if (cbRes.status === 'fulfilled' && Array.isArray(cbRes.value?.molecules)) {
    for (const m of cbRes.value.molecules as Array<Record<string, unknown>>) {
      const structs = (m.molecule_structures as Record<string, unknown> | null) || null;
      const props = (m.molecule_properties as Record<string, unknown> | null) || null;
      const smiles = typeof structs?.canonical_smiles === 'string' ? structs.canonical_smiles.trim() : '';
      const chemblId = String(m.molecule_chembl_id || '');
      const name = String(m.pref_name || q);
      const mw = Number(props?.full_mwt);
      const logP = props?.alogp != null && Number.isFinite(Number(props.alogp)) ? Number(props.alogp) : null;
      const key = smiles || `cb_${chemblId}`;
      if (Number.isFinite(mw) && mw > 0 && !seen.has(key)) {
        seen.add(key);
        const ion = guessIonizationFromSmiles(smiles);
        hits.push({
          id: `cb_${chemblId}`,
          name,
          smiles,
          formula: String(props?.full_molformula || '—'),
          mw: Math.round(mw * 100) / 100,
          logP,
          source: 'CHEMBL',
          sourceId: chemblId || 'CHEMBL',
          ionizableGuess: ion.type,
          pka1Guess: ion.pka1,
          pka2Guess: ion.pka2,
        });
      }
    }
  }

  // Always offer deterministic local calculation fallback for novel/unlisted pasted SMILES
  if (smilesMode) {
    const localHit = buildLocalSmilesHit(q);
    if (localHit && !hits.length) {
      hits.push(localHit);
    }
  }

  return hits.slice(0, 8);
}

