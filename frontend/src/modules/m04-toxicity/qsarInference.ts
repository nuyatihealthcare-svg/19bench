/**
 * 19Bench Module 4 — Client/Edge ML-QSAR Inference Engine
 * Bit-for-bit identical FNV-1a 512-bit SMILES featurizer + L2 Logistic Regression
 * weights trained on real public Tox21 (7,831), ClinTox (1,484), and FDA DILIrank/DILIst (1,111).
 *
 * Works seamlessly both with static deployment on https://19bench.com
 * (fetching /models/m4_qsar_models.json) and matches FastAPI /api/m4/qsar/predict.
 */

export type AdStatus = 'IN_DOMAIN' | 'BORDERLINE' | 'OUT_OF_DOMAIN';

export interface QsarModelRecord {
  id: string;
  dataset: 'Tox21' | 'ClinTox' | 'DILIrank' | string;
  label: string;
  description: string;
  n_total: number;
  n_train: number;
  n_test: number;
  n_positive: number;
  pos_rate: number;
  metrics: {
    roc_auc: number;
    balanced_accuracy: number;
    sensitivity: number;
    specificity: number;
    brier: number;
  };
  desc_mean: number[];
  desc_std: number[];
  weights: number[];
  bias: number;
}

export interface QsarModelBundle {
  version: string;
  algorithm: string;
  featurizer: string;
  fp_bits: number;
  n_desc: number;
  ad_method: string;
  ad_thresholds: { in_domain: number; borderline: number };
  models: QsarModelRecord[];
  ad_refs: Record<string, string[]>;
}

export interface QsarPredictionRow {
  id: string;
  dataset: string;
  label: string;
  description: string;
  probability: number;
  probability_pct: number;
  level: 'LOW' | 'MODERATE' | 'HIGH';
  ad_max_tanimoto: number;
  ad_status: AdStatus;
  n_total: number;
  roc_auc: number;
  balanced_accuracy: number;
}

export interface QsarPredictionReport {
  smiles: string;
  version: string;
  algorithm: string;
  featurizer: string;
  ad_method: string;
  ad_by_dataset: Record<string, { max_tanimoto: number; status: AdStatus }>;
  predictions: QsarPredictionRow[];
}

const TOKEN_RE = /\[[^\]]+\]|Br|Cl|[A-Za-z]|[0-9]|[=#+\-()/@\\.]/g;

let cachedBundle: QsarModelBundle | null = null;
let cachedRefBits: Record<string, Uint8Array[]> | null = null;
let loadingPromise: Promise<QsarModelBundle | null> | null = null;

export function fnv1a32(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export function smilesToFpAndDesc(smiles: string, fpBits = 512): { fp: Uint8Array; desc: number[] } {
  const s = (smiles || '').trim();
  const fp = new Uint8Array(fpBits);
  const tokens: string[] = s ? s.match(TOKEN_RE) || [] : [];

  if (s) {
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      fp[fnv1a32('T1:' + t) % fpBits] = 1;
      if (i + 1 < tokens.length) {
        fp[fnv1a32('T2:' + t + '_' + tokens[i + 1]) % fpBits] = 1;
      }
      if (i + 2 < tokens.length) {
        fp[fnv1a32('T3:' + t + '_' + tokens[i + 1] + '_' + tokens[i + 2]) % fpBits] = 1;
      }
      if (i + 2 < tokens.length && (tokens[i + 1] === '(' || tokens[i + 1] === ')')) {
        fp[fnv1a32('TS:' + t + '_' + tokens[i + 2]) % fpBits] = 1;
      }
    }
    const n = s.length;
    for (const k of [3, 4]) {
      for (let i = 0; i <= n - k; i++) {
        fp[fnv1a32(`C${k}:` + s.slice(i, i + k)) % fpBits] = 1;
      }
    }
  }

  let heavy = 0;
  let arom = 0;
  let hetero = 0;
  let halogens = 0;
  for (const t of tokens) {
    const ch0 = t[0];
    if ((ch0 >= 'A' && ch0 <= 'Z') || (ch0 >= 'a' && ch0 <= 'z') || ch0 === '[') heavy++;
    if (t === 'c' || t === 'n' || t === 'o' || t === 's') arom++;
    if (t === 'N' || t === 'O' || t === 'S' || t === 'P' || t === 'n' || t === 'o' || t === 's') hetero++;
    if (t === 'F' || t === 'Cl' || t === 'Br' || t === 'I') halogens++;
  }
  const countSub = (sub: string) => (sub ? s.split(sub).length - 1 : 0);
  const carbonyl = countSub('(=O)');
  let digitCount = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 48 && c <= 57) digitCount++;
  }
  const rings = digitCount / 2;
  const branches = countSub('(');
  const charges = countSub('+') + countSub('-');
  const reactive = countSub('N(=O)=O') + countSub('[N+](=O)[O-]') + countSub('S(=O)(=O)');

  const denom = Math.max(1, heavy);
  const desc = [
    Math.min(5, Math.log1p(s.length) / 1.5),
    Math.min(5, Math.log1p(heavy) / 1.5),
    arom / denom,
    hetero / denom,
    Math.min(4, halogens / 2),
    Math.min(4, carbonyl / 2),
    Math.min(4, rings / 3),
    Math.min(4, branches / 5),
    Math.min(3, charges / 2),
    Math.min(3, reactive),
  ];
  return { fp, desc };
}

