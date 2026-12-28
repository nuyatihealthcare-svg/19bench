import type { CarrierType, ExcipientCategory } from '../../types/module4';

export interface LiveCompoundHit {
  id: string;
  name: string;
  smiles: string;
  formula: string;
  mw: string;
  source: 'PUBCHEM' | 'CHEMBL';
  sourceId: string;
  maxPhase?: string;
  categoryGuess: ExcipientCategory;
}

export interface LiveCarrierPaper {
  pmid: string;
  title: string;
  year: string;
  journal: string;
}

export interface LiveCarrierResult {
  query: string;
  hitCount: number;
  baseType: CarrierType;
  suggestedSizeNm: number;
  suggestedPdi: number;
  suggestedZetaMv: number;
  suggestedPegylated: boolean;
  suggestedBiodegradable: boolean;
  riskSignals: string[];
  summaryNote: string;
  papers: LiveCarrierPaper[];
  source: 'EUROPE_PMC_LIVE' | 'LOCAL_FALLBACK';
}

export function guessExcipientCategory(name: string): ExcipientCategory {
  const s = name.toLowerCase();
  if (/lipid|glyceryl|stear|lecithin|phospho|cholest|triglycer|oleic|palmit|compritol|precirol/.test(s)) return 'Lipid';
  if (/tween|polysorb|span|polox|pluronic|cremophor|kolliphor|lauryl|sds|sls|brij|surfact|solutol/.test(s)) return 'Surfactant';
  if (/plga|peg|pvp|hpmc|chitosan|carbopol|alginate|cellulose|dextran|pva|polymer|eudragit|polyethylene/.test(s)) return 'Polymer';
  if (/ethanol|dmso|propylene|glycerol|glycol|benzyl|solvent|transcutol/.test(s)) return 'Co-solvent';
  if (/paraben|benzalkon|sorbat|benzoat|edta|preserv|phenoxy/.test(s)) return 'Preservative';
  if (/tocoph|ascorb|bht|bha|stabiliz|trehalose|sucrose|mannitol|cyclodex/.test(s)) return 'Stabilizer';
  if (/extract|curcum|piper|quercet|resver|herbal|botan/.test(s)) return 'Herbal Extract';
  return 'Custom';
}

function extractPubChemSmiles(prop: Record<string, unknown> | undefined): string {
  if (!prop) return '';
  const candidates = ['SMILES', 'CanonicalSMILES', 'IsomericSMILES', 'ConnectivitySMILES'];
  for (const key of candidates) {
    const val = prop[key];
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  }
  return '';
}

/**
 * Live compound/excipient search combining PubChem PUG REST + ChEMBL REST APIs in parallel.
 * Handles PubChem's updated `SMILES` property name as well as branded/salt/polymer hits in ChEMBL.
 */
export async function searchLiveCompounds(query: string): Promise<LiveCompoundHit[]> {
  const q = query.trim();
  if (!q) return [];

  const pubchemUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(q)}/property/SMILES,ConnectivitySMILES,IsomericSMILES,MolecularWeight,MolecularFormula,Title/JSON`;
  const chemblUrl = `https://www.ebi.ac.uk/chembl/api/data/molecule/search.json?q=${encodeURIComponent(q)}&limit=8`;

  const [pcRes, cbRes] = await Promise.allSettled([
    fetch(pubchemUrl).then((r) => (r.ok ? r.json() : null)),
    fetch(chemblUrl).then((r) => (r.ok ? r.json() : null)),
  ]);

  const hits: LiveCompoundHit[] = [];
  const seenKeys = new Set<string>();

  if (pcRes.status === 'fulfilled' && pcRes.value?.PropertyTable?.Properties) {
    for (const prop of pcRes.value.PropertyTable.Properties as Array<Record<string, unknown>>) {
      const smiles = extractPubChemSmiles(prop);
      const cid = String(prop.CID ?? '');
      const title = String(prop.Title || q);
      const key = smiles || `pc_${cid}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        hits.push({
          id: `pc_${cid || Date.now()}`,
          name: title,
          smiles,
          formula: String(prop.MolecularFormula || '—'),
          mw: prop.MolecularWeight ? `${Number(prop.MolecularWeight).toFixed(2)}` : '—',
          source: 'PUBCHEM',
          sourceId: cid ? `CID:${cid}` : 'PUBCHEM',
          categoryGuess: guessExcipientCategory(title),
        });
      }
    }
  }

  if (cbRes.status === 'fulfilled' && Array.isArray(cbRes.value?.molecules)) {
    for (const mol of cbRes.value.molecules as Array<Record<string, unknown>>) {
      const structs = (mol.molecule_structures as Record<string, unknown> | null) || null;
      const props = (mol.molecule_properties as Record<string, unknown> | null) || null;
      const smiles = typeof structs?.canonical_smiles === 'string' ? structs.canonical_smiles.trim() : '';
      const chemblId = String(mol.molecule_chembl_id || '');
      const prefName = String(mol.pref_name || q);
      const key = smiles || `cb_${chemblId}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        hits.push({
          id: `cb_${chemblId}`,
          name: prefName,
          smiles,
          formula: String(props?.full_molformula || '—'),
          mw: props?.full_mwt ? `${Number(props.full_mwt).toFixed(2)}` : '—',
          source: 'CHEMBL',
          sourceId: chemblId || 'CHEMBL',
          maxPhase: mol.max_phase != null ? `Ph ${mol.max_phase}` : undefined,
          categoryGuess: guessExcipientCategory(prefName),
        });
      }
    }
  }

  // Sort hits with SMILES first so users immediately get alert-scannable compounds
  hits.sort((a, b) => {
    const aHas = a.smiles ? 1 : 0;
    const bHas = b.smiles ? 1 : 0;
    if (aHas !== bHas) return bHas - aHas;
    return a.source === 'PUBCHEM' ? -1 : 1;
  });

  return hits.slice(0, 10);
}

