declare global {
  interface Window {
    $3Dmol?: {
      createViewer: (el: HTMLElement, config?: Record<string, unknown>) => any;
    };
  }
}

const THREEDMOL_CDN = 'https://cdn.jsdelivr.net/npm/3dmol@2.4.2/build/3Dmol-min.js';
let loadPromise: Promise<boolean> | null = null;
const pdbMemoryCache = new Map<string, string>();

export function load3Dmol(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.$3Dmol) return Promise.resolve(true);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[data-3dmol="1"]') as HTMLScriptElement | null;
    if (existing) {
      if (window.$3Dmol) return resolve(true);
      existing.addEventListener('load', () => resolve(Boolean(window.$3Dmol)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const s = document.createElement('script');
    s.src = THREEDMOL_CDN;
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.dataset['3dmol'] = '1';
    s.onload = () => resolve(Boolean(window.$3Dmol));
    s.onerror = () => resolve(false);
    document.head.appendChild(s);
  });

  return loadPromise;
}

/**
 * Fetches real 3D protein coordinates (.pdb) from RCSB PDB or AlphaFold DB API.
 * Results are cached in memory for instant switching between receptors.
 */
export async function fetchReceptorPdb(
  pdbOrAfId: string,
  uniprotId: string,
  structureSource: string
): Promise<{ pdb: string; label: string } | null> {
  const cleanId = (pdbOrAfId || '').trim().toUpperCase();
  const cacheKey = `${structureSource}:${cleanId}:${uniprotId}`;
  const hit = pdbMemoryCache.get(cacheKey);
  if (hit) return { pdb: hit, label: cleanId };

  // 1) Experimental PDB (4-character RCSB ID)
  if (/^[0-9][A-Z0-9]{3}$/.test(cleanId)) {
    try {
      const res = await fetch(`https://files.rcsb.org/download/${cleanId}.pdb`);
      if (res.ok) {
        const text = await res.text();
        if (text && text.includes('ATOM')) {
          pdbMemoryCache.set(cacheKey, text);
          return { pdb: text, label: `RCSB PDB ${cleanId}` };
        }
      }
    } catch {
      // fall through
    }
  }

  // 2) AlphaFold DB via live prediction metadata API (always gets latest version URL)
  if (uniprotId && uniprotId !== 'PENDING') {
    try {
      const metaRes = await fetch(`https://alphafold.ebi.ac.uk/api/prediction/${encodeURIComponent(uniprotId.trim())}`);
      if (metaRes.ok) {
        const arr = await metaRes.json();
        const pdbUrl = Array.isArray(arr) && arr[0]?.pdbUrl ? String(arr[0].pdbUrl) : null;
        if (pdbUrl) {
          const pdbRes = await fetch(pdbUrl);
          if (pdbRes.ok) {
            const text = await pdbRes.text();
            if (text && text.includes('ATOM')) {
              pdbMemoryCache.set(cacheKey, text);
              return { pdb: text, label: `AlphaFold ${uniprotId}` };
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }

  return null;
}
