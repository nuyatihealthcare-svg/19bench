import React, { useRef } from 'react';
import { Download } from 'lucide-react';
import { exportSvgElement } from '../utils/exporters';

export interface ChartSeries {
  name: string;
  color: string;
  points: { x: number; y: number; err?: number }[];
  type?: 'line' | 'scatter';
}

interface SvgChartProps {
  title: string;
  xLabel: string;
  yLabel: string;
  series: ChartSeries[];
  width?: number;
  height?: number;
  showErrorBars?: boolean;
  preset?: 'Nature' | 'ACS' | 'Elsevier' | 'Minimal';
  exportName?: string;
}

export const SvgChart: React.FC<SvgChartProps> = ({
  title,
  xLabel,
  yLabel,
  series,
  width = 680,
  height = 340,
  showErrorBars = false,
  preset = 'Nature',
  exportName = 'chart',
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const pad = { top: 40, right: 28, bottom: 52, left: 62 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allPts = series.flatMap((s) => s.points);
  const xs = allPts.map((p) => p.x);
  const ys = allPts.map((p) => p.y);
  const minX = xs.length ? Math.min(...xs) : 0;
  const maxX = xs.length ? Math.max(...xs) : 10;
  const minY = ys.length ? Math.min(0, Math.min(...ys)) : 0;
  const maxY = ys.length ? Math.max(...ys) * 1.1 || 10 : 10;

  const scaleX = (x: number) =>
    maxX === minX ? pad.left + plotW / 2 : pad.left + ((x - minX) / (maxX - minX)) * plotW;
  const scaleY = (y: number) =>
    maxY === minY ? pad.top + plotH / 2 : pad.top + plotH - ((y - minY) / (maxY - minY)) * plotH;

  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const fontFamily = preset === 'Nature' || preset === 'Minimal' ? 'Arial, sans-serif' : 'Georgia, serif';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
          {preset} Style · Publication Chart
        </span>
        <div className="flex gap-2">
          <button
            onClick={() => exportSvgElement(svgRef.current, exportName, 'svg')}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 hover:bg-slate-50 text-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> SVG
          </button>
          <button
            onClick={() => exportSvgElement(svgRef.current, exportName, 'png')}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-200 hover:bg-slate-50 text-slate-700"
          >
            <Download className="w-3.5 h-3.5" /> PNG
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto max-w-full select-none"
          style={{ fontFamily }}
        >
          <rect x={0} y={0} width={width} height={height} fill="#ffffff" />
          <text x={width / 2} y={22} textAnchor="middle" fontSize={14} fontWeight="bold" fill="#0f172a">
            {title}
          </text>

          {/* Gridlines */}
          {ticks.map((t) => {
            const yVal = minY + t * (maxY - minY);
            const yPos = scaleY(yVal);
            return (
              <g key={`y-${t}`}>
                <line x1={pad.left} y1={yPos} x2={pad.left + plotW} y2={yPos} stroke="#e2e8f0" strokeDasharray="3 3" />
                <text x={pad.left - 8} y={yPos + 4} textAnchor="end" fontSize={10} fill="#475569">
                  {yVal.toFixed(1)}
                </text>
              </g>
            );
          })}

          {ticks.map((t) => {
            const xVal = minX + t * (maxX - minX);
            const xPos = scaleX(xVal);
            return (
              <g key={`x-${t}`}>
                <line x1={xPos} y1={pad.top} x2={xPos} y2={pad.top + plotH} stroke="#f1f5f9" />
                <text x={xPos} y={pad.top + plotH + 16} textAnchor="middle" fontSize={10} fill="#475569">
                  {xVal.toFixed(1)}
                </text>
              </g>
            );
          })}

          {/* Axes */}
          <line x1={pad.left} y1={pad.top} x2={pad.left} y2={pad.top + plotH} stroke="#0f172a" strokeWidth={1.5} />
          <line
            x1={pad.left}
            y1={pad.top + plotH}
            x2={pad.left + plotW}
            y2={pad.top + plotH}
            stroke="#0f172a"
            strokeWidth={1.5}
          />

          {/* Axis Labels */}
          <text x={pad.left + plotW / 2} y={height - 10} textAnchor="middle" fontSize={12} fontWeight="600" fill="#1e293b">
            {xLabel}
          </text>
          <text
            x={16}
            y={pad.top + plotH / 2}
            textAnchor="middle"
            fontSize={12}
            fontWeight="600"
            fill="#1e293b"
            transform={`rotate(-90 16 ${pad.top + plotH / 2})`}
          >
            {yLabel}
          </text>

          {/* Series */}
          {series.map((s) => {
            const sorted = [...s.points].sort((a, b) => a.x - b.x);
            const pathD = sorted
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${scaleX(p.x)} ${scaleY(p.y)}`)
              .join(' ');
            return (
              <g key={s.name}>
                {s.type !== 'scatter' && sorted.length > 1 && (
                  <path d={pathD} fill="none" stroke={s.color} strokeWidth={2.2} />
                )}
                {sorted.map((p, idx) => {
                  const cx = scaleX(p.x);
                  const cy = scaleY(p.y);
                  return (
                    <g key={idx}>
                      {showErrorBars && p.err ? (
                        <line
                          x1={cx}
                          y1={scaleY(p.y - p.err)}
                          x2={cx}
                          y2={scaleY(p.y + p.err)}
                          stroke={s.color}
                          strokeWidth={1.2}
                        />
                      ) : null}
                      <circle cx={cx} cy={cy} r={3.5} fill={s.color} stroke="#ffffff" strokeWidth={1} />
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Legend */}
          <g transform={`translate(${pad.left + 12}, ${pad.top + 10})`}>
            {series.map((s, idx) => (
              <g key={s.name} transform={`translate(0, ${idx * 16})`}>
                <rect x={0} y={-8} width={10} height={10} rx={2} fill={s.color} />
                <text x={15} y={1} fontSize={10} fill="#1e293b">
                  {s.name}
                </text>
              </g>
            ))}
          </g>
        </svg>
      </div>
    </div>
  );
};
