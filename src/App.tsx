import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  Download,
  Printer,
  RotateCcw,
  Square,
  Type,
} from 'lucide-react';
import { CriticPanel } from './components/CriticPanel';
import { HistoryDrawer } from './components/HistoryDrawer';
import { MarkdownArticle } from './components/MarkdownArticle';
import { PipelineStepper } from './components/PipelineStepper';
import { SourcesPanel } from './components/SourcesPanel';
import { ThemeToggle } from './components/ThemeToggle';
import type {
  ActiveTab,
  CriticReview,
  ResearchDepth,
  ResearchRecord,
  SSEventPayload,
  SourceLink,
  StepId,
  StepState,
} from './types';
import {
  countWords,
  estimateReadMinutes,
  extractToc,
  formatDuration,
  loadHistory,
  saveHistory,
  slugify,
} from './utils/format';

const EXAMPLE_TOPICS = [
  'Solid-state batteries for electric vehicles in 2026',
  'How small modular nuclear reactors compare to utility solar',
  'Impact of open-weight AI models on enterprise software',
  'Advances in direct air carbon capture cost per ton',
];

const DEPTH_OPTIONS: Array<{ id: ResearchDepth; label: string }> = [
  { id: 'brief', label: 'Brief' },
  { id: 'standard', label: 'Standard' },
  { id: 'deep', label: 'Deep' },
];

const TAB_LIST: Array<{ id: ActiveTab; label: string }> = [
  { id: 'report', label: 'Report' },
  { id: 'review', label: 'Critic review' },
  { id: 'sources', label: 'Sources' },
];

const STEP_LABELS: Record<StepId, string> = {
  search: 'Searching web sources',
  read: 'Reading the top article',
  write: 'Drafting the report',
  review: 'Critic is reviewing',
};

const FONT_SIZES: Array<'sm' | 'md' | 'lg'> = ['sm', 'md', 'lg'];
const THEME_KEY = 'research-desk-theme';

