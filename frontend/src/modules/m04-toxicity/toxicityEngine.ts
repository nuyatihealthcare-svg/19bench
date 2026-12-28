import type {
  AdministrationRoute,
  CarrierType,
  ExcipientCategory,
  FormulationExcipient,
  Module4Assessment,
  NanoConfig,
  NanoFactorCard,
  RiskLevel,
  SoloIngredientReport,
  StructuralAlertHit,
  ToxEndpointRow,
} from '../../types/module4';

export interface RouteMeta {
  id: AdministrationRoute;
  label: string;
  group: 'Enteral' | 'Parenteral' | 'Mucosal / Local';
  isIvLike: boolean;
  note: string;
}

export const ROUTE_CATALOG: RouteMeta[] = [
  { id: 'ORAL', label: 'Oral (IR/SR/Enteric)', group: 'Enteral', isIvLike: false, note: 'First-pass hepatic metabolism; check GI irritation & daily excipient limits.' },
  { id: 'SUBLINGUAL', label: 'Sublingual / Buccal', group: 'Enteral', isIvLike: false, note: 'Bypasses first-pass; check oral mucosal irritation & pH.' },
  { id: 'RECTAL', label: 'Rectal', group: 'Enteral', isIvLike: false, note: 'Partial first-pass bypass; check local mucosal irritation.' },
  { id: 'IV', label: 'IV Bolus', group: 'Parenteral', isIvLike: true, note: 'Strict embolism (>500 nm), hemolysis (ISO 10993-4) & CARPA gates!' },
  { id: 'IV_INFUSION', label: 'IV Infusion', group: 'Parenteral', isIvLike: true, note: 'Strict sterility/hemolysis/CARPA gates; lower bolus peak than IV push.' },
  { id: 'IM', label: 'Intramuscular (IM)', group: 'Parenteral', isIvLike: false, note: 'Depot/injection-site irritation, muscle necrosis & endotoxin checks.' },
  { id: 'SC', label: 'Subcutaneous (SC)', group: 'Parenteral', isIvLike: false, note: 'Check local granuloma, pH/osmolarity pain & lymphatic uptake.' },
  { id: 'ID', label: 'Intradermal (ID)', group: 'Parenteral', isIvLike: false, note: 'High immune-cell density — sensitization & immunogenicity alert.' },
  { id: 'TOPICAL', label: 'Topical / Dermal', group: 'Mucosal / Local', isIvLike: false, note: 'Skin irritation, contact sensitization & barrier disruption checks.' },
  { id: 'TRANSDERMAL', label: 'Transdermal Patch', group: 'Mucosal / Local', isIvLike: false, note: 'Chronic adhesive/permeation-enhancer sensitization risk.' },
  { id: 'OCULAR', label: 'Ocular (Eye Drops)', group: 'Mucosal / Local', isIvLike: false, note: 'Strict corneal epithelial toxicity & preservative (BAK) gates!' },
  { id: 'NASAL', label: 'Nasal', group: 'Mucosal / Local', isIvLike: false, note: 'Ciliotoxicity & potential nose-to-brain CNS transport!' },
  { id: 'INHALATION', label: 'Inhalation (MDI/DPI/Neb)', group: 'Mucosal / Local', isIvLike: false, note: 'Alveolar macrophage overload, ROS & non-biodegradable fibrosis risk!' },
  { id: 'VAGINAL', label: 'Vaginal', group: 'Mucosal / Local', isIvLike: false, note: 'Mucosal integrity, microbiome disruption & pH tolerance checks.' },
];

export const isIvLikeRoute = (r: AdministrationRoute) => r === 'IV' || r === 'IV_INFUSION';

export const getRouteMeta = (r: AdministrationRoute): RouteMeta =>
  ROUTE_CATALOG.find((x) => x.id === r) || ROUTE_CATALOG[0];

