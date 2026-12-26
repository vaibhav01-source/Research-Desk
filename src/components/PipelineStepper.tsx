import { motion } from 'framer-motion';
import { Check, AlertCircle } from 'lucide-react';
import type { StepId, StepState } from '../types';
import { formatDuration } from '../utils/format';

interface StepMeta {
  id: StepId;
  title: string;
  description: string;
}

const STEP_LIST: StepMeta[] = [
  { id: 'search', title: 'Search', description: 'Finds grounded web sources' },
  { id: 'read', title: 'Read', description: 'Extracts the top article' },
  { id: 'write', title: 'Write', description: 'Drafts the structured report' },
  { id: 'review', title: 'Review', description: 'Critic scores the draft' },
];

interface PipelineStepperProps {
  steps: Record<StepId, StepState>;
  activeElapsedMs: number;
}

export function PipelineStepper({
  steps,
  activeElapsedMs,
}: PipelineStepperProps) {
  return (
    <ol className="relative m-0 list-none p-0" aria-label="Pipeline progress">
      {STEP_LIST.map((step, index) => {
        const state = steps[step.id];
        const isLast = index === STEP_LIST.length - 1;
        const isDone = state.status === 'done';
        const isRunning = state.status === 'running';
        const isError = state.status === 'error';

        const displayDuration = isDone
          ? formatDuration(state.durationMs)
          : isRunning
            ? formatDuration(activeElapsedMs)
            : null;

        return (
          <li
            key={step.id}
            data-step={step.id}
            data-status={state.status}
            className={`relative flex gap-3.5 ${isLast ? '' : 'pb-6'}`}
          >
            {/* Connector track */}
            {!isLast && (
              <div
                aria-hidden="true"
                className="absolute left-[10px] top-[24px] bottom-[4px] w-[2px] overflow-hidden rounded-full bg-line"
              >
                <motion.div
                  initial={false}
                  animate={{ scaleY: isDone ? 1 : 0 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  style={{ transformOrigin: 'top' }}
                  className="h-full w-full bg-accent"
                />
              </div>
            )}

            {/* Step node */}
            <div className="relative mt-0.5 flex h-[22px] w-[22px] shrink-0 items-center justify-center">
              {isRunning && (
                <motion.span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full border-2 border-accent"
                  animate={{ scale: [1, 1.55], opacity: [0.55, 0] }}
                  transition={{
                    duration: 1.4,
                    repeat: Infinity,
                    ease: 'easeOut',
                  }}
                />
              )}

              <motion.span
                initial={false}
                animate={{
                  scale: isDone ? [1, 1.12, 1] : 1,
                }}
                transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
                className={`relative flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 transition-colors duration-200 ${
                  isDone
                    ? 'border-accent bg-accent text-accent-ink'
                    : isRunning
                      ? 'border-accent bg-surface'
                      : isError
                        ? 'border-danger bg-danger text-white'
                        : 'border-line bg-surface'
                }`}
              >
                {isDone && (
                  <motion.span
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 450, damping: 26 }}
                  >
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </motion.span>
                )}
                {isRunning && (
                  <motion.span
                    className="h-2 w-2 rounded-full bg-accent"
                    animate={{ opacity: [0.45, 1, 0.45], scale: [0.85, 1, 0.85] }}
                    transition={{
                      duration: 1.1,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />
                )}
                {isError && (
                  <AlertCircle className="h-3.5 w-3.5" strokeWidth={2.5} />
                )}
              </motion.span>
            </div>

            {/* Step copy */}
            <div className="min-w-0 flex-1 pt-[1px]">
              <div className="flex items-baseline justify-between gap-2">
                <span
                  className={`text-sm font-semibold transition-colors duration-200 ${
                    isRunning || isDone
                      ? 'text-ink'
                      : isError
                        ? 'text-danger'
                        : 'text-muted'
                  }`}
                >
                  {step.title}
                </span>
                {displayDuration && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      isRunning ? 'text-accent' : 'text-muted'
                    }`}
                  >
                    {displayDuration}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[13px] leading-snug text-muted">
                {isError && state.error ? state.error : step.description}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
