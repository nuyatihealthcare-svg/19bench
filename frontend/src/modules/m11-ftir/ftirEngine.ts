import type { ExperimentLedger } from '../../types/experiment';
import type {
  FtirBandPrediction,
  FtirDetectedPeak,
  FtirMatchResult,
  FtirPoint,
  FtirPredictiveInput,
  FtirPredictiveResult,
  FtirYMode,
  Module11Assessment,
} from '../../types/module11';

interface RefFtirEntry {
  key: string;
  label: string;
  matches: string[];
  bands: FtirBandPrediction[];
}

export const IR_CORRELATION_TABLE: Array<{
  minWn: number;
  maxWn: number;
  group: string;
  vibration: string;
  intensity: 'vs' | 's' | 'm' | 'w' | 'br';
  behavior: string;
  color: string;
}> = [
  { minWn: 3550, maxWn: 3200, group: 'O–H (H-bonded)', vibration: 'O–H stretch', intensity: 'br', behavior: 'Broad strong band caused by intermolecular/intramolecular hydrogen bonding of phenolic or alcoholic hydroxyls.', color: '#0284c7' },
  { minWn: 3450, maxWn: 3250, group: 'N–H (amine/amide)', vibration: 'N–H stretch', intensity: 'm', behavior: 'Sharper than O–H; primary amines show two bands (asym/sym), secondary amines and amides show one.', color: '#7c3aed' },
  { minWn: 3150, maxWn: 3000, group: 'Aromatic/Alkene =C–H', vibration: 'sp² C–H stretch', intensity: 'w', behavior: 'Medium-to-weak sharp band just above 3000 cm⁻¹ diagnostic of benzene rings or alkene protons.', color: '#0d9488' },
  { minWn: 2990, maxWn: 2820, group: 'Aliphatic C–H', vibration: 'sp³ C–H stretch', intensity: 'm', behavior: 'Symmetric and asymmetric stretching of –CH₃ and –CH₂– aliphatic or methoxy carbons.', color: '#475569' },
  { minWn: 2260, maxWn: 2210, group: 'Nitrile –C≡N', vibration: 'C≡N triple-bond stretch', intensity: 'm', behavior: 'Sharp medium band in a quiet spectral window; conjugated nitriles shift slightly lower.', color: '#9333ea' },
  { minWn: 1765, maxWn: 1720, group: 'Ester C=O', vibration: 'Ester carbonyl stretch', intensity: 'vs', behavior: 'Very strong sharp dipole-moment band indicative of ester or lactone carbonyl groups.', color: '#e11d48' },
  { minWn: 1725, maxWn: 1695, group: 'Acid / Ketone C=O', vibration: 'C=O stretch', intensity: 'vs', behavior: 'Strong carbonyl band; H-bonding or conjugation lowers frequency toward 1680–1695 cm⁻¹.', color: '#dc2626' },
  { minWn: 1685, maxWn: 1620, group: 'Amide I / Enone C=O', vibration: 'C=O stretch (conjugated)', intensity: 's', behavior: 'Lowered carbonyl frequency from resonance with adjacent C=C or amide nitrogen lone pair.', color: '#ea580c' },
  { minWn: 1615, maxWn: 1450, group: 'Aromatic C=C', vibration: 'Ring skeletal stretch', intensity: 'm', behavior: 'Characteristic aromatic ring quadrant/semicircle breathing vibrations (often pair at ~1600 & ~1510 cm⁻¹).', color: '#16a34a' },
  { minWn: 1560, maxWn: 1490, group: 'Nitro –NO₂ (asym)', vibration: 'Asymmetric N–O stretch', intensity: 'vs', behavior: 'Very strong asymmetric nitro band paired with a symmetric stretch near 1345 cm⁻¹.', color: '#b91c1c' },
  { minWn: 1465, maxWn: 1350, group: 'C–H bend (–CH₃/–CH₂–)', vibration: 'Scissoring / umbrella bend', intensity: 'm', behavior: 'Deformation modes of alkyl methyl and methylene groups.', color: '#64748b' },
  { minWn: 1370, maxWn: 1300, group: 'S=O / –NO₂ (sym)', vibration: 'Symmetric stretch', intensity: 's', behavior: 'Strong symmetric stretch of nitro, sulfone, or sulfonamide groups.', color: '#d97706' },
  { minWn: 1290, maxWn: 1020, group: 'C–O / C–O–C', vibration: 'C–O stretch', intensity: 's', behavior: 'Strong ether, phenol, alcohol, or ester C–O stretching vibrations in the fingerprint region.', color: '#2563eb' },
  { minWn: 990, maxWn: 940, group: 'trans-C=C–H bend', vibration: 'Out-of-plane =CH wag', intensity: 'm', behavior: 'Sharp diagnostic peak around 965 cm⁻¹ confirming trans-disubstituted alkene geometry.', color: '#059669' },
  { minWn: 860, maxWn: 680, group: 'Aromatic C–H oop', vibration: 'Out-of-plane ring bend', intensity: 's', behavior: 'Substitution-pattern fingerprint (para ~820–840, ortho ~750, mono ~750 & 700 cm⁻¹).', color: '#0f766e' },
  { minWn: 790, maxWn: 540, group: 'C–Cl / C–Br halogen', vibration: 'C–X stretch', intensity: 'm', behavior: 'Heavy-atom carbon-halogen stretch in the low-wavenumber fingerprint region.', color: '#6d28d9' },
];

