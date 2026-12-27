export interface SynthesisStep {
  stepNumber: number;
  reactionName: string;
  bondFormed: string;
  precursors: string;
  reagents: string;
  conditions: string;
  workup: string;
  selectivityNote: string;
  yieldRange: string;
}

export interface RetrosynthesisPlan {
  targetSmiles: string;
  stepCount: number;
  overallYieldEstimate: string;
  routeComplexity: 'Linear · Short (1–2 steps)' | 'Convergent · Moderate (3–4 steps)' | 'Multi-Step · Advanced (5+ steps)';
  detectedHandles: string[];
  steps: SynthesisStep[];
  cmcRisks: string[];
  parentAnalogDelta: string | null;
}

/**
 * Deterministic, rule-based retrosynthetic disconnection & forward chemistry
 * pathway planner. Every step is derived directly from SMILES functional-group
 * handles (transparently tagged RETROSYNTHESIS HEURISTIC · ESTIMATED).
 */
export function planRetrosynthesisRoute(
  smiles: string,
  targetName: string,
  parentInfo?: { molId: string; name: string; smiles: string } | null
): RetrosynthesisPlan {
  const s = smiles.trim();
  const isMixture = s.includes('.');
  const parts = isMixture ? s.split('.').filter(Boolean) : [s];
  const core = parts.sort((a, b) => b.length - a.length)[0] || s;
  const counterions = parts.length > 1 ? parts.slice(1) : [];

  const detectedHandles: string[] = [];
  const steps: SynthesisStep[] = [];
  const cmcRisks: string[] = [];

  // Helper to record step in forward order
  const pushStep = (step: Omit<SynthesisStep, 'stepNumber'>) => {
    steps.push({ ...step, stepNumber: steps.length + 1 });
  };

  // Detect chemical handles directly from SMILES
  const hasAromatic = /c1[a-z0-9()=#[\]]+1/.test(core);
  const hasBiaryl = /c[1-9]\([^)]*\)-?c[1-9]|c1ccc\(-?c2/.test(core);
  const hasAlkyne = /C#C|c.*C#C/.test(core);
  const hasNitro = /\[N\+\]\(=O\)\[O-\]|O=\[N\+\]\(\[O-\]\)/.test(core);
  const hasHalogen = /Cl|Br|I/.test(core);
  const hasAmide = /C\(=O\)N|NC\(=O\)/.test(core);
  const hasEster = /C\(=O\)O[A-Za-z]|OC\(=O\)/.test(core);
  const hasSulfonamide = /S\(=O\)\(=O\)N|NS\(=O\)\(=O\)/.test(core);
  const hasUrea = /NC\(=O\)N/.test(core);
  const hasCarbamate = /NC\(=O\)O[A-Za-z]|OC\(=O\)N/.test(core);
  const hasEther = /cO[A-Z]|COc|OCCO/.test(core);
  const hasAmine = /N1CCNCC1|N1CCCCC1|N\(C\)C|NC(?!\(=O\))|CN(?!\(=O\))/.test(core);
  const hasAcid = /C\(=O\)O(?!C|c|\w)|O=C\(O\)/.test(core);
  const hasBetaDiketone = /C\(=O\)CC\(=O\)/.test(core);
  const hasCoumarin = /O=c1ccc2ccccc2o1|o1c\(=O\)/.test(core);
  const hasIndole = /c1ccc2\[nH\]ccc2c1/.test(core);
  const hasPhenol = /Oc1|c\(O\)/.test(core);
  const hasFluorine = /F/.test(core);

  // Build parent-to-analog delta hint if forked
  let parentAnalogDelta: string | null = null;
  if (parentInfo && parentInfo.smiles && parentInfo.smiles !== s) {
    const addedLen = s.length - parentInfo.smiles.length;
    if (isMixture && !parentInfo.smiles.includes('.')) {
      parentAnalogDelta = `Direct late-stage salt / co-crystal screen from ${parentInfo.molId} (${parentInfo.name}): combine free base/acid with selected counterion(s) in stoichiometric ratio.`;
    } else if (addedLen > 0) {
      parentAnalogDelta = `Late-stage functionalization / diversification from ${parentInfo.molId} (${parentInfo.name}): install the new functional handle(s) directly onto the parent scaffold if chemoselectivity allows.`;
    } else {
      parentAnalogDelta = `Scaffold modification derived from ${parentInfo.molId} (${parentInfo.name}): compare protecting-group order and regioselectivity before scaling.`;
    }
  }

  // 1. Core aromatic / heterocyclic scaffold construction
  if (hasCoumarin) {
    detectedHandles.push('Coumarin Lactone Ring');
    pushStep({
      reactionName: 'Pechmann Condensation (Coumarin Core)',
      bondFormed: 'Pyran-2-one fused ring',
      precursors: 'Substituted phenol / resorcinol + β-keto ester',
      reagents: 'H₂SO₄ or Amberlyst-15 / ZnCl₂ catalyst',
      conditions: '0–25 °C → 60 °C, solvent-free or EtOH, 2–6 h',
      workup: 'Quench onto ice water, filter precipitate, recrystallize from EtOH/H₂O',
      selectivityNote: 'Monitor regioisomer ratio if meta-substituted phenol bears competing positions.',
      yieldRange: '68–84%',
    });
  } else if (hasIndole) {
    detectedHandles.push('Indole Heterocycle');
    pushStep({
      reactionName: 'Fischer Indole Synthesis',
      bondFormed: 'Pyrrole ring fused to benzene',
      precursors: 'Arylhydrazine + substituted ketone / aldehyde',
      reagents: 'AcOH or p-TsOH / ZnCl₂',
      conditions: 'Reflux in AcOH/EtOH, 3–8 h under N₂',
      workup: 'Neutralize, extract with EtOAc, flash chromatography (silica)',
      selectivityNote: 'Deoxygenate solvent to minimize indole oxidation; check C2/C3 regioselectivity.',
      yieldRange: '60–78%',
    });
  }

  if (hasBetaDiketone) {
    detectedHandles.push('β-Diketone / Enolic Core');
    pushStep({
      reactionName: 'Pabon / Claisen Condensation',
      bondFormed: 'Conjugated C–C β-diketone backbone',
      precursors: 'Substituted benzaldehyde + acetylacetone (B₂O₃ complex)',
      reagents: 'B₂O₃, tributyl borate (B(OBu)₃), n-butylamine',
      conditions: 'EtOAc, 60–80 °C, 4–12 h, inert atmosphere',
      workup: 'Hydrolyze boron complex with warm dil. HCl, extract EtOAc, recrystallize',
      selectivityNote: 'B₂O₃ masks the central methylene to force terminal condensation; protect free phenols if needed.',
      yieldRange: '55–72%',
    });
  }

  // 2. Carbon–carbon cross-couplings
  if (hasBiaryl) {
    detectedHandles.push('Biaryl C(sp²)–C(sp²) Bond');
    pushStep({
      reactionName: 'Suzuki–Miyaura Cross-Coupling',
      bondFormed: 'Aryl–Aryl C–C bond',
      precursors: 'Aryl halide (Br/Cl) + arylboronic acid / Bpin ester',
      reagents: 'Pd(dppf)Cl₂ or Pd(PPh₃)₄ (1–3 mol%), K₂CO₃',
      conditions: 'Dioxane/H₂O (4:1), 80–95 °C, N₂ sparged, 4–12 h',
      workup: 'Celite filtration, EtOAc extraction, SiO₂ column + Pd scavenger',
      selectivityNote: 'Avoid unmasked free carboxylic acids or competing iodides/bromides on the same ring.',
      yieldRange: '72–88%',
    });
    cmcRisks.push('Residual palladium control required per ICH Q3D (<10 ppm oral PDE) — plan SiliaMetS / charcoal scavenging.');
  }

  if (hasAlkyne) {
    detectedHandles.push('Terminal / Internal Alkyne');
    pushStep({
      reactionName: 'Sonogashira Cross-Coupling',
      bondFormed: 'C(sp²)–C(sp) alkyne bond',
      precursors: 'Aryl iodide/bromide + terminal alkyne (or TMS-acetylene)',
      reagents: 'PdCl₂(PPh₃)₂ (2 mol%), CuI (4 mol%), Et₃N',
      conditions: 'THF or DMF, rt–60 °C, strictly degassed under Ar, 4–10 h',
      workup: 'Filter salts, NH₄Cl wash, extract EtOAc, silica purification',
      selectivityNote: 'Strict O₂ exclusion suppresses Glaser homocoupling of terminal alkynes.',
      yieldRange: '70–85%',
    });
    cmcRisks.push('Degassing required for Sonogashira; screen thermal stability of alkynes (DSC) before scale-up.');
  }

  // 3. Nitro reduction if amine + nitro co-exist or nitro present
  if (hasNitro) {
    detectedHandles.push('Nitro (–NO₂) Handle');
    pushStep({
      reactionName: 'Controlled Nitration / Functional Handle Retention',
      bondFormed: 'C–N (aryl nitro) handle',
      precursors: 'Corresponding aromatic core or commercial nitro building block',
      reagents: 'Commercial nitro-aryl precursor recommended (avoids HNO₃/H₂SO₄ exotherm)',
      conditions: 'If reducing to amine: Fe/NH₄Cl (EtOH/H₂O, 70 °C) or H₂, Pd/C',
      workup: 'Filter over Celite, aqueous workup, isolate as crystalline solid',
      selectivityNote: 'Prefer buying pre-nitrated synthons to reduce process safety risk.',
      yieldRange: '78–92%',
    });
    cmcRisks.push('Nitroaromatics carry Ames/mutagenicity & thermal exotherm alerts — test DSC onset and ICH M7 limits.');
  }

  // 4. Ether / O-alkylation
  if (hasEther) {
    detectedHandles.push('Aryl / Alkyl Ether (–O–R)');
    pushStep({
      reactionName: 'Williamson Ether Synthesis (O-Alkylation)',
      bondFormed: 'C–O ether bond',
      precursors: 'Phenolic / hydroxyl precursor + alkyl halide (or mesylate)',
      reagents: 'K₂CO₃ or Cs₂CO₃, KI (cat.)',
      conditions: 'DMF or MeCN, 50–75 °C, 4–12 h',
      workup: 'Dilute with H₂O, extract EtOAc, brine wash, dry MgSO₄, concentrate',
      selectivityNote: hasAmine ? 'Protect secondary amines (Boc) to prevent competing N-alkylation.' : 'Stoichiometric base suppresses dialkylation.',
      yieldRange: '75–90%',
    });
  }

  // 5. Carbonyl linkers (Amide, Ester, Urea, Carbamate, Sulfonamide)
  if (hasAmide) {
    detectedHandles.push('Amide Bond (–CONH–)');
    pushStep({
      reactionName: 'Amide Coupling (EDC/HOBt or HATU)',
      bondFormed: 'C(=O)–N amide linkage',
      precursors: 'Carboxylic acid building block + primary/secondary amine',
      reagents: 'EDC·HCl + HOBt (or HATU), DIPEA (2.5 eq)',
      conditions: 'DMF or DCM, 0 °C → rt, 4–16 h',
      workup: 'Acidic wash (1 M HCl/citric acid), sat. NaHCO₃ wash, brine, silica/recrystallization',
      selectivityNote: hasPhenol ? 'Mild coupling minimizes O-acylation of phenols; monitor by LC-MS.' : 'Check α-chiral center epimerization if amino-acid derived.',
      yieldRange: '78–92%',
    });
  }

  if (hasEster) {
    detectedHandles.push('Ester Bond (–COO–)');
    pushStep({
      reactionName: 'Steglich / Fischer Esterification',
      bondFormed: 'C(=O)–O ester linkage',
      precursors: 'Carboxylic acid (or acid chloride) + alcohol / phenol',
      reagents: 'EDC·HCl, DMAP (10 mol%) — or SOCl₂/MeOH for simple alkyl esters',
      conditions: 'DCM, 0 °C → rt, 3–12 h under N₂',
      workup: 'Filter urea byproduct, wash with NaHCO₃/brine, flash column',
      selectivityNote: 'Monitor hydrolytic stability at acidic/basic pH during workup and formulation.',
      yieldRange: '74–89%',
    });
  }

  if (hasSulfonamide) {
    detectedHandles.push('Sulfonamide (–SO₂NH–)');
    pushStep({
      reactionName: 'Sulfonylation of Amine',
      bondFormed: 'S(=O)₂–N sulfonamide bond',
      precursors: 'Sulfonyl chloride + primary/secondary amine',
      reagents: 'Pyridine or Et₃N (1.5–2 eq), DMAP (cat.)',
      conditions: 'DCM or THF, 0 °C → rt, 2–8 h',
      workup: 'Quench ice/H₂O, wash dil. HCl & brine, dry and recrystallize',
      selectivityNote: 'Add sulfonyl chloride slowly at 0 °C to control mild exotherm.',
      yieldRange: '80–93%',
    });
  }

  if (hasUrea || hasCarbamate) {
    detectedHandles.push(hasUrea ? 'Urea Linker (–NHCONH–)' : 'Carbamate (–NHCOO–)');
    pushStep({
      reactionName: hasUrea ? 'Isocyanate–Amine Urea Formation' : 'Carbamate Formation (CDI / Chloroformate)',
      bondFormed: hasUrea ? 'N–C(=O)–N urea bond' : 'N–C(=O)–O carbamate bond',
      precursors: hasUrea ? 'Amine + isocyanate (or CDI-activated amine)' : 'Amine + alkyl chloroformate (or Boc₂O)',
      reagents: 'Et₃N or DIPEA, anhydrous THF/DCM',
      conditions: '0 °C → rt, 2–6 h, anhydrous conditions',
      workup: 'Concentrate, wash sat. NH₄Cl, triturate/recrystallize from heptane/EtOAc',
      selectivityNote: 'Strictly dry solvent prevents hydrolysis of isocyanate / chloroformate.',
      yieldRange: '82–94%',
    });
  }

  // 6. Amine installation
  if (hasAmine && !hasAmide && !hasSulfonamide && !hasUrea) {
    detectedHandles.push('Amine / Heterocyclic N');
    pushStep({
      reactionName: 'Reductive Amination (or Nucleophilic Substitution)',
      bondFormed: 'C–N amine bond',
      precursors: 'Aldehyde/ketone + secondary/primary amine',
      reagents: 'NaBH(OAc)₃, AcOH (cat.)',
      conditions: 'DCE or THF, rt, 6–18 h',
      workup: 'Quench sat. NaHCO₃, extract DCM, acid–base purification',
      selectivityNote: 'Switch to Buchwald–Hartwig (Pd/BINAP) if attaching directly to an aryl halide.',
      yieldRange: '68–86%',
    });
  }

  // 7. Carboxylic acid unmasking
  if (hasAcid && !hasAmide && !hasEster) {
    detectedHandles.push('Carboxylic Acid (–COOH)');
    pushStep({
      reactionName: 'Ester Saponification (Final Acid Unmasking)',
      bondFormed: 'Free carboxylic acid',
      precursors: 'Corresponding methyl/ethyl ester precursor',
      reagents: 'LiOH·H₂O or NaOH (2 eq)',
      conditions: 'THF/MeOH/H₂O (2:1:1), rt–50 °C, 2–6 h',
      workup: 'Acidify to pH 2–3 with 1 M HCl, filter precipitated acid or extract EtOAc',
      selectivityNote: 'Control temperature to avoid decarboxylation or ester-amide side hydrolysis.',
      yieldRange: '85–95%',
    });
  }

  // 8. Halogenation / Fluorination procurement note
  if (hasHalogen) {
    detectedHandles.push('Halogen (Cl / Br / I)');
    cmcRisks.push('Halogenated aromatic building blocks are typically sourced commercially to avoid regioisomeric late-stage halogenation.');
  }
  if (hasFluorine) {
    detectedHandles.push('Fluorine / CF₃ Bioisostere');
    cmcRisks.push('Source fluorinated / –CF₃ synthons pre-installed; late-stage fluorination (Selectfluor/DAST) requires specialist safety controls.');
  }

  // Fallback if simple molecule with no classic disconnection
  if (steps.length === 0) {
    detectedHandles.push(hasAromatic ? 'Simple Aromatic Core' : 'Aliphatic Building Block');
    pushStep({
      reactionName: 'Direct Procurement / Standard Functionalization',
      bondFormed: 'Scaffold / functional group adjustment',
      precursors: `${targetName || 'Target compound'} commercial building block`,
      reagents: 'Single-step substitution / protection-deprotection as needed',
      conditions: 'Standard organic lab conditions (rt–60 °C)',
      workup: 'Aqueous workup, drying (Na₂SO₄), distillation or flash chromatography',
      selectivityNote: 'Confirm purity ≥98% by HPLC/¹H-NMR before preformulation studies.',
      yieldRange: '80–95%',
    });
  }

  // 9. Final Salt / Co-crystal step if mixture detected
  if (isMixture) {
    detectedHandles.push('Multi-Component Salt / Co-crystal');
    pushStep({
      reactionName: 'Acid–Base Salt Crystallization / Co-crystal Screening',
      bondFormed: 'Ionic / H-bonded supramolecular pair',
      precursors: `Parent API + counterion/co-former (${counterions.join(', ')})`,
      reagents: 'Stoichiometric 1:1 (or 2:1) counterion in EtOH / MeOH / acetone / IPA',
      conditions: 'Slurry or cooling crystallization (50 °C → 5 °C, 6–24 h)',
      workup: 'Vacuum filtration, cold solvent wash, vacuum dry (40 °C)',
      selectivityNote: 'Verify salt stoichiometry & absence of disproportionation via DSC, PXRD, and ¹H-NMR.',
      yieldRange: '82–95%',
    });
    cmcRisks.push('Polymorph & hydrate screening required (DSC/PXRD/DVS) after salt or co-crystal formation.');
  }

  // General CMC check
  cmcRisks.push('Confirm identity by LC-MS + ¹H/¹³C NMR and residual solvents per ICH Q3C before animal/dissolution studies.');

  // Estimate overall yield band
  let lowPct = 1;
  let highPct = 1;
  for (const st of steps) {
    const m = st.yieldRange.match(/(\d+)\D+(\d+)/);
    if (m) {
      lowPct *= Number(m[1]) / 100;
      highPct *= Number(m[2]) / 100;
    } else {
      lowPct *= 0.75;
      highPct *= 0.9;
    }
  }
  const overallYieldEstimate = `${Math.max(5, Math.round(lowPct * 100))}–${Math.max(15, Math.round(highPct * 100))}%`;
  const routeComplexity: RetrosynthesisPlan['routeComplexity'] =
    steps.length <= 2
      ? 'Linear · Short (1–2 steps)'
      : steps.length <= 4
        ? 'Convergent · Moderate (3–4 steps)'
        : 'Multi-Step · Advanced (5+ steps)';

  return {
    targetSmiles: s,
    stepCount: steps.length,
    overallYieldEstimate,
    routeComplexity,
    detectedHandles,
    steps,
    cmcRisks,
    parentAnalogDelta,
  };
}
