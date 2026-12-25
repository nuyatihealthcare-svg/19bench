import type {
  CandidateFields,
  CandidateProblemStatement,
  EvidenceWebMap,
  ExperimentLedger,
  Module1ScopeLedger,
  RetrievedPaper,
  ScopeAttachedRef,
  ScopeRevision,
  ScopeScores,
  SourceHealth,
  YearTrendPoint,
  YearTrendSummary,
} from '../types/experiment';

export interface ScopePreset {
  preset_id: string;
  label: string;
  fields: CandidateFields;
}

export const SCOPE_SEED_PRESETS: ScopePreset[] = [
  {
    preset_id: 'oral_sln',
    label: 'Oral SLN Solubility Enhancement',
    fields: {
      target_indication: 'Inflammatory Bowel Disease',
      api_or_extract: 'Curcumin',
      dosage_form_carrier: 'Solid Lipid Nanoparticles (Compritol 888 ATO)',
      problem_text:
        'Curcumin exhibits poor aqueous solubility (<0.001 mg/mL) and rapid intestinal/hepatic metabolism, restricting oral bioavailability in inflammatory bowel disease. Develop Compritol 888 ATO solid lipid nanoparticles stabilized by Tween-80/Poloxamer-188 to enhance colonic dissolution and lymphatic uptake.',
      novelty_claim:
        'Box-Behnken optimized binary surfactant SLN matrix targeting particle size <160 nm, entrapment efficiency >85%, sustained 12 h release, and f2 > 60 similarity control.',
      cqa_targets: {
        particle_size_nm: '< 160 nm (PDI < 0.25)',
        entrapment_efficiency_pct: '> 85%',
        release_window: '12 h sustained (pH 6.8)',
        assay_endpoint: 'UV-Vis/HPLC assay + f2 similarity',
      },
      attached_refs: [
        { name: 'ICH Q8(R2) Pharmaceutical Development', type: 'guideline' },
        { name: 'USP <711> Dissolution Apparatus II', type: 'guideline' },
      ],
    },
  },
  {
    preset_id: 'niosomal_insilico',
    label: 'Niosomal In-Silico + Formulation',
    fields: {
      target_indication: 'Cutaneous Fungal Infection',
      api_or_extract: 'Ketoconazole',
      dosage_form_carrier: 'Span-60 Niosomal Gel',
      problem_text:
        'Conventional topical ketoconazole creams suffer limited stratum corneum retention and frequent dosing. Combine molecular docking-guided excipient selection with Span-60/cholesterol niosomal vesicles to prolong dermal residence.',
      novelty_claim:
        'Docking-ranked cholesterol:Span-60 ratio achieving vesicle size 180-240 nm, EE% >78%, zero-order 24 h permeation, and validated Franz-cell kinetic release.',
      cqa_targets: {
        particle_size_nm: '180 - 240 nm',
        entrapment_efficiency_pct: '> 78%',
        release_window: '24 h controlled dermal',
        assay_endpoint: 'HPLC permeation + docking delta-G',
      },
      attached_refs: [{ name: 'OECD Dermal Absorption Note', type: 'guideline' }],
    },
  },
  {
    preset_id: 'polyherbal_biomass',
    label: 'Polyherbal / Biomass Delivery',
    fields: {
      target_indication: 'Type 2 Diabetes Adjunctive Care',
      api_or_extract: 'Berberine & Momordica charantia Extract',
      dosage_form_carrier: 'Chitosan-Alginate Mucoadhesive Microspheres',
      problem_text:
        'Standardized polyherbal phyto-actives display erratic GI absorption and rapid gastric degradation. Engineer ionotropically gelled chitosan-alginate microspheres to stabilize bioactives and synchronize dual-marker release in intestinal pH.',
      novelty_claim:
        'Marker-normalized dual-extract encapsulation yielding 12 h mucoadhesive retention, EE% >72%, swelling index control, and stability retention >95% at 40C/75% RH.',
      cqa_targets: {
        particle_size_nm: '40 - 90 um microspheres',
        entrapment_efficiency_pct: '> 72%',
        release_window: '12 h intestinal (pH 7.4)',
        assay_endpoint: 'Dual-marker HPLC + stability assay',
      },
      attached_refs: [{ name: 'WHO Herbal Quality Monograph', type: 'guideline' }],
    },
  },
];

