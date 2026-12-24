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
