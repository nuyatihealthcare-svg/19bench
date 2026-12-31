import type { ExperimentLedger } from '../../types/experiment';
import type {
  DscComponentCurve,
  DscConvention,
  DscDetectedEvent,
  DscEventType,
  DscInteractionAlert,
  DscLibraryHit,
  DscMatchResult,
  DscMixtureComponent,
  DscPoint,
  DscPredictiveInput,
  DscPredictiveResult,
  DscPreprocessOptions,
  DscSubtractionResult,
  DscThermalEvent,
  Module12Assessment,
} from '../../types/module12';

interface RefDscEntry {
  key: string;
  label: string;
  matches: string[];
  mw: number;
  tgC?: number;
  events: DscThermalEvent[];
}

export const DSC_MIXTURE_COLORS = ['#DC2626', '#0284C7', '#10B981', '#8B5CF6', '#D97706', '#0D9488', '#475569'];

const EVENT_COLORS: Record<DscEventType, string> = {
  Tg: '#7C3AED',
  Tc: '#0284C7',
  Tm: '#DC2626',
  Polymorph: '#D97706',
  Desolvation: '#0891B2',
  Td: '#991B1B',
};

const REFERENCE_DSC: RefDscEntry[] = [
  {
    key: 'curcumin',
    label: 'Curcumin (Form I)',
    matches: ['curcumin', 'diferuloylmethane'],
    mw: 368.38,
    tgC: 69,
    events: [
      { id: 'CU1', eventType: 'Tg', onsetC: 65, peakC: 69, endsetC: 73, enthalpyJg: 0, amplitude: 0.25, widthC: 4, behavior: 'Glass transition step of amorphous fraction (ΔCp ≈ 0.35 J/g·°C).', color: EVENT_COLORS.Tg },
      { id: 'CU2', eventType: 'Tm', onsetC: 171, peakC: 176, endsetC: 181, enthalpyJg: 118, amplitude: 3.4, widthC: 6, behavior: 'Sharp melting endotherm of crystalline Form I (monoclinic).', color: EVENT_COLORS.Tm },
      { id: 'CU3', eventType: 'Td', onsetC: 252, peakC: 278, endsetC: 306, enthalpyJg: -195, amplitude: 1.9, widthC: 18, behavior: 'Broad exothermic thermal decomposition / decarboxylation.', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'aspirin',
    label: 'Aspirin (Acetylsalicylic Acid)',
    matches: ['aspirin', 'acetylsalicylic'],
    mw: 180.16,
    tgC: -28,
    events: [
      { id: 'AS1', eventType: 'Tm', onsetC: 135, peakC: 140, endsetC: 145, enthalpyJg: 166, amplitude: 4.1, widthC: 5.5, behavior: 'Sharp melting endotherm of crystalline aspirin.', color: EVENT_COLORS.Tm },
      { id: 'AS2', eventType: 'Td', onsetC: 162, peakC: 192, endsetC: 224, enthalpyJg: -145, amplitude: 1.3, widthC: 20, behavior: 'Thermal degradation / deacetylation emitting acetic acid vapor.', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'paracetamol',
    label: 'Paracetamol (Form I)',
    matches: ['paracetamol', 'acetaminophen'],
    mw: 151.16,
    tgC: 24,
    events: [
      { id: 'PA1', eventType: 'Tm', onsetC: 168, peakC: 171, endsetC: 175, enthalpyJg: 178, amplitude: 4.5, widthC: 5, behavior: 'Very sharp melting endotherm of monoclinic Form I.', color: EVENT_COLORS.Tm },
      { id: 'PA2', eventType: 'Td', onsetC: 255, peakC: 288, endsetC: 320, enthalpyJg: -160, amplitude: 1.5, widthC: 22, behavior: 'Post-melt oxidative decomposition / evaporation onset.', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'ibuprofen',
    label: 'Ibuprofen (Racemic)',
    matches: ['ibuprofen'],
    mw: 206.28,
    tgC: -42,
    events: [
      { id: 'IB1', eventType: 'Tm', onsetC: 74, peakC: 77, endsetC: 81, enthalpyJg: 126, amplitude: 3.8, widthC: 4.5, behavior: 'Low-temperature sharp melting endotherm of racemic ibuprofen.', color: EVENT_COLORS.Tm },
      { id: 'IB2', eventType: 'Td', onsetC: 215, peakC: 248, endsetC: 278, enthalpyJg: 140, amplitude: 1.6, widthC: 19, behavior: 'Volatilization / endothermic mass-loss event in open pan.', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'caffeine',
    label: 'Caffeine (Anhydrous β)',
    matches: ['caffeine'],
    mw: 194.19,
    events: [
      { id: 'CF1', eventType: 'Polymorph', onsetC: 141, peakC: 145, endsetC: 150, enthalpyJg: 21, amplitude: 0.9, widthC: 5, behavior: 'Enantiotropic β → α solid-state polymorphic transition.', color: EVENT_COLORS.Polymorph },
      { id: 'CF2', eventType: 'Tm', onsetC: 234, peakC: 238, endsetC: 242, enthalpyJg: 112, amplitude: 3.3, widthC: 5.5, behavior: 'Sharp melting endotherm of anhydrous Form α (sublimation-prone).', color: EVENT_COLORS.Tm },
    ],
  },
  {
    key: 'quercetin',
    label: 'Quercetin (Dihydrate)',
    matches: ['quercetin'],
    mw: 302.24,
    events: [
      { id: 'QU1', eventType: 'Desolvation', onsetC: 92, peakC: 118, endsetC: 144, enthalpyJg: 155, amplitude: 2.1, widthC: 16, behavior: 'Broad dehydration endotherm (loss of ~2 mol lattice H₂O).', color: EVENT_COLORS.Desolvation },
      { id: 'QU2', eventType: 'Tm', onsetC: 312, peakC: 319, endsetC: 326, enthalpyJg: 148, amplitude: 3.1, widthC: 7.5, behavior: 'High-melting anhydrous flavonoid endotherm overlapping onset of decay.', color: EVENT_COLORS.Tm },
    ],
  },
  {
    key: 'resveratrol',
    label: 'trans-Resveratrol',
    matches: ['resveratrol'],
    mw: 228.24,
    events: [
      { id: 'RE1', eventType: 'Tm', onsetC: 260, peakC: 266, endsetC: 272, enthalpyJg: 196, amplitude: 4.0, widthC: 6, behavior: 'Sharp melting endotherm of crystalline trans-resveratrol.', color: EVENT_COLORS.Tm },
      { id: 'RE2', eventType: 'Td', onsetC: 295, peakC: 318, endsetC: 340, enthalpyJg: -120, amplitude: 1.4, widthC: 16, behavior: 'Exothermic oxidation / charring of stilbene backbone.', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'metformin',
    label: 'Metformin HCl',
    matches: ['metformin'],
    mw: 165.62,
    events: [
      { id: 'MF1', eventType: 'Tm', onsetC: 224, peakC: 230, endsetC: 236, enthalpyJg: 285, amplitude: 4.7, widthC: 5.5, behavior: 'Strong sharp melting endotherm of crystalline HCl salt.', color: EVENT_COLORS.Tm },
      { id: 'MF2', eventType: 'Td', onsetC: 248, peakC: 274, endsetC: 302, enthalpyJg: -210, amplitude: 2.1, widthC: 18, behavior: 'Immediate post-melt exothermic decomposition (deamination).', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'diclofenac',
    label: 'Diclofenac Sodium',
    matches: ['diclofenac'],
    mw: 318.13,
    events: [
      { id: 'DC1', eventType: 'Desolvation', onsetC: 68, peakC: 92, endsetC: 118, enthalpyJg: 45, amplitude: 0.8, widthC: 14, behavior: 'Loss of surface / weakly bound moisture.', color: EVENT_COLORS.Desolvation },
      { id: 'DC2', eventType: 'Tm', onsetC: 278, peakC: 286, endsetC: 294, enthalpyJg: 152, amplitude: 3.4, widthC: 7, behavior: 'High-melting endotherm closely followed by exothermic breakdown.', color: EVENT_COLORS.Tm },
      { id: 'DC3', eventType: 'Td', onsetC: 298, peakC: 316, endsetC: 335, enthalpyJg: -180, amplitude: 2.2, widthC: 14, behavior: 'Exothermic ring-closure / thermal decomposition.', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'berberine',
    label: 'Berberine Chloride',
    matches: ['berberine'],
    mw: 371.81,
    events: [
      { id: 'BB1', eventType: 'Desolvation', onsetC: 72, peakC: 108, endsetC: 142, enthalpyJg: 120, amplitude: 1.7, widthC: 18, behavior: 'Broad dehydration endotherm (dihydrate / tetrahydrate loss).', color: EVENT_COLORS.Desolvation },
      { id: 'BB2', eventType: 'Tm', onsetC: 196, peakC: 204, endsetC: 212, enthalpyJg: 98, amplitude: 2.6, widthC: 7.5, behavior: 'Melting endotherm of anhydrous berberine chloride.', color: EVENT_COLORS.Tm },
      { id: 'BB3', eventType: 'Td', onsetC: 222, peakC: 256, endsetC: 292, enthalpyJg: -140, amplitude: 1.5, widthC: 20, behavior: 'Thermal decomposition of quaternary alkaloid salt.', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'atorvastatin',
    label: 'Atorvastatin Calcium (Trihydrate)',
    matches: ['atorvastatin'],
    mw: 1209.4,
    tgC: 142,
    events: [
      { id: 'AT1', eventType: 'Desolvation', onsetC: 76, peakC: 104, endsetC: 132, enthalpyJg: 88, amplitude: 1.4, widthC: 16, behavior: 'Release of crystal lattice water (trihydrate dehydration).', color: EVENT_COLORS.Desolvation },
      { id: 'AT2', eventType: 'Tg', onsetC: 138, peakC: 142, endsetC: 147, enthalpyJg: 0, amplitude: 0.3, widthC: 4, behavior: 'Glass transition step of partially amorphous calcium salt.', color: EVENT_COLORS.Tg },
      { id: 'AT3', eventType: 'Tm', onsetC: 158, peakC: 165, endsetC: 173, enthalpyJg: 76, amplitude: 2.2, widthC: 8, behavior: 'Broadened melting endotherm of Form I trihydrate.', color: EVENT_COLORS.Tm },
    ],
  },
];

export const EXCIPIENT_DSC_PRESETS: Array<{
  key: string;
  label: string;
  smiles: string;
  mw: number;
  tgC?: number;
  events: DscThermalEvent[];
}> = [
  {
    key: 'plga',
    label: 'PLGA (50:50)',
    smiles: 'CC(=O)OCC(=O)O',
    mw: 50000,
    tgC: 48,
    events: [
      { id: 'PL1', eventType: 'Tg', onsetC: 44, peakC: 48, endsetC: 53, enthalpyJg: 0, amplitude: 0.55, widthC: 4.5, behavior: 'Classic amorphous polymer glass transition (ΔCp ≈ 0.55 J/g·°C).', color: EVENT_COLORS.Tg },
      { id: 'PL2', eventType: 'Td', onsetC: 270, peakC: 308, endsetC: 342, enthalpyJg: -165, amplitude: 1.7, widthC: 22, behavior: 'Thermal ester-backbone degradation of PLGA matrix.', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'peg4000',
    label: 'PEG 4000',
    smiles: 'OCCOCCO',
    mw: 4000,
    tgC: -55,
    events: [
      { id: 'PG1', eventType: 'Tm', onsetC: 55, peakC: 60, endsetC: 65, enthalpyJg: 185, amplitude: 4.4, widthC: 5.5, behavior: 'Strong semi-crystalline melting endotherm of PEG 4000.', color: EVENT_COLORS.Tm },
      { id: 'PG2', eventType: 'Td', onsetC: 292, peakC: 325, endsetC: 350, enthalpyJg: -120, amplitude: 1.2, widthC: 18, behavior: 'Oxidative chain scission of polyethylene glycol.', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'pvp_k30',
    label: 'PVP K30',
    smiles: 'C=CN1CCCC1=O',
    mw: 40000,
    tgC: 162,
    events: [
      { id: 'PV1', eventType: 'Desolvation', onsetC: 60, peakC: 96, endsetC: 132, enthalpyJg: 145, amplitude: 1.6, widthC: 22, behavior: 'Broad evaporation of hygroscopic bound moisture.', color: EVENT_COLORS.Desolvation },
      { id: 'PV2', eventType: 'Tg', onsetC: 156, peakC: 162, endsetC: 168, enthalpyJg: 0, amplitude: 0.45, widthC: 5, behavior: 'High glass transition stabilizing amorphous solid dispersions.', color: EVENT_COLORS.Tg },
    ],
  },
  {
    key: 'mcc',
    label: 'MCC (Avicel PH-101)',
    smiles: 'OCC1OC(O)C(O)C(O)C1O',
    mw: 36000,
    events: [
      { id: 'MC1', eventType: 'Desolvation', onsetC: 58, peakC: 90, endsetC: 122, enthalpyJg: 92, amplitude: 1.1, widthC: 20, behavior: 'Adsorbed moisture evaporation from cellulose fibrils.', color: EVENT_COLORS.Desolvation },
      { id: 'MC2', eventType: 'Td', onsetC: 298, peakC: 328, endsetC: 350, enthalpyJg: -210, amplitude: 2.0, widthC: 20, behavior: 'Cellulose pyrolysis / charring onset.', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'stearic_acid',
    label: 'Stearic Acid',
    smiles: 'CCCCCCCCCCCCCCCCCC(=O)O',
    mw: 284.48,
    events: [
      { id: 'SA1', eventType: 'Tm', onsetC: 67, peakC: 71, endsetC: 75, enthalpyJg: 210, amplitude: 4.8, widthC: 4.5, behavior: 'Sharp lipid melting endotherm (watch eutectic with low-Tm APIs).', color: EVENT_COLORS.Tm },
    ],
  },
  {
    key: 'tween80',
    label: 'Tween 80 (Polysorbate 80)',
    smiles: 'CCCCCCCC=CCCCCCCCC(=O)OCCO',
    mw: 1310,
    tgC: -68,
    events: [
      { id: 'TW1', eventType: 'Td', onsetC: 270, peakC: 312, endsetC: 345, enthalpyJg: -130, amplitude: 1.2, widthC: 24, behavior: 'Liquid at RT; high-temp oxidative surfactant degradation.', color: EVENT_COLORS.Td },
    ],
  },
  {
    key: 'lactose',
    label: 'α-Lactose Monohydrate',
    smiles: 'OCC1OC(OC2C(O)C(O)C(CO)OC2O)C(O)C(O)C1O',
    mw: 360.31,
    events: [
      { id: 'LA1', eventType: 'Desolvation', onsetC: 136, peakC: 146, endsetC: 156, enthalpyJg: 142, amplitude: 3.1, widthC: 6.5, behavior: 'Sharp lattice dehydration endotherm (monohydrate water loss).', color: EVENT_COLORS.Desolvation },
      { id: 'LA2', eventType: 'Tm', onsetC: 212, peakC: 219, endsetC: 226, enthalpyJg: 175, amplitude: 3.6, widthC: 6.5, behavior: 'Melting endotherm followed by Maillard/browning decomposition.', color: EVENT_COLORS.Tm },
    ],
  },
  {
    key: 'poloxamer188',
    label: 'Poloxamer 188',
    smiles: 'CC(CO)OCCO',
    mw: 8400,
    tgC: -60,
    events: [
      { id: 'PX1', eventType: 'Tm', onsetC: 50, peakC: 54, endsetC: 59, enthalpyJg: 138, amplitude: 3.9, widthC: 5, behavior: 'PEO-block melting endotherm of Poloxamer 188.', color: EVENT_COLORS.Tm },
    ],
  },
];

function predictEventsFromSmiles(smiles: string, mwInput: number): { events: DscThermalEvent[]; tgC: number } {
  const s = smiles.trim();
  const mw = Number.isFinite(mwInput) && mwInput > 0 ? mwInput : 240;
  const hbd = (s.match(/O(?!=)|N(?![=(#])/g) || []).length;
  const arom = (s.match(/[cnos]/g) || []).length;
  const hasSalt = /\./.test(s) || /\+/.test(s);
  const hasNitro = /\[N\+\]\(=O\)\[O-\]|O=\[N\+\]\(\[O-\]\)/.test(s);
  const hasAmide = /C\(=O\)N|NC\(=O\)/.test(s);
  const hasCooh = /C\(=O\)O(?!\w)|O=C\(O\)/.test(s);

  // Heuristic melting point estimate (°C) capped inside practical organic pharmaceutical window
  let tm = 65 + Math.min(85, mw * 0.14) + Math.min(55, arom * 4.5) + Math.min(45, hbd * 9);
  if (hasAmide) tm += 22;
  if (hasCooh) tm += 18;
  if (hasSalt) tm += 38;
  tm = Math.round(Math.max(45, Math.min(295, tm)));

  // Kauzmann approximation: Tg ≈ 0.72 * Tm (in Kelvin)
  const tgC = Math.round(Math.max(-50, Math.min(180, (tm + 273.15) * 0.72 - 273.15)));
  const dHm = Math.round(Math.max(60, Math.min(240, 85 + arom * 4 + hbd * 12)));
  const td = Math.round(Math.min(340, Math.max(tm + 42, hasNitro ? tm + 28 : tm + 68)));

  const events: DscThermalEvent[] = [];
  if (tgC >= 30) {
    events.push({
      id: 'H1',
      eventType: 'Tg',
      onsetC: tgC - 4,
      peakC: tgC,
      endsetC: tgC + 4,
      enthalpyJg: 0,
      amplitude: 0.3,
      widthC: 4,
      behavior: `Estimated glass transition (Kauzmann rule Tg ≈ 0.72·Tm) for MW ${mw.toFixed(1)} Da.`,
      color: EVENT_COLORS.Tg,
    });
  }
  events.push({
    id: 'H2',
    eventType: 'Tm',
    onsetC: tm - 5,
    peakC: tm,
    endsetC: tm + 5,
    enthalpyJg: dHm,
    amplitude: Number(Math.max(1.8, Math.min(4.2, dHm / 40)).toFixed(2)),
    widthC: 6,
    behavior: `Estimated crystalline melting endotherm (MW=${mw.toFixed(1)}, HBD/O/N=${hbd}, arom=${arom}).`,
    color: EVENT_COLORS.Tm,
  });
  events.push({
    id: 'H3',
    eventType: 'Td',
    onsetC: td - 20,
    peakC: td,
    endsetC: Math.min(350, td + 22),
    enthalpyJg: hasNitro ? -240 : -150,
    amplitude: hasNitro ? 2.6 : 1.5,
    widthC: 18,
    behavior: hasNitro
      ? 'Nitro-rich exothermic decomposition risk — run closed-pan safety screening first.'
      : 'Estimated thermal decomposition onset above melting point.',
    color: EVENT_COLORS.Td,
  });

  return { events, tgC };
}

function resolveSingleDscComponent(
  sampleName: string,
  canonicalSmiles: string,
  mw: number
): { method: 'REFERENCE_ANCHOR' | 'SMILES_THERMAL_HEURISTIC'; matchedReference?: string; events: DscThermalEvent[]; tgC?: number } {
  const nameKey = sampleName.trim().toLowerCase();
  const hitApi = REFERENCE_DSC.find((r) => r.matches.some((m) => nameKey.includes(m)));
  if (hitApi) {
    return { method: 'REFERENCE_ANCHOR', matchedReference: hitApi.label, events: hitApi.events.map((e) => ({ ...e })), tgC: hitApi.tgC };
  }
  const hitExc = EXCIPIENT_DSC_PRESETS.find((e) => {
    const k = e.label.toLowerCase();
    return nameKey && (k.includes(nameKey) || nameKey.includes(e.key) || nameKey.includes(k.split(' ')[0]));
  });
  if (hitExc) {
    return { method: 'REFERENCE_ANCHOR', matchedReference: hitExc.label, events: hitExc.events.map((e) => ({ ...e })), tgC: hitExc.tgC };
  }
  const pred = predictEventsFromSmiles(canonicalSmiles || sampleName, mw);
  return { method: 'SMILES_THERMAL_HEURISTIC', events: pred.events, tgC: pred.tgC };
}

/**
 * Generates a normalized DSC heat-flow curve (mW/mg) across [tStartC, tEndC].
 * Convention:
 *   - 'endo_down': endotherms (Tm, Desolvation, Polymorph) point negative; exotherms (Tc, Td<0) point positive.
 *   - 'endo_up': inverted display convention (endotherms point positive).
 */
export function buildDscCurve(
  events: DscThermalEvent[],
  convention: DscConvention = 'endo_down',
  tStartC = 25,
  tEndC = 350,
  stepC = 1,
  heatingRateCMin = 10
): DscPoint[] {
  const lo = Number.isFinite(tStartC) ? Math.max(0, Math.min(300, tStartC)) : 25;
  const hi = Number.isFinite(tEndC) ? Math.max(lo + 20, Math.min(500, tEndC)) : 350;
  const step = Number.isFinite(stepC) && stepC >= 0.5 ? stepC : 1;
  const betaScale = Number.isFinite(heatingRateCMin) && heatingRateCMin > 0
    ? Math.max(0.25, Math.min(3, heatingRateCMin / 10))
    : 1;
  const sign = convention === 'endo_down' ? -1 : 1;

  const pts: DscPoint[] = [];
  for (let t = lo; t <= hi + 1e-6; t += step) {
    const tempC = Number(t.toFixed(1));
    let hf = 0;
    for (const ev of events) {
      if (ev.eventType === 'Tg') {
        // Smooth baseline step (endothermic heat-capacity jump)
        const w = Math.max(1.5, ev.widthC);
        const stepVal = 0.5 * (1 + Math.tanh((tempC - ev.peakC) / w));
        hf += sign * ev.amplitude * betaScale * stepVal;
      } else {
        const sigma = Math.max(1.5, ev.widthC * 0.85);
        const g = Math.exp(-0.5 * Math.pow((tempC - ev.peakC) / sigma, 2));
        const isEndo = ev.enthalpyJg >= 0;
        hf += (isEndo ? sign : -sign) * ev.amplitude * betaScale * g;
      }
    }
    pts.push({ tempC, heatFlow: Number(hf.toFixed(3)) });
  }
  return pts;
}

/**
 * Gordon–Taylor glass-transition estimate for amorphous binary/multi-component blends.
 */
function computeGordonTaylorTg(items: Array<{ tgC?: number; weight: number }>): number | undefined {
  const withTg = items.filter((i) => typeof i.tgC === 'number' && Number.isFinite(i.tgC));
  if (withTg.length < 2) return undefined;
  const wSum = withTg.reduce((s, i) => s + i.weight, 0);
  if (wSum <= 0) return undefined;
  // Simplified Fox / Gordon-Taylor (k = 1) in Kelvin
  let invTg = 0;
  for (const item of withTg) {
    const tgK = Math.max(100, item.tgC! + 273.15);
    invTg += (item.weight / wSum) / tgK;
  }
  return Number((1 / invTg - 273.15).toFixed(1));
}

export function runPredictiveDsc(input: DscPredictiveInput): DscPredictiveResult {
  const tStartC = Number.isFinite(input.tStartC) ? input.tStartC : 25;
  const tEndC = Number.isFinite(input.tEndC) ? input.tEndC : 350;
  const beta = Number.isFinite(input.heatingRateCMin) && input.heatingRateCMin > 0 ? input.heatingRateCMin : 10;
  const activeComps: DscMixtureComponent[] =
    input.components && input.components.length > 0
      ? input.components.filter(
          (c) => c.enabled && Number.isFinite(c.ratio) && c.ratio > 0 && (c.sampleName.trim() || c.canonicalSmiles.trim())
        )
      : [];

  if (activeComps.length === 0) {
    const single = resolveSingleDscComponent(input.sampleName, input.canonicalSmiles, input.mw);
    const curve = buildDscCurve(single.events, input.convention, tStartC, tEndC, 1, beta);
    const taggedEvents = single.events.map((e) => ({
      ...e,
      sourceComponent: input.sampleName,
      weightFractionPct: 100,
    }));
    return {
      tag: 'ESTIMATED / SIMULATED',
      method: single.method,
      matchedReference: single.matchedReference,
      isMixture: false,
      events: taggedEvents,
      curve,
      componentCurves: [
        {
          id: 'C1',
          sampleName: input.sampleName,
          color: DSC_MIXTURE_COLORS[0],
          weightPct: 100,
          method: single.method,
          curve,
        },
      ],
      interactionAlerts: [],
      uncertaintyNote:
        single.method === 'REFERENCE_ANCHOR'
          ? `Literature DSC anchor (${single.matchedReference}) — expect ±2–5 °C shift with heating rate (${input.heatingRateCMin} °C/min) & pan type.`
          : 'SMILES thermal heuristic — expect ±15–30 °C shift; confirm with calibrated wet-lab DSC (USP ⟨891⟩ / ASTM E794).',
      summary: `Predicted ${taggedEvents.length} thermal event(s) from ${tStartC}–${tEndC} °C (${taggedEvents.map((e) => `${e.eventType}@${e.peakC}°C`).join(', ')}).`,
    };
  }

  const totalRatio = activeComps.reduce((s, c) => s + Math.max(0.001, c.ratio), 0);
  const componentCurves: DscComponentCurve[] = [];
  const allEvents: DscThermalEvent[] = [];
  const resolved: Array<{ comp: DscMixtureComponent; weight: number; events: DscThermalEvent[]; tgC?: number; curve: DscPoint[] }> = [];

  activeComps.forEach((comp, idx) => {
    const weight = Math.max(0.001, comp.ratio) / totalRatio;
    const weightPct = Number((weight * 100).toFixed(1));
    const single = resolveSingleDscComponent(comp.sampleName, comp.canonicalSmiles, comp.mw);
    const unitCurve = buildDscCurve(single.events, input.convention, tStartC, tEndC, 1, beta);
    const scaledCurve = unitCurve.map((p) => ({
      tempC: p.tempC,
      heatFlow: Number((p.heatFlow * weight).toFixed(3)),
    }));
    const color = comp.color || DSC_MIXTURE_COLORS[idx % DSC_MIXTURE_COLORS.length];

    componentCurves.push({ id: comp.id, sampleName: comp.sampleName, color, weightPct, method: single.method, curve: scaledCurve });
    resolved.push({ comp, weight, events: single.events, tgC: single.tgC, curve: unitCurve });

    single.events.forEach((ev, eIdx) => {
      allEvents.push({
        ...ev,
        id: `${comp.id}-${eIdx + 1}`,
        amplitude: Number((ev.amplitude * weight).toFixed(2)),
        enthalpyJg: Math.round(ev.enthalpyJg * weight),
        color,
        sourceComponent: comp.sampleName,
        weightFractionPct: weightPct,
      });
    });
  });

  // Exact mass-weighted heat-flow superposition
  const len = resolved[0].curve.length;
  const curve: DscPoint[] = [];
  for (let i = 0; i < len; i++) {
    let hfMix = 0;
    for (const item of resolved) hfMix += item.weight * item.curve[i].heatFlow;
    curve.push({ tempC: resolved[0].curve[i].tempC, heatFlow: Number(hfMix.toFixed(3)) });
  }

  // Gordon–Taylor Tg prediction for blends
  const predictedTgMixC = computeGordonTaylorTg(resolved.map((r) => ({ tgC: r.tgC, weight: r.weight })));

  // Heuristic melting-point depression when multiple distinct components share melt window
  const tmEvents = allEvents.filter((e) => e.eventType === 'Tm');
  const uniqueNames = new Set(activeComps.map((c) => c.sampleName.trim().toLowerCase()));
  const meltDepressionC =
    uniqueNames.size >= 2 && tmEvents.length >= 2
      ? Number(Math.min(18, Math.max(1.5, 4.5 * (1 - Math.max(...resolved.map((r) => r.weight))))).toFixed(1))
      : undefined;

  // Detect inter-component thermal overlaps / incompatibilities
  const interactionAlerts: DscInteractionAlert[] = [];
  for (let i = 0; i < allEvents.length; i++) {
    for (let j = i + 1; j < allEvents.length; j++) {
      const a = allEvents[i];
      const b = allEvents[j];
      if (!a.sourceComponent || !b.sourceComponent) continue;
      if (a.sourceComponent.toLowerCase() === b.sourceComponent.toLowerCase()) continue;
      const diff = Math.abs(a.peakC - b.peakC);
      if (diff <= 15) {
        const isDecompRisk = a.eventType === 'Td' || b.eventType === 'Td';
        const isEutectic = a.eventType === 'Tm' && b.eventType === 'Tm';
        const severity: DscInteractionAlert['severity'] = isDecompRisk ? 'INCOMPATIBLE' : isEutectic ? 'CAUTION' : 'WATCH';
        const avgTempC = Math.round((a.peakC + b.peakC) / 2);
        if (!interactionAlerts.some((al) => Math.abs(al.avgTempC - avgTempC) < 10)) {
          interactionAlerts.push({
            avgTempC,
            components: [a.sourceComponent, b.sourceComponent],
            eventTypes: [a.eventType, b.eventType],
            severity,
            note: isDecompRisk
              ? 'Decomposition overlaps with partner transition — high thermal incompatibility risk.'
              : isEutectic
              ? 'Overlapping melting endotherms — screen for eutectic depression or partial miscibility.'
              : 'Close thermal events — inspect wet-lab DSC for broadened/shifted peaks.',
          });
        }
      }
    }
  }

  return {
    tag: 'ESTIMATED / SIMULATED',
    method: 'MIXTURE_SUPERPOSITION',
    isMixture: true,
    events: allEvents.sort((a, b) => a.peakC - b.peakC),
    curve,
    componentCurves,
    interactionAlerts: interactionAlerts.slice(0, 6),
    predictedTgMixC,
    meltDepressionC,
    uncertaintyNote:
      'Ideal mass-weighted DSC superposition — actual mixtures may exhibit eutectic melting-point depression, solid-solution shifts, or decomposition onset lowering.',
    summary: `Simulated ${activeComps.length}-component mixture (${allEvents.length} events)${predictedTgMixC != null ? ` · Fox/Gordon–Taylor Tg ≈ ${predictedTgMixC} °C` : ''}${meltDepressionC != null ? ` · est. ΔTm depression ≈ −${meltDepressionC} °C` : ''}.`,
  };
}

/**
 * Automatic peak / thermal event detection with robust median-anchored baseline,
 * heating-rate-scaled ΔH integration, and Tg glass-transition step detection.
 */
export function detectDscEvents(
  points: DscPoint[],
  convention: DscConvention,
  minProminence = 0.25,
  heatingRateCMin = 10
): DscDetectedEvent[] {
  const sorted = [...points]
    .filter((p) => Number.isFinite(p.tempC) && Number.isFinite(p.heatFlow))
    .sort((a, b) => a.tempC - b.tempC);
  if (sorted.length < 7) return [];

  const ys = sorted.map((p) => p.heatFlow);
  const yMin = Math.min(...ys);
  const yMax = Math.max(...ys);
  if (yMax - yMin < 1e-4) return [];

  // Robust global baseline (median is immune to narrow melting/decomposition peaks)
  const ysSorted = [...ys].sort((a, b) => a - b);
  const globalMedian = ysSorted[ysSorted.length >> 1];
  const beta = Number.isFinite(heatingRateCMin) && heatingRateCMin > 0 ? heatingRateCMin : 10;
  const secPerC = 60 / Math.max(0.5, beta); // (mW/mg)*°C * (60/β s/°C) = J/g

  const thr = Math.max(0.05, Number.isFinite(minProminence) ? minProminence : 0.25);
  const raw: DscDetectedEvent[] = [];

  // 1. Sharp / broad Endotherm & Exotherm peak detection
  for (let i = 3; i < sorted.length - 3; i++) {
    const y = sorted[i].heatFlow;
    const isLocalMax =
      y > sorted[i - 1].heatFlow &&
      y >= sorted[i + 1].heatFlow &&
      y > sorted[i - 2].heatFlow &&
      y >= sorted[i + 2].heatFlow;
    const isLocalMin =
      y < sorted[i - 1].heatFlow &&
      y <= sorted[i + 1].heatFlow &&
      y < sorted[i - 2].heatFlow &&
      y <= sorted[i + 2].heatFlow;
    if (!isLocalMax && !isLocalMin) continue;

    // Require local flank baseline AND global-median consistency so flat shoulders
    // beside deep melting peaks never trigger phantom opposite-sign peaks.
    const lIdx = Math.max(0, i - 22);
    const rIdx = Math.min(sorted.length - 1, i + 22);
    const localFlank =
      sorted[lIdx].heatFlow +
      ((sorted[rIdx].heatFlow - sorted[lIdx].heatFlow) * (i - lIdx)) / Math.max(1, rIdx - lIdx);
    const deltaLocal = y - localFlank;
    const deltaGlobal = y - globalMedian;
    if (Math.abs(deltaLocal) < thr) continue;
    if (Math.abs(deltaGlobal) < thr * 0.65) continue;
    if (deltaLocal * deltaGlobal <= 0) continue;

    const prominence = Math.abs(deltaGlobal);
    // Avoid duplicate closely spaced peaks (< 10 °C)
    const dupIdx = raw.findIndex((e) => Math.abs(e.peakC - sorted[i].tempC) < 10);
    if (dupIdx >= 0) {
      if (prominence > raw[dupIdx].prominence) raw.splice(dupIdx, 1);
      else continue;
    }

    const isEndo = convention === 'endo_down' ? deltaGlobal < 0 : deltaGlobal > 0;
    const eventType: DscDetectedEvent['eventType'] = isEndo ? 'Endotherm' : 'Exotherm';

    // Trace peak bounds back toward global baseline (avoids cutting off wings or crossing zero)
    let lo = i;
    while (lo > 0 && i - lo < 45) {
      const prevD = Math.abs(sorted[lo].heatFlow - globalMedian);
      if (prevD <= Math.max(0.05, prominence * 0.08)) break;
      if ((sorted[lo].heatFlow - globalMedian) * deltaGlobal <= 0) break;
      lo--;
    }
    let hi = i;
    while (hi < sorted.length - 1 && hi - i < 45) {
      const nextD = Math.abs(sorted[hi].heatFlow - globalMedian);
      if (nextD <= Math.max(0.05, prominence * 0.08)) break;
      if ((sorted[hi].heatFlow - globalMedian) * deltaGlobal <= 0) break;
      hi++;
    }

    // Trapezoidal enthalpy integration relative to endpoint baseline
    let area = 0;
    for (let k = lo; k < hi; k++) {
      const dT = sorted[k + 1].tempC - sorted[k].tempC;
      const b0 =
        sorted[lo].heatFlow +
        ((sorted[hi].heatFlow - sorted[lo].heatFlow) * (k - lo)) / Math.max(1, hi - lo);
      const b1 =
        sorted[lo].heatFlow +
        ((sorted[hi].heatFlow - sorted[lo].heatFlow) * (k + 1 - lo)) / Math.max(1, hi - lo);
      const h0 = Math.abs(sorted[k].heatFlow - b0);
      const h1 = Math.abs(sorted[k + 1].heatFlow - b1);
      area += 0.5 * (h0 + h1) * dT;
    }
    const enthalpyJg = Number((area * secPerC).toFixed(1));

    raw.push({
      id: `DE${raw.length + 1}`,
      eventType,
      onsetC: Number(sorted[lo].tempC.toFixed(1)),
      peakC: Number(sorted[i].tempC.toFixed(1)),
      endsetC: Number(sorted[hi].tempC.toFixed(1)),
      heatFlowPeak: Number(y.toFixed(3)),
      prominence: Number(prominence.toFixed(3)),
      enthalpyJg: isEndo ? enthalpyJg : -enthalpyJg,
      behavior: isEndo
        ? `Endothermic event (ΔH ≈ ${enthalpyJg} J/g @ ${beta} °C/min) — consistent with melting, desolvation, or polymorphic transition.`
        : `Exothermic event (ΔH ≈ −${enthalpyJg} J/g @ ${beta} °C/min) — consistent with crystallization or thermal decomposition.`,
      color: isEndo ? '#DC2626' : '#0284C7',
    });
  }

  // 2. Glass-transition (Tg) baseline-step detection (far from sharp peaks)
  const endoSign = convention === 'endo_down' ? -1 : 1;
  const win = Math.min(12, Math.max(5, Math.floor(sorted.length / 25)));
  const minStep = Math.max(0.14, thr * 0.4);
  let bestTgIdx = -1;
  let bestStep = 0;

  for (let i = win + 2; i < sorted.length - win - 2; i++) {
    const tC = sorted[i].tempC;
    if (raw.some((e) => tC >= e.onsetC - 6 && tC <= e.endsetC + 6)) continue;
    let preSum = 0;
    let postSum = 0;
    for (let k = i - win; k < i - 1; k++) preSum += sorted[k].heatFlow;
    for (let k = i + 2; k <= i + win; k++) postSum += sorted[k].heatFlow;
    const preAvg = preSum / Math.max(1, win - 1);
    const postAvg = postSum / Math.max(1, win - 1);
    const step = (postAvg - preAvg) * endoSign; // positive for endothermic Cp jump
    if (step < minStep) continue;
    // Require flat pre/post plateaus (real Tg baseline step, not tail of a peak)
    const preSpread = Math.abs(sorted[i - 2].heatFlow - sorted[i - win].heatFlow);
    const postSpread = Math.abs(sorted[i + win].heatFlow - sorted[i + 2].heatFlow);
    if (preSpread > step * 0.65 || postSpread > step * 0.65) continue;
    const yMid = sorted[i].heatFlow;
    const loB = Math.min(preAvg, postAvg);
    const hiB = Math.max(preAvg, postAvg);
    if (yMid < loB - 0.05 || yMid > hiB + 0.05) continue;
    if (step > bestStep) {
      bestStep = step;
      bestTgIdx = i;
    }
  }

  if (bestTgIdx >= 0) {
    const tgC = Number(sorted[bestTgIdx].tempC.toFixed(1));
    raw.push({
      id: `DE${raw.length + 1}`,
      eventType: 'Tg-step',
      onsetC: Number(sorted[Math.max(0, bestTgIdx - 4)].tempC.toFixed(1)),
      peakC: tgC,
      endsetC: Number(sorted[Math.min(sorted.length - 1, bestTgIdx + 4)].tempC.toFixed(1)),
      heatFlowPeak: Number(sorted[bestTgIdx].heatFlow.toFixed(3)),
      prominence: Number(bestStep.toFixed(3)),
      enthalpyJg: 0,
      behavior: `Endothermic glass-transition baseline step (ΔHF ≈ ${bestStep.toFixed(2)} mW/mg) near ${tgC} °C.`,
      color: '#7C3AED',
    });
  }

  return raw.sort((a, b) => a.peakC - b.peakC).map((e, i) => ({ ...e, id: `DE${i + 1}` }));
}

/**
 * Strict 1-to-1 matching between predicted and detected thermal events.
 */
export function compareDscEvents(
  predicted: DscThermalEvent[],
  detected: DscDetectedEvent[],
  tolC = 12
): DscMatchResult {
  if (!detected.length || !predicted.length) {
    return {
      verdict: 'NO_DATA',
      matchPct: 0,
      matchedCount: 0,
      expectedCount: predicted.length,
      matchedPairs: [],
      missingEvents: predicted.map((p) => ({ predC: p.peakC, eventType: p.eventType })),
      extraEvents: detected.map((d) => ({ measC: d.peakC, eventType: d.eventType })),
      summary: 'Upload a DSC CSV or thermogram image to run 1-to-1 thermal event matching.',
    };
  }

  const pairs: Array<{ pIdx: number; dIdx: number; deltaC: number }> = [];
  for (let p = 0; p < predicted.length; p++) {
    for (let d = 0; d < detected.length; d++) {
      const deltaC = Math.abs(predicted[p].peakC - detected[d].peakC);
      if (deltaC <= tolC) pairs.push({ pIdx: p, dIdx: d, deltaC });
    }
  }
  pairs.sort((a, b) => a.deltaC - b.deltaC);

  const usedP = new Set<number>();
  const usedD = new Set<number>();
  const matchedPairs: DscMatchResult['matchedPairs'] = [];
  for (const pr of pairs) {
    if (usedP.has(pr.pIdx) || usedD.has(pr.dIdx)) continue;
    usedP.add(pr.pIdx);
    usedD.add(pr.dIdx);
    matchedPairs.push({
      predC: predicted[pr.pIdx].peakC,
      measC: detected[pr.dIdx].peakC,
      deltaC: Number((detected[pr.dIdx].peakC - predicted[pr.pIdx].peakC).toFixed(1)),
      eventType: predicted[pr.pIdx].eventType,
    });
  }

  const matchPct = Math.round((matchedPairs.length / Math.max(1, predicted.length)) * 100);
  const verdict: DscMatchResult['verdict'] =
    matchPct >= 85 ? 'EXACT_MATCH' : matchPct >= 65 ? 'STRONG_MATCH' : matchPct >= 40 ? 'PARTIAL_MATCH' : 'LOW_MATCH';

  return {
    verdict,
    matchPct,
    matchedCount: matchedPairs.length,
    expectedCount: predicted.length,
    matchedPairs,
    missingEvents: predicted.filter((_, i) => !usedP.has(i)).map((p) => ({ predC: p.peakC, eventType: p.eventType })),
    extraEvents: detected.filter((_, i) => !usedD.has(i)).map((d) => ({ measC: d.peakC, eventType: d.eventType })),
    summary: `Matched ${matchedPairs.length} of ${predicted.length} predicted event(s) (${matchPct}% agreement, ±${tolC} °C tolerance) — ${verdict.replace('_', ' ')}.`,
  };
}

interface CachedDscRef {
  name: string;
  kind: 'API' | 'EXCIPIENT';
  primaryTmC?: number;
  downVec: number[];
  upVec: number[];
}

const DSC_LIB_GRID_START = 25;
const DSC_LIB_GRID_END = 350;
const DSC_LIB_STEP = 2;

let cachedDscLib: CachedDscRef[] | null = null;
function getCachedDscLibrary(): CachedDscRef[] {
  if (cachedDscLib) return cachedDscLib;
  const entries: Array<{ name: string; kind: 'API' | 'EXCIPIENT'; events: DscThermalEvent[] }> = [
    ...REFERENCE_DSC.map((r) => ({ name: r.label.split('(')[0].trim(), kind: 'API' as const, events: r.events })),
    ...EXCIPIENT_DSC_PRESETS.map((e) => ({ name: e.label, kind: 'EXCIPIENT' as const, events: e.events })),
  ];
  cachedDscLib = entries.map((entry) => ({
    name: entry.name,
    kind: entry.kind,
    primaryTmC: entry.events.find((e) => e.eventType === 'Tm')?.peakC,
    downVec: buildDscCurve(entry.events, 'endo_down', DSC_LIB_GRID_START, DSC_LIB_GRID_END, DSC_LIB_STEP).map((p) => p.heatFlow),
    upVec: buildDscCurve(entry.events, 'endo_up', DSC_LIB_GRID_START, DSC_LIB_GRID_END, DSC_LIB_STEP).map((p) => p.heatFlow),
  }));
  return cachedDscLib;
}

/**
 * HQI Thermal Library Search (0–1000) across all 11 curated APIs + 8 excipients.
 * Uses cached reference vectors (~20× faster) and correlates strictly over the
 * overlapping temperature span so partial scans (e.g., 25–150 °C) match accurately.
 */
export function searchDscLibrary(
  points: DscPoint[],
  convention: DscConvention,
  topK = 5
): DscLibraryHit[] {
  if (!points || points.length < 3) return [];
  const sorted = [...points]
    .filter((p) => Number.isFinite(p.tempC) && Number.isFinite(p.heatFlow))
    .sort((a, b) => a.tempC - b.tempC);
  if (sorted.length < 3) return [];

  const qMin = Math.max(DSC_LIB_GRID_START, sorted[0].tempC);
  const qMax = Math.min(DSC_LIB_GRID_END, sorted[sorted.length - 1].tempC);
  if (qMax - qMin < 10) return [];

  const startIdx = Math.max(0, Math.ceil((qMin - DSC_LIB_GRID_START) / DSC_LIB_STEP));
  const endIdx = Math.min(
    Math.floor((DSC_LIB_GRID_END - DSC_LIB_GRID_START) / DSC_LIB_STEP),
    Math.floor((qMax - DSC_LIB_GRID_START) / DSC_LIB_STEP)
  );
  const n = endIdx - startIdx + 1;
  if (n < 5) return [];

  // Interpolate query strictly inside [startIdx, endIdx]
  const qVec = new Array<number>(n);
  let qSum = 0;
  let cursor = 0;
  for (let i = 0; i < n; i++) {
    const t = DSC_LIB_GRID_START + (startIdx + i) * DSC_LIB_STEP;
    while (cursor < sorted.length - 2 && sorted[cursor + 1].tempC < t) cursor++;
    const p0 = sorted[cursor];
    const p1 = sorted[Math.min(sorted.length - 1, cursor + 1)];
    const frac = p1.tempC === p0.tempC ? 0 : (t - p0.tempC) / (p1.tempC - p0.tempC);
    const val = p0.heatFlow + frac * (p1.heatFlow - p0.heatFlow);
    qVec[i] = val;
    qSum += val;
  }
  const qMean = qSum / n;
  let qVar = 0;
  for (let i = 0; i < n; i++) {
    const d = qVec[i] - qMean;
    qVar += d * d;
  }
  if (qVar <= 1e-12) return [];

  const lib = getCachedDscLibrary();
  const hits: DscLibraryHit[] = lib.map((entry) => {
    const rFull = convention === 'endo_down' ? entry.downVec : entry.upVec;
    let rSum = 0;
    for (let i = 0; i < n; i++) rSum += rFull[startIdx + i];
    const rMean = rSum / n;
    let num = 0;
    let rVar = 0;
    for (let i = 0; i < n; i++) {
      const dq = qVec[i] - qMean;
      const dr = rFull[startIdx + i] - rMean;
      num += dq * dr;
      rVar += dr * dr;
    }
    const denom = Math.sqrt(qVar * rVar);
    const pearsonR = denom > 1e-12 ? Math.max(-1, Math.min(1, num / denom)) : 0;
    const hqi = Math.round(Math.max(0, pearsonR) * 1000);
    const tier: DscLibraryHit['tier'] =
      hqi >= 850 ? 'EXACT' : hqi >= 680 ? 'STRONG' : hqi >= 480 ? 'MODERATE' : 'WEAK';
    return {
      name: entry.name,
      kind: entry.kind,
      hqi,
      pearsonR: Number(pearsonR.toFixed(3)),
      tier,
      primaryTmC: entry.primaryTmC,
    };
  });

  return hits.sort((a, b) => b.hqi - a.hqi).slice(0, Math.max(1, topK));
}

/**
 * Signal pre-processing: linear baseline correction, 5-point Savitzky–Golay smoothing,
 * and optional 5-point 1st derivative (dHF/dT) for onset / Tg sharpening.
 */
export function preprocessDscCurve(
  points: DscPoint[],
  opts: DscPreprocessOptions
): DscPoint[] {
  const sorted = [...points]
    .filter((p) => Number.isFinite(p.tempC) && Number.isFinite(p.heatFlow))
    .sort((a, b) => a.tempC - b.tempC);
  if (sorted.length < 5) return sorted;

  let ys = sorted.map((p) => p.heatFlow);

  if (opts.baselineCorrection) {
    const n = ys.length;
    const y0 = ys[0];
    const y1 = ys[n - 1];
    ys = ys.map((y, i) => Number((y - (y0 + ((y1 - y0) * i) / (n - 1))).toFixed(4)));
  }

  if (opts.smooth) {
    const out = [...ys];
    for (let i = 2; i < ys.length - 2; i++) {
      out[i] = Number(((-3 * ys[i - 2] + 12 * ys[i - 1] + 17 * ys[i] + 12 * ys[i + 1] - 3 * ys[i + 2]) / 35).toFixed(4));
    }
    ys = out;
  }

  if (opts.firstDerivative) {
    const out = new Array<number>(ys.length).fill(0);
    for (let i = 2; i < ys.length - 2; i++) {
      const dT = Math.max(1e-3, (sorted[i + 2].tempC - sorted[i - 2].tempC) / 4);
      out[i] = Number(((-2 * ys[i - 2] - ys[i - 1] + ys[i + 1] + 2 * ys[i + 2]) / (10 * dT)).toFixed(4));
    }
    ys = out;
  }

  return sorted.map((p, i) => ({ tempC: p.tempC, heatFlow: ys[i] }));
}

/**
 * Interactive DSC difference thermogram (HF_mix - k * HF_component_unit).
 */
export function subtractDscComponent(
  pred: DscPredictiveResult,
  componentId: string,
  scaleFactor: number,
  convention: DscConvention,
  tStartC: number,
  tEndC: number,
  rawComponents?: DscMixtureComponent[]
): DscSubtractionResult | null {
  if (!pred.isMixture || pred.componentCurves.length < 2) return null;
  const target = pred.componentCurves.find((c) => c.id === componentId) || pred.componentCurves[1];
  const k = Number.isFinite(scaleFactor) ? Math.max(0, Math.min(2, scaleFactor)) : target.weightPct / 100;
  const rawComp = rawComponents?.find((c) => c.id === target.id);
  const compResolved = rawComp
    ? resolveSingleDscComponent(rawComp.sampleName, rawComp.canonicalSmiles, rawComp.mw)
    : resolveSingleDscComponent(target.sampleName, '', 240);
  const compUnit = buildDscCurve(compResolved.events, convention, tStartC, tEndC, 1);

  const len = Math.min(pred.curve.length, compUnit.length);
  const curve: DscPoint[] = [];
  for (let i = 0; i < len; i++) {
    curve.push({
      tempC: pred.curve[i].tempC,
      heatFlow: Number((pred.curve[i].heatFlow - k * compUnit[i].heatFlow).toFixed(3)),
    });
  }

  const residualEvents = detectDscEvents(curve, convention, 0.25).slice(0, 8);
  const summary =
    residualEvents.length > 0
      ? `Subtracted ${k.toFixed(2)}× ${target.sampleName}: ${residualEvents.length} residual thermal event(s) isolated (strongest at ${residualEvents.sort((a, b) => b.prominence - a.prominence)[0].peakC} °C).`
      : `Subtracted ${k.toFixed(2)}× ${target.sampleName}: no residual events above threshold.`;

  return {
    subtractedId: target.id,
    subtractedName: target.sampleName,
    scaleFactor: k,
    convention,
    curve,
    residualEvents: residualEvents.sort((a, b) => a.peakC - b.peakC),
    summary,
  };
}

export function parseDscCsvText(raw: string): { points: DscPoint[]; detectedConvention: DscConvention } {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const pts: DscPoint[] = [];
  for (const line of lines) {
    const clean = line.replace(/^\uFEFF/, '');
    const parts = /[,\t;]/.test(clean) ? clean.split(/[,\t;]/).map((c) => c.trim()) : clean.split(/\s+/);
    if (parts.length < 2) continue;
    const tempC = Number(parts[0]);
    const heatFlow = Number(parts[1]);
    if (Number.isFinite(tempC) && Number.isFinite(heatFlow) && tempC >= -100 && tempC <= 1200) {
      pts.push({ tempC, heatFlow });
    }
  }
  const minY = pts.length ? Math.min(...pts.map((p) => p.heatFlow)) : 0;
  const maxY = pts.length ? Math.max(...pts.map((p) => p.heatFlow)) : 0;
  const detectedConvention: DscConvention = Math.abs(minY) >= Math.abs(maxY) ? 'endo_down' : 'endo_up';
  return { points: pts.sort((a, b) => a.tempC - b.tempC), detectedConvention };
}

export function createInitialModule12Assessment(ledger?: ExperimentLedger): Module12Assessment {
  const sampleName = ledger?.molecule_name?.trim() || 'Curcumin';
  const smiles =
    ledger?.m2?.smiles?.trim() ||
    'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O';
  const mw = ledger?.m5?.mw && ledger.m5.mw > 0 ? ledger.m5.mw : 368.38;
  const demoEvents = REFERENCE_DSC[0].events.map((e) => ({
    ...e,
    peakC: e.peakC + (e.eventType === 'Tm' ? -1.5 : 2),
  }));

  return {
    version: 1,
    activeSection: 'predictive',
    predictive: {
      sampleName,
      canonicalSmiles: smiles,
      mw,
      molecularFormula: 'C21H20O6',
      inputMode: 'name',
      convention: 'endo_down',
      tStartC: 25,
      tEndC: 350,
      heatingRateCMin: 10,
      sampleMassMg: ledger?.m12?.sampleMassMg || 5,
    },
    csvFileName: 'Demo_Curcumin_DSC_10Cmin.csv',
    csvConvention: 'endo_down',
    csvPoints: buildDscCurve(demoEvents, 'endo_down', 25, 350, 1),
    minProminence: 0.35,
    preprocess: {
      baselineCorrection: false,
      smooth: false,
      firstDerivative: false,
    },
    imagePoints: [],
    updatedAt: new Date().toISOString(),
  };
}
