import type { TargetPanelRecord } from '../../types/module3';
import type { HumanAtlasNode } from './humanAtlasData';

export type ProteinCategory = 'RECEPTOR' | 'ENZYME' | 'CHANNEL' | 'TRANSPORTER';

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
}

export interface OrganProteomeResult {
  organId: string;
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
  if (ecNumber || /\b(kinase|protease|peptidase|oxidase|reductase|dehydrogenase|transferase|hydrolase|synthase|synthetase|cytochrome|lipase|esterase|isomerase|ligase|phosphatase|helicase|enzyme|ase)\b/.test(hay)) {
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

/**
 * Fetches live reviewed human proteins & enzymes (organism_id:9606) expressed in the
 * selected organ/tissue directly from UniProt REST and resolves RCSB PDB / AlphaFold IDs.
 */
export async function fetchOrganProteinsAndEnzymes(
  node: HumanAtlasNode,
  size = 24
): Promise<OrganProteomeResult> {
  const cached = CACHE.get(node.id);
  if (cached && cached.length > 0) {
    return {
      organId: node.id,
      queryTerm: ORGAN_TISSUE_TERMS[node.id] || node.name,
      entries: cached,
      source: 'CACHE_HIT',
    };
  }

  const tissueTerm = ORGAN_TISSUE_TERMS[node.id] || `"${node.name}"`;
  const q = `(organism_id:9606) AND (reviewed:true) AND (cc_tissue_specificity:${tissueTerm}) AND (database:pdb)`;
  const url =
    `https://rest.uniprot.org/uniprotkb/search` +
    `?query=${encodeURIComponent(q)}` +
    `&fields=${encodeURIComponent('accession,gene_primary,protein_name,ec,xref_pdb,cc_function')}` +
    `&format=json&size=${size}`;

  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) {
    throw new Error(`UniProt returned HTTP ${res.status}`);
  }
  const data = await res.json();
  const rawResults: any[] = Array.isArray(data?.results) ? data.results : [];

  const entries: OrganProteinEntry[] = rawResults.map((row) => {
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
      : `${node.name} expressed human ${ecNumber ? `enzyme (EC ${ecNumber})` : 'protein'}.`;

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
    };
  });

  if (entries.length > 0) {
    CACHE.set(node.id, entries);
  }

  return {
    organId: node.id,
    queryTerm: tissueTerm,
    entries,
    source: 'UNIPROT_LIVE',
  };
}

export function organProteinToTargetPanel(
  node: HumanAtlasNode,
  entry: OrganProteinEntry
): TargetPanelRecord {
  return {
    target_id: `TGT-HS-${entry.gene}-${entry.uniprot_id}`,
    taxon_kingdom: 'HUMAN',
    organism_scientific: 'Homo sapiens',
    organism_common: `${node.name} (${node.system})`,
    gene_or_enzyme: `${entry.gene} (${entry.name})`,
    uniprot_id: entry.uniprot_id,
    pdb_or_af_id: entry.pdb_or_af_id,
    structure_source: entry.structure_source,
    resolution_a: entry.resolution_a,
    experimental_method:
      entry.structure_source === 'ALPHAFOLD_DB' ? 'PREDICTED (ALPHAFOLD DB)' : 'X-RAY / CRYO-EM (PDB)',
    quality_warning:
      entry.structure_source === 'ALPHAFOLD_DB'
        ? 'AlphaFold DB predicted fold — inspect pLDDT on binding pocket residues.'
        : entry.resolution_a && entry.resolution_a > 3.0
          ? `Moderate resolution (${entry.resolution_a.toFixed(2)} Å) — inspect pocket side chains.`
          : undefined,
    translational_gap_note: `${node.name} · ${entry.category}${entry.ec_number ? ` (EC ${entry.ec_number})` : ''} · UniProt ${entry.uniprot_id}.`,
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