const REFERENCE_FTIR: RefFtirEntry[] = [
  {
    key: 'curcumin',
    label: 'Curcumin',
    matches: ['curcumin', 'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O'],
    bands: [
      { id: 'B1', wavenumber: 3508, rangeLabel: '3550–3450', group: 'Phenolic O–H', vibrationType: 'O–H stretch (sharp/H-bonded)', intensity: 's', depthPct: 48, widthCm: 95, behavior: 'Characteristic sharp phenolic –OH stretch of curcumin aryl rings.', color: '#0284c7' },
      { id: 'B2', wavenumber: 2945, rangeLabel: '2980–2840', group: 'Methoxy C–H', vibrationType: 'sp³ C–H stretch', intensity: 'w', depthPct: 18, widthCm: 42, behavior: 'Asymmetric/symmetric stretching of –OCH₃ methyl protons.', color: '#475569' },
      { id: 'B3', wavenumber: 1627, rangeLabel: '1640–1615', group: 'Enone C=O / C=C', vibrationType: 'Conjugated C=O + C=C stretch', intensity: 'vs', depthPct: 68, widthCm: 28, behavior: 'Strongly lowered keto-enol carbonyl stretch conjugated with both aromatic rings.', color: '#ea580c' },
      { id: 'B4', wavenumber: 1602, rangeLabel: '1610–1590', group: 'Aromatic C=C', vibrationType: 'Benzene ring stretch', intensity: 's', depthPct: 54, widthCm: 24, behavior: 'Symmetric stretching of the trisubstituted phenyl rings.', color: '#16a34a' },
      { id: 'B5', wavenumber: 1509, rangeLabel: '1525–1495', group: 'Aromatic C=C / C=O', vibrationType: 'Mixed C=O & ring vibration', intensity: 'vs', depthPct: 72, widthCm: 26, behavior: 'Dominant hallmark band of curcumin combining C=O, C–C, and ring bending.', color: '#16a34a' },
      { id: 'B6', wavenumber: 1428, rangeLabel: '1445–1415', group: 'Olefinic C–H bend', vibrationType: 'In-plane =C–H / –OH bend', intensity: 'm', depthPct: 42, widthCm: 24, behavior: 'In-plane bending of olefinic/aromatic C–H coupled with phenolic O–H.', color: '#64748b' },
      { id: 'B7', wavenumber: 1281, rangeLabel: '1295–1265', group: 'Enol / Aryl C–O', vibrationType: 'C–O stretch', intensity: 'vs', depthPct: 66, widthCm: 28, behavior: 'Very strong phenolic/enolic C–O stretching vibration.', color: '#2563eb' },
      { id: 'B8', wavenumber: 1154, rangeLabel: '1170–1140', group: 'C–O–C (methoxy)', vibrationType: 'C–O–C ether stretch', intensity: 's', depthPct: 50, widthCm: 24, behavior: 'Aryl-methoxy ether C–O–C stretch.', color: '#2563eb' },
      { id: 'B9', wavenumber: 1026, rangeLabel: '1040–1015', group: 'C–O–C (sym)', vibrationType: 'Symmetric C–O–C stretch', intensity: 'm', depthPct: 44, widthCm: 22, behavior: 'Symmetric stretching of the methoxy C–O bond.', color: '#2563eb' },
      { id: 'B10', wavenumber: 963, rangeLabel: '975–950', group: 'trans-C=C–H wag', vibrationType: 'Out-of-plane =CH bend', intensity: 'm', depthPct: 40, widthCm: 20, behavior: 'Diagnostic peak confirming trans-alkene geometry of the diarylheptanoid linker.', color: '#059669' },
      { id: 'B11', wavenumber: 814, rangeLabel: '830–795', group: 'Aromatic C–H oop', vibrationType: 'Out-of-plane ring bend', intensity: 'm', depthPct: 36, widthCm: 22, behavior: 'Adjacent aromatic C–H out-of-plane wag of 1,2,4-trisubstituted rings.', color: '#0f766e' },
    ],
  },
  {
    key: 'aspirin',
    label: 'Aspirin (Acetylsalicylic Acid)',
    matches: ['aspirin', 'CC(=O)Oc1ccccc1C(=O)O'],
    bands: [
      { id: 'B1', wavenumber: 3005, rangeLabel: '3200–2500', group: 'Carboxylic O–H', vibrationType: 'O–H stretch (dimer H-bond)', intensity: 'br', depthPct: 42, widthCm: 220, behavior: 'Very broad carboxylic acid dimer O–H band overlapping C–H region.', color: '#0284c7' },
      { id: 'B2', wavenumber: 1753, rangeLabel: '1765–1740', group: 'Ester C=O', vibrationType: 'Acetyl ester C=O stretch', intensity: 'vs', depthPct: 74, widthCm: 24, behavior: 'Very strong sharp band from the phenolic acetate ester carbonyl.', color: '#e11d48' },
      { id: 'B3', wavenumber: 1689, rangeLabel: '1705–1675', group: 'Carboxylic C=O', vibrationType: 'Acid C=O stretch (conjugated)', intensity: 'vs', depthPct: 72, widthCm: 26, behavior: 'Strong band lowered by conjugation with the benzene ring and H-bonding.', color: '#dc2626' },
      { id: 'B4', wavenumber: 1605, rangeLabel: '1615–1595', group: 'Aromatic C=C', vibrationType: 'Ring skeletal stretch', intensity: 'm', depthPct: 46, widthCm: 22, behavior: 'Characteristic ortho-disubstituted benzene ring stretching mode.', color: '#16a34a' },
      { id: 'B5', wavenumber: 1458, rangeLabel: '1470–1445', group: 'CH₃ / Ring bend', vibrationType: 'C–H bend & ring mode', intensity: 'm', depthPct: 38, widthCm: 22, behavior: 'Methyl deformation coupled with aromatic C=C stretching.', color: '#64748b' },
      { id: 'B6', wavenumber: 1305, rangeLabel: '1320–1290', group: 'Acid C–O', vibrationType: 'Carboxylic C–O stretch', intensity: 's', depthPct: 58, widthCm: 24, behavior: 'Strong C–O stretching mode of the salicylic acid moiety.', color: '#2563eb' },
      { id: 'B7', wavenumber: 1189, rangeLabel: '1205–1175', group: 'Ester C–O', vibrationType: 'Acetate C–O–C stretch', intensity: 'vs', depthPct: 70, widthCm: 26, behavior: 'Diagnostic ester C–O stretching vibration (absent in free salicylic acid).', color: '#2563eb' },
      { id: 'B8', wavenumber: 917, rangeLabel: '930–900', group: 'O–H oop bend', vibrationType: 'Acid O–H out-of-plane bend', intensity: 'm', depthPct: 42, widthCm: 24, behavior: 'Carboxylic acid dimer O–H out-of-plane bending.', color: '#0284c7' },
      { id: 'B9', wavenumber: 754, rangeLabel: '770–740', group: 'ortho-Ar C–H oop', vibrationType: 'Out-of-plane ring bend', intensity: 's', depthPct: 54, widthCm: 20, behavior: 'Classic strong band confirming 1,2-disubstituted (ortho) benzene ring.', color: '#0f766e' },
    ],
  },
  {
    key: 'paracetamol',
    label: 'Paracetamol / Acetaminophen',
    matches: ['paracetamol', 'acetaminophen', 'CC(=O)Nc1ccc(O)cc1'],
    bands: [
      { id: 'B1', wavenumber: 3325, rangeLabel: '3350–3300', group: 'Amide N–H', vibrationType: 'Secondary amide N–H stretch', intensity: 's', depthPct: 58, widthCm: 36, behavior: 'Sharp strong band from the acetamide –NH– proton.', color: '#7c3aed' },
      { id: 'B2', wavenumber: 3161, rangeLabel: '3220–3100', group: 'Phenolic O–H', vibrationType: 'O–H stretch (H-bonded)', intensity: 'br', depthPct: 46, widthCm: 95, behavior: 'Broad intermolecular H-bonded phenolic –OH stretch.', color: '#0284c7' },
      { id: 'B3', wavenumber: 1655, rangeLabel: '1670–1640', group: 'Amide I C=O', vibrationType: 'Amide C=O stretch', intensity: 'vs', depthPct: 74, widthCm: 24, behavior: 'Very strong diagnostic Amide I carbonyl stretch.', color: '#ea580c' },
      { id: 'B4', wavenumber: 1564, rangeLabel: '1580–1550', group: 'Amide II (N–H)', vibrationType: 'N–H bend + C–N stretch', intensity: 's', depthPct: 62, widthCm: 24, behavior: 'Strong Amide II band characteristic of secondary amides.', color: '#7c3aed' },
      { id: 'B5', wavenumber: 1506, rangeLabel: '1520–1495', group: 'Aromatic C=C', vibrationType: 'Ring skeletal stretch', intensity: 's', depthPct: 60, widthCm: 22, behavior: 'para-Disubstituted benzene ring stretch.', color: '#16a34a' },
      { id: 'B6', wavenumber: 1260, rangeLabel: '1275–1245', group: 'Phenolic C–O', vibrationType: 'Ar–O stretch', intensity: 's', depthPct: 64, widthCm: 24, behavior: 'Strong phenolic C–O stretch.', color: '#2563eb' },
      { id: 'B7', wavenumber: 1226, rangeLabel: '1240–1210', group: 'Amide C–N', vibrationType: 'C–N stretch', intensity: 's', depthPct: 54, widthCm: 22, behavior: 'Aryl-amide C–N stretching band.', color: '#2563eb' },
      { id: 'B8', wavenumber: 837, rangeLabel: '855–820', group: 'para-Ar C–H oop', vibrationType: 'Out-of-plane ring bend', intensity: 's', depthPct: 56, widthCm: 20, behavior: 'Diagnostic strong band of 1,4-disubstituted (para) benzene.', color: '#0f766e' },
    ],
  },
];

