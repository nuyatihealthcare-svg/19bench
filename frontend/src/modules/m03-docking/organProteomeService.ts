import type { TargetPanelRecord, TaxonKingdom } from '../../types/module3';
import type { HumanAtlasNode } from './humanAtlasData';

export type ProteinCategory = 'RECEPTOR' | 'ENZYME' | 'CHANNEL' | 'TRANSPORTER';

export type SpeciesKey = 'human' | 'mouse' | 'rat' | 'guinea_pig' | 'rabbit' | 'dog' | 'zebrafish';

export interface SpeciesOption {
  key: SpeciesKey;
  label: string;
  shortLabel: string;
  scientific: string;
  taxonId: number;
  kingdom: TaxonKingdom;
  primaryUses: string;
  structureNote: string;
}

export const SPECIES_CATALOG: SpeciesOption[] = [
  {
    key: 'human',
    label: 'Human',
    shortLabel: 'Human',
    scientific: 'Homo sapiens',
    taxonId: 9606,
    kingdom: 'HUMAN',
    primaryUses: 'Primary clinical target & translational reference (full 147-mesh .glb Atlas).',
    structureNote: 'High RCSB PDB & AlphaFold DB coverage.',
  },
  {
    key: 'mouse',
    label: 'Albino Mouse',
    shortLabel: 'Mouse',
    scientific: 'Mus musculus',
    taxonId: 10090,
    kingdom: 'ANIMAL',
    primaryUses: 'Acute toxicity, CNS/behavioral screening, analgesia, anticonvulsants & oncology.',
    structureNote: 'High experimental PDB & AlphaFold DB coverage.',
  },
  {
    key: 'rat',
    label: 'Albino Rat',
    shortLabel: 'Rat',
    scientific: 'Rattus norvegicus',
    taxonId: 10116,
    kingdom: 'ANIMAL',
    primaryUses: 'Psychopharmacology, hepatotoxicity, diabetes/ulcer models & repeat-dose ADME.',
    structureNote: 'Good PDB coverage; strong AlphaFold DB coverage.',
  },
  {
    key: 'guinea_pig',
    label: 'Guinea Pig',
    shortLabel: 'Guinea Pig',
    scientific: 'Cavia porcellus',
    taxonId: 10141,
    kingdom: 'ANIMAL',
    primaryUses: 'Histamine sensitivity, bronchospasm, anaphylaxis & isolated ileum/trachea assays.',
    structureNote: 'Fewer crystal PDBs — expect AlphaFold DB (AF) folds; verify pocket pLDDT.',
  },
  {
    key: 'rabbit',
    label: 'Rabbit',
    shortLabel: 'Rabbit',
    scientific: 'Oryctolagus cuniculus',
    taxonId: 9986,
    kingdom: 'ANIMAL',
    primaryUses: 'Ocular/mydriatic-miotic responses, pyrogen & antibody work (note atropine esterase).',
    structureNote: 'Moderate PDB coverage; AlphaFold DB fallback for missing structures.',
  },
  {
    key: 'dog',
    label: 'Dog (Non-Rodent)',
    shortLabel: 'Dog',
    scientific: 'Canis lupus familiaris',
    taxonId: 9615,
    kingdom: 'ANIMAL',
    primaryUses: 'Cardiac/hERG safety & two-species non-rodent regulatory toxicology.',
    structureNote: 'Select crystal PDBs; heavy AlphaFold DB coverage.',
  },
  {
    key: 'zebrafish',
    label: 'Zebrafish',
    shortLabel: 'Zebrafish',
    scientific: 'Danio rerio',
    taxonId: 7955,
    kingdom: 'ANIMAL',
    primaryUses: 'High-throughput vertebrate screening & developmental pharmacology.',
    structureNote: 'AlphaFold DB primary with select experimental PDBs.',
  },
];

export function getSpeciesOption(key: SpeciesKey): SpeciesOption {
  return SPECIES_CATALOG.find((s) => s.key === key) || SPECIES_CATALOG[0];
}

export interface OrganProteinEntry {
  uniprot_id: string;
  gene: string;
  name: string;
  category: ProteinCategory;
  ec_number?: string;
  pdb_or_af_id: string;
  structure_source: 'EXPERIMENTAL_PDB' | 'ALPHAFOLD_DB';
  resolution_a?: number;
  summary: string;
  speciesKey: SpeciesKey;
}

export interface OrganProteomeResult {
  organId: string;
  speciesKey: SpeciesKey;
  taxonId: number;
  queryTerm: string;
  entries: OrganProteinEntry[];
  source: 'UNIPROT_LIVE' | 'CACHE_HIT';
}

