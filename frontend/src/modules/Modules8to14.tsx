import React from 'react';
import type { ExperimentLedger } from '../types/experiment';
import { calcDissolutionKinetics, calcParticleStats, detectPeaks, fitLinearOLS } from '../utils/math';
import { SvgChart } from '../components/SvgChart';
import { Plus, Upload, AlertTriangle } from 'lucide-react';

interface ModuleProps {
  ledger: ExperimentLedger;
  updateLedger: (updater: (prev: ExperimentLedger) => ExperimentLedger) => void;
}

// 8. Nanotechnology Formulation & Batch Calculator
export const Module8NanoBatch: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const m8 = ledger.m8;
  const entrapped = Math.max(0, m8.drugMassMg - m8.unentrappedDrugMg);
  const eePct = m8.drugMassMg > 0 ? (entrapped / m8.drugMassMg) * 100 : 0;
  const dlPct = m8.lipidMassMg + entrapped > 0 ? (entrapped / (m8.lipidMassMg + entrapped)) * 100 : 0;
  const lipidDrugRatio = m8.drugMassMg > 0 ? m8.lipidMassMg / m8.drugMassMg : 0;
  const overageMult = 1 + m8.overagePct / 100;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Drug Mass (mg)', key: 'drugMassMg' as const },
          { label: 'Lipid Mass (mg)', key: 'lipidMassMg' as const },
          { label: 'Surfactant (mg)', key: 'surfactantMassMg' as const },
          { label: 'Unentrapped Drug (mg)', key: 'unentrappedDrugMg' as const },
          { label: 'Aqueous Vol (mL)', key: 'aqueousVolumeMl' as const },
          { label: 'Overage (%)', key: 'overagePct' as const },
          { label: 'Scale Factor (×)', key: 'scaleFactor' as const },
        ].map((f) => (
          <div key={f.key}>
            <label className="block text-xs font-semibold text-slate-600 mb-1">{f.label}</label>
            <input
              type="number"
              className="w-full px-3 py-1.5 border border-slate-300 rounded-lg text-sm"
              value={m8[f.key]}
              onChange={(e) => updateLedger((p) => ({ ...p, m8: { ...p.m8, [f.key]: Number(e.target.value) } }))}
            />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Entrapment Efficiency (EE%)</div>
          <div className="text-2xl font-bold text-emerald-700">{eePct.toFixed(2)}%</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Drug Loading (DL%)</div>
          <div className="text-2xl font-bold text-sky-700">{dlPct.toFixed(2)}%</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Lipid : Drug Ratio</div>
          <div className="text-2xl font-bold text-slate-900">{lipidDrugRatio.toFixed(1)} : 1</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Pilot Drug ({m8.scaleFactor}× + {m8.overagePct}%)</div>
          <div className="text-xl font-bold text-slate-900">
            {((m8.drugMassMg * m8.scaleFactor * overageMult) / 1000).toFixed(3)} g
          </div>
        </div>
      </div>
    </div>
  );
};