export interface ExcipientPreset {
  id: string;
  name: string;
  category: ExcipientCategory;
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

export const CARRIER_META: Record<
  CarrierType,
  { label: string; group: 'Conventional' | 'Nanotech' | 'Custom'; baseScore: number; biodegradableDefault: boolean; isNano: boolean; note: string }
> = {
  NONE_FREE_API: { label: 'Free API (No Carrier)', group: 'Conventional', baseScore: 0, biodegradableDefault: true, isNano: false, note: 'Unformulated drug molecule — baseline toxicity only.' },
  CONVENTIONAL_TABLET: { label: 'Tablet (IR / SR / Enteric)', group: 'Conventional', baseScore: 4, biodegradableDefault: true, isNano: false, note: 'Standard oral solid dosage; check excipients & disintegration.' },
  CAPSULE: { label: 'Capsule (Hard / Softgel)', group: 'Conventional', baseScore: 4, biodegradableDefault: true, isNano: false, note: 'Standard capsule shell; monitor co-solvents/surfactants in softgels.' },
  SOLUTION_SYRUP: { label: 'Solution / Syrup / Elixir', group: 'Conventional', baseScore: 6, biodegradableDefault: true, isNano: false, note: 'Watch ethanol/propylene glycol/preservatives & osmolarity.' },
  SUSPENSION: { label: 'Oral / Topical Suspension', group: 'Conventional', baseScore: 6, biodegradableDefault: true, isNano: false, note: 'Coarse particle suspension; NOT for IV bolus.' },
  CREAM_GEL: { label: 'Cream / Ointment / Gel', group: 'Conventional', baseScore: 5, biodegradableDefault: true, isNano: false, note: 'Monitor skin irritation, surfactants & preservatives.' },
  PATCH: { label: 'Transdermal Patch', group: 'Conventional', baseScore: 6, biodegradableDefault: true, isNano: false, note: 'Check adhesive/enhancer contact sensitization.' },
  EYE_DROP: { label: 'Ophthalmic Eye Drop', group: 'Conventional', baseScore: 6, biodegradableDefault: true, isNano: false, note: 'Strict corneal toxicity, pH & BAK preservative gates.' },
  SLN: { label: 'Solid Lipid NP (SLN)', group: 'Nanotech', baseScore: 14, biodegradableDefault: true, isNano: true, note: 'GRAS solid lipid core; generally low intrinsic cytotoxicity.' },
  NLC: { label: 'Nanostructured Lipid (NLC)', group: 'Nanotech', baseScore: 15, biodegradableDefault: true, isNano: true, note: 'Hybrid solid-liquid lipid matrix; favorable biocompatibility.' },
  LIPOSOME: { label: 'Liposome', group: 'Nanotech', baseScore: 12, biodegradableDefault: true, isNano: true, note: 'Phospholipid bilayer; watch cationic lipids & CARPA complement.' },
  NIOSOME: { label: 'Niosome', group: 'Nanotech', baseScore: 18, biodegradableDefault: true, isNano: true, note: 'Non-ionic surfactant vesicle; monitor surfactant load.' },
  PLGA_NP: { label: 'PLGA Polymeric NP', group: 'Nanotech', baseScore: 16, biodegradableDefault: true, isNano: true, note: 'FDA-precedent biodegradable polymer; mild acidic degradation.' },
  NANOEMULSION: { label: 'Nanoemulsion', group: 'Nanotech', baseScore: 26, biodegradableDefault: true, isNano: true, note: 'Often requires higher surfactant load — check GI/hemolysis.' },
  MICELLES: { label: 'Polymeric Micelles', group: 'Nanotech', baseScore: 20, biodegradableDefault: true, isNano: true, note: 'CMC dilution stability & surfactant hypersensitivity checks required.' },
  NANOSUSPENSION: { label: 'Nanosuspension / Nanocrystal', group: 'Nanotech', baseScore: 14, biodegradableDefault: true, isNano: true, note: 'High drug loading with low excipient burden; check stabilizer safety.' },
  DENDRIMER: { label: 'Dendrimer (PAMAM / PPI)', group: 'Nanotech', baseScore: 38, biodegradableDefault: false, isNano: true, note: 'High cationic surface-generation density risks hemolysis & cytotoxicity!' },
  EXOSOME_EV: { label: 'Exosome / EV Carrier', group: 'Nanotech', baseScore: 14, biodegradableDefault: true, isNano: true, note: 'Low immunogenicity endogenous vesicle; verify endotoxin & batch purity.' },
  METALLIC_INORGANIC: { label: 'Metallic / Inorganic NP', group: 'Nanotech', baseScore: 54, biodegradableDefault: false, isNano: true, note: 'High oxidative stress (ROS), ion-leaching & long-term tissue persistence!' },
  POLYMER_CONJUGATE: { label: 'Polymer–Drug Conjugate', group: 'Nanotech', baseScore: 22, biodegradableDefault: true, isNano: true, note: 'Altered clearance; monitor renal cutoff & immunogenicity.' },
  CUSTOM_CARRIER: { label: 'Custom Carrier System', group: 'Custom', baseScore: 28, biodegradableDefault: true, isNano: true, note: 'Novel custom delivery system — full ISO 10993 / ICH M3(R2) validation required.' },
};

export interface ExtendedCarrierProfile {
  id: string;
  name: string;
  keywords: string;
  baseType: CarrierType;
  sizeNm: number;
  pdi: number;
  zetaMv: number;
  pegylated: boolean;
  biodegradable: boolean;
  note: string;
}

export const EXTENDED_CARRIER_LIBRARY: ExtendedCarrierProfile[] = [
  { id: 'lnp_mrna', name: 'Ionizable LNP (mRNA / siRNA)', keywords: 'lnp lipid nanoparticle mrna sirna ionizable sm-102 alc-0315', baseType: 'LIPOSOME', sizeNm: 80, pdi: 0.12, zetaMv: -5, pegylated: true, biodegradable: true, note: 'Ionizable lipid complex; watch PEG-lipid CARPA, hepatic LNP uptake & complement activation.' },
  { id: 'cubosome', name: 'Cubosome (GMO / Phytantriol)', keywords: 'cubosome cubic liquid crystal gmo phytantriol', baseType: 'NLC', sizeNm: 165, pdi: 0.18, zetaMv: -22, pegylated: false, biodegradable: true, note: 'Bicontinuous cubic lipid phase; high surface area, monitor surfactant (Poloxamer 407) load.' },
  { id: 'transfersome', name: 'Transfersome (Ultra-Deformable)', keywords: 'transfersome deformable edge activator transdermal', baseType: 'LIPOSOME', sizeNm: 130, pdi: 0.19, zetaMv: -28, pegylated: false, biodegradable: true, note: 'Elastic phospholipid vesicle with edge activator; monitor dermal irritation & permeability.' },
  { id: 'ethosome', name: 'Ethosome (High-Ethanol Vesicle)', keywords: 'ethosome ethanol dermal vesicular', baseType: 'LIPOSOME', sizeNm: 145, pdi: 0.21, zetaMv: -30, pegylated: false, biodegradable: true, note: 'High ethanol content boosts dermal permeation but raises mucosal/ocular irritation risk.' },
  { id: 'phytosome', name: 'Phytosome (Phospholipid Complex)', keywords: 'phytosome herbal polyphenol phospholipid complex', baseType: 'LIPOSOME', sizeNm: 180, pdi: 0.22, zetaMv: -20, pegylated: false, biodegradable: true, note: 'Botanical-phosphatidylcholine complex; improved oral bioavailability with low matrix toxicity.' },
  { id: 'sedds', name: 'SEDDS / SMEDDS / SNEDDS', keywords: 'sedds smedds snedds self emulsifying nanoemulsion', baseType: 'NANOEMULSION', sizeNm: 65, pdi: 0.20, zetaMv: -12, pegylated: false, biodegradable: true, note: 'Self-nanoemulsifying oil-surfactant preconcentrate; high surfactant burden drives GI/hemolysis risk.' },
  { id: 'albumin_np', name: 'Albumin Nanoparticle (nab)', keywords: 'albumin nab bsa hsa abraxane protein', baseType: 'POLYMER_CONJUGATE', sizeNm: 130, pdi: 0.15, zetaMv: -18, pegylated: false, biodegradable: true, note: 'Biocompatible protein carrier; monitor species immunogenicity & endotoxin purity.' },
  { id: 'chitosan_np', name: 'Chitosan Nanoparticle', keywords: 'chitosan cationic mucoadhesive polymer np', baseType: 'PLGA_NP', sizeNm: 195, pdi: 0.24, zetaMv: 32, pegylated: false, biodegradable: true, note: 'Mucoadhesive cationic polymer; elevated RBC aggregation/hemolysis alert if administered IV.' },
  { id: 'cyclodextrin', name: 'Cyclodextrin Inclusion Complex', keywords: 'cyclodextrin hp-bcd sbe-bcd inclusion complex', baseType: 'POLYMER_CONJUGATE', sizeNm: 12, pdi: 0.10, zetaMv: -6, pegylated: false, biodegradable: true, note: 'Host–guest inclusion complex; check renal vacuolation risk for high-dose IV β-cyclodextrins.' },
  { id: 'polymersome', name: 'Polymersome (Amphiphilic Block)', keywords: 'polymersome block copolymer peg-pcl peg-pla', baseType: 'MICELLES', sizeNm: 140, pdi: 0.17, zetaMv: -10, pegylated: true, biodegradable: true, note: 'Robust synthetic vesicle; slower degradation than liposomes, assess monomer clearance.' },
  { id: 'mesoporous_silica', name: 'Mesoporous Silica NP (MSN)', keywords: 'msn mesoporous silica sio2 inorganic', baseType: 'METALLIC_INORGANIC', sizeNm: 95, pdi: 0.18, zetaMv: -26, pegylated: false, biodegradable: false, note: 'High-surface-area silica framework; silanol groups can cause hemolysis without surface passivation.' },
  { id: 'spion', name: 'Magnetic Iron Oxide NP (SPION)', keywords: 'spion iron oxide fe3o4 magnetic mri', baseType: 'METALLIC_INORGANIC', sizeNm: 35, pdi: 0.22, zetaMv: -15, pegylated: true, biodegradable: false, note: 'Superparamagnetic iron oxide; monitor Fenton ROS, complement activation & hepatic iron load.' },
  { id: 'gold_np', name: 'Gold Nanoparticle (AuNP)', keywords: 'gold aunp colloidal au plasmonic', baseType: 'METALLIC_INORGANIC', sizeNm: 28, pdi: 0.16, zetaMv: -22, pegylated: true, biodegradable: false, note: 'Inert core with slow RES clearance; long-term liver/spleen persistence & capping-agent toxicity.' },
  { id: 'silver_np', name: 'Silver Nanoparticle (AgNP)', keywords: 'silver agnp antimicrobial ag', baseType: 'METALLIC_INORGANIC', sizeNm: 22, pdi: 0.26, zetaMv: -10, pegylated: false, biodegradable: false, note: 'Strong Ag+ ion leaching & ROS induction; high cytotoxicity and inhalation fibrosis alert.' },
  { id: 'graphene_cnt', name: 'Carbon Nanotube / Graphene Oxide', keywords: 'cnt carbon nanotube graphene oxide go swcnt mwcnt', baseType: 'METALLIC_INORGANIC', sizeNm: 110, pdi: 0.32, zetaMv: -18, pegylated: false, biodegradable: false, note: 'High aspect-ratio carbon nanomaterial; frustrated phagocytosis, pulmonary fibrosis & genotoxicity risk.' },
  { id: 'quantum_dot', name: 'Quantum Dot (Semiconductor NC)', keywords: 'quantum dot qd cdse zns imaging', baseType: 'METALLIC_INORGANIC', sizeNm: 8, pdi: 0.14, zetaMv: -16, pegylated: true, biodegradable: false, note: 'Ultra-small nanocrystal; heavy-metal leaching risk (Cd/Pb) unless cadmium-free core-shell used.' },
  { id: 'hydrogel_depot', name: 'In-Situ Hydrogel / Nanogel', keywords: 'hydrogel nanogel thermoresponsive depot in-situ', baseType: 'PLGA_NP', sizeNm: 260, pdi: 0.25, zetaMv: -14, pegylated: false, biodegradable: true, note: 'Sustained-release crosslinked matrix; check residual crosslinker/initiator cytotoxicity & local pH.' },
  { id: 'nanofiber', name: 'Electrospun Nanofiber Scaffold', keywords: 'nanofiber electrospun scaffold patch wound', baseType: 'PLGA_NP', sizeNm: 380, pdi: 0.28, zetaMv: -8, pegylated: false, biodegradable: true, note: 'Localized fibrous depot; screen residual organic solvent (HFIP/DMF/DCM) & degradation acidity.' },
  { id: 'solid_dispersion', name: 'Amorphous Solid Dispersion (ASD)', keywords: 'asd solid dispersion hot melt extrusion hme spray dried', baseType: 'CONVENTIONAL_TABLET', sizeNm: 500, pdi: 0.30, zetaMv: 0, pegylated: false, biodegradable: true, note: 'Oral solubility-enabling polymer matrix; evaluate daily polymer/surfactant load & GI tolerance.' },
  { id: 'lipoplex', name: 'Cationic Lipoplex / Polyplex', keywords: 'lipoplex polyplex pei dotap transfection gene', baseType: 'DENDRIMER', sizeNm: 155, pdi: 0.25, zetaMv: 42, pegylated: false, biodegradable: false, note: 'Strong cationic surface charge for nucleic acids; high hemolysis, complement & acute toxicity risk.' },
];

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
    nano: { carrierType: 'SLN', particleSizeNm: 148, pdi: 0.19, zetaPotentialMv: -24, pegylated: false, biodegradable: true, dailyApiDoseMg: 250 },
    excipientIds: [{ id: 'compritol', conc: 4.0 }, { id: 'poloxamer188', conc: 1.2 }, { id: 'lecithin', conc: 1.5 }],
  },
  {
    id: 'dox_liposome',
    label: 'Doxorubicin Liposome (IV)',
    name: 'Doxorubicin',
    smiles: 'COc1cccc2C(=O)c3c(O)c4c(c(O)c3C(=O)c12)CC(O)(CC(=O)CO)C(OC1CC(N)C(O)C(C)O1)C4',
    route: 'IV',
    nano: { carrierType: 'LIPOSOME', particleSizeNm: 92, pdi: 0.11, zetaPotentialMv: -14, pegylated: true, biodegradable: true, dailyApiDoseMg: 50 },
    excipientIds: [{ id: 'lecithin', conc: 2.0 }, { id: 'cholesterol', conc: 0.8 }, { id: 'peg2000', conc: 0.6 }],
  },
  {
    id: 'cationic_lnp',
    label: 'Cationic NE (IV Risk)',
    name: 'Curcumin Cationic NE',
    smiles: 'COc1cc(/C=C/C(=O)CC(=O)/C=C/c2ccc(O)c(OC)c2)ccc1O',
    route: 'IV',
    nano: { carrierType: 'NANOEMULSION', particleSizeNm: 540, pdi: 0.36, zetaPotentialMv: 38, pegylated: false, biodegradable: true, dailyApiDoseMg: 200 },
    excipientIds: [{ id: 'cremophor', conc: 2.5 }, { id: 'chitosan', conc: 0.8 }, { id: 'dmso', conc: 1.2 }],
  },
  {
    id: 'ag_np_inh',
    label: 'Metallic AgNP (Inhalation)',
    name: 'Silver Nanoparticle',
    smiles: '[Ag]',
    route: 'INHALATION',
    nano: { carrierType: 'METALLIC_INORGANIC', particleSizeNm: 22, pdi: 0.28, zetaPotentialMv: -8, pegylated: false, biodegradable: false, dailyApiDoseMg: 5 },
    excipientIds: [{ id: 'tween80', conc: 0.4 }],
  },
];