function inferCarrierBaseType(text: string): {
  baseType: CarrierType;
  sizeNm: number;
  pdi: number;
  zetaMv: number;
  pegylated: boolean;
  biodegradable: boolean;
} {
  const s = text.toLowerCase();
  if (/gold|silver|agnp|aunp|silica|iron oxide|spion|titanium|zinc oxide|quantum|graphene|nanotube|cnt|metallic|inorganic/.test(s)) {
    return { baseType: 'METALLIC_INORGANIC', sizeNm: 35, pdi: 0.24, zetaMv: -15, pegylated: /peg/.test(s), biodegradable: false };
  }
  if (/dendrimer|pamam|polyplex|lipoplex|pei|cationic/.test(s)) {
    return { baseType: 'DENDRIMER', sizeNm: 145, pdi: 0.25, zetaMv: 36, pegylated: /peg/.test(s), biodegradable: false };
  }
  if (/sln|solid lipid/.test(s)) {
    return { baseType: 'SLN', sizeNm: 150, pdi: 0.19, zetaMv: -22, pegylated: /peg/.test(s), biodegradable: true };
  }
  if (/nlc|nanostructured lipid|cubosome/.test(s)) {
    return { baseType: 'NLC', sizeNm: 165, pdi: 0.19, zetaMv: -24, pegylated: /peg/.test(s), biodegradable: true };
  }
  if (/liposom|lnp|transfersom|ethosom|phytosom|lipid nanoparticle/.test(s)) {
    return { baseType: 'LIPOSOME', sizeNm: 110, pdi: 0.16, zetaMv: -14, pegylated: /peg|stealth/.test(s), biodegradable: true };
  }
  if (/niosom/.test(s)) {
    return { baseType: 'NIOSOME', sizeNm: 185, pdi: 0.22, zetaMv: -26, pegylated: /peg/.test(s), biodegradable: true };
  }
  if (/nanoemuls|sedds|smedds|snedds|microemuls/.test(s)) {
    return { baseType: 'NANOEMULSION', sizeNm: 75, pdi: 0.21, zetaMv: -12, pegylated: false, biodegradable: true };
  }
  if (/micell|polymersom/.test(s)) {
    return { baseType: 'MICELLES', sizeNm: 65, pdi: 0.18, zetaMv: -8, pegylated: /peg/.test(s), biodegradable: true };
  }
  if (/nanosusp|nanocryst/.test(s)) {
    return { baseType: 'NANOSUSPENSION', sizeNm: 240, pdi: 0.23, zetaMv: -18, pegylated: false, biodegradable: true };
  }
  if (/exosom|extracellular vesicle/.test(s)) {
    return { baseType: 'EXOSOME_EV', sizeNm: 105, pdi: 0.20, zetaMv: -16, pegylated: false, biodegradable: true };
  }
  if (/plga|chitosan|alginate|hydrogel|nanogel|nanofiber|polymer/.test(s)) {
    return { baseType: 'PLGA_NP', sizeNm: 185, pdi: 0.21, zetaMv: /chitosan/.test(s) ? 28 : -16, pegylated: /peg/.test(s), biodegradable: true };
  }
  if (/conjugat|albumin|cyclodextrin/.test(s)) {
    return { baseType: 'POLYMER_CONJUGATE', sizeNm: 120, pdi: 0.16, zetaMv: -14, pegylated: /peg/.test(s), biodegradable: true };
  }
  return { baseType: 'CUSTOM_CARRIER', sizeNm: 140, pdi: 0.22, zetaMv: -12, pegylated: /peg/.test(s), biodegradable: true };
}

