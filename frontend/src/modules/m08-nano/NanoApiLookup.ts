import type { Module2Molecule } from '../../types/experiment';
import type { NanoApiProfile, NanoRoute } from '../../types/module8';

/**
 * Estimate aqueous solubility (mg/mL) using the public-domain Delaney (2004) ESOL approximation
 * when measured wet-lab solubility is not yet provided.
 */
function estimateEsolMgMl(mw: number, logP: number, rotBonds = 4): number {
  const safeMw = Math.max(10, mw || 300);
  const logS = 0.16 - 0.63 * (logP || 0) - 0.0062 * safeMw + 0.066 * rotBonds;
  const molPerL = Math.pow(10, Math.max(-9, Math.min(2, logS)));
  const mgMl = molPerL * safeMw;
  return Number(Math.max(0.0001, Math.min(500, mgMl)).toFixed(4));
}

/** Auto-detect Active Barrier & Risk Triggers from physicochemical descriptors and route. */
export function inferBarrierTriggers(
  api: Pick<NanoApiProfile, 'mw' | 'logP' | 'solubilityMgMl' | 'doseMg' | 'meltingPointC' | 'tHalfHr' | 'permeabilityClass' | 'route'>,
  tpsa = 60,
  hbd = 2
): Partial<NanoApiProfile> {
  const doRatio = api.solubilityMgMl > 0 ? api.doseMg / (api.solubilityMgMl * 250) : 999;
  const highLip = api.logP >= 3.0;
  const poorPerm = api.permeabilityClass === 'LOW' || tpsa > 120 || hbd > 4;
  return {
    foodEffectHigh: highLip && doRatio > 1,
    effluxSubstrate: api.mw > 400 || (api.logP > 2.5 && tpsa > 70),
    firstPassHigh: api.route === 'ORAL' && api.logP >= 2.8 && api.tHalfHr <= 4,
    bbbOrTissueBarrier: api.route === 'OCULAR' || api.route === 'NASAL' || api.route === 'TOPICAL_TRANSDERMAL' || tpsa > 90,
    intracellularTarget: api.mw > 600 || poorPerm && api.route === 'IV_PARENTERAL',
    chemicalLabile: api.tHalfHr <= 3 || hbd >= 4,
    polymorphRisk: api.meltingPointC >= 165,
    sterileRequired: api.route === 'IV_PARENTERAL' || api.route === 'OCULAR',
    lowDosePotency: api.doseMg > 0 && api.doseMg <= 5,
    eprOrActiveTarget: api.route === 'IV_PARENTERAL',
  };
}

export interface ApiLookupResult {
  ok: boolean;
  source: string;
  patch?: Partial<NanoApiProfile>;
  message: string;
}

/**
 * Live fetch API physicochemical descriptors by Name or SMILES from PubChem PUG REST
 * (public, CORS-friendly, no API key required).
 */