function predictBandsFromSmiles(smiles: string): FtirBandPrediction[] {
  const s = smiles.trim();
  const bands: FtirBandPrediction[] = [];
  let idx = 1;
  const add = (
    wavenumber: number,
    rangeLabel: string,
    group: string,
    vibrationType: string,
    intensity: FtirBandPrediction['intensity'],
    depthPct: number,
    widthCm: number,
    behavior: string,
    color: string
  ) => {
    bands.push({ id: `B${idx++}`, wavenumber, rangeLabel, group, vibrationType, intensity, depthPct, widthCm, behavior, color });
  };

  const hasCooh = /C\(=O\)O(?!\w)/.test(s) || /C\(=O\)\[O-\]/.test(s);
  const hasOh = /O(?!\=)/.test(s) && !hasCooh && (/O\)|\(O\)|^O|O$/.test(s) || /c\d*O/.test(s));
  const hasNh = /N(?!\(=O\)|\[O-\])/.test(s);
  const hasArom = (s.match(/[cnos]/g) || []).length >= 5;
  const hasAliph = /C/.test(s);
  const hasNitrile = /C#N/.test(s);
  const hasEster = /C\(=O\)OC|OC\(=O\)/.test(s);
  const hasAmide = /C\(=O\)N|NC\(=O\)/.test(s);
  const hasKetone = /C\(=O\)C/.test(s) && !hasCooh && !hasEster && !hasAmide;
  const hasNitro = /\[N\+\]\(=O\)\[O-\]|N\(=O\)=O/.test(s);
  const hasEther = /COC|cOC|OCc/.test(s);
  const hasAlkene = /C=C|\/C=C\//.test(s);
  const hasCl = /Cl/.test(s);
  const hasBr = /Br/.test(s);
  const hasSulfonyl = /S\(=O\)\(=O\)/.test(s);

  if (hasOh) add(3390, '3550–3200', 'O–H (hydroxyl)', 'O–H stretch (H-bonded)', 'br', 52, 110, 'Broad O–H stretching absorption driven by hydrogen bonding.', '#0284c7');
  if (hasCooh) add(3020, '3250–2550', 'Carboxylic O–H', 'O–H dimer stretch', 'br', 44, 210, 'Broad carboxylic acid dimer O–H stretch overlapping C–H.', '#0284c7');
  if (hasNh) add(3310, '3420–3240', 'N–H (amine/amide)', 'N–H stretch', 'm', 42, 42, 'Medium-to-strong N–H stretching mode of amine or amide group.', '#7c3aed');
  if (hasArom) add(3055, '3100–3000', 'Aromatic =C–H', 'sp² C–H stretch', 'w', 20, 26, 'Weak sharp band above 3000 cm⁻¹ diagnostic of aromatic C–H.', '#0d9488');
  if (hasAliph) add(2930, '2980–2840', 'Aliphatic C–H', 'sp³ C–H stretch', 'm', 34, 48, 'Alkyl –CH₃ / –CH₂– symmetric and asymmetric stretches.', '#475569');
  if (hasNitrile) add(2238, '2260–2210', 'Nitrile –C≡N', 'C≡N stretch', 'm', 44, 18, 'Sharp diagnostic triple-bond stretch in silent IR region.', '#9333ea');
  if (hasEster) add(1740, '1760–1720', 'Ester C=O', 'Ester C=O stretch', 'vs', 70, 26, 'Very strong dipole carbonyl band indicative of ester linkage.', '#e11d48');
  if (hasCooh) add(1705, '1725–1685', 'Carboxylic C=O', 'Acid C=O stretch', 'vs', 68, 28, 'Very strong carboxylic acid carbonyl stretching band.', '#dc2626');
  if (hasKetone) add(1685, '1715–1660', 'Ketone C=O', 'Ketone C=O stretch', 'vs', 68, 26, 'Strong ketone carbonyl stretch (lowered if conjugated).', '#dc2626');
  if (hasAmide) {
    add(1652, '1680–1630', 'Amide I C=O', 'Amide C=O stretch', 'vs', 70, 26, 'Strong Amide I band from amide carbonyl stretching.', '#ea580c');
    add(1550, '1575–1525', 'Amide II (N–H)', 'N–H bend + C–N stretch', 's', 52, 24, 'Amide II coupling band confirming secondary amide.', '#7c3aed');
  }
  if (hasArom) {
    add(1600, '1615–1585', 'Aromatic C=C', 'Ring skeletal stretch', 'm', 48, 24, 'Primary aromatic ring C=C breathing vibration.', '#16a34a');
    add(1505, '1520–1485', 'Aromatic C=C', 'Ring skeletal stretch', 's', 56, 24, 'Secondary aromatic ring stretch confirming benzenoid core.', '#16a34a');
  }
  if (hasNitro) {
    add(1528, '1555–1500', 'Nitro –NO₂ (asym)', 'Asymmetric N–O stretch', 'vs', 66, 24, 'Very strong asymmetric nitro group stretch.', '#b91c1c');
    add(1348, '1365–1325', 'Nitro –NO₂ (sym)', 'Symmetric N–O stretch', 's', 54, 22, 'Strong symmetric nitro group stretch.', '#d97706');
  }
  if (hasSulfonyl) {
    add(1325, '1350–1300', 'Sulfonyl S=O (asym)', 'Asymmetric S=O stretch', 's', 58, 24, 'Strong asymmetric sulfone/sulfonamide stretching band.', '#d97706');
    add(1152, '1170–1130', 'Sulfonyl S=O (sym)', 'Symmetric S=O stretch', 's', 56, 22, 'Strong symmetric sulfonyl stretching band.', '#d97706');
  }
  if (hasAliph) add(1450, '1470–1425', 'Aliphatic C–H bend', 'Scissoring / bend', 'm', 30, 26, 'In-plane bending deformation of methyl/methylene groups.', '#64748b');
  if (hasEther || hasEster || hasOh) add(1235, '1275–1180', 'C–O / C–O–C', 'C–O stretch', 's', 54, 28, 'Strong C–O stretching mode of ether, ester, or phenol.', '#2563eb');
  if (hasEther) add(1045, '1080–1020', 'C–O–C (sym)', 'Symmetric ether stretch', 'm', 42, 24, 'Symmetric alkoxy/ether C–O–C stretch.', '#2563eb');
  if (hasAlkene) add(968, '985–950', 'trans-C=C–H wag', 'Out-of-plane =CH bend', 'm', 36, 20, 'Out-of-plane bending of trans-alkene protons.', '#059669');
  if (hasArom) add(815, '850–740', 'Aromatic C–H oop', 'Out-of-plane ring bend', 's', 48, 24, 'Diagnostic aromatic substitution pattern bend.', '#0f766e');
  if (hasCl) add(720, '785–540', 'C–Cl halogen', 'C–Cl stretch', 'm', 40, 26, 'Carbon-chlorine stretching mode in fingerprint region.', '#6d28d9');
  if (hasBr) add(620, '690–515', 'C–Br halogen', 'C–Br stretch', 'm', 38, 26, 'Carbon-bromine stretching mode in fingerprint region.', '#6d28d9');

  return bands.sort((a, b) => b.wavenumber - a.wavenumber);
}

