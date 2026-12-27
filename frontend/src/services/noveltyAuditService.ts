import type { ChemblBioactivitySummary } from './chemblService';

export interface SimilarAnalog {
  cid: string;
  title: string;
  formula: string;
  mw: number;
  inchikey: string;
  pubchemUrl: string;
}

export interface NoveltyPaperHit {
  pmid: string;
  title: string;
  year: string;
  journal: string;
  pubmedUrl: string;
}

export type NoveltyVerdictCode =
  | 'EXACT_MATCH_MARKETED'
  | 'EXACT_MATCH_KNOWN'
  | 'SALT_OR_COCRYSTAL_FORM'
  | 'CLOSE_ANALOG_CLUSTER'
  | 'NOVEL_CHEMICAL_SPACE';

export interface MarketNoveltyAudit {
  checkedAt: string;
  smiles: string;
  verdict: NoveltyVerdictCode;
  verdictLabel: string;
  noveltyScore: number; // 0-100 deterministic heuristic screening score
  exactPubchemCid: string | null;
  exactMatchCount: number;
  similarAnalogCount: number;
  similarityThresholdPct: number;
  pubmedTotalHits: number;
  chemblMaxPhase: number | null;
  analogs: SimilarAnalog[];
  papers: NoveltyPaperHit[];
  rationale: string[];
  sources: {
    pubchemExact: 'LIVE' | 'NO_HIT' | 'OFFLINE';
    pubchemSim: 'LIVE' | 'NO_HIT' | 'OFFLINE';
    pubmed: 'LIVE' | 'NO_HIT' | 'OFFLINE';
    chembl: 'LIVE' | 'NO_HIT';
  };
  links: {
    pubchem: string;
    pubmed: string;
    googleScholar: string;
    googlePatents: string;
    espacenet: string;
    wipo: string;
    clinicalTrials: string;
  };
}

const CACHE_KEY = '19bench_novelty_audit_v1';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;

function readCache(key: string): MarketNoveltyAudit | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, { savedAt: number; data: MarketNoveltyAudit }>;
    const hit = map[key];
    if (hit && Date.now() - hit.savedAt < CACHE_TTL_MS) return hit.data;
  } catch {
    // ignore
  }
  return null;
}