const ORGAN_TISSUE_TERMS: Record<string, string> = {
  adipose: 'adipose',
  aorta: 'aorta OR artery OR endothelial',
  bonemarrow: '"bone marrow"',
  brain: 'brain',
  colon: 'colon OR intestine',
  heart: 'heart OR cardiac',
  kidney: 'kidney OR renal',
  liver: 'liver OR hepatocyte',
  lung: 'lung OR airway',
  muscle: '"skeletal muscle"',
  nerve: '"peripheral nerve" OR neuron',
  ovary: 'ovary',
  pancreas: 'pancreas',
  prostate: 'prostate',
  skin: 'skin OR epidermis',
  spleen: 'spleen',
  stomach: 'stomach OR gastric',
  bladder: 'bladder',
  bcells: '"B-cell" OR lymphocyte',
  erythrocytes: 'erythrocyte',
  macrophages: 'macrophage',
  monocytes: 'monocyte',
  neutrophils: 'neutrophil',
  platelets: 'platelet',
  tcell_cd4: '"T-cell" OR CD4',
  tcell_cd8: '"T-cell" OR CD8',
};

const CACHE = new Map<string, OrganProteinEntry[]>();

function classifyProtein(name: string, ecNumber?: string, fnText?: string): ProteinCategory {
  const hay = `${name} ${fnText || ''}`.toLowerCase();
  if (
    ecNumber ||
    /\b(kinase|protease|peptidase|oxidase|reductase|dehydrogenase|transferase|hydrolase|synthase|synthetase|cytochrome|lipase|esterase|isomerase|ligase|phosphatase|helicase|enzyme|ase)\b/.test(
      hay
    )
  ) {
    return 'ENZYME';
  }
  if (/\b(channel|porin|ion channel|potassium channel|sodium channel|calcium channel|chloride channel|aquaporin)\b/.test(hay)) {
    return 'CHANNEL';
  }
  if (/\b(transporter|symporter|antiporter|exchanger|carrier|pump|atp-binding cassette|slc|abc)\b/.test(hay)) {
    return 'TRANSPORTER';
  }
  return 'RECEPTOR';
}

function parsePdbRef(xrefs: any[] | undefined): { pdb?: string; resolution?: number } {
  if (!Array.isArray(xrefs)) return {};
  let bestPdb: string | undefined;
  let bestRes: number | undefined;

  for (const x of xrefs) {
    if (x?.database !== 'PDB' || !x?.id) continue;
    const props: Array<{ key?: string; value?: string }> = x.properties || [];
    const resStr = props.find((p) => p.key === 'Resolution')?.value;
    const res = resStr ? parseFloat(resStr) : undefined;
    if (!bestPdb || (res !== undefined && (bestRes === undefined || res < bestRes))) {
      bestPdb = String(x.id).toUpperCase();
      bestRes = Number.isFinite(res) ? res : undefined;
    }
  }
  return { pdb: bestPdb, resolution: bestRes };
}

function mapRawEntries(rawResults: any[], node: HumanAtlasNode, species: SpeciesOption): OrganProteinEntry[] {
  return rawResults.map((row) => {
    const acc = String(row?.primaryAccession || '').trim();
    const gene = String(row?.genes?.[0]?.geneName?.value || acc).trim();
    const fullName = String(
      row?.proteinDescription?.recommendedName?.fullName?.value ||
        row?.proteinDescription?.submissionNames?.[0]?.fullName?.value ||
        gene
    ).trim();
    const ecNumber = row?.proteinDescription?.recommendedName?.ecNumbers?.[0]?.value
      ? String(row.proteinDescription.recommendedName.ecNumbers[0].value)
      : undefined;
    const fnComment = Array.isArray(row?.comments)
      ? row.comments.find((c: any) => c?.commentType === 'FUNCTION')?.texts?.[0]?.value
      : undefined;
    const summary = fnComment
      ? String(fnComment).slice(0, 145) + (String(fnComment).length > 145 ? '…' : '')
      : `${species.shortLabel} (${species.scientific}) ${node.name} ${ecNumber ? `enzyme (EC ${ecNumber})` : 'protein'}.`;

    const { pdb, resolution } = parsePdbRef(row?.uniProtKBCrossReferences);
    const hasPdb = Boolean(pdb);

    return {
      uniprot_id: acc,
      gene,
      name: fullName,
      category: classifyProtein(fullName, ecNumber, fnComment),
      ec_number: ecNumber,
      pdb_or_af_id: pdb || `AF-${acc}-F1`,
      structure_source: hasPdb ? 'EXPERIMENTAL_PDB' : 'ALPHAFOLD_DB',
      resolution_a: resolution,
      summary,
      speciesKey: species.key,
    };
  });
}

async function queryUniProt(query: string, size: number): Promise<any[]> {
  const url =
    `https://rest.uniprot.org/uniprotkb/search` +
    `?query=${encodeURIComponent(query)}` +
    `&fields=${encodeURIComponent('accession,gene_primary,protein_name,ec,xref_pdb,cc_function')}` +
    `&format=json&size=${size}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) throw new Error(`UniProt returned HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data?.results) ? data.results : [];
}

