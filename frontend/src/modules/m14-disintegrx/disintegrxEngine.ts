import type { ExperimentLedger } from '../../types/experiment';
import {
  BUFFER_IMPACTS,
  INGREDIENTS,
  PHARMACOPOEIA_GUIDELINES,
  type Formulation,
  type M14Gate,
  type Module14Assessment,
  type SimulationResult,
} from '../../types/module14';

/** Deterministic 64-bit FNV-1a content-addressed provenance hash (hex). */
export function computeM14Hash(payload: unknown): string {
  const str = JSON.stringify(payload);
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5 ^ 0x9e3779b9;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c ^ (i & 0xff);
    h2 = Math.imul(h2, 0x01000193);
  }
  return `m14-${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

const RUN_CACHE = new Map<string, SimulationResult>();
const MAX_CACHE = 64;

export function getM14CacheSize(): number {
  return RUN_CACHE.size;
}

export function clearM14Cache(): void {
  RUN_CACHE.clear();
}

/**
 * Ported & hardened DisintegRx pharmaceutical disintegration prediction engine.
 * Combines volumetric swelling stress vs. inter-particulate bond strength (EEPA/BPM),
 * capillary wicking, pore-closure dynamics, hydrophobic lubricant film factor, and
 * pharmacopoeia guidelines — cached by content-addressed provenance hash.
 */
export function calculateDisintegrationMetrics(
  formulation: Formulation,
  options?: { actualDT?: number; assayConfirmed?: boolean }
): SimulationResult {
  const actualDT =
    options?.actualDT != null && Number.isFinite(options.actualDT) && options.actualDT > 0
      ? options.actualDT
      : undefined;
  const assayConfirmed = Boolean(options?.assayConfirmed);
  const provenanceHash = computeM14Hash({ formulation, actualDT, assayConfirmed });

  const cached = RUN_CACHE.get(provenanceHash);
  if (cached) {
    return { ...cached, executionTier: 'CACHE' };
  }

  const dosageFormConfig = PHARMACOPOEIA_GUIDELINES[formulation.dosageForm] || PHARMACOPOEIA_GUIDELINES.uncoated;
  const uspLimitSec = dosageFormConfig.limit;

  try {
    if (!formulation.ingredients || formulation.ingredients.length === 0) {
      throw new Error('Formulation requires at least one ingredient to calculate kinetics.');
    }

    const totalConcentration = formulation.ingredients.reduce(
      (acc, curr) => acc + (Number.isFinite(curr.concentration) ? Math.max(0, curr.concentration) : 0),
      0
    );
    if (totalConcentration > 105) {
      throw new Error(`Total formulation concentration (${totalConcentration.toFixed(1)}%) exceeds 105%. Adjust levels to ≤ 100%.`);
    }

    const bufEff = Math.max(0.05, BUFFER_IMPACTS[formulation.bufferType] || 1.0);
    const porosity = Math.max(1, Math.min(85, Number.isFinite(formulation.porosity) ? formulation.porosity : 18));
    const particleSize = Math.max(0.05, Math.min(5000, Number.isFinite(formulation.particleSize) ? formulation.particleSize : 50));
    const tensileStrength = Math.max(0.05, Math.min(20, Number.isFinite(formulation.tensileStrength) ? formulation.tensileStrength : 1.8));
    const bondStrength = Math.max(0.05, Math.min(20, Number.isFinite(formulation.bondStrength) ? formulation.bondStrength : 1.2));
    const poreClosureFactor = Math.max(0, Math.min(1, Number.isFinite(formulation.poreClosureFactor) ? formulation.poreClosureFactor : 0.2));
    const lubricantFilmFactor = Math.max(0, Math.min(1, Number.isFinite(formulation.lubricantFilmFactor ?? 0.2) ? (formulation.lubricantFilmFactor ?? 0.2) : 0.2));
    const coatingThickness = Math.max(0, Math.min(500, Number.isFinite(formulation.coatingThickness ?? 0) ? (formulation.coatingThickness ?? 0) : 0));

    let totalSwellPotential = 0;
    let disPower = 1.0;
    let lubricantHydrophobicity = 0.5;
    let superdisintegrantPct = 0;
    let moistureSensitivity = 0;
    let disTypeLabel = 'Standard Starch';

    for (const item of formulation.ingredients) {
      const conc = Number.isFinite(item.concentration) ? Math.max(0, item.concentration) : 0;
      if (conc <= 0) continue;
      const ing = INGREDIENTS.find((i) => i.id === item.ingredientId);
      if (!ing) continue;
      totalSwellPotential += ing.kSwell * (conc / 100);
      moistureSensitivity += ing.hygroscopicity * (conc / 100);

      if (ing.category === 'disintegrant') {
        disPower = Math.max(disPower, ing.power || 1.0);
        disTypeLabel = ing.name;
        if (ing.isSuperdisintegrant) superdisintegrantPct += conc;
      }
      if (ing.category === 'polymer') {
        disPower *= 0.8;
        lubricantHydrophobicity += 0.2;
      }
      if (ing.category === 'lubricant' && typeof ing.hydrophobicity === 'number') {
        lubricantHydrophobicity += ing.hydrophobicity * (conc / 10);
      }
    }

    // Wicking & Burst kinetics (LBM-DEM + Pore Closure Dynamics)
    const lubricantEffect = Math.max(0.2, 1 + lubricantFilmFactor * lubricantHydrophobicity);
    const poreClosureEffect = Math.max(0.5, 1 + poreClosureFactor * totalSwellPotential * 0.5);
    const sizeFactor = Math.log10(particleSize + 1) * 20;

    const isRapid = formulation.dosageForm === 'odt' || formulation.dosageForm === 'sublingual';
    const wickingWeight = isRapid ? 2.5 : 1.5;
    const wicking = (porosity * wickingWeight) / ((lubricantEffect + 0.5) * poreClosureEffect);

    // Swelling Stress vs. Bond Strength (Bonded Particle Model)
    const swellWeight = formulation.dosageForm === 'sublingual' ? 1.5 : 2.5;
    const swellingStress = Math.max(
      0,
      superdisintegrantPct * swellWeight * disPower * bufEff * (1 - porosity / 100)
    );
    const bondStrengthRatio = swellingStress / (bondStrength + 0.1);

    const baseWickingTime = (400 + sizeFactor) / (wicking / 10 + 0.1);
    const tensileResistance = tensileStrength * 150;

    let ruptureLag = tensileResistance;
    if (bondStrengthRatio >= 1.0) {
      ruptureLag = tensileResistance / (bondStrengthRatio * 1.5);
    } else {
      ruptureLag = tensileResistance * Math.pow(4, Math.min(4, 1 - bondStrengthRatio));
    }

    let dtCalc = (baseWickingTime + ruptureLag) * (1 / bufEff);

    if (formulation.dosageForm === 'film-coated') {
      dtCalc += coatingThickness * 0.8;
    } else if (formulation.dosageForm === 'enteric-coated') {
      if (formulation.bufferType === '0.1N HCl (Acid Stage)') {
        // Coating-thickness & defect breach kinetics: <25 µm breaches prematurely; >=45 µm holds 2h (7200 s)
        const thick = coatingThickness > 0 ? coatingThickness : 55;
        dtCalc = thick >= 45 ? 7200 : Math.max(180, Math.round(7200 * Math.pow(thick / 45, 2.2)));
      } else {
        dtCalc += coatingThickness * 2.5;
      }
    } else if (formulation.dosageForm === 'odt') {
      dtCalc = Math.min(dtCalc, 30);
    } else if (formulation.dosageForm === 'sublingual') {
      dtCalc = Math.min(dtCalc, 60);
    } else if (formulation.dosageForm === 'effervescent') {
      dtCalc = Math.min(dtCalc * 0.45, 240);
    } else if (formulation.dosageForm === 'dispersible') {
      dtCalc = Math.min(dtCalc * 0.55, 165);
    } else if (formulation.dosageForm === 'chewable') {
      dtCalc = Math.min(dtCalc * 0.85, 720);
    } else if (formulation.dosageForm === 'hard-capsule') {
      dtCalc = Math.max(120, dtCalc * 0.65 + 90); // Gelatin shell hydration + powder release
    } else if (formulation.dosageForm === 'softgel') {
      dtCalc = Math.max(180, dtCalc * 0.55 + 180); // Plasticized shell rupture
    } else if (formulation.dosageForm === 'er-matrix') {
      dtCalc = Math.max(3600, dtCalc * 6.5); // Sustained hydrophilic matrix erosion
    } else if (formulation.dosageForm === 'lozenge') {
      dtCalc = Math.max(600, dtCalc * 1.4); // Slow oral dissolution
    } else if (formulation.dosageForm === 'pellets') {
      dtCalc = Math.max(45, dtCalc * 0.55); // High surface area MUPS
    } else if (formulation.dosageForm === 'sugar-coated') {
      dtCalc += coatingThickness > 0 ? coatingThickness * 1.4 : 180; // Multi-layer sugar coat dissolution lag
    } else if (formulation.dosageForm === 'buccal') {
      dtCalc = Math.max(900, dtCalc * 2.2); // Mucoadhesive sustained buccal erosion
    } else if (formulation.dosageForm === 'suppository') {
      dtCalc = Math.max(240, dtCalc * 0.9 + 180); // Melting/softening at 37 °C
    }

    if (!Number.isFinite(dtCalc)) {
      throw new Error('Simulation diverged — check porosity, tensile strength, or bond strength.');
    }

    const predictedDT = Math.max(8, Math.round(Math.min(14400, dtCalc)));
    const uspPass =
      formulation.dosageForm === 'enteric-coated' && formulation.bufferType === '0.1N HCl (Acid Stage)'
        ? predictedDT >= 7200 // must stay intact in acid stage!
        : predictedDT <= uspLimitSec;

    const internalStress = Number(((superdisintegrantPct > 0 ? 50 : 5) * totalSwellPotential * (1 - porosity / 100)).toFixed(2));
    const poreStabilityIndex = Number(Math.max(0, Math.min(1, 1 - poreClosureFactor * (superdisintegrantPct / 10))).toFixed(3));
    const digitalTwinDeviation = Number((Math.abs(5 - wicking / 10) * 0.5).toFixed(2));
    const agingDrift = Math.round(predictedDT * moistureSensitivity * 0.7);

    let conclusion = '';
    if (formulation.dosageForm === 'enteric-coated' && formulation.bufferType === '0.1N HCl (Acid Stage)') {
      if (uspPass) {
        conclusion = 'Acid Stage Pass: Enteric coat remains intact across 2 h exposure in 0.1N HCl (switch to pH 6.8 to evaluate release).';
      } else {
        const thick = coatingThickness > 0 ? Math.round(coatingThickness) : 55;
        conclusion = `Acid Stage FAIL: Enteric coat (${thick} µm) breached prematurely at ${predictedDT} s (< 7200 s required in 0.1N HCl). Increase coating thickness to ≥ 45 µm.`;
      }
    } else if (bondStrengthRatio < 1.0) {
      conclusion = 'Critical: Swelling stress is insufficient to overcome inter-particulate bond strength (EEPA adhesion mismatch). Raise superdisintegrant or lower compression force.';
    } else if (predictedDT < 30) {
      conclusion = 'Rapid capillary wicking observed — ideal for ODT / fast-dispersible platforms.';
    } else if (predictedDT <= 180) {
      conclusion = 'Fast immediate-release profile with balanced pore stability and wicking rate.';
    } else if (uspPass) {
      conclusion = `Meets ${dosageFormConfig.label} USP limit (≤ ${Math.round(uspLimitSec / 60)} min), though higher porosity or superdisintegrant would accelerate rupture.`;
    } else {
      conclusion = 'Warning: Exceeds USP/Ph. Eur. limit — pore closure or high bond strength is delaying matrix rupture.';
    }

    const isNonOptimal =
      (superdisintegrantPct > 8 && formulation.dosageForm !== 'odt') ||
      (superdisintegrantPct === 0 && formulation.dosageForm === 'odt');

    const activeGates: M14Gate[] = ['SIMULATED', uspPass ? 'PASS_USP' : 'FAIL_USP'];
    if (actualDT != null) activeGates.push('CALIBRATED');
    if (!assayConfirmed) activeGates.push('ASSAY_REQUIRED');

    const actualErrorPct =
      actualDT != null ? Number(((Math.abs(predictedDT - actualDT) / actualDT) * 100).toFixed(1)) : undefined;

    const heuristicForms = new Set(['sugar-coated', 'buccal', 'er-matrix', 'lozenge', 'suppository']);
    const heuristicNote = heuristicForms.has(formulation.dosageForm)
      ? ` [Screening heuristic for ${dosageFormConfig.label} — confirm via wet-lab USP <701>.]`
      : '';

    const searchTerm = `pharmaceutical bond strength swelling stress ${disTypeLabel}`;
    const result: SimulationResult = {
      provenanceHash,
      executionTier: 'MAIN',
      activeGates,
      formulationId: formulation.id,
      predictedDT,
      uspLimitSec,
      uspPass,
      internalStress,
      swellingStress: Number(swellingStress.toFixed(2)),
      bondStrengthRatio: Number(bondStrengthRatio.toFixed(2)),
      poreStabilityIndex,
      agingDrift,
      digitalTwinDeviation,
      isNonOptimal,
      totalConcentration: Number(totalConcentration.toFixed(1)),
      superdisintegrantPct: Number(superdisintegrantPct.toFixed(1)),
      conclusion,
      scientificStudy: `BPM/Wicking model: ${disTypeLabel} (${superdisintegrantPct.toFixed(1)}%) generates ${swellingStress.toFixed(2)} MPa swelling stress against ${bondStrength.toFixed(2)} MPa bond strength (ratio ${bondStrengthRatio.toFixed(2)}). Porosity=${porosity}%, d50=${particleSize} µm, 3D-Printed=${formulation.is3DPrinted ? `${formulation.sinteringEnergy ?? 0} J/cm²` : 'No'}.${heuristicNote}`,
      scholarUrl: `https://scholar.google.com/scholar?q=${encodeURIComponent(searchTerm)}`,
      actualDT,
      actualErrorPct,
      status: 'success',
      timestamp: Date.now(),
    };

    if (RUN_CACHE.size >= MAX_CACHE) {
      const oldest = RUN_CACHE.keys().next().value;
      if (oldest) RUN_CACHE.delete(oldest);
    }
    RUN_CACHE.set(provenanceHash, result);
    return result;
  } catch (error) {
    return {
      provenanceHash,
      executionTier: 'MAIN',
      activeGates: ['SIMULATED', 'FAIL_USP', 'ASSAY_REQUIRED'],
      formulationId: formulation.id,
      predictedDT: 0,
      uspLimitSec,
      uspPass: false,
      internalStress: 0,
      swellingStress: 0,
      bondStrengthRatio: 0,
      poreStabilityIndex: 1,
      agingDrift: 0,
      digitalTwinDeviation: 0,
      isNonOptimal: true,
      totalConcentration: 0,
      superdisintegrantPct: 0,
      conclusion: error instanceof Error ? error.message : 'Simulation failed due to parameter instability.',
      scientificStudy: 'Parameter error in DisintegRx physics kernel.',
      scholarUrl: 'https://scholar.google.com',
      status: 'failed',
      timestamp: Date.now(),
    };
  }
}