function writeCache(key: string, data: MarketNoveltyAudit) {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const map: Record<string, { savedAt: number; data: MarketNoveltyAudit }> = raw ? JSON.parse(raw) : {};
    map[key] = { savedAt: Date.now(), data };
    const keys = Object.keys(map);
    if (keys.length > 15) {
      keys.sort((a, b) => map[a].savedAt - map[b].savedAt);
      for (let i = 0; i < keys.length - 15; i++) delete map[keys[i]];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

async function fetchJsonSafe(url: string, timeoutMs = 8000): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Rigorous live Market & Structural Novelty Audit across:
 *   1. PubChem PUG-REST Exact SMILES Match
 *   2. PubChem Fast 2D Similarity (Tanimoto >= 85%)
 *   3. PubMed E-utilities Literature Count & Top Papers
 *   4. EBI ChEMBL Clinical / Marketed Phase (passed in if fetched)
 */
export async function runMarketNoveltyAudit(params: {
  smiles: string;
  commonName: string;
  inchikey?: string;
  isSaltOrMixture: boolean;
  chemblData?: ChemblBioactivitySummary | null;
  bypassCache?: boolean;
}): Promise<MarketNoveltyAudit> {
  const smi = params.smiles.trim();
  const name = (params.commonName || smi).trim();
  const qName = encodeURIComponent(name);
  const qSmi = encodeURIComponent(smi);
  const qKey = params.inchikey ? encodeURIComponent(params.inchikey) : qName;
  const cacheKey = `${smi}::${params.chemblData?.maxPhase ?? 'na'}`;

  if (!params.bypassCache) {
    const cached = readCache(cacheKey);
    if (cached) return cached;
  }

  const threshold = 85;
  const coreSmi = smi.includes('.') ? smi.split('.').sort((a, b) => b.length - a.length)[0] : smi;
  const qCore = encodeURIComponent(coreSmi);

  const [exactJson, simJson, pmSearchJson] = await Promise.all([
    smi
      ? fetchJsonSafe(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${qSmi}/cids/JSON`)
      : Promise.resolve(null),
    coreSmi
      ? fetchJsonSafe(
          `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/fastsimilarity_2d/smiles/${qCore}/cids/JSON?Threshold=${threshold}&MaxRecords=8`
        )
      : Promise.resolve(null),
    fetchJsonSafe(
      `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=5&term=${qName}`
    ),
  ]);

  const exactCids: string[] = Array.isArray(exactJson?.IdentifierList?.CID)
    ? exactJson.IdentifierList.CID.map(String)
    : [];
  const exactCid = exactCids.length > 0 && exactCids[0] !== '0' ? exactCids[0] : null;

  const simCids: string[] = Array.isArray(simJson?.IdentifierList?.CID)
    ? simJson.IdentifierList.CID.map(String).filter((id: string) => id && id !== '0')
    : [];

  // Hydrate analog properties from PubChem in one batch request
  let analogs: SimilarAnalog[] = [];
  if (simCids.length > 0) {
    const propJson = await fetchJsonSafe(
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${simCids.slice(0, 8).join(',')}/property/Title,MolecularFormula,MolecularWeight,InChIKey/JSON`
    );
    const props = propJson?.PropertyTable?.Properties;
    if (Array.isArray(props)) {
      analogs = props.map((p: any) => ({
        cid: String(p.CID),
        title: p.Title || `CID ${p.CID}`,
        formula: p.MolecularFormula || '—',
        mw: Number(p.MolecularWeight) || 0,
        inchikey: p.InChIKey || '—',
        pubchemUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${p.CID}`,
      }));
    }
  }

  // Hydrate PubMed hits
  const pmCount = Number(pmSearchJson?.esearchresult?.count || 0);
  const pmIds: string[] = Array.isArray(pmSearchJson?.esearchresult?.idlist)
    ? pmSearchJson.esearchresult.idlist
    : [];
  let papers: NoveltyPaperHit[] = [];
  if (pmIds.length > 0) {
    const sumJson = await fetchJsonSafe(
      `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${pmIds.join(',')}`
    );
    const result = sumJson?.result;
    if (result) {
      papers = pmIds
        .map((id) => result[id])
        .filter(Boolean)
        .map((item: any) => ({
          pmid: String(item.uid),
          title: item.title || `PMID ${item.uid}`,
          year: String(item.pubdate || '').slice(0, 4) || '—',
          journal: item.source || 'PubMed',
          pubmedUrl: `https://pubmed.ncbi.nlm.nih.gov/${item.uid}/`,
        }));
    }
  }

  const maxPhase = params.chemblData?.maxPhase ?? null;
  const nonExactAnalogs = analogs.filter((a) => a.cid !== exactCid);

  // Deterministic screening verdict
  let verdict: NoveltyVerdictCode;
  let verdictLabel: string;
  let noveltyScore: number;
  const rationale: string[] = [];

  if (exactCid && maxPhase !== null && maxPhase >= 4) {
    verdict = 'EXACT_MATCH_MARKETED';
    verdictLabel = 'Existing Marketed Drug (Phase 4)';
    noveltyScore = 10;
    rationale.push(`Exact SMILES matches PubChem CID ${exactCid} and ChEMBL reports Max Clinical Phase 4 (approved drug).`);
    rationale.push('Composition-of-matter novelty is absent; explore novel formulations, combinations, salts, or new indications.');
  } else if (exactCid) {
    verdict = 'EXACT_MATCH_KNOWN';
    verdictLabel = 'Known Chemical Entity (Exact PubChem Match)';
    noveltyScore = maxPhase !== null && maxPhase >= 1 ? 22 : 30;
    rationale.push(`Exact SMILES matches PubChem CID ${exactCid}.`);
    if (maxPhase !== null) rationale.push(`ChEMBL records Max Clinical Phase ${maxPhase}.`);
    if (pmCount > 0) rationale.push(`PubMed indexes ${pmCount.toLocaleString()} record(s) for "${name}".`);
  } else if (params.isSaltOrMixture && nonExactAnalogs.length > 0) {
    verdict = 'SALT_OR_COCRYSTAL_FORM';
    verdictLabel = 'Salt / Co-crystal / Mixture of Known Core';
    noveltyScore = 48;
    rationale.push('No exact match for the full multi-component SMILES, but the parent core matches known PubChem structure(s) ≥85% Tanimoto.');
    rationale.push('Novel salt/co-crystal forms may still offer solid-state, solubility, or formulation IP — verify against salt patents.');
  } else if (nonExactAnalogs.length > 0) {
    verdict = 'CLOSE_ANALOG_CLUSTER';
    verdictLabel = 'Close Analog / Derivative (Existing Market Space)';
    noveltyScore = Math.max(45, 76 - Math.min(28, nonExactAnalogs.length * 4));
    rationale.push(`No exact PubChem match for your edited SMILES, but ${nonExactAnalogs.length} close analog(s) share ≥${threshold}% 2D Tanimoto similarity.`);
    rationale.push('Likely sits inside a known chemical series / Markush patent neighborhood — compare against top analogs below before claiming novelty.');
  } else {
    verdict = 'NOVEL_CHEMICAL_SPACE';
    verdictLabel = 'Candidate Novel Chemical Space (Preliminary)';
    noveltyScore = pmCount > 0 ? 78 : 88;
    rationale.push(`No exact PubChem match and 0 PubChem analogs at ≥${threshold}% 2D Tanimoto similarity.`);
    rationale.push('Preliminary screen suggests unexplored chemical space — ALWAYS confirm with Reaxys/SciFinder, Markush patent claims, and Espacenet/WIPO before filing.');
  }

  if (exactCid) {
    rationale.push(`Found ${analogs.length} structural neighbor(s) at ≥${threshold}% Tanimoto similarity.`);
  }

  const audit: MarketNoveltyAudit = {
    checkedAt: new Date().toISOString(),
    smiles: smi,
    verdict,
    verdictLabel,
    noveltyScore,
    exactPubchemCid: exactCid,
    exactMatchCount: exactCid ? 1 : 0,
    similarAnalogCount: nonExactAnalogs.length,
    similarityThresholdPct: threshold,
    pubmedTotalHits: pmCount,
    chemblMaxPhase: maxPhase,
    analogs,
    papers,
    rationale,
    sources: {
      pubchemExact: exactJson ? (exactCid ? 'LIVE' : 'NO_HIT') : 'OFFLINE',
      pubchemSim: simJson ? (simCids.length ? 'LIVE' : 'NO_HIT') : 'OFFLINE',
      pubmed: pmSearchJson ? (pmCount > 0 ? 'LIVE' : 'NO_HIT') : 'OFFLINE',
      chembl: params.chemblData ? 'LIVE' : 'NO_HIT',
    },
    links: {
      pubchem: exactCid
        ? `https://pubchem.ncbi.nlm.nih.gov/compound/${exactCid}`
        : `https://pubchem.ncbi.nlm.nih.gov/#query=${qCore}`,
      pubmed: `https://pubmed.ncbi.nlm.nih.gov/?term=${qName}`,
      googleScholar: `https://scholar.google.com/scholar?q=${qName}`,
      googlePatents: `https://patents.google.com/?q=${qName}+${encodeURIComponent(params.inchikey || coreSmi.slice(0, 28))}`,
      espacenet: `https://worldwide.espacenet.com/patent/search?q=${qKey}`,
      wipo: `https://patentscope.wipo.int/search/en/search.jsf?queryString=${qName}`,
      clinicalTrials: `https://clinicaltrials.gov/search?term=${qName}`,
    },
  };

  writeCache(cacheKey, audit);
  return audit;
}