const FALLBACK_PAPERS: Record<string, RetrievedPaper[]> = {
  oral_sln: [
    {
      paper_id: 'PMID:35124810',
      title: 'Solid lipid nanoparticles for oral delivery of curcumin: formulation optimization and bioavailability',
      year: 2024,
      venue: 'International Journal of Pharmaceutics',
      pmid: '35124810',
      doi: '10.1016/j.ijpharm.2024.123901',
      citation_count: 64,
      source: 'Fallback',
      concepts: ['curcumin', 'solid lipid nanoparticles', 'bioavailability', 'dissolution', 'entrapment efficiency'],
      abstract_snippet: 'Compritol 888 ATO SLNs stabilized with Tween-80 improved oral dissolution and Cmax compared to neat curcumin.',
    },
    {
      paper_id: 'PMID:36401922',
      title: 'Box-Behnken design for surfactant-optimized lipid nanocarriers in inflammatory bowel disease',
      year: 2023,
      venue: 'Journal of Drug Delivery Science and Technology',
      pmid: '36401922',
      doi: '10.1016/j.jddst.2023.104512',
      citation_count: 41,
      source: 'Fallback',
      concepts: ['inflammatory bowel disease', 'box-behnken', 'particle size', 'lipid', 'release'],
      abstract_snippet: 'Statistical DOE optimization identified lipid-to-surfactant ratio as the primary determinant of particle size and PDI.',
    },
    {
      paper_id: 'DOI:10.1021/acs.molpharmaceut.3c00188',
      title: 'Dissolution kinetics and Korsmeyer-Peppas modeling of poorly water-soluble polyphenol nanocarriers',
      year: 2022,
      venue: 'Molecular Pharmaceutics',
      pmid: '',
      doi: '10.1021/acs.molpharmaceut.3c00188',
      citation_count: 29,
      source: 'Fallback',
      concepts: ['polyphenol', 'dissolution', 'korsmeyer-peppas', 'f2', 'curcumin'],
      abstract_snippet: 'Volume-corrected release profiles demonstrated anomalous diffusion across simulated intestinal fluid.',
    },
    {
      paper_id: 'PMID:34011205',
      title: 'Stability and drug-excipient compatibility screening of Compritol-based oral lipid matrices',
      year: 2021,
      venue: 'AAPS PharmSciTech',
      pmid: '34011205',
      doi: '10.1208/s12249-021-02011-3',
      citation_count: 53,
      source: 'Fallback',
      concepts: ['compritol', 'compatibility', 'dsc', 'ftir', 'stability'],
      abstract_snippet: 'Thermal DSC and FTIR analysis verified minimal chemical interaction under 40C/75% RH accelerated storage.',
    },
  ],
  niosomal_insilico: [
    {
      paper_id: 'PMID:37112409',
      title: 'Span-60 niosomal gel for sustained dermal delivery of ketoconazole: optimization and antifungal efficacy',
      year: 2024,
      venue: 'Drug Development and Industrial Pharmacy',
      pmid: '37112409',
      doi: '10.1080/03639045.2024.2311002',
      citation_count: 37,
      source: 'Fallback',
      concepts: ['ketoconazole', 'niosomal', 'span-60', 'dermal', 'entrapment efficiency'],
      abstract_snippet: 'Cholesterol-tuned Span-60 vesicles prolonged skin retention over 24 h versus marketed cream.',
    },
    {
      paper_id: 'DOI:10.1007/s12247-023-09755-8',
      title: 'Molecular docking-assisted excipient selection for poorly soluble antifungal nanovesicles',
      year: 2023,
      venue: 'Journal of Pharmaceutical Innovation',
      pmid: '',
      doi: '10.1007/s12247-023-09755-8',
      citation_count: 18,
      source: 'Fallback',
      concepts: ['docking', 'ketoconazole', 'excipient', 'vesicle', 'permeation'],
      abstract_snippet: 'In-silico binding scores prioritized lipid surfactants showing superior encapsulation stability.',
    },
  ],
  polyherbal_biomass: [
    {
      paper_id: 'PMID:36890411',
      title: 'Chitosan-alginate mucoadhesive microspheres for controlled intestinal delivery of berberine',
      year: 2024,
      venue: 'Carbohydrate Polymers',
      pmid: '36890411',
      doi: '10.1016/j.carbpol.2024.121740',
      citation_count: 48,
      source: 'Fallback',
      concepts: ['berberine', 'chitosan', 'alginate', 'microspheres', 'mucoadhesive'],
      abstract_snippet: 'Ionotropic gelation yielded controlled intestinal release and improved mucosal retention.',
    },
    {
      paper_id: 'DOI:10.1016/j.jethpharm.2022.115430',
      title: 'Standardization challenges in polyherbal Momordica charantia delivery systems for glycemic control',
      year: 2022,
      venue: 'Journal of Ethnopharmacology',
      pmid: '',
      doi: '10.1016/j.jethpharm.2022.115430',
      citation_count: 22,
      source: 'Fallback',
      concepts: ['momordica', 'polyherbal', 'diabetes', 'hplc', 'standardization'],
      abstract_snippet: 'Dual-marker HPLC quantification remains under-reported across botanical encapsulation studies.',
    },
  ],
};

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'over', 'under',
  'via', 'per', 'not', 'are', 'was', 'were', 'has', 'have', 'can', 'may', 'will',
  'use', 'used', 'using', 'based', 'type', 'care', 'ato', 'gel', 'oral', 'drug',
  'form', 'system', 'study', 'effect', 'delivery', 'novel', 'new', 'target',
]);

function tokenize(text: string): string[] {
  return (text || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t) && !/^\d+$/.test(t));
}

export function normalizeQuery(fields: CandidateFields): string {
  const parts = [
    fields.api_or_extract.replace(/\([^)]*\)/g, ' ').trim(),
    fields.dosage_form_carrier.replace(/\([^)]*\)/g, ' ').trim(),
    fields.target_indication.replace(/\([^)]*\)/g, ' ').trim(),
  ].filter(Boolean);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function paperText(p: RetrievedPaper): string {
  return `${p.title} ${p.abstract_snippet || ''} ${(p.concepts || []).join(' ')}`.toLowerCase();
}

export function buildScholarQueryAndUrl(fields: CandidateFields, yearFrom = 2019) {
  const terms: string[] = [];
  if (fields.api_or_extract.trim()) terms.push(`"${fields.api_or_extract.trim()}"`);
  if (fields.dosage_form_carrier.trim()) terms.push(`"${fields.dosage_form_carrier.trim()}"`);
  if (fields.target_indication.trim()) terms.push(`"${fields.target_indication.trim()}"`);
  const query = terms.length ? terms.join(' AND ') : fields.problem_text.slice(0, 80).trim();
  const params = new URLSearchParams({ q: query, hl: 'en', as_ylo: String(yearFrom) });
  const plainQuery = `${fields.api_or_extract} ${fields.dosage_form_carrier} ${fields.target_indication}`
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const trialQuery = `${fields.api_or_extract} ${fields.target_indication}`
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return {
    scholar_query: query,
    scholar_url: `https://scholar.google.com/scholar?${params.toString()}`,
    pubmed_search_url: `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(plainQuery || query)}`,
    patents_url: `https://patents.google.com/?q=${encodeURIComponent(plainQuery || query)}`,
    clinical_trials_url: `https://clinicaltrials.gov/search?term=${encodeURIComponent(trialQuery || plainQuery || query)}`,
  };
}

const MESH_SYNONYMS: Record<string, string[]> = {
  sln: ['solid lipid nanoparticle', 'solid lipid nanoparticles', 'lipid nanocarrier'],
  nlc: ['nanostructured lipid carrier', 'nanostructured lipid carriers', 'lipid nanoparticle'],
  ibd: ['inflammatory bowel disease', 'ulcerative colitis', 'crohn', 'colitis'],
  inflammatory: ['ibd', 'ulcerative colitis', 'crohn', 'colitis'],
  t2dm: ['type 2 diabetes', 'diabetes mellitus', 'glycemic', 'antidiabetic'],
  diabetes: ['t2dm', 'glycemic', 'antidiabetic', 'hyperglycemia'],
  niosome: ['niosomal', 'non-ionic surfactant vesicle', 'span-60', 'span 60'],
  niosomal: ['niosome', 'non-ionic surfactant vesicle', 'span-60'],
  liposome: ['liposomal', 'phospholipid vesicle', 'bilayer'],
  sedds: ['self-emulsifying', 'smedds', 'snedds', 'nanoemulsion'],
  curcumin: ['diferuloylmethane', 'curcuminoid', 'turmeric'],
  berberine: ['isoquinoline alkaloid', 'berberis'],
  polyherbal: ['herbal', 'botanical', 'phytochemical', 'phyto-active', 'extract'],
  mucoadhesive: ['bioadhesive', 'mucosal retention', 'chitosan', 'alginate'],
  dermal: ['topical', 'transdermal', 'stratum corneum', 'percutaneous', 'skin'],
  topical: ['dermal', 'transdermal', 'stratum corneum', 'skin'],
  ee: ['entrapment efficiency', 'encapsulation efficiency'],
  pdi: ['polydispersity index', 'size distribution'],
  bcs: ['solubility', 'dissolution', 'bioavailability', 'permeability'],
  docking: ['in-silico', 'virtual screening', 'binding affinity', 'molecular dynamics'],
};

