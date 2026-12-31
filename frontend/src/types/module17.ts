export type M17ChartType =
  | 'line_symbol'
  | 'scatter'
  | 'bar_sd'
  | 'box_whisker'
  | 'stacked_overlay'
  | 'dual_y'
  | 'bland_altman';

export type M17JournalPreset = 'Nature' | 'ACS' | 'Elsevier' | 'IEEE' | 'Minimal';

export type M17DataSource =
  | 'm16_dissolution'
  | 'm15_batches'
  | 'm14_sweep'
  | 'm13_psd'
  | 'm12_dsc'
  | 'm11_ftir'
  | 'm9_uvvis'
  | 'custom_csv';

export type M17ColorMode = 'normal' | 'deuteranopia' | 'grayscale';

export type M17MarkerShape = 'circle' | 'square' | 'triangle' | 'diamond';

export type M17LineStyle = 'solid' | 'dashed' | 'dotted';

export type M17DataGate = 'CALIBRATED' | 'SIMULATED' | 'EXPERIMENTAL' | 'CUSTOM_CSV';

export type M17PanelLayout = '1x2' | '2x2' | '1+2';

export type M17UiTheme = 'paper' | 'dark' | 'contrast';

export type M17CanvasBg = '#FFFFFF' | '#FFFDF7' | 'transparent';

export type M17AspectPreset = '16:9' | '4:3' | '2:1';

export interface M17Point {
  x: number;
  y: number;
  err?: number; // SD or SEM if available
  label?: string;
}

export interface M17Series {
  id: string;
  name: string;
  color: string;
  lineStyle: M17LineStyle;
  marker: M17MarkerShape;
  strokeWidth: number;
  markerSize: number;
  visible: boolean;
  axis: 'left' | 'right';
  points: M17Point[];
}

export interface M17RefLine {
  id: string;
  axis: 'x' | 'y';
  value: number;
  label: string;
  color: string;
  style: 'dashed' | 'dotted' | 'solid';
}

export interface M17BoxSummary {
  seriesId: string;
  name: string;
  color: string;
  n: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  mean: number;
  sd: number;
}

export interface M17RegressionResult {
  seriesName: string;
  slope: number;
  intercept: number;
  r2: number;
  adjR2: number;
  rmse: number;
  n: number;
  t90X: number | null; // X at which y crosses 90% of initial / spec limit (ICH Q1A)
  equation: string;
  band: Array<{ x: number; yHat: number; lo: number; hi: number }>;
}

export interface M17PairwiseComparison {
  groupA: string;
  groupB: string;
  idxA: number;
  idxB: number;
  meanDiff: number;
  tStat: number;
  df: number;
  pRaw: number;
  pAdj: number;
  stars: '***' | '**' | '*' | 'ns';
}

export interface M17GroupStatsResult {
  test: 'none' | 'welch_t' | 'one_way_anova';
  groupCount: number;
  fStat?: number;
  df1?: number;
  df2?: number;
  pValue?: number;
  stars?: '***' | '**' | '*' | 'ns';
  pairwise: M17PairwiseComparison[];
  note: string;
}

export interface M17BlandAltmanResult {
  bias: number;
  sdDiff: number;
  upperLoa: number;
  lowerLoa: number;
  n: number;
  points: Array<{ mean: number; diff: number; x: number }>;
}

export interface M17PreflightCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
  fixable?: boolean;
}

export interface M17PresetSpec {
  id: M17JournalPreset;
  label: string;
  singleColMm: number;
  doubleColMm: number;
  fontFamily: string;
  axisWidth: number;
  boxFrame: boolean;
  tickDir: 'in' | 'out';
  showGridDefault: boolean;
  palette: string[];
  description: string;
}

export interface M17FigureConfig {
  title: string;
  subtitle: string;
  xLabel: string;
  yLabel: string;
  y2Label: string;
  chartType: M17ChartType;
  preset: M17JournalPreset;
  source: M17DataSource;
  dataGate: M17DataGate;
  colorMode: M17ColorMode;
  colWidth: 'single' | 'double';
  dpi: 150 | 300 | 600;
  fontSizePt: number;
  logX: boolean;
  logY: boolean;
  showGrid: boolean;
  showLegend: boolean;
  showErrorBars: boolean;
  showTrendline: boolean;
  showCiBand: boolean;
  showSignificance: boolean;
  showDataLabels: boolean;
  showAuditFootnote: boolean;
  boxFrame: boolean;
  xMin?: number;
  xMax?: number;
  yMin?: number;
  yMax?: number;
  series: M17Series[];
  refLines: M17RefLine[];
  customCsv: string;
  canvasBg?: M17CanvasBg;
  fontFamilyOverride?: string;
  aspectPreset?: M17AspectPreset;
}

