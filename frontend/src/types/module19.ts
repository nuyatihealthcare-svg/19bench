export type M19UiTheme = 'paper' | 'dark' | 'contrast';

export type M19Tab = 'snippets' | 'proposal' | 'viva' | 'notes' | 'export';

export type M19SnippetSection = 'abstract' | 'methods' | 'results' | 'limitations';

export interface M19Snippet {
  id: M19SnippetSection;
  title: string;
  subtitle: string;
  body: string;
  gateTag: string;
}

export interface M19ProposalSection {
  id: string;
  title: string;
  subtitle: string;
  defaultBody: string;
}

export interface M19VivaItem {
  id: string;
  topic: string;
  trigger: string;
  question: string;
  suggestedAnswer: string;
}

export interface M19ModuleReadiness {
  stepId: number;
  label: string;
  phase: 'Discovery' | 'Formulation' | 'Analytical' | 'Release' | 'Reporting';
  populated: boolean;
  detail: string;
}

export interface Module19Assessment {
  version: number;
  activeTab: M19Tab;
  uiTheme: M19UiTheme;
  pinnedNoteIds: string[];
  vivaAnswers: Record<string, string>;
  proposalOverrides?: Record<string, string>;
  proposalDurationWeeks?: number;
  proposalBudgetNote?: string;
  authorName: string;
  institution: string;
  targetJournal: string;
  brandingLogoDataUrl?: string;
  brandingLogoName?: string;
  brandingTagline?: string;
  updatedAt: string;
}
