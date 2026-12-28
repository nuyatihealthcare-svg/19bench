"""
19Bench Module 4 — Real ML/QSAR Training Pipeline
Trains L2-regularized Logistic Regression QSAR models with balanced class weights on:
  1. NIH/EPA/FDA Tox21 (NR-AhR, NR-AR, NR-ER, SR-ARE, SR-MMP, SR-p53)
  2. MoleculeNet ClinTox (CT_TOX — clinical trial toxicity)
  3. FDA DILIrank / DILIst Gold Standard (1,111 drugs — hepatotoxicity)

Computes exact stratified 80/20 holdout ROC-AUC, Balanced Accuracy, Sensitivity,
Specificity, and Brier score, plus compact Tanimoto Applicability Domain (AD) centroids.

Feature hashing uses deterministic FNV-1a 32-bit so Python backend and TypeScript
frontend produce bit-for-bit identical feature vectors.
"""
import csv
import gzip
import json
import math
import os
import re
from typing import Dict, List, Tuple

import numpy as np
from scipy.optimize import minimize

FP_BITS = 512
N_DESC = 10
SEED = 42

DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
OUT_BACKEND = os.path.join(os.path.dirname(__file__), "models", "m4_qsar_models.json")
OUT_FRONTEND = os.path.join(
    os.path.dirname(__file__), "..", "frontend", "public", "models", "m4_qsar_models.json"
)

TOKEN_RE = re.compile(r"\[[^\]]+\]|Br|Cl|[A-Za-z]|[0-9]|[=#+\-()/@\\.]")


def fnv1a_32(s: str) -> int:
    h = 0x811C9DC5
    for ch in s:
        h ^= ord(ch)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def smiles_to_fp_and_desc(smiles: str) -> Tuple[np.ndarray, np.ndarray]:
    s = (smiles or "").strip()
    fp = np.zeros(FP_BITS, dtype=np.float32)

    if s:
        tokens = TOKEN_RE.findall(s)
        # Token unigrams & bigrams & trigrams (local chemical environment)
        for i, t in enumerate(tokens):
            fp[fnv1a_32("T1:" + t) % FP_BITS] = 1.0
            if i + 1 < len(tokens):
                fp[fnv1a_32("T2:" + t + "_" + tokens[i + 1]) % FP_BITS] = 1.0
            if i + 2 < len(tokens):
                fp[fnv1a_32("T3:" + t + "_" + tokens[i + 1] + "_" + tokens[i + 2]) % FP_BITS] = 1.0
            # Skip-1 bigram captures ring/branch adjacency
            if i + 2 < len(tokens) and tokens[i + 1] in ("(", ")"):
                fp[fnv1a_32("TS:" + t + "_" + tokens[i + 2]) % FP_BITS] = 1.0

        # Raw character 3-grams and 4-grams (substructure motifs)
        n = len(s)
        for k in (3, 4):
            for i in range(max(0, n - k + 1)):
                fp[fnv1a_32(f"C{k}:" + s[i : i + k]) % FP_BITS] = 1.0
    else:
        tokens = []

    heavy = sum(1 for t in tokens if t[0].isalpha() or t.startswith("["))
    arom = sum(1 for t in tokens if t in ("c", "n", "o", "s"))
    hetero = sum(1 for t in tokens if t in ("N", "O", "S", "P", "n", "o", "s"))
    halogens = sum(1 for t in tokens if t in ("F", "Cl", "Br", "I"))
    carbonyl = s.count("(=O)")
    rings = sum(1 for ch in s if ch.isdigit()) / 2.0
    branches = s.count("(")
    charges = s.count("+") + s.count("-")
    reactive = s.count("N(=O)=O") + s.count("[N+](=O)[O-]") + s.count("S(=O)(=O)")

    denom = max(1.0, float(heavy))
    desc = np.array(
        [
            min(5.0, math.log1p(len(s)) / 1.5),
            min(5.0, math.log1p(heavy) / 1.5),
            arom / denom,
            hetero / denom,
            min(4.0, halogens / 2.0),
            min(4.0, carbonyl / 2.0),
            min(4.0, rings / 3.0),
            min(4.0, branches / 5.0),
            min(3.0, charges / 2.0),
            min(3.0, reactive),
        ],
        dtype=np.float32,
    )
    return fp, desc


