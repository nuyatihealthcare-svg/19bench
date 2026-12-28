"""
19Bench Module 4 — FastAPI ML/QSAR Inference Engine
Loads real trained model weights (Tox21, ClinTox, FDA DILIrank/DILIst) and computes:
  - Calibrated binary probability predictions (0..1)
  - Exact bitwise Tanimoto Applicability Domain (AD) status
  - Honest holdout ROC-AUC & balanced accuracy metadata
"""
import json
import os
from typing import Any, Dict, List

import numpy as np

from train_qsar import FP_BITS, sigmoid, smiles_to_fp_and_desc

MODEL_PATH = os.path.join(os.path.dirname(__file__), "models", "m4_qsar_models.json")
_BUNDLE: Dict[str, Any] = {}
_REF_FPS: Dict[str, np.ndarray] = {}


def _hex_to_fp(hex_str: str) -> np.ndarray:
    raw = bytes.fromhex(hex_str)
    bits = np.unpackbits(np.frombuffer(raw, dtype=np.uint8))
    return bits[:FP_BITS].astype(np.float32)


def load_bundle() -> Dict[str, Any]:
    global _BUNDLE, _REF_FPS
    if _BUNDLE:
        return _BUNDLE
    with open(MODEL_PATH, "r", encoding="utf-8") as f:
        _BUNDLE = json.load(f)
    _REF_FPS = {
        ds: np.vstack([_hex_to_fp(h) for h in refs])
        for ds, refs in _BUNDLE.get("ad_refs", {}).items()
        if refs
    }
    return _BUNDLE


def _max_tanimoto(fp: np.ndarray, dataset: str) -> float:
    refs = _REF_FPS.get(dataset)
    if refs is None or len(refs) == 0:
        return 0.0
    fp_sum = float(fp.sum())
    if fp_sum == 0.0:
        return 0.0
    ref_sums = refs.sum(axis=1)
    inter = refs @ fp
    union = ref_sums + fp_sum - inter
    tans = np.where(union > 0, inter / union, 0.0)
    return float(np.max(tans))


def predict_qsar(smiles: str) -> Dict[str, Any]:
    bundle = load_bundle()
    s = (smiles or "").strip()
    if not s:
        return {"smiles": "", "predictions": [], "ad_by_dataset": {}}

    fp, desc = smiles_to_fp_and_desc(s)
    th_in = float(bundle["ad_thresholds"]["in_domain"])
    th_bd = float(bundle["ad_thresholds"]["borderline"])

    ad_by_dataset: Dict[str, Dict[str, Any]] = {}
    for ds in bundle.get("ad_refs", {}).keys():
        mt = _max_tanimoto(fp, ds)
        status = "IN_DOMAIN" if mt >= th_in else "BORDERLINE" if mt >= th_bd else "OUT_OF_DOMAIN"
        ad_by_dataset[ds] = {"max_tanimoto": round(mt, 3), "status": status}

    preds: List[Dict[str, Any]] = []
    for m in bundle["models"]:
        d_mean = np.array(m["desc_mean"], dtype=np.float32)
        d_std = np.array(m["desc_std"], dtype=np.float32)
        x = np.concatenate([fp, (desc - d_mean) / d_std]).astype(np.float64)
        w = np.array(m["weights"], dtype=np.float64)
        b = float(m["bias"])
        prob = float(sigmoid(np.array([np.dot(x, w) + b]))[0])
        ad = ad_by_dataset.get(m["dataset"], {"max_tanimoto": 0.0, "status": "OUT_OF_DOMAIN"})
        preds.append(
            {
                "id": m["id"],
                "dataset": m["dataset"],
                "label": m["label"],
                "description": m["description"],
                "probability": round(prob, 4),
                "probability_pct": round(prob * 100.0, 1),
                "level": "HIGH" if prob >= 0.65 else "MODERATE" if prob >= 0.40 else "LOW",
                "ad_max_tanimoto": ad["max_tanimoto"],
                "ad_status": ad["status"],
                "n_total": m["n_total"],
                "roc_auc": m["metrics"]["roc_auc"],
                "balanced_accuracy": m["metrics"]["balanced_accuracy"],
            }
        )

    return {
        "smiles": s,
        "version": bundle["version"],
        "algorithm": bundle["algorithm"],
        "featurizer": bundle["featurizer"],
        "ad_by_dataset": ad_by_dataset,
        "predictions": preds,
    }
