import React, { useEffect, useRef, useState } from 'react';
import { HelpCircle } from 'lucide-react';

const STORAGE_KEY = '19bench_hover_tips_enabled';

/**
 * Smart domain glossary providing short, plain-language explanations for controls,
 * tabs, badges, and sections across all 19 19Bench modules.
 */
const GLOSSARY: Array<{ match: RegExp; title: string; desc: string }> = [
  // Shared Workbench & Navigation
  { match: /\bmanuals hub\b/i, title: 'Manuals Hub', desc: 'Open or create Lab Manuals and switch between saved Experiment IDs.' },
  { match: /\bload sample\b/i, title: 'Load Sample Data', desc: 'Populate the current experiment with pre-built Curcumin SLN benchmark data for testing.' },
  { match: /\bresult pdf\b/i, title: 'Academic Result PDF', desc: 'Generate a printable thesis-ready report with embedded charts, structures, and module summaries.' },
  { match: /\bword\b/i, title: 'Export Word (.DOC)', desc: 'Download an editable Microsoft Word-compatible report synced to this Experiment ID.' },
  { match: /\bjson\b/i, title: 'Export Ledger JSON', desc: 'Download the complete raw provenance ledger for backup, auditing, or external scripts.' },
  { match: /\bpasses\b/i, title: 'Passes & Tiers', desc: 'View available 19Bench plans, compute quotas, and lab access tiers.' },
  { match: /\block\b/i, title: 'Lock for Downstream', desc: 'Freeze this winning candidate/run as the official input handed forward to the next modules and PDF.' },
  { match: /\bnew run\b|\+ new\b/i, title: 'Create New Run', desc: 'Start a fresh versioned record without overwriting previous results.' },
  { match: /\bclone\b/i, title: 'Clone & Edit', desc: 'Duplicate the active run/entity to test a variation while preserving version history.' },

  // Module 1 — Scope & Literature
  { match: /validate scope/i, title: 'Validate Scope & Novelty', desc: 'Queries PubMed, OpenAlex & Crossref live to score novelty, feasibility, and literature gaps.' },
  { match: /novelty/i, title: 'Novelty Index', desc: 'Deterministic 0–100 score estimating how crowded vs. open your research claim is in literature.' },
  { match: /feasibility/i, title: 'Feasibility Index', desc: 'Deterministic 0–100 estimate of assay readiness, excipient precedent, and scale-up risk.' },
  { match: /loop web|web map/i, title: 'Evidence Loop Web Map', desc: 'Interactive graph showing confirmed (present) vs. missing (gap) links between indication, API, and carrier.' },
  { match: /prisma/i, title: 'PRISMA Screening Summary', desc: 'Tracks included/excluded papers and stance tags (Supports, Gap, Contradicts) for synopsis defense.' },
  { match: /scholar/i, title: 'Verify on Google Scholar', desc: 'Opens a pre-built exact Boolean query on Google Scholar to manually verify prior art.' },
  { match: /patents/i, title: 'Verify on Google Patents', desc: 'Check existing patent families for your formulation or compound concept.' },
  { match: /clinicaltrials/i, title: 'ClinicalTrials.gov Check', desc: 'Search registered clinical studies matching this target, indication, or drug.' },

  // Module 2 — Molecular & Excipient Intelligence
  { match: /resolve/i, title: 'Resolve Compound', desc: 'Fetches canonical SMILES, InChIKey, MW, and 2D/3D structure from PubChem / RDKit.' },
  { match: /chemistry & props/i, title: 'Chemistry & Physicochemical Props', desc: 'Displays MW, cLogP, TPSA, HBD/HBA, Lipinski/Veber drug-likeness, and formulation cues.' },
  { match: /adme/i, title: 'ADME Triage', desc: 'Estimated GI absorption, BBB permeability, P-gp substrate, CYP inhibition, and aqueous solubility class.' },
  { match: /retrosynthesis|synthesis/i, title: 'Synthesis & Mfg Route', desc: 'Shows synthetic accessibility (SA) score and predicted retrosynthetic chemistry steps.' },
  { match: /smiles/i, title: 'SMILES Structure', desc: 'Standard text notation representing exact atoms, bonds, rings, and stereochemistry.' },
  { match: /salt|co-?former/i, title: 'Salt / Co-Former Builder', desc: 'Append counterions (HCl, Na+, Mesylate, Citrate, etc.) to fork and compare salt forms.' },

  // Module 3 — Docking & 3D Human Atlas
  { match: /1\. pick target/i, title: 'Step 1: Pick Target', desc: 'Choose an organ/cell from the 3D Human Atlas or search UniProt / RCSB PDB / AlphaFold.' },
  { match: /2\. prep ligand/i, title: 'Step 2: Prep Ligand', desc: 'Select your L-k ligand, set protonation pH, salt handling policy, and output format (PDBQT/SDF).' },
  { match: /3\. dock in 3d/i, title: 'Step 3: Dock in 3D', desc: 'Open the real 3Dmol.js protein ribbon and run Flex-Torsion AutoDock Vina physics scoring.' },
  { match: /4\. review & lock/i, title: 'Step 4: Review & Lock', desc: 'Compare cross-receptor selectivity margins (ΔΔG), inspect mechanisms, and lock the run.' },
  { match: /human 3d atlas/i, title: 'Human 3D Atlas', desc: 'Interactive BodyParts3D / HuBMAP 147-mesh anatomical model linked directly to real receptor PDBs.' },
  { match: /real 3dmol|ribbon/i, title: 'Real 3Dmol.js Ribbon', desc: 'WebGL viewer displaying live RCSB PDB / AlphaFold protein ribbons and docked ligand poses.' },
  { match: /animated sim/i, title: 'Animated Binding Sim', desc: 'Shows step-by-step approach, pocket entry, conformer lock, and contact pulses with video export.' },
  { match: /run vina physics/i, title: 'Run Vina Physics', desc: 'Runs Trott & Olson (2010) 3D atomic scoring directly on real PDB + PubChem 3D SDF coordinates.' },
  { match: /flex bonds/i, title: 'Flexible Torsion Sampling', desc: 'Rotates acyclic single bonds dynamically during docking (clash-checked) vs. rigid-body scoring.' },
  { match: /fetch targets/i, title: 'Fetch Live Targets', desc: 'Queries UniProt, RCSB PDB & AlphaFold DB for proteins matching your organism, disease, or gene.' },
  { match: /sync m2/i, title: 'Sync Module 2 Ligands', desc: 'Imports all saved L-k molecules and salts from Module 2 into this docking run.' },
  { match: /taxon matrix/i, title: 'Cross-Receptor Taxon Matrix', desc: 'Compares ΔG affinity, Est. Ki, LE, and convergence across Human, Animal, Plant, and Microbe targets.' },
  { match: /pose & contacts/i, title: 'Pose & Contact Diff', desc: 'Lists shared vs. lost hydrogen bonds, hydrophobic contacts, and salt bridges between poses.' },
  { match: /mechanism/i, title: 'Mechanism Hypothesis', desc: 'Plain-language summary of likely pathway modulation plus recommended wet-lab validation assays.' },
  { match: /vina & log/i, title: 'Vina Config & Log Parser', desc: 'Generate native AutoDock Vina config files or paste real Vina output logs to verify scores.' },
  { match: /queue & runs/i, title: 'Queue & Run History', desc: 'Inspect batch status, seeds, versioned runs, and saved camera keyframes.' },
  { match: /umap atlas/i, title: 'UMAP Cluster Atlas', desc: '2D cluster map of the 18 tissues and 8 blood/immune cell types — click any cluster to focus.' },
  { match: /pathways/i, title: 'Pathway Enrichment Plot', desc: 'Shows tissue pathway enrichment (−log10 p-value) to prioritize biologically relevant organs.' },
  { match: /receptors/i, title: 'Extracted Target Receptors', desc: 'Real UniProt / PDB / AlphaFold targets expressed in the selected organ or immune cell.' },
  { match: /peel/i, title: 'Peel / X-Ray Slider', desc: 'Smoothly fades outer skin, muscle, and bone layers to reveal deep internal organs.' },
  { match: /slice/i, title: 'Coronal Cutaway Slice', desc: 'Slices a real 3D clipping plane through the human body to inspect interior cavities.' },
  { match: /focus/i, title: 'Focus Camera', desc: 'Smoothly flies the 3D camera directly onto the selected organ or bound ligand.' },
  { match: /expand/i, title: 'Full-Screen Theater Mode', desc: 'Expands the 3D Human Atlas to fill the entire viewport (press Esc to exit).' },
  { match: /72 bpm/i, title: 'Live Physiology Animation', desc: 'Toggles animated cardiac heartbeat, breathing lung shimmer, and vascular flow.' },
  { match: /\.glb/i, title: 'Upload Custom .GLB Rig', desc: 'Load your own Blender, Z-Anatomy, or BodyParts3D .glb 3D model into the PBR viewer.' },

  // Module 4 — Virtual Toxicity, Formulation & Nanotoxicology
  { match: /1\. api source/i, title: 'Step 1: API Source', desc: 'Import a locked ligand from Module 2, search PubChem by name, or paste a canonical SMILES string.' },
  { match: /2\. nano approach/i, title: 'Step 2: Nano Approach', desc: 'Convert a problematic API into a nanocarrier first (SLN, NLC, Liposome, PLGA, etc.) and tune size, zeta & PDI.' },
  { match: /3\. excipients/i, title: 'Step 3: Excipients', desc: 'Add GRAS/FDA-IID or custom ingredients with free concentration sliders and check individual Solo risk.' },
  { match: /4\. dose & regimen/i, title: 'Step 4: Dose & Regimen', desc: 'Finalize daily API dose (mg), dosing frequency, exposure duration, and body weight safety margin.' },
  { match: /5\. route/i, title: 'Step 5: Route of Administration', desc: 'Choose from 14 market routes and compare route-specific embolism, CARPA, corneal, or alveolar safety.' },
  { match: /6\. summary & pdf/i, title: 'Step 6: Summary & Result PDF', desc: 'Review the Bare API → Nano → Final Formulation progression, lock to ledger, and export PDF/CSV/JSON.' },
  { match: /zeta/i, title: 'Zeta Potential (mV)', desc: 'Surface charge of nanocarriers. Strongly cationic (> +30 mV) increases hemolysis & CARPA risk IV.' },
  { match: /ghs class/i, title: 'GHS Acute Oral Class (I–VI)', desc: 'Estimated hazard class from LD₅₀ band: I (≤5 mg/kg, most toxic) to VI (>5000 mg/kg, non-toxic).' },
  { match: /aop network/i, title: 'AOP Causal Network', desc: 'Visual Adverse Outcome Pathway linking API/excipients/nano triggers to MIEs and target organs.' },
  { match: /\bsolo\b/i, title: 'Solo Ingredient Audit', desc: 'Isolates one ingredient (API or excipient) to inspect its standalone risk score, alerts & required assays.' },
  { match: /wet-lab plan/i, title: 'OECD / ISO 10993 Plan', desc: 'Auto-generated validation checklist mapping flagged risks to exact regulatory lab assays.' },
  { match: /toxicity/i, title: 'Virtual Toxicity', desc: 'Screens hepatotoxicity, cardiotoxicity (hERG), mutagenicity, formulation excipients & nanotoxicology.' },
  { match: /solubility/i, title: 'Solubility Screening', desc: 'Tracks saturation solubility across aqueous, buffer, lipid, and surfactant media.' },
  // Module 5 — Solubility, BCS & Units Workbench
  { match: /intrinsic s₀|gse/i, title: 'Yalkowsky GSE (Intrinsic S₀)', desc: 'General Solubility Equation: log₁₀ S (mol/L) = 0.5 − 0.01·(Tm − 25) − cLogP. Estimates baseline water solubility at 25 °C.' },
  { match: /henderson|pka|ionization/i, title: 'Henderson–Hasselbalch pH Curve', desc: 'Models how weak acids, weak bases, and ampholytes gain solubility across GI pH 1.2 (SGF) to pH 6.8 (SIF) and pH 7.4 (blood).' },
  { match: /bcs|dose number|\bdo\b/i, title: 'BCS Dose Number (Do)', desc: 'Do = (Dose / 250 mL) ÷ Solubility. Do ≤ 1 means HIGH solubility (Class I/III); Do > 1 means LOW solubility (Class II/IV).' },
  { match: /sink/i, title: 'Sink Condition Check', desc: 'FDA/USP rule requiring medium volume Vs ≥ 3 × (Dose / Cs), i.e., ≤ 33.3% saturation so dissolution is not solubility-limited.' },
  { match: /porosity/i, title: 'Powder Porosity (%)', desc: 'Higher porosity speeds wetting and contact-time equilibration; exact solid packing still requires wet-lab confirmation.' },
  { match: /Δh|enthalpy/i, title: 'Enthalpy of Solution (ΔH)', desc: 'Used in the van ’t Hoff equation to scale solubility with temperature (°C). Typical organic drugs are ~15–30 kJ/mol.' },
  { match: /ostwald|nano.*boost/i, title: 'Ostwald–Freundlich Nano Boost', desc: 'Estimated apparent solubility lift for nanocarriers due to high surface curvature at small particle sizes (15–300 nm).' },
  { match: /parse protocol/i, title: 'Wet-Lab Protocol Auto-Parser', desc: 'Extracts method, pH, temperature (°C), contact time (h), RPM, dilution factor (DF), λmax (nm), and filter size (µm) from plain text.' },
  { match: /molar ε/i, title: 'Molar Absorptivity (ε)', desc: 'Beer–Lambert mode: C (mol/L) = (A − A_blank) ÷ (ε · b), then mg/mL = C × MW.' },
  { match: /a\(1%,1cm\)/i, title: 'Specific Absorptivity A(1%, 1cm)', desc: 'Pharmacopeial mode: C (% w/v) = (A − A_blank) ÷ (A1% · b), then mg/mL = C × 10.' },
  { match: /curve \(r²\)/i, title: 'OLS Calibration Curve (R²)', desc: 'Fits A = mC + c from your standards, checks ICH Q2(R1) R² ≥ 0.995, and computes LOD & LOQ.' },
  { match: /\bdf\b|dilution/i, title: 'Dilution Factor (DF)', desc: 'Multiplies measured supernatant concentration back to true saturated solubility (C_sat = C_measured × DF). Watch for Abs > 1.2!' },
  { match: /usp term|usp class/i, title: 'USP Solubility Classification', desc: 'Maps mg/mL to pharmacopeial terms: Very soluble (≥1000) down to Practically insoluble (<0.1 mg/mL).' },
  { match: /cross-verify reported/i, title: 'Live Solubility Literature Check', desc: 'Queries Europe PMC live for reported aqueous/buffer solubility values and extracts mg/mL or µg/mL mentions.' },
  { match: /lock & sync m5/i, title: 'Lock & Sync to Ledger (m5)', desc: 'Saves Module 5 simulation + wet-lab results to ledger.module5_assessment and syncs rows into m5.entries for Modules 6–14.' },
  { match: /compatibility/i, title: 'Compatibility Matrix', desc: 'Logs drug–excipient physical stability, assay retention, and stress-condition status.' },
  { match: /doe|anova/i, title: 'DOE & ANOVA Analyzer', desc: 'Computes F-values, p-values, Lack-of-Fit, and optimal formulation settings deterministically.' },
  { match: /batch|ee%|dl%/i, title: 'Nano Batch Calculator', desc: 'Calculates mass balance, entrapment efficiency (EE%), drug loading (DL%), and scale-up overage.' },
  { match: /calibration|r²|lod|loq/i, title: 'Calibration & Linearity', desc: 'OLS regression (slope, intercept, R², LOD, LOQ) checked against the ICH Q2(R1) ≥ 0.995 gate.' },
  { match: /ftir/i, title: 'FTIR Peak Identification', desc: 'Detects transmittance minima and maps candidate functional-group wavenumbers (cm⁻¹).' },
  { match: /dsc/i, title: 'DSC Thermogram', desc: 'Tracks endothermic/exothermic melting peaks and amorphous transition cues.' },
  { match: /particle|pdi|d50|span/i, title: 'Particle Size & PDI', desc: 'Calculates mean size, D10/D50/D90, Span, and polydispersity index (PDI).' },
  { match: /dissolution|f2|higuchi|peppas/i, title: 'Dissolution & Kinetics', desc: 'Fits Zero/First-Order, Higuchi, and Korsmeyer-Peppas models and computes similarity factor f₂.' },
  { match: /origin|chart/i, title: 'Publication Charts', desc: 'Build clean vector SVG figures formatted for journals, theses, and posters.' },
  { match: /binding site/i, title: 'Binding-Site Grid Box', desc: 'Adjust the XYZ center and Å dimensions of the molecular docking search box.' },
  { match: /ligand/i, title: 'Ligand Selection & Prep', desc: 'Choose your active molecule, add external SMILES/CID, and configure pH & salt handling.' },
  { match: /targets/i, title: 'Target Panel & Discovery', desc: 'Search UniProt/PDB/AlphaFold and manage active multi-taxon receptor targets.' },
];