const STRUCTURAL_ALERTS: Array<{
  id: string;
  name: string;
  regex: RegExp;
  exclude?: RegExp;
  matchFn?: (s: string) => boolean;
  severity: RiskLevel;
  patternHint: string;
  impact: string;
}> = [
  { id: 'nitro_ar', name: 'Nitroaromatic Group', regex: /\[N\+\]\(=O\)\[O-\]|N\(=O\)=O/i, severity: 'HIGH', patternHint: 'NO2', impact: 'Strong Ames mutagenicity / hepatotoxicity & reactive metabolite alert.' },
  { id: 'epoxide', name: 'Epoxide / Aziridine Ring', regex: /C1OC1|C1NC1/i, severity: 'HIGH', patternHint: '3-ring C-O-C / C-N-C', impact: 'Electrophilic DNA-alkylating alert (carcinogenicity & cytotoxicity).' },
  {
    id: 'dihydrofuran_epox',
    name: 'Dihydrofuran / Furan Bioactivation Motif',
    regex: /C\d+C=COC\d+|C1=COC1|c1ccoc1|c\d+oc\(=O\)/i,
    severity: 'HIGH',
    patternHint: 'C=C-O-C ring / coumarin-furan',
    impact: 'CYP1A2/3A4 exo-epoxidation risk forming DNA-adducting reactive metabolites (e.g., aflatoxin-like hepatocarcinogen).',
  },
  { id: 'michael', name: 'Michael Acceptor (α,β-Unsaturated Carbonyl)', regex: /C=CC\(=O\)|C\/C=C\/C\(=O\)|C\(=O\)C=C/i, severity: 'MODERATE', patternHint: 'C=C-C(=O)', impact: 'Thiol-reactive electrophile; PAINS / sensitization / HepG2 stress alert.' },
  {
    id: 'quinone',
    name: 'Quinone / Anthraquinone / β-Diketone Core',
    regex: /C\(=O\)C=CC\(=O\)|C\(=O\)c\d.*C\(=O\)c\d|C\(=O\)CC\(=O\)/,
    matchFn: (s) => {
      // Strip simple ester/acid carbonyls (OC(=O) / C(=O)O) so drugs like Aspirin do not false-positive as quinones
      const stripped = s.replace(/OC\(=O\)|C\(=O\)O/g, '');
      return /C\(=O\)C=CC\(=O\)|C\(=O\)c\d.*C\(=O\)c\d|C\(=O\)CC\(=O\)|C\(=O\).*C\(=O\)c/.test(stripped);
    },
    severity: 'MODERATE',
    patternHint: 'Quinone / Anthraquinone / β-Diketone',
    impact: 'Redox-cycling & reactive oxygen species (ROS) cardiotoxicity potential.',
  },
  {
    id: 'amine_ar',
    name: 'Primary Aromatic Amine / Aniline',
    regex: /Nc1ccc|c1ccc\(N\)|c1ccccc1N/,
    matchFn: (s) => {
      // Exclude acetanilide/benzanilide amides (C(=O)N-aryl) such as Acetaminophen
      const noAmide = s.replace(/C\(=O\)N[cC]/g, 'C(=O)_AMIDE_');
      return /(?:^|[^A-Za-z_])Nc\d+ccc|c\d+ccc\(N\)|c\d+ccccc\d+N/.test(noAmide);
    },
    severity: 'MODERATE',
    patternHint: 'Free Ar-NH2',
    impact: 'CYP activation may produce mutagenic hydroxylamines (amides excluded).',
  },
  { id: 'halogen', name: 'Polyhalogenated Motif', regex: /(Cl.*Cl)|(Br.*Br)|(F.*F.*F)/i, severity: 'LOW', patternHint: 'Multi-Halogen', impact: 'Higher lipophilicity, bioaccumulation & ecotoxicity persistence.' },
  { id: 'metal', name: 'Metal / Heavy-Element Core', regex: /\[(Ag|Au|Cu|Zn|Fe|Pt|Cd|Pb|Hg|As)\]/, severity: 'HIGH', patternHint: '[Metal]', impact: 'ROS generation, ion-leaching & long-term renal/hepatic accumulation.' },
  { id: 'hydrazine', name: 'Hydrazine / Azo Linkage', regex: /NN|N=N/, severity: 'HIGH', patternHint: '-N-N- / -N=N-', impact: 'Hepatotoxicity & potential mutagenic cleavage product alert.' },
  { id: 'phenol_polyp', name: 'Phenolic / Catechol Group', regex: /c\d+.*\(O\)/i, severity: 'LOW', patternHint: 'Ar-OH', impact: 'Phase II glucuronidation/sulfation; generally protective at low dose, oxidative at high dose.' },
];

