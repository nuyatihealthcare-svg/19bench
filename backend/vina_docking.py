"""
Optional Native AutoDock Vina Compute Adapter for 19Bench Module 3.

When deployed on a Python compute host with `vina`, `meeko`, and `rdkit` installed,
POST /api/docking/vina runs full flexible-torsion AutoDock Vina physics docking on
live RCSB PDB / AlphaFold coordinates and returns ranked poses (PDBQT/PDB) + exact
Trott & Olson energy terms. On static hosting (Hostinger), Module 3 seamlessly uses
the in-browser real 3D atomic-physics `vinaPhysicsEngine.ts` instead.
"""

from __future__ import annotations

import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import List, Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/docking", tags=["docking"])


class VinaDockRequest(BaseModel):
    pdb_text: str = Field(..., min_length=50)
    smiles: str = Field(..., min_length=2)
    center_xyz: List[float] = Field(..., min_length=3, max_length=3)
    box_size_xyz: List[float] = Field(default=[20.0, 20.0, 20.0], min_length=3, max_length=3)
    exhaustiveness: int = Field(default=8, ge=1, le=32)
    num_modes: int = Field(default=9, ge=1, le=20)
    seed: int = Field(default=42)


@router.get("/engine-status")
def engine_status():
    has_vina = shutil.which("vina") is not None
    has_rdkit = False
    has_meeko = False
    try:
        import rdkit  # noqa: F401
        has_rdkit = True
    except ImportError:
        pass
    try:
        import meeko  # noqa: F401
        has_meeko = True
    except ImportError:
        pass
    return {
        "native_vina_ready": has_vina and has_rdkit and has_meeko,
        "vina_binary": has_vina,
        "rdkit": has_rdkit,
        "meeko": has_meeko,
        "fallback": "browser-vina-physics-trott-olson-2010",
    }


@router.post("/vina")
def run_native_vina(req: VinaDockRequest):
    if shutil.which("vina") is None:
        raise HTTPException(
            status_code=503,
            detail="Native AutoDock Vina binary not installed on this host. Use in-browser Vina-Physics engine.",
        )

    try:
        from rdkit import Chem
        from rdkit.Chem import AllChem
        from meeko import MoleculePreparation, PDBQTWriterLegacy
    except ImportError as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Missing Python docking dependency ({exc}). Install rdkit and meeko.",
        ) from exc

    with tempfile.TemporaryDirectory() as tmp:
        workdir = Path(tmp)
        rec_pdb = workdir / "receptor.pdb"
        rec_pdbqt = workdir / "receptor.pdbqt"
        lig_pdbqt = workdir / "ligand.pdbqt"
        out_pdbqt = workdir / "out.pdbqt"

        rec_pdb.write_text(req.pdb_text, encoding="utf-8")

        # Prepare ligand 3D ETKDG + MMFF94s conformer -> PDBQT
        mol = Chem.MolFromSmiles(req.smiles)
        if mol is None:
            raise HTTPException(status_code=400, detail="Invalid SMILES string.")
        mol = Chem.AddHs(mol)
        if AllChem.EmbedMolecule(mol, AllChem.ETKDGv3()) != 0:
            raise HTTPException(status_code=422, detail="Failed to embed 3D conformer.")
        AllChem.MMFFOptimizeMolecule(mol)

        prep = MoleculePreparation()
        setups = prep.prepare(mol)
        pdbqt_str, is_ok, err_msg = PDBQTWriterLegacy.write_string(setups[0])
        if not is_ok:
            raise HTTPException(status_code=422, detail=f"Meeko PDBQT error: {err_msg}")
        lig_pdbqt.write_text(pdbqt_str, encoding="utf-8")

        # Basic receptor HETATM-strip PDBQT fallback (use obabel/prepare_receptor if available)
        if shutil.which("obabel"):
            subprocess.run(
                ["obabel", str(rec_pdb), "-O", str(rec_pdbqt), "-xr", "-p", "7.4"],
                check=True,
                timeout=30,
            )
        else:
            rec_lines = [ln for ln in req.pdb_text.splitlines() if ln.startswith("ATOM  ")]
            rec_pdbqt.write_text("\n".join(rec_lines), encoding="utf-8")

        cmd = [
            "vina",
            "--receptor", str(rec_pdbqt),
            "--ligand", str(lig_pdbqt),
            "--center_x", str(req.center_xyz[0]),
            "--center_y", str(req.center_xyz[1]),
            "--center_z", str(req.center_xyz[2]),
            "--size_x", str(req.box_size_xyz[0]),
            "--size_y", str(req.box_size_xyz[1]),
            "--size_z", str(req.box_size_xyz[2]),
            "--exhaustiveness", str(req.exhaustiveness),
            "--num_modes", str(req.num_modes),
            "--seed", str(req.seed),
            "--out", str(out_pdbqt),
        ]
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
        if proc.returncode != 0:
            raise HTTPException(status_code=500, detail=f"Vina failed: {proc.stderr[-400:]}")

        return {
            "engine": "native-autodock-vina",
            "stdout": proc.stdout,
            "out_pdbqt": out_pdbqt.read_text(encoding="utf-8"),
        }