/** Parameter sensitivity sweep for Analytics tab (DT vs porosity or superdisintegrant %). */
export function runSensitivitySweep(
  formulation: Formulation,
  param: 'porosity' | 'bondStrength' | 'disintegrant',
  steps = 12
): Array<{ x: number; dt: number; ratio: number }> {
  const out: Array<{ x: number; dt: number; ratio: number }> = [];
  for (let i = 0; i < steps; i++) {
    const f = i / Math.max(1, steps - 1);
    let mod: Formulation;
    let x = 0;
    if (param === 'porosity') {
      x = Math.round(5 + f * 35);
      mod = { ...formulation, porosity: x };
    } else if (param === 'bondStrength') {
      x = Number((0.4 + f * 3.6).toFixed(2));
      mod = { ...formulation, bondStrength: x };
    } else {
      x = Number((f * 10).toFixed(1));
      const hasDis = formulation.ingredients.some((it) => {
        const ref = INGREDIENTS.find((orig) => orig.id === it.ingredientId);
        return ref?.category === 'disintegrant';
      });
      const ingredients = hasDis
        ? formulation.ingredients.map((it) => {
            const ref = INGREDIENTS.find((orig) => orig.id === it.ingredientId);
            return ref?.category === 'disintegrant' ? { ...it, concentration: x } : it;
          })
        : (() => {
            const curTotal = formulation.ingredients.reduce((s, it) => s + (Number.isFinite(it.concentration) ? Math.max(0, it.concentration) : 0), 0);
            const scale = curTotal + x > 100 && curTotal > 0 ? Math.max(0.1, (100 - x) / curTotal) : 1;
            const scaled = formulation.ingredients.map((it) => ({
              ...it,
              concentration: Number((Math.max(0, it.concentration) * scale).toFixed(2)),
            }));
            return [...scaled, { ingredientId: 'crosp', concentration: x }];
          })();
      mod = { ...formulation, ingredients };
    }
    const r = calculateDisintegrationMetrics(mod);
    if (r.status === 'success') out.push({ x, dt: r.predictedDT, ratio: r.bondStrengthRatio });
  }
  return out;
}