function hexToBits(hex: string, fpBits: number): Uint8Array {
  const out = new Uint8Array(fpBits);
  let idx = 0;
  for (let i = 0; i < hex.length && idx < fpBits; i += 2) {
    const byte = parseInt(hex.slice(i, i + 2), 16);
    for (let b = 7; b >= 0 && idx < fpBits; b--) {
      out[idx++] = (byte >> b) & 1;
    }
  }
  return out;
}

function sigmoid(z: number): number {
  const cz = Math.max(-30, Math.min(30, z));
  return 1 / (1 + Math.exp(-cz));
}

function maxTanimoto(fp: Uint8Array, refs: Uint8Array[]): number {
  let fpSum = 0;
  for (let i = 0; i < fp.length; i++) fpSum += fp[i];
  if (fpSum === 0 || refs.length === 0) return 0;

  let best = 0;
  for (let r = 0; r < refs.length; r++) {
    const ref = refs[r];
    let inter = 0;
    let refSum = 0;
    for (let i = 0; i < fp.length; i++) {
      const a = fp[i];
      const b = ref[i];
      refSum += b;
      if (a & b) inter++;
    }
    const union = fpSum + refSum - inter;
    const tan = union > 0 ? inter / union : 0;
    if (tan > best) best = tan;
  }
  return best;
}

export async function loadQsarBundle(): Promise<QsarModelBundle | null> {
  if (cachedBundle) return cachedBundle;
  if (loadingPromise) return loadingPromise;
  loadingPromise = fetch('/models/m4_qsar_models.json')
    .then((r) => (r.ok ? (r.json() as Promise<QsarModelBundle>) : null))
    .then((bundle) => {
      if (bundle) {
        cachedBundle = bundle;
        cachedRefBits = {};
        for (const [ds, hexList] of Object.entries(bundle.ad_refs || {})) {
          cachedRefBits[ds] = hexList.map((h) => hexToBits(h, bundle.fp_bits));
        }
      }
      return bundle;
    })
    .catch(() => null);
  return loadingPromise;
}

export function predictQsarSync(smiles: string, bundle: QsarModelBundle): QsarPredictionReport {
  const s = (smiles || '').trim();
  if (!s) {
    return {
      smiles: '',
      version: bundle.version,
      algorithm: bundle.algorithm,
      featurizer: bundle.featurizer,
      ad_method: bundle.ad_method,
      ad_by_dataset: {},
      predictions: [],
    };
  }

  const { fp, desc } = smilesToFpAndDesc(s, bundle.fp_bits);
  const refsMap = cachedRefBits || {};
  const adByDs: Record<string, { max_tanimoto: number; status: AdStatus }> = {};
  const thIn = bundle.ad_thresholds.in_domain;
  const thBd = bundle.ad_thresholds.borderline;

  for (const ds of Object.keys(bundle.ad_refs || {})) {
    const refs = refsMap[ds] || bundle.ad_refs[ds].map((h) => hexToBits(h, bundle.fp_bits));
    const mt = maxTanimoto(fp, refs);
    const status: AdStatus = mt >= thIn ? 'IN_DOMAIN' : mt >= thBd ? 'BORDERLINE' : 'OUT_OF_DOMAIN';
    adByDs[ds] = { max_tanimoto: Math.round(mt * 1000) / 1000, status };
  }

  const predictions: QsarPredictionRow[] = bundle.models.map((m) => {
    let z = m.bias;
    for (let i = 0; i < bundle.fp_bits; i++) {
      if (fp[i]) z += m.weights[i];
    }
    for (let j = 0; j < bundle.n_desc; j++) {
      const scaled = (desc[j] - m.desc_mean[j]) / m.desc_std[j];
      z += m.weights[bundle.fp_bits + j] * scaled;
    }
    const prob = sigmoid(z);
    const ad = adByDs[m.dataset] || { max_tanimoto: 0, status: 'OUT_OF_DOMAIN' as AdStatus };
    const level = prob >= 0.65 ? 'HIGH' : prob >= 0.4 ? 'MODERATE' : 'LOW';
    return {
      id: m.id,
      dataset: m.dataset,
      label: m.label,
      description: m.description,
      probability: Math.round(prob * 10000) / 10000,
      probability_pct: Math.round(prob * 1000) / 10,
      level,
      ad_max_tanimoto: ad.max_tanimoto,
      ad_status: ad.status,
      n_total: m.n_total,
      roc_auc: m.metrics.roc_auc,
      balanced_accuracy: m.metrics.balanced_accuracy,
    };
  });

  return {
    smiles: s,
    version: bundle.version,
    algorithm: bundle.algorithm,
    featurizer: bundle.featurizer,
    ad_method: bundle.ad_method,
    ad_by_dataset: adByDs,
    predictions,
  };
}
