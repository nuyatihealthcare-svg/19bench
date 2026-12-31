import React from 'react';
import {
  M17_JOURNAL_PRESETS,
  type M17BlandAltmanResult,
  type M17BoxSummary,
  type M17FigureConfig,
  type M17GroupStatsResult,
  type M17MarkerShape,
  type M17RegressionResult,
} from '../../types/module17';
import { transformColorForMode } from './chartsEngine';

interface Props {
  config: M17FigureConfig;
  experimentId: string;
  provenanceHash: string;
  regression?: M17RegressionResult | null;
  groupStats?: M17GroupStatsResult | null;
  boxSummaries?: M17BoxSummary[];
  blandAltman?: M17BlandAltmanResult | null;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  width?: number;
  height?: number;
  panelLabel?: string;
}

function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  if (Math.abs(hi - lo) < 1e-12) return [lo];
  const stepRaw = (hi - lo) / Math.max(2, count);
  const mag = Math.pow(10, Math.floor(Math.log10(stepRaw)));
  const norm = stepRaw / mag;
  const step = norm <= 1.5 ? mag : norm <= 3 ? 2 * mag : norm <= 7 ? 5 * mag : 10 * mag;
  const start = Math.ceil(lo / step) * step;
  const out: number[] = [];
  for (let v = start; v <= hi + step * 1e-6; v += step) {
    out.push(Number(v.toFixed(6)));
    if (out.length > 14) break;
  }
  return out.length >= 2 ? out : [lo, hi];
}

function fmtTick(v: number): string {
  if (Math.abs(v) >= 1000 || (Math.abs(v) > 0 && Math.abs(v) < 0.01)) return v.toExponential(1);
  return Number.isInteger(v) ? String(v) : Number(v.toFixed(2)).toString();
}

function dashFor(style: 'solid' | 'dashed' | 'dotted'): string | undefined {
  if (style === 'dashed') return '6,4';
  if (style === 'dotted') return '2,3';
  return undefined;
}

function renderMarker(shape: M17MarkerShape, cx: number, cy: number, r: number, fill: string, key: string) {
  if (shape === 'square') {
    return <rect key={key} x={cx - r} y={cy - r} width={r * 2} height={r * 2} fill={fill} stroke="#FFFFFF" strokeWidth={0.8} />;
  }
  if (shape === 'triangle') {
    const pts = `${cx},${cy - r * 1.2} ${cx - r * 1.1},${cy + r} ${cx + r * 1.1},${cy + r}`;
    return <polygon key={key} points={pts} fill={fill} stroke="#FFFFFF" strokeWidth={0.8} />;
  }
  if (shape === 'diamond') {
    const pts = `${cx},${cy - r * 1.25} ${cx + r * 1.15},${cy} ${cx},${cy + r * 1.25} ${cx - r * 1.15},${cy}`;
    return <polygon key={key} points={pts} fill={fill} stroke="#FFFFFF" strokeWidth={0.8} />;
  }
  return <circle key={key} cx={cx} cy={cy} r={r} fill={fill} stroke="#FFFFFF" strokeWidth={0.8} />;
}