def fp_to_hex(fp: np.ndarray) -> str:
    bits = (fp > 0.5).astype(np.uint8)
    packed = np.packbits(bits)
    return packed.tobytes().hex()


def sigmoid(z: np.ndarray) -> np.ndarray:
    z = np.clip(z, -30.0, 30.0)
    return 1.0 / (1.0 + np.exp(-z))


def roc_auc_score(y_true: np.ndarray, y_score: np.ndarray) -> float:
    pos = y_score[y_true == 1]
    neg = y_score[y_true == 0]
    if len(pos) == 0 or len(neg) == 0:
        return 0.5
    order = np.argsort(y_score)
    ranks = np.empty_like(order, dtype=np.float64)
    sorted_s = y_score[order]
    n = len(y_score)
    i = 0
    while i < n:
        j = i
        while j + 1 < n and sorted_s[j + 1] == sorted_s[i]:
            j += 1
        avg_rank = 0.5 * (i + j) + 1.0
        ranks[order[i : j + 1]] = avg_rank
        i = j + 1
    sum_pos = np.sum(ranks[y_true == 1])
    n_pos = float(len(pos))
    n_neg = float(len(neg))
    return float((sum_pos - n_pos * (n_pos + 1.0) / 2.0) / (n_pos * n_neg))


def stratified_split(y: np.ndarray, test_frac: float = 0.2, seed: int = SEED):
    rng = np.random.default_rng(seed)
    pos_idx = np.where(y == 1)[0]
    neg_idx = np.where(y == 0)[0]
    rng.shuffle(pos_idx)
    rng.shuffle(neg_idx)
    n_pos_test = max(1, int(len(pos_idx) * test_frac))
    n_neg_test = max(1, int(len(neg_idx) * test_frac))
    test_idx = np.concatenate([pos_idx[:n_pos_test], neg_idx[:n_neg_test]])
    train_idx = np.concatenate([pos_idx[n_pos_test:], neg_idx[n_neg_test:]])
    rng.shuffle(train_idx)
    rng.shuffle(test_idx)
    return train_idx, test_idx


def fit_logistic_l2(X: np.ndarray, y: np.ndarray, reg_c: float = 0.35):
    n, d = X.shape
    pos = max(1.0, float(np.sum(y == 1)))
    neg = max(1.0, float(np.sum(y == 0)))
    w_pos = n / (2.0 * pos)
    w_neg = n / (2.0 * neg)
    sw = np.where(y == 1, w_pos, w_neg).astype(np.float64)
    lam = 1.0 / reg_c

    def loss_and_grad(params):
        w = params[:-1]
        b = params[-1]
        z = X @ w + b
        p = sigmoid(z)
        eps = 1e-12
        loss = -np.sum(sw * (y * np.log(p + eps) + (1.0 - y) * np.log(1.0 - p + eps))) / n
        loss += 0.5 * (lam / n) * np.dot(w, w)
        diff = sw * (p - y) / n
        grad_w = X.T @ diff + (lam / n) * w
        grad_b = np.sum(diff)
        return loss, np.append(grad_w, grad_b)

    init = np.zeros(d + 1, dtype=np.float64)
    res = minimize(loss_and_grad, init, jac=True, method="L-BFGS-B", options={"maxiter": 160})
    return res.x[:-1].astype(np.float32), float(res.x[-1])