function initialSteps(): Record<StepId, StepState> {
  return {
    search: { status: 'pending' },
    read: { status: 'pending' },
    write: { status: 'pending' },
    review: { status: 'pending' },
  };
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark')
        ? 'dark'
        : 'light';
    }
    return 'light';
  });

  const [topic, setTopic] = useState('');
  const [depth, setDepth] = useState<ResearchDepth>('standard');
  const [activeTab, setActiveTab] = useState<ActiveTab>('report');
  const [fontSize, setFontSize] = useState<'sm' | 'md' | 'lg'>('md');

  const [isRunning, setIsRunning] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusIsError, setStatusIsError] = useState(false);
  const [steps, setSteps] = useState<Record<StepId, StepState>>(initialSteps);
  const [activeStepStartedAt, setActiveStepStartedAt] = useState<number>(0);
  const [activeElapsedMs, setActiveElapsedMs] = useState<number>(0);

  const [currentRecordId, setCurrentRecordId] = useState<string | null>(null);
  const [activeTopic, setActiveTopic] = useState('');
  const [activeDepth, setActiveDepth] = useState<ResearchDepth>('standard');
  const [totalDurationMs, setTotalDurationMs] = useState<number>(0);
  const [searchSummary, setSearchSummary] = useState('');
  const [sources, setSources] = useState<SourceLink[]>([]);
  const [selectedUrl, setSelectedUrl] = useState('');
  const [scrapedContent, setScrapedContent] = useState('');
  const [searchNotice, setSearchNotice] = useState('');
  const [reportMarkdown, setReportMarkdown] = useState('');
  const [critic, setCritic] = useState<CriticReview | null>(null);

  const [history, setHistory] = useState<ResearchRecord[]>(() => loadHistory());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedReport, setCopiedReport] = useState(false);

  const eventSourceRef = useRef<EventSource | null>(null);
  const finishedRef = useRef(false);
  const topicInputRef = useRef<HTMLTextAreaElement | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const runDataRef = useRef<{
    topic: string;
    depth: ResearchDepth;
    searchSummary: string;
    sources: SourceLink[];
    selectedUrl: string;
    scrapedContent: string;
    searchNotice?: string;
    reportMarkdown: string;
    critic: CriticReview | null;
  }>({
    topic: '',
    depth: 'standard',
    searchSummary: '',
    sources: [],
    selectedUrl: '',
    scrapedContent: '',
    searchNotice: undefined,
    reportMarkdown: '',
    critic: null,
  });

  // Sync theme to document root & localStorage
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  // Live timer while running
  useEffect(() => {
    if (!isRunning || !activeStepStartedAt) return;
    const interval = window.setInterval(() => {
      setActiveElapsedMs(Date.now() - activeStepStartedAt);
    }, 200);
    return () => window.clearInterval(interval);
  }, [isRunning, activeStepStartedAt]);

  // Close history drawer on Escape
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && historyOpen) {
        setHistoryOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [historyOpen]);

  // Cleanup EventSource on unmount
  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  const wordCount = useMemo(() => countWords(reportMarkdown), [reportMarkdown]);
  const readMinutes = useMemo(
    () => estimateReadMinutes(reportMarkdown),
    [reportMarkdown]
  );
  const toc = useMemo(() => extractToc(reportMarkdown), [reportMarkdown]);

  function closeStream() {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
  }

  function resetResults() {
    setSteps(initialSteps());
    setActiveElapsedMs(0);
    setTotalDurationMs(0);
    setCurrentRecordId(null);
    setSearchSummary('');
    setSources([]);
    setSelectedUrl('');
    setScrapedContent('');
    setSearchNotice('');
    setReportMarkdown('');
    setCritic(null);
    setStatusMessage('');
    setStatusIsError(false);
  }

  function stopResearch() {
    finishedRef.current = true;
    closeStream();
    setIsRunning(false);
    setActiveStepStartedAt(0);
    setSteps((prev) => {
      const next = { ...prev };
      (Object.keys(next) as StepId[]).forEach((key) => {
        if (next[key].status === 'running') {
          next[key] = { status: 'pending' };
        }
      });
      return next;
    });
    setStatusMessage('Research stopped.');
    setStatusIsError(false);
  }

  function runResearch(overrideTopic?: string, overrideDepth?: ResearchDepth) {
    const trimmed = (overrideTopic ?? topic).trim();
    const chosenDepth = overrideDepth ?? depth;

    if (!trimmed) {
      setStatusMessage('Enter a topic first.');
      setStatusIsError(true);
      topicInputRef.current?.focus();
      return;
    }

    if (overrideTopic !== undefined) {
      setTopic(trimmed);
    }

    closeStream();
    resetResults();
    finishedRef.current = false;
    setIsRunning(true);
    setActiveTopic(trimmed);
    setActiveDepth(chosenDepth);
    setActiveTab('report');
    const started = Date.now();
    setActiveStepStartedAt(started);
    setStatusMessage('Starting research pipeline');
    setStatusIsError(false);

    runDataRef.current = {
      topic: trimmed,
      depth: chosenDepth,
      searchSummary: '',
      sources: [],
      selectedUrl: '',
      scrapedContent: '',
      searchNotice: undefined,
      reportMarkdown: '',
      critic: null,
    };

    const url = `/api/research?topic=${encodeURIComponent(trimmed)}&depth=${encodeURIComponent(chosenDepth)}`;
    const es = new EventSource(url);
    eventSourceRef.current = es;

    es.addEventListener('step', (ev) => {
      const payload = JSON.parse((ev as MessageEvent).data) as SSEventPayload;

      setSteps((prev) => ({
        ...prev,
        [payload.step]: {
          status: payload.status,
          durationMs: payload.durationMs,
        },
      }));

      if (payload.status === 'running') {
        setActiveStepStartedAt(Date.now());
        setActiveElapsedMs(0);
        setStatusMessage(STEP_LABELS[payload.step] || 'Working');
        setStatusIsError(false);
        return;
      }

      if (payload.status === 'done') {
        if (payload.step === 'search') {
          const summary = payload.content ?? '';
          const links = payload.sources ?? [];
          runDataRef.current.searchSummary = summary;
          runDataRef.current.sources = links;
          runDataRef.current.searchNotice = payload.notice;
          setSearchSummary(summary);
          setSources(links);
          setSearchNotice(payload.notice ?? '');
        } else if (payload.step === 'read') {
          const sel = payload.selectedUrl ?? '';
          const notes = payload.content ?? '';
          runDataRef.current.selectedUrl = sel;
          runDataRef.current.scrapedContent = notes;
          setSelectedUrl(sel);
          setScrapedContent(notes);
        } else if (payload.step === 'write') {
          const report = payload.content ?? '';
          runDataRef.current.reportMarkdown = report;
          setReportMarkdown(report);
          setActiveTab('report');
        } else if (payload.step === 'review') {
          if (payload.critic) {
            runDataRef.current.critic = payload.critic;
            setCritic(payload.critic);
          }
        }
      }
    });

    es.addEventListener('complete', (ev) => {
      finishedRef.current = true;
      closeStream();
      setIsRunning(false);
      setActiveStepStartedAt(0);
      let totalMs = 0;
      try {
        const data = JSON.parse((ev as MessageEvent).data || '{}');
        totalMs = Number(data.totalDurationMs) || 0;
      } catch {
        totalMs = 0;
      }
      setTotalDurationMs(totalMs);
      setStatusMessage(
        totalMs > 0
          ? `Complete in ${formatDuration(totalMs)}.`
          : 'Complete. Report and review are ready.'
      );
      setStatusIsError(false);

      const snapshot = runDataRef.current;
      if (snapshot.reportMarkdown) {
        const record: ResearchRecord = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          topic: snapshot.topic,
          depth: snapshot.depth,
          createdAt: Date.now(),
          totalDurationMs: totalMs,
          searchSummary: snapshot.searchSummary,
          sources: snapshot.sources,
          selectedUrl: snapshot.selectedUrl,
          scrapedContent: snapshot.scrapedContent,
          searchNotice: snapshot.searchNotice,
          reportMarkdown: snapshot.reportMarkdown,
          critic: snapshot.critic,
        };
        setCurrentRecordId(record.id);
        setHistory((prev) => {
          const updated = [record, ...prev].slice(0, 15);
          saveHistory(updated);
          return updated;
        });
      }
    });

    es.addEventListener('error', (ev) => {
      const msgEvent = ev as MessageEvent;
      if (msgEvent.data) {
        try {
          const data = JSON.parse(msgEvent.data) as {
            step?: StepId;
            message?: string;
          };
          const errText =
            data.message || 'Something went wrong. Please try again.';
          if (data.step) {
            setSteps((prev) => ({
              ...prev,
              [data.step!]: { status: 'error', error: errText },
            }));
          }
          finishedRef.current = true;
          closeStream();
          setIsRunning(false);
          setActiveStepStartedAt(0);
          setStatusMessage(errText);
          setStatusIsError(true);
          return;
        } catch {
          // Fall through to generic handler
        }
      }

      if (!finishedRef.current) {
        finishedRef.current = true;
        closeStream();
        setIsRunning(false);
        setActiveStepStartedAt(0);
        setStatusMessage(
          'Connection lost. Please check the server and try again.'
        );
        setStatusIsError(true);
      }
    });
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    runResearch();
  }

  function handleTextareaKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      if (!isRunning) runResearch();
    }
  }

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const dir = e.key === 'ArrowRight' ? 1 : -1;
    const nextIdx = (idx + dir + TAB_LIST.length) % TAB_LIST.length;
    setActiveTab(TAB_LIST[nextIdx].id);
    tabRefs.current[nextIdx]?.focus();
  }

  function handleSelectHistory(record: ResearchRecord) {
    if (isRunning) stopResearch();
    setCurrentRecordId(record.id);
    setTopic(record.topic);
    setActiveTopic(record.topic);
    setDepth(record.depth);
    setActiveDepth(record.depth);
    setTotalDurationMs(record.totalDurationMs);
    setSearchSummary(record.searchSummary);
    setSources(record.sources);
    setSelectedUrl(record.selectedUrl);
    setScrapedContent(record.scrapedContent);
    setSearchNotice(record.searchNotice ?? '');
    setReportMarkdown(record.reportMarkdown);
    setCritic(record.critic);
    setSteps({
      search: { status: 'done' },
      read: { status: 'done' },
      write: { status: 'done' },
      review: { status: record.critic ? 'done' : 'pending' },
    });
    setStatusMessage('Loaded from history.');
    setStatusIsError(false);
    setActiveTab('report');
  }

  function handleDeleteHistory(id: string) {
    setHistory((prev) => {
      const updated = prev.filter((item) => item.id !== id);
      saveHistory(updated);
      return updated;
    });
    if (currentRecordId === id) {
      setCurrentRecordId(null);
    }
  }

  function handleClearHistory() {
    setHistory([]);
    saveHistory([]);
    setCurrentRecordId(null);
  }

  async function handleCopyReport() {
    if (!reportMarkdown) return;
    try {
      await navigator.clipboard.writeText(reportMarkdown);
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  }

  function handleDownloadReport() {
    if (!reportMarkdown) return;
    const blob = new Blob([reportMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(activeTopic || topic)}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function cycleFontSize() {
    const idx = FONT_SIZES.indexOf(fontSize);
    setFontSize(FONT_SIZES[(idx + 1) % FONT_SIZES.length]);
  }

  const isWriting = steps.write.status === 'running';
  const isSearching = steps.search.status === 'running';
  const isReading = steps.read.status === 'running';
  const isReviewing = steps.review.status === 'running';

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-canvas text-ink theme-surface lg:grid lg:grid-cols-[340px_1fr]">
        {/* Left Control Rail */}
        <aside className="flex flex-col gap-7 border-b border-line bg-surface px-6 py-7 theme-surface lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto lg:border-r lg:border-b-0 lg:px-7 quiet-scroll">
          {/* Rail Header */}
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="text-[21px] font-bold tracking-tight text-ink whitespace-nowrap">
                Research Desk
              </h1>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted">
                Enter a topic. Four agents search, read, write, and review it
                for you.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setHistoryOpen(true)}
                aria-label="Open research history"
                title="Research history"
                className="relative inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-2.5 text-muted transition-colors duration-150 hover:border-accent/40 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent cursor-pointer"
              >
                <Clock className="h-[16px] w-[16px]" strokeWidth={1.75} />
                {history.length > 0 && (
                  <span className="font-mono text-[11px] font-medium text-ink tabular-nums">
                    {history.length}
                  </span>
                )}
              </button>
              <ThemeToggle
                theme={theme}
                onToggle={() =>
                  setTheme((t) => (t === 'dark' ? 'light' : 'dark'))
                }
              />
            </div>
          </header>

          {/* Topic Form */}
          <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
            <div>
              <div className="mb-1.5 flex items-baseline justify-between">
                <label
                  htmlFor="topic-input"
                  className="text-xs font-semibold text-ink"
                >
                  Research topic
                </label>
                <span className="font-mono text-[11px] text-muted tabular-nums">
                  {topic.length}/300
                </span>
              </div>
              <textarea
                ref={topicInputRef}
                id="topic-input"
                rows={3}
                maxLength={300}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                onKeyDown={handleTextareaKeyDown}
                placeholder="e.g. Solid-state batteries for electric cars"
                className="w-full resize-y rounded-lg border border-line bg-canvas px-3.5 py-2.5 text-[14.5px] leading-snug text-ink placeholder:text-muted/75 transition-colors duration-150 focus:border-accent focus:outline-none"
              />
            </div>

            {/* Depth Segmented Control */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-ink">
                Report depth
              </span>
              <div
                role="radiogroup"
                aria-label="Report depth"
                className="grid grid-cols-3 rounded-lg bg-subtle p-1"
              >
                {DEPTH_OPTIONS.map((opt) => {
                  const active = depth === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setDepth(opt.id)}
                      className={`relative rounded-md py-1.5 text-xs font-medium whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                        active ? 'text-ink' : 'text-muted hover:text-ink'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="depth-pill"
                          transition={{
                            type: 'spring',
                            stiffness: 420,
                            damping: 32,
                          }}
                          className="absolute inset-0 rounded-md bg-surface shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Submit / Stop Button */}
            <div className="flex items-center gap-2 pt-0.5">
              {isRunning ? (
                <button
                  type="button"
                  onClick={stopResearch}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-danger/35 bg-danger-soft px-4 text-sm font-medium text-danger transition-colors duration-150 hover:border-danger/60 whitespace-nowrap cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop run
                </button>
              ) : (
                <motion.button
                  whileTap={{ scale: 0.985 }}
                  type="submit"
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-ink transition-colors duration-150 hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent whitespace-nowrap cursor-pointer"
                >
                  Run research
                  <ArrowRight className="h-4 w-4" strokeWidth={2} />
                </motion.button>
              )}
            </div>
            <p className="text-[11.5px] text-muted">
              Press Ctrl/Cmd + Enter to run
            </p>
          </form>

          {/* Divider */}
          <div className="border-t border-line" />

          {/* Live Pipeline Stepper */}
          <div className="space-y-5">
            <PipelineStepper
              steps={steps}
              activeElapsedMs={activeElapsedMs}
            />

            <AnimatePresence mode="wait">
              {statusMessage && (
                <motion.p
                  key={statusMessage}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                  role="status"
                  aria-live="polite"
                  className={`m-0 text-[13px] leading-snug ${
                    statusIsError ? 'text-danger' : 'text-muted'
                  }`}
                >
                  {statusMessage}
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </aside>

        {/* Main Reading Workspace */}
        <main className="min-w-0 px-5 py-6 sm:px-8 lg:px-12 lg:py-8">
          <div className="mx-auto max-w-4xl">
            {/* Single-row Tabs + Actions Bar */}
            <div className="no-print mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-line">
              <div
                role="tablist"
                aria-label="Research outputs"
                className="flex items-center gap-6"
              >
                {TAB_LIST.map((tab, idx) => {
                  const selected = activeTab === tab.id;
                  const suffix =
                    tab.id === 'review' && critic
                      ? `${critic.score}/10`
                      : tab.id === 'sources' && sources.length > 0
                        ? `${sources.length}`
                        : null;

                  return (
                    <button
                      key={tab.id}
                      ref={(el) => {
                        tabRefs.current[idx] = el;
                      }}
                      type="button"
                      role="tab"
                      id={`tab-${tab.id}`}
                      aria-controls={`panel-${tab.id}`}
                      aria-selected={selected}
                      tabIndex={selected ? 0 : -1}
                      onClick={() => setActiveTab(tab.id)}
                      onKeyDown={(e) => handleTabKeyDown(e, idx)}
                      className={`relative flex items-baseline gap-2 pb-3 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent cursor-pointer ${
                        selected ? 'text-ink' : 'text-muted hover:text-ink'
                      }`}
                    >
                      <span>{tab.label}</span>
                      {suffix && (
                        <span className="font-mono text-[11.5px] text-muted tabular-nums">
                          {suffix}
                        </span>
                      )}
                      {selected && (
                        <motion.span
                          layoutId="tab-underline"
                          transition={{
                            type: 'spring',
                            stiffness: 420,
                            damping: 34,
                          }}
                          className="absolute right-0 -bottom-[1px] left-0 h-[2px] rounded-full bg-accent"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Utility Actions */}
              <div className="flex items-center gap-1.5 pb-2">
                <button
                  type="button"
                  onClick={cycleFontSize}
                  title={`Reading text size: ${fontSize.toUpperCase()}`}
                  aria-label="Change reading text size"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors duration-150 hover:bg-subtle hover:text-ink cursor-pointer"
                >
                  <Type className="h-4 w-4" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={handleCopyReport}
                  disabled={!reportMarkdown}
                  className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent/40 hover:text-accent disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  {copiedReport ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-positive" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadReport}
                  disabled={!reportMarkdown}
                  className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent/40 hover:text-accent disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">.md</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  disabled={!reportMarkdown}
                  title="Print or save as PDF"
                  aria-label="Print report"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-surface text-muted transition-colors duration-150 hover:border-accent/40 hover:text-ink disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Active Panel */}
            <section
              id={`panel-${activeTab}`}
              role="tabpanel"
              aria-labelledby={`tab-${activeTab}`}
              className="print-sheet min-h-[420px] rounded-xl border border-line bg-surface px-6 py-8 theme-surface sm:px-10 sm:py-10"
            >
              <AnimatePresence mode="wait">
                {activeTab === 'report' && (
                  <motion.div
                    key="report"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  >
                    {reportMarkdown ? (
                      <div>
                        {/* Quiet document metadata strip */}
                        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4 text-xs text-muted tabular-nums">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="capitalize font-medium text-ink">
                              {activeDepth} report
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{wordCount.toLocaleString()} words</span>
                            <span aria-hidden="true">·</span>
                            <span>{readMinutes} min read</span>
                            {totalDurationMs > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  Generated in {formatDuration(totalDurationMs)}
                                </span>
                              </>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => runResearch(activeTopic, activeDepth)}
                            disabled={isRunning}
                            className="no-print inline-flex items-center gap-1.5 text-xs font-medium text-accent transition-opacity hover:opacity-80 disabled:opacity-40 cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Re-run
                          </button>
                        </div>

                        {/* Section jump links */}
                        {toc.length > 1 && (
                          <nav
                            aria-label="Report sections"
                            className="no-print mb-7 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs"
                          >
                            {toc.map((item) => (
                              <a
                                key={item.id}
                                href={`#${item.id}`}
                                className="text-muted transition-colors duration-150 hover:text-accent"
                              >
                                {item.text}
                              </a>
                            ))}
                          </nav>
                        )}

                        <MarkdownArticle
                          content={reportMarkdown}
                          fontSize={fontSize}
                        />
                      </div>
                    ) : isRunning || isWriting ? (
                      <div
                        className="space-y-6"
                        aria-busy="true"
                        aria-label="Generating report"
                      >
                        <div className="space-y-2">
                          <p className="text-xs font-medium text-accent">
                            {STEP_LABELS[
                              isWriting
                                ? 'write'
                                : isReading
                                  ? 'read'
                                  : isSearching
                                    ? 'search'
                                    : 'review'
                            ]}
                            …
                          </p>
                          <h2 className="text-xl font-semibold tracking-tight text-ink balance">
                            {activeTopic}
                          </h2>
                        </div>
                        <div className="space-y-3 pt-2">
                          <div className="skeleton-shimmer h-7 w-3/4 rounded-md" />
                          <div className="skeleton-shimmer h-4 w-full rounded" />
                          <div className="skeleton-shimmer h-4 w-11/12 rounded" />
                          <div className="skeleton-shimmer h-4 w-4/5 rounded" />
                        </div>
                        <div className="space-y-3 pt-4">
                          <div className="skeleton-shimmer h-5 w-48 rounded-md" />
                          <div className="skeleton-shimmer h-4 w-full rounded" />
                          <div className="skeleton-shimmer h-4 w-10/12 rounded" />
                          <div className="skeleton-shimmer h-4 w-full rounded" />
                          <div className="skeleton-shimmer h-4 w-2/3 rounded" />
                        </div>
                      </div>
                    ) : (
                      <div className="py-4">
                        <h2 className="text-2xl font-bold tracking-tight text-ink balance sm:text-[28px]">
                          Your report will appear here
                        </h2>
                        <p className="mt-2.5 max-w-xl text-[15px] leading-relaxed text-muted">
                          Enter a research question on the left to dispatch a
                          four-stage pipeline that searches the web, reads the
                          strongest source, drafts a structured report, and
                          scores it with an independent critic.
                        </p>

                        <div className="mt-10 border-t border-line pt-7">
                          <p className="text-xs font-semibold text-muted">
                            Try an example topic
                          </p>
                          <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
                            {EXAMPLE_TOPICS.map((example, idx) => (
                              <motion.button
                                key={example}
                                type="button"
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  duration: 0.28,
                                  delay: idx * 0.05,
                                  ease: [0.16, 1, 0.3, 1],
                                }}
                                onClick={() => runResearch(example)}
                                className="group flex items-start justify-between gap-3 rounded-lg bg-subtle p-4 text-left text-sm font-medium leading-snug text-ink transition-colors duration-150 hover:bg-accent-soft hover:text-accent cursor-pointer"
                              >
                                <span>{example}</span>
                                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent" />
                              </motion.button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}

                {activeTab === 'review' && (
                  <motion.div
                    key="review"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <CriticPanel
                      critic={critic}
                      isLoading={isReviewing}
                      onJumpToReport={() => setActiveTab('report')}
                    />
                  </motion.div>
                )}

                {activeTab === 'sources' && (
                  <motion.div
                    key="sources"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  >
                    <SourcesPanel
                      sources={sources}
                      searchSummary={searchSummary}
                      selectedUrl={selectedUrl}
                      scrapedContent={scrapedContent}
                      searchNotice={searchNotice}
                      isSearching={isSearching}
                      isReading={isReading}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          </div>
        </main>

        {/* Slide-over History Drawer */}
        <HistoryDrawer
          open={historyOpen}
          records={history}
          activeId={currentRecordId}
          onClose={() => setHistoryOpen(false)}
          onSelect={handleSelectHistory}
          onDelete={handleDeleteHistory}
          onClearAll={handleClearHistory}
        />
      </div>
    </MotionConfig>
  );
}