/**
 * Fetches live proteins & enzymes expressed in the selected organ/tissue for Human OR
 * experimental pharmacology animals (Mouse, Rat, Guinea Pig, Rabbit, Dog, Zebrafish).
 * Automatically relaxes PDB-only constraint to include AlphaFold DB structures for
 * animal models with fewer experimental crystal structures.
 */
export async function fetchOrganProteinsAndEnzymes(
  node: HumanAtlasNode,
  size = 24,
  speciesKey: SpeciesKey = 'human'
): Promise<OrganProteomeResult> {
  const species = getSpeciesOption(speciesKey);
  const cacheKey = `${species.key}:${node.id}`;
  const cached = CACHE.get(cacheKey);
  if (cached && cached.length > 0) {
    return {
      organId: node.id,
      speciesKey: species.key,
      taxonId: species.taxonId,
      queryTerm: ORGAN_TISSUE_TERMS[node.id] || node.name,
      entries: cached,
      source: 'CACHE_HIT',
    };
  }

  const tissueTerm = ORGAN_TISSUE_TERMS[node.id] || `"${node.name}"`;
  const primaryQuery = `(organism_id:${species.taxonId}) AND (reviewed:true) AND (cc_tissue_specificity:${tissueTerm}) AND (database:pdb)`;
  let rawResults = await queryUniProt(primaryQuery, size);

  // Relax to include AlphaFold-only reviewed entries if animal species has sparse PDB coverage
  if (rawResults.length < 3) {
    const relaxedReviewed = `(organism_id:${species.taxonId}) AND (reviewed:true) AND (cc_tissue_specificity:${tissueTerm})`;
    const extra = await queryUniProt(relaxedReviewed, size);
    if (extra.length > rawResults.length) rawResults = extra;
  }

  // Final fallback for less-annotated species (e.g. Guinea pig / Rabbit / Dog / Zebrafish)
  if (rawResults.length < 3) {
    const broadTerm = node.name.split('/')[0].trim();
    const fallbackQuery = `(organism_id:${species.taxonId}) AND (${broadTerm} OR ${node.system.split('/')[0].trim()})`;
    const extra = await queryUniProt(fallbackQuery, size);
    if (extra.length > rawResults.length) rawResults = extra;
  }

  const entries = mapRawEntries(rawResults, node, species);
  if (entries.length > 0) {
    CACHE.set(cacheKey, entries);
  }

  return {
    organId: node.id,
    speciesKey: species.key,
    taxonId: species.taxonId,
    queryTerm: tissueTerm,
    entries,
    source: 'UNIPROT_LIVE',
  };
}

export function organProteinToTargetPanel(
  node: HumanAtlasNode,
  entry: OrganProteinEntry,
  speciesKey: SpeciesKey = entry.speciesKey || 'human'
): TargetPanelRecord {
  const species = getSpeciesOption(speciesKey);
  const tagPrefix = species.key === 'human' ? 'HS' : species.shortLabel.slice(0, 2).toUpperCase();
  return {
    target_id: `TGT-${tagPrefix}-${entry.gene}-${entry.uniprot_id}`,
    taxon_kingdom: species.kingdom,
    organism_scientific: species.scientific,
    organism_common: `${species.label} · ${node.name}`,
    gene_or_enzyme: `${entry.gene} (${entry.name})`,
    uniprot_id: entry.uniprot_id,
    pdb_or_af_id: entry.pdb_or_af_id,
    structure_source: entry.structure_source,
    resolution_a: entry.resolution_a,
    experimental_method:
      entry.structure_source === 'ALPHAFOLD_DB' ? 'PREDICTED (ALPHAFOLD DB)' : 'X-RAY / CRYO-EM (PDB)',
    quality_warning:
      entry.structure_source === 'ALPHAFOLD_DB'
        ? `${species.label} AlphaFold DB predicted fold — inspect pLDDT on binding pocket residues.`
        : entry.resolution_a && entry.resolution_a > 3.0
          ? `Moderate resolution (${entry.resolution_a.toFixed(2)} Å) — inspect pocket side chains.`
          : undefined,
    translational_gap_note:
      species.key === 'human'
        ? `${node.name} · ${entry.category}${entry.ec_number ? ` (EC ${entry.ec_number})` : ''} · UniProt ${entry.uniprot_id}.`
        : `${species.label} (${species.scientific}, taxon ${species.taxonId}) ortholog — compare ΔΔG & pocket conservation vs. Human ${node.name} before in-vivo study. ${species.primaryUses}`,
    default_center_xyz: [0, 0, 0],
    default_box_size_xyz: [22, 22, 22],
    default_residues: [],
    model_state_notes: {
      protonation_ph: 7.4,
      cofactors_retained: [],
      waters_removed: true,
      metal_ions: [],
      salt_counterion_policy: 'STRIP_SALT_FOR_POCKET',
    },
  };
}