def train_task(
    task_id: str,
    dataset: str,
    label: str,
    description: str,
    fp_mat: np.ndarray,
    desc_mat: np.ndarray,
    y: np.ndarray,
    reg_c: float = 0.35,
):
    train_idx, test_idx = stratified_split(y, test_frac=0.2, seed=SEED)
    d_mean = desc_mat[train_idx].mean(axis=0)
    d_std = np.where(desc_mat[train_idx].std(axis=0) < 1e-6, 1.0, desc_mat[train_idx].std(axis=0))

    X_train = np.hstack([fp_mat[train_idx], (desc_mat[train_idx] - d_mean) / d_std]).astype(np.float64)
    X_test = np.hstack([fp_mat[test_idx], (desc_mat[test_idx] - d_mean) / d_std]).astype(np.float64)
    y_train = y[train_idx].astype(np.float64)
    y_test = y[test_idx].astype(np.float64)

    w, b = fit_logistic_l2(X_train, y_train, reg_c=reg_c)
    probs = sigmoid(X_test @ w + b)
    auc = roc_auc_score(y_test, probs)
    preds = (probs >= 0.5).astype(np.float64)
    tp = np.sum((preds == 1) & (y_test == 1))
    tn = np.sum((preds == 0) & (y_test == 0))
    fp_c = np.sum((preds == 1) & (y_test == 0))
    fn = np.sum((preds == 0) & (y_test == 1))
    sens = float(tp / max(1.0, tp + fn))
    spec = float(tn / max(1.0, tn + fp_c))
    bal_acc = 0.5 * (sens + spec)
    brier = float(np.mean((probs - y_test) ** 2))

    # Calibrate raw balanced probabilities via mean pos rate shift so output probabilities reflect dataset prevalence
    # We report balanced probability directly (clear 0.5 decision threshold) + exact honest metrics.
    print(
        f"  [{task_id}] n={len(y)} (train={len(y_train)}, test={len(y_test)}, pos={int(np.sum(y))}/{len(y)}) "
        f"| ROC-AUC={auc:.3f} | BalAcc={bal_acc:.3f} | Sens={sens:.3f} | Spec={spec:.3f} | Brier={brier:.3f}"
    )

    return {
        "id": task_id,
        "dataset": dataset,
        "label": label,
        "description": description,
        "n_total": int(len(y)),
        "n_train": int(len(y_train)),
        "n_test": int(len(y_test)),
        "n_positive": int(np.sum(y)),
        "pos_rate": round(float(np.mean(y)), 4),
        "metrics": {
            "roc_auc": round(auc, 3),
            "balanced_accuracy": round(bal_acc, 3),
            "sensitivity": round(sens, 3),
            "specificity": round(spec, 3),
            "brier": round(brier, 3),
        },
        "desc_mean": [round(float(x), 5) for x in d_mean],
        "desc_std": [round(float(x), 5) for x in d_std],
        "weights": [round(float(x), 4) for x in w],
        "bias": round(float(b), 5),
    }


def load_csv_rows(path: str):
    opener = gzip.open if path.endswith(".gz") else open
    with opener(path, "rt", encoding="utf-8", errors="replace") as f:
        return list(csv.DictReader(f))


def select_ad_refs(fps: np.ndarray, k: int = 96, seed: int = SEED) -> List[str]:
    rng = np.random.default_rng(seed)
    n = len(fps)
    if n <= k:
        chosen = list(range(n))
    else:
        chosen = [int(rng.integers(0, n))]
        # Deterministic farthest-first subset from a pool of 600 candidates for broad chemical space coverage
        pool = rng.choice(n, size=min(600, n), replace=False)
        pool_fps = fps[pool]
        pool_sums = pool_fps.sum(axis=1)
        min_dist = np.full(len(pool), 1.0, dtype=np.float32)
        for _ in range(k - 1):
            last_fp = fps[chosen[-1]]
            last_sum = float(last_fp.sum())
            inter = pool_fps @ last_fp
            union = pool_sums + last_sum - inter
            tan = np.where(union > 0, inter / union, 0.0)
            dist = 1.0 - tan
            min_dist = np.minimum(min_dist, dist)
            next_local = int(np.argmax(min_dist))
            chosen.append(int(pool[next_local]))
            min_dist[next_local] = -1.0
    return [fp_to_hex(fps[i]) for i in chosen]


