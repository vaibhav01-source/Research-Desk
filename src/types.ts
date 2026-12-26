export type StepId = 'search' | 'read' | 'write' | 'review';

export type StepStatus = 'pending' | 'running' | 'done' | 'error';

export type ResearchDepth = 'brief' | 'standard' | 'deep';

export type ActiveTab = 'report' | 'review' | 'sources';

export interface SourceLink {
  url: string;
  title: string;
  domain?: string;
}

export interface CriticReview {
  score: number;
  strengths: string[];
  improvements: string[];
  verdict: string;
  rawMarkdown: string;
}

export interface StepState {
  status: StepStatus;
  durationMs?: number;
  startedAt?: number;
  error?: string;
}

export interface ResearchRecord {
  id: string;
  topic: string;
  depth: ResearchDepth;
  createdAt: number;
  totalDurationMs: number;
  searchSummary: string;
  sources: SourceLink[];
  selectedUrl: string;
  scrapedContent: string;
  reportMarkdown: string;
  critic: CriticReview | null;
  searchNotice?: string;
}

export interface SSEventPayload {
  step: StepId;
  status: StepStatus;
  content?: string;
  sources?: SourceLink[];
  selectedUrl?: string;
  critic?: CriticReview;
  durationMs?: number;
  message?: string;
  notice?: string;
}