/**
 * Generates a high-resolution (4000 -> 400 cm^-1) Lorentzian FTIR spectrum
 * in either %Transmittance or Absorbance mode.
 */
export function buildFtirSpectrum(
  bands: FtirBandPrediction[],
  yMode: FtirYMode = 'transmittance',
  stepCm = 5
): FtirPoint[] {
  const safeStep = Math.max(2, stepCm);
  const pts: FtirPoint[] = [];
  for (let wn = 4000; wn >= 400; wn -= safeStep) {
    // Realistic subtle baseline drift (98% -> 95% transmittance)
    let trans = 97.5 - ((4000 - wn) / 3600) * 2.5;
    let totalDip = 0;
    for (const b of bands) {
      const half = Math.max(8, b.widthCm) / 2;
      const d = wn - b.wavenumber;
      const lorentz = (half * half) / (d * d + half * half);
      totalDip += b.depthPct * lorentz;
    }
    trans = Math.max(4, Math.min(99.5, trans - Math.min(88, totalDip)));
    const y = yMode === 'transmittance' ? trans : Math.log10(100 / Math.max(1, trans));
    pts.push({ wn, y: Number(y.toFixed(3)) });
  }
  return pts;
}

export function runPredictiveFtir(input: FtirPredictiveInput): FtirPredictiveResult {
  const nameKey = input.sampleName.trim().toLowerCase();
  const smilesKey = input.canonicalSmiles.trim().toLowerCase();

  const ref = REFERENCE_FTIR.find(
    (e) =>
      e.matches.some((m) => m.toLowerCase() === nameKey) ||
      (smilesKey.length > 4 && e.matches.some((m) => m.toLowerCase() === smilesKey))
  );

  const method = ref ? 'REFERENCE_ANCHOR' : 'SMILES_VIBRATIONAL_HEURISTIC';
  const bands = ref
    ? [...ref.bands].sort((a, b) => b.wavenumber - a.wavenumber)
    : predictBandsFromSmiles(input.canonicalSmiles || input.sampleName);

  const spectrum = buildFtirSpectrum(bands, input.yMode, 5);
  return {
    tag: 'ESTIMATED / SIMULATED',
    method,
    matchedReference: ref?.label,
    bands,
    spectrum,
    uncertaintyNote: ref
      ? `Literature IR anchor (${ref.label}) — expect ±5–15 cm⁻¹ matrix/hydrogen-bonding shifts.`
      : 'SMILES vibrational-group heuristic — expect ±15–40 cm⁻¹ shift; confirm with wet-lab ATR/KBr FTIR.',
    summary: `Predicted ${bands.length} characteristic vibrational band(s) from 4000 to 400 cm⁻¹ (${bands.map((b) => b.group).slice(0, 5).join(', ')}${bands.length > 5 ? '…' : ''}).`,
  };
}