/** Offline smart excipient recommender (replaces external API call cleanly). */
export function suggestExcipientOffline(formulation: Formulation): { ingredientId: string; rationale: string } {
  const hasSuper = formulation.ingredients.some((i) => INGREDIENTS.find((o) => o.id === i.ingredientId)?.isSuperdisintegrant);
  if (!hasSuper) {
    return {
      ingredientId: 'crosp',
      rationale: 'No superdisintegrant present. Crospovidone (2–5%) maximizes capillary wicking without forming a viscous gel barrier.',
    };
  }
  const hasHydrophobicLub = formulation.ingredients.some((i) => i.ingredientId === 'magst' && i.concentration > 1.2);
  if (hasHydrophobicLub) {
    return {
      ingredientId: 'pruv',
      rationale: 'High Magnesium Stearate (>1.2%) creates hydrophobic films that retard wetting. Consider switching to Sodium Stearyl Fumarate (Pruv).',
    };
  }
  return {
    ingredientId: 'smcc',
    rationale: 'Silicified MCC (Prosolv) improves compactability and capillary wicking synergy alongside your existing superdisintegrant.',
  };
}

/** Pull particle size (µm) & porosity (%) directly from Module 13 ledger state. */
export function getM13CouplingHints(ledger?: ExperimentLedger): { particleSizeUm?: number; porosityPct?: number; sourceLabel?: string } {
  const m13 = ledger?.module13_assessment;
  if (!m13) return {};
  const d50Um = m13.ld.enabled && m13.ld.d50Um > 0 ? m13.ld.d50Um : m13.pbm.initialMedianNm > 0 ? m13.pbm.initialMedianNm / 1000 : undefined;
  const bulk = m13.powderQc.bulkDensityGcm3;
  const trueD = m13.powderQc.trueDensityGcm3;
  const porosityPct = bulk > 0 && trueD > bulk ? Number(((1 - bulk / trueD) * 100).toFixed(1)) : undefined;
  return {
    particleSizeUm: d50Um != null ? Number(d50Um.toFixed(2)) : undefined,
    porosityPct,
    sourceLabel: m13.sampleName,
  };
}

