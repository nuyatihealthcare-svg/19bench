import json
import sqlite3
import time
import unittest
import urllib.parse

from scope_validator import (
    FALLBACK_PAPERS_DB,
    SEED_PRESETS,
    build_evidence_web_map,
    build_scholar_url,
    compute_scores_and_deltas,
    init_scope_tables,
    make_query_hash,
    normalize_query,
    retrieve_literature,
)


class TestScopeValidator(unittest.TestCase):
    def setUp(self):
        self.conn = sqlite3.connect(":memory:")
        init_scope_tables(self.conn)
        self.oral_fields = SEED_PRESETS["oral_sln"]["fields"]
        self.sample_papers = FALLBACK_PAPERS_DB["oral_sln"]
        self.live_health = [
            {"source": "PubMed", "status": "live", "count": 2},
            {"source": "OpenAlex", "status": "live", "count": 2},
            {"source": "Crossref", "status": "fallback", "count": 0},
        ]

    def tearDown(self):
        self.conn.close()

    def test_score_determinism(self):
        s1, sum1 = compute_scores_and_deltas(self.oral_fields, self.sample_papers, self.live_health)
        s2, sum2 = compute_scores_and_deltas(self.oral_fields, self.sample_papers, self.live_health)
        self.assertEqual(s1, s2)
        self.assertEqual(sum1, sum2)
        self.assertGreaterEqual(s1["novelty_index"], 12)
        self.assertLessEqual(s1["novelty_index"], 98)
        self.assertGreaterEqual(s1["feasibility_index"], 15)
        self.assertLessEqual(s1["feasibility_index"], 97)

    def test_v1_to_v2_delta_calculation(self):
        v1_scores, _ = compute_scores_and_deltas(self.oral_fields, self.sample_papers[:2], self.live_health)
        prev_rev = {
            "version": 1,
            "scores": v1_scores,
            "paper_ids": [p["paper_id"] for p in self.sample_papers[:2]],
        }
        v2_fields = dict(self.oral_fields)
        v2_fields["novelty_claim"] = "Box-Behnken optimized binary surfactant SLN <150 nm with 12h release and >88% EE."
        v2_scores, _ = compute_scores_and_deltas(v2_fields, self.sample_papers, self.live_health, prev_revision=prev_rev)
        deltas = v2_scores["deltas_from_prev"]
        self.assertEqual(deltas["new_papers_count"], 2)
        self.assertEqual(deltas["removed_papers_count"], 0)
        self.assertEqual(
            deltas["novelty_delta"],
            round(v2_scores["novelty_index"] - v1_scores["novelty_index"], 1),
        )
        self.assertEqual(
            deltas["feasibility_delta"],
            round(v2_scores["feasibility_index"] - v1_scores["feasibility_index"], 1),
        )

    def test_absent_loop_detection(self):
        empty_corpus = []
        web_map = build_evidence_web_map(self.oral_fields, empty_corpus)
        self.assertEqual(len(web_map["edges"]), 6)
        self.assertEqual(len(web_map["absent_loops"]), 6)
        for edge in web_map["edges"]:
            self.assertEqual(edge["loop_state"], "absent")

        partial_map = build_evidence_web_map(self.oral_fields, self.sample_papers)
        states = {e["loop_state"] for e in partial_map["edges"]}
        self.assertTrue(len(states & {"present", "contested"}) >= 1)

    def test_google_scholar_url_encoding(self):
        q, url = build_scholar_url(self.oral_fields, year_from=2020)
        self.assertIn('"Curcumin"', q)
        self.assertIn("AND", q)
        self.assertTrue(url.startswith("https://scholar.google.com/scholar?"))
        parsed = urllib.parse.parse_qs(urllib.parse.urlparse(url).query)
        self.assertEqual(parsed["q"][0], q)
        self.assertEqual(parsed["as_ylo"][0], "2020")
        self.assertEqual(parsed["hl"][0], "en")

    def test_cache_hit_behavior(self):
        norm = normalize_query(self.oral_fields)
        q_hash = make_query_hash(norm)
        fake_snapshot = {
            "retrieval_snapshot_id": "RET-SEED-1",
            "normalized_query": norm,
            "query_hash": q_hash,
            "cache_status": "live",
            "retrieved_at": "2026-12-25T00:00:00Z",
            "papers": self.sample_papers,
            "source_health": self.live_health,
            "scholar_query": '"Curcumin"',
            "scholar_url": "https://scholar.google.com/scholar?q=Curcumin",
            "pubmed_search_url": "https://pubmed.ncbi.nlm.nih.gov/?term=Curcumin",
            "used_fallback": False,
        }
        self.conn.execute(
            "INSERT INTO scope_cache (query_hash, query_text, created_epoch, response_json) VALUES (?, ?, ?, ?)",
            (q_hash, norm, time.time(), json.dumps(fake_snapshot)),
        )
        self.conn.commit()
        result = retrieve_literature(self.conn, self.oral_fields, force_refresh=False)
        self.assertEqual(result["cache_status"], "cache_hit")
        self.assertEqual(len(result["papers"]), len(self.sample_papers))
        self.assertTrue(result["retrieval_snapshot_id"].endswith("-C"))

    def test_mesh_synonym_expansion(self):
        from scope_validator import expand_synonyms

        terms, syns = expand_synonyms("SLN for IBD")
        self.assertIn("solid lipid nanoparticle", terms)
        self.assertIn("ulcerative colitis", terms)
        self.assertTrue(len(syns) >= 3)

    def test_year_trend_classification(self):
        from scope_validator import build_year_trend

        emerging_papers = [
            {"year": 2024},
            {"year": 2025},
            {"year": 2025},
            {"year": 2026},
            {"year": 2026},
            {"year": 2019},
        ]
        trend = build_year_trend(emerging_papers)
        self.assertEqual(trend["trend_label"], "Emerging")
        self.assertEqual(len(trend["points"]), 10)
        self.assertGreaterEqual(trend["growth_ratio"], 1.25)


if __name__ == "__main__":
    unittest.main()