// 9. Absorbance vs. Concentration Calibration
export const Module9Calibration: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const stds = ledger.m9.filter((p) => !p.isUnknown);
  const unknowns = ledger.m9.filter((p) => p.isUnknown);
  const fit = fitLinearOLS(stds.map((s) => s.conc), stds.map((s) => s.absorbance));

  const addStd = () => {
    updateLedger((p) => ({
      ...p,
      m9: [...p.m9, { id: `CAL-${p.m9.length + 1}`, conc: 14, absorbance: 1.02 }],
    }));
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Slope (m)</div>
          <div className="text-lg font-bold text-slate-900">{fit.slope.toFixed(5)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Intercept (b)</div>
          <div className="text-lg font-bold text-slate-900">{fit.intercept.toFixed(5)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">R²</div>
          <div className="text-lg font-bold text-sky-700">{fit.r2.toFixed(5)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">LOD</div>
          <div className="text-lg font-bold text-slate-900">{fit.lod.toFixed(3)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">LOQ</div>
          <div className="text-lg font-bold text-slate-900">{fit.loq.toFixed(3)}</div>
        </div>
      </div>

      <SvgChart
        title="Beer-Lambert Calibration Curve"
        xLabel="Concentration (µg/mL)"
        yLabel="Absorbance (AU)"
        series={[
          { name: 'Standards', color: '#0284c7', points: stds.map((s) => ({ x: s.conc, y: s.absorbance })), type: 'scatter' },
          {
            name: 'OLS Fit',
            color: '#0f172a',
            points: stds.map((s, i) => ({ x: s.conc, y: fit.predictions[i] })),
          },
        ]}
        exportName={`${ledger.experiment_id}_calibration`}
      />

      <div className="flex justify-between items-center">
        <span className="text-xs font-semibold text-slate-700">
          Unknowns: {unknowns.map((u) => `${u.label || u.id} → ${fit.slope !== 0 ? ((u.absorbance - fit.intercept) / fit.slope).toFixed(3) : 0} µg/mL`).join(' | ') || 'None'}
        </span>
        <button onClick={addStd} className="inline-flex items-center gap-1 px-3 py-1.5 bg-sky-600 text-white rounded-lg text-xs font-semibold">
          <Plus className="w-3.5 h-3.5" /> Add Standard
        </button>
      </div>
    </div>
  );
};

// 10. R-Square & Regression Diagnostics
export const Module10Diagnostics: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const stds = ledger.m9.filter((p) => !p.isUnknown);
  const fit = fitLinearOLS(stds.map((s) => s.conc), stds.map((s) => s.absorbance));
  const pass = fit.r2 >= 0.995;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">R² / Adj R²</div>
          <div className="text-lg font-bold text-slate-900">{fit.r2.toFixed(5)} / {fit.adjR2.toFixed(5)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Std. Error (Sy)</div>
          <div className="text-lg font-bold text-slate-900">{fit.seY.toFixed(5)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Outlier Gate (|z|)</div>
          <input
            type="number"
            step="0.1"
            className="w-24 px-2 py-1 border border-slate-300 rounded text-sm mt-1"
            value={ledger.m10.outlierThresholdZ}
            onChange={(e) => updateLedger((p) => ({ ...p, m10: { ...p.m10, outlierThresholdZ: Number(e.target.value) } }))}
          />
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3 flex items-center justify-between">
          <span className="text-xs text-slate-500">ICH Gate</span>
          <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${pass ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
            {pass ? 'PASS (≥0.995)' : 'WARN (<0.995)'}
          </span>
        </div>
      </div>

      <SvgChart
        title="Standardized Residuals Plot"
        xLabel="Concentration (µg/mL)"
        yLabel="Standardized Residual (z)"
        series={[
          { name: 'z-Residual', color: '#e11d48', points: stds.map((s, i) => ({ x: s.conc, y: fit.zResiduals[i] ?? 0 })), type: 'scatter' },
        ]}
        exportName={`${ledger.experiment_id}_residuals`}
      />
    </div>
  );
};

// 11. FTIR Graph Analyzer
export const Module11Ftir: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const peaks = detectPeaks(ledger.m11.points, ledger.m11.minProminence, 'minima');

  const guessGroup = (wn: number) => {
    if (wn >= 3200 && wn <= 3600) return 'O-H / N-H stretch (Phenolic/Alcohol)';
    if (wn >= 2850 && wn <= 3000) return 'C-H alkane stretch';
    if (wn >= 1700 && wn <= 1760) return 'C=O ester/ketone stretch';
    if (wn >= 1580 && wn <= 1650) return 'C=C aromatic / C=O conjugated';
    if (wn >= 1000 && wn <= 1300) return 'C-O / C-O-C ether stretch';
    return 'Fingerprint region';
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      const lines = String(reader.result || '').split(/\r?\n/);
      const pts = lines
        .map((l) => l.split(/[,\t;]/).map(Number))
        .filter((a) => a.length >= 2 && !Number.isNaN(a[0]) && !Number.isNaN(a[1]))
        .map((a) => ({ x: a[0], y: a[1] }));
      if (pts.length > 2) {
        updateLedger((p) => ({ ...p, m11: { ...p.m11, fileName: f.name, points: pts } }));
      }
    };
    reader.readAsText(f);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium cursor-pointer hover:bg-slate-50">
          <Upload className="w-4 h-4" /> Upload FTIR CSV/TXT ({ledger.m11.fileName || 'Sample'})
          <input type="file" accept=".csv,.txt" className="hidden" onChange={handleUpload} />
        </label>
        <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 px-3 py-1 rounded-lg flex items-center gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5" /> Functional group matches are heuristic; confirm with reference library.
        </div>
      </div>

      <SvgChart
        title="FTIR Spectrum"
        xLabel="Wavenumber (cm⁻¹)"
        yLabel="Transmittance (%T)"
        series={[{ name: ledger.m11.fileName || 'FTIR', color: '#0369a1', points: ledger.m11.points }]}
        exportName={`${ledger.experiment_id}_ftir`}
      />

      <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="p-2.5">Peak (cm⁻¹)</th>
              <th className="p-2.5">%T</th>
              <th className="p-2.5">Prominence</th>
              <th className="p-2.5">Probable Functional Group</th>
            </tr>
          </thead>
          <tbody>
            {peaks.map((pk, i) => (
              <tr key={i} className="border-b border-slate-100">
                <td className="p-2.5 font-mono font-semibold">{pk.x}</td>
                <td className="p-2.5">{pk.y.toFixed(1)}%</td>
                <td className="p-2.5">{pk.prominence.toFixed(1)}</td>
                <td className="p-2.5 text-slate-700">{guessGroup(pk.x)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// 12. DSC Graph Analyzer
export const Module12Dsc: React.FC<ModuleProps> = ({ ledger }) => {
  const pts = ledger.m12.points;
  const endotherms = detectPeaks(pts, 0.8, 'minima');

  return (
    <div className="space-y-4">
      <SvgChart
        title="DSC Thermogram"
        xLabel="Temperature (°C)"
        yLabel="Heat Flow (mW)"
        series={[{ name: ledger.m12.fileName || 'DSC', color: '#be123c', points: pts }]}
        exportName={`${ledger.experiment_id}_dsc`}
      />
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {endotherms.map((e, i) => (
          <div key={i} className="bg-white border border-slate-200 rounded-xl p-3">
            <div className="text-xs text-slate-500">Endotherm Peak #{i + 1}</div>
            <div className="text-lg font-bold text-slate-900">{e.x} °C</div>
            <div className="text-xs text-slate-600">Heat Flow: {e.y.toFixed(2)} mW</div>
          </div>
        ))}
      </div>
    </div>
  );
};

// 13. Particle-Size Image & Data Analyzer
export const Module13ParticleSize: React.FC<ModuleProps> = ({ ledger, updateLedger }) => {
  const stats = calcParticleStats(ledger.m13.diametersNm);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Mean (nm)</div>
          <div className="text-xl font-bold text-slate-900">{stats.mean.toFixed(1)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">D10 / D50 / D90</div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            {stats.d10.toFixed(0)} / {stats.d50.toFixed(0)} / {stats.d90.toFixed(0)}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Span</div>
          <div className="text-xl font-bold text-slate-900">{stats.span.toFixed(3)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">PDI</div>
          <div className="text-xl font-bold text-emerald-700">{stats.pdi.toFixed(3)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Count (n)</div>
          <div className="text-xl font-bold text-slate-900">{stats.count}</div>
        </div>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-600 mb-1">Particle Diameters (nm, comma-separated)</label>
        <input
          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
          value={ledger.m13.diametersNm.join(', ')}
          onChange={(e) => {
            const nums = e.target.value
              .split(',')
              .map((s) => Number(s.trim()))
              .filter((n) => !Number.isNaN(n) && n > 0);
            updateLedger((p) => ({ ...p, m13: { ...p.m13, diametersNm: nums } }));
          }}
        />
      </div>
    </div>
  );
};

// 14. Dissolution Calculations & Kinetics
export const Module14Dissolution: React.FC<ModuleProps> = ({ ledger }) => {
  const res = calcDissolutionKinetics(
    ledger.m14.timepoints,
    ledger.m14.mediumVolumeMl,
    ledger.m14.sampleVolumeMl
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">f1 (Difference Factor)</div>
          <div className="text-xl font-bold text-slate-900">{res.f1.toFixed(2)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">f2 (Similarity Factor)</div>
          <div className="text-xl font-bold text-sky-700">{res.f2.toFixed(2)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Medium / Sample Vol</div>
          <div className="text-sm font-bold text-slate-900 mt-1">
            {ledger.m14.mediumVolumeMl} mL / {ledger.m14.sampleVolumeMl} mL
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3">
          <div className="text-xs text-slate-500">Best Kinetic Fit</div>
          <div className="text-sm font-bold text-emerald-700 mt-1">
            {[...res.models].sort((a, b) => b.r2 - a.r2)[0]?.name}
          </div>
        </div>
      </div>

      <SvgChart
        title="Volume-Corrected Dissolution Profile"
        xLabel="Time (min)"
        yLabel="Cumulative Release (%)"
        series={[
          { name: 'Test Formulation', color: '#0284c7', points: res.corrected.map((c) => ({ x: c.timeMin, y: c.corrPct })) },
          { name: 'Reference / Neat', color: '#64748b', points: res.corrected.map((c) => ({ x: c.timeMin, y: c.refPct })) },
        ]}
        exportName={`${ledger.experiment_id}_dissolution`}
      />

      <div className="overflow-x-auto border border-slate-200 rounded-xl bg-white">
        <table className="w-full text-xs text-left">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="p-2.5">Kinetic Model</th>
              <th className="p-2.5">R²</th>
              <th className="p-2.5">Rate / Exponent</th>
            </tr>
          </thead>
          <tbody>
            {res.models.map((m) => (
              <tr key={m.name} className="border-b border-slate-100">
                <td className="p-2.5 font-semibold">{m.name}</td>
                <td className="p-2.5 font-mono">{m.r2.toFixed(4)}</td>
                <td className="p-2.5 font-mono text-slate-700">{m.paramLabel}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
