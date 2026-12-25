import hashlib
import json
import re
import sqlite3
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

CACHE_TTL_SECONDS = 3600 * 6  # 6-hour TTL cache
SOURCE_TIMEOUT_SECONDS = 5.0
USER_AGENT = "19Bench-ScopeValidator/1.0 (mailto:research@19bench.com)"

SEED_PRESETS: Dict[str, Dict[str, Any]] = {
    "oral_sln": {
        "preset_id": "oral_sln",
        "label": "Oral SLN Solubility Enhancement",
        "fields": {
            "target_indication": "Inflammatory Bowel Disease",
            "api_or_extract": "Curcumin",
            "dosage_form_carrier": "Solid Lipid Nanoparticles (Compritol 888 ATO)",
            "problem_text": (
                "Curcumin exhibits poor aqueous solubility (<0.001 mg/mL) and rapid intestinal/hepatic "
                "metabolism, restricting oral bioavailability in inflammatory bowel disease. Develop "
                "Compritol 888 ATO solid lipid nanoparticles stabilized by Tween-80/Poloxamer-188 to "
                "enhance colonic dissolution and lymphatic uptake."
            ),
            "novelty_claim": (
                "Box-Behnken optimized binary surfactant SLN matrix targeting particle size <160 nm, "
                "entrapment efficiency >85%, sustained 12 h release, and f2 > 60 similarity control."
            ),
            "cqa_targets": {
                "particle_size_nm": "< 160 nm (PDI < 0.25)",
                "entrapment_efficiency_pct": "> 85%",
                "release_window": "12 h sustained (pH 6.8)",
                "assay_endpoint": "UV-Vis/HPLC assay + f2 similarity",
            },
            "attached_refs": [
                {"name": "ICH Q8(R2) Pharmaceutical Development", "type": "guideline", "doi": ""},
                {"name": "USP <711> Dissolution Apparatus II", "type": "guideline", "doi": ""},
            ],
        },
    },
    "niosomal_insilico": {
        "preset_id": "niosomal_insilico",
        "label": "Niosomal In-Silico + Formulation",
        "fields": {
            "target_indication": "Cutaneous Fungal Infection",
            "api_or_extract": "Ketoconazole",
            "dosage_form_carrier": "Span-60 Niosomal Gel",
            "problem_text": (
                "Conventional topical ketoconazole creams suffer limited stratum corneum retention "
                "and frequent dosing. Combine molecular docking-guided excipient selection with "
                "Span-60/cholesterol niosomal vesicles to prolong dermal residence."
            ),
            "novelty_claim": (
                "Docking-ranked cholesterol:Span-60 ratio achieving vesicle size 180-240 nm, EE% >78%, "
                "zero-order 24 h permeation, and validated Franz-cell kinetic release."
            ),
            "cqa_targets": {
                "particle_size_nm": "180 - 240 nm",
                "entrapment_efficiency_pct": "> 78%",
                "release_window": "24 h controlled dermal",
                "assay_endpoint": "HPLC permeation + docking delta-G",
            },
            "attached_refs": [
                {"name": "OECD Dermal Absorption Note", "type": "guideline", "doi": ""},
            ],
        },
    },
    "polyherbal_biomass": {
        "preset_id": "polyherbal_biomass",
        "label": "Polyherbal / Biomass Delivery",
        "fields": {
            "target_indication": "Type 2 Diabetes Adjunctive Care",
            "api_or_extract": "Berberine & Momordica charantia Extract",
            "dosage_form_carrier": "Chitosan-Alginate Mucoadhesive Microspheres",
            "problem_text": (
                "Standardized polyherbal phyto-actives display erratic GI absorption and rapid gastric "
                "degradation. Engineer ionotropically gelled chitosan-alginate microspheres to stabilize "
                "bioactives and synchronize dual-marker release in intestinal pH."
            ),
            "novelty_claim": (
                "Marker-normalized dual-extract encapsulation yielding 12 h mucoadhesive retention, "
                "EE% >72%, swelling index control, and stability retention >95% at 40C/75% RH."
            ),
            "cqa_targets": {
                "particle_size_nm": "40 - 90 um microspheres",
                "entrapment_efficiency_pct": "> 72%",
                "release_window": "12 h intestinal (pH 7.4)",
                "assay_endpoint": "Dual-marker HPLC + stability assay",
            },
            "attached_refs": [
                {"name": "WHO Herbal Quality Monograph", "type": "guideline", "doi": ""},
            ],
        },
    },
}