function lookupHelp(el: HTMLElement): { title: string; desc: string } | null {
  const custom = el.getAttribute('data-help');
  if (custom && custom.trim()) {
    const title = (el.getAttribute('data-help-title') || el.textContent || 'Quick Tip').trim().slice(0, 48);
    return { title, desc: custom.trim() };
  }

  const nativeTitle = el.getAttribute('data-orig-title') || el.getAttribute('title');
  if (nativeTitle && nativeTitle.trim().length > 6) {
    const rawText = (el.textContent || el.getAttribute('aria-label') || 'Control').trim().replace(/\s+/g, ' ');
    return { title: rawText.slice(0, 42) || 'Info', desc: nativeTitle.trim() };
  }

  const text = (el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ');
  if (!text || text.length > 56) return null;

  for (const item of GLOSSARY) {
    if (item.match.test(text)) return { title: item.title, desc: item.desc };
  }
  return null;
}

export const SmartHoverGuide: React.FC = () => {
  const [enabled, setEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [tip, setTip] = useState<{ title: string; desc: string; x: number; y: number } | null>(null);

  const timerRef = useRef<number | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);

  const toggleEnabled = () => {
    setEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      if (!next) setTip(null);
      return next;
    });
  };

  useEffect(() => {
    if (!enabled) {
      setTip(null);
      return;
    }

    const clearTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };

    const restoreTitle = (el: HTMLElement | null) => {
      if (!el) return;
      const orig = el.getAttribute('data-orig-title');
      if (orig !== null) {
        el.setAttribute('title', orig);
        el.removeAttribute('data-orig-title');
      }
    };

    const hide = () => {
      clearTimer();
      restoreTitle(activeElRef.current);
      activeElRef.current = null;
      setTip(null);
    };

    const onPointerOver = (e: PointerEvent) => {
      const raw = e.target as HTMLElement | null;
      if (!raw || !raw.closest) return;
      // Scope cleanly to interactive elements inside the 19Bench module workbench
      if (!raw.closest('.bench-module-surface') && !raw.closest('[role="dialog"]') && !raw.closest('.fixed')) {
        hide();
        return;
      }

      const target = raw.closest('button, a, select, input, [data-help], [title]') as HTMLElement | null;
      if (!target || target === activeElRef.current) return;
      if (target.dataset.hoverIgnore === '1') return;

      hide();
      const info = lookupHelp(target);
      if (!info) return;

      // Suppress native browser title tooltip while showing our sleek box
      const tAttr = target.getAttribute('title');
      if (tAttr) {
        target.setAttribute('data-orig-title', tAttr);
        target.removeAttribute('title');
      }
      activeElRef.current = target;

      const rect = target.getBoundingClientRect();
      timerRef.current = window.setTimeout(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const boxW = 248;
        const boxH = 74;
        let x = rect.left + rect.width / 2 - boxW / 2;
        x = Math.max(10, Math.min(vw - boxW - 10, x));
        let y = rect.bottom + 8;
        if (y + boxH > vh - 10) {
          y = Math.max(10, rect.top - boxH - 8);
        }
        setTip({ title: info.title, desc: info.desc, x, y });
      }, 220);
    };

    const onPointerOut = (e: PointerEvent) => {
      const el = activeElRef.current;
      if (!el) return;
      const related = e.relatedTarget as Node | null;
      if (related && el.contains(related)) return;
      hide();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') hide();
    };

    document.addEventListener('pointerover', onPointerOver, true);
    document.addEventListener('pointerout', onPointerOut, true);
    document.addEventListener('pointerdown', hide, true);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      hide();
      document.removeEventListener('pointerover', onPointerOver, true);
      document.removeEventListener('pointerout', onPointerOut, true);
      document.removeEventListener('pointerdown', hide, true);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [enabled]);

  return (
    <>
      {/* Discreet Global Hover-Tips Toggle */}
      <button
        type="button"
        data-hover-ignore="1"
        onClick={toggleEnabled}
        className={`fixed bottom-3 right-3 z-[60] px-2.5 py-1 text-[10px] font-mono border rounded-[3px] inline-flex items-center gap-1.5 shadow-lg transition-colors ${
          enabled
            ? 'bg-[#0B2A30] border-[#F5A623] text-[#fde68a]'
            : 'bg-[#10171f]/90 border-[#263340] text-[#788b9e] hover:text-white'
        }`}
        aria-label="Toggle smart hover guide tooltips"
      >
        <HelpCircle className="w-3 h-3 text-[#F5A623]" />
        <span>Hover Tips: {enabled ? 'ON' : 'OFF'}</span>
      </button>

      {/* Sleek Instant-Dismiss Info Box */}
      {tip && (
        <div
          ref={boxRef}
          style={{ left: tip.x, top: tip.y, width: 248 }}
          className="fixed z-[90] pointer-events-none rounded-[3px] border border-[#F5A623]/80 bg-[#0B2A30]/96 px-2.5 py-2 shadow-2xl"
        >
          <div className="font-mono text-[9.5px] font-bold text-[#F5A623] leading-tight">
            {tip.title}
          </div>
          <div className="mt-1 text-[10px] leading-snug text-[#e4ebf2] font-sans">
            {tip.desc}
          </div>
        </div>
      )}
    </>
  );
};
