import { CURATED_MULTI_TAXON_TARGETS } from '../../data/module3DockingConfig';
import type { TargetPanelRecord, TaxonKingdom } from '../../types/module3';

const CACHE_KEY = '19bench_m3_targets_v1';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

function readCache(key: string): TargetPanelRecord[] | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, { savedAt: number; data: TargetPanelRecord[] }>;
    const hit = map[key];
    if (hit && Date.now() - hit.savedAt < CACHE_TTL_MS) return hit.data;
  } catch {
    // ignore
  }
  return null;
}

function writeCache(key: string, data: TargetPanelRecord[]) {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const map: Record<string, { savedAt: number; data: TargetPanelRecord[] }> = raw ? JSON.parse(raw) : {};
    map[key] = { savedAt: Date.now(), data };
    const keys = Object.keys(map);
    if (keys.length > 20) {
      keys.sort((a, b) => map[a].savedAt - map[b].savedAt);
      for (let i = 0; i < keys.length - 20; i++) delete map[keys[i]];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function classifyKingdom(lineage: string[], sciName: string): TaxonKingdom {
  const s = `${sciName} ${lineage.join(' ')}`.toLowerCase();
  if (s.includes('homo sapiens') || (s.includes('human') && !s.includes('virus'))) return 'HUMAN';
  if (s.includes('viridiplantae') || s.includes('plant') || s.includes('curcuma') || s.includes('arabidopsis') || s.includes('magnoliopsida')) return 'PLANT';
  if (s.includes('bacteria') || s.includes('virus') || s.includes('fungi') || s.includes('sars-cov') || s.includes('staphylococcus') || s.includes('escherichia') || s.includes('mycobacterium') || s.includes('plasmodium') || s.includes('candida')) return 'MICROBE';
  return 'ANIMAL';
}

async function fetchJsonSafe(url: string, timeoutMs = 7000): Promise<any | null> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: c.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

export async function searchMultiTaxonTargets(
  query: string,
  kingdomFilter?: TaxonKingdom | 'ALL'
): Promise<{ targets: TargetPanelRecord[]; source: 'UNIPROT_PDB_LIVE' | 'CACHE_HIT' | 'CURATED_FALLBACK' }> {
  const q = query.trim();
  if (!q) {
    const filtered = kingdomFilter && kingdomFilter !== 'ALL'
      ? CURATED_MULTI_TAXON_TARGETS.filter((t) => t.taxon_kingdom === kingdomFilter)
      : CURATED_MULTI_TAXON_TARGETS;
    return { targets: filtered, source: 'CURATED_FALLBACK' };
  }

  // Direct 4-character PDB ID lookup
  if (/^[0-9][A-Za-z0-9]{3}$/.test(q)) {
    const pdbId = q.toUpperCase();
    const cacheKey = `pdb:${pdbId}`;
    const cached = readCache(cacheKey);
    if (cached) return { targets: cached, source: 'CACHE_HIT' };

    const entry = await fetchJsonSafe(`https://data.rcsb.org/rest/v1/core/entry/${pdbId}`);
    if (entry) {
      const title = entry.struct?.title || `RCSB Entry ${pdbId}`;
      const res = Number(entry.rcsb_entry_info?.resolution_combined?.[0]) || undefined;
      const method = entry.exptl?.[0]?.method || 'X-RAY DIFFRACTION';
      const rec: TargetPanelRecord = {
        target_id: `TGT-PDB-${pdbId}`,
        taxon_kingdom: kingdomFilter && kingdomFilter !== 'ALL' ? kingdomFilter : 'HUMAN',
        organism_scientific: 'Verify organism on RCSB',
        organism_common: title.slice(0, 42),
        gene_or_enzyme: title.slice(0, 56),
        uniprot_id: 'PENDING',
        pdb_or_af_id: pdbId,
        structure_source: 'EXPERIMENTAL_PDB',
        resolution_a: res,
        experimental_method: method,
        quality_warning: res && res > 3.0 ? `Moderate/low resolution (${res.toFixed(2)} Å) — inspect binding pocket density.` : undefined,
        translational_gap_note: 'Direct RCSB PDB entry; confirm protonation state, cofactors, and chain selection before docking.',
        default_center_xyz: [0, 0, 0],
        default_box_size_xyz: [22, 22, 22],
        default_residues: ['ACTIVE_SITE_1', 'ACTIVE_SITE_2', 'ACTIVE_SITE_3', 'ACTIVE_SITE_4'],
        model_state_notes: {
          protonation_ph: 7.4,
          cofactors_retained: [],
          waters_removed: true,
          metal_ions: [],
          salt_counterion_policy: 'STRIP_SALT_FOR_POCKET',
        },
      };
      writeCache(cacheKey, [rec]);
      return { targets: [rec], source: 'UNIPROT_PDB_LIVE' };
    }
  }

  const cacheKey = `q:${q.toLowerCase()}::${kingdomFilter || 'ALL'}`;
  const cached = readCache(cacheKey);
  if (cached) return { targets: cached, source: 'CACHE_HIT' };

  const taxonClause =
    kingdomFilter === 'HUMAN'
      ? ' AND organism_id:9606'
      : kingdomFilter === 'PLANT'
        ? ' AND taxonomy_id:33090'
        : kingdomFilter === 'MICROBE'
          ? ' AND (taxonomy_id:2 OR taxonomy_id:10239 OR taxonomy_id:4751)'
          : '';

  const uniUrl = `https://rest.uniprot.org/uniprotkb/search?query=(${encodeURIComponent(q)})${encodeURIComponent(taxonClause)}&size=6&format=json&fields=accession,protein_name,gene_names,organism_name,lineage,xref_pdb,sequence`;
  const uniJson = await fetchJsonSafe(uniUrl);

  if (uniJson?.results && Array.isArray(uniJson.results) && uniJson.results.length > 0) {
    const mapped: TargetPanelRecord[] = uniJson.results.map((item: any) => {
      const acc = String(item.primaryAccession || 'UNKNOWN');
      const sciName = item.organism?.scientificName || 'Unknown organism';
      const common = item.organism?.commonName || sciName;
      const lineage = Array.isArray(item.organism?.lineage) ? item.organism.lineage : [];
      const kingdom = classifyKingdom(lineage, sciName);
      const gene = item.genes?.[0]?.geneName?.value || '';
      const proteinName =
        item.proteinDescription?.recommendedName?.fullName?.value ||
        item.proteinDescription?.submissionNames?.[0]?.fullName?.value ||
        acc;
      const pdbRefs = (item.uniProtKBCrossReferences || []).filter((x: any) => x.database === 'PDB');
      const firstPdb = pdbRefs[0]?.id || '';
      const isAlphaFold = !firstPdb;
      const seq = String(item.sequence?.value || '').slice(0, 96);

      return {
        target_id: `TGT-${acc}`,
        taxon_kingdom: kingdom,
        organism_scientific: sciName,
        organism_common: common,
        gene_or_enzyme: gene ? `${gene} (${proteinName.slice(0, 34)})` : proteinName.slice(0, 48),
        uniprot_id: acc,
        pdb_or_af_id: firstPdb || `AF-${acc}-F1`,
        structure_source: isAlphaFold ? 'ALPHAFOLD_DB' : 'EXPERIMENTAL_PDB',
        experimental_method: isAlphaFold ? 'PREDICTED (ALPHAFOLD DB)' : 'X-RAY / CRYO-EM (PDB)',
        sequence_snippet: seq,
        quality_warning: isAlphaFold
          ? 'AlphaFold DB predicted structure — confirm pLDDT confidence on pocket residues before docking.'
          : undefined,
        translational_gap_note: isAlphaFold
          ? 'No experimental PDB cross-ref found; predicted fold requires careful validation against known homologs.'
          : `Linked from UniProt ${acc} with ${pdbRefs.length} PDB structure(s) available.`,
        default_center_xyz: [10.0, -5.0, 12.0],
        default_box_size_xyz: [22, 22, 22],
        default_residues: ['RES_P1', 'RES_P2', 'RES_P3', 'RES_P4', 'RES_P5'],
        model_state_notes: {
          protonation_ph: kingdom === 'PLANT' ? 6.5 : 7.4,
          cofactors_retained: [],
          waters_removed: true,
          metal_ions: [],
          salt_counterion_policy: 'STRIP_SALT_FOR_POCKET',
        },
      };
    });

    writeCache(cacheKey, mapped);
    return { targets: mapped, source: 'UNIPROT_PDB_LIVE' };
  }

  // Fallback to matching curated targets
  const ql = q.toLowerCase();
  const curated = CURATED_MULTI_TAXON_TARGETS.filter((t) => {
    if (kingdomFilter && kingdomFilter !== 'ALL' && t.taxon_kingdom !== kingdomFilter) return false;
    return (
      t.gene_or_enzyme.toLowerCase().includes(ql) ||
      t.organism_scientific.toLowerCase().includes(ql) ||
      t.organism_common.toLowerCase().includes(ql) ||
      t.pdb_or_af_id.toLowerCase().includes(ql) ||
      t.uniprot_id.toLowerCase().includes(ql)
    );
  });
  return { targets: curated.length ? curated : CURATED_MULTI_TAXON_TARGETS.slice(0, 3), source: 'CURATED_FALLBACK' };
}
