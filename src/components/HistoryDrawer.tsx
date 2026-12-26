import { AnimatePresence, motion } from 'framer-motion';
import { Clock, Trash2, X } from 'lucide-react';
import type { ResearchRecord } from '../types';
import { formatDuration, formatRelativeTime } from '../utils/format';

interface HistoryDrawerProps {
  open: boolean;
  records: ResearchRecord[];
  activeId: string | null;
  onClose: () => void;
  onSelect: (record: ResearchRecord) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

export function HistoryDrawer({
  open,
  records,
  activeId,
  onClose,
  onSelect,
  onDelete,
  onClearAll,
}: HistoryDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            aria-hidden="true"
            className="fixed inset-0 z-40 bg-black/35 backdrop-blur-[2px]"
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Research history"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-sm flex-col border-l border-line bg-surface theme-surface"
          >
            <div className="flex items-center justify-between border-b border-line px-6 py-4">
              <div>
                <h2 className="text-base font-semibold text-ink">History</h2>
                <p className="text-xs text-muted">
                  Saved locally in your browser
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close history"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted transition-colors hover:bg-subtle hover:text-ink cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="quiet-scroll flex-1 overflow-y-auto px-4 py-4">
              {records.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-4 py-16 text-center">
                  <Clock className="h-6 w-6 text-muted" strokeWidth={1.5} />
                  <p className="mt-3 text-sm font-medium text-ink">
                    No saved reports yet
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    Completed research runs will be stored here so you can
                    revisit or export them anytime.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {records.map((rec) => {
                    const isSelected = rec.id === activeId;
                    return (
                      <li
                        key={rec.id}
                        className={`group relative rounded-lg transition-colors duration-150 ${
                          isSelected
                            ? 'bg-accent-soft'
                            : 'bg-subtle/70 hover:bg-subtle'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onSelect(rec);
                            onClose();
                          }}
                          className="w-full px-3.5 py-3 pr-10 text-left cursor-pointer"
                        >
                          <p className="line-clamp-2 text-sm font-medium leading-snug text-ink">
                            {rec.topic}
                          </p>
                          <div className="mt-1.5 flex items-center gap-2 text-xs text-muted tabular-nums">
                            <span className="capitalize">{rec.depth}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatRelativeTime(rec.createdAt)}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDuration(rec.totalDurationMs)}</span>
                            {rec.critic && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono font-medium text-accent">
                                  {rec.critic.score}/10
                                </span>
                              </>
                            )}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDelete(rec.id)}
                          aria-label={`Delete ${rec.topic}`}
                          className="absolute right-2 top-3 inline-flex h-7 w-7 items-center justify-center rounded-md text-muted opacity-0 transition-opacity duration-150 hover:bg-danger-soft hover:text-danger focus-visible:opacity-100 group-hover:opacity-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {records.length > 0 && (
              <div className="border-t border-line px-6 py-3.5">
                <button
                  type="button"
                  onClick={onClearAll}
                  className="text-xs font-medium text-muted transition-colors hover:text-danger cursor-pointer"
                >
                  Clear all history
                </button>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