export function scanSmilesAlerts(smiles: string): StructuralAlertHit[] {
  const s = smiles || '';
  const hits: StructuralAlertHit[] = [];
  for (const rule of STRUCTURAL_ALERTS) {
    const matched = rule.matchFn ? rule.matchFn(s) : rule.regex.test(s);
    if (matched && !(rule.exclude && rule.exclude.test(s))) {
      hits.push({ id: rule.id, name: rule.name, severity: rule.severity, patternHint: rule.patternHint, impact: rule.impact });
    }
  }
  return hits;
}

export function scoreToLevel(score: number): RiskLevel {
  if (score >= 60) return 'HIGH';
  if (score >= 34) return 'MODERATE';
  return 'LOW';
}

export function buildExcipientInstance(
  presetId: string,
  concPct?: number,
  dailyApiDoseMg = 250,
  route: AdministrationRoute = 'ORAL'
): FormulationExcipient {
  const p = EXCIPIENT_CATALOG.find((x) => x.id === presetId) || EXCIPIENT_CATALOG[0];
  const conc = concPct ?? p.defaultConcPct;
  const dailyDoseMg = Math.round(dailyApiDoseMg * (conc / 10));
  const ivLike = isIvLikeRoute(route);
  const limit = ivLike ? p.maxIvMgHint : p.maxOralMgHint;
  const ratio = limit > 0 ? dailyDoseMg / limit : 9;
  let riskLevel: RiskLevel = 'LOW';
  if (p.fdaIidStatus === 'RESTRICTED' || (ivLike && (p.carpaRisk || p.hemolysisRisk || limit === 0)) || (route === 'OCULAR' && p.id === 'sls') || ratio > 1.0) {
    riskLevel = 'HIGH';
  } else if (p.fdaIidStatus === 'CAUTION' || ratio > 0.5 || (route === 'OCULAR' && p.id === 'bak') || (route === 'INHALATION' && p.hemolysisRisk)) {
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
    biodegradable: true,
  };
}