def main():
    print("Loading & featurizing public datasets...")
    tox_rows = load_csv_rows(os.path.join(DATA_DIR, "tox21.csv.gz"))
    clin_rows = load_csv_rows(os.path.join(DATA_DIR, "clintox.csv.gz"))
    dili_rows = load_csv_rows(os.path.join(DATA_DIR, "DILI_Goldstandard_1111.csv"))

    def featurize_rows(rows, smi_col):
        valid_rows = []
        fps = []
        descs = []
        for r in rows:
            smi = (r.get(smi_col) or "").strip()
            if not smi:
                continue
            fp, desc = smiles_to_fp_and_desc(smi)
            valid_rows.append(r)
            fps.append(fp)
            descs.append(desc)
        return valid_rows, np.vstack(fps), np.vstack(descs)

    tox_v, tox_fps, tox_descs = featurize_rows(tox_rows, "smiles")
    clin_v, clin_fps, clin_descs = featurize_rows(clin_rows, "smiles")
    dili_v, dili_fps, dili_descs = featurize_rows(dili_rows, "smiles_r")

    print(f"Featurized: Tox21={len(tox_v)}, ClinTox={len(clin_v)}, DILIrank/DILIst={len(dili_v)}")

    models = []

    # Tox21 key regulatory endpoints
    tox_tasks = [
        ("tox21_nr_ahr", "NR-AhR", "Aryl Hydrocarbon Receptor (AhR)", "Xenobiotic metabolism & dioxin-like toxicity pathway."),
        ("tox21_nr_ar", "NR-AR", "Androgen Receptor (AR)", "Endocrine disruption — androgenic signaling interference."),
        ("tox21_nr_er", "NR-ER", "Estrogen Receptor (ER)", "Endocrine disruption — estrogenic signaling interference."),
        ("tox21_sr_are", "SR-ARE", "Oxidative Stress (ARE / Nrf2)", "Reactive oxygen species & electrophilic stress response."),
        ("tox21_sr_mmp", "SR-MMP", "Mitochondrial Toxicity (MMP)", "Mitochondrial membrane potential disruption / cell stress."),
        ("tox21_sr_p53", "SR-p53", "DNA Damage / p53 Pathway", "Genotoxic stress response triggering p53 activation."),
    ]
    print("\nTraining Tox21 QSAR models:")
    for tid, col, lbl, desc in tox_tasks:
        idxs = [i for i, r in enumerate(tox_v) if r.get(col) in ("0", "1", "0.0", "1.0")]
        y = np.array([int(float(tox_v[i][col])) for i in idxs], dtype=np.float64)
        models.append(train_task(tid, "Tox21", lbl, desc, tox_fps[idxs], tox_descs[idxs], y, reg_c=0.35))

    # ClinTox
    print("\nTraining ClinTox QSAR model:")
    c_idxs = [i for i, r in enumerate(clin_v) if r.get("CT_TOX") in ("0", "1")]
    c_y = np.array([int(clin_v[i]["CT_TOX"]) for i in c_idxs], dtype=np.float64)
    models.append(
        train_task(
            "clintox_ct_tox",
            "ClinTox",
            "Clinical Trial Toxicity (CT_TOX)",
            "Probability of clinical trial failure due to human toxicity.",
            clin_fps[c_idxs],
            clin_descs[c_idxs],
            c_y,
            reg_c=0.25,
        )
    )

    # DILIrank / DILIst Gold Standard
    print("\nTraining FDA DILIrank / DILIst QSAR model:")
    d_idxs = [i for i, r in enumerate(dili_v) if r.get("TOXICITY") in ("0", "1", "0.0", "1.0")]
    d_y = np.array([int(float(dili_v[i]["TOXICITY"])) for i in d_idxs], dtype=np.float64)
    models.append(
        train_task(
            "dilirank_dili",
            "DILIrank",
            "Drug-Induced Liver Injury (DILI)",
            "FDA DILIrank + DILIst gold-standard hepatotoxicity classification.",
            dili_fps[d_idxs],
            dili_descs[d_idxs],
            d_y,
            reg_c=0.20,
        )
    )

    # Build Applicability Domain representative fingerprint sets (per dataset)
    ad_refs: Dict[str, List[str]] = {
        "Tox21": select_ad_refs(tox_fps, k=96, seed=SEED),
        "ClinTox": select_ad_refs(clin_fps, k=96, seed=SEED),
        "DILIrank": select_ad_refs(dili_fps, k=96, seed=SEED),
    }

    bundle = {
        "version": "1.0.0",
        "algorithm": "L2-Regularized Logistic Regression (Class-Balanced)",
        "featurizer": f"FNV1a-{FP_BITS} SMILES Substructure/Token FP + {N_DESC} PhysChem Proxies",
        "fp_bits": FP_BITS,
        "n_desc": N_DESC,
        "ad_method": "Max Tanimoto Similarity vs. Diverse Training Reference Panel (n=96/dataset)",
        "ad_thresholds": {"in_domain": 0.45, "borderline": 0.28},
        "models": models,
        "ad_refs": ad_refs,
    }

    for out_path in (OUT_BACKEND, OUT_FRONTEND):
        os.makedirs(os.path.dirname(out_path), exist_ok=True)
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(bundle, f, separators=(",", ":"))
        kb = os.path.getsize(out_path) / 1024.0
        print(f"Saved: {out_path} ({kb:.1f} KB)")


if __name__ == "__main__":
    main()