export function matchWavenumberToGroup(wn: number): {
  group: string;
  vibrationType: string;
  behavior: string;
  region: FtirDetectedPeak['region'];
  color: string;
} {
  const region: FtirDetectedPeak['region'] =
    wn >= 2500 ? 'Functional Group' : wn >= 1500 ? 'Double Bond' : 'Fingerprint';
  const hit = IR_CORRELATION_TABLE.find((r) => wn <= r.maxWn && wn >= r.minWn);
  if (hit) {
    return {
      group: hit.group,
      vibrationType: hit.vibration,
      behavior: hit.behavior,
      region,
      color: hit.color,
    };
  }
  return {
    group: 'Fingerprint mode',
    vibrationType: 'Skeletal C–C / ring bend',
    behavior: 'Complex coupled molecular-skeleton bending unique to each compound.',
    region,
    color: '#64748b',
  };
}

/**
 * Detects prominent IR peaks (minima for %T, maxima for Absorbance)
 * and maps each wavenumber to probable functional groups.
 */
export function detectFtirPeaks(
  points: FtirPoint[],
  yMode: FtirYMode = 'transmittance',
  minProminence = 6
): FtirDetectedPeak[] {
  if (points.length < 5) return [];
  const sorted = [...points].sort((a, b) => b.wn - a.wn);
  const ys = sorted.map((p) => p.y);
  const yMax = Math.max(...ys);
  const yMin = Math.min(...ys);
  const range = Math.max(1e-6, yMax - yMin);
  const effProm = yMode === 'transmittance' ? minProminence : minProminence / 100;

  const rawPeaks: Array<{ wn: number; value: number; prom: number }> = [];
  for (let i = 2; i < sorted.length - 2; i++) {
    const v = sorted[i].y;
    const isExtremum =
      yMode === 'transmittance'
        ? v <= sorted[i - 1].y && v <= sorted[i + 1].y && v < sorted[i - 2].y && v < sorted[i + 2].y
        : v >= sorted[i - 1].y && v >= sorted[i + 1].y && v > sorted[i - 2].y && v > sorted[i + 2].y;
    if (!isExtremum) continue;

    // Local baseline window (~±60 cm^-1)
    let leftBase = v;
    let rightBase = v;
    for (let j = Math.max(0, i - 14); j < i; j++) {
      leftBase = yMode === 'transmittance' ? Math.max(leftBase, sorted[j].y) : Math.min(leftBase, sorted[j].y);
    }
    for (let j = i + 1; j <= Math.min(sorted.length - 1, i + 14); j++) {
      rightBase = yMode === 'transmittance' ? Math.max(rightBase, sorted[j].y) : Math.min(rightBase, sorted[j].y);
    }
    const localBase = yMode === 'transmittance' ? Math.min(leftBase, rightBase) : Math.max(leftBase, rightBase);
    const prom = Math.abs(localBase - v);
    if (prom < effProm) continue;

    // Deduplicate very close peaks (< 24 cm^-1)
    const prev = rawPeaks[rawPeaks.length - 1];
    if (prev && Math.abs(prev.wn - sorted[i].wn) < 24) {
      if (prom > prev.prom) rawPeaks[rawPeaks.length - 1] = { wn: sorted[i].wn, value: v, prom };
    } else {
      rawPeaks.push({ wn: sorted[i].wn, value: v, prom });
    }
  }

  return rawPeaks
    .sort((a, b) => b.wn - a.wn)
    .slice(0, 22)
    .map((pk, idx) => {
      const m = matchWavenumberToGroup(pk.wn);
      const frac = pk.prom / range;
      const intensityLabel: FtirDetectedPeak['intensityLabel'] =
        frac >= 0.6 ? 'vs' : frac >= 0.38 ? 's' : frac >= 0.2 ? 'm' : 'w';
      return {
        id: `PK-${idx + 1}`,
        wavenumber: Math.round(pk.wn),
        value: Number(pk.value.toFixed(2)),
        prominence: Number(pk.prom.toFixed(2)),
        intensityLabel,
        matchedGroup: m.group,
        vibrationType: m.vibrationType,
        behavior: m.behavior,
        region: m.region,
        color: m.color,
      };
    });
}

