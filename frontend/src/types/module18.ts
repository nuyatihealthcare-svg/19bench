export type M18TableSource =
  | 'experiment_summary'
  | 'm16_dissolution'
  | 'm16_kinetics'
  | 'm15_batches'
  | 'm14_formulation'
  | 'm13_psd'
  | 'm12_dsc'
  | 'm11_ftir'
  | 'm17_figures'
  | 'm9_uvvis'
  | 'custom_csv';

export type M18TableStyle = 'three_line' | 'grid' | 'striped' | 'compact' | 'nature';

export type M18UiTheme = 'paper' | 'dark' | 'contrast';

export type M18DataGate = 'EXPERIMENTAL' | 'CALIBRATED' | 'SIMULATED' | 'MIXED' | 'CUSTOM_CSV';

export interface M18TableData {
  source: M18TableSource;
  title: string;
  caption: string;
  footnote: string;
  dataGate: M18DataGate;
  columns: string[];
  rows: Array<Array<string | number>>;
  hiddenCols: string[];
}

export interface M18SavedTable {
  tableId: string;
  label: string;
  data: M18TableData;
  style: M18TableStyle;
  provenanceHash: string;
  savedAt: string;
}

export interface Module18Assessment {
  version: number;
  activeTab: 'builder' | 'graph' | 'saved';
  uiTheme: M18UiTheme;
  style: M18TableStyle;
  decimals: 'auto' | 0 | 1 | 2 | 3 | 4;
  showSummaryRow: boolean;
  showRowNumbers: boolean;
  showProvenanceFooter: boolean;
  activeTable: M18TableData;
  savedTables: M18SavedTable[];
  customCsv: string;
  graphType: 'bar' | 'line';
  graphXCol: number;
  graphYCol: number;
  updatedAt: string;
}

export const M18_SOURCE_META: Record<M18TableSource, { short: string; label: string; gate: M18DataGate }> = {
  experiment_summary: { short: 'Summary (M1–M17)', label: 'Executive Cross-Module Summary', gate: 'MIXED' },
  m16_dissolution: { short: 'M16 Profile', label: 'M16 Dissolution Profile Table', gate: 'EXPERIMENTAL' },
  m16_kinetics: { short: 'M16 Kinetics', label: 'M16 6-Model Release Kinetics', gate: 'EXPERIMENTAL' },
  m15_batches: { short: 'M15 Batches', label: 'M15 Saved Bridge Batches (DIS-#)', gate: 'SIMULATED' },
  m14_formulation: { short: 'M14 Formula', label: 'M14 Formulation & CQAs', gate: 'SIMULATED' },
  m13_psd: { short: 'M13 PSD', label: 'M13 Particle Size & Powder QC', gate: 'SIMULATED' },
  m12_dsc: { short: 'M12 DSC', label: 'M12 DSC Thermal Summary', gate: 'SIMULATED' },
  m11_ftir: { short: 'M11 FTIR', label: 'M11 FTIR Functional Bands', gate: 'SIMULATED' },
  m9_uvvis: { short: 'M9 UV-Vis', label: 'M9 Calibration Standards', gate: 'CALIBRATED' },
  m17_figures: { short: 'M17 Figures', label: 'M17 Saved Figure Manifest', gate: 'MIXED' },
  custom_csv: { short: 'Custom CSV', label: 'Custom CSV / TSV Table', gate: 'CUSTOM_CSV' },
};

export const M18_STYLE_META: Record<M18TableStyle, { label: string; desc: string }> = {
  three_line: { label: '3-Line Booktabs', desc: 'ACS / Nature / Elsevier classic publication rules' },
  grid: { label: 'Full Grid', desc: 'All cell borders visible for QA / regulatory SOPs' },
  striped: { label: 'Zebra Striped', desc: 'Alternating row tint for fast visual scanning' },
  compact: { label: 'Compact Dossier', desc: 'Dense padding for CMC / thesis appendices' },
  nature: { label: 'Nature Minimal', desc: 'Clean hairline dividers & bold uppercase headers' },
};
