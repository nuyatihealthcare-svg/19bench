export interface ChemblBioactivitySummary {
  chemblId: string;
  prefName: string;
  maxPhase: number | null;
  moleculeType: string;
  totalActivities: number;
  ic50Count: number;
  kiCount: number;
  ec50Count: number;
  topTargets: Array<{ name: string; count: number }>;
  chemblUrl: string;
  source: 'ChEMBL Live' | 'Unavailable';
}

const CHEMBL_API = 'https://www.ebi.ac.uk/chembl/api/data';
const CACHE_KEY = '19bench_chembl_cache_v1';
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;

function readCache(key: string): ChemblBioactivitySummary | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, { savedAt: number; data: ChemblBioactivitySummary }>;
    const hit = map[key];
    if (hit && Date.now() - hit.savedAt < CACHE_TTL_MS) return hit.data;
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCache(key: string, data: ChemblBioactivitySummary) {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const map: Record<string, { savedAt: number; data: ChemblBioactivitySummary }> = raw ? JSON.parse(raw) : {};
    map[key] = { savedAt: Date.now(), data };
    const keys = Object.keys(map);
    if (keys.length > 25) {
      keys.sort((a, b) => map[a].savedAt - map[b].savedAt);
      for (let i = 0; i < keys.length - 25; i++) delete map[keys[i]];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

async function fetchJson(url: string, timeoutMs = 5500): Promise<Record<string, unknown>> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), timeoutMs);
  const res = await fetch(url, { signal: c.signal });
  clearTimeout(t);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

export async function fetchChemblSummary(
  commonName: string,
  smiles?: string
): Promise<ChemblBioactivitySummary | null> {
  const cleanName = (commonName || '').replace(/\s*\(.*salt\)/i, '').trim();
  const cacheKey = `${cleanName.toLowerCase()}|${(smiles || '').slice(0, 40)}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;

  try {
    // 1. Lookup molecule by preferred name first, then by canonical SMILES flexmatch
    let molObj: Record<string, unknown> | undefined;
    if (cleanName && cleanName.length >= 3 && !/^new entity|^pubchem cid/i.test(cleanName)) {
      const byName = await fetchJson(
        `${CHEMBL_API}/molecule.json?pref_name__iexact=${encodeURIComponent(cleanName)}&limit=1`
      );
      molObj = ((byName.molecules as Array<Record<string, unknown>>) || [])[0];
    }
    if (!molObj && smiles) {
      const baseSmi = smiles.split('.')[0].trim();
      const bySmi = await fetchJson(
        `${CHEMBL_API}/molecule.json?molecule_structures__canonical_smiles__flexmatch=${encodeURIComponent(baseSmi)}&limit=1`
      );
      molObj = ((bySmi.molecules as Array<Record<string, unknown>>) || [])[0];
    }
    if (!molObj || !molObj.molecule_chembl_id) return null;

    const chemblId = String(molObj.molecule_chembl_id);
    // 2. Fetch bioactivity counts & top targets concurrently
    const [allAct, ic50Act, kiAct, ec50Act] = await Promise.all([
      fetchJson(`${CHEMBL_API}/activity.json?molecule_chembl_id=${encodeURIComponent(chemblId)}&limit=40`),
      fetchJson(`${CHEMBL_API}/activity.json?molecule_chembl_id=${encodeURIComponent(chemblId)}&standard_type=IC50&limit=1`),
      fetchJson(`${CHEMBL_API}/activity.json?molecule_chembl_id=${encodeURIComponent(chemblId)}&standard_type=Ki&limit=1`),
      fetchJson(`${CHEMBL_API}/activity.json?molecule_chembl_id=${encodeURIComponent(chemblId)}&standard_type=EC50&limit=1`),
    ]);

    const activities = (allAct.activities as Array<Record<string, unknown>>) || [];
    const targetFreq = new Map<string, number>();
    for (const a of activities) {
      const name = String(a.target_pref_name || '').trim();
      if (!name || /unchecked|single protein/i.test(name) === false && name.length < 3) continue;
      if (name === 'Unchecked') continue;
      targetFreq.set(name, (targetFreq.get(name) || 0) + 1);
    }
    const topTargets = Array.from(targetFreq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, count]) => ({ name, count }));

    const summary: ChemblBioactivitySummary = {
      chemblId,
      prefName: String(molObj.pref_name || cleanName || chemblId),
      maxPhase: molObj.max_phase !== null && molObj.max_phase !== undefined ? Number(molObj.max_phase) : null,
      moleculeType: String(molObj.molecule_type || 'Small molecule'),
      totalActivities: Number((allAct.page_meta as { total_count?: number })?.total_count || 0),
      ic50Count: Number((ic50Act.page_meta as { total_count?: number })?.total_count || 0),
      kiCount: Number((kiAct.page_meta as { total_count?: number })?.total_count || 0),
      ec50Count: Number((ec50Act.page_meta as { total_count?: number })?.total_count || 0),
      topTargets,
      chemblUrl: `https://www.ebi.ac.uk/chembl/compound_report_card/${encodeURIComponent(chemblId)}/`,
      source: 'ChEMBL Live',
    };
    writeCache(cacheKey, summary);
    return summary;
  } catch {
    return null;
  }
}