/**
 * Strict 1-to-1 optimal wavenumber matching between predicted FTIR bands and detected measured peaks.
 */
export function compareFtirBands(
  predicted: FtirBandPrediction[],
  detected: FtirDetectedPeak[],
  tolCm = 45
): FtirMatchResult {
  if (predicted.length === 0 || detected.length === 0) {
    return {
      verdict: 'NO_DATA',
      matchPct: 0,
      matchedCount: 0,
      expectedCount: predicted.length,
      matchedPairs: [],
      missingBands: [],
      extraPeaks: [],
      summary: 'Upload a CSV spectrum or FTIR image to compute exact 1-to-1 functional-group matching against the predicted molecule.',
    };
  }

  const cands: Array<{ pIdx: number; dIdx: number; diff: number }> = [];
  predicted.forEach((p, pIdx) => {
    detected.forEach((d, dIdx) => {
      const diff = Math.abs(d.wavenumber - p.wavenumber);
      if (diff <= tolCm) cands.push({ pIdx, dIdx, diff });
    });
  });
  cands.sort((a, b) => a.diff - b.diff);

  const usedP = new Set<number>();
  const usedD = new Set<number>();
  const matchedPairs: FtirMatchResult['matchedPairs'] = [];

  for (const c of cands) {
    if (usedP.has(c.pIdx) || usedD.has(c.dIdx)) continue;
    usedP.add(c.pIdx);
    usedD.add(c.dIdx);
    const p = predicted[c.pIdx];
    const d = detected[c.dIdx];
    matchedPairs.push({
      predWn: p.wavenumber,
      measWn: d.wavenumber,
      deltaWn: d.wavenumber - p.wavenumber,
      group: p.group,
    });
  }

  const missingBands = predicted.filter((_, i) => !usedP.has(i)).map((p) => ({ predWn: p.wavenumber, group: p.group }));
  const extraPeaks = detected.filter((_, i) => !usedD.has(i)).map((d) => ({ measWn: d.wavenumber, group: d.matchedGroup }));
  const matchPct = Math.round((matchedPairs.length / Math.max(1, predicted.length)) * 100);
  const verdict: FtirMatchResult['verdict'] =
    matchPct >= 90
      ? 'EXACT_MATCH'
      : matchPct >= 70
        ? 'STRONG_MATCH'
        : matchPct >= 45
          ? 'PARTIAL_MATCH'
          : 'LOW_MATCH';

  return {
    verdict,
    matchPct,
    matchedCount: matchedPairs.length,
    expectedCount: predicted.length,
    matchedPairs,
    missingBands,
    extraPeaks,
    summary: `Matched ${matchedPairs.length} of ${predicted.length} predicted vibrational band(s) (${matchPct}% agreement, ±${tolCm} cm⁻¹ tolerance) — ${verdict.replace('_', ' ')}.`,
  };
}