export interface M17SavedFigure {
  figId: string;
  label: string;
  config: M17FigureConfig;
  provenanceHash: string;
  caption: string;
  savedAt: string;
}

export interface Module17Assessment {
  version: number;
  activeTab: 'studio' | 'stats' | 'preflight' | 'composer';
  uiTheme?: M17UiTheme;
  activeFigure: M17FigureConfig;
  savedFigures: M17SavedFigure[];
  composerLayout: M17PanelLayout;
  composerSlots: Array<string | null>; // figIds for A, B, C, D
  composerTitle: string;
  updatedAt: string;
}

export const M17_JOURNAL_PRESETS: Record<M17JournalPreset, M17PresetSpec> = {
  Nature: {
    id: 'Nature',
    label: 'Nature / Science',
    singleColMm: 89,
    doubleColMm: 183,
    fontFamily: 'Arial, Helvetica, sans-serif',
    axisWidth: 1.25,
    boxFrame: false,
    tickDir: 'out',
    showGridDefault: false,
    palette: ['#0072B2', '#D55E00', '#009E73', '#CC79A7', '#E69F00', '#56B4E9', '#334155'],
    description: 'Okabe-Ito colorblind-safe palette, open L-axis, outward ticks, 89/183 mm.',
  },
  ACS: {
    id: 'ACS',
    label: 'ACS Publications',
    singleColMm: 84,
    doubleColMm: 178,
    fontFamily: 'Helvetica, Arial, sans-serif',
    axisWidth: 1.6,
    boxFrame: true,
    tickDir: 'in',
    showGridDefault: false,
    palette: ['#1D4ED8', '#DC2626', '#059669', '#7C3AED', '#EA580C', '#0F172A', '#0D9488'],
    description: 'High-contrast Origin box frame, inward ticks, heavy 1.6 pt axes, 84/178 mm.',
  },
  Elsevier: {
    id: 'Elsevier',
    label: 'Elsevier / Pharmaceutics',
    singleColMm: 90,
    doubleColMm: 190,
    fontFamily: 'Arial, Liberation Sans, sans-serif',
    axisWidth: 1.35,
    boxFrame: true,
    tickDir: 'out',
    showGridDefault: false,
    palette: ['#0284C7', '#E11D48', '#10B981', '#D97706', '#6366F1', '#475569', '#0E7490'],
    description: 'Clean pharmaceutics journal styling, print-safe contrast, 90/190 mm.',
  },
  IEEE: {
    id: 'IEEE',
    label: 'IEEE Transactions',
    singleColMm: 89,
    doubleColMm: 181,
    fontFamily: 'Times New Roman, Georgia, serif',
    axisWidth: 1.15,
    boxFrame: true,
    tickDir: 'in',
    showGridDefault: true,
    palette: ['#1E3A8A', '#B91C1C', '#15803D', '#6D28D9', '#B45309', '#374151', '#0369A1'],
    description: 'Classic serif typography with subtle major gridlines, 89/181 mm.',
  },
  Minimal: {
    id: 'Minimal',
    label: 'Minimal / Deck',
    singleColMm: 120,
    doubleColMm: 220,
    fontFamily: 'Inter, system-ui, sans-serif',
    axisWidth: 1.1,
    boxFrame: false,
    tickDir: 'out',
    showGridDefault: true,
    palette: ['#0EA5E9', '#F97316', '#22C55E', '#A855F7', '#EF4444', '#64748B', '#14B8A6'],
    description: 'Airy presentation style for lab meetings, posters & thesis defense slides.',
  },
};

export const M17_SOURCE_META: Record<M17DataSource, { label: string; short: string; badge: string }> = {
  m16_dissolution: { label: 'M16 Dissolution (Test vs Ref)', short: 'M16 Diss.', badge: 'EXPERIMENTAL' },
  m15_batches: { label: 'M15 Saved Batches (DIS-#)', short: 'M15 Batches', badge: 'SIMULATED' },
  m14_sweep: { label: 'M14 Sensitivity Sweep', short: 'M14 Sweep', badge: 'SIMULATED' },
  m13_psd: { label: 'M13 Particle Size (PSD)', short: 'M13 PSD', badge: 'SIMULATED' },
  m12_dsc: { label: 'M12 DSC Thermogram', short: 'M12 DSC', badge: 'SIMULATED' },
  m11_ftir: { label: 'M11 FTIR Spectrum', short: 'M11 FTIR', badge: 'SIMULATED' },
  m9_uvvis: { label: 'M9 UV-Vis Calibration', short: 'M9 UV-Vis', badge: 'CALIBRATED' },
  custom_csv: { label: 'Custom CSV / TSV Data', short: 'CSV', badge: 'CUSTOM_CSV' },
};