export const M17SvgFigure: React.FC<Props> = ({
  config,
  experimentId,
  provenanceHash,
  regression,
  groupStats,
  boxSummaries = [],
  blandAltman,
  svgRef,
  width = 760,
  height = 440,
  panelLabel,
}) => {
  const preset = M17_JOURNAL_PRESETS[config.preset] || M17_JOURNAL_PRESETS.Nature;
  const resolvedFont = config.fontFamilyOverride?.trim() || preset.fontFamily;
  const resolvedBg = config.canvasBg || '#FFFFFF';
  const vis = config.series.filter((s) => s.visible && s.points.length > 0);
  const useBox = config.boxFrame || preset.boxFrame;
  const showDual = config.chartType === 'dual_y' && vis.some((s) => s.axis === 'right');

  const padL = 72;
  const padR = showDual ? 72 : 30;
  const padT = 48;
  const padB = config.showAuditFootnote ? 78 : 58;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const fs = Math.max(8, Math.min(14, config.fontSizePt + 2));

  const tx = (v: number) => (config.logX ? Math.log10(Math.max(1e-6, v)) : v);
  const ty = (v: number) => (config.logY ? Math.log10(Math.max(1e-6, v)) : v);

  const colorOf = (hex: string) => transformColorForMode(hex, config.colorMode);

  // Common axes header/frame renderer
  const renderAxes = (
    xLo: number, xHi: number, yLo: number, yHi: number,
    xTitle: string, yTitle: string,
    y2Bounds?: { lo: number; hi: number; title: string },
    customXLabels?: Array<{ pos: number; label: string }>
  ) => {
    const xTicks = customXLabels ? [] : niceTicks(xLo, xHi, 6);
    const yTicks = niceTicks(yLo, yHi, 5);
    const y2Ticks = y2Bounds ? niceTicks(y2Bounds.lo, y2Bounds.hi, 5) : [];
    const mapX = (val: number) => padL + ((val - xLo) / Math.max(1e-9, xHi - xLo)) * plotW;
    const mapY = (val: number) => padT + plotH - ((val - yLo) / Math.max(1e-9, yHi - yLo)) * plotH;
    const tickLen = preset.tickDir === 'in' ? -5 : 5;

    return (
      <g>
        {config.showGrid && yTicks.map((t, i) => (
          <line key={`gy-${i}`} x1={padL} y1={mapY(t)} x2={padL + plotW} y2={mapY(t)} stroke="#E2E8F0" strokeWidth={0.8} strokeDasharray="3,3" />
        ))}
        {config.showGrid && !customXLabels && xTicks.map((t, i) => (
          <line key={`gx-${i}`} x1={mapX(t)} y1={padT} x2={mapX(t)} y2={padT + plotH} stroke="#E2E8F0" strokeWidth={0.8} strokeDasharray="3,3" />
        ))}
        {/* Axes */}
        <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="#0F172A" strokeWidth={preset.axisWidth} />
        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#0F172A" strokeWidth={preset.axisWidth} />
        {(useBox || showDual) && (
          <line x1={padL + plotW} y1={padT} x2={padL + plotW} y2={padT + plotH} stroke="#0F172A" strokeWidth={preset.axisWidth} />
        )}
        {useBox && (
          <line x1={padL} y1={padT} x2={padL + plotW} y2={padT} stroke="#0F172A" strokeWidth={preset.axisWidth} />
        )}
        {/* X ticks */}
        {customXLabels
          ? customXLabels.map((c, i) => (
              <g key={`cx-${i}`}>
                <line x1={c.pos} y1={padT + plotH} x2={c.pos} y2={padT + plotH + tickLen} stroke="#0F172A" strokeWidth={1} />
                <text x={c.pos} y={padT + plotH + 16} textAnchor="middle" fill="#0F172A" fontSize={fs - 0.5}>{c.label}</text>
              </g>
            ))
          : xTicks.map((t, i) => (
              <g key={`xt-${i}`}>
                <line x1={mapX(t)} y1={padT + plotH} x2={mapX(t)} y2={padT + plotH + tickLen} stroke="#0F172A" strokeWidth={1} />
                <text x={mapX(t)} y={padT + plotH + 16} textAnchor="middle" fill="#0F172A" fontSize={fs - 0.5}>
                  {config.logX ? `10^${fmtTick(t)}` : fmtTick(t)}
                </text>
              </g>
            ))}
        {/* Y ticks */}
        {yTicks.map((t, i) => (
          <g key={`yt-${i}`}>
            <line x1={padL} y1={mapY(t)} x2={padL - tickLen} y2={mapY(t)} stroke="#0F172A" strokeWidth={1} />
            <text x={padL - 8} y={mapY(t) + 3.5} textAnchor="end" fill="#0F172A" fontSize={fs - 0.5}>
              {config.logY ? `10^${fmtTick(t)}` : fmtTick(t)}
            </text>
          </g>
        ))}
        {/* Y2 ticks */}
        {y2Bounds && y2Ticks.map((t, i) => {
          const yPos = padT + plotH - ((t - y2Bounds.lo) / Math.max(1e-9, y2Bounds.hi - y2Bounds.lo)) * plotH;
          return (
            <g key={`y2t-${i}`}>
              <line x1={padL + plotW} y1={yPos} x2={padL + plotW + 5} y2={yPos} stroke="#0F172A" strokeWidth={1} />
              <text x={padL + plotW + 8} y={yPos + 3.5} textAnchor="start" fill="#0F172A" fontSize={fs - 0.5}>{fmtTick(t)}</text>
            </g>
          );
        })}
        {/* Labels */}
        <text x={padL + plotW / 2} y={padT + plotH + 38} textAnchor="middle" fill="#0F172A" fontSize={fs + 0.5} fontWeight={700}>{xTitle}</text>
        <text
          x={18}
          y={padT + plotH / 2}
          textAnchor="middle"
          fill="#0F172A"
          fontSize={fs + 0.5}
          fontWeight={700}
          transform={`rotate(-90, 18, ${padT + plotH / 2})`}
        >
          {yTitle}
        </text>
        {y2Bounds && (
          <text
            x={width - 14}
            y={padT + plotH / 2}
            textAnchor="middle"
            fill="#0F172A"
            fontSize={fs + 0.5}
            fontWeight={700}
            transform={`rotate(90, ${width - 14}, ${padT + plotH / 2})`}
          >
            {y2Bounds.title}
          </text>
        )}
      </g>
    );
  };

  // --- BODY CONTENT BY CHART TYPE ---
  let body: React.ReactNode = null;

  if (config.chartType === 'bland_altman' && blandAltman) {
    const xs = blandAltman.points.map((p) => p.mean);
    const ys = [...blandAltman.points.map((p) => p.diff), blandAltman.upperLoa, blandAltman.lowerLoa];
    const xLo = Math.min(...xs);
    const xHi = Math.max(...xs);
    const ySpan = Math.max(1e-3, Math.max(...ys) - Math.min(...ys));
    const yLo = Math.min(...ys) - ySpan * 0.18;
    const yHi = Math.max(...ys) + ySpan * 0.18;
    const mapX = (v: number) => padL + ((v - xLo) / Math.max(1e-9, xHi - xLo)) * plotW;
    const mapY = (v: number) => padT + plotH - ((v - yLo) / Math.max(1e-9, yHi - yLo)) * plotH;

    body = (
      <g>
        {renderAxes(xLo, xHi, yLo, yHi, 'Mean of Two Methods', 'Difference (Series 1 − Series 2)')}
        <line x1={padL} y1={mapY(blandAltman.bias)} x2={padL + plotW} y2={mapY(blandAltman.bias)} stroke={colorOf('#0284C7')} strokeWidth={1.6} />
        <text x={padL + plotW - 4} y={mapY(blandAltman.bias) - 5} textAnchor="end" fontSize={fs - 1.5} fill={colorOf('#0284C7')} fontWeight={700}>
          Bias: {blandAltman.bias}
        </text>
        <line x1={padL} y1={mapY(blandAltman.upperLoa)} x2={padL + plotW} y2={mapY(blandAltman.upperLoa)} stroke={colorOf('#DC2626')} strokeWidth={1.3} strokeDasharray="5,4" />
        <text x={padL + plotW - 4} y={mapY(blandAltman.upperLoa) - 5} textAnchor="end" fontSize={fs - 1.5} fill={colorOf('#DC2626')} fontWeight={700}>
          +1.96 SD: {blandAltman.upperLoa}
        </text>
        <line x1={padL} y1={mapY(blandAltman.lowerLoa)} x2={padL + plotW} y2={mapY(blandAltman.lowerLoa)} stroke={colorOf('#DC2626')} strokeWidth={1.3} strokeDasharray="5,4" />
        <text x={padL + plotW - 4} y={mapY(blandAltman.lowerLoa) + 12} textAnchor="end" fontSize={fs - 1.5} fill={colorOf('#DC2626')} fontWeight={700}>
          −1.96 SD: {blandAltman.lowerLoa}
        </text>
        {blandAltman.points.map((p, i) => (
          <circle key={`ba-${i}`} cx={mapX(p.mean)} cy={mapY(p.diff)} r={4.5} fill={colorOf('#0F172A')} opacity={0.85} />
        ))}
      </g>
    );
  } else if ((config.chartType === 'bar_sd' || config.chartType === 'box_whisker') && boxSummaries.length > 0) {
    const k = boxSummaries.length;
    const allY = config.chartType === 'bar_sd'
      ? boxSummaries.flatMap((b) => [0, b.mean + b.sd, Math.max(0, b.mean - b.sd)])
      : boxSummaries.flatMap((b) => [b.min, b.max]);
    const yLo = Math.min(0, ...allY);
    const yMaxData = Math.max(1e-3, ...allY);
    const sigHeadroom = config.showSignificance && groupStats?.pairwise?.length ? 0.24 * Math.max(1, yMaxData - yLo) : 0.12 * Math.max(1, yMaxData - yLo);
    const yHi = yMaxData + sigHeadroom;
    const mapY = (v: number) => padT + plotH - ((v - yLo) / Math.max(1e-9, yHi - yLo)) * plotH;
    const slotW = plotW / k;
    const centers = boxSummaries.map((_, i) => padL + slotW * (i + 0.5));

    body = (
      <g>
        {renderAxes(
          0, k, yLo, yHi, 'Groups / Formulations', config.yLabel, undefined,
          boxSummaries.map((b, i) => ({ pos: centers[i], label: b.name.length > 16 ? `${b.name.slice(0, 14)}…` : b.name }))
        )}
        {boxSummaries.map((b, i) => {
          const cx = centers[i];
          const bw = Math.min(62, slotW * 0.52);
          const col = colorOf(b.color);
          if (config.chartType === 'bar_sd') {
            const topY = mapY(b.mean);
            const baseY = mapY(0);
            return (
              <g key={`bar-${b.seriesId}`}>
                <rect x={cx - bw / 2} y={Math.min(topY, baseY)} width={bw} height={Math.max(1, Math.abs(baseY - topY))} fill={col} opacity={0.85} stroke="#0F172A" strokeWidth={0.9} rx={2} />
                {config.showErrorBars && b.sd > 0 && (
                  <g stroke="#0F172A" strokeWidth={1.3}>
                    <line x1={cx} y1={mapY(b.mean + b.sd)} x2={cx} y2={mapY(Math.max(yLo, b.mean - b.sd))} />
                    <line x1={cx - 7} y1={mapY(b.mean + b.sd)} x2={cx + 7} y2={mapY(b.mean + b.sd)} />
                    <line x1={cx - 7} y1={mapY(Math.max(yLo, b.mean - b.sd))} x2={cx + 7} y2={mapY(Math.max(yLo, b.mean - b.sd))} />
                  </g>
                )}
                <text x={cx} y={mapY(b.mean + (config.showErrorBars ? b.sd : 0)) - 6} textAnchor="middle" fontSize={fs - 1.5} fontWeight={700} fill="#0F172A">
                  {b.mean.toFixed(1)}
                </text>
              </g>
            );
          }
          // Box-and-Whisker
          const q1Y = mapY(b.q1);
          const q3Y = mapY(b.q3);
          const medY = mapY(b.median);
          return (
            <g key={`box-${b.seriesId}`}>
              <line x1={cx} y1={mapY(b.max)} x2={cx} y2={q3Y} stroke="#0F172A" strokeWidth={1.2} />
              <line x1={cx} y1={q1Y} x2={cx} y2={mapY(b.min)} stroke="#0F172A" strokeWidth={1.2} />
              <line x1={cx - bw * 0.25} y1={mapY(b.max)} x2={cx + bw * 0.25} y2={mapY(b.max)} stroke="#0F172A" strokeWidth={1.2} />
              <line x1={cx - bw * 0.25} y1={mapY(b.min)} x2={cx + bw * 0.25} y2={mapY(b.min)} stroke="#0F172A" strokeWidth={1.2} />
              <rect x={cx - bw / 2} y={q3Y} width={bw} height={Math.max(2, q1Y - q3Y)} fill={col} opacity={0.45} stroke={col} strokeWidth={1.6} />
              <line x1={cx - bw / 2} y1={medY} x2={cx + bw / 2} y2={medY} stroke="#0F172A" strokeWidth={2} />
            </g>
          );
        })}
        {/* Auto significance brackets (*, **, ***, ns) */}
        {config.showSignificance && groupStats?.pairwise?.slice(0, 3).map((pw, idx) => {
          const x1 = centers[pw.idxA] ?? padL;
          const x2 = centers[pw.idxB] ?? padL;
          const by = padT + 14 + idx * 18;
          return (
            <g key={`sig-${idx}`}>
              <path d={`M ${x1} ${by + 6} L ${x1} ${by} L ${x2} ${by} L ${x2} ${by + 6}`} fill="none" stroke="#0F172A" strokeWidth={1.1} />
              <text x={(x1 + x2) / 2} y={by - 2} textAnchor="middle" fontSize={fs - 1} fontWeight={800} fill={pw.stars === 'ns' ? '#64748B' : '#0F172A'}>
                {pw.stars}
              </text>
            </g>
          );
        })}
      </g>
    );
  } else if (vis.length > 0) {
    // Line+Symbol, Scatter, Stacked Overlay, Dual-Y
    const leftSeries = showDual ? vis.filter((s) => s.axis !== 'right') : vis;
    const rightSeries = showDual ? vis.filter((s) => s.axis === 'right') : [];
    const stackOffset = config.chartType === 'stacked_overlay';

    const allX = vis.flatMap((s) => s.points.map((p) => tx(p.x))).filter(Number.isFinite);
    let xLo = config.xMin != null && Number.isFinite(config.xMin) ? tx(config.xMin) : Math.min(...allX);
    let xHi = config.xMax != null && Number.isFinite(config.xMax) ? tx(config.xMax) : Math.max(...allX);
    if (Math.abs(xHi - xLo) < 1e-6) { xLo -= 1; xHi += 1; }

    const yValsLeft: number[] = [];
    leftSeries.forEach((s, si) => {
      const off = stackOffset ? si * 35 : 0;
      s.points.forEach((p) => {
        yValsLeft.push(ty(p.y + off));
        if (config.showErrorBars && p.err) {
          yValsLeft.push(ty(p.y + off + p.err), ty(p.y + off - p.err));
        }
      });
    });
    if (config.showTrendline && regression?.band?.length) {
      regression.band.forEach((b) => yValsLeft.push(ty(b.lo), ty(b.hi)));
    }
    for (const rl of config.refLines.filter((r) => r.axis === 'y')) yValsLeft.push(ty(rl.value));

    let yLo = config.yMin != null && Number.isFinite(config.yMin) ? ty(config.yMin) : Math.min(...yValsLeft);
    let yHi = config.yMax != null && Number.isFinite(config.yMax) ? ty(config.yMax) : Math.max(...yValsLeft);
    if (Math.abs(yHi - yLo) < 1e-6) { yLo -= 1; yHi += 1; }
    const yPad = (yHi - yLo) * 0.08;
    if (config.yMin == null) yLo -= yPad;
    if (config.yMax == null) yHi += yPad;

    let y2Bounds: { lo: number; hi: number; title: string } | undefined;
    if (rightSeries.length > 0) {
      const rVals = rightSeries.flatMap((s) => s.points.map((p) => p.y));
      const rLo = Math.min(0, ...rVals);
      const rHi = Math.max(1, ...rVals) * 1.1;
      y2Bounds = { lo: rLo, hi: rHi, title: config.y2Label || 'Secondary Y' };
    }

    const mapX = (v: number) => padL + ((tx(v) - xLo) / Math.max(1e-9, xHi - xLo)) * plotW;
    const mapY = (v: number) => padT + plotH - ((ty(v) - yLo) / Math.max(1e-9, yHi - yLo)) * plotH;
    const mapY2 = (v: number) => y2Bounds ? padT + plotH - ((v - y2Bounds.lo) / Math.max(1e-9, y2Bounds.hi - y2Bounds.lo)) * plotH : mapY(v);

    body = (
      <g>
        {renderAxes(xLo, xHi, yLo, yHi, config.xLabel, stackOffset ? `${config.yLabel} (offset)` : config.yLabel, y2Bounds)}

        {/* Reference Lines */}
        {config.refLines.map((rl) => {
          const col = colorOf(rl.color);
          if (rl.axis === 'y') {
            const py = mapY(rl.value);
            return (
              <g key={rl.id}>
                <line x1={padL} y1={py} x2={padL + plotW} y2={py} stroke={col} strokeWidth={1.1} strokeDasharray={dashFor(rl.style)} />
                <text x={padL + plotW - 4} y={py - 4} textAnchor="end" fontSize={fs - 2} fill={col} fontWeight={700}>{rl.label}</text>
              </g>
            );
          }
          const px = mapX(rl.value);
          return (
            <g key={rl.id}>
              <line x1={px} y1={padT} x2={px} y2={padT + plotH} stroke={col} strokeWidth={1.1} strokeDasharray={dashFor(rl.style)} />
              <text x={px + 4} y={padT + 12} fontSize={fs - 2} fill={col} fontWeight={700}>{rl.label}</text>
            </g>
          );
        })}

        {/* Regression 95% CI Band & Line */}
        {config.showTrendline && regression && regression.band.length >= 2 && (
          <g>
            {config.showCiBand && (
              <polygon
                points={[
                  ...regression.band.map((b) => `${mapX(b.x)},${mapY(b.hi)}`),
                  ...[...regression.band].reverse().map((b) => `${mapX(b.x)},${mapY(b.lo)}`),
                ].join(' ')}
                fill={colorOf('#0284C7')}
                opacity={0.14}
              />
            )}
            <polyline
              fill="none"
              stroke={colorOf('#0F172A')}
              strokeWidth={1.5}
              strokeDasharray="6,3"
              points={regression.band.map((b) => `${mapX(b.x)},${mapY(b.yHat)}`).join(' ')}
            />
            <text x={padL + 10} y={padT + 16} fontSize={fs - 1.5} fill="#0F172A" fontWeight={700}>
              {regression.equation} · R² = {regression.r2.toFixed(4)}
              {regression.t90X != null ? ` · t₉₀ = ${regression.t90X}` : ''}
            </text>
          </g>
        )}

        {/* Data Series */}
        {vis.map((s, si) => {
          const col = colorOf(s.color);
          const off = stackOffset && s.axis !== 'right' ? si * 35 : 0;
          const my = showDual && s.axis === 'right' ? mapY2 : (v: number) => mapY(v + off);
          const sortedPts = [...s.points].sort((a, b) => a.x - b.x);
          return (
            <g key={s.id}>
              {config.chartType !== 'scatter' && (
                <polyline
                  fill="none"
                  stroke={col}
                  strokeWidth={s.strokeWidth}
                  strokeDasharray={dashFor(s.lineStyle)}
                  points={sortedPts.map((p) => `${mapX(p.x)},${my(p.y)}`).join(' ')}
                />
              )}
              {sortedPts.map((p, pi) => {
                const px = mapX(p.x);
                const py = my(p.y);
                return (
                  <g key={`${s.id}-${pi}`}>
                    {config.showErrorBars && p.err && p.err > 0 && (
                      <g stroke={col} strokeWidth={1.1}>
                        <line x1={px} y1={my(p.y + p.err)} x2={px} y2={my(p.y - p.err)} />
                        <line x1={px - 4} y1={my(p.y + p.err)} x2={px + 4} y2={my(p.y + p.err)} />
                        <line x1={px - 4} y1={my(p.y - p.err)} x2={px + 4} y2={my(p.y - p.err)} />
                      </g>
                    )}
                    {renderMarker(s.marker, px, py, s.markerSize, col, `m-${s.id}-${pi}`)}
                    {config.showDataLabels && (
                      <text x={px} y={py - s.markerSize - 3} textAnchor="middle" fontSize={fs - 2.5} fill="#0F172A">
                        {p.y.toFixed(1)}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}
      </g>
    );
  } else {
    body = <text x={width / 2} y={height / 2} textAnchor="middle" fill="#64748B" fontSize={13}>No visible data series. Pull a module or paste CSV data.</text>;
  }

  return (
    <svg
      ref={svgRef}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${width} ${height}`}
      style={{ width: '100%', height: 'auto', backgroundColor: resolvedBg === 'transparent' ? 'transparent' : resolvedBg, fontFamily: resolvedFont, display: 'block' }}
    >
      {resolvedBg !== 'transparent' && (
        <rect x={0} y={0} width={width} height={height} fill={resolvedBg} />
      )}
      {panelLabel && (
        <text x={14} y={24} fontSize={16} fontWeight={800} fill="#0F172A">{panelLabel}</text>
      )}
      {/* Title */}
      <text x={width / 2} y={22} textAnchor="middle" fill="#0F172A" fontSize={fs + 3} fontWeight={800}>
        {config.title}
      </text>
      {config.subtitle && (
        <text x={width / 2} y={37} textAnchor="middle" fill="#475569" fontSize={fs - 1}>
          {config.subtitle}
        </text>
      )}

      {body}

      {/* Legend */}
      {config.showLegend && vis.length > 0 && config.chartType !== 'bland_altman' && (
        <g transform={`translate(${padL + 8}, ${padT + 8})`}>
          {vis.slice(0, 5).map((s, i) => {
            const col = colorOf(s.color);
            const lx = 0;
            const ly = i * 16;
            return (
              <g key={`leg-${s.id}`} transform={`translate(${lx}, ${ly})`}>
                <line x1={0} y1={4} x2={16} y2={4} stroke={col} strokeWidth={2} strokeDasharray={dashFor(s.lineStyle)} />
                {renderMarker(s.marker, 8, 4, 3, col, `lm-${s.id}`)}
                <text x={22} y={7.5} fontSize={fs - 1.5} fill="#0F172A" fontWeight={600}>
                  {s.name}{showDual && s.axis === 'right' ? ' (R)' : ''}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* Audit Provenance Footnote */}
      {config.showAuditFootnote && (
        <text x={padL} y={height - 10} fontSize={8.5} fill="#64748B">
          Source: {experimentId} · {config.source.toUpperCase()} · Gate: [{config.dataGate}] · {config.preset} ({config.dpi} DPI) · Hash: {provenanceHash}
        </text>
      )}
    </svg>
  );
};