export function parseFtirCsvText(raw: string): { points: FtirPoint[]; detectedMode: FtirYMode } {
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const pts: FtirPoint[] = [];
  for (const line of lines) {
    const parts = /[,\t;]/.test(line) ? line.split(/[,\t;]/).map((c) => c.trim()) : line.split(/\s+/);
    if (parts.length < 2) continue;
    const wn = Number(parts[0]);
    const y = Number(parts[1]);
    if (Number.isFinite(wn) && Number.isFinite(y) && wn >= 200 && wn <= 5000) {
      pts.push({ wn, y });
    }
  }
  const maxY = pts.length ? Math.max(...pts.map((p) => p.y)) : 100;
  const detectedMode: FtirYMode = maxY > 5 ? 'transmittance' : 'absorbance';
  return { points: pts.sort((a, b) => b.wn - a.wn), detectedMode };
}

export function createInitialModule11Assessment(ledger?: ExperimentLedger): Module11Assessment {
  const sampleName = ledger?.molecule_name?.trim() || 'Curcumin';
  const smiles =
    ledger?.m2?.smiles?.trim() ||
    'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O';
  const mw = ledger?.m5?.mw && ledger.m5.mw > 0 ? ledger.m5.mw : 368.38;
  const demoBands = REFERENCE_FTIR[0].bands.map((b) => ({
    ...b,
    wavenumber: b.wavenumber + (b.wavenumber % 3 === 0 ? 4 : -3),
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
      yMode: 'transmittance',
    },
    csvFileName: 'Demo_Curcumin_ATR_FTIR.csv',
    csvYMode: 'transmittance',
    csvPoints: buildFtirSpectrum(demoBands, 'transmittance', 5),
    minProminence: 8,
    imagePoints: [],
    updatedAt: new Date().toISOString(),
  };
}