export async function fetchApiFromPubChem(
  rawQuery: string,
  prev: NanoApiProfile,
  mode: 'name' | 'smiles'
): Promise<ApiLookupResult> {
  const query = rawQuery.trim();
  if (!query) {
    return { ok: false, source: 'PubChem', message: `Enter an API ${mode === 'smiles' ? 'SMILES string' : 'name'} first.` };
  }

  const endpoint =
    mode === 'smiles'
      ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(query)}/property/Title,CanonicalSMILES,IsomericSMILES,MolecularWeight,XLogP,TPSA,HBondDonorCount,HBondAcceptorCount,RotatableBondCount/JSON`
      : `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(query)}/property/Title,CanonicalSMILES,IsomericSMILES,MolecularWeight,XLogP,TPSA,HBondDonorCount,HBondAcceptorCount,RotatableBondCount/JSON`;

  try {
    const res = await fetch(endpoint);
    if (!res.ok) {
      return {
        ok: false,
        source: 'PubChem',
        message: `No exact PubChem match found for "${query}". Verify spelling/SMILES or enter properties manually.`,
      };
    }
    const data = await res.json();
    const p = data?.PropertyTable?.Properties?.[0];
    if (!p) {
      return { ok: false, source: 'PubChem', message: `PubChem returned empty properties for "${query}".` };
    }

    const mw = Number(p.MolecularWeight) || prev.mw;
    const logP = Number.isFinite(Number(p.XLogP)) ? Number(p.XLogP) : prev.logP;
    const tpsa = Number.isFinite(Number(p.TPSA)) ? Number(p.TPSA) : 60;
    const hbd = Number.isFinite(Number(p.HBondDonorCount)) ? Number(p.HBondDonorCount) : 2;
    const rotBonds = Number.isFinite(Number(p.RotatableBondCount)) ? Number(p.RotatableBondCount) : 4;
    const smiles = p.CanonicalSMILES || p.IsomericSMILES || (mode === 'smiles' ? query : prev.smiles);
    const name = p.Title || (mode === 'name' ? query : prev.name);
    const solubilityMgMl = estimateEsolMgMl(mw, logP, rotBonds);
    const permeabilityClass: 'HIGH' | 'LOW' = tpsa <= 120 && hbd <= 5 && mw <= 650 ? 'HIGH' : 'LOW';
    const meltingPointC = Math.round(Math.max(85, Math.min(310, 95 + mw * 0.16 + hbd * 18)));

    const basePatch: Partial<NanoApiProfile> = {
      name,
      smiles,
      mw: Number(mw.toFixed(2)),
      logP: Number(logP.toFixed(2)),
      solubilityMgMl,
      permeabilityClass,
      meltingPointC,
      sourceLabel: `PubChem Live (CID ${p.CID ?? '—'}) · ESOL est.`,
    };

    const triggers = inferBarrierTriggers(
      {
        mw: basePatch.mw!,
        logP: basePatch.logP!,
        solubilityMgMl,
        doseMg: prev.doseMg,
        meltingPointC,
        tHalfHr: prev.tHalfHr,
        permeabilityClass,
        route: prev.route,
      },
      tpsa,
      hbd
    );

    return {
      ok: true,
      source: 'PubChem',
      patch: { ...basePatch, ...triggers },
      message: `Auto-filled ${name} (CID ${p.CID ?? '—'}): MW ${mw.toFixed(1)} Da, logP ${logP.toFixed(2)}, TPSA ${tpsa.toFixed(1)} Å², est. sol. ${solubilityMgMl} mg/mL + auto-detected barriers.`,
    };
  } catch {
    return {
      ok: false,
      source: 'PubChem',
      message: `Could not reach PubChem right now. Check network or load a ligand from Modules 1 / 2 / 5.`,
    };
  }
}

/** Map a saved Module 2 ligand (L1, L2, etc.) directly into Module 8's NanoApiProfile. */
export function buildApiFromModule2Mol(mol: Module2Molecule, prev: NanoApiProfile): Partial<NanoApiProfile> {
  const mw = mol.props?.mw || prev.mw;
  const logP = Number.isFinite(mol.props?.clogp) ? mol.props.clogp : prev.logP;
  const tpsa = Number.isFinite(mol.props?.tpsa) ? mol.props.tpsa : 60;
  const hbd = Number.isFinite(mol.props?.hbd) ? mol.props.hbd : 2;
  const logS = mol.adme?.log_s;
  const solMgMl =
    Number.isFinite(logS) && mw > 0
      ? Number(Math.max(0.0001, Math.min(500, Math.pow(10, logS) * mw)).toFixed(4))
      : estimateEsolMgMl(mw, logP, mol.props?.rotatable_bonds ?? 4);
  const permeabilityClass: 'HIGH' | 'LOW' = mol.adme?.gi_absorption === 'High' ? 'HIGH' : 'LOW';
  const route: NanoRoute = prev.route;
  const meltingPointC = Math.round(Math.max(90, Math.min(300, 95 + mw * 0.16 + hbd * 18)));

  const base: Partial<NanoApiProfile> = {
    name: mol.identity?.common_name || mol.identity?.iupac_name || mol.mol_id,
    smiles: mol.identity?.canonical_smiles || prev.smiles,
    mw: Number(mw.toFixed(2)),
    logP: Number(logP.toFixed(2)),
    solubilityMgMl: solMgMl,
    permeabilityClass,
    meltingPointC,
    sourceLabel: `Loaded Ligand ${mol.mol_id} (Module 2)`,
  };

  return {
    ...base,
    ...inferBarrierTriggers(
      {
        mw: base.mw!,
        logP: base.logP!,
        solubilityMgMl: solMgMl,
        doseMg: prev.doseMg,
        meltingPointC,
        tHalfHr: prev.tHalfHr,
        permeabilityClass,
        route,
      },
      tpsa,
      hbd
    ),
    effluxSubstrate: mol.adme?.pgp_substrate === 'High Risk' || mol.adme?.pgp_substrate === 'Moderate Risk' || (mw > 400),
    firstPassHigh: (mol.adme?.cyp_flags?.length ?? 0) > 0 || (route === 'ORAL' && logP >= 2.8),
    bbbOrTissueBarrier: mol.adme?.bbb_permeability === 'Low / Unlikely' || route !== 'ORAL',
  };
}
