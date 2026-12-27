import type { TargetPanelRecord } from '../../types/module3';

export interface AtlasReceptor {
  gene: string;
  name: string;
  uniprot_id: string;
  pdb_or_af_id: string;
  structure_source: 'CO_CRYSTAL' | 'EXPERIMENTAL_PDB' | 'ALPHAFOLD_DB';
  resolution_a?: number;
  center_xyz: [number, number, number];
  box_size_xyz: [number, number, number];
  residues: string[];
  role: string;
}

export interface HumanAtlasNode {
  id: string;
  index: number;
  name: string;
  kind: 'ORGAN' | 'CELL';
  system: string;
  color: string;
  pos3d: [number, number, number]; // normalized coordinates for 3D body model
  radius: number;
  diseases: string[];
  pathway: string;
  enrichmentNegLogP: number; // for Panel E bubble plot
  umapCenter: [number, number]; // for Panel D scatter cluster
  receptors: AtlasReceptor[];
}

export const HUMAN_ATLAS_NODES: HumanAtlasNode[] = [
  // 1–18: Tissue / Organ Atlas
  {
    id: 'adipose',
    index: 1,
    name: 'Adipose Tissue',
    kind: 'ORGAN',
    system: 'Endocrine / Metabolic',
    color: '#60a5fa',
    pos3d: [0.42, 0.25, 0.14],
    radius: 7,
    diseases: ['Obesity', 'Insulin resistance', 'Type 2 diabetes', 'Metabolic syndrome'],
    pathway: 'Lipid storage & adipokine signaling',
    enrichmentNegLogP: 11.4,
    umapCenter: [0.16, 0.72],
    receptors: [
      { gene: 'PPARG', name: 'PPAR-gamma', uniprot_id: 'P37231', pdb_or_af_id: '2PRG', structure_source: 'CO_CRYSTAL', resolution_a: 2.3, center_xyz: [50.2, -37.8, 19.5], box_size_xyz: [20, 20, 20], residues: ['HIS323', 'HIS449', 'TYR473', 'CYS285', 'SER289'], role: 'Insulin sensitizer nuclear receptor' },
      { gene: 'ADIPOQ', name: 'Adiponectin receptor 1', uniprot_id: 'Q96A54', pdb_or_af_id: '3WXV', structure_source: 'EXPERIMENTAL_PDB', resolution_a: 2.9, center_xyz: [2.1, 14.5, -6.3], box_size_xyz: [22, 22, 22], residues: ['HIS191', 'HIS337', 'ASP208', 'HIS341'], role: 'Fatty acid oxidation signaling' },
    ],
  },
  {
    id: 'aorta',
    index: 2,
    name: 'Aorta / Artery',
    kind: 'ORGAN',
    system: 'Cardiovascular',
    color: '#ef4444',
    pos3d: [0.02, 0.92, 0.12],
    radius: 7,
    diseases: ['Atherosclerosis', 'Hypertension', 'Thrombosis', 'Vascular inflammation'],
    pathway: 'Vascular tone & endothelial signaling',
    enrichmentNegLogP: 14.2,
    umapCenter: [0.35, 0.80],
    receptors: [
      { gene: 'ACE', name: 'Angiotensin-converting enzyme', uniprot_id: 'P12821', pdb_or_af_id: '1O86', structure_source: 'CO_CRYSTAL', resolution_a: 2.0, center_xyz: [43.8, 38.2, 46.5], box_size_xyz: [20, 20, 20], residues: ['HIS383', 'GLU384', 'HIS387', 'GLU411', 'TYR523'], role: 'Blood pressure regulation' },
      { gene: 'AGTR1', name: 'Angiotensin II receptor 1', uniprot_id: 'P30556', pdb_or_af_id: '4YAY', structure_source: 'CO_CRYSTAL', resolution_a: 2.9, center_xyz: [-18.2, 9.6, 33.4], box_size_xyz: [22, 22, 22], residues: ['ARG167', 'TYR35', 'TRP84', 'ASP281'], role: 'Vasoconstriction GPCR' },
    ],
  },
  {
    id: 'bonemarrow',
    index: 3,
    name: 'Bone Marrow',
    kind: 'ORGAN',
    system: 'Immune / Hematopoietic',
    color: '#38bdf8',
    pos3d: [-0.46, -0.58, 0.08],
    radius: 7,
    diseases: ['Leukemia', 'Anemia', 'Myeloma', 'Immunodeficiency'],
    pathway: 'Immune system development',
    enrichmentNegLogP: 26.8,
    umapCenter: [0.56, 0.65],
    receptors: [
      { gene: 'BTK', name: 'Bruton tyrosine kinase', uniprot_id: 'Q06187', pdb_or_af_id: '5P9J', structure_source: 'CO_CRYSTAL', resolution_a: 1.08, center_xyz: [16.8, 12.1, -9.2], box_size_xyz: [20, 20, 20], residues: ['CYS481', 'MET477', 'GLU475', 'THR474', 'LYS430'], role: 'B-cell hematologic malignancy kinase' },
      { gene: 'JAK2', name: 'Janus kinase 2', uniprot_id: 'O60674', pdb_or_af_id: '3KRR', structure_source: 'CO_CRYSTAL', resolution_a: 1.8, center_xyz: [6.4, 24.3, 18.0], box_size_xyz: [20, 20, 20], residues: ['LEU932', 'GLU930', 'MET929', 'ASP994'], role: 'Cytokine/hematopoiesis signaling' },
    ],
  },
  {
    id: 'brain',
    index: 4,
    name: 'Brain',
    kind: 'ORGAN',
    system: 'CNS / Nervous',
    color: '#a78bfa',
    pos3d: [0.0, 1.56, 0.05],
    radius: 10.5,
    diseases: ['Alzheimer’s', 'Parkinson’s', 'Epilepsy', 'Depression', 'Glioblastoma', 'Neuroinflammation'],
    pathway: 'Synaptic signaling & neuron differentiation',
    enrichmentNegLogP: 34.5,
    umapCenter: [0.78, 0.30],
    receptors: [
      { gene: 'ACHE', name: 'Acetylcholinesterase', uniprot_id: 'P22303', pdb_or_af_id: '4EY7', structure_source: 'CO_CRYSTAL', resolution_a: 2.35, center_xyz: [-14.1, -43.8, 27.6], box_size_xyz: [20, 20, 20], residues: ['SER203', 'HIS447', 'TRP86', 'TYR337', 'PHE295'], role: 'Cholinergic Alzheimer’s target' },
      { gene: 'BACE1', name: 'Beta-secretase 1', uniprot_id: 'P56817', pdb_or_af_id: '2ZJM', structure_source: 'CO_CRYSTAL', resolution_a: 2.1, center_xyz: [24.2, 41.9, 13.7], box_size_xyz: [20, 20, 20], residues: ['ASP32', 'ASP228', 'TYR71', 'THR231'], role: 'Amyloid-beta protease' },
    ],
  },
  {
    id: 'colon',
    index: 5,
    name: 'Colon',
    kind: 'ORGAN',
    system: 'GI / Digestive',
    color: '#d6b48c',
    pos3d: [0.04, 0.16, 0.18],
    radius: 8,
    diseases: ['IBD', 'Ulcerative colitis', 'Crohn’s disease', 'Colorectal cancer'],
    pathway: 'Mucosal barrier & inflammatory signaling',
    enrichmentNegLogP: 18.6,
    umapCenter: [0.46, 0.18],
    receptors: [
      { gene: 'PTGS2', name: 'COX-2 (Inflammation)', uniprot_id: 'P35354', pdb_or_af_id: '3LN1', structure_source: 'CO_CRYSTAL', resolution_a: 2.4, center_xyz: [30.8, -22.3, -16.5], box_size_xyz: [20, 20, 20], residues: ['HIS90', 'ARG120', 'TYR355', 'VAL523', 'ARG513', 'SER530'], role: 'Prostaglandin mucosal inflammation' },
      { gene: 'NR3C1', name: 'Glucocorticoid receptor', uniprot_id: 'P04150', pdb_or_af_id: '1M2Z', structure_source: 'CO_CRYSTAL', resolution_a: 2.5, center_xyz: [23.4, 2.8, 30.1], box_size_xyz: [20, 20, 20], residues: ['ASN564', 'GLN642', 'ARG611', 'GLN570'], role: 'Anti-inflammatory transcription factor' },
    ],
  },
  {
    id: 'heart',
    index: 6,
    name: 'Heart',
    kind: 'ORGAN',
    system: 'Cardiovascular',
    color: '#f43f5e',
    pos3d: [0.10, 0.80, 0.22],
    radius: 9,
    diseases: ['Heart failure', 'Arrhythmia', 'Myocardial infarction', 'Hypertension'],
    pathway: 'Cardiac muscle contraction',
    enrichmentNegLogP: 12.9,
    umapCenter: [0.30, 0.45],
    receptors: [
      { gene: 'ADRB1', name: 'Beta-1 adrenergic receptor', uniprot_id: 'P08588', pdb_or_af_id: '7BVQ', structure_source: 'CO_CRYSTAL', resolution_a: 2.6, center_xyz: [-15.2, 8.7, 29.4], box_size_xyz: [22, 22, 22], residues: ['ASP121', 'SER211', 'ASN329', 'PHE307'], role: 'Beta-blocker cardiac GPCR' },
      { gene: 'KCNH2', name: 'hERG potassium channel', uniprot_id: 'Q12809', pdb_or_af_id: '5VA1', structure_source: 'EXPERIMENTAL_PDB', resolution_a: 3.8, center_xyz: [0.0, 0.0, 12.0], box_size_xyz: [24, 24, 24], residues: ['TYR652', 'PHE656', 'THR623', 'SER624'], role: 'Cardiac QT off-target safety check' },
    ],
  },
  {
    id: 'kidney',
    index: 7,
    name: 'Kidney',
    kind: 'ORGAN',
    system: 'Renal',
    color: '#fb923c',
    pos3d: [-0.24, 0.36, -0.10],
    radius: 7.5,
    diseases: ['CKD', 'Diabetic nephropathy', 'Hypertension', 'Renal fibrosis'],
    pathway: 'Anion transport & filtration',
    enrichmentNegLogP: 16.4,
    umapCenter: [0.58, 0.48],
    receptors: [
      { gene: 'SLC5A2', name: 'SGLT2 transporter', uniprot_id: 'P31639', pdb_or_af_id: '7VSI', structure_source: 'CO_CRYSTAL', resolution_a: 2.95, center_xyz: [45.0, 32.0, 18.0], box_size_xyz: [22, 22, 22], residues: ['HIS80', 'TYR290', 'GLN457', 'ASN75'], role: 'Renal glucose reabsorption inhibitor' },
      { gene: 'CA2', name: 'Carbonic anhydrase II', uniprot_id: 'P00918', pdb_or_af_id: '3HS4', structure_source: 'CO_CRYSTAL', resolution_a: 1.1, center_xyz: [-5.1, 2.3, 15.2], box_size_xyz: [20, 20, 20], residues: ['HIS94', 'HIS96', 'HIS119', 'THR199'], role: 'Diuretic & acid-base enzyme' },
    ],
  },
  {
    id: 'liver',
    index: 8,
    name: 'Liver',
    kind: 'ORGAN',
    system: 'Hepatic / Metabolic',
    color: '#c084fc',
    pos3d: [-0.20, 0.52, 0.20],
    radius: 9.5,
    diseases: ['NAFLD / NASH', 'Hepatitis', 'Liver fibrosis', 'Hypercholesterolemia', 'Hepatotoxicity'],
    pathway: 'Xenobiotic catabolic & small molecule metabolism',
    enrichmentNegLogP: 132.0,
    umapCenter: [0.18, 0.55],
    receptors: [
      { gene: 'CYP3A4', name: 'Cytochrome P450 3A4', uniprot_id: 'P08684', pdb_or_af_id: '1TQN', structure_source: 'EXPERIMENTAL_PDB', resolution_a: 2.05, center_xyz: [-19.4, -23.1, -13.8], box_size_xyz: [22, 22, 22], residues: ['HEM', 'ARG105', 'SER119', 'PHE304', 'ALA305'], role: 'Major drug-metabolizing enzyme (~50% APIs)' },
      { gene: 'HMGCR', name: 'HMG-CoA reductase', uniprot_id: 'P04035', pdb_or_af_id: '1HWK', structure_source: 'CO_CRYSTAL', resolution_a: 2.22, center_xyz: [10.4, -9.2, 6.8], box_size_xyz: [20, 20, 20], residues: ['GLU559', 'ASP690', 'LYS691', 'ARG590'], role: 'Statin cholesterol-lowering target' },
    ],
  },
  {
    id: 'lung',
    index: 9,
    name: 'Lung',
    kind: 'ORGAN',
    system: 'Pulmonary / Respiratory',
    color: '#72dce5',
    pos3d: [-0.24, 0.84, 0.14],
    radius: 9.5,
    diseases: ['Asthma', 'COPD', 'Lung cancer (NSCLC)', 'COVID-19', 'Pulmonary fibrosis'],
    pathway: 'Airway signaling & gas exchange',
    enrichmentNegLogP: 19.2,
    umapCenter: [0.64, 0.55],
    receptors: [
      { gene: 'EGFR', name: 'EGFR tyrosine kinase', uniprot_id: 'P00533', pdb_or_af_id: '1M17', structure_source: 'CO_CRYSTAL', resolution_a: 2.6, center_xyz: [22.0, 0.2, 52.8], box_size_xyz: [20, 20, 20], residues: ['MET769', 'THR766', 'LYS721', 'ASP831'], role: 'NSCLC oncology kinase target' },
      { gene: 'ADRB2', name: 'Beta-2 adrenergic receptor', uniprot_id: 'P07550', pdb_or_af_id: '2RH1', structure_source: 'CO_CRYSTAL', resolution_a: 2.4, center_xyz: [-34.6, 5.4, 7.6], box_size_xyz: [22, 22, 22], residues: ['ASP113', 'SER203', 'SER207', 'ASN312'], role: 'Bronchodilator GPCR (Asthma/COPD)' },
    ],
  },
  {
    id: 'muscle',
    index: 10,
    name: 'Skeletal Muscle',
    kind: 'ORGAN',
    system: 'Musculoskeletal',
    color: '#92400e',
    pos3d: [-0.52, 0.72, 0.10],
    radius: 7,
    diseases: ['Sarcopenia', 'Myopathy', 'Type 2 diabetes', 'Muscle wasting'],
    pathway: 'Skeletal muscle contraction',
    enrichmentNegLogP: 11.2,
    umapCenter: [0.22, 0.34],
    receptors: [
      { gene: 'AMPK', name: 'AMP-activated protein kinase', uniprot_id: 'Q13131', pdb_or_af_id: '4CFF', structure_source: 'CO_CRYSTAL', resolution_a: 3.9, center_xyz: [12.0, 4.0, -8.0], box_size_xyz: [22, 22, 22], residues: ['ARG83', 'SER108', 'LYS29', 'VAL96'], role: 'Energy metabolism master switch' },
    ],
  },
  {
    id: 'nerve',
    index: 11,
    name: 'Peripheral Nerve',
    kind: 'ORGAN',
    system: 'CNS / Nervous',
    color: '#fb7185',
    pos3d: [0.46, -0.35, 0.08],
    radius: 6.5,
    diseases: ['Neuropathic pain', 'Neuralgia', 'Diabetic neuropathy'],
    pathway: 'Ion channel action potential propagation',
    enrichmentNegLogP: 17.8,
    umapCenter: [0.70, 0.28],
    receptors: [
      { gene: 'SCN9A', name: 'Nav1.7 sodium channel', uniprot_id: 'Q15858', pdb_or_af_id: '7W9K', structure_source: 'EXPERIMENTAL_PDB', resolution_a: 2.2, center_xyz: [130.5, 130.1, 128.8], box_size_xyz: [22, 22, 22], residues: ['ARG1608', 'ASP1586', 'PHE1737', 'TYR1744'], role: 'Non-opioid pain channel target' },
    ],
  },
  {
    id: 'ovary',
    index: 12,
    name: 'Ovary / Reproductive',
    kind: 'ORGAN',
    system: 'Reproductive',
    color: '#e879f9',
    pos3d: [0.14, 0.00, 0.14],
    radius: 6,
    diseases: ['Ovarian cancer', 'PCOS', 'Endometriosis', 'Breast cancer'],
    pathway: 'Steroid hormone signaling',
    enrichmentNegLogP: 9.8,
    umapCenter: [0.42, 0.62],
    receptors: [
      { gene: 'ESR1', name: 'Estrogen receptor alpha', uniprot_id: 'P03372', pdb_or_af_id: '3ERT', structure_source: 'CO_CRYSTAL', resolution_a: 1.9, center_xyz: [30.2, -1.5, 24.4], box_size_xyz: [20, 20, 20], residues: ['GLU353', 'ARG394', 'HIS524', 'ASP351'], role: 'Hormone-responsive nuclear receptor' },
    ],
  },
  {
    id: 'pancreas',
    index: 13,
    name: 'Pancreas',
    kind: 'ORGAN',
    system: 'Endocrine / Metabolic',
    color: '#f472b6',
    pos3d: [0.08, 0.42, 0.08],
    radius: 6.5,
    diseases: ['Type 2 diabetes', 'Type 1 diabetes', 'Pancreatitis', 'Pancreatic cancer'],
    pathway: 'Digestion & insulin secretion',
    enrichmentNegLogP: 10.6,
    umapCenter: [0.48, 0.72],
    receptors: [
      { gene: 'DPP4', name: 'Dipeptidyl peptidase 4', uniprot_id: 'P27487', pdb_or_af_id: '1X70', structure_source: 'CO_CRYSTAL', resolution_a: 2.1, center_xyz: [41.2, 50.8, 35.1], box_size_xyz: [20, 20, 20], residues: ['GLU205', 'GLU206', 'TYR547', 'SER630', 'PHE357'], role: 'Gliptin diabetes enzyme target' },
      { gene: 'GLP1R', name: 'GLP-1 receptor', uniprot_id: 'P43220', pdb_or_af_id: '6X18', structure_source: 'EXPERIMENTAL_PDB', resolution_a: 2.1, center_xyz: [122.0, 121.0, 134.0], box_size_xyz: [24, 24, 24], residues: ['TYR152', 'ARG190', 'GLN234', 'TRP297'], role: 'Incretin GPCR target' },
    ],
  },
  {
    id: 'prostate',
    index: 14,
    name: 'Prostate',
    kind: 'ORGAN',
    system: 'Reproductive',
    color: '#f9a8d4',
    pos3d: [0.0, -0.10, 0.14],
    radius: 5.8,
    diseases: ['Prostate cancer', 'BPH'],
    pathway: 'Androgen receptor regulation',
    enrichmentNegLogP: 8.7,
    umapCenter: [0.36, 0.56],
    receptors: [
      { gene: 'AR', name: 'Androgen receptor', uniprot_id: 'P10275', pdb_or_af_id: '2AXA', structure_source: 'CO_CRYSTAL', resolution_a: 1.8, center_xyz: [28.4, 2.2, 4.9], box_size_xyz: [20, 20, 20], residues: ['ASN705', 'GLN711', 'ARG752', 'THR877'], role: 'Prostate oncology target' },
    ],
  },
  {
    id: 'skin',
    index: 15,
    name: 'Skin',
    kind: 'ORGAN',
    system: 'Integumentary',
    color: '#94a3b8',
    pos3d: [-0.56, 0.10, 0.14],
    radius: 6.2,
    diseases: ['Psoriasis', 'Atopic dermatitis', 'Melanoma', 'Wound healing'],
    pathway: 'Skin development & barrier',
    enrichmentNegLogP: 9.4,
    umapCenter: [0.52, 0.38],
    receptors: [
      { gene: 'TYR', name: 'Tyrosinase', uniprot_id: 'P14679', pdb_or_af_id: 'AF-P14679-F1', structure_source: 'ALPHAFOLD_DB', center_xyz: [4.2, -1.8, 3.5], box_size_xyz: [22, 22, 22], residues: ['HIS180', 'HIS202', 'HIS211', 'HIS363'], role: 'Melanogenesis / hyperpigmentation enzyme' },
    ],
  },
  {
    id: 'spleen',
    index: 16,
    name: 'Spleen',
    kind: 'ORGAN',
    system: 'Immune / Hematopoietic',
    color: '#a3e635',
    pos3d: [0.30, 0.48, 0.08],
    radius: 6.5,
    diseases: ['Autoimmunity', 'Lymphoma', 'Chronic inflammation', 'Sepsis'],
    pathway: 'Immune response',
    enrichmentNegLogP: 31.2,
    umapCenter: [0.68, 0.62],
    receptors: [
      { gene: 'SYK', name: 'Spleen tyrosine kinase', uniprot_id: 'P43405', pdb_or_af_id: '4FL2', structure_source: 'CO_CRYSTAL', resolution_a: 2.1, center_xyz: [18.4, 3.9, 12.1], box_size_xyz: [20, 20, 20], residues: ['ALA451', 'GLU449', 'ASP512', 'LYS402'], role: 'Fc/BCR immune signaling kinase' },
    ],
  },
  {
    id: 'stomach',
    index: 17,
    name: 'Stomach',
    kind: 'ORGAN',
    system: 'GI / Digestive',
    color: '#fde047',
    pos3d: [0.16, 0.50, 0.24],
    radius: 7.5,
    diseases: ['GERD', 'Peptic ulcer', 'Gastritis', 'H. pylori infection'],
    pathway: 'Gastric acid secretion & mucosal defense',
    enrichmentNegLogP: 13.5,
    umapCenter: [0.16, 0.40],
    receptors: [
      { gene: 'ATP4A', name: 'H+/K+ ATPase (Proton Pump)', uniprot_id: 'P20648', pdb_or_af_id: '5YLU', structure_source: 'CO_CRYSTAL', resolution_a: 2.8, center_xyz: [-12.5, 18.2, 4.1], box_size_xyz: [22, 22, 22], residues: ['CYS813', 'ASP824', 'TYR799', 'GLU795'], role: 'PPI / P-CAB acid suppression target' },
    ],
  },
  {
    id: 'bladder',
    index: 18,
    name: 'Urinary Bladder',
    kind: 'ORGAN',
    system: 'Renal',
    color: '#2dd4bf',
    pos3d: [0.0, -0.02, 0.20],
    radius: 6.2,
    diseases: ['Overactive bladder', 'UTI', 'Bladder cancer'],
    pathway: 'Smooth muscle contraction & urothelial barrier',
    enrichmentNegLogP: 8.9,
    umapCenter: [0.46, 0.84],
    receptors: [
      { gene: 'CHRM3', name: 'Muscarinic M3 receptor', uniprot_id: 'P20309', pdb_or_af_id: '4DAJ', structure_source: 'CO_CRYSTAL', resolution_a: 3.4, center_xyz: [26.8, -11.4, -18.2], box_size_xyz: [22, 22, 22], residues: ['ASP147', 'ASN507', 'TYR148', 'TYR506'], role: 'Antimuscarinic bladder GPCR' },
    ],
  },

  // 19–26: Cell Atlas (Blood & Immune Cells)
  {
    id: 'bcells', index: 19, name: 'B-cells', kind: 'CELL', system: 'Immune Cell Atlas', color: '#818cf8',
    pos3d: [0.58, 0.72, 0.16], radius: 4.5, diseases: ['Autoimmunity', 'B-cell lymphoma', 'Rheumatoid arthritis'],
    pathway: 'Humoral antibody immunity', enrichmentNegLogP: 21.0, umapCenter: [0.60, 0.86],
    receptors: [{ gene: 'PI3KD', name: 'PI3K-delta', uniprot_id: 'O00329', pdb_or_af_id: '4XE0', structure_source: 'CO_CRYSTAL', resolution_a: 2.43, center_xyz: [8.4, 21.3, 14.8], box_size_xyz: [20, 20, 20], residues: ['VAL828', 'MET752', 'TRP760', 'ASP911'], role: 'B-cell survival kinase' }],
  },
  {
    id: 'erythrocytes', index: 20, name: 'Erythrocytes', kind: 'CELL', system: 'Blood Cell Atlas', color: '#dc2626',
    pos3d: [0.64, 0.56, 0.18], radius: 4.5, diseases: ['Sickle cell disease', 'Anemia', 'Malaria'],
    pathway: 'Oxygen transport (Hemoglobin)', enrichmentNegLogP: 15.6, umapCenter: [0.24, 0.82],
    receptors: [{ gene: 'HBB', name: 'Hemoglobin subunit beta', uniprot_id: 'P68871', pdb_or_af_id: '1A3N', structure_source: 'EXPERIMENTAL_PDB', resolution_a: 1.8, center_xyz: [10.2, 16.5, 22.1], box_size_xyz: [22, 22, 22], residues: ['HIS92', 'HIS63', 'VAL67', 'PHE42'], role: 'Allosteric oxygen-affinity modulator' }],
  },
  {
    id: 'macrophages', index: 21, name: 'Macrophages', kind: 'CELL', system: 'Immune Cell Atlas', color: '#c084fc',
    pos3d: [0.66, 0.40, 0.16], radius: 4.8, diseases: ['Chronic inflammation', 'Atherosclerosis', 'Fibrosis', 'TB'],
    pathway: 'Phagocytosis & cytokine release (TNF-α/IL-6)', enrichmentNegLogP: 28.4, umapCenter: [0.72, 0.78],
    receptors: [{ gene: 'NLRP3', name: 'NLRP3 inflammasome', uniprot_id: 'Q96P20', pdb_or_af_id: '7ALV', structure_source: 'CO_CRYSTAL', resolution_a: 2.8, center_xyz: [14.2, -3.6, 8.9], box_size_xyz: [22, 22, 22], residues: ['ARG578', 'ILE411', 'PHE575', 'THR439'], role: 'IL-1β inflammasome hub' }],
  },
  {
    id: 'monocytes', index: 22, name: 'Monocytes', kind: 'CELL', system: 'Immune Cell Atlas', color: '#fb923c',
    pos3d: [0.62, 0.24, 0.16], radius: 4.5, diseases: ['Atherosclerosis', 'Sepsis', 'Inflammatory disorders'],
    pathway: 'Chemotaxis (CCR2/CCL2)', enrichmentNegLogP: 19.5, umapCenter: [0.68, 0.42],
    receptors: [{ gene: 'CCR2', name: 'Chemokine receptor CCR2', uniprot_id: 'P41597', pdb_or_af_id: '5T1A', structure_source: 'CO_CRYSTAL', resolution_a: 2.81, center_xyz: [-1.4, 29.8, 12.6], box_size_xyz: [22, 22, 22], residues: ['GLU291', 'HIS121', 'THR292', 'TRP98'], role: 'Monocyte migration GPCR' }],
  },
  {
    id: 'neutrophils', index: 23, name: 'Neutrophils', kind: 'CELL', system: 'Immune Cell Atlas', color: '#fbbf24',
    pos3d: [0.58, 0.08, 0.16], radius: 4.5, diseases: ['COPD', 'ARDS', 'Cystic fibrosis', 'Vasculitis'],
    pathway: 'Neutrophil degranulation & elastase', enrichmentNegLogP: 22.1, umapCenter: [0.82, 0.56],
    receptors: [{ gene: 'ELANE', name: 'Neutrophil elastase', uniprot_id: 'P08246', pdb_or_af_id: '1HNE', structure_source: 'CO_CRYSTAL', resolution_a: 1.84, center_xyz: [21.3, 18.6, 5.4], box_size_xyz: [20, 20, 20], residues: ['SER195', 'HIS57', 'ASP102', 'VAL216'], role: 'Serine protease tissue remodeling' }],
  },
  {
    id: 'platelets', index: 24, name: 'Platelets', kind: 'CELL', system: 'Blood Cell Atlas', color: '#ef4444',
    pos3d: [0.54, -0.08, 0.16], radius: 4.2, diseases: ['Thrombosis', 'Stroke', 'ACS / CAD'],
    pathway: 'Platelet aggregation & clotting', enrichmentNegLogP: 17.3, umapCenter: [0.30, 0.68],
    receptors: [{ gene: 'P2RY12', name: 'P2Y12 purinergic receptor', uniprot_id: 'Q9H244', pdb_or_af_id: '4PXZ', structure_source: 'CO_CRYSTAL', resolution_a: 2.5, center_xyz: [20.4, 15.6, 48.2], box_size_xyz: [22, 22, 22], residues: ['ARG256', 'LYS280', 'TYR105', 'ASN159'], role: 'Antiplatelet GPCR (clopidogrel class)' }],
  },
  {
    id: 'tcell_cd4', index: 25, name: 'T-cell CD4+', kind: 'CELL', system: 'Immune Cell Atlas', color: '#22d3ee',
    pos3d: [0.68, 0.62, 0.14], radius: 4.4, diseases: ['HIV', 'Psoriasis', 'Multiple sclerosis', 'IBD'],
    pathway: 'Helper T-cell activation & cytokines', enrichmentNegLogP: 24.7, umapCenter: [0.50, 0.28],
    receptors: [{ gene: 'RORC', name: 'ROR-gamma-t', uniprot_id: 'P51449', pdb_or_af_id: '5NTQ', structure_source: 'CO_CRYSTAL', resolution_a: 1.9, center_xyz: [12.4, -8.2, 6.1], box_size_xyz: [20, 20, 20], residues: ['HIS479', 'TYR502', 'GLN286', 'PHE378'], role: 'Th17 autoimmune regulator' }],
  },
  {
    id: 'tcell_cd8', index: 26, name: 'T-cell CD8+', kind: 'CELL', system: 'Immune Cell Atlas', color: '#34d399',
    pos3d: [0.70, 0.48, 0.14], radius: 4.4, diseases: ['Immuno-oncology', 'Melanoma', 'Viral clearance'],
    pathway: 'Cytotoxic checkpoint signaling (PD-1)', enrichmentNegLogP: 23.8, umapCenter: [0.42, 0.36],
    receptors: [{ gene: 'CD274', name: 'PD-L1 checkpoint', uniprot_id: 'Q9NZQ7', pdb_or_af_id: '5J89', structure_source: 'CO_CRYSTAL', resolution_a: 2.2, center_xyz: [-10.8, 30.2, 16.4], box_size_xyz: [22, 22, 22], residues: ['TYR56', 'MET115', 'ASP122', 'ARG113'], role: 'Immune checkpoint small-molecule target' }],
  },
];

