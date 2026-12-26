import type { MoleculeProps } from '../types/experiment';

export interface IonizableSite {
  group: string;
  kind: 'acid' | 'base';
  pka: number;
  note: string;
}

export interface PhPoint {
  ph: number;
  neutralPct: number;
  ionizedPct: number;
  logD: number;
  solubilityRatio: number; // S(pH) / S0
}

export interface PkaAndQsarReport {
  sites: IonizableSite[];
  dominantType: 'Neutral' | 'Weak Acid' | 'Weak Base' | 'Zwitterionic / Amphoteric';
  primaryAcidPka: number | null;
  primaryBasePka: number | null;
  curve: PhPoint[];
  highlights: {
    ph12: PhPoint; // gastric
    ph55: PhPoint; // duodenal / fasted
    ph68: PhPoint; // intestinal
    ph74: PhPoint; // physiological
  };
  qsar: {
    qedScore: number;       // 0.00 - 1.00 (Bickerton-inspired desirability)
    cnsMpo: number;         // 0.0 - 6.0 (Pfizer Wager-inspired score)
    esolMgMl: number;       // estimated intrinsic aqueous solubility mg/mL
    boiledEggZone: 'BBB (White + Yolk)' | 'HIA (White)' | 'Poor Absorption (Out)';
  };
}

/**
 * Rule-based detection of major ionizable groups from SMILES.
 * Transparently flagged ESTIMATED (Henderson-Hasselbalch model).
 */
export function detectIonizableSites(smiles: string): IonizableSite[] {
  const s = smiles.trim();
  const sites: IonizableSite[] = [];
  if (!s) return sites;

  // Acids
  if (/C\(=O\)O(?!C|c|\w)|O=C\(O\)|\[O-\]C=O/i.test(s)) {
    sites.push({ group: 'Carboxylic acid (–COOH)', kind: 'acid', pka: 4.2, note: 'Ionizes above pH 4.2; good salt-forming handle with Na+/K+/Lys/Tris.' });
  }
  if (/S\(=O\)\(=O\)N|NS\(=O\)\(=O\)/i.test(s)) {
    sites.push({ group: 'Sulfonamide (–SO₂NH–)', kind: 'acid', pka: 6.5, note: 'Weakly acidic N–H; favors alkaline pH dissolution.' });
  }
  if (/c1[^\s]*c\(O\)|Oc1ccccc1|c1cc\(O\)/i.test(s)) {
    sites.push({ group: 'Phenolic –OH', kind: 'acid', pka: 9.8, note: 'Mostly neutral across GI pH (1.2–7.4); deprotonates in strong base.' });
  }
  if (/C\(=O\)CC\(=O\)/i.test(s)) {
    sites.push({ group: 'β-Diketone / Enolic –OH', kind: 'acid', pka: 8.1, note: 'Tautomeric keto-enol proton (e.g., curcuminoids); pH-sensitive color & stability.' });
  }
  if (/P\(=O\)\(O\)/i.test(s)) {
    sites.push({ group: 'Phosphonic acid (–PO₃H₂)', kind: 'acid', pka: 2.3, note: 'Strongly acidic; ionized across entire physiological GI range.' });
  }

  // Bases
  if (/N1CCNCC1|N1CCCCC1|N\(C\)C|NC(?!\(=O\))|CN(?!\(=O\))/.test(s) && !/\[N\+\]/.test(s)) {
    sites.push({ group: 'Aliphatic amine (–NR₂ / –NHR)', kind: 'base', pka: 9.4, note: 'Protonated in stomach/intestine; ideal for HCl, Mesylate, Tartrate, or Fumarate salts.' });
  }
  if (/c1[a-z]*n[a-z]*1/i.test(s) && !/c1c\[nH\]cn1/i.test(s)) {
    sites.push({ group: 'Pyridine / aromatic N', kind: 'base', pka: 5.2, note: 'Weak base; higher solubility in acidic gastric fluid (pH 1.2) than intestinal fluid (pH 6.8).' });
  }
  if (/c1c\[nH\]cn1|n1ccnc1/i.test(s)) {
    sites.push({ group: 'Imidazole ring N', kind: 'base', pka: 6.9, note: 'Near-neutral pKa; dynamically shifts charge between pH 5.5 and 7.4.' });
  }
  if (/Nc1ccccc1|c1ccc\(N\)/i.test(s)) {
    sites.push({ group: 'Aniline (aryl –NH₂)', kind: 'base', pka: 4.6, note: 'Weakly basic aromatic amine; monitor oxidation & salt disproportionation.' });
  }

  return sites;
}

function desirability(val: number, low: number, high: number, idealLow: number, idealHigh: number): number {
  if (val >= idealLow && val <= idealHigh) return 1;
  if (val < low || val > high) return 0;
  if (val < idealLow) return (val - low) / (idealLow - low);
  return (high - val) / (high - idealHigh);
}

/**
 * Computes deterministic Henderson-Hasselbalch ionization curves, LogD(pH),
 * S(pH)/S0 solubility shift, and quantitative QSAR triage metrics.
 */