export function evaluateCustomExcipient(
  exc: FormulationExcipient,
  route: AdministrationRoute,
  dailyApiDoseMg = 250
): FormulationExcipient {
  const dailyDoseMg = exc.dailyDoseMg > 0 ? exc.dailyDoseMg : Math.round(dailyApiDoseMg * (exc.concentrationPct / 10));
  const alerts = scanSmilesAlerts(exc.smiles || '');
  const highAlerts = alerts.filter((a) => a.severity === 'HIGH').length;
  const ivLike = isIvLikeRoute(route);

  let riskLevel: RiskLevel = 'MODERATE'; // NOVEL defaults to at least Moderate for safety honesty
  if (highAlerts > 0 || (ivLike && (exc.hemolysisRisk || exc.carpaRisk)) || exc.biodegradable === false) {
    riskLevel = 'HIGH';
  } else if (!exc.hemolysisRisk && !exc.carpaRisk && alerts.length === 0 && dailyDoseMg < 100) {
    riskLevel = 'LOW';
  }

  return {
    ...exc,
    dailyDoseMg,
    fdaIidStatus: 'NOVEL',
    riskLevel,
    isCustom: true,
    irritationNote:
      exc.irritationNote ||
      (alerts.length > 0
        ? `Custom ingredient triggered ${alerts.length} SMILES structural alert(s). Full ISO 10993 / ICH M3(R2) screening required.`
        : 'Novel custom ingredient with no FDA-IID precedent — wet-lab cytotoxicity & route-tolerance testing required.'),
  };
}

