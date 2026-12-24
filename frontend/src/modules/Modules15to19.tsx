import React, { useState } from 'react';
import type { ExperimentLedger } from '../types/experiment';
import { calcDissolutionKinetics } from '../utils/math';
import { exportArrayCSV, exportWordHtmlReport } from '../utils/exporters';
import { SvgChart } from '../components/SvgChart';
import { Plus, Download, FileText } from 'lucide-react';

interface ModuleProps {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

// 15. Disintegration Virtual Simulator
export const Module15DisintegrationSim: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const s = ledger.m15;
  const baseTime =
    (s.tabletHardnessN * (1 + 0.02 * s.coatingThicknessUm)) /
    (Math.max(5, s.porosityPct) * Math.max(0.5, s.disintegrantPct) * Math.pow(Math.max(10, s.agitationRpm), 0.3));
  const simMin = Math.max(0.5, baseTime * 2.4);
  const simLow = simMin * 0.85;
  const simHigh = simMin * 1.15;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: `Hardness (${s.tabletHardnessN} N)`, key: 'tabletHardnessN' as const, min: 20, max: 150, step: 5 },
          { label: `Porosity (${s.porosityPct}%)`, key: 'porosityPct' as const, min: 5, max: 40, step: 1 },
          { label: `Disintegrant (${s.disintegrantPct}%)`, key: 'disintegrantPct' as const, min: 1, max: 10, step: 0.5 },
          { label: `Agitation (${s.agitationRpm} rpm)`, key: 'agitationRpm' as const, min: 15, max: 60, step: 5 },
          { label: `Coating (${s.coatingThicknessUm} µm)`, key: 'coatingThicknessUm' as const, min: 0, max: 100, step: 5 },
        ].map((sl) => (
          <div key={sl.key} className="bg-white border border-slate-200 rounded-xl p-3">
            <label className="block text-xs font-semibold text-slate-700 mb-1">{sl.label}</label>
            <input
              type="range"
              min={sl.min}
              max={sl.max}
              step={sl.step}
              value={s[sl.key]}
              onChange={(e) => updateLedger((p) => ({ ...p, m15: { ...p.m15, [sl.key]: Number(e.target.value) } }))}
              className="w-full accent-sky-600"
            />
          </div>
        ))}
      </div>

      <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="text-xs text-sky-300 uppercase font-semibold">Simulated USP &lt;701&gt; Disintegration Range</div>
          <div className="text-3xl font-extrabold mt-1">
            {simLow.toFixed(1)} – {simHigh.toFixed(1)} min
          </div>
        </div>
        <div className="text-xs text-slate-300 max-w-sm">
          Heuristic sensitivity model: increasing superdisintegrant % or porosity reduces disintegration time; higher hardness or film coating delays wetting.
        </div>
      </div>
    </div>
  );
};

// 16. Dissolution Virtual Simulator
export const Module16DissolutionSim: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const s = ledger.m16;
  const sinkFactor = Math.min(1, (s.solubilityMgMl * s.volumeMl) / Math.max(1, s.doseMg));
  const times = [0, 15, 30, 45, 60, 90, 120, 180, 240];
  const simPoints = times.map((t) => ({
    x: t,
    y: t === 0 ? 0 : Math.min(100, s.kRelease * Math.pow(t, s.exponentN) * sinkFactor),
  }));
  const targetPoints = times.map((t) => ({
    x: t,
    y: t === 0 ? 0 : Math.min(100, (50 / Math.pow(Math.max(1, s.targetT50Min), 0.5)) * Math.pow(t, 0.5)),
  }));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Dose (mg)', key: 'doseMg' as const },
          { label: 'Solubility (mg/mL)', key: 'solubilityMgMl' as const },
          { label: 'k (Release)', key: 'kRelease' as const },
          { label: 'Exponent n', key: 'exponentN' as const },
        ].map((f) => (
          <div key={f.key}>
            <label className="block text-xs font-semibold text-slate-600 mb-1">{f.label}</label>
            <input
              type="number"
              step="0.01"
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
              value={s[f.key]}
              onChange={(e) => updateLedger((p) => ({ ...p, m16: { ...p.m16, [f.key]: Number(e.target.value) } }))}
            />
          </div>
        ))}
      </div>

      <SvgChart
        title={`What-If Dissolution Simulator (Sink Factor = ${sinkFactor.toFixed(2)})`}
        xLabel="Time (min)"
        yLabel="Simulated Release (%)"
        series={[
          { name: 'Simulated Profile', color: '#0284c7', points: simPoints },
          { name: `Target (T50 = ${s.targetT50Min} min)`, color: '#10b981', points: targetPoints },
        ]}
        exportName={`${ledger.experiment_id}_dissolution_sim`}
      />
    </div>
  );
};

