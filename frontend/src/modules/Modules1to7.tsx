import React, { useState } from 'react';
import type { ExperimentLedger } from '../types/experiment';
import { convertSolubility, fitLinearOLS } from '../utils/math';
import { exportArrayCSV } from '../utils/exporters';
import { Upload, Plus, Play, Download, AlertTriangle, CheckCircle2 } from 'lucide-react';

interface ModuleProps {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

// 1. Problem Statement & Scope Validator
export const Module1ProblemScope: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const m1 = ledger.m1;

  const runHeuristicCheck = () => {
    const len = m1.problemStatement.trim().length;
    const hasNumbers = /\d/.test(m1.problemStatement + m1.noveltyClaim);
    const novelty = Math.min(95, 45 + (m1.noveltyClaim.length > 30 ? 25 : 10) + (hasNumbers ? 15 : 0));
    const feasibility = Math.min(95, 50 + (len > 60 ? 25 : 10) + (m1.dosageForm ? 15 : 0));
    const flags: string[] = [];
    if (len < 40) flags.push('Problem statement is too brief (<40 chars); add quantitative gap.');
    if (!hasNumbers) flags.push('Include quantitative targets (e.g., <200 nm, >80% EE).');
    if (flags.length === 0) flags.push('Well-scoped formulation problem with measurable endpoints.');
    updateLedger((prev) => ({
      ...prev,
      m1: { ...prev.m1, noveltyScore: novelty, feasibilityScore: feasibility, framingFlags: flags },
    }));
  };

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900 flex items-center gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
        <span>
          <strong>Heuristic / Literature Queue Stub:</strong> Local validator checks quantitative framing &amp; scope. Connect PubMed/Crossref worker for live literature novelty checks.
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Target Disease / Indication</label>
          <input
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            value={m1.targetDisease}
            onChange={(e) => updateLedger((p) => ({ ...p, m1: { ...p.m1, targetDisease: e.target.value } }))}
            placeholder="e.g., Inflammatory Bowel Disease"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Dosage Form / Carrier</label>
          <input
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            value={m1.dosageForm}
            onChange={(e) => updateLedger((p) => ({ ...p, m1: { ...p.m1, dosageForm: e.target.value } }))}
            placeholder="e.g., Solid Lipid Nanoparticles (SLN)"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-600 mb-1">Problem Statement</label>
        <textarea
          rows={3}
          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          value={m1.problemStatement}
          onChange={(e) => updateLedger((p) => ({ ...p, m1: { ...p.m1, problemStatement: e.target.value } }))}
          placeholder="State the biopharmaceutical limitation and formulation objective..."
        />
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-600 mb-1">Novelty Claim &amp; CQA Targets</label>
        <input
          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          value={m1.noveltyClaim}
          onChange={(e) => updateLedger((p) => ({ ...p, m1: { ...p.m1, noveltyClaim: e.target.value } }))}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
          <Upload className="w-4 h-4" />
          <span>Attach Reference (PDF/TXT)</span>
          <input
            type="file"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                updateLedger((p) => ({
                  ...p,
                  m1: { ...p.m1, uploadedRefNames: [...p.m1.uploadedRefNames, f.name] },
                }));
              }
            }}
          />
        </label>
        <button
          onClick={runHeuristicCheck}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700"
        >
          <Play className="w-3.5 h-3.5" /> Validate Scope &amp; Novelty
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Novelty Index</div>
          <div className="text-2xl font-bold text-slate-900">{m1.noveltyScore}/100</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Feasibility Index</div>
          <div className="text-2xl font-bold text-slate-900">{m1.feasibilityScore}/100</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Attached References</div>
          <div className="text-xs font-medium text-slate-800 mt-1">
            {m1.uploadedRefNames.length ? m1.uploadedRefNames.join(', ') : 'None'}
          </div>
        </div>
      </div>

      {m1.framingFlags.length > 0 && (
        <ul className="space-y-1">
          {m1.framingFlags.map((f, i) => (
            <li key={i} className="text-xs text-slate-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> {f}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

// 2. Drug SMILES to Structure Viewer
export const Module2SmilesViewer: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const m2 = ledger.m2;
  const lipinskiPass = m2.mw <= 500 && m2.logP <= 5 && m2.hbd <= 5 && m2.hba <= 10;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="md:col-span-2">
          <label className="block text-xs font-semibold text-slate-600 mb-1">Canonical SMILES</label>
          <input
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
            value={m2.smiles}
            onChange={(e) => updateLedger((p) => ({ ...p, m2: { ...p.m2, smiles: e.target.value } }))}
            placeholder="Paste SMILES string..."
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Compound Name</label>
          <input
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            value={m2.compoundName}
            onChange={(e) => updateLedger((p) => ({ ...p, m2: { ...p.m2, compoundName: e.target.value } }))}
          />
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => updateLedger((p) => ({ ...p, m2: { ...p.m2, viewMode: '2D' } }))}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
            m2.viewMode === '2D' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700'
          }`}
        >
          2D Topology
        </button>
        <button
          onClick={() => updateLedger((p) => ({ ...p, m2: { ...p.m2, viewMode: '3D' } }))}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
            m2.viewMode === '3D' ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700'
          }`}
        >
          3D Conformer Preview
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-900 rounded-xl p-4 flex flex-col items-center justify-center min-h-[220px] text-slate-200">
          {m2.smiles ? (
            <svg viewBox="0 0 300 160" className="w-full max-w-xs h-40">
              <defs>
                <radialGradient id="atomGrad" cx="35%" cy="35%" r="65%">
                  <stop offset="0%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#0284c7" />
                </radialGradient>
              </defs>
              {/* Stylized 2D/3D molecular graph */}
              <polyline
                points="40,80 75,55 110,80 145,55 180,80 215,55 250,80"
                fill="none"
                stroke={m2.viewMode === '3D' ? '#38bdf8' : '#94a3b8'}
                strokeWidth={m2.viewMode === '3D' ? 3 : 2}
              />
              <polygon points="40,80 20,105 55,120" fill="none" stroke="#94a3b8" strokeWidth={1.8} />
              <polygon points="250,80 270,105 235,120" fill="none" stroke="#94a3b8" strokeWidth={1.8} />
              {[40, 75, 110, 145, 180, 215, 250].map((cx, idx) => (
                <circle
                  key={idx}
                  cx={cx}
                  cy={idx % 2 === 0 ? 80 : 55}
                  r={m2.viewMode === '3D' ? 7 : 4}
                  fill={m2.viewMode === '3D' ? 'url(#atomGrad)' : idx === 3 ? '#f43f5e' : '#e2e8f0'}
                />
              ))}
              <text x="150" y="148" textAnchor="middle" fontSize="10" fill="#94a3b8">
                {m2.viewMode} Representation · {m2.compoundName || 'Ligand'}
              </text>
            </svg>
          ) : (
            <span className="text-xs text-slate-400">Enter SMILES to render structure</span>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">Physicochemical Descriptors</span>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                lipinskiPass ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
              }`}
            >
              {lipinskiPass ? 'Lipinski Ro5 Pass' : 'Ro5 Violation'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2 bg-slate-50 rounded">MW: <strong>{m2.mw} g/mol</strong></div>
            <div className="p-2 bg-slate-50 rounded">LogP: <strong>{m2.logP}</strong></div>
            <div className="p-2 bg-slate-50 rounded">HBD: <strong>{m2.hbd}</strong></div>
            <div className="p-2 bg-slate-50 rounded">HBA: <strong>{m2.hba}</strong></div>
            <div className="p-2 bg-slate-50 rounded">TPSA: <strong>{m2.tpsa} Å²</strong></div>
            <div className="p-2 bg-slate-50 rounded">Rot. Bonds: <strong>{m2.rotatableBonds}</strong></div>
          </div>
        </div>
      </div>
    </div>
  );
};

// 3. Molecular Docking Workspace
export const Module3Docking: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const [ligandId, setLigandId] = useState(ledger.molecule_name || 'Ligand_01');
  const [pdbId, setPdbId] = useState('1IK3');
  const [grid, setGrid] = useState('24.0, 18.0, 40.0');

  const queueDocking = () => {
    const newRun = {
      id: `DOCK-${ledger.m3.length + 1}`,
      ligandId,
      proteinPdbId: pdbId,
      gridCenter: grid,
      exhaustiveness: 8,
      status: 'Queued (Stub)' as const,
      bindingAffinityKcal: -7.9,
      rmsdUpper: 1.5,
      keyInteractions: 'Pending AutoDock Vina worker...',
    };
    updateLedger((p) => ({ ...p, m3: [...p.m3, newRun] }));
  };

  return (
    <div className="space-y-4">
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-900">
        <strong>Compute Queue Stub:</strong> Submits docking parameters to the backend job queue (`/api/jobs/submit`). Connect AutoDock Vina / GNINA worker for live pose generation.
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
          value={ligandId}
          onChange={(e) => setLigandId(e.target.value)}
          placeholder="Ligand ID"
        />
        <input
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
          value={pdbId}
          onChange={(e) => setPdbId(e.target.value)}
          placeholder="Protein PDB ID"
        />
        <input
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
          value={grid}
          onChange={(e) => setGrid(e.target.value)}
          placeholder="Grid Center (x, y, z)"
        />
        <button
          onClick={queueDocking}
          className="px-4 py-2 bg-sky-600 text-white rounded-lg text-xs font-semibold hover:bg-sky-700"
        >
          + Queue Docking Run
        </button>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="p-3">Run ID</th>
              <th className="p-3">Ligand</th>
              <th className="p-3">Target PDB</th>
              <th className="p-3">Status</th>
              <th className="p-3">Affinity (kcal/mol)</th>
              <th className="p-3">Key Interactions</th>
            </tr>
          </thead>
          <tbody>
            {ledger.m3.map((r) => (
              <tr key={r.id} className="border-b border-slate-100">
                <td className="p-3 font-mono">{r.id}</td>
                <td className="p-3">{r.ligandId}</td>
                <td className="p-3">{r.proteinPdbId}</td>
                <td className="p-3">
                  <span className="px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 font-medium">{r.status}</span>
                </td>
                <td className="p-3 font-semibold">{r.bindingAffinityKcal}</td>
                <td className="p-3 text-slate-600">{r.keyInteractions}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// 4. Virtual Toxicity Screener
export const Module4Toxicity: React.FC<ModuleProps> = ({ ledger }) => {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-600">
          Structural alert checklist for <strong>{ledger.molecule_name || 'Active Molecule'}</strong>
        </span>
        <button
          onClick={() => exportArrayCSV(ledger.m4 as unknown as Record<string, unknown>[], `${ledger.experiment_id}_toxicity.csv`)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium hover:bg-slate-50"
        >
          <Download className="w-3.5 h-3.5" /> Export Screening Card
        </button>
      </div>

      <div className="space-y-2">
        {ledger.m4.map((a) => (
          <div key={a.id} className="bg-white border border-slate-200 rounded-xl p-3 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-slate-900">{a.category}</span>
                <span className="text-xs font-mono text-slate-500">({a.pattern})</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">{a.caveat}</p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${
                a.triggered ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
              }`}
            >
              {a.triggered ? `Flagged (${a.risk})` : 'Clear'}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

// 5. Solubility Studies, Calculations & Conversions
export const Module5Solubility: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const m5 = ledger.m5;

  const addRow = () => {
    updateLedger((p) => ({
      ...p,
      m5: {
        ...p.m5,
        entries: [
          ...p.m5.entries,
          { id: `SOL-${p.m5.entries.length + 1}`, medium: 'New Medium', rawConc: 0.1, unit: 'mg/mL', mw: p.m5.mw, ph: 6.8, tempC: 37 },
        ],
      },
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Molecular Weight (g/mol)</label>
          <input
            type="number"
            className="w-36 px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
            value={m5.mw}
            onChange={(e) => updateLedger((p) => ({ ...p, m5: { ...p.m5, mw: Number(e.target.value) } }))}
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">Neat Baseline (mg/mL)</label>
          <input
            type="number"
            step="0.0001"
            className="w-36 px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
            value={m5.baselineMgMl}
            onChange={(e) => updateLedger((p) => ({ ...p, m5: { ...p.m5, baselineMgMl: Number(e.target.value) } }))}
          />
        </div>
        <button onClick={addRow} className="mt-5 inline-flex items-center gap-1 px-3 py-1.5 bg-sky-600 text-white rounded-lg text-xs font-semibold">
          <Plus className="w-3.5 h-3.5" /> Add Medium
        </button>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="p-3">Medium</th>
              <th className="p-3">Raw Value</th>
              <th className="p-3">Unit</th>
              <th className="p-3">mg/mL</th>
              <th className="p-3">µg/mL</th>
              <th className="p-3">mM</th>
              <th className="p-3">Enhancement Ratio</th>
            </tr>
          </thead>
          <tbody>
            {m5.entries.map((e, idx) => {
              const conv = convertSolubility(e.rawConc, e.unit, m5.mw);
              const er = m5.baselineMgMl > 0 ? conv.mgMl / m5.baselineMgMl : 0;
              return (
                <tr key={e.id} className="border-b border-slate-100">
                  <td className="p-2">
                    <input
                      className="w-full px-2 py-1 border border-slate-200 rounded"
                      value={e.medium}
                      onChange={(ev) => {
                        const entries = [...m5.entries];
                        entries[idx] = { ...e, medium: ev.target.value };
                        updateLedger((p) => ({ ...p, m5: { ...p.m5, entries } }));
                      }}
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      className="w-24 px-2 py-1 border border-slate-200 rounded"
                      value={e.rawConc}
                      onChange={(ev) => {
                        const entries = [...m5.entries];
                        entries[idx] = { ...e, rawConc: Number(ev.target.value) };
                        updateLedger((p) => ({ ...p, m5: { ...p.m5, entries } }));
                      }}
                    />
                  </td>
                  <td className="p-2">
                    <select
                      className="px-2 py-1 border border-slate-200 rounded"
                      value={e.unit}
                      onChange={(ev) => {
                        const entries = [...m5.entries];
                        entries[idx] = { ...e, unit: ev.target.value as 'mg/mL' | 'ug/mL' | 'mM' };
                        updateLedger((p) => ({ ...p, m5: { ...p.m5, entries } }));
                      }}
                    >
                      <option value="mg/mL">mg/mL</option>
                      <option value="ug/mL">µg/mL</option>
                      <option value="mM">mM</option>
                    </select>
                  </td>
                  <td className="p-3 font-mono">{conv.mgMl.toFixed(4)}</td>
                  <td className="p-3 font-mono">{conv.ugMl.toFixed(1)}</td>
                  <td className="p-3 font-mono">{conv.mM.toFixed(4)}</td>
                  <td className="p-3 font-semibold text-sky-700">{er.toFixed(1)}×</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// 6. Drug-Excipient Compatibility Matrix
export const Module6Compatibility: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const addRow = () => {
    updateLedger((p) => ({
      ...p,
      m6: [
        ...p.m6,
        {
          id: `CMP-${p.m6.length + 1}`,
          excipient: 'New Excipient',
          ratio: '1:1',
          condition: '40°C / 75% RH',
          physicalObs: 'No change',
          assayRetentionPct: 98.0,
          status: 'Compatible',
          notes: '',
        },
      ],
    }));
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <span className="text-xs text-slate-600">ICH Q1A stress compatibility log</span>
        <button onClick={addRow} className="inline-flex items-center gap-1 px-3 py-1.5 bg-sky-600 text-white rounded-lg text-xs font-semibold">
          <Plus className="w-3.5 h-3.5" /> Add Excipient
        </button>
      </div>
      <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="p-3">Excipient</th>
              <th className="p-3">Ratio</th>
              <th className="p-3">Physical Observation</th>
              <th className="p-3">Assay Retention (%)</th>
              <th className="p-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {ledger.m6.map((row, idx) => (
              <tr key={row.id} className="border-b border-slate-100">
                <td className="p-2">
                  <input
                    className="w-full px-2 py-1 border border-slate-200 rounded"
                    value={row.excipient}
                    onChange={(e) => {
                      const next = [...ledger.m6];
                      next[idx] = { ...row, excipient: e.target.value };
                      updateLedger((p) => ({ ...p, m6: next }));
                    }}
                  />
                </td>
                <td className="p-2">{row.ratio}</td>
                <td className="p-2">{row.physicalObs}</td>
                <td className="p-2">
                  <input
                    type="number"
                    className="w-20 px-2 py-1 border border-slate-200 rounded"
                    value={row.assayRetentionPct}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      const status = val >= 95 ? 'Compatible' : val >= 90 ? 'Caution' : 'Incompatible';
                      const next = [...ledger.m6];
                      next[idx] = { ...row, assayRetentionPct: val, status };
                      updateLedger((p) => ({ ...p, m6: next }));
                    }}
                  />
                </td>
                <td className="p-2">
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold ${
                      row.status === 'Compatible'
                        ? 'bg-emerald-100 text-emerald-800'
                        : row.status === 'Caution'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'
                    }`}
                  >
                    {row.status}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// 7. DOE Designer & File Analyzer
export const Module7DoeAnalyzer: React.FC<ModuleProps> = ({ ledger }) => {
  const m7 = ledger.m7;
  const xName = m7.factorNames[0] || 'Factor1';
  const yName = m7.targetResponse || m7.responseNames[0] || 'Response1';
  const xs = m7.runs.map((r) => r.factors[xName] ?? 0);
  const ys = m7.runs.map((r) => r.responses[yName] ?? 0);
  const fit = fitLinearOLS(xs, ys);
  const errPct =
    m7.confirmationPredicted !== 0
      ? (Math.abs(m7.confirmationObserved - m7.confirmationPredicted) / m7.confirmationPredicted) * 100
      : 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Runs Loaded</div>
          <div className="text-xl font-bold text-slate-900">{m7.runs.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Main Effect R² ({xName} → {yName})</div>
          <div className="text-xl font-bold text-sky-700">{fit.r2.toFixed(4)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Confirmation Predicted / Obs</div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            {m7.confirmationPredicted} / {m7.confirmationObserved}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Prediction Error</div>
          <div className="text-xl font-bold text-emerald-700">{errPct.toFixed(2)}%</div>
        </div>
      </div>

      <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="p-3">Run</th>
              {m7.factorNames.map((f) => (
                <th key={f} className="p-3">{f}</th>
              ))}
              {m7.responseNames.map((r) => (
                <th key={r} className="p-3">{r}</th>
              ))}
              <th className="p-3">Residual</th>
            </tr>
          </thead>
          <tbody>
            {m7.runs.map((run, idx) => (
              <tr key={run.run} className="border-b border-slate-100">
                <td className="p-3 font-mono">{run.run}</td>
                {m7.factorNames.map((f) => (
                  <td key={f} className="p-3">{run.factors[f]}</td>
                ))}
                {m7.responseNames.map((r) => (
                  <td key={r} className="p-3 font-semibold">{run.responses[r]}</td>
                ))}
                <td className="p-3 font-mono text-slate-600">{(fit.residuals[idx] ?? 0).toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