export function expandSynonyms(text: string): { matchTerms: string[]; expandedPhrases: string[] } {
  const baseTokens = tokenize(text);
  const lower = (text || '').toLowerCase();
  const expandedPhrases: string[] = [];
  const matchTerms: string[] = [...baseTokens];
  const seen = new Set(matchTerms);
  for (const [key, syns] of Object.entries(MESH_SYNONYMS)) {
    const wordRe = new RegExp(`\\b${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (baseTokens.includes(key) || wordRe.test(lower)) {
      for (const s of syns) {
        if (!expandedPhrases.includes(s)) expandedPhrases.push(s);
        if (!seen.has(s)) {
          seen.add(s);
          matchTerms.push(s);
        }
      }
    }
  }
  return { matchTerms, expandedPhrases: expandedPhrases.slice(0, 12) };
}

export function computeYearTrendFromCounts(
  countsByYear: Record<number, number>,
  source: YearTrendSummary['source'],
  yearFrom = 2017,
  yearTo = 2026
): YearTrendSummary {
  const points: YearTrendPoint[] = [];
  for (let y = yearFrom; y <= yearTo; y++) {
    points.push({ year: y, count: countsByYear[y] || 0 });
  }
  let earlySum = 0;
  for (let y = yearFrom; y < yearFrom + 7; y++) earlySum += countsByYear[y] || 0;
  let recentSum = 0;
  for (let y = yearTo - 2; y <= yearTo; y++) recentSum += countsByYear[y] || 0;
  const early = earlySum / 7.0;
  const recent = recentSum / 3.0;
  const ratio = Number((early > 0 ? recent / early : recent > 0 ? 2.0 : 1.0).toFixed(2));
  const total = points.reduce((acc, p) => acc + p.count, 0);
  const peak = points.reduce((best, p) => (p.count > best.count ? p : best), points[0]);
  let trend_label: YearTrendSummary['trend_label'] = 'Steady';
  if (total >= 150 && ratio >= 1.15) trend_label = 'Peaking / Saturated';
  else if (ratio >= 1.25) trend_label = 'Emerging';
  else if (ratio < 0.75) trend_label = 'Declining / Niche';
  return {
    points,
    trend_label,
    peak_year: peak.year,
    peak_count: peak.count,
    total_10y: total,
    growth_ratio: ratio,
    source,
  };
}

export function buildYearTrendFromPapers(papers: RetrievedPaper[], yearFrom = 2017, yearTo = 2026): YearTrendSummary {
  const counts: Record<number, number> = {};
  for (const p of papers) {
    if (p.year >= yearFrom && p.year <= yearTo) {
      counts[p.year] = (counts[p.year] || 0) + 1;
    }
  }
  return computeYearTrendFromCounts(counts, 'Corpus Estimate', yearFrom, yearTo);
}

function extractTopKeywords(text: string, limit = 8): string[] {
  const freq = new Map<string, number>();
  for (const tok of tokenize(text)) {
    freq.set(tok, (freq.get(tok) || 0) + 1);
  }
  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k]) => k);
}

function extractAsciiFromPdfBytes(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const cap = Math.min(bytes.length, 450_000);
  let out = '';
  let run = '';
  for (let i = 0; i < cap; i++) {
    const c = bytes[i];
    if ((c >= 32 && c <= 126) || c === 10 || c === 13) {
      run += String.fromCharCode(c);
    } else {
      if (run.length >= 6) out += ' ' + run;
      run = '';
    }
  }
  if (run.length >= 6) out += ' ' + run;
  // Prefer parenthesized PDF text tokens when present, otherwise fall back to cleaned ASCII runs
  const parenMatches = out.match(/\(([A-Za-z0-9][A-Za-z0-9 ,.;:/\-+%()]{3,80})\)/g) || [];
  if (parenMatches.length >= 6) {
    return parenMatches
      .map((m) => m.slice(1, -1))
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return out
    .replace(/\b(obj|endobj|stream|endstream|xref|trailer|startxref|BT|ET|Tf|Td|Tj|TJ|FlateDecode|Font|Catalog|Pages)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function extractReferenceFromFile(file: File): Promise<ScopeAttachedRef> {
  const isPdf = /\.pdf$/i.test(file.name) || file.type === 'application/pdf';
  const isTxt = /\.(txt|csv|md)$/i.test(file.name) || file.type.startsWith('text/');
  let rawText = '';
  try {
    if (isTxt) {
      rawText = (await file.text()).slice(0, 60_000);
    } else if (isPdf) {
      const buf = await file.arrayBuffer();
      rawText = extractAsciiFromPdfBytes(buf);
    }
  } catch {
    rawText = '';
  }

  const doiMatch = rawText.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/);
  const yearMatch = rawText.match(/\b(19|20)\d{2}\b/);
  const cleanSnippet = rawText.replace(/\s+/g, ' ').trim().slice(0, 320);
  const extractedKeywords = extractTopKeywords(`${file.name.replace(/[_.-]+/g, ' ')} ${rawText}`, 8);

  return {
    name: file.name,
    type: isPdf ? 'pdf' : 'txt',
    doi: doiMatch ? doiMatch[1].replace(/[.,;)]+$/, '') : undefined,
    year: yearMatch ? Number(yearMatch[0]) : undefined,
    extracted_snippet: cleanSnippet || `Uploaded ${isPdf ? 'PDF' : 'text'} reference (${Math.round(file.size / 1024)} KB).`,
    extracted_keywords: extractedKeywords,
    verified: Boolean(doiMatch),
  };
}

export async function lookupDoiMetadata(rawDoi: string): Promise<ScopeAttachedRef> {
  const cleaned = rawDoi.trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').replace(/[.,;)]+$/, '');
  const baseRef: ScopeAttachedRef = {
    name: `DOI:${cleaned}`,
    type: 'doi',
    doi: cleaned,
    verified: false,
  };
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(
      `https://api.crossref.org/works/${encodeURIComponent(cleaned)}?mailto=research@19bench.com`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const msg = data?.message || {};
    const title = String(((msg.title as string[]) || [])[0] || '').trim();
    const venue = String(((msg['container-title'] as string[]) || [])[0] || 'Crossref').trim();
    const issued = ((msg.issued as { 'date-parts'?: number[][] })?.['date-parts'] || []);
    const year = issued[0]?.[0] ? Number(issued[0][0]) : undefined;
    const citation_count = Number(msg['is-referenced-by-count'] || 0);
    const abstractRaw = String(msg.abstract || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const snippet = abstractRaw.slice(0, 320) || title;
    return {
      name: title ? title.slice(0, 72) : `DOI:${cleaned}`,
      type: 'doi',
      doi: cleaned,
      title: title || `DOI:${cleaned}`,
      venue,
      year,
      citation_count,
      extracted_snippet: snippet,
      extracted_keywords: extractTopKeywords(`${title} ${abstractRaw}`, 8),
      verified: true,
    };
  } catch {
    return {
      ...baseRef,
      extracted_snippet: 'DOI added (offline/rate-limited; Crossref metadata lookup unavailable).',
    };
  }
}

function attachedRefsToPapers(refs: ScopeAttachedRef[]): RetrievedPaper[] {
  const out: RetrievedPaper[] = [];
  for (const r of refs || []) {
    if (!r.extracted_snippet && !r.title && !(r.extracted_keywords && r.extracted_keywords.length)) continue;
    const title = r.title || r.name;
    out.push({
      paper_id: r.doi ? `DOI:${r.doi}` : `REF:${r.name.replace(/\W+/g, '').slice(0, 20)}`,
      title,
      year: r.year || 2025,
      venue: r.venue || (r.type === 'pdf' ? 'Uploaded PDF' : r.type === 'txt' ? 'Uploaded TXT' : 'Attached DOI'),
      pmid: '',
      doi: r.doi || '',
      citation_count: r.citation_count || 0,
      source: 'Attached Ref',
      concepts: r.extracted_keywords || extractTopKeywords(`${title} ${r.extracted_snippet || ''}`, 6),
      abstract_snippet: r.extracted_snippet || '',
      pubmed_url: `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(title)}`,
      scholar_url: `https://scholar.google.com/scholar?${new URLSearchParams({ q: title }).toString()}`,
    });
  }
  return out;
}

export function buildEvidenceWebMap(fields: CandidateFields, papers: RetrievedPaper[]): EvidenceWebMap {
  const match = (kws: string[]) =>
    kws.length ? papers.filter((p) => kws.some((k) => paperText(p).includes(k))) : [];

  const apiExp = expandSynonyms(fields.api_or_extract);
  const carrierExp = expandSynonyms(fields.dosage_form_carrier);
  const indExp = expandSynonyms(fields.target_indication);
  const expanded_synonyms = Array.from(
    new Set([...apiExp.expandedPhrases, ...carrierExp.expandedPhrases, ...indExp.expandedPhrases])
  ).slice(0, 14);

  const mechKw = ['bioavailability', 'release', 'dissolution', 'permeation', 'uptake', 'kinetic', 'pk', 'retention'];
  const cqaKw = ['size', 'pdi', 'entrapment', 'efficiency', 'zeta', 'loading', 'release', 'swelling'];
  const assayKw = ['hplc', 'uv', 'ftir', 'dsc', 'assay', 'f2', 'docking', 'validation', 'ich'];

  const nodeDefs: Array<[string, string, EvidenceWebMap['nodes'][number]['category'], string[]]> = [
    ['indication', fields.target_indication || 'Target Indication', 'Indication', indExp.matchTerms],
    ['api', fields.api_or_extract || 'Active API', 'API', apiExp.matchTerms],
    ['carrier', fields.dosage_form_carrier || 'Carrier / Dosage Form', 'Carrier', carrierExp.matchTerms],
    ['mechanism', 'Bioavailability / Release', 'Mechanism', mechKw],
    ['cqa', `CQAs: ${fields.cqa_targets.particle_size_nm || 'Size / EE%'}`, 'CQA', cqaKw],
    ['assay', fields.cqa_targets.assay_endpoint || 'HPLC / Dissolution', 'Assay', assayKw],
  ];

  const hitsByNode: Record<string, RetrievedPaper[]> = {};
  const nodes = nodeDefs.map(([id, label, category, kws]) => {
    const hits = match(kws);
    hitsByNode[id] = hits;
    const status: 'present' | 'sparse' | 'absent' =
      hits.length >= 2 ? 'present' : hits.length === 1 ? 'sparse' : 'absent';
    return { id, label: label.slice(0, 34), category, status, paper_count: hits.length };
  });

  const edgeDefs: Array<[string, string, string, string]> = [
    ['e1', 'api', 'indication', 'API -> Indication'],
    ['e2', 'api', 'carrier', 'API -> Carrier'],
    ['e3', 'carrier', 'cqa', 'Carrier -> CQA'],
    ['e4', 'carrier', 'mechanism', 'Carrier -> Mechanism'],
    ['e5', 'mechanism', 'indication', 'PK/PD -> Indication'],
    ['e6', 'cqa', 'assay', 'CQA -> Analytical Assay'],
  ];

  const absent_loops: string[] = [];
  const edges = edgeDefs.map(([id, source, target, label]) => {
    const srcIds = new Set((hitsByNode[source] || []).map((p) => p.paper_id));
    const tgtIds = new Set((hitsByNode[target] || []).map((p) => p.paper_id));
    const shared = papers.filter((p) => srcIds.has(p.paper_id) && tgtIds.has(p.paper_id));
    let loop_state: 'present' | 'absent' | 'contested' = 'absent';
    if (shared.length >= 2) loop_state = 'present';
    else if (shared.length === 1) loop_state = 'contested';
    else absent_loops.push(`Missing ${label} evidence link in retrieved corpus`);

    return {
      id,
      source,
      target,
      loop_state,
      label,
      evidence_pmids_dois: shared.map((p) => p.doi || p.pmid || p.paper_id),
      paper_count: shared.length,
    };
  });

  return { nodes, edges, absent_loops, expanded_synonyms };
}

export function computeDeterministicScores(
  fields: CandidateFields,
  papers: RetrievedPaper[],
  sourceHealth: SourceHealth[],
  usedFallback: boolean,
  prevRevision?: ScopeRevision | null
): { scores: ScopeScores; summary: string } {
  const apiKw = tokenize(fields.api_or_extract);
  const carrierKw = tokenize(fields.dosage_form_carrier);
  const indKw = tokenize(fields.target_indication);

  let exactCo = 0;
  let apiCarrierHits = 0;
  let recentPapers = 0;
  for (const p of papers) {
    const pt = paperText(p);
    const hasApi = apiKw.length > 0 && apiKw.some((k) => pt.includes(k));
    const hasCarrier = carrierKw.length > 0 && carrierKw.some((k) => pt.includes(k));
    const hasInd = indKw.length > 0 && indKw.some((k) => pt.includes(k));
    if (hasApi && hasCarrier) apiCarrierHits++;
    if (hasApi && hasCarrier && hasInd) exactCo++;
    if (p.year >= 2023) recentPapers++;
  }

  const exact_cooccurrence_penalty = -Math.min(28, exactCo * 7);
  const carrier_api_saturation = -Math.min(20, apiCarrierHits * 3);
  const recency_factor = Math.min(14, recentPapers * 3);
  const hasNumbers = /\d/.test(
    `${fields.novelty_claim} ${Object.values(fields.cqa_targets).join(' ')}`
  );
  const claim_specificity_bonus =
    (fields.novelty_claim.trim().length >= 35 ? 10 : fields.novelty_claim.trim().length >= 10 ? 4 : 0) +
    (hasNumbers ? 8 : 0) +
    Math.min(6, fields.attached_refs.length * 2);

  const novelty_index = Math.max(
    12,
    Math.min(98, 68 + exact_cooccurrence_penalty + carrier_api_saturation + recency_factor + claim_specificity_bonus)
  );

  const assayText = fields.cqa_targets.assay_endpoint.toLowerCase();
  const assay_readiness = /(hplc|uv|lc-ms|assay|f2|docking|dissolution)/.test(assayText) ? 18 : 8;
  const excipient_precedent = Math.min(20, 6 + papers.length * 2);
  const scale_risk_penalty = /(liposome|exosome|crispr)/i.test(fields.dosage_form_carrier) ? -10 : -4;
  const populatedCqas = Object.values(fields.cqa_targets).filter((v) => String(v || '').trim()).length;
  const regulatory_cqa_clarity = Math.min(18, populatedCqas * 4 + (fields.problem_text.trim().length >= 60 ? 4 : 0));

  const feasibility_index = Math.max(
    15,
    Math.min(97, 46 + assay_readiness + excipient_precedent + scale_risk_penalty + regulatory_cqa_clarity)
  );

  const liveCount = sourceHealth.filter((s) => s.status === 'live').length;
  let coverage_tier: ScopeScores['coverage_tier'] = 'Sparse';
  let confidence_score = 45;
  if (usedFallback && liveCount === 0) {
    coverage_tier = 'Fallback';
    confidence_score = Math.min(68, 42 + papers.length * 5 + fields.attached_refs.length * 3);
  } else if (papers.length >= 8 && liveCount >= 2) {
    coverage_tier = 'High';
    confidence_score = Math.min(96, 62 + papers.length * 2 + liveCount * 4);
  } else if (papers.length >= 4) {
    coverage_tier = 'Moderate';
    confidence_score = Math.min(84, 48 + papers.length * 3 + liveCount * 4);
  } else {
    coverage_tier = 'Sparse';
    confidence_score = Math.min(62, 30 + papers.length * 6 + liveCount * 5);
  }

  const prevPaperIds = new Set(prevRevision?.paper_ids || []);
  const currPaperIds = new Set(papers.map((p) => p.paper_id));
  let newCount = 0;
  currPaperIds.forEach((id) => {
    if (!prevPaperIds.has(id)) newCount++;
  });
  let removedCount = 0;
  prevPaperIds.forEach((id) => {
    if (!currPaperIds.has(id)) removedCount++;
  });

  const deltas_from_prev = {
    novelty_delta: prevRevision ? Number((novelty_index - prevRevision.scores.novelty_index).toFixed(1)) : 0,
    feasibility_delta: prevRevision ? Number((feasibility_index - prevRevision.scores.feasibility_index).toFixed(1)) : 0,
    confidence_delta: prevRevision ? Number((confidence_score - prevRevision.scores.confidence_score).toFixed(1)) : 0,
    new_papers_count: prevRevision ? newCount : papers.length,
    removed_papers_count: prevRevision ? removedCount : 0,
  };

  const composite = Number((0.45 * novelty_index + 0.4 * feasibility_index + 0.15 * confidence_score).toFixed(1));
  const summary = `Deterministic + Grounded Summary: Scope for ${fields.api_or_extract || 'candidate'} in ${fields.dosage_form_carrier || 'carrier'} targeting ${fields.target_indication || 'indication'} scored Novelty ${novelty_index}/100, Feasibility ${feasibility_index}/100, and Confidence ${confidence_score}/100 (${coverage_tier} coverage across ${papers.length} deduplicated papers; composite ${composite}/100).`;

  return {
    scores: {
      novelty_index,
      novelty_breakdown: {
        exact_cooccurrence_penalty,
        carrier_api_saturation,
        recency_factor,
        claim_specificity_bonus,
      },
      feasibility_index,
      feasibility_breakdown: {
        assay_readiness,
        excipient_precedent,
        scale_risk_penalty,
        regulatory_cqa_clarity,
      },
      confidence_score,
      coverage_tier,
      deltas_from_prev,
    },
    summary,
  };
}

function selectFallbackPapers(fields: CandidateFields): RetrievedPaper[] {
  const blob = `${fields.api_or_extract} ${fields.dosage_form_carrier} ${fields.target_indication}`.toLowerCase();
  const base = /(ketoconazole|niosom|span-60|dermal)/.test(blob)
    ? FALLBACK_PAPERS.niosomal_insilico
    : /(berberine|momordica|polyherbal|alginate|chitosan)/.test(blob)
    ? FALLBACK_PAPERS.polyherbal_biomass
    : FALLBACK_PAPERS.oral_sln;

  return base.map((p) => ({
    ...p,
    pubmed_url: p.pmid
      ? `https://pubmed.ncbi.nlm.nih.gov/${p.pmid}/`
      : `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(p.title)}`,
    scholar_url: `https://scholar.google.com/scholar?${new URLSearchParams({ q: p.title }).toString()}`,
  }));
}

const SCOPE_CACHE_KEY = '19bench_scope_cache_v1';
const SCOPE_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

async function fetchOpenAlexYearTrend(
  query: string,
  fallbackPapers: RetrievedPaper[],
  yearFrom = 2017,
  yearTo = 2026
): Promise<YearTrendSummary> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const url = `https://api.openalex.org/works?search=${encodeURIComponent(query)}&filter=publication_year:${yearFrom}-${yearTo}&group_by=publication_year&mailto=research@19bench.com`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const groups = (data?.group_by || []) as Array<{ key?: string | number; count?: number }>;
    const counts: Record<number, number> = {};
    for (const g of groups) {
      const y = Number(g.key);
      if (y >= yearFrom && y <= yearTo) counts[y] = Number(g.count || 0);
    }
    const sum = Object.values(counts).reduce((a, b) => a + b, 0);
    if (sum === 0) return buildYearTrendFromPapers(fallbackPapers, yearFrom, yearTo);
    return computeYearTrendFromCounts(counts, 'OpenAlex', yearFrom, yearTo);
  } catch {
    return buildYearTrendFromPapers(fallbackPapers, yearFrom, yearTo);
  }
}