/**
 * Live nanocarrier & drug-delivery literature search via Europe PMC (no API key required).
 * Extracts real publication counts, recent safety/toxicity papers, and deterministic physics/risk cues.
 */
export async function searchLiveNanoCarrier(query: string): Promise<LiveCarrierResult> {
  const q = query.trim();
  const base = inferCarrierBaseType(q);
  const epmcQuery = `("${q}") AND (nanoparticle OR nanocarrier OR "drug delivery" OR formulation OR carrier) AND (toxicity OR cytotoxicity OR safety OR hemolysis OR biocompatibility)`;
  const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(epmcQuery)}&format=json&pageSize=6&resultType=core`;

  try {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error('Europe PMC unavailable');
    const data = await resp.json();
    const hitCount = Number(data?.hitCount || 0);
    const rawList: Array<Record<string, unknown>> = Array.isArray(data?.resultList?.result)
      ? data.resultList.result
      : [];

    const papers: LiveCarrierPaper[] = rawList.slice(0, 5).map((r) => ({
      pmid: String(r.pmid || r.id || ''),
      title: String(r.title || 'Untitled publication'),
      year: String(r.pubYear || '—'),
      journal: String(r.journalTitle || (r.journalInfo as { journal?: { title?: string } })?.journal?.title || 'Journal'),
    }));

    const corpus = `${q} ${rawList.map((r) => `${r.title || ''} ${r.abstractText || ''}`).join(' ')}`.toLowerCase();

    const riskSignals: string[] = [];
    if (/hemoly/.test(corpus)) riskSignals.push('Hemolysis / RBC interaction');
    if (/cytotox/.test(corpus)) riskSignals.push('Cytotoxicity reported');
    if (/reactive oxygen|oxidative stress|\bros\b/.test(corpus)) riskSignals.push('ROS / Oxidative stress');
    if (/complement|carpa|immunogen|hypersensit/.test(corpus)) riskSignals.push('Immunogenicity / CARPA');
    if (/accumulat|persist|bioaccum/.test(corpus)) riskSignals.push('Organ persistence / accumulation');
    if (/fibros|inflammat/.test(corpus)) riskSignals.push('Inflammation / fibrosis');
    if (/non-?biodegrad|heavy metal/.test(corpus)) riskSignals.push('Non-biodegradable core');
    if (/biocompatib|safe|low toxic|well tolerated|gras/.test(corpus)) riskSignals.push('Biocompatible precedent noted');

    // Attempt to extract a typical particle size (nm) mentioned in fetched abstracts (clamped 5–800 nm)
    let suggestedSizeNm = base.sizeNm;
    const nmMatch = corpus.match(/\b(\d{2,3}(?:\.\d+)?)\s*nm\b/);
    if (nmMatch) {
      const parsed = Math.round(Number(nmMatch[1]));
      if (parsed >= 5 && parsed <= 800) suggestedSizeNm = parsed;
    }

    const summaryNote =
      hitCount > 0
        ? `Live literature match: ${hitCount.toLocaleString()} safety/delivery papers found for "${q}". Mapped to ${base.baseType.replace(/_/g, ' ')} physics baseline (${suggestedSizeNm} nm, ${base.zetaMv >= 0 ? '+' : ''}${base.zetaMv} mV).`
        : `No indexed safety papers matched "${q}" directly — mapped to ${base.baseType.replace(/_/g, ' ')} baseline for custom screening.`;

    return {
      query: q,
      hitCount,
      baseType: base.baseType,
      suggestedSizeNm,
      suggestedPdi: base.pdi,
      suggestedZetaMv: base.zetaMv,
      suggestedPegylated: base.pegylated,
      suggestedBiodegradable: base.biodegradable,
      riskSignals,
      summaryNote,
      papers,
      source: 'EUROPE_PMC_LIVE',
    };
  } catch {
    return {
      query: q,
      hitCount: 0,
      baseType: base.baseType,
      suggestedSizeNm: base.sizeNm,
      suggestedPdi: base.pdi,
      suggestedZetaMv: base.zetaMv,
      suggestedPegylated: base.pegylated,
      suggestedBiodegradable: base.biodegradable,
      riskSignals: ['Offline fallback — adjust physics sliders manually'],
      summaryNote: `Live engine unreachable — applied local baseline (${base.baseType.replace(/_/g, ' ')}) for "${q}".`,
      papers: [],
      source: 'LOCAL_FALLBACK',
    };
  }
}
