import type { MoleculeProps } from '../types/experiment';

interface RdkitMol {
  is_valid(): boolean;
  get_smiles(): string;
  get_inchi?(): string;
  get_svg(width?: number, height?: number): string;
  get_svg_with_highlights?(details: string): string;
  get_descriptors(): string;
  delete(): void;
}

interface RdkitModule {
  version(): string;
  get_mol(smiles: string): RdkitMol | null;
  get_inchikey_for_inchi?(inchi: string): string;
}

declare global {
  interface Window {
    initRDKitModule?: (opts?: { locateFile?: (file: string) => string }) => Promise<RdkitModule>;
    __19benchRdkit?: RdkitModule;
  }
}

export interface RdkitAnalysis {
  canonicalSmiles: string;
  inchi?: string;
  inchikey?: string;
  svg2d?: string;
  descriptors: Partial<MoleculeProps>;
  version: string;
}

const RDKIT_CDN_BASE = 'https://unpkg.com/@rdkit/rdkit/dist';
let loadPromise: Promise<RdkitModule | null> | null = null;

function injectScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-rdkit="1"]`) as HTMLScriptElement | null;
    if (existing) {
      if (window.initRDKitModule) return resolve();
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error('RDKit script failed to load')));
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.dataset.rdkit = '1';
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('RDKit CDN unreachable'));
    document.head.appendChild(s);
  });
}

export async function loadRdkit(): Promise<{ ready: boolean; version?: string }> {
  if (typeof window === 'undefined') return { ready: false };
  if (window.__19benchRdkit) {
    return { ready: true, version: window.__19benchRdkit.version() };
  }
  if (!loadPromise) {
    loadPromise = (async () => {
      try {
        await injectScript(`${RDKIT_CDN_BASE}/RDKit_minimal.js`);
        if (!window.initRDKitModule) return null;
        const mod = await window.initRDKitModule({
          locateFile: (file: string) => `${RDKIT_CDN_BASE}/${file}`,
        });
        window.__19benchRdkit = mod;
        return mod;
      } catch {
        return null;
      }
    })();
  }
  const mod = await loadPromise;
  return mod ? { ready: true, version: mod.version() } : { ready: false };
}

export function getRdkitSync(): RdkitModule | null {
  return typeof window !== 'undefined' ? window.__19benchRdkit || null : null;
}

/**
 * Generates exact RDKit canonical SMILES, textbook 2D SVG (dark-slate styled),
 * InChI/InChIKey, and exact RDKit descriptors.
 */
export function rdkitAnalyzeSmiles(rawSmiles: string): RdkitAnalysis | null {
  const rdkit = getRdkitSync();
  if (!rdkit || !rawSmiles.trim()) return null;

  let mol: RdkitMol | null = null;
  try {
    mol = rdkit.get_mol(rawSmiles.trim());
    if (!mol || !mol.is_valid()) {
      mol?.delete();
      return null;
    }

    const canonicalSmiles = mol.get_smiles();
    let inchi: string | undefined;
    let inchikey: string | undefined;
    try {
      inchi = mol.get_inchi?.() || undefined;
      if (inchi && rdkit.get_inchikey_for_inchi) {
        inchikey = rdkit.get_inchikey_for_inchi(inchi) || undefined;
      }
    } catch {
      // ignore if build omits InChI
    }

    // Parse exact RDKit descriptors JSON
    const descRaw = JSON.parse(mol.get_descriptors() || '{}') as Record<string, number>;
    const descriptors: Partial<MoleculeProps> = {
      mw: descRaw.amw !== undefined ? Number(descRaw.amw.toFixed(2)) : undefined,
      exact_mass: descRaw.exactmw !== undefined ? Number(descRaw.exactmw.toFixed(4)) : undefined,
      clogp: descRaw.CrippenClogP !== undefined ? Number(descRaw.CrippenClogP.toFixed(2)) : undefined,
      tpsa: descRaw.tpsa !== undefined ? Number(descRaw.tpsa.toFixed(1)) : undefined,
      hbd: descRaw.NumHBD !== undefined ? Math.round(descRaw.NumHBD) : undefined,
      hba: descRaw.NumHBA !== undefined ? Math.round(descRaw.NumHBA) : undefined,
      rotatable_bonds: descRaw.NumRotatableBonds !== undefined ? Math.round(descRaw.NumRotatableBonds) : undefined,
      fraction_csp3: descRaw.FractionCSP3 !== undefined ? Number(descRaw.FractionCSP3.toFixed(2)) : undefined,
      aromatic_rings: descRaw.NumAromaticRings !== undefined ? Math.round(descRaw.NumAromaticRings) : undefined,
      heavy_atoms: descRaw.NumHeavyAtoms !== undefined ? Math.round(descRaw.NumHeavyAtoms) : undefined,
      molar_refractivity: descRaw.CrippenMR !== undefined ? Number(descRaw.CrippenMR.toFixed(1)) : undefined,
    };

    // Render dark-slate textbook 2D SVG using RDKit highlights options
    let svg2d: string | undefined;
    try {
      const opts = JSON.stringify({
        width: 480,
        height: 250,
        backgroundColour: [0.043, 0.063, 0.086, 1.0], // #0b1016
        bondLineWidth: 1.6,
        padding: 0.08,
        symbolColour: [0.85, 0.9, 0.95, 1.0],
        legend: '',
      });
      svg2d = mol.get_svg_with_highlights ? mol.get_svg_with_highlights(opts) : mol.get_svg(480, 250);
    } catch {
      svg2d = mol.get_svg(480, 250);
    }

    return {
      canonicalSmiles,
      inchi,
      inchikey,
      svg2d,
      descriptors,
      version: rdkit.version(),
    };
  } catch {
    return null;
  } finally {
    try {
      mol?.delete();
    } catch {
      // ignore double free
    }
  }
}

const PUBCHEM_3D_CACHE_KEY = '19bench_pubchem3d_v1';

/**
 * Fetches a real MMFF94s energy-minimized 3D conformer SDF directly from
 * PubChem PUG-REST (CORS-enabled). Cached in localStorage for instant reuse.
 */
export async function fetchPubChem3dSdf(
  smiles: string,
  cid?: string
): Promise<{ sdf: string; source: 'PUBCHEM_MMFF94S' } | null> {
  const key = (cid && /^\d+$/.test(cid.trim())) ? `cid:${cid.trim()}` : `smi:${smiles.trim()}`;
  if (!smiles.trim() && !cid?.trim()) return null;

  try {
    const raw = localStorage.getItem(PUBCHEM_3D_CACHE_KEY);
    if (raw) {
      const map = JSON.parse(raw) as Record<string, { savedAt: number; sdf: string }>;
      const hit = map[key];
      if (hit && Date.now() - hit.savedAt < 24 * 60 * 60 * 1000 && hit.sdf.includes('V2000')) {
        return { sdf: hit.sdf, source: 'PUBCHEM_MMFF94S' };
      }
    }
  } catch {
    // ignore cache errors
  }

  const urls: string[] = [];
  if (cid && /^\d+$/.test(cid.trim())) {
    urls.push(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${encodeURIComponent(cid.trim())}/SDF?record_type=3d`);
  }
  if (smiles.trim()) {
    urls.push(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(smiles.trim())}/SDF?record_type=3d`);
  }

  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const sdf = await res.text();
      if (sdf && sdf.includes('V2000')) {
        try {
          const raw = localStorage.getItem(PUBCHEM_3D_CACHE_KEY);
          const map: Record<string, { savedAt: number; sdf: string }> = raw ? JSON.parse(raw) : {};
          map[key] = { savedAt: Date.now(), sdf };
          const keys = Object.keys(map);
          if (keys.length > 10) {
            keys.sort((a, b) => map[a].savedAt - map[b].savedAt);
            for (let i = 0; i < keys.length - 10; i++) delete map[keys[i]];
          }
          localStorage.setItem(PUBCHEM_3D_CACHE_KEY, JSON.stringify(map));
        } catch {
          // ignore storage quota
        }
        return { sdf, source: 'PUBCHEM_MMFF94S' };
      }
    } catch {
      // try next URL
    }
  }
  return null;
}