export function atlasReceptorToTargetPanel(
  node: HumanAtlasNode,
  rec: AtlasReceptor
): TargetPanelRecord {
  return {
    target_id: `TGT-HS-${rec.gene}`,
    taxon_kingdom: 'HUMAN',
    organism_scientific: 'Homo sapiens',
    organism_common: `${node.name} (${node.system})`,
    gene_or_enzyme: `${rec.gene} (${rec.name})`,
    uniprot_id: rec.uniprot_id,
    pdb_or_af_id: rec.pdb_or_af_id,
    structure_source: rec.structure_source,
    resolution_a: rec.resolution_a,
    experimental_method: rec.structure_source === 'ALPHAFOLD_DB' ? 'PREDICTED (ALPHAFOLD DB)' : 'X-RAY / CRYO-EM (PDB)',
    quality_warning:
      rec.structure_source === 'ALPHAFOLD_DB'
        ? 'AlphaFold DB predicted fold — check pLDDT on binding pocket residues.'
        : rec.resolution_a && rec.resolution_a > 3.0
          ? `Moderate resolution (${rec.resolution_a.toFixed(2)} Å) — inspect pocket side chains.`
          : undefined,
    translational_gap_note: `${node.name} · ${rec.role}. Pathway: ${node.pathway}.`,
    default_center_xyz: rec.center_xyz,
    default_box_size_xyz: rec.box_size_xyz,
    default_residues: rec.residues,
    model_state_notes: {
      protonation_ph: 7.4,
      cofactors_retained: [],
      waters_removed: true,
      metal_ions: [],
      salt_counterion_policy: 'STRIP_SALT_FOR_POCKET',
    },
  };
}