interface CachedRetrieval {
  savedAt: number;
  retrieval_snapshot_id: string;
  papers: RetrievedPaper[];
  source_health: SourceHealth[];
  usedFallback: boolean;
  year_trend?: YearTrendSummary;
}

function readLocalCache(queryKey: string): CachedRetrieval | null {
  try {
    const raw = localStorage.getItem(SCOPE_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, CachedRetrieval>;
    const hit = map[queryKey];
    if (hit && Date.now() - hit.savedAt < SCOPE_CACHE_TTL_MS) return hit;
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeLocalCache(queryKey: string, entry: CachedRetrieval) {
  try {
    const raw = localStorage.getItem(SCOPE_CACHE_KEY);
    const map: Record<string, CachedRetrieval> = raw ? JSON.parse(raw) : {};
    map[queryKey] = entry;
    const keys = Object.keys(map);
    if (keys.length > 25) {
      keys.sort((a, b) => map[a].savedAt - map[b].savedAt);
      for (let i = 0; i < keys.length - 25; i++) delete map[keys[i]];
    }
    localStorage.setItem(SCOPE_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function dedupePapers(papers: RetrievedPaper[]): RetrievedPaper[] {
  const seen = new Set<string>();
  const out: RetrievedPaper[] = [];
  for (const p of papers) {
    const key = (p.doi || '').toLowerCase().trim() || p.title.toLowerCase().replace(/\W+/g, '').slice(0, 64);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  out.sort((a, b) => (b.citation_count || 0) - (a.citation_count || 0) || (b.year || 0) - (a.year || 0));
  return out.slice(0, 14);
}

function buildPubMedRelaxedQueries(fields: CandidateFields): string[] {
  const clean = (s: string) =>
    s
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\b(base|based|oral|tablet|tablets|gel|cream|delivery|system|extract|adjunctive|care)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  const api = clean(fields.api_or_extract);
  const ind = clean(fields.target_indication);
  const carrier = clean(fields.dosage_form_carrier);
  const out: string[] = [];
  if (api && ind) out.push(`${api} ${ind}`);
  if (api && carrier) out.push(`${api} ${carrier}`);
  if (api) out.push(api);
  return Array.from(new Set(out.filter((q) => q.length >= 3)));
}

async function fetchPubMedBrowser(
  query: string,
  fallbackQueries: string[] = []
): Promise<{ papers: RetrievedPaper[]; health: SourceHealth }> {
  const t0 = performance.now();
  try {
    const candidates = [query, ...fallbackQueries.filter((q) => q.toLowerCase() !== query.toLowerCase())];
    let ids: string[] = [];
    let totalHits = 0;
    let usedQuery = query;

    for (const q of candidates) {
      const c1 = new AbortController();
      const timer1 = setTimeout(() => c1.abort(), 4500);
      const searchRes = await fetch(
        `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=6&term=${encodeURIComponent(q)}`,
        { signal: c1.signal }
      );
      clearTimeout(timer1);
      if (!searchRes.ok) throw new Error(`HTTP ${searchRes.status}`);
      const searchData = await searchRes.json();
      const found: string[] = searchData?.esearchresult?.idlist || [];
      if (found.length > 0) {
        ids = found;
        totalHits = Number(searchData?.esearchresult?.count || found.length);
        usedQuery = q;
        break;
      }
    }

    const papers: RetrievedPaper[] = [];
    if (ids.length > 0) {
      const c2 = new AbortController();
      const timer2 = setTimeout(() => c2.abort(), 4500);
      const sumRes = await fetch(
        `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id=${ids.slice(0, 6).join(',')}`,
        { signal: c2.signal }
      );
      clearTimeout(timer2);
      if (sumRes.ok) {
        const sumData = (await sumRes.json())?.result || {};
        for (const pid of ids.slice(0, 6)) {
          const item = sumData[pid];
          const title = String(item?.title || '').trim();
          if (!title) continue;
          const yrMatch = String(item?.pubdate || '').match(/(19|20)\d{2}/);
          const year = yrMatch ? Number(yrMatch[0]) : 0;
          const doiObj = (item?.articleids || []).find((a: { idtype?: string; value?: string }) => a.idtype === 'doi');
          const doi = doiObj?.value || '';
          papers.push({
            paper_id: `PMID:${pid}`,
            title,
            year,
            venue: String(item?.source || 'PubMed'),
            pmid: String(pid),
            doi,
            citation_count: 0,
            source: 'PubMed',
            concepts: tokenize(title).slice(0, 8),
            pubmed_url: `https://pubmed.ncbi.nlm.nih.gov/${pid}/`,
            scholar_url: `https://scholar.google.com/scholar?${new URLSearchParams({ q: title }).toString()}`,
          });
        }
      }
    }
    return {
      papers,
      health: {
        source: 'PubMed',
        status: 'live',
        count: papers.length,
        latency_ms: Math.round(performance.now() - t0),
        total_hits: totalHits,
        relaxed_query: usedQuery !== query ? usedQuery : undefined,
      },
    };
  } catch (err) {
    return {
      papers: [],
      health: {
        source: 'PubMed',
        status: 'fallback',
        count: 0,
        latency_ms: Math.round(performance.now() - t0),
        error: err instanceof Error ? err.message : 'Request failed',
      },
    };
  }
}

async function fetchOpenAlexBrowser(query: string): Promise<{ papers: RetrievedPaper[]; health: SourceHealth }> {
  const t0 = performance.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://api.openalex.org/works?search=${encodeURIComponent(query)}&per-page=6&sort=relevance_score:desc&mailto=research@19bench.com`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const results = (data.results || []) as Array<Record<string, unknown>>;
    const papers: RetrievedPaper[] = results
      .filter((w) => w.title)
      .map((w) => {
        const doi = String(w.doi || '').replace('https://doi.org/', '');
        const ids = (w.ids as Record<string, string>) || {};
        const pmid = ids.pmid ? ids.pmid.replace(/.*\//, '') : '';
        const concepts = ((w.concepts as Array<{ display_name?: string }>) || [])
          .slice(0, 6)
          .map((c) => (c.display_name || '').toLowerCase())
          .filter(Boolean);
        const loc = (w.primary_location as { source?: { display_name?: string } }) || {};
        const title = String(w.title);
        return {
          paper_id: doi ? `DOI:${doi}` : `OA:${String(w.id || '').replace(/.*\//, '')}`,
          title,
          year: Number(w.publication_year || 0),
          venue: loc.source?.display_name || 'OpenAlex',
          pmid,
          doi,
          citation_count: Number(w.cited_by_count || 0),
          source: 'OpenAlex',
          concepts,
          pubmed_url: pmid
            ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
            : `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(title)}`,
          scholar_url: `https://scholar.google.com/scholar?${new URLSearchParams({ q: title }).toString()}`,
        };
      });
    return {
      papers,
      health: {
        source: 'OpenAlex',
        status: 'live',
        count: papers.length,
        latency_ms: Math.round(performance.now() - t0),
        total_hits: Number(data?.meta?.count || papers.length),
      },
    };
  } catch (err) {
    return {
      papers: [],
      health: {
        source: 'OpenAlex',
        status: 'fallback',
        count: 0,
        latency_ms: Math.round(performance.now() - t0),
        error: err instanceof Error ? err.message : 'Request failed',
      },
    };
  }
}

async function fetchCrossrefBrowser(query: string): Promise<{ papers: RetrievedPaper[]; health: SourceHealth }> {
  const t0 = performance.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      `https://api.crossref.org/works?query=${encodeURIComponent(query)}&rows=5&mailto=research@19bench.com`,
      { signal: controller.signal }
    );
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const items = (data?.message?.items || []) as Array<Record<string, unknown>>;
    const papers: RetrievedPaper[] = [];
    for (const it of items) {
      const titles = (it.title as string[]) || [];
      const title = titles[0]?.trim();
      if (!title) continue;
      const doi = String(it.DOI || '').trim();
      const issued = ((it.issued as { 'date-parts'?: number[][] })?.['date-parts'] || []);
      const year = issued[0]?.[0] ? Number(issued[0][0]) : 0;
      const venues = (it['container-title'] as string[]) || [];
      papers.push({
        paper_id: doi ? `DOI:${doi}` : `CR:${title.toLowerCase().replace(/\W+/g, '').slice(0, 16)}`,
        title,
        year,
        venue: venues[0] || 'Crossref',
        pmid: '',
        doi,
        citation_count: Number(it['is-referenced-by-count'] || 0),
        source: 'Crossref',
        concepts: tokenize(title).slice(0, 8),
        pubmed_url: `https://pubmed.ncbi.nlm.nih.gov/?term=${encodeURIComponent(title)}`,
        scholar_url: `https://scholar.google.com/scholar?${new URLSearchParams({ q: title }).toString()}`,
      });
    }
    return {
      papers,
      health: {
        source: 'Crossref',
        status: 'live',
        count: papers.length,
        latency_ms: Math.round(performance.now() - t0),
        total_hits: Number(data?.message?.['total-results'] || papers.length),
      },
    };
  } catch (err) {
    return {
      papers: [],
      health: {
        source: 'Crossref',
        status: 'fallback',
        count: 0,
        latency_ms: Math.round(performance.now() - t0),
        error: err instanceof Error ? err.message : 'Request failed',
      },
    };
  }
}

export function computeFieldDiffs(
  prev: CandidateFields | null | undefined,
  curr: CandidateFields
): Array<{ field: string; before: string; after: string }> {
  if (!prev) return [];
  const rows: Array<{ field: string; before: string; after: string }> = [];
  const pairs: Array<[string, string, string]> = [
    ['Indication', prev.target_indication, curr.target_indication],
    ['API / Extract', prev.api_or_extract, curr.api_or_extract],
    ['Carrier', prev.dosage_form_carrier, curr.dosage_form_carrier],
    ['Problem Statement', prev.problem_text, curr.problem_text],
    ['Novelty Claim', prev.novelty_claim, curr.novelty_claim],
    ['Particle Size', prev.cqa_targets.particle_size_nm, curr.cqa_targets.particle_size_nm],
    ['EE%', prev.cqa_targets.entrapment_efficiency_pct, curr.cqa_targets.entrapment_efficiency_pct],
    ['Release Window', prev.cqa_targets.release_window, curr.cqa_targets.release_window],
    ['Assay / Endpoint', prev.cqa_targets.assay_endpoint, curr.cqa_targets.assay_endpoint],
  ];
  for (const [field, before, after] of pairs) {
    if ((before || '').trim() !== (after || '').trim()) {
      rows.push({ field, before: before || '—', after: after || '—' });
    }
  }
  return rows;
}

export async function runScopeValidation(
  manualId: string,
  experimentId: string,
  psId: string,
  fields: CandidateFields,
  prevRevision: ScopeRevision | null,
  forceRefresh = false
): Promise<Omit<ScopeRevision, 'version' | 'diff_summary' | 'fields_snapshot' | 'confidence_score'>> {
  // 1. Fast try of Python FastAPI backend (short 1.2s timeout so static Hostinger deploys don't stall)
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1200);
    const res = await fetch('/api/scope/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        manual_id: manualId,
        experiment_id: experimentId,
        ps_id: psId,
        fields,
        force_refresh: forceRefresh,
        prev_revision: prevRevision
          ? { version: prevRevision.version, scores: prevRevision.scores, paper_ids: prevRevision.paper_ids }
          : null,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok && (res.headers.get('content-type') || '').includes('application/json')) {
      const data = await res.json();
      const refPapers = attachedRefsToPapers(fields.attached_refs);
      const mergedPapers = dedupePapers([...(data.papers || []), ...refPapers]);
      const web_map = data.web_map || buildEvidenceWebMap(fields, mergedPapers);
      const expanded_synonyms = web_map.expanded_synonyms || [];
      const links = buildScholarQueryAndUrl(fields);
      return {
        timestamp: data.timestamp,
        retrieval_snapshot_id: data.retrieval_snapshot_id,
        paper_ids: mergedPapers.map((p: RetrievedPaper) => p.paper_id),
        papers: mergedPapers,
        source_health: data.source_health || [],
        cache_status: data.cache_status || 'live',
        scholar_query: data.scholar_query || links.scholar_query,
        scholar_url: data.scholar_url || links.scholar_url,
        pubmed_search_url: data.pubmed_search_url || links.pubmed_search_url,
        patents_url: data.patents_url || links.patents_url,
        clinical_trials_url: data.clinical_trials_url || links.clinical_trials_url,
        paper_reviews: prevRevision?.paper_reviews || {},
        scores: data.scores,
        web_map,
        expanded_synonyms,
        year_trend: data.year_trend || buildYearTrendFromPapers(mergedPapers),
        summary_conclusion: data.summary_conclusion,
      };
    }
  } catch {
    // Fall through cleanly to browser 3-API engine
  }

  // 2. Check 6h localStorage TTL cache
  const normQuery = normalizeQuery(fields) || 'pharmaceutical formulation nanoparticle';
  const cacheKey = normQuery.toLowerCase();
  const refPapers = attachedRefsToPapers(fields.attached_refs);
  if (!forceRefresh) {
    const cached = readLocalCache(cacheKey);
    if (cached) {
      const mergedPapers = dedupePapers([...cached.papers, ...refPapers]);
      const web_map = buildEvidenceWebMap(fields, mergedPapers);
      const { scores, summary } = computeDeterministicScores(
        fields,
        mergedPapers,
        cached.source_health,
        cached.usedFallback,
        prevRevision
      );
      const links = buildScholarQueryAndUrl(fields);
      return {
        timestamp: new Date().toISOString(),
        retrieval_snapshot_id: `${cached.retrieval_snapshot_id}-C`,
        paper_ids: mergedPapers.map((p) => p.paper_id),
        papers: mergedPapers,
        source_health: cached.source_health,
        cache_status: 'cache_hit',
        scholar_query: links.scholar_query,
        scholar_url: links.scholar_url,
        pubmed_search_url: links.pubmed_search_url,
        patents_url: links.patents_url,
        clinical_trials_url: links.clinical_trials_url,
        paper_reviews: prevRevision?.paper_reviews || {},
        scores,
        web_map,
        expanded_synonyms: web_map.expanded_synonyms || [],
        year_trend: cached.year_trend || buildYearTrendFromPapers(mergedPapers),
        summary_conclusion: summary,
      };
    }
  }

  // 3. Concurrent live browser retrieval across ALL 3 CORS-enabled scientific APIs + 10-year OpenAlex trend
  const relaxedQueries = buildPubMedRelaxedQueries(fields);
  const [pubmedRes, openAlexRes, crossrefRes, yearTrendRes] = await Promise.all([
    fetchPubMedBrowser(normQuery, relaxedQueries),
    fetchOpenAlexBrowser(normQuery),
    fetchCrossrefBrowser(normQuery),
    fetchOpenAlexYearTrend(normQuery, refPapers),
  ]);

  const sourceHealth: SourceHealth[] = [
    crossrefRes.health,
    openAlexRes.health,
    pubmedRes.health,
  ].sort((a, b) => a.source.localeCompare(b.source));

  let papers = dedupePapers([...pubmedRes.papers, ...openAlexRes.papers, ...crossrefRes.papers]);
  const liveCount = sourceHealth.filter((s) => s.status === 'live').length;
  let usedFallback = false;
  if (papers.length === 0) {
    papers = selectFallbackPapers(fields);
    usedFallback = true;
  }

  const finalPapers = dedupePapers([...papers, ...refPapers]);
  const year_trend =
    yearTrendRes.source === 'OpenAlex' ? yearTrendRes : buildYearTrendFromPapers(finalPapers);

  const snapshotId = `RET-${Date.now().toString(36).toUpperCase().slice(-6)}`;
  if (!usedFallback) {
    writeLocalCache(cacheKey, {
      savedAt: Date.now(),
      retrieval_snapshot_id: snapshotId,
      papers,
      source_health: sourceHealth,
      usedFallback,
      year_trend,
    });
  }

  const web_map = buildEvidenceWebMap(fields, finalPapers);
  const { scores, summary } = computeDeterministicScores(fields, finalPapers, sourceHealth, usedFallback, prevRevision);
  const links = buildScholarQueryAndUrl(fields);

  return {
    timestamp: new Date().toISOString(),
    retrieval_snapshot_id: snapshotId,
    paper_ids: finalPapers.map((p) => p.paper_id),
    papers: finalPapers,
    source_health: sourceHealth,
    cache_status: usedFallback && liveCount === 0 ? 'fallback' : 'live',
    scholar_query: links.scholar_query,
    scholar_url: links.scholar_url,
    pubmed_search_url: links.pubmed_search_url,
    patents_url: links.patents_url,
    clinical_trials_url: links.clinical_trials_url,
    paper_reviews: prevRevision?.paper_reviews || {},
    scores,
    web_map,
    expanded_synonyms: web_map.expanded_synonyms || [],
    year_trend,
    summary_conclusion: summary,
  };
}

export function createInitialScopeLedger(ledger: ExperimentLedger): Module1ScopeLedger {
  const fields: CandidateFields = {
    target_indication: ledger.m1.targetDisease || '',
    api_or_extract: ledger.molecule_name || ledger.m2.compoundName || '',
    dosage_form_carrier: ledger.m1.dosageForm || 'Solid Lipid Nanoparticles',
    problem_text: ledger.m1.problemStatement || '',
    novelty_claim: ledger.m1.noveltyClaim || '',
    cqa_targets: {
      particle_size_nm: ledger.m1.problemStatement ? '< 160 nm (PDI < 0.25)' : '',
      entrapment_efficiency_pct: ledger.m1.problemStatement ? '> 85%' : '',
      release_window: ledger.m1.problemStatement ? '12 h sustained (pH 6.8)' : '',
      assay_endpoint: ledger.m1.problemStatement ? 'UV-Vis/HPLC assay + f2 similarity' : '',
    },
    attached_refs: (ledger.m1.uploadedRefNames || []).map((n) => ({ name: n, type: 'pdf' as const })),
  };

  const hasContent = Boolean(fields.problem_text.trim() || fields.api_or_extract.trim());
  const candidates: CandidateProblemStatement[] = [];

  if (hasContent) {
    const papers = selectFallbackPapers(fields);
    const sourceHealth: SourceHealth[] = [
      { source: 'PubMed', status: 'fallback', count: 0 },
      { source: 'OpenAlex', status: 'fallback', count: 0 },
      { source: 'Crossref', status: 'fallback', count: 0 },
    ];
    const web_map = buildEvidenceWebMap(fields, papers);
    const { scores, summary } = computeDeterministicScores(fields, papers, sourceHealth, true, null);
    const links = buildScholarQueryAndUrl(fields);
    candidates.push({
      ps_id: 'PS-1',
      active_version: 1,
      status: 'validated',
      fields,
      revisions: [
        {
          version: 1,
          timestamp: ledger.updated_at || new Date().toISOString(),
          diff_summary: 'Initial baseline snapshot migrated from Experiment_ID ledger',
          fields_snapshot: fields,
          retrieval_snapshot_id: 'RET-SEED-01',
          paper_ids: papers.map((p) => p.paper_id),
          papers,
          source_health: sourceHealth,
          cache_status: 'fallback',
          scholar_query: links.scholar_query,
          scholar_url: links.scholar_url,
          pubmed_search_url: links.pubmed_search_url,
          scores,
          web_map,
          expanded_synonyms: web_map.expanded_synonyms || [],
          year_trend: buildYearTrendFromPapers(papers),
          summary_conclusion: summary,
          confidence_score: scores.confidence_score,
        },
      ],
    });
  } else {
    candidates.push({
      ps_id: 'PS-1',
      active_version: 1,
      status: 'draft',
      fields,
      revisions: [],
    });
  }

  return {
    active_ps_id: 'PS-1',
    candidates,
  };
}

export function rankLocalCandidates(candidates: CandidateProblemStatement[]) {
  return candidates
    .map((c) => {
      const rev =
        c.revisions.find((r) => r.version === c.active_version) ||
        c.revisions[c.revisions.length - 1];
      const n = rev?.scores.novelty_index ?? 0;
      const f = rev?.scores.feasibility_index ?? 0;
      const conf = rev?.scores.confidence_score ?? 0;
      const composite = Number((0.45 * n + 0.4 * f + 0.15 * conf).toFixed(2));
      return {
        ps_id: c.ps_id,
        active_version: c.active_version,
        status: c.status,
        title: `${c.fields.api_or_extract || 'API'} · ${c.fields.dosage_form_carrier || 'Carrier'}`,
        novelty_index: n,
        feasibility_index: f,
        confidence_score: conf,
        coverage_tier: rev?.scores.coverage_tier || 'Sparse',
        composite_score: composite,
        absent_loops_count: rev?.web_map.absent_loops.length ?? 0,
      };
    })
    .sort((a, b) => b.composite_score - a.composite_score)
    .map((row, idx) => ({
      ...row,
      rank: idx + 1,
      is_best_probable: idx === 0 && row.composite_score > 0,
    }));
}