// 17. Origin-Style Charting Controls
export const Module17OriginChart: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const cfg = ledger.m17;
  const diss = calcDissolutionKinetics(ledger.m14.timepoints, ledger.m14.mediumVolumeMl, ledger.m14.sampleVolumeMl);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <input
          className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
          value={cfg.title}
          onChange={(e) => updateLedger((p) => ({ ...p, m17: { ...p.m17, title: e.target.value } }))}
          placeholder="Chart Title"
        />
        <input
          className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
          value={cfg.xLabel}
          onChange={(e) => updateLedger((p) => ({ ...p, m17: { ...p.m17, xLabel: e.target.value } }))}
          placeholder="X-Axis Label"
        />
        <input
          className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
          value={cfg.yLabel}
          onChange={(e) => updateLedger((p) => ({ ...p, m17: { ...p.m17, yLabel: e.target.value } }))}
          placeholder="Y-Axis Label"
        />
        <select
          className="px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
          value={cfg.preset}
          onChange={(e) => updateLedger((p) => ({ ...p, m17: { ...p.m17, preset: e.target.value as typeof cfg.preset } }))}
        >
          <option value="Nature">Nature Preset</option>
          <option value="ACS">ACS Preset</option>
          <option value="Elsevier">Elsevier Preset</option>
          <option value="Minimal">Minimal Preset</option>
        </select>
      </div>

      <SvgChart
        title={cfg.title}
        xLabel={cfg.xLabel}
        yLabel={cfg.yLabel}
        preset={cfg.preset}
        showErrorBars={cfg.showErrorBars}
        series={[
          { name: 'Test Formulation', color: '#0284c7', points: diss.corrected.map((c) => ({ x: c.timeMin, y: c.corrPct, err: 2.1 })) },
          { name: 'Reference', color: '#dc2626', points: diss.corrected.map((c) => ({ x: c.timeMin, y: c.refPct, err: 1.5 })) },
        ]}
        exportName={`${ledger.experiment_id}_origin_chart`}
      />
    </div>
  );
};

// 18. Tables & Multi-Style Graph Builder
export const Module18TablesBuilder: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const diss = calcDissolutionKinetics(ledger.m14.timepoints, ledger.m14.mediumVolumeMl, ledger.m14.sampleVolumeMl);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <input
          className="flex-1 min-w-[240px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
          value={ledger.m18.caption}
          onChange={(e) => updateLedger((p) => ({ ...p, m18: { ...p.m18, caption: e.target.value } }))}
        />
        <button
          onClick={() => exportArrayCSV(diss.models as unknown as Record<string, unknown>[], `${ledger.experiment_id}_kinetics_table.csv`)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold hover:bg-slate-50"
        >
          <Download className="w-3.5 h-3.5" /> Export Table CSV
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <p className="text-xs font-semibold text-slate-700 mb-3">{ledger.m18.caption}</p>
        <table className="w-full text-xs text-left border-t border-b border-slate-300">
          <thead>
            <tr className="border-b border-slate-300">
              <th className="py-2">Model</th>
              <th className="py-2">R²</th>
              <th className="py-2">Parameter</th>
            </tr>
          </thead>
          <tbody>
            {diss.models.map((m) => (
              <tr key={m.name} className="border-b border-slate-100">
                <td className="py-2 font-medium">{m.name}</td>
                <td className="py-2 font-mono">{m.r2.toFixed(4)}</td>
                <td className="py-2 font-mono">{m.paramLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// 19. Experiment Quotes & Framing Notes
export const Module19QuotesNotes: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const [text, setText] = useState('');
  const [category, setCategory] = useState<'Viva' | 'Manuscript' | 'Observation' | 'Audit'>('Manuscript');

  const addNote = () => {
    if (!text.trim()) return;
    updateLedger((p) => ({
      ...p,
      m19: [
        {
          id: `NOTE-${p.m19.length + 1}`,
          stepId: 19,
          category,
          text: text.trim(),
          timestamp: new Date().toISOString(),
        },
        ...p.m19,
      ],
    }));
    setText('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <select
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
          value={category}
          onChange={(e) => setCategory(e.target.value as typeof category)}
        >
          <option value="Manuscript">Manuscript</option>
          <option value="Viva">Viva Defense</option>
          <option value="Observation">Observation</option>
          <option value="Audit">Audit</option>
        </select>
        <input
          className="flex-1 min-w-[220px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Add viva quote, manuscript phrasing, or audit note..."
        />
        <button onClick={addNote} className="inline-flex items-center gap-1 px-4 py-2 bg-sky-600 text-white rounded-lg text-xs font-semibold">
          <Plus className="w-3.5 h-3.5" /> Add Note
        </button>
        <button
          onClick={() => exportWordHtmlReport(ledger)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-semibold"
        >
          <FileText className="w-3.5 h-3.5" /> Export Full Word/HTML Report
        </button>
      </div>

      <div className="space-y-2">
        {ledger.m19.map((n) => (
          <div key={n.id} className="bg-white border border-slate-200 rounded-xl p-3 flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-sky-50 text-sky-700 mr-2">
                {n.category} · Step {n.stepId}
              </span>
              <span className="text-sm text-slate-800">{n.text}</span>
            </div>
            <span className="text-[11px] text-slate-400 shrink-0">{n.timestamp.slice(0, 10)}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
