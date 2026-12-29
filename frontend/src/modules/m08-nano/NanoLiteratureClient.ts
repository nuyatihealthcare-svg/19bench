import type { LiteratureRef, NanoCarrierType } from '../../types/module8';

const CARRIER_QUERY_TERMS: Record<NanoCarrierType, string> = {
  SLN: '("solid lipid nanoparticle" OR SLN)',
  NLC: '("nanostructured lipid carrier" OR NLC)',
  LIPOSOME: '(liposome OR liposomal)',
  NIOSOME: '(niosome OR niosomal)',
  PLGA_NP: '(PLGA OR "polymeric nanoparticle")',
  NANOEMULSION: '(nanoemulsion OR SEDDS OR SNEDDS)',
  LNP: '("lipid nanoparticle" OR LNP)',
  MICELLE: '("polymeric micelle" OR micelle)',
  NANOCRYSTAL: '(nanocrystal OR nanosuspension)',
};

/**
 * Live open-access scholarly literature fetcher using PubMed E-utilities
 * and Europe PMC REST APIs (public, CORS-friendly, legally clean).
 */
export async function fetchNanoLiterature(
  apiName: string,
  carrier: NanoCarrierType
): Promise<LiteratureRef[]> {
  const cleanApi = apiName.trim().split(/[\s(]/)[0] || apiName.trim();
  const term = `${cleanApi} AND ${CARRIER_QUERY_TERMS[carrier]}`;
  const results: LiteratureRef[] = [];

  // 1. Try Europe PMC (single-step JSON with title/author/journal/DOI/PMID)
  try {
    const url = `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(term)}&format=json&pageSize=6&sort=CITED%20desc`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const items = data?.resultList?.result || [];
      for (const it of items) {
        if (!it?.title) continue;
        const pmid = it.pmid ? String(it.pmid) : '';
        const doi = it.doi ? String(it.doi) : '';
        results.push({
          id: pmid || doi || `epmc_${results.length}`,
          source: pmid ? 'PubMed' : 'Europe PMC',
          title: String(it.title).replace(/<[^>]+>/g, ''),
          authors: String(it.authorString || 'Authors listed in record').slice(0, 90),
          journal: String(it.journalTitle || 'Indexed Journal'),
          year: String(it.pubYear || '—'),
          url: pmid
            ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
            : doi
              ? `https://doi.org/${doi}`
              : `https://europepmc.org/search?query=${encodeURIComponent(it.title)}`,
        });
      }
    }
  } catch {
    // Graceful fallback below
  }

  // 2. Fallback to NCBI PubMed E-utilities if Europe PMC returned empty
  if (results.length === 0) {
    try {
      const sUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(term)}&retmode=json&retmax=5&sort=relevance`;
      const sRes = await fetch(sUrl);
      if (sRes.ok) {
        const sData = await sRes.json();
        const ids: string[] = sData?.esearchresult?.idlist || [];
        if (ids.length > 0) {
          const sumUrl = `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&id=${ids.join(',')}&retmode=json`;
          const sumRes = await fetch(sumUrl);
          if (sumRes.ok) {
            const sumData = await sumRes.json();
            for (const id of ids) {
              const rec = sumData?.result?.[id];
              if (!rec?.title) continue;
              results.push({
                id,
                source: 'PubMed',
                title: String(rec.title),
                authors: Array.isArray(rec.authors)
                  ? rec.authors.slice(0, 3).map((a: any) => a.name).join(', ')
                  : 'PubMed Record',
                journal: String(rec.fulljournalname || rec.source || 'PubMed'),
                year: String((rec.pubdate || '').slice(0, 4) || '—'),
                url: `https://pubmed.ncbi.nlm.nih.gov/${id}/`,
              });
            }
          }
        }
      }
    } catch {
      // Return empty gracefully so UI shows direct PubMed search link
    }
  }

  return results.slice(0, 8);
}

export function buildScholarSearchUrl(apiName: string, carrier: NanoCarrierType): string {
  const q = `${apiName} ${carrier.replace(/_/g, ' ')} drug delivery`;
  return `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(q)}`;
}
