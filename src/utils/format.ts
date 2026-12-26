import type { ResearchRecord } from '../types';

export function slugify(text: string): string {
  return (
    text
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 56) || 'research-report'
  );
}

export function formatDuration(ms?: number): string {
  if (!ms || ms < 100) return '0s';
  const seconds = ms / 1000;
  if (seconds < 60) {
    return seconds < 10 ? `${seconds.toFixed(1)}s` : `${Math.round(seconds)}s`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = Math.round(seconds % 60);
  return `${mins}m ${rem}s`;
}

export function countWords(markdown: string): number {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[#>*_`~|-]/g, ' ')
    .trim();
  if (!plain) return 0;
  return plain.split(/\s+/).length;
}

export function estimateReadMinutes(markdown: string): number {
  const words = countWords(markdown);
  return Math.max(1, Math.round(words / 220));
}

export function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

export interface TocItem {
  id: string;
  text: string;
  level: 2 | 3;
}

export function extractToc(markdown: string): TocItem[] {
  const items: TocItem[] = [];
  const lines = markdown.split('\n');
  let inCode = false;

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      continue;
    }
    if (inCode) continue;
    const match = /^(#{2})\s+(.+)$/.exec(line.trim());
    if (match) {
      const clean = match[2].replace(/[*_`[\]]/g, '').trim();
      if (clean) {
        items.push({ id: headingId(clean), text: clean, level: 2 });
      }
    }
  }
  return items;
}

export function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

const HISTORY_KEY = 'research-desk-history-v1';
const MAX_HISTORY = 15;

export function loadHistory(): ResearchRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(records: ResearchRecord[]): void {
  try {
    localStorage.setItem(
      HISTORY_KEY,
      JSON.stringify(records.slice(0, MAX_HISTORY))
    );
  } catch {
    // Ignore storage quota errors gracefully
  }
}