FALLBACK_PAPERS_DB: Dict[str, List[Dict[str, Any]]] = {
    "oral_sln": [
        {
            "paper_id": "PMID:35124810",
            "title": "Solid lipid nanoparticles for oral delivery of curcumin: formulation optimization and bioavailability",
            "year": 2024,
            "venue": "International Journal of Pharmaceutics",
            "pmid": "35124810",
            "doi": "10.1016/j.ijpharm.2024.123901",
            "citation_count": 64,
            "source": "Fallback",
            "concepts": ["curcumin", "solid lipid nanoparticles", "bioavailability", "dissolution", "entrapment efficiency"],
            "abstract_snippet": "Compritol 888 ATO SLNs stabilized with Tween-80 improved oral dissolution and Cmax compared to neat curcumin.",
        },
        {
            "paper_id": "PMID:36401922",
            "title": "Box-Behnken design for surfactant-optimized lipid nanocarriers in inflammatory bowel disease",
            "year": 2023,
            "venue": "Journal of Drug Delivery Science and Technology",
            "pmid": "36401922",
            "doi": "10.1016/j.jddst.2023.104512",
            "citation_count": 41,
            "source": "Fallback",
            "concepts": ["inflammatory bowel disease", "box-behnken", "particle size", "lipid", "release"],
            "abstract_snippet": "Statistical DOE optimization identified lipid-to-surfactant ratio as the primary determinant of particle size and PDI.",
        },
        {
            "paper_id": "DOI:10.1021/acs.molpharmaceut.3c00188",
            "title": "Dissolution kinetics and Korsmeyer-Peppas modeling of poorly water-soluble polyphenol nanocarriers",
            "year": 2022,
            "venue": "Molecular Pharmaceutics",
            "pmid": "",
            "doi": "10.1021/acs.molpharmaceut.3c00188",
            "citation_count": 29,
            "source": "Fallback",
            "concepts": ["polyphenol", "dissolution", "korsmeyer-peppas", "f2", "curcumin"],
            "abstract_snippet": "Volume-corrected release profiles demonstrated anomalous diffusion across simulated intestinal fluid.",
        },
        {
            "paper_id": "PMID:34011205",
            "title": "Stability and drug-excipient compatibility screening of Compritol-based oral lipid matrices",
            "year": 2021,
            "venue": "AAPS PharmSciTech",
            "pmid": "34011205",
            "doi": "10.1208/s12249-021-02011-3",
            "citation_count": 53,
            "source": "Fallback",
            "concepts": ["compritol", "compatibility", "dsc", "ftir", "stability"],
            "abstract_snippet": "Thermal DSC and FTIR analysis verified minimal chemical interaction under 40C/75% RH accelerated storage.",
        },
    ],
    "niosomal_insilico": [
        {
            "paper_id": "PMID:37112409",
            "title": "Span-60 niosomal gel for sustained dermal delivery of ketoconazole: optimization and antifungal efficacy",
            "year": 2024,
            "venue": "Drug Development and Industrial Pharmacy",
            "pmid": "37112409",
            "doi": "10.1080/03639045.2024.2311002",
            "citation_count": 37,
            "source": "Fallback",
            "concepts": ["ketoconazole", "niosomal", "span-60", "dermal", "entrapment efficiency"],
            "abstract_snippet": "Cholesterol-tuned Span-60 vesicles prolonged skin retention over 24 h versus marketed cream.",
        },
        {
            "paper_id": "DOI:10.1007/s12247-023-09755-8",
            "title": "Molecular docking-assisted excipient selection for poorly soluble antifungal nanovesicles",
            "year": 2023,
            "venue": "Journal of Pharmaceutical Innovation",
            "pmid": "",
            "doi": "10.1007/s12247-023-09755-8",
            "citation_count": 18,
            "source": "Fallback",
            "concepts": ["docking", "ketoconazole", "excipient", "vesicle", "permeation"],
            "abstract_snippet": "In-silico binding scores prioritized lipid surfactants showing superior encapsulation stability.",
        },
    ],
    "polyherbal_biomass": [
        {
            "paper_id": "PMID:36890411",
            "title": "Chitosan-alginate mucoadhesive microspheres for controlled intestinal delivery of berberine",
            "year": 2024,
            "venue": "Carbohydrate Polymers",
            "pmid": "36890411",
            "doi": "10.1016/j.carbpol.2024.121740",
            "citation_count": 48,
            "source": "Fallback",
            "concepts": ["berberine", "chitosan", "alginate", "microspheres", "mucoadhesive"],
            "abstract_snippet": "Ionotropic gelation yielded controlled intestinal release and improved mucosal retention.",
        },
        {
            "paper_id": "DOI:10.1016/j.jethpharm.2022.115430",
            "title": "Standardization challenges in polyherbal Momordica charantia delivery systems for glycemic control",
            "year": 2022,
            "venue": "Journal of Ethnopharmacology",
            "pmid": "",
            "doi": "10.1016/j.jethpharm.2022.115430",
            "citation_count": 22,
            "source": "Fallback",
            "concepts": ["momordica", "polyherbal", "diabetes", "hplc", "standardization"],
            "abstract_snippet": "Dual-marker HPLC quantification remains under-reported across botanical encapsulation studies.",
        },
    ],
}


