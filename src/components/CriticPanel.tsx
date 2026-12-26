import { motion } from 'framer-motion';
import { Check, CheckCircle2, Copy, ArrowUpRight, AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import type { CriticReview } from '../types';

interface CriticPanelProps {
  critic: CriticReview | null;
  isLoading: boolean;
  onJumpToReport: () => void;
}

export function CriticPanel({
  critic,
  isLoading,
  onJumpToReport,
}: CriticPanelProps) {
  const [copied, setCopied] = useState(false);

  if (isLoading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Critic reviewing report">
        <div className="flex items-center gap-6">
          <div className="skeleton-shimmer h-20 w-20 rounded-full" />
          <div className="flex-1 space-y-2.5">
            <div className="skeleton-shimmer h-4 w-32 rounded" />
            <div className="skeleton-shimmer h-5 w-4/5 rounded" />
            <div className="skeleton-shimmer h-2 w-full max-w-sm rounded-full" />
          </div>
        </div>
        <div className="grid gap-6 pt-4 md:grid-cols-2">
          <div className="space-y-3">
            <div className="skeleton-shimmer h-4 w-28 rounded" />
            <div className="skeleton-shimmer h-3.5 w-full rounded" />
            <div className="skeleton-shimmer h-3.5 w-5/6 rounded" />
            <div className="skeleton-shimmer h-3.5 w-4/5 rounded" />
          </div>
          <div className="space-y-3">
            <div className="skeleton-shimmer h-4 w-36 rounded" />
            <div className="skeleton-shimmer h-3.5 w-full rounded" />
            <div className="skeleton-shimmer h-3.5 w-5/6 rounded" />
            <div className="skeleton-shimmer h-3.5 w-3/4 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (!critic) {
    return (
      <div className="flex min-h-[260px] flex-col items-start justify-center">
        <p className="text-lg font-medium text-ink">
          Editorial critique appears here
        </p>
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-muted">
          After the report is drafted, an independent critic evaluates its
          grounding, clarity, and coverage, scoring it out of 10 with concrete
          next steps.
        </p>
      </div>
    );
  }

  const scorePct = Math.max(0, Math.min(100, critic.score * 10));
  const tone =
    critic.score >= 8
      ? {
          label: 'Strong draft',
          textClass: 'text-positive',
          barColor: 'var(--positive)',
        }
      : critic.score >= 6
        ? {
            label: 'Solid with gaps',
            textClass: 'text-accent',
            barColor: 'var(--accent)',
          }
        : {
            label: 'Needs revision',
            textClass: 'text-caution',
            barColor: 'var(--caution)',
          };

  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - scorePct / 100);

  async function handleCopy() {
    if (!critic) return;
    try {
      await navigator.clipboard.writeText(critic.rawMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div className="space-y-8">
      {/* Score & verdict header */}
      <div className="flex flex-col gap-6 pb-8 border-b border-line sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-6">
          <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
            <svg
              viewBox="0 0 88 88"
              className="h-24 w-24 -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="44"
                cy="44"
                r={radius}
                fill="none"
                stroke="var(--line)"
                strokeWidth="6"
              />
              <motion.circle
                cx="44"
                cy="44"
                r={radius}
                fill="none"
                stroke={tone.barColor}
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: dashOffset }}
                transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-2xl font-semibold leading-none text-ink tabular-nums">
                {critic.score}
              </span>
              <span className="mt-0.5 font-mono text-[11px] text-muted tabular-nums">
                / 10
              </span>
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-medium text-muted">
              <span className={tone.textClass}>{tone.label}</span>
              <span aria-hidden="true">·</span>
              <span>Editorial assessment</span>
            </div>
            <p className="mt-1.5 max-w-xl font-serif text-lg leading-snug text-ink balance">
              {critic.verdict}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors duration-150 hover:border-accent/40 hover:text-accent cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-positive" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy review
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onJumpToReport}
            className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-lg bg-subtle px-3 text-xs font-medium text-ink transition-colors duration-150 hover:text-accent cursor-pointer"
          >
            Back to report
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Strengths & improvements */}
      <div className="grid gap-8 md:grid-cols-2">
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
        >
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <CheckCircle2 className="h-4 w-4 text-positive" strokeWidth={1.75} />
            Strengths
          </h3>
          <ul className="mt-4 space-y-3.5">
            {critic.strengths.map((item, idx) => (
              <li
                key={idx}
                className="flex gap-3 text-[15px] leading-relaxed text-ink/90"
              >
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-positive" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
        >
          <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <AlertTriangle className="h-4 w-4 text-caution" strokeWidth={1.75} />
            Areas to improve
          </h3>
          <ul className="mt-4 space-y-3.5">
            {critic.improvements.map((item, idx) => (
              <li
                key={idx}
                className="flex gap-3 text-[15px] leading-relaxed text-ink/90"
              >
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-caution" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </motion.section>
      </div>
    </div>
  );
}
