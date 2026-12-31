import type { ExperimentLedger } from '../../types/experiment';
import type {
  FtirBandPrediction,
  FtirComponentSpectrum,
  FtirDetectedPeak,
  FtirMatchResult,
  FtirMixtureComponent,
  FtirOverlapAlert,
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

export const MIXTURE_COLORS = ['#D97706', '#0284C7', '#10B981', '#8B5CF6', '#E11D48', '#0D9488', '#475569'];

export const EXCIPIENT_FTIR_PRESETS: Array<{
  key: string;
  label: string;
  smiles: string;
  mw: number;
  formula: string;
  bands: FtirBandPrediction[];
}> = [
  {
    key: 'plga',
    label: 'PLGA (50:50)',
    smiles: 'CC(C(=O)OCC(=O)O)O',
    mw: 50000,
    formula: '(C3H4O2)x(C2H2O2)y',
    bands: [
      { id: 'P1', wavenumber: 2995, rangeLabel: '3010–2930', group: 'Aliphatic C–H', vibrationType: 'CH₃ / CH₂ stretch', intensity: 'm', depthPct: 28, widthCm: 48, behavior: 'Methyl and methylene stretching of lactide/glycolide backbone.', color: '#475569' },
      { id: 'P2', wavenumber: 1758, rangeLabel: '1770–1740', group: 'Ester C=O', vibrationType: 'Ester carbonyl stretch', intensity: 'vs', depthPct: 76, widthCm: 28, behavior: 'Dominant sharp ester carbonyl stretch of PLGA copolymer.', color: '#e11d48' },
      { id: 'P3', wavenumber: 1455, rangeLabel: '1470–1440', group: 'C–H bend', vibrationType: 'CH₃ / CH₂ bend', intensity: 'm', depthPct: 36, widthCm: 26, behavior: 'Alkyl bending deformation of polymer chain.', color: '#64748b' },
      { id: 'P4', wavenumber: 1185, rangeLabel: '1205–1165', group: 'Ester C–O', vibrationType: 'C–O–C ester stretch', intensity: 'vs', depthPct: 68, widthCm: 28, behavior: 'Very strong ester C–O stretching vibration.', color: '#2563eb' },
      { id: 'P5', wavenumber: 1092, rangeLabel: '1110–1075', group: 'C–O stretch', vibrationType: 'Secondary ester C–O', intensity: 's', depthPct: 60, widthCm: 26, behavior: 'Coupled ester C–O backbone stretching.', color: '#2563eb' },
    ],
  },
  {
    key: 'peg4000',
    label: 'PEG 4000',
    smiles: 'OCCOCCO',
    mw: 4000,
    formula: 'H(OCH2CH2)nOH',
    bands: [
      { id: 'G1', wavenumber: 3440, rangeLabel: '3550–3300', group: 'Terminal O–H', vibrationType: 'O–H stretch', intensity: 'br', depthPct: 34, widthCm: 110, behavior: 'Terminal hydroxyl O–H stretch of polyethylene glycol.', color: '#0284c7' },
      { id: 'G2', wavenumber: 2888, rangeLabel: '2950–2840', group: 'Aliphatic C–H', vibrationType: 'CH₂ stretch', intensity: 'vs', depthPct: 68, widthCm: 44, behavior: 'Strong symmetric/asymmetric methylene C–H stretch.', color: '#475569' },
      { id: 'G3', wavenumber: 1466, rangeLabel: '1480–1450', group: 'CH₂ scissoring', vibrationType: 'C–H bend', intensity: 'm', depthPct: 40, widthCm: 22, behavior: 'Characteristic crystalline PEG methylene scissoring.', color: '#64748b' },
      { id: 'G4', wavenumber: 1342, rangeLabel: '1360–1325', group: 'CH₂ wag', vibrationType: 'C–H wagging', intensity: 's', depthPct: 46, widthCm: 20, behavior: 'PEG helical chain wagging vibration.', color: '#64748b' },
      { id: 'G5', wavenumber: 1108, rangeLabel: '1135–1085', group: 'Ether C–O–C', vibrationType: 'C–O–C stretch', intensity: 'vs', depthPct: 78, widthCm: 34, behavior: 'Hallmark very strong aliphatic ether stretch of PEG.', color: '#2563eb' },
      { id: 'G6', wavenumber: 963, rangeLabel: '980–945', group: 'CH₂ rock', vibrationType: 'C–H rocking', intensity: 'm', depthPct: 38, widthCm: 22, behavior: 'Characteristic crystalline PEG rocking mode.', color: '#059669' },
    ],
  },
  {
    key: 'pvp_k30',
    label: 'PVP K30',
    smiles: 'C=CN1CCCC1=O',
    mw: 40000,
    formula: '(C6H9NO)n',
    bands: [
      { id: 'V1', wavenumber: 3435, rangeLabel: '3550–3250', group: 'Bound H₂O / O–H', vibrationType: 'O–H stretch', intensity: 'br', depthPct: 44, widthCm: 140, behavior: 'Broad band from hygroscopically bound moisture in PVP.', color: '#0284c7' },
      { id: 'V2', wavenumber: 2954, rangeLabel: '2990–2870', group: 'Aliphatic C–H', vibrationType: 'CH₂ stretch', intensity: 'm', depthPct: 36, widthCm: 48, behavior: 'Pyrrolidone ring and backbone methylene stretches.', color: '#475569' },
      { id: 'V3', wavenumber: 1658, rangeLabel: '1680–1635', group: 'Lactam C=O', vibrationType: 'Amide I C=O stretch', intensity: 'vs', depthPct: 76, widthCm: 34, behavior: 'Strong H-bond acceptor lactam carbonyl (shifts on drug H-bonding!).', color: '#ea580c' },
      { id: 'V4', wavenumber: 1423, rangeLabel: '1445–1400', group: 'CH₂ bend', vibrationType: 'C–H deformation', intensity: 'm', depthPct: 42, widthCm: 26, behavior: 'Pyrrolidone ring CH₂ bending vibration.', color: '#64748b' },
      { id: 'V5', wavenumber: 1290, rangeLabel: '1310–1270', group: 'C–N stretch', vibrationType: 'Tertiary amide C–N', intensity: 's', depthPct: 50, widthCm: 26, behavior: 'Strong C–N stretching of the pyrrolidone ring.', color: '#2563eb' },
    ],
  },
  {
    key: 'mcc',
    label: 'MCC (Microcrystalline Cellulose)',
    smiles: 'OCC1OC(O)C(O)C(O)C1O',
    mw: 36000,
    formula: '(C6H10O5)n',
    bands: [
      { id: 'M1', wavenumber: 3342, rangeLabel: '3500–3150', group: 'Cellulose O–H', vibrationType: 'O–H stretch (H-bonded)', intensity: 'br', depthPct: 62, widthCm: 160, behavior: 'Very broad strong hydrogen-bonded hydroxyl network band.', color: '#0284c7' },
      { id: 'M2', wavenumber: 2898, rangeLabel: '2950–2850', group: 'Aliphatic C–H', vibrationType: 'C–H stretch', intensity: 'm', depthPct: 42, widthCm: 52, behavior: 'Pyranose ring C–H and C6–CH₂ stretches.', color: '#475569' },
      { id: 'M3', wavenumber: 1640, rangeLabel: '1660–1620', group: 'Adsorbed H₂O', vibrationType: 'H–O–H bend', intensity: 'w', depthPct: 24, widthCm: 40, behavior: 'Adsorbed moisture bending vibration in cellulose matrix.', color: '#0284c7' },
      { id: 'M4', wavenumber: 1162, rangeLabel: '1180–1145', group: 'Glycosidic C–O–C', vibrationType: 'Asym C–O–C bridge', intensity: 's', depthPct: 58, widthCm: 28, behavior: 'β-1,4-Glycosidic linkage asymmetric stretching.', color: '#2563eb' },
      { id: 'M5', wavenumber: 1058, rangeLabel: '1085–1025', group: 'Pyranose C–O', vibrationType: 'C–O skeletal stretch', intensity: 'vs', depthPct: 76, widthCm: 44, behavior: 'Dominant broad cellulose C–O ring stretching envelope.', color: '#2563eb' },
    ],
  },
  {
    key: 'stearic_acid',
    label: 'Stearic Acid',
    smiles: 'CCCCCCCCCCCCCCCCCC(=O)O',
    mw: 284.48,
    formula: 'C18H36O2',
    bands: [
      { id: 'S1', wavenumber: 2917, rangeLabel: '2940–2900', group: 'Alkyl –CH₂– (asym)', vibrationType: 'sp³ C–H stretch', intensity: 'vs', depthPct: 74, widthCm: 26, behavior: 'Very strong asymmetric methylene stretch of C18 chain.', color: '#475569' },
      { id: 'S2', wavenumber: 2849, rangeLabel: '2865–2835', group: 'Alkyl –CH₂– (sym)', vibrationType: 'sp³ C–H stretch', intensity: 'vs', depthPct: 68, widthCm: 24, behavior: 'Strong symmetric methylene stretch of fatty-acid tail.', color: '#475569' },
      { id: 'S3', wavenumber: 1702, rangeLabel: '1720–1685', group: 'Acid C=O', vibrationType: 'Carboxylic C=O stretch', intensity: 'vs', depthPct: 76, widthCm: 26, behavior: 'Sharp strong dimerized carboxylic acid carbonyl stretch.', color: '#dc2626' },
      { id: 'S4', wavenumber: 1472, rangeLabel: '1485–1455', group: 'CH₂ scissoring', vibrationType: 'C–H bend', intensity: 'm', depthPct: 42, widthCm: 20, behavior: 'Sharp aliphatic chain methylene bending.', color: '#64748b' },
      { id: 'S5', wavenumber: 1296, rangeLabel: '1315–1280', group: 'Acid C–O', vibrationType: 'C–O stretch', intensity: 'm', depthPct: 44, widthCm: 22, behavior: 'Fatty acid carboxylic C–O stretching.', color: '#2563eb' },
      { id: 'S6', wavenumber: 720, rangeLabel: '735–705', group: '(CH₂)n rock', vibrationType: 'Long-chain rock', intensity: 'm', depthPct: 38, widthCm: 18, behavior: 'Classic long-chain (>4 CH₂) rocking vibration.', color: '#0f766e' },
    ],
  },
  {
    key: 'tween80',
    label: 'Tween 80 (Polysorbate 80)',
    smiles: 'CCCCCCCC/C=C\\CCCCCCCC(=O)OCCO',
    mw: 1310,
    formula: 'C64H124O26',
    bands: [
      { id: 'T1', wavenumber: 3485, rangeLabel: '3560–3320', group: 'PEG O–H', vibrationType: 'O–H stretch', intensity: 'br', depthPct: 46, widthCm: 120, behavior: 'Broad hydroxyl stretching from polyoxyethylene arms.', color: '#0284c7' },
      { id: 'T2', wavenumber: 2924, rangeLabel: '2950–2850', group: 'Oleyl C–H', vibrationType: 'sp³ C–H stretch', intensity: 'vs', depthPct: 68, widthCm: 48, behavior: 'Strong methylene stretches of oleate surfactant tail.', color: '#475569' },
      { id: 'T3', wavenumber: 1735, rangeLabel: '1750–1720', group: 'Ester C=O', vibrationType: 'Fatty ester C=O stretch', intensity: 's', depthPct: 62, widthCm: 24, behavior: 'Diagnostic ester carbonyl stretch of polysorbate.', color: '#e11d48' },
      { id: 'T4', wavenumber: 1105, rangeLabel: '1135–1080', group: 'Ether C–O–C', vibrationType: 'Ethoxylate C–O–C stretch', intensity: 'vs', depthPct: 76, widthCm: 38, behavior: 'Strong polyoxyethylene ether backbone stretch.', color: '#2563eb' },
    ],
  },
  {
    key: 'lactose',
    label: 'α-Lactose Monohydrate',
    smiles: 'OCC1OC(OC2C(O)C(O)C(O)OC2CO)C(O)C(O)C1O',
    mw: 360.31,
    formula: 'C12H22O11·H2O',
    bands: [
      { id: 'L1', wavenumber: 3375, rangeLabel: '3560–3180', group: 'Sugar O–H / H₂O', vibrationType: 'O–H stretch', intensity: 'br', depthPct: 66, widthCm: 150, behavior: 'Broad intense hydroxyl + lattice water stretching region.', color: '#0284c7' },
      { id: 'L2', wavenumber: 2900, rangeLabel: '2950–2850', group: 'Sugar C–H', vibrationType: 'sp³ C–H stretch', intensity: 'm', depthPct: 38, widthCm: 44, behavior: 'Disaccharide ring C–H stretching vibrations.', color: '#475569' },
      { id: 'L3', wavenumber: 1652, rangeLabel: '1670–1635', group: 'Crystal H₂O', vibrationType: 'H–O–H bend', intensity: 'm', depthPct: 30, widthCm: 28, behavior: 'Diagnostic monohydrate lattice water bending peak.', color: '#0284c7' },
      { id: 'L4', wavenumber: 1034, rangeLabel: '1120–990', group: 'Carbohydrate C–O', vibrationType: 'C–O / C–O–C stretch', intensity: 'vs', depthPct: 78, widthCm: 52, behavior: 'Dominant overlapping carbohydrate C–O stretching bands.', color: '#2563eb' },
    ],
  },
  {
    key: 'poloxamer188',
    label: 'Poloxamer 188 (Pluronic F68)',
    smiles: 'OCCOCC(C)O',
    mw: 8400,
    formula: 'PEO-PPO-PEO',
    bands: [
      { id: 'F1', wavenumber: 2888, rangeLabel: '2950–2840', group: 'PEO/PPO C–H', vibrationType: 'CH₂ / CH₃ stretch', intensity: 'vs', depthPct: 66, widthCm: 44, behavior: 'Strong methylene/methyl stretch of block copolymer.', color: '#475569' },
      { id: 'F2', wavenumber: 1467, rangeLabel: '1480–1450', group: 'CH₂ scissoring', vibrationType: 'C–H bend', intensity: 'm', depthPct: 38, widthCm: 22, behavior: 'Characteristic crystalline PEO bending mode.', color: '#64748b' },
      { id: 'F3', wavenumber: 1343, rangeLabel: '1360–1325', group: 'CH₂ wag', vibrationType: 'C–H wag', intensity: 's', depthPct: 44, widthCm: 20, behavior: 'Helical PEO chain wagging vibration.', color: '#64748b' },
      { id: 'F4', wavenumber: 1110, rangeLabel: '1135–1085', group: 'Ether C–O–C', vibrationType: 'C–O–C stretch', intensity: 'vs', depthPct: 78, widthCm: 36, behavior: 'Dominant aliphatic ether stretch of poloxamer.', color: '#2563eb' },
    ],
  },
];

function resolveSingleComponent(
  sampleName: string,
  canonicalSmiles: string
): { method: 'REFERENCE_ANCHOR' | 'SMILES_VIBRATIONAL_HEURISTIC'; matchedReference?: string; bands: FtirBandPrediction[] } {
  const nameKey = sampleName.trim().toLowerCase();
  const smilesKey = canonicalSmiles.trim().toLowerCase();

  const ref = REFERENCE_FTIR.find(
    (e) =>
      e.matches.some((m) => m.toLowerCase() === nameKey) ||
      (smilesKey.length > 4 && e.matches.some((m) => m.toLowerCase() === smilesKey))
  );
  if (ref) {
    return {
      method: 'REFERENCE_ANCHOR',
      matchedReference: ref.label,
      bands: [...ref.bands].sort((a, b) => b.wavenumber - a.wavenumber),
    };
  }

  const exc = EXCIPIENT_FTIR_PRESETS.find(
    (e) => e.label.toLowerCase() === nameKey || e.key === nameKey
  );
  if (exc) {
    return {
      method: 'REFERENCE_ANCHOR',
      matchedReference: exc.label,
      bands: [...exc.bands].sort((a, b) => b.wavenumber - a.wavenumber),
    };
  }

  return {
    method: 'SMILES_VIBRATIONAL_HEURISTIC',
    bands: predictBandsFromSmiles(canonicalSmiles || sampleName),
  };
}

/**
 * Redefined FTIR engine supporting both SINGLE samples and MULTI-SAMPLE MIXTURES
 * via true Beer–Lambert absorbance-space linear superposition:
 *   A_mix(ν̃) = Σ w_i · A_i(ν̃),   %T_mix(ν̃) = 100 · 10^(-A_mix(ν̃))
 */
export function runPredictiveFtir(input: FtirPredictiveInput): FtirPredictiveResult {
  const activeComps: FtirMixtureComponent[] =
    input.components && input.components.length > 0
      ? input.components.filter((c) => c.enabled && c.ratio > 0 && (c.sampleName.trim() || c.canonicalSmiles.trim()))
      : [];

  // Single-sample legacy fallback when no mixture list is active
  if (activeComps.length === 0) {
    const single = resolveSingleComponent(input.sampleName, input.canonicalSmiles);
    const spectrum = buildFtirSpectrum(single.bands, input.yMode, 5);
    const taggedBands = single.bands.map((b) => ({
      ...b,
      sourceComponent: input.sampleName,
      weightFractionPct: 100,
    }));
    return {
      tag: 'ESTIMATED / SIMULATED',
      method: single.method,
      matchedReference: single.matchedReference,
      isMixture: false,
      bands: taggedBands,
      spectrum,
      componentSpectra: [
        {
          id: 'C1',
          sampleName: input.sampleName,
          color: MIXTURE_COLORS[0],
          weightPct: 100,
          method: single.method,
          spectrum,
        },
      ],
      overlapAlerts: [],
      uncertaintyNote:
        single.method === 'REFERENCE_ANCHOR'
          ? `Literature IR anchor (${single.matchedReference}) — expect ±5–15 cm⁻¹ matrix/hydrogen-bonding shifts.`
          : 'SMILES vibrational-group heuristic — expect ±15–40 cm⁻¹ shift; confirm with wet-lab ATR/KBr FTIR.',
      summary: `Predicted ${taggedBands.length} characteristic vibrational band(s) from 4000 to 400 cm⁻¹ (${taggedBands.map((b) => b.group).slice(0, 5).join(', ')}${taggedBands.length > 5 ? '…' : ''}).`,
    };
  }

  const totalRatio = activeComps.reduce((s, c) => s + Math.max(0.001, c.ratio), 0);
  const componentSpectra: FtirComponentSpectrum[] = [];
  const allBands: FtirBandPrediction[] = [];
  const resolvedList: Array<{ comp: FtirMixtureComponent; weight: number; absPts: FtirPoint[] }> = [];

  activeComps.forEach((comp, idx) => {
    const weight = Math.max(0.001, comp.ratio) / totalRatio;
    const weightPct = Number((weight * 100).toFixed(1));
    const single = resolveSingleComponent(comp.sampleName, comp.canonicalSmiles);
    const absPts = buildFtirSpectrum(single.bands, 'absorbance', 5);
    const displayPts =
      input.yMode === 'absorbance'
        ? absPts.map((p) => ({ wn: p.wn, y: Number((p.y * weight).toFixed(3)) }))
        : absPts.map((p) => ({ wn: p.wn, y: Number(Math.max(4, Math.min(99.5, 100 * Math.pow(10, -(p.y * weight)))).toFixed(3)) }));

    componentSpectra.push({
      id: comp.id,
      sampleName: comp.sampleName,
      color: comp.color || MIXTURE_COLORS[idx % MIXTURE_COLORS.length],
      weightPct,
      method: single.method,
      spectrum: displayPts,
    });
    resolvedList.push({ comp, weight, absPts });

    single.bands.forEach((b, bIdx) => {
      allBands.push({
        ...b,
        id: `${comp.id}-${bIdx + 1}`,
        depthPct: Math.max(5, Math.round(b.depthPct * (0.35 + 0.65 * weight))),
        color: comp.color || MIXTURE_COLORS[idx % MIXTURE_COLORS.length],
        sourceComponent: comp.sampleName,
        weightFractionPct: weightPct,
      });
    });
  });

  // Exact Beer–Lambert linear superposition in Absorbance space
  const refLen = resolvedList[0].absPts.length;
  const spectrum: FtirPoint[] = [];
  for (let i = 0; i < refLen; i++) {
    const wn = resolvedList[0].absPts[i].wn;
    let aMix = 0;
    for (const item of resolvedList) {
      aMix += item.weight * item.absPts[i].y;
    }
    const y =
      input.yMode === 'absorbance'
        ? Number(aMix.toFixed(3))
        : Number(Math.max(4, Math.min(99.5, 100 * Math.pow(10, -aMix))).toFixed(3));
    spectrum.push({ wn, y });
  }

  // Detect inter-component band overlaps (±30 cm^-1) for H-bonding / compatibility watching
  const sortedBands = allBands.sort((a, b) => b.wavenumber - a.wavenumber);
  const overlapAlerts: FtirOverlapAlert[] = [];
  const seenKeys = new Set<string>();
  for (let i = 0; i < sortedBands.length; i++) {
    for (let j = i + 1; j < sortedBands.length; j++) {
      const a = sortedBands[i];
      const b = sortedBands[j];
      if (a.sourceComponent === b.sourceComponent) continue;
      if (Math.abs(a.wavenumber - b.wavenumber) <= 30) {
        const avgWn = Math.round((a.wavenumber + b.wavenumber) / 2);
        const bucket = Math.round(avgWn / 25);
        const key = `${[a.sourceComponent, b.sourceComponent].sort().join('|')}:${bucket}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        overlapAlerts.push({
          avgWavenumber: avgWn,
          components: [a.sourceComponent || 'A', b.sourceComponent || 'B'],
          groups: [a.group, b.group],
          note: `Overlapping signals near ~${avgWn} cm⁻¹ — inspect experimentally for peak shift/broadening indicating H-bonding or solid-state interaction.`,
        });
      }
    }
  }

  const isMixture = activeComps.length > 1;
  const method: FtirPredictiveResult['method'] = isMixture
    ? 'MIXTURE_SUPERPOSITION'
    : componentSpectra[0].method;

  const mixLabel = activeComps
    .map((c, i) => `${c.sampleName} (${componentSpectra[i].weightPct}%)`)
    .join(' + ');

  return {
    tag: 'ESTIMATED / SIMULATED',
    method,
    matchedReference: isMixture ? mixLabel : activeComps[0].sampleName,
    isMixture,
    bands: sortedBands,
    spectrum,
    componentSpectra,
    overlapAlerts: overlapAlerts.slice(0, 8),
    uncertaintyNote: isMixture
      ? 'Beer–Lambert linear absorbance superposition assumes NO chemical reaction or H-bonding shift. Any Δν shift observed in wet-lab FTIR vs. this ideal mixture signals drug–excipient interaction!'
      : componentSpectra[0].method === 'REFERENCE_ANCHOR'
        ? `Literature IR anchor (${activeComps[0].sampleName}) — expect ±5–15 cm⁻¹ matrix shifts.`
        : 'SMILES vibrational-group heuristic — expect ±15–40 cm⁻¹ shift; confirm with wet-lab ATR/KBr FTIR.',
    summary: isMixture
      ? `Ideal mixture spectrum (${mixLabel}) combining ${sortedBands.length} total vibrational band(s)${overlapAlerts.length ? ` with ${overlapAlerts.length} potential band-overlap region(s)` : ''}.`
      : `Predicted ${sortedBands.length} characteristic vibrational band(s) for ${activeComps[0].sampleName}.`,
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
