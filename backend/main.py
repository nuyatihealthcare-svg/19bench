import json
import math
import os
import sqlite3
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

DB_PATH = os.environ.get("APP19_DB_PATH", os.path.join(os.path.dirname(__file__), "app19.db"))

app = FastAPI(title="19 - Pharmacy & Formulation Workbench API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_conn()
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS experiments (
            experiment_id TEXT PRIMARY KEY,
            title TEXT NOT NULL,
            molecule_name TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            payload_json TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS compute_jobs (
            job_id TEXT PRIMARY KEY,
            experiment_id TEXT NOT NULL,
            module_id INTEGER NOT NULL,
            job_type TEXT NOT NULL,
            status TEXT NOT NULL,
            created_at TEXT NOT NULL,
            result_json TEXT
        )
        """
    )
    conn.commit()
    conn.close()


init_db()


class ExperimentUpsert(BaseModel):
    experiment_id: str
    title: str
    molecule_name: Optional[str] = ""
    payload: Dict[str, Any]


class ComputeJobRequest(BaseModel):
    experiment_id: str
    module_id: int
    job_type: str
    params: Dict[str, Any]


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "19-backend", "db": DB_PATH}


@app.get("/api/experiments")
def list_experiments():
    conn = get_conn()
    rows = conn.execute(
        "SELECT experiment_id, title, molecule_name, created_at, updated_at FROM experiments ORDER BY updated_at DESC"
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


@app.get("/api/experiments/{experiment_id}")
def get_experiment(experiment_id: str):
    conn = get_conn()
    row = conn.execute("SELECT * FROM experiments WHERE experiment_id = ?", (experiment_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Experiment not found")
    return {
        "experiment_id": row["experiment_id"],
        "title": row["title"],
        "molecule_name": row["molecule_name"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "payload": json.loads(row["payload_json"]),
    }


@app.put("/api/experiments/{experiment_id}")
def upsert_experiment(experiment_id: str, body: ExperimentUpsert):
    now = datetime.now(timezone.utc).isoformat()
    conn = get_conn()
    existing = conn.execute("SELECT created_at FROM experiments WHERE experiment_id = ?", (experiment_id,)).fetchone()
    created_at = existing["created_at"] if existing else now
    conn.execute(
        """
        INSERT INTO experiments (experiment_id, title, molecule_name, created_at, updated_at, payload_json)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(experiment_id) DO UPDATE SET
            title = excluded.title,
            molecule_name = excluded.molecule_name,
            updated_at = excluded.updated_at,
            payload_json = excluded.payload_json
        """,
        (experiment_id, body.title, body.molecule_name or "", created_at, now, json.dumps(body.payload)),
    )
    conn.commit()
    conn.close()
    return {"status": "saved", "experiment_id": experiment_id, "updated_at": now}


@app.delete("/api/experiments/{experiment_id}")
def delete_experiment(experiment_id: str):
    conn = get_conn()
    conn.execute("DELETE FROM experiments WHERE experiment_id = ?", (experiment_id,))
    conn.commit()
    conn.close()
    return {"status": "deleted", "experiment_id": experiment_id}


@app.post("/api/jobs/submit")
def submit_compute_job(req: ComputeJobRequest):
    """Queue stub for heavy external compute (Docking, Virtual Toxicity, Literature Check, Micrograph Segmentation)."""
    job_id = f"JOB-{uuid.uuid4().hex[:8].upper()}"
    now = datetime.now(timezone.utc).isoformat()
    conn = get_conn()
    conn.execute(
        """
        INSERT INTO compute_jobs (job_id, experiment_id, module_id, job_type, status, created_at, result_json)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (job_id, req.experiment_id, req.module_id, req.job_type, "queued_stub", now, json.dumps({"note": "Worker stub ready for external engine hook", "params": req.params})),
    )
    conn.commit()
    conn.close()
    return {"job_id": job_id, "status": "queued_stub", "created_at": now}


@app.get("/api/jobs/{job_id}")
def get_job_status(job_id: str):
    conn = get_conn()
    row = conn.execute("SELECT * FROM compute_jobs WHERE job_id = ?", (job_id,)).fetchone()
    conn.close()
    if not row:
        raise HTTPException(status_code=404, detail="Job not found")
    return {
        "job_id": row["job_id"],
        "experiment_id": row["experiment_id"],
        "module_id": row["module_id"],
        "job_type": row["job_type"],
        "status": row["status"],
        "created_at": row["created_at"],
        "result": json.loads(row["result_json"]) if row["result_json"] else None,
    }


@app.post("/api/calc/linear-regression")
def calc_linear_regression(points: List[Dict[str, float]]):
    """Deterministic OLS linear regression + LOD/LOQ + residuals."""
    n = len(points)
    if n < 2:
        raise HTTPException(status_code=400, detail="At least 2 data points required")
    xs = [p["x"] for p in points]
    ys = [p["y"] for p in points]
    mean_x = sum(xs) / n
    mean_y = sum(ys) / n
    sxx = sum((x - mean_x) ** 2 for x in xs)
    sxy = sum((x - mean_x) * (y - mean_y) for x, y in zip(xs, ys))
    syy = sum((y - mean_y) ** 2 for y in ys)
    if sxx == 0:
        raise HTTPException(status_code=400, detail="Zero variance in X")
    slope = sxy / sxx
    intercept = mean_y - slope * mean_x
    preds = [slope * x + intercept for x in xs]
    residuals = [y - yhat for y, yhat in zip(ys, preds)]
    ss_res = sum(r ** 2 for r in residuals)
    r2 = 1 - (ss_res / syy) if syy != 0 else 1.0
    adj_r2 = 1 - ((1 - r2) * (n - 1) / (n - 2)) if n > 2 else r2
    se_y = math.sqrt(ss_res / (n - 2)) if n > 2 else 0.0
    lod = (3.3 * se_y / abs(slope)) if slope != 0 else 0.0
    loq = (10.0 * se_y / abs(slope)) if slope != 0 else 0.0
    return {
        "n": n,
        "slope": slope,
        "intercept": intercept,
        "r2": r2,
        "adj_r2": adj_r2,
        "se_y": se_y,
        "lod": lod,
        "loq": loq,
        "residuals": residuals,
        "predictions": preds,
    }


# ---------------------------------------------------------------------------
# Module 1: Problem Statement & Scope Validator API
# ---------------------------------------------------------------------------
from scope_validator import (
    SEED_PRESETS,
    build_evidence_web_map,
    compute_scores_and_deltas,
    init_scope_tables,
    rank_candidates,
    retrieve_literature,
)


class ScopeValidateRequest(BaseModel):
    manual_id: Optional[str] = "MAN-2026-01"
    experiment_id: str
    ps_id: str = "PS-1"
    fields: Dict[str, Any]
    force_refresh: bool = False
    prev_revision: Optional[Dict[str, Any]] = None


class ScopeReviseRequest(BaseModel):
    manual_id: Optional[str] = "MAN-2026-01"
    experiment_id: str
    fields: Dict[str, Any]
    diff_summary: Optional[str] = "Revised statement & re-validated scope"
    force_refresh: bool = False


class ScopeLockPrimaryRequest(BaseModel):
    manual_id: Optional[str] = "MAN-2026-01"
    ps_id: str
    version: int
    summary_conclusion: Optional[str] = ""
    fields: Dict[str, Any]
    scores: Optional[Dict[str, Any]] = None
    scholar_url: Optional[str] = ""


@app.get("/api/scope/presets")
def get_scope_presets():
    return {"presets": list(SEED_PRESETS.values())}


@app.post("/api/scope/validate")
def scope_validate(req: ScopeValidateRequest):
    conn = get_conn()
    init_scope_tables(conn)
    snapshot = retrieve_literature(conn, req.fields, force_refresh=req.force_refresh)
    papers = snapshot.get("papers", [])
    web_map = build_evidence_web_map(req.fields, papers)
    scores, summary = compute_scores_and_deltas(
        req.fields,
        papers,
        snapshot.get("source_health", []),
        used_fallback=bool(snapshot.get("used_fallback")),
        prev_revision=req.prev_revision,
    )
    conn.close()
    return {
        "manual_id": req.manual_id,
        "experiment_id": req.experiment_id,
        "ps_id": req.ps_id,
        "retrieval_snapshot_id": snapshot["retrieval_snapshot_id"],
        "cache_status": snapshot["cache_status"],
        "source_health": snapshot["source_health"],
        "papers": papers,
        "scholar_query": snapshot["scholar_query"],
        "scholar_url": snapshot["scholar_url"],
        "pubmed_search_url": snapshot["pubmed_search_url"],
        "scores": scores,
        "web_map": web_map,
        "summary_conclusion": summary,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/scope/candidates/{ps_id}/revise")
def scope_revise_candidate(ps_id: str, req: ScopeReviseRequest):
    conn = get_conn()
    init_scope_tables(conn)
    existing_row = conn.execute(
        "SELECT candidate_json FROM scope_candidates WHERE experiment_id = ? AND ps_id = ?",
        (req.experiment_id, ps_id),
    ).fetchone()
    if existing_row:
        candidate = json.loads(existing_row[0])
    else:
        candidate = {
            "ps_id": ps_id,
            "active_version": 0,
            "status": "draft",
            "fields": req.fields,
            "revisions": [],
        }

    revs = candidate.get("revisions") or []
    prev_rev = revs[-1] if revs else None
    next_version = int(prev_rev.get("version", 0)) + 1 if prev_rev else 1

    snapshot = retrieve_literature(conn, req.fields, force_refresh=req.force_refresh)
    papers = snapshot.get("papers", [])
    web_map = build_evidence_web_map(req.fields, papers)
    scores, summary = compute_scores_and_deltas(
        req.fields,
        papers,
        snapshot.get("source_health", []),
        used_fallback=bool(snapshot.get("used_fallback")),
        prev_revision=prev_rev,
    )

    now = datetime.now(timezone.utc).isoformat()
    new_rev = {
        "version": next_version,
        "timestamp": now,
        "diff_summary": req.diff_summary or f"v{next_version} validation snapshot",
        "fields_snapshot": req.fields,
        "retrieval_snapshot_id": snapshot["retrieval_snapshot_id"],
        "paper_ids": [p["paper_id"] for p in papers],
        "papers": papers,
        "source_health": snapshot["source_health"],
        "cache_status": snapshot["cache_status"],
        "scholar_query": snapshot["scholar_query"],
        "scholar_url": snapshot["scholar_url"],
        "scores": scores,
        "web_map": web_map,
        "summary_conclusion": summary,
        "confidence_score": scores["confidence_score"],
    }
    revs.append(new_rev)
    candidate["active_version"] = next_version
    candidate["status"] = "validated"
    candidate["fields"] = req.fields
    candidate["revisions"] = revs

    conn.execute(
        """
        INSERT INTO scope_candidates (experiment_id, ps_id, status, active_version, updated_at, candidate_json)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(experiment_id, ps_id) DO UPDATE SET
            status = excluded.status,
            active_version = excluded.active_version,
            updated_at = excluded.updated_at,
            candidate_json = excluded.candidate_json
        """,
        (req.experiment_id, ps_id, candidate["status"], next_version, now, json.dumps(candidate)),
    )
    conn.commit()
    conn.close()
    return {"candidate": candidate, "revision": new_rev}


@app.get("/api/scope/ledger/{experiment_id}/comparison")
def scope_ledger_comparison(experiment_id: str):
    conn = get_conn()
    init_scope_tables(conn)
    rows = conn.execute(
        "SELECT candidate_json FROM scope_candidates WHERE experiment_id = ? ORDER BY ps_id ASC",
        (experiment_id,),
    ).fetchall()
    primary_row = conn.execute(
        "SELECT ps_id, version, locked_at, spine_json FROM scope_primary_spine WHERE experiment_id = ?",
        (experiment_id,),
    ).fetchone()
    conn.close()
    candidates = [json.loads(r[0]) for r in rows]
    ranked = rank_candidates(candidates)
    return {
        "experiment_id": experiment_id,
        "ranked_candidates": ranked,
        "best_probable_ps_id": ranked[0]["ps_id"] if ranked else None,
        "locked_primary": {
            "ps_id": primary_row[0],
            "version": primary_row[1],
            "locked_at": primary_row[2],
            "spine": json.loads(primary_row[3]),
        }
        if primary_row
        else None,
    }


@app.post("/api/scope/ledger/{experiment_id}/lock-primary")
def scope_lock_primary(experiment_id: str, req: ScopeLockPrimaryRequest):
    conn = get_conn()
    init_scope_tables(conn)
    now = datetime.now(timezone.utc).isoformat()
    spine = {
        "experiment_id": experiment_id,
        "manual_id": req.manual_id,
        "ps_id": req.ps_id,
        "version": req.version,
        "locked_at": now,
        "fields": req.fields,
        "scores": req.scores or {},
        "summary_conclusion": req.summary_conclusion or "",
        "scholar_url": req.scholar_url or "",
    }
    conn.execute(
        """
        INSERT INTO scope_primary_spine (experiment_id, manual_id, ps_id, version, locked_at, spine_json)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(experiment_id) DO UPDATE SET
            manual_id = excluded.manual_id,
            ps_id = excluded.ps_id,
            version = excluded.version,
            locked_at = excluded.locked_at,
            spine_json = excluded.spine_json
        """,
        (experiment_id, req.manual_id, req.ps_id, req.version, now, json.dumps(spine)),
    )
    conn.execute(
        "UPDATE scope_candidates SET status = CASE WHEN ps_id = ? THEN 'locked_primary' ELSE status END WHERE experiment_id = ?",
        (req.ps_id, experiment_id),
    )
    conn.commit()
    conn.close()
    return {"status": "locked_primary", "spine": spine}


# ---------------------------------------------------------------------------
# Module 4 — Real ML/QSAR Toxicity Prediction API (Tox21, ClinTox, DILIrank)
# ---------------------------------------------------------------------------
class QsarPredictRequest(BaseModel):
    smiles: str


@app.get("/api/m4/qsar/metadata")
def m4_qsar_metadata():
    from qsar_engine import load_bundle

    b = load_bundle()
    return {
        "version": b["version"],
        "algorithm": b["algorithm"],
        "featurizer": b["featurizer"],
        "ad_method": b["ad_method"],
        "ad_thresholds": b["ad_thresholds"],
        "models": [
            {
                "id": m["id"],
                "dataset": m["dataset"],
                "label": m["label"],
                "n_total": m["n_total"],
                "pos_rate": m["pos_rate"],
                "metrics": m["metrics"],
            }
            for m in b["models"]
        ],
    }


@app.post("/api/m4/qsar/predict")
def m4_qsar_predict(req: QsarPredictRequest):
    from qsar_engine import predict_qsar

    if not req.smiles or not req.smiles.strip():
        raise HTTPException(status_code=400, detail="SMILES string is required.")
    return predict_qsar(req.smiles.strip())