export function evaluateSoloIngredient(
  item: { type: 'api'; name: string; smiles: string; dailyDoseMg: number; apiRiskScore: number; alerts: StructuralAlertHit[] } | { type: 'excipient'; exc: FormulationExcipient },
  route: AdministrationRoute
): SoloIngredientReport {
  const ivLike = isIvLikeRoute(route);
  if (item.type === 'api') {
    return {
      id: 'solo-api',
      name: item.name,
      category: 'Active Pharmaceutical Ingredient (API)',
      fdaIidStatus: 'NOVEL',
      soloRiskScore: item.apiRiskScore,
      soloLevel: scoreToLevel(item.apiRiskScore),
      alerts: item.alerts,
      flags: [
        ...(item.alerts.some((a) => a.severity === 'HIGH') ? ['High-severity SMILES Alert'] : []),
        `Daily Dose: ${item.dailyDoseMg} mg`,
        `Route: ${getRouteMeta(route).label}`,
      ],
      routeNote: getRouteMeta(route).note,
      recommendedAssay: item.alerts.some((a) => a.id === 'nitro_ar' || a.id === 'epoxide')
        ? 'OECD TG 471 Ames + HepG2 cytotoxicity + hERG patch-clamp'
        : 'HepG2 MTT (ISO 10993-5) + OECD TG 423 acute screening',
    };
  }

  const e = item.exc;
  const alerts = e.smiles ? scanSmilesAlerts(e.smiles) : [];
  const highAlerts = alerts.filter((a) => a.severity === 'HIGH').length;
  const base = e.riskLevel === 'HIGH' ? 72 : e.riskLevel === 'MODERATE' ? 44 : 18;
  const soloScore = Math.max(8, Math.min(96, base + highAlerts * 12 + (ivLike && e.carpaRisk ? 10 : 0) + (e.biodegradable === false ? 14 : 0)));
  const flags: string[] = [];
  if (e.isCustom) flags.push('NOVEL / CUSTOM INGREDIENT');
  if (e.hemolysisRisk) flags.push('Hemolysis Alert');
  if (e.carpaRisk) flags.push('CARPA / Complement Alert');
  if (e.biodegradable === false) flags.push('Non-Biodegradable');
  if (flags.length === 0) flags.push('Generally Low-Alert Profile');

  return {
    id: e.id,
    name: e.name,
    category: e.category,
    fdaIidStatus: e.fdaIidStatus,
    soloRiskScore: soloScore,
    soloLevel: scoreToLevel(soloScore),
    alerts,
    flags,
    routeNote: `${e.irritationNote} (${getRouteMeta(route).label}: ${e.dailyDoseMg} mg/day)`,
    recommendedAssay: e.carpaRisk
      ? 'ISO/TS 10993-20 Complement Activation (SC5b-9) + ISO 10993-4 Hemolysis'
      : e.hemolysisRisk
        ? 'ISO 10993-4 Ex-Vivo Hemolysis Assay'
        : 'ISO 10993-5 Cytotoxicity (L929 / HepG2)',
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
  const ivLike = isIvLikeRoute(route);
  const clamp = (v: number) => Math.max(4, Math.min(96, Math.round(v)));

  const alerts = scanSmilesAlerts(s);
  const highAlertCount = alerts.filter((a) => a.severity === 'HIGH').length;
  const modAlertCount = alerts.filter((a) => a.severity === 'MODERATE').length;
  const hasMetal = alerts.some((a) => a.id === 'metal');
  const hasMichael = alerts.some((a) => a.id === 'michael');
  const hasNitroOrEpox = alerts.some(
    (a) => a.id === 'nitro_ar' || a.id === 'epoxide' || a.id === 'hydrazine' || a.id === 'dihydrofuran_epox'
  );
  const isAmine = /N/.test(s);
  const aromaticRings = (s.match(/c1|c2|c3/g) || []).length;
  const approxLogP = 1.6 + aromaticRings * 0.75 + (s.match(/Cl|Br|F/g) || []).length * 0.45 - (s.match(/O|N/g) || []).length * 0.14;
  const approxMw = Math.max(60, s.length * 9.5);

  const hergRiskBoost = m3HergDg !== undefined && m3HergDg !== null && m3HergDg <= -7.5 ? 24 : m3HergDg !== undefined && m3HergDg !== null && m3HergDg <= -6.2 ? 12 : 0;
  const offTargetBoost = m3BestDg !== undefined && m3BestDg !== null && m3BestDg <= -8.5 ? 10 : 0;

  const hepatoScore = clamp(24 + highAlertCount * 22 + modAlertCount * 10 + (approxLogP > 3.5 ? 14 : 0) + (hasMetal ? 26 : 0));
  const cardioScore = clamp(18 + hergRiskBoost + (approxLogP > 3.0 && isAmine ? 22 : 0) + (alerts.some((a) => a.id === 'quinone') ? 22 : 0));
  const neuroScore = clamp(16 + (approxLogP > 2.2 && approxLogP < 5.0 && approxMw < 450 ? 18 : 0) + (route === 'NASAL' ? 12 : 0) + (hasMetal ? 28 : 0) + modAlertCount * 6);
  const nephroScore = clamp(20 + (hasMetal ? 34 : 0) + highAlertCount * 16 + (aromaticRings >= 3 ? 12 : 0));
  const respiScore = clamp(18 + (route === 'INHALATION' ? 22 : 0) + (hasMetal ? 28 : 0) + (hasMichael ? 14 : 0));

  const mutaScore = clamp(12 + (hasNitroOrEpox ? 58 : 0) + (alerts.some((a) => a.id === 'amine_ar') ? 28 : 0) + (hasMichael ? 16 : 0));
  const carcinoScore = clamp(14 + (hasNitroOrEpox ? 46 : 0) + (hasMetal ? 32 : 0) + modAlertCount * 10);
  const cytoScore = clamp(20 + highAlertCount * 24 + (alerts.some((a) => a.id === 'quinone') ? 26 : 0) + (hasMichael ? 14 : 0));
  const immunoScore = clamp(18 + (hasMetal ? 24 : 0) + (route === 'ID' ? 14 : 0) + modAlertCount * 10 + offTargetBoost);
  const bbbScore = clamp(approxLogP > 1.8 && approxLogP < 4.5 && approxMw < 480 ? 64 : 26);
  const ecoScore = clamp(22 + (hasMetal ? 48 : 0) + (approxLogP > 4.0 ? 22 : 0) + (alerts.some((a) => a.id === 'halogen') ? 24 : 0));
  const clinicalScore = clamp(18 + highAlertCount * 22 + (cardioScore > 55 ? 16 : 0) + (hepatoScore > 55 ? 16 : 0));
  const nutriScore = clamp(12 + highAlertCount * 18 + (route === 'ORAL' && nano.dailyApiDoseMg > 500 ? 14 : 0));

  const endpoints: ToxEndpointRow[] = [
    { id: 'hepato', category: 'Organ', label: 'Hepatotoxicity (DILI)', shortCode: 'DILI', score: hepatoScore, level: scoreToLevel(hepatoScore), provenance: 'COMPUTED_ALERT', rationale: 'Lipophilicity + reactive metabolite alerts.', wetLabAssay: 'HepG2 MTT/ATP + Primary Hepatocyte ALT/AST' },
    { id: 'cardio', category: 'Organ', label: 'Cardiotoxicity (hERG)', shortCode: 'hERG', score: cardioScore, level: scoreToLevel(cardioScore), provenance: hergRiskBoost > 0 ? 'M3_DOCKING_LINK' : 'ESTIMATED_HEURISTIC', rationale: hergRiskBoost > 0 ? `Linked M3 docking ΔG=${m3HergDg} kcal/mol.` : 'Basic amine + cLogP / quinone ROS screening.', wetLabAssay: 'hERG Patch-Clamp (IC50 > 10 μM target)' },
    { id: 'neuro', category: 'Organ', label: 'Neurotoxicity', shortCode: 'NEURO', score: neuroScore, level: scoreToLevel(neuroScore), provenance: 'ESTIMATED_HEURISTIC', rationale: route === 'NASAL' ? 'Elevated nose-to-brain CNS transport potential.' : 'BBB access likelihood + metal/reactive alerts.', wetLabAssay: 'SH-SY5Y viability / Zebrafish locomotor assay' },
    { id: 'nephro', category: 'Organ', label: 'Nephrotoxicity', shortCode: 'NEPHRO', score: nephroScore, level: scoreToLevel(nephroScore), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Heavy-element & high-MW renal clearance stress.', wetLabAssay: 'HK-2 renal tubular assay / BUN & Creatinine' },
    { id: 'respi', category: 'Organ', label: 'Respiratory Toxicity', shortCode: 'RESPI', score: respiScore, level: scoreToLevel(respiScore), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Route exposure + electrophilic / metallic irritation.', wetLabAssay: 'A549 epithelial barrier / Bronchoalveolar LDH' },
    { id: 'muta', category: 'Endpoint', label: 'Mutagenicity (Ames)', shortCode: 'AMES', score: mutaScore, level: scoreToLevel(mutaScore), provenance: 'COMPUTED_ALERT', rationale: hasNitroOrEpox ? 'High-severity DNA-reactive alert detected.' : 'No nitro/epoxide/hydrazine alert found.', wetLabAssay: 'OECD TG 471 Ames Salmonella TA98/TA100' },
    { id: 'carcino', category: 'Endpoint', label: 'Carcinogenicity', shortCode: 'CARC', score: carcinoScore, level: scoreToLevel(carcinoScore), provenance: 'COMPUTED_ALERT', rationale: 'Genotoxic alert + chronic redox burden proxy.', wetLabAssay: 'Micronucleus OECD 487 / Long-term bioassay' },
    { id: 'cyto', category: 'Endpoint', label: 'Cytotoxicity', shortCode: 'CYTO', score: cytoScore, level: scoreToLevel(cytoScore), provenance: 'COMPUTED_ALERT', rationale: 'Electrophilic / ROS structural load.', wetLabAssay: 'ISO 10993-5 L929 / HepG2 IC50' },
    { id: 'immuno', category: 'Endpoint', label: 'Immunotoxicity', shortCode: 'IMMUNO', score: immunoScore, level: scoreToLevel(immunoScore), provenance: 'ESTIMATED_HEURISTIC', rationale: route === 'ID' ? 'High dermal dendritic sensitization risk.' : 'B/T-cell reactivity & off-target sensitization proxy.', wetLabAssay: 'PBMC cytokine release (IL-6 / TNF-α)' },
    { id: 'bbb', category: 'Endpoint', label: 'BBB Penetration', shortCode: 'BBB', score: bbbScore, level: scoreToLevel(bbbScore), provenance: 'ESTIMATED_HEURISTIC', rationale: `Approx cLogP=${approxLogP.toFixed(1)}, MW≈${Math.round(approxMw)}.`, wetLabAssay: 'PAMPA-BBB / MDCK-MDR1 permeability' },
    { id: 'eco', category: 'Endpoint', label: 'Ecotoxicity', shortCode: 'ECO', score: ecoScore, level: scoreToLevel(ecoScore), provenance: 'COMPUTED_ALERT', rationale: 'Persistence from lipophilicity/halogen/metal content.', wetLabAssay: 'Zebrafish embryo acute toxicity (OECD 236)' },
    { id: 'clinical', category: 'Endpoint', label: 'Clinical Toxicity Flag', shortCode: 'CLIN', score: clinicalScore, level: scoreToLevel(clinicalScore), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Combined DILI + hERG + severe alert risk.', wetLabAssay: 'Preclinical 2-species safety pharmacology' },
    { id: 'nutri', category: 'Endpoint', label: 'Nutritional / GI Tolerance', shortCode: 'GI/NUT', score: nutriScore, level: scoreToLevel(nutriScore), provenance: 'ESTIMATED_HEURISTIC', rationale: 'Oral dose burden & mucosal reactivity.', wetLabAssay: 'Caco-2 TEER mucosal integrity assay' },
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

  let ghsClass: 1 | 2 | 3 | 4 | 5 | 6 = 5;
  let ld50Range = '2,000 – 5,000 mg/kg';
  if (apiRiskScore >= 76) { ghsClass = 2; ld50Range = '5 – 50 mg/kg'; }
  else if (apiRiskScore >= 62) { ghsClass = 3; ld50Range = '50 – 300 mg/kg'; }
  else if (apiRiskScore >= 46) { ghsClass = 4; ld50Range = '300 – 2,000 mg/kg'; }
  else if (apiRiskScore >= 28) { ghsClass = 5; ld50Range = '2,000 – 5,000 mg/kg'; }
  else { ghsClass = 6; ld50Range = '> 5,000 mg/kg'; }

  const excHigh = excipients.filter((e) => e.riskLevel === 'HIGH').length;
  const excMod = excipients.filter((e) => e.riskLevel === 'MODERATE').length;
  const hasCarpa = excipients.some((e) => e.carpaRisk) && ivLike;
  const hasHemolysisExc = excipients.some((e) => e.hemolysisRisk) && ivLike;
  const formulationRiskScore = excipients.length === 0
    ? 8
    : clamp(14 + excHigh * 26 + excMod * 12 + (hasCarpa ? 18 : 0) + (hasHemolysisExc ? 16 : 0));

  const cMeta = CARRIER_META[nano.carrierType];
  const isNano = cMeta.isNano;

  let sizeScore = 10;
  let sizeMech = isNano ? '' : 'Conventional dosage form — no nanoscale size-regime hazard.';
  let sizeMit = isNano ? '' : 'Standard pharmacopeial dissolution & impurity controls apply.';
  if (isNano) {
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
      sizeScore = ivLike ? 48 : 26;
      sizeMech = '300–500 nm: accelerated splenic filtration & macrophage uptake.';
      sizeMit = 'Optimize homogenization/sonication to target <250 nm for IV.';
    } else {
      sizeScore = ivLike ? 92 : 36;
      sizeMech = ivLike ? '>500 nm IV: HIGH capillary embolism & microvascular occlusion risk!' : '>500 nm: rapid clearance / coarse dispersion.';
      sizeMit = 'Do NOT administer IV above 500 nm; reduce size or filter sterilize.';
    }
  }

  let zetaScore = 10;
  let zetaMech = isNano ? '' : 'Conventional dosage form.';
  let zetaMit = isNano ? '' : 'Monitor pH/osmolarity instead of zeta potential.';
  if (isNano) {
    if (nano.zetaPotentialMv > 30) {
      zetaScore = ivLike ? 86 : 58;
      zetaMech = `Strongly cationic (+${nano.zetaPotentialMv} mV): membrane disruption → hemolysis, platelet aggregation & CARPA.`;
      zetaMit = 'Shift surface charge toward anionic (-20 to -35 mV) or PEGylate.';
    } else if (nano.zetaPotentialMv > 10) {
      zetaScore = 44;
      zetaMech = `Moderately cationic (+${nano.zetaPotentialMv} mV): mucoadhesion benefit with mild membrane stress.`;
      zetaMit = 'Run ISO 10993-4 hemolysis test if parenteral.';
    } else if (nano.zetaPotentialMv >= -10) {
      zetaScore = 36;
      zetaMech = `Near-neutral (${nano.zetaPotentialMv} mV): aggregation & protein corona instability risk.`;
      zetaMit = 'Add steric stabilizer (PEG / Poloxamer) or tune zeta below -20 mV.';
    } else {
      zetaScore = 14;
      zetaMech = `Anionic (${nano.zetaPotentialMv} mV): favorable colloidal stability & lower hemolysis risk.`;
      zetaMit = 'Routine serum stability check recommended.';
    }
  }

  const pdiScore = !isNano ? 10 : nano.pdi <= 0.2 ? 12 : nano.pdi <= 0.3 ? 32 : 68;
  const compScore = !isNano ? cMeta.baseScore + 6 : clamp(cMeta.baseScore + (!nano.biodegradable ? 34 : 0) - (nano.pegylated && ivLike ? 8 : 0));

  const nanoFactors: NanoFactorCard[] = [
    { id: 'size', label: 'Particle Size Regime', valueLabel: isNano ? `${nano.particleSizeNm} nm` : 'Conventional', level: scoreToLevel(sizeScore), score: sizeScore, mechanism: sizeMech, mitigation: sizeMit },
    { id: 'zeta', label: 'Zeta Potential / Charge', valueLabel: isNano ? `${nano.zetaPotentialMv >= 0 ? '+' : ''}${nano.zetaPotentialMv} mV` : 'N/A', level: scoreToLevel(zetaScore), score: zetaScore, mechanism: zetaMech, mitigation: zetaMit },
    { id: 'pdi', label: 'Polydispersity (PDI)', valueLabel: isNano ? nano.pdi.toFixed(2) : 'N/A', level: scoreToLevel(pdiScore), score: pdiScore, mechanism: !isNano ? 'Non-nano dosage form.' : nano.pdi <= 0.2 ? 'Monodisperse population — predictable safety.' : nano.pdi <= 0.3 ? 'Moderately broad size spread.' : 'Polydisperse (>0.30) — unpredictable biodistribution.', mitigation: 'Refine sonication / homogenization cycles.' },
    { id: 'comp', label: 'Matrix & Biodegradability', valueLabel: nano.carrierType === 'CUSTOM_CARRIER' && nano.customCarrierName ? nano.customCarrierName : cMeta.label, level: scoreToLevel(compScore), score: compScore, mechanism: `${cMeta.note}${nano.pegylated ? ' PEG stealth reduces opsonization.' : ''}`, mitigation: nano.biodegradable ? 'Confirm degradation products are non-toxic.' : 'Chronic persistence & ROS assay required!' },
  ];

  const inhalationPersistBoost = route === 'INHALATION' && isNano && !nano.biodegradable ? 22 : 0;
  const metalPersistBoost = hasMetal && isNano && !nano.biodegradable ? 14 : 0;
  const nanoRiskScore = !isNano
    ? clamp(cMeta.baseScore + 6)
    : clamp(sizeScore * 0.28 + zetaScore * 0.26 + pdiScore * 0.12 + compScore * 0.34 + inhalationPersistBoost + metalPersistBoost);

  // Dose, frequency, duration exposure burden (mg/kg/day log-scaled)
  const weightKg = Math.max(10, nano.patientWeightKg || 70);
  const mgPerKgDay = Math.max(0, (nano.dailyApiDoseMg || 0) / weightKg);
  const freqAdj =
    nano.dosingFrequency === 'SINGLE' ? -3
    : nano.dosingFrequency === 'WEEKLY' ? -2
    : nano.dosingFrequency === 'BID' ? 2
    : nano.dosingFrequency === 'TID' ? 4
    : nano.dosingFrequency === 'QID' ? 5
    : 0;
  const durAdj =
    nano.exposureDuration === 'CHRONIC' ? 7
    : nano.exposureDuration === 'SUBACUTE' ? 3
    : 0;
  const doseBurden = mgPerKgDay > 0 ? Math.min(20, Math.round(Math.log10(1 + mgPerKgDay) * 11)) : 0;
  const overdosePenalty = mgPerKgDay >= 500 ? 28 : mgPerKgDay >= 200 ? 18 : mgPerKgDay >= 70 ? 10 : 0;
  const exposureAdj = Math.max(0, doseBurden + freqAdj + durAdj);

  // Deterministic Risk Contributor Breakdown (%)
  const wApi = apiRiskScore * (isNano ? 0.44 : 0.65);
  const wExc = formulationRiskScore * (isNano ? 0.26 : 0.25);
  const wNano = nanoRiskScore * (isNano ? 0.30 : 0.10);
  const wSum = Math.max(1, wApi + wExc + wNano);
  const apiPct = Math.round((wApi / wSum) * 100);
  const excipientsPct = Math.round((wExc / wSum) * 100);
  const nanoPct = Math.max(0, 100 - apiPct - excipientsPct);

  const stealthBuffer = isNano && nano.biodegradable && nano.zetaPotentialMv < -10 && nano.particleSizeNm >= 60 && nano.particleSizeNm <= 280 ? -10 : 0;

  const organScores = {
    liver: { api: hepatoScore, formulated: clamp(hepatoScore + (isNano && nano.particleSizeNm >= 100 && nano.particleSizeNm <= 300 ? 6 : 0) + (!nano.biodegradable ? 14 : 0) + stealthBuffer) },
    heart: { api: cardioScore, formulated: clamp(cardioScore + (hasCarpa ? 14 : 0) + (isNano && nano.zetaPotentialMv > 30 && ivLike ? 12 : 0) + stealthBuffer) },
    brain: { api: neuroScore, formulated: clamp(neuroScore + (isNano && nano.particleSizeNm < 80 ? 12 : 0) + (hasMetal ? 10 : 0)) },
    kidney: { api: nephroScore, formulated: clamp(nephroScore + (isNano && nano.particleSizeNm < 20 ? 18 : 0) + (hasMetal ? 12 : 0)) },
    lung: { api: respiScore, formulated: clamp(respiScore + (route === 'INHALATION' && !nano.biodegradable ? 24 : 0) + (ivLike && isNano && nano.particleSizeNm > 500 ? 28 : 0)) },
  };

  const rawComposite = wApi + wExc + wNano + exposureAdj * 0.45 + overdosePenalty;
  const severeNanoFloor = isNano && !nano.biodegradable && (hasMetal || route === 'INHALATION') ? Math.round(nanoRiskScore * 0.8) : 0;
  const compositeRiskScore = clamp(Math.max(rawComposite, severeNanoFloor));

  const checklist: Module4Assessment['wet_lab_checklist'] = [
    { assay: 'Acute Oral Toxicity (Up-and-Down / Fixed Dose)', standard: 'OECD TG 423 / 425', priority: ghsClass <= 3 ? 'HIGH' : 'MODERATE', reason: `Verify estimated GHS Class ${ghsClass} (${ld50Range}).` },
    { assay: 'Cytotoxicity (HepG2 / L929 MTT or ATP)', standard: 'ISO 10993-5', priority: cytoScore >= 50 || !nano.biodegradable ? 'HIGH' : 'MODERATE', reason: 'Screen direct API + carrier cellular viability.' },
  ];
  if (mutaScore >= 34) checklist.push({ assay: 'Bacterial Reverse Mutation (Ames Test)', standard: 'OECD TG 471', priority: mutaScore >= 60 ? 'HIGH' : 'MODERATE', reason: 'Triggered by DNA-reactive / mutagenic structural alerts.' });
  if (cardioScore >= 40) checklist.push({ assay: 'hERG Potassium Channel Patch-Clamp', standard: 'ICH S7B', priority: cardioScore >= 60 ? 'HIGH' : 'MODERATE', reason: 'Evaluate QT prolongation liability.' });
  if (ivLike || (isNano && (nano.zetaPotentialMv > 20 || hasHemolysisExc))) {
    checklist.push({ assay: 'Ex-Vivo Hemolysis & Platelet Aggregation', standard: 'ISO 10993-4', priority: 'HIGH', reason: 'Mandatory for parenteral/cationic or surfactant-rich carriers.' });
  }
  if (hasCarpa || nano.pegylated) {
    checklist.push({ assay: 'Complement Activation (SC5b-9 / C3a ELISA)', standard: 'ISO/TS 10993-20', priority: hasCarpa ? 'HIGH' : 'MODERATE', reason: 'Detect CARPA hypersensitivity / anti-PEG response.' });
  }
  if (route === 'OCULAR') {
    checklist.push({ assay: 'Bovine Corneal Opacity & Permeability (BCOP)', standard: 'OECD TG 437', priority: 'HIGH', reason: 'Required to confirm ocular tolerance & preservative safety.' });
  }
  if (route === 'TOPICAL' || route === 'TRANSDERMAL') {
    checklist.push({ assay: 'Reconstructed Human Epidermis (RhE) Irritation', standard: 'OECD TG 439', priority: 'MODERATE', reason: 'Check dermal irritation & sensitization potential.' });
  }
  if (route === 'INHALATION') {
    checklist.push({ assay: 'Pulmonary Macrophage / A549 ROS & LDH', standard: 'OECD TG 412 / 413', priority: 'HIGH', reason: 'Evaluate alveolar persistence & oxidative stress.' });
  }
  if (excipients.some((e) => e.isCustom)) {
    checklist.push({ assay: 'Novel Excipient Full Qualification Package', standard: 'ICH M3(R2) / FDA IID', priority: 'HIGH', reason: 'Custom/unlisted ingredient(s) added without FDA-IID precedent.' });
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
    risk_contributors: { apiPct, excipientsPct, nanoPct },
    alerts,
    endpoints,
    nano_factors: nanoFactors,
    organ_scores: organScores,
    wet_lab_checklist: checklist,
    locked_for_downstream: false,
  };
}