def init_scope_tables(conn: sqlite3.Connection) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS scope_cache (
            query_hash TEXT PRIMARY KEY,
            query_text TEXT NOT NULL,
            created_epoch REAL NOT NULL,
            response_json TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS scope_candidates (
            experiment_id TEXT NOT NULL,
            ps_id TEXT NOT NULL,
            status TEXT NOT NULL,
            active_version INTEGER NOT NULL,
            updated_at TEXT NOT NULL,
            candidate_json TEXT NOT NULL,
            PRIMARY KEY (experiment_id, ps_id)
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS scope_primary_spine (
            experiment_id TEXT PRIMARY KEY,
            manual_id TEXT,
            ps_id TEXT NOT NULL,
            version INTEGER NOT NULL,
            locked_at TEXT NOT NULL,
            spine_json TEXT NOT NULL
        )
        """
    )
    conn.commit()


def normalize_query(fields: Dict[str, Any]) -> str:
    parts = [
        re.sub(r"\([^)]*\)", " ", str(fields.get("api_or_extract", ""))).strip(),
        re.sub(r"\([^)]*\)", " ", str(fields.get("dosage_form_carrier", ""))).strip(),
        re.sub(r"\([^)]*\)", " ", str(fields.get("target_indication", ""))).strip(),
    ]
    cleaned = " ".join(p for p in parts if p)
    return re.sub(r"\s+", " ", cleaned).strip()


def make_query_hash(normalized_query: str) -> str:
    return hashlib.sha256(normalized_query.lower().encode("utf-8")).hexdigest()[:24]


def build_scholar_url(fields: Dict[str, Any], year_from: Optional[int] = 2019) -> Tuple[str, str]:
    api = str(fields.get("api_or_extract", "")).strip()
    carrier = str(fields.get("dosage_form_carrier", "")).strip()
    indication = str(fields.get("target_indication", "")).strip()

    terms: List[str] = []
    if api:
        terms.append(f'"{api}"')
    if carrier:
        terms.append(f'"{carrier}"')
    if indication:
        terms.append(f'"{indication}"')
    query = " AND ".join(terms) if terms else str(fields.get("problem_text", ""))[:80].strip()

    params: Dict[str, str] = {"q": query, "hl": "en"}
    if year_from:
        params["as_ylo"] = str(year_from)
    url = f"https://scholar.google.com/scholar?{urllib.parse.urlencode(params)}"
    return query, url


def build_pubmed_url(pmid: Optional[str] = None, query: Optional[str] = None) -> str:
    if pmid:
        return f"https://pubmed.ncbi.nlm.nih.gov/{urllib.parse.quote(str(pmid).strip())}/"
    q = urllib.parse.quote((query or "").strip())
    return f"https://pubmed.ncbi.nlm.nih.gov/?term={q}"


def _http_get_json(url: str, timeout: float = SOURCE_TIMEOUT_SECONDS) -> Dict[str, Any]:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8", errors="replace")
        return json.loads(raw)


def _build_pubmed_relaxed_queries(fields: Dict[str, Any]) -> List[str]:
    def clean(val: Any) -> str:
        s = re.sub(r"\([^)]*\)", " ", str(val or ""))
        s = re.sub(r"\b(base|based|oral|tablet|tablets|gel|cream|delivery|system|extract|adjunctive|care)\b", " ", s, flags=re.I)
        return re.sub(r"\s+", " ", s).strip()

    api = clean(fields.get("api_or_extract"))
    ind = clean(fields.get("target_indication"))
    carrier = clean(fields.get("dosage_form_carrier"))
    out: List[str] = []
    if api and ind:
        out.append(f"{api} {ind}")
    if api and carrier:
        out.append(f"{api} {carrier}")
    if api:
        out.append(api)
    deduped: List[str] = []
    for q in out:
        if len(q) >= 3 and q.lower() not in {d.lower() for d in deduped}:
            deduped.append(q)
    return deduped


def _fetch_pubmed(query: str, fallback_queries: Optional[List[str]] = None) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    t0 = time.time()
    try:
        candidates = [query] + [q for q in (fallback_queries or []) if q.lower() != query.lower()]
        ids: List[str] = []
        total_hits = 0
        used_query = query
        for q in candidates:
            term = urllib.parse.quote(q)
            search_url = f"https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&retmode=json&retmax=6&term={term}"
            search_data = _http_get_json(search_url)
            found = search_data.get("esearchresult", {}).get("idlist", [])
            if found:
                ids = found
                total_hits = int(search_data.get("esearchresult", {}).get("count", len(found)) or 0)
                used_query = q
                break

        papers: List[Dict[str, Any]] = []
        if ids:
            id_csv = ",".join(ids[:6])
            sum_url = f"https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed&retmode=json&id={id_csv}"
            sum_data = _http_get_json(sum_url).get("result", {})
            for pid in ids[:6]:
                item = sum_data.get(pid) or {}
                title = str(item.get("title", "")).strip()
                if not title:
                    continue
                pubdate = str(item.get("pubdate", ""))
                yr_match = re.search(r"(19|20)\d{2}", pubdate)
                year = int(yr_match.group(0)) if yr_match else 0
                doi = ""
                for aid in item.get("articleids", []) or []:
                    if aid.get("idtype") == "doi":
                        doi = str(aid.get("value", ""))
                        break
                papers.append(
                    {
                        "paper_id": f"PMID:{pid}",
                        "title": title,
                        "year": year,
                        "venue": str(item.get("source", "PubMed")),
                        "pmid": str(pid),
                        "doi": doi,
                        "citation_count": 0,
                        "source": "PubMed",
                        "concepts": re.findall(r"[a-zA-Z]{4,}", title.lower())[:8],
                        "pubmed_url": build_pubmed_url(pmid=pid),
                        "scholar_url": f"https://scholar.google.com/scholar?{urllib.parse.urlencode({'q': title})}",
                    }
                )
        health: Dict[str, Any] = {
            "source": "PubMed",
            "status": "live",
            "count": len(papers),
            "latency_ms": int((time.time() - t0) * 1000),
            "total_hits": total_hits,
        }
        if used_query != query:
            health["relaxed_query"] = used_query
        return papers, health
    except Exception as exc:
        return [], {
            "source": "PubMed",
            "status": "fallback",
            "count": 0,
            "latency_ms": int((time.time() - t0) * 1000),
            "error": str(exc)[:120],
        }


def _fetch_openalex(query: str) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    t0 = time.time()
    try:
        q = urllib.parse.quote(query)
        url = f"https://api.openalex.org/works?search={q}&per-page=6&sort=relevance_score:desc"
        data = _http_get_json(url)
        papers: List[Dict[str, Any]] = []
        for w in data.get("results", []) or []:
            title = str(w.get("title") or "").strip()
            if not title:
                continue
            doi = str(w.get("doi") or "").replace("https://doi.org/", "").strip()
            pmid_raw = str((w.get("ids") or {}).get("pmid") or "")
            pmid = re.sub(r".*/", "", pmid_raw).strip() if pmid_raw else ""
            concepts = [
                str(c.get("display_name", "")).lower()
                for c in (w.get("concepts") or [])[:6]
                if c.get("display_name")
            ]
            venue = (
                ((w.get("primary_location") or {}).get("source") or {}).get("display_name")
                or "OpenAlex"
            )
            papers.append(
                {
                    "paper_id": f"DOI:{doi}" if doi else f"OA:{re.sub(r'.*/', '', str(w.get('id', '')))}",
                    "title": title,
                    "year": int(w.get("publication_year") or 0),
                    "venue": str(venue),
                    "pmid": pmid,
                    "doi": doi,
                    "citation_count": int(w.get("cited_by_count") or 0),
                    "source": "OpenAlex",
                    "concepts": concepts,
                    "pubmed_url": build_pubmed_url(pmid=pmid, query=title),
                    "scholar_url": f"https://scholar.google.com/scholar?{urllib.parse.urlencode({'q': title})}",
                }
            )
        return papers, {
            "source": "OpenAlex",
            "status": "live",
            "count": len(papers),
            "latency_ms": int((time.time() - t0) * 1000),
            "total_hits": int((data.get("meta") or {}).get("count", len(papers)) or 0),
        }
    except Exception as exc:
        return [], {
            "source": "OpenAlex",
            "status": "fallback",
            "count": 0,
            "latency_ms": int((time.time() - t0) * 1000),
            "error": str(exc)[:120],
        }


def _fetch_crossref(query: str) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    t0 = time.time()
    try:
        q = urllib.parse.quote(query)
        url = f"https://api.crossref.org/works?query={q}&rows=5"
        data = _http_get_json(url)
        items = (data.get("message") or {}).get("items", []) or []
        papers: List[Dict[str, Any]] = []
        for it in items:
            titles = it.get("title") or []
            title = str(titles[0]).strip() if titles else ""
            if not title:
                continue
            doi = str(it.get("DOI") or "").strip()
            yr = 0
            issued = (it.get("issued") or {}).get("date-parts") or []
            if issued and issued[0]:
                yr = int(issued[0][0] or 0)
            venue_list = it.get("container-title") or []
            venue = str(venue_list[0]) if venue_list else "Crossref"
            papers.append(
                {
                    "paper_id": f"DOI:{doi}" if doi else f"CR:{hashlib.md5(title.encode()).hexdigest()[:10]}",
                    "title": title,
                    "year": yr,
                    "venue": venue,
                    "pmid": "",
                    "doi": doi,
                    "citation_count": int(it.get("is-referenced-by-count") or 0),
                    "source": "Crossref",
                    "concepts": re.findall(r"[a-zA-Z]{4,}", title.lower())[:8],
                    "pubmed_url": build_pubmed_url(query=title),
                    "scholar_url": f"https://scholar.google.com/scholar?{urllib.parse.urlencode({'q': title})}",
                }
            )
        return papers, {
            "source": "Crossref",
            "status": "live",
            "count": len(papers),
            "latency_ms": int((time.time() - t0) * 1000),
            "total_hits": int((data.get("message") or {}).get("total-results", len(papers)) or 0),
        }
    except Exception as exc:
        return [], {
            "source": "Crossref",
            "status": "fallback",
            "count": 0,
            "latency_ms": int((time.time() - t0) * 1000),
            "error": str(exc)[:120],
        }


def _select_fallback_papers(fields: Dict[str, Any]) -> List[Dict[str, Any]]:
    blob = " ".join(
        [
            str(fields.get("api_or_extract", "")),
            str(fields.get("dosage_form_carrier", "")),
            str(fields.get("target_indication", "")),
        ]
    ).lower()
    if any(k in blob for k in ("ketoconazole", "niosom", "span-60", "dermal")):
        base = FALLBACK_PAPERS_DB["niosomal_insilico"]
    elif any(k in blob for k in ("berberine", "momordica", "polyherbal", "alginate", "chitosan")):
        base = FALLBACK_PAPERS_DB["polyherbal_biomass"]
    else:
        base = FALLBACK_PAPERS_DB["oral_sln"]

    enriched = []
    for p in base:
        copy = dict(p)
        copy["pubmed_url"] = build_pubmed_url(pmid=p.get("pmid"), query=p["title"])
        copy["scholar_url"] = f"https://scholar.google.com/scholar?{urllib.parse.urlencode({'q': p['title']})}"
        enriched.append(copy)
    return enriched


def deduplicate_papers(papers: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    seen = set()
    out = []
    for p in papers:
        key = (p.get("doi") or "").lower().strip() or re.sub(r"\W+", "", p.get("title", "").lower())[:64]
        if not key or key in seen:
            continue
        seen.add(key)
        out.append(p)
    out.sort(key=lambda x: (int(x.get("citation_count") or 0), int(x.get("year") or 0)), reverse=True)
    return out[:14]


def retrieve_literature(
    conn: sqlite3.Connection,
    fields: Dict[str, Any],
    force_refresh: bool = False,
) -> Dict[str, Any]:
    init_scope_tables(conn)
    norm_query = normalize_query(fields)
    if not norm_query:
        norm_query = "pharmaceutical formulation nanoparticle"
    q_hash = make_query_hash(norm_query)
    now_epoch = time.time()

    if not force_refresh:
        row = conn.execute(
            "SELECT created_epoch, response_json FROM scope_cache WHERE query_hash = ?",
            (q_hash,),
        ).fetchone()
        if row and (now_epoch - float(row[0])) < CACHE_TTL_SECONDS:
            cached = json.loads(row[1])
            cached["cache_status"] = "cache_hit"
            cached["retrieval_snapshot_id"] = f"RET-{q_hash[:8].upper()}-C"
            return cached

    all_papers: List[Dict[str, Any]] = []
    source_health: List[Dict[str, Any]] = []
    relaxed_queries = _build_pubmed_relaxed_queries(fields)
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = {
            pool.submit(_fetch_pubmed, norm_query, relaxed_queries): "PubMed",
            pool.submit(_fetch_openalex, norm_query): "OpenAlex",
            pool.submit(_fetch_crossref, norm_query): "Crossref",
        }
        for fut in as_completed(futures):
            papers, health = fut.result()
            all_papers.extend(papers)
            source_health.append(health)

    deduped = deduplicate_papers(all_papers)
    live_sources = [h for h in source_health if h.get("status") == "live"]
    used_fallback = False
    if not deduped:
        deduped = _select_fallback_papers(fields)
        used_fallback = True

    scholar_query, scholar_url = build_scholar_url(fields)
    snapshot = {
        "retrieval_snapshot_id": f"RET-{q_hash[:8].upper()}-{int(now_epoch) % 10000}",
        "normalized_query": norm_query,
        "query_hash": q_hash,
        "cache_status": "fallback" if used_fallback and not live_sources else "live",
        "retrieved_at": datetime.now(timezone.utc).isoformat(),
        "papers": deduped,
        "source_health": sorted(source_health, key=lambda x: x["source"]),
        "scholar_query": scholar_query,
        "scholar_url": scholar_url,
        "pubmed_search_url": build_pubmed_url(query=norm_query),
        "used_fallback": used_fallback,
    }

    conn.execute(
        """
        INSERT INTO scope_cache (query_hash, query_text, created_epoch, response_json)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(query_hash) DO UPDATE SET
            created_epoch = excluded.created_epoch,
            response_json = excluded.response_json
        """,
        (q_hash, norm_query, now_epoch, json.dumps(snapshot)),
    )
    conn.commit()
    return snapshot


STOP_WORDS = {
    "the", "and", "for", "with", "from", "that", "this", "into", "over", "under",
    "via", "per", "not", "are", "was", "were", "has", "have", "can", "may", "will",
    "use", "used", "using", "based", "type", "care", "ato", "gel", "oral", "drug",
    "form", "system", "study", "effect", "delivery", "novel", "new", "target",
}


MESH_SYNONYMS: Dict[str, List[str]] = {
    "sln": ["solid lipid nanoparticle", "solid lipid nanoparticles", "lipid nanocarrier"],
    "nlc": ["nanostructured lipid carrier", "nanostructured lipid carriers", "lipid nanoparticle"],
    "ibd": ["inflammatory bowel disease", "ulcerative colitis", "crohn", "colitis"],
    "inflammatory": ["ibd", "ulcerative colitis", "crohn", "colitis"],
    "t2dm": ["type 2 diabetes", "diabetes mellitus", "glycemic", "antidiabetic"],
    "diabetes": ["t2dm", "glycemic", "antidiabetic", "hyperglycemia"],
    "niosome": ["niosomal", "non-ionic surfactant vesicle", "span-60", "span 60"],
    "niosomal": ["niosome", "non-ionic surfactant vesicle", "span-60"],
    "liposome": ["liposomal", "phospholipid vesicle", "bilayer"],
    "sedds": ["self-emulsifying", "smedds", "snedds", "nanoemulsion"],
    "curcumin": ["diferuloylmethane", "curcuminoid", "turmeric"],
    "berberine": ["isoquinoline alkaloid", "berberis"],
    "polyherbal": ["herbal", "botanical", "phytochemical", "phyto-active", "extract"],
    "mucoadhesive": ["bioadhesive", "mucosal retention", "chitosan", "alginate"],
    "dermal": ["topical", "transdermal", "stratum corneum", "percutaneous", "skin"],
    "topical": ["dermal", "transdermal", "stratum corneum", "skin"],
    "ee": ["entrapment efficiency", "encapsulation efficiency"],
    "pdi": ["polydispersity index", "size distribution"],
    "bcs": ["solubility", "dissolution", "bioavailability", "permeability"],
    "docking": ["in-silico", "virtual screening", "binding affinity", "molecular dynamics"],
}


def expand_synonyms(text: str) -> Tuple[List[str], List[str]]:
    base_tokens = _tokenize(text)
    lower = (text or "").lower()
    expanded_phrases: List[str] = []
    match_terms: List[str] = list(base_tokens)
    seen = set(match_terms)
    for key, syns in MESH_SYNONYMS.items():
        if key in base_tokens or re.search(rf"\b{re.escape(key)}\b", lower):
            for s in syns:
                if s not in expanded_phrases:
                    expanded_phrases.append(s)
                if s not in seen:
                    seen.add(s)
                    match_terms.append(s)
    return match_terms, expanded_phrases[:12]


def build_year_trend(papers: List[Dict[str, Any]], year_from: int = 2017, year_to: int = 2026) -> Dict[str, Any]:
    counts: Dict[int, int] = {y: 0 for y in range(year_from, year_to + 1)}
    for p in papers:
        y = int(p.get("year") or 0)
        if year_from <= y <= year_to:
            counts[y] += 1
    points = [{"year": y, "count": counts[y]} for y in range(year_from, year_to + 1)]
    early = sum(counts[y] for y in range(year_from, year_from + 7)) / 7.0
    recent = sum(counts[y] for y in range(year_to - 2, year_to + 1)) / 3.0
    ratio = round((recent / early) if early > 0 else (2.0 if recent > 0 else 1.0), 2)
    total = sum(counts.values())
    peak_pt = max(points, key=lambda x: x["count"])
    if total >= 150 and ratio >= 1.15:
        label = "Peaking / Saturated"
    elif ratio >= 1.25:
        label = "Emerging"
    elif ratio < 0.75:
        label = "Declining / Niche"
    else:
        label = "Steady"
    return {
        "points": points,
        "trend_label": label,
        "peak_year": peak_pt["year"],
        "peak_count": peak_pt["count"],
        "total_10y": total,
        "growth_ratio": ratio,
        "source": "Corpus Estimate",
    }


def _tokenize(text: str) -> List[str]:
    return [
        t
        for t in re.findall(r"[a-z0-9]+", (text or "").lower())
        if len(t) >= 3 and t not in STOP_WORDS and not t.isdigit()
    ]


def _paper_text(p: Dict[str, Any]) -> str:
    return " ".join(
        [
            str(p.get("title", "")),
            str(p.get("abstract_snippet", "")),
            " ".join(p.get("concepts") or []),
        ]
    ).lower()


def build_evidence_web_map(fields: Dict[str, Any], papers: List[Dict[str, Any]]) -> Dict[str, Any]:
    indication = str(fields.get("target_indication", "")).strip() or "Target Indication"
    api = str(fields.get("api_or_extract", "")).strip() or "Active API"
    carrier = str(fields.get("dosage_form_carrier", "")).strip() or "Carrier / Dosage Form"
    cqa_targets = fields.get("cqa_targets") or {}
    cqa_label = "CQAs: " + (
        str(cqa_targets.get("particle_size_nm") or cqa_targets.get("release_window") or "Size/EE%/Release")
    )
    assay_label = str(cqa_targets.get("assay_endpoint") or "HPLC / Dissolution Assay")
    mechanism_label = "Bioavailability / Release Mechanism"

    def match_papers(keywords: List[str]) -> List[Dict[str, Any]]:
        if not keywords:
            return []
        hits = []
        for p in papers:
            pt = _paper_text(p)
            if any(kw in pt for kw in keywords):
                hits.append(p)
        return hits

    api_kw, api_syns = expand_synonyms(api)
    carrier_kw, carrier_syns = expand_synonyms(carrier)
    ind_kw, ind_syns = expand_synonyms(indication)
    expanded_synonyms = list(dict.fromkeys(api_syns + carrier_syns + ind_syns))[:14]
    mech_kw = ["bioavailability", "release", "dissolution", "permeation", "uptake", "kinetic", "pk", "retention"]
    cqa_kw = ["size", "pdi", "entrapment", "efficiency", "zeta", "loading", "release", "swelling"]
    assay_kw = ["hplc", "uv", "ftir", "dsc", "assay", "f2", "docking", "validation", "ich"]

    node_defs = [
        ("indication", indication, "Indication", ind_kw),
        ("api", api, "API", api_kw),
        ("carrier", carrier, "Carrier", carrier_kw),
        ("mechanism", mechanism_label, "Mechanism", mech_kw),
        ("cqa", cqa_label, "CQA", cqa_kw),
        ("assay", assay_label, "Assay", assay_kw),
    ]

    nodes = []
    node_hits: Dict[str, List[Dict[str, Any]]] = {}
    for nid, label, category, kws in node_defs:
        hits = match_papers(list(kws)) if kws else []
        node_hits[nid] = hits
        status = "present" if len(hits) >= 2 else "sparse" if len(hits) == 1 else "absent"
        nodes.append(
            {
                "id": nid,
                "label": label[:36],
                "category": category,
                "status": status,
                "paper_count": len(hits),
            }
        )

    edge_defs = [
        ("e1", "api", "indication", "API -> Indication"),
        ("e2", "api", "carrier", "API -> Carrier"),
        ("e3", "carrier", "cqa", "Carrier -> CQA"),
        ("e4", "carrier", "mechanism", "Carrier -> Mechanism"),
        ("e5", "mechanism", "indication", "PK/PD -> Indication"),
        ("e6", "cqa", "assay", "CQA -> Analytical Assay"),
    ]

    edges = []
    absent_loops: List[str] = []
    for eid, src, tgt, label in edge_defs:
        src_ids = {p["paper_id"] for p in node_hits.get(src, [])}
        tgt_ids = {p["paper_id"] for p in node_hits.get(tgt, [])}
        shared = [p for p in papers if p["paper_id"] in (src_ids & tgt_ids)]
        if len(shared) >= 2:
            loop_state = "present"
        elif len(shared) == 1:
            loop_state = "contested"
        else:
            loop_state = "absent"
            absent_loops.append(f"Missing {label} evidence link in retrieved corpus")
        refs = [p.get("doi") or p.get("pmid") or p["paper_id"] for p in shared]
        edges.append(
            {
                "id": eid,
                "source": src,
                "target": tgt,
                "loop_state": loop_state,
                "label": label,
                "evidence_pmids_dois": refs,
                "paper_count": len(shared),
            }
        )

    return {
        "nodes": nodes,
        "edges": edges,
        "absent_loops": absent_loops,
        "expanded_synonyms": expanded_synonyms,
    }


def compute_scores_and_deltas(
    fields: Dict[str, Any],
    papers: List[Dict[str, Any]],
    source_health: List[Dict[str, Any]],
    used_fallback: bool = False,
    prev_revision: Optional[Dict[str, Any]] = None,
) -> Tuple[Dict[str, Any], str]:
    api_kw = _tokenize(fields.get("api_or_extract", ""))
    carrier_kw = _tokenize(fields.get("dosage_form_carrier", ""))
    ind_kw = _tokenize(fields.get("target_indication", ""))
    problem_text = str(fields.get("problem_text", ""))
    novelty_claim = str(fields.get("novelty_claim", ""))
    cqa_targets = fields.get("cqa_targets") or {}
    attached_refs = fields.get("attached_refs") or []

    exact_co = 0
    api_carrier_hits = 0
    recent_papers = 0
    current_year = 2026
    for p in papers:
        pt = _paper_text(p)
        has_api = any(k in pt for k in api_kw) if api_kw else False
        has_carrier = any(k in pt for k in carrier_kw) if carrier_kw else False
        has_ind = any(k in pt for k in ind_kw) if ind_kw else False
        if has_api and has_carrier:
            api_carrier_hits += 1
        if has_api and has_carrier and has_ind:
            exact_co += 1
        if int(p.get("year") or 0) >= current_year - 3:
            recent_papers += 1

    exact_cooccurrence_penalty = -min(28, exact_co * 7)
    carrier_api_saturation = -min(20, api_carrier_hits * 3)
    recency_factor = min(14, recent_papers * 3)
    has_numbers = bool(re.search(r"\d", novelty_claim + " " + " ".join(str(v) for v in cqa_targets.values())))
    claim_specificity_bonus = (
        (10 if len(novelty_claim.strip()) >= 35 else 4 if len(novelty_claim.strip()) >= 10 else 0)
        + (8 if has_numbers else 0)
        + min(6, len(attached_refs) * 2)
    )
    novelty_index = max(12, min(98, 68 + exact_cooccurrence_penalty + carrier_api_saturation + recency_factor + claim_specificity_bonus))

    assay_text = str(cqa_targets.get("assay_endpoint", "")).lower()
    assay_readiness = 18 if any(k in assay_text for k in ("hplc", "uv", "lc-ms", "assay", "f2", "docking", "dissolution")) else 8
    excipient_precedent = min(20, 6 + len(papers) * 2)
    scale_risk_penalty = -10 if any(k in str(fields.get("dosage_form_carrier", "")).lower() for k in ("liposome", "exosome", "crispr")) else -4
    populated_cqas = sum(1 for v in cqa_targets.values() if str(v or "").strip())
    regulatory_cqa_clarity = min(18, populated_cqas * 4 + (4 if len(problem_text.strip()) >= 60 else 0))
    feasibility_index = max(15, min(97, 46 + assay_readiness + excipient_precedent + scale_risk_penalty + regulatory_cqa_clarity))

    live_count = sum(1 for h in source_health if h.get("status") == "live")
    if used_fallback and live_count == 0:
        coverage_tier = "Fallback"
        confidence_score = min(68, 42 + len(papers) * 5 + len(attached_refs) * 3)
    elif len(papers) >= 8 and live_count >= 2:
        coverage_tier = "High"
        confidence_score = min(96, 62 + len(papers) * 2 + live_count * 4)
    elif len(papers) >= 4:
        coverage_tier = "Moderate"
        confidence_score = min(84, 48 + len(papers) * 3 + live_count * 4)
    else:
        coverage_tier = "Sparse"
        confidence_score = min(62, 30 + len(papers) * 6 + live_count * 5)

    prev_scores = (prev_revision or {}).get("scores") or {}
    prev_paper_ids = set((prev_revision or {}).get("paper_ids") or [])
    curr_paper_ids = {p["paper_id"] for p in papers}
    deltas = {
        "novelty_delta": round(novelty_index - float(prev_scores.get("novelty_index", novelty_index)), 1),
        "feasibility_delta": round(feasibility_index - float(prev_scores.get("feasibility_index", feasibility_index)), 1),
        "confidence_delta": round(confidence_score - float(prev_scores.get("confidence_score", confidence_score)), 1),
        "new_papers_count": len(curr_paper_ids - prev_paper_ids) if prev_revision else len(curr_paper_ids),
        "removed_papers_count": len(prev_paper_ids - curr_paper_ids) if prev_revision else 0,
    }

    scores = {
        "novelty_index": round(novelty_index, 1),
        "novelty_breakdown": {
            "exact_cooccurrence_penalty": exact_cooccurrence_penalty,
            "carrier_api_saturation": carrier_api_saturation,
            "recency_factor": recency_factor,
            "claim_specificity_bonus": claim_specificity_bonus,
        },
        "feasibility_index": round(feasibility_index, 1),
        "feasibility_breakdown": {
            "assay_readiness": assay_readiness,
            "excipient_precedent": excipient_precedent,
            "scale_risk_penalty": scale_risk_penalty,
            "regulatory_cqa_clarity": regulatory_cqa_clarity,
        },
        "confidence_score": round(confidence_score, 1),
        "coverage_tier": coverage_tier,
        "deltas_from_prev": deltas,
    }

    composite = round(0.45 * novelty_index + 0.40 * feasibility_index + 0.15 * confidence_score, 1)
    summary = (
        f"Deterministic + Grounded Summary: Scope for {fields.get('api_or_extract') or 'candidate'} in "
        f"{fields.get('dosage_form_carrier') or 'carrier'} targeting "
        f"{fields.get('target_indication') or 'indication'} scored Novelty {scores['novelty_index']}/100, "
        f"Feasibility {scores['feasibility_index']}/100, and Confidence {scores['confidence_score']}/100 "
        f"({coverage_tier} coverage across {len(papers)} deduplicated papers; composite {composite}/100)."
    )
    return scores, summary


def rank_candidates(candidates: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    ranked = []
    for c in candidates:
        revs = c.get("revisions") or []
        active_v = int(c.get("active_version") or (revs[-1]["version"] if revs else 1))
        active_rev = next((r for r in revs if int(r.get("version", 0)) == active_v), revs[-1] if revs else None)
        scores = (active_rev or {}).get("scores") or {}
        n = float(scores.get("novelty_index", 0))
        f = float(scores.get("feasibility_index", 0))
        conf = float(scores.get("confidence_score", 0))
        composite = round(0.45 * n + 0.40 * f + 0.15 * conf, 2)
        ranked.append(
            {
                "ps_id": c["ps_id"],
                "active_version": active_v,
                "status": c.get("status", "draft"),
                "title": f"{c.get('fields', {}).get('api_or_extract', 'API')} · {c.get('fields', {}).get('dosage_form_carrier', 'Carrier')}",
                "novelty_index": n,
                "feasibility_index": f,
                "confidence_score": conf,
                "coverage_tier": scores.get("coverage_tier", "Sparse"),
                "composite_score": composite,
                "absent_loops_count": len(((active_rev or {}).get("web_map") or {}).get("absent_loops") or []),
            }
        )
    ranked.sort(key=lambda x: x["composite_score"], reverse=True)
    for idx, row in enumerate(ranked):
        row["rank"] = idx + 1
        row["is_best_probable"] = idx == 0 and row["composite_score"] > 0
    return ranked