export const M14_PRESETS: Record<'ir' | 'odt' | 'enteric', Formulation> = {
  ir: {
    id: 'PRESET-IR',
    name: 'Curcumin IR Uncoated Tablet',
    dosageForm: 'uncoated',
    bufferType: 'Phosphate Buffer (USP 6.8)',
    ingredients: [
      { ingredientId: 'mcc', concentration: 64 },
      { ingredientId: 'lac', concentration: 24 },
      { ingredientId: 'crosp', concentration: 5 },
      { ingredientId: 'pvp', concentration: 4 },
      { ingredientId: 'silica', concentration: 1.5 },
      { ingredientId: 'magst', concentration: 1.5 },
    ],
    compressionForce: 12,
    averageWeight: 400,
    diameter: 10,
    hardness: 7.5,
    particleSize: 45,
    porosity: 19,
    tensileStrength: 1.6,
    bondStrength: 1.2,
    adhesionForce: 45,
    poreClosureFactor: 0.22,
    lubricantFilmFactor: 0.25,
    is3DPrinted: false,
  },
  odt: {
    id: 'PRESET-ODT',
    name: 'Rapid ODT (Polyplasdone + Mannitol)',
    dosageForm: 'odt',
    bufferType: 'Water',
    ingredients: [
      { ingredientId: 'mannitol', concentration: 60 },
      { ingredientId: 'smcc', concentration: 28 },
      { ingredientId: 'crosp', concentration: 8 },
      { ingredientId: 'sls', concentration: 1 },
      { ingredientId: 'silica', concentration: 1.5 },
      { ingredientId: 'pruv', concentration: 1.5 },
    ],
    compressionForce: 6,
    averageWeight: 250,
    diameter: 8,
    hardness: 3.5,
    particleSize: 28,
    porosity: 32,
    tensileStrength: 0.9,
    bondStrength: 0.8,
    adhesionForce: 28,
    poreClosureFactor: 0.12,
    lubricantFilmFactor: 0.1,
    is3DPrinted: false,
  },
  enteric: {
    id: 'PRESET-ENT',
    name: 'Enteric-Coated Tablet (Acid Stage)',
    dosageForm: 'enteric-coated',
    bufferType: '0.1N HCl (Acid Stage)',
    ingredients: [
      { ingredientId: 'mcc', concentration: 58 },
      { ingredientId: 'lac', concentration: 20 },
      { ingredientId: 'eudragit', concentration: 12 },
      { ingredientId: 'ccs', concentration: 5 },
      { ingredientId: 'pvp', concentration: 3.5 },
      { ingredientId: 'magst', concentration: 1.5 },
    ],
    compressionForce: 15,
    averageWeight: 500,
    diameter: 11,
    hardness: 9.2,
    particleSize: 55,
    porosity: 15,
    tensileStrength: 2.1,
    bondStrength: 1.5,
    adhesionForce: 58,
    poreClosureFactor: 0.25,
    coatingThickness: 65,
    lubricantFilmFactor: 0.3,
    is3DPrinted: false,
  },
};

export function createInitialModule14Assessment(ledger?: ExperimentLedger): Module14Assessment {
  const hints = getM13CouplingHints(ledger);
  const f: Formulation = {
    ...M14_PRESETS.ir,
    id: `M14-${ledger?.experiment_id || 'CUR-SLN-01'}`,
    name: `${ledger?.molecule_name?.trim() || 'Curcumin'} IR Tablet`,
    particleSize: hints.particleSizeUm && hints.particleSizeUm >= 1 ? hints.particleSizeUm : M14_PRESETS.ir.particleSize,
    porosity: hints.porosityPct && hints.porosityPct >= 5 && hints.porosityPct <= 60 ? hints.porosityPct : M14_PRESETS.ir.porosity,
  };
  return {
    version: 1,
    activeSection: 'formulation',
    formulation: f,
    assayConfirmed: false,
    history: [],
    updatedAt: new Date().toISOString(),
  };
}
