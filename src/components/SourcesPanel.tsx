import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, ExternalLink, FileText, Globe, Info } from 'lucide-react';
import { useState } from 'react';
import type { SourceLink } from '../types';
import { MarkdownArticle } from './MarkdownArticle';

interface SourcesPanelProps {
  sources: SourceLink[];
  searchSummary: string;
  selectedUrl: string;
  scrapedContent: string;
  searchNotice?: string;
  isSearching: boolean;
  isReading: boolean;
}

export function SourcesPanel({
  sources,
  searchSummary,
  selectedUrl,
  scrapedContent,
  searchNotice,
  isSearching,
  isReading,
}: SourcesPanelProps) {
  const [openSearch, setOpenSearch] = useState(true);
  const [openRead, setOpenRead] = useState(true);

  const hasAnyContent =
    sources.length > 0 || searchSummary || scrapedContent || isSearching || isReading;

  if (!hasAnyContent) {
    return (
      <div className="flex min-h-[260px] flex-col items-start justify-center">
        <p className="text-lg font-medium text-ink">Sources collect here</p>
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
          As the search and reader agents run, grounded web links, search
          notes, and extracted article details appear here automatically.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {searchNotice && (
        <div
          role="note"
          className="flex items-start gap-3 rounded-lg bg-caution-soft px-4 py-3 text-[13px] leading-relaxed text-ink"
        >
          <Info
            className="mt-0.5 h-4 w-4 shrink-0 text-caution"
            strokeWidth={1.85}
          />
          <span>{searchNotice}</span>
        </div>
      )}

      {/* Grounded URL links */}
      <section>
        <div className="flex items-baseline justify-between gap-4 pb-3 border-b border-line">
          <h3 className="text-sm font-semibold text-ink">Web references</h3>
          <span className="font-mono text-xs text-muted tabular-nums">
            {sources.length} {sources.length === 1 ? 'source' : 'sources'}
          </span>
        </div>

        {isSearching && sources.length === 0 ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="skeleton-shimmer h-[72px] rounded-lg"
              />
            ))}
          </div>
        ) : sources.length > 0 ? (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {sources.map((src, idx) => {
              const isPrimaryRead = src.url === selectedUrl;
              return (
                <motion.li
                  key={src.url}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.28,
                    delay: idx * 0.04,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                >
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex h-full flex-col justify-between rounded-lg bg-subtle p-3.5 transition-colors duration-150 hover:bg-accent-soft"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="line-clamp-2 text-sm font-medium leading-snug text-ink group-hover:text-accent">
                        {src.title}
                      </span>
                      <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-accent" />
                    </div>
                    <div className="mt-2.5 flex items-center gap-2 text-xs text-muted">
                      <Globe className="h-3 w-3 shrink-0" />
                      <span className="truncate">{src.domain || src.url}</span>
                      {isPrimaryRead && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="whitespace-nowrap font-medium text-accent">
                            Deep read
                          </span>
                        </>
                      )}
                    </div>
                  </a>
                </motion.li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted">
            No external citation links were returned for this run.
          </p>
        )}
      </section>

      {/* Expandable Search Notes */}
      {(searchSummary || isSearching) && (
        <section className="border-t border-line pt-5">
          <button
            type="button"
            onClick={() => setOpenSearch((v) => !v)}
            aria-expanded={openSearch}
            className="flex w-full items-center justify-between gap-3 py-1 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
              <Globe className="h-4 w-4 text-accent" strokeWidth={1.75} />
              Search synthesis
            </span>
            <ChevronDown
              className={`h-4 w-4 text-muted transition-transform duration-200 ${
                openSearch ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatePresence initial={false}>
            {openSearch && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="pt-4">
                  {isSearching ? (
                    <div className="space-y-2.5">
                      <div className="skeleton-shimmer h-3.5 w-full rounded" />
                      <div className="skeleton-shimmer h-3.5 w-11/12 rounded" />
                      <div className="skeleton-shimmer h-3.5 w-3/4 rounded" />
                    </div>
                  ) : (
                    <MarkdownArticle content={searchSummary} fontSize="sm" />
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* Expandable Scraped Page Notes */}
      {(scrapedContent || isReading) && (
        <section className="border-t border-line pt-5">
          <button
            type="button"
            onClick={() => setOpenRead((v) => !v)}
            aria-expanded={openRead}
            className="flex w-full items-center justify-between gap-3 py-1 text-left cursor-pointer"
          >
            <span className="flex items-center gap-2 text-sm font-semibold text-ink">
              <FileText className="h-4 w-4 text-accent" strokeWidth={1.75} />
              Deep-read notes
            </span>
            <ChevronDown
              className={`h-4 w-4 text-muted transition-transform duration-200 ${
                openRead ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatePresence initial={false}>
            {openRead && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                className="overflow-hidden"
              >
                <div className="pt-4">
                  {selectedUrl && (
                    <p className="mb-3 text-xs text-muted">
                      Source page:{' '}
                      <a
                        href={selectedUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-accent underline underline-offset-2"
                      >
                        {selectedUrl}
                      </a>
                    </p>
                  )}
                  {isReading ? (
                    <div className="space-y-2.5">
                      <div className="skeleton-shimmer h-3.5 w-full rounded" />
                      <div className="skeleton-shimmer h-3.5 w-10/12 rounded" />
                      <div className="skeleton-shimmer h-3.5 w-4/5 rounded" />
                    </div>
                  ) : (
                    <MarkdownArticle content={scrapedContent} fontSize="sm" />
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>
      )}
    </div>
  );
}