export function computePkaAndQsar(
  smiles: string,
  props: MoleculeProps,
  esolLogS: number
): PkaAndQsarReport {
  const sites = detectIonizableSites(smiles);
  const acids = sites.filter((x) => x.kind === 'acid').sort((a, b) => a.pka - b.pka);
  const bases = sites.filter((x) => x.kind === 'base').sort((a, b) => b.pka - a.pka);

  const primaryAcidPka = acids.length ? acids[0].pka : null;
  const primaryBasePka = bases.length ? bases[0].pka : null;

  const dominantType: PkaAndQsarReport['dominantType'] =
    primaryAcidPka !== null && primaryBasePka !== null
      ? 'Zwitterionic / Amphoteric'
      : primaryAcidPka !== null
        ? 'Weak Acid'
        : primaryBasePka !== null
          ? 'Weak Base'
          : 'Neutral';

  const calcPoint = (ph: number): PhPoint => {
    // Fraction neutral contribution from strongest acid and strongest base
    let ionFactor = 1;
    if (primaryAcidPka !== null) {
      ionFactor += Math.pow(10, ph - primaryAcidPka);
    }
    if (primaryBasePka !== null) {
      ionFactor += Math.pow(10, primaryBasePka - ph);
    }
    const neutralFrac = Math.min(1, Math.max(0, 1 / ionFactor));
    const neutralPct = Number((neutralFrac * 100).toFixed(1));
    const ionizedPct = Number(((1 - neutralFrac) * 100).toFixed(1));
    const cappedRatio = Math.min(1000, ionFactor);
    const logD = Number((props.clogp - Math.log10(Math.max(1, ionFactor))).toFixed(2));
    return {
      ph,
      neutralPct,
      ionizedPct,
      logD,
      solubilityRatio: Number(cappedRatio.toFixed(1)),
    };
  };

  const curve: PhPoint[] = [];
  for (let ph = 1; ph <= 12; ph += 0.5) {
    curve.push(calcPoint(ph));
  }

  // Bickerton-inspired QED desirability (0..1)
  const dMw = desirability(props.mw, 120, 650, 220, 420);
  const dLogP = desirability(props.clogp, -1.5, 6.0, 0.5, 3.8);
  const dTpsa = desirability(props.tpsa, 5, 165, 35, 100);
  const dHbd = desirability(props.hbd, 0, 6, 0, 2);
  const dHba = desirability(props.hba, 0, 12, 2, 7);
  const dRot = desirability(props.rotatable_bonds, 0, 12, 1, 6);
  const qedScore = Number(
    Math.pow(
      Math.max(1e-6, (dMw + 0.05) * (dLogP + 0.05) * (dTpsa + 0.05) * (dHbd + 0.05) * (dHba + 0.05) * (dRot + 0.05)),
      1 / 6
    ).toFixed(2)
  );

  // Pfizer Wager-inspired CNS MPO (0..6)
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const mpoLogP = props.clogp <= 3 ? 1 : clamp01(1 - (props.clogp - 3) / 2);
  const mpoLogD = calcPoint(7.4).logD <= 2 ? 1 : clamp01(1 - (calcPoint(7.4).logD - 2) / 2);
  const mpoMw = props.mw <= 360 ? 1 : clamp01(1 - (props.mw - 360) / 140);
  const mpoTpsa = props.tpsa >= 40 && props.tpsa <= 90 ? 1 : props.tpsa < 40 ? clamp01((props.tpsa - 20) / 20) : clamp01(1 - (props.tpsa - 90) / 30);
  const mpoHbd = props.hbd <= 0 ? 1 : props.hbd <= 1 ? 0.75 : props.hbd <= 2 ? 0.5 : props.hbd <= 3 ? 0.25 : 0;
  const mpoPka = primaryBasePka === null ? 1 : primaryBasePka <= 8 ? 1 : clamp01(1 - (primaryBasePka - 8) / 2);
  const cnsMpo = Number((mpoLogP + mpoLogD + mpoMw + mpoTpsa + mpoHbd + mpoPka).toFixed(1));

  // ESOL mg/mL
  const molL = Math.pow(10, esolLogS);
  const esolMgMl = Number((molL * Math.max(1, props.mw)).toPrecision(3));

  // BOILED-Egg region (WLOGP/cLogP vs TPSA)
  const boiledEggZone: PkaAndQsarReport['qsar']['boiledEggZone'] =
    props.tpsa <= 79 && props.clogp >= -0.4 && props.clogp <= 6.0
      ? 'BBB (White + Yolk)'
      : props.tpsa <= 131.6 && props.clogp >= -2.3 && props.clogp <= 6.8
        ? 'HIA (White)'
        : 'Poor Absorption (Out)';

  return {
    sites,
    dominantType,
    primaryAcidPka,
    primaryBasePka,
    curve,
    highlights: {
      ph12: calcPoint(1.2),
      ph55: calcPoint(5.5),
      ph68: calcPoint(6.8),
      ph74: calcPoint(7.4),
    },
    qsar: {
      qedScore: Math.min(1, qedScore),
      cnsMpo,
      esolMgMl,
      boiledEggZone,
    },
  };
}
