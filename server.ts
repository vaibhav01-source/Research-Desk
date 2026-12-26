import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

type Depth = 'brief' | 'standard' | 'deep';

interface SourceLink {
  url: string;
  title: string;
  domain: string;
}

interface CriticReview {
  score: number;
  strengths: string[];
  improvements: string[];
  verdict: string;
  rawMarkdown: string;
}

function getAI() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add it in Settings > Secrets and try again.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function safeDomain(rawUrl: string): string {
  try {
    return new URL(rawUrl).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function extractUrlCitations(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>;
  }>;
}): SourceLink[] {
  const seen = new Set<string>();
  const sources: SourceLink[] = [];

  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url && !seen.has(ann.url)) {
              seen.add(ann.url);
              const domain = safeDomain(ann.url);
              sources.push({
                url: ann.url,
                title: ann.title?.trim() || domain || ann.url,
                domain,
              });
            }
          }
        }
      }
    }
  }
  return sources;
}

function formatCriticMarkdown(critic: Omit<CriticReview, 'rawMarkdown'>): string {
  const strengths = critic.strengths.map((s) => `- ${s}`).join('\n');
  const improvements = critic.improvements.map((s) => `- ${s}`).join('\n');
  return `Score: ${critic.score}/10\n\n### Strengths\n${strengths}\n\n### Areas to Improve\n${improvements}\n\n### One-line Verdict\n${critic.verdict}`;
}

function sse(event: string, data: unknown): string {
  return `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
}

function depthConfig(depth: Depth) {
  switch (depth) {
    case 'brief':
      return {
        label: 'concise executive brief (~450 words, 3 crisp findings)',
        thinking: 'minimal' as const,
        maxSources: 4,
      };
    case 'deep':
      return {
        label: 'comprehensive deep-dive research report (~1,100 words, 5 detailed findings with nuances, trade-offs, and quantitative context)',
        thinking: 'medium' as const,
        maxSources: 8,
      };
    default:
      return {
        label: 'detailed structured research report (~750 words, 3–4 well-explained findings)',
        thinking: 'low' as const,
        maxSources: 6,
      };
  }
}

function extractErrorInfo(err: unknown): { statusCode?: number; code?: string; message: string } {
  const e = err as {
    statusCode?: number;
    name?: string;
    message?: string;
    ['data$']?: { error?: { code?: string; message?: string } };
  };
  const statusCode = typeof e?.statusCode === 'number' ? e.statusCode : undefined;
  const nestedError = e?.['data$']?.error;
  const code = nestedError?.code || e?.name;
  const message =
    nestedError?.message ||
    (err instanceof Error ? err.message : String(err)) ||
    'Unknown error';
  return { statusCode, code, message };
}

function isQuotaOrRateLimitError(err: unknown): boolean {
  const { statusCode, code, message } = extractErrorInfo(err);
  if (statusCode === 429) return true;
  if (code === 'too_many_requests' || code === 'RateLimitError') return true;
  return (
    message.includes('RESOURCE_EXHAUSTED') ||
    message.includes('too_many_requests') ||
    message.includes('exceeded your current quota')
  );
}

function formatFriendlyError(err: unknown): string {
  const { statusCode, message } = extractErrorInfo(err);
  if (
    statusCode === 401 ||
    statusCode === 403 ||
    message.includes('PERMISSION_DENIED') ||
    message.includes('API_KEY_INVALID')
  ) {
    return 'API key authentication failed. Please verify GEMINI_API_KEY in Settings > Secrets.';
  }
  if (isQuotaOrRateLimitError(err)) {
    return 'API quota reached for this request. Please check your plan and billing key in Settings > Secrets.';
  }
  return message || 'An unexpected error occurred during research.';
}

async function createApp() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/research', async (req: Request, res: Response) => {
    const topic = String(req.query.topic ?? '').trim().slice(0, 300);
    const rawDepth = String(req.query.depth ?? 'standard');
    const depth: Depth =
      rawDepth === 'brief' || rawDepth === 'deep' ? rawDepth : 'standard';

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const emit = (event: string, data: unknown) => {
      if (!closed && !res.writableEnded) {
        res.write(sse(event, data));
      }
    };

    if (!topic) {
      emit('error', { step: 'search', message: 'Enter a topic first.' });
      res.end();
      return;
    }

    const cfg = depthConfig(depth);
    const pipelineStart = Date.now();
    let currentStep: 'search' | 'read' | 'write' | 'review' = 'search';

    try {
      const ai = getAI();

      const fastModel = 'gemini-3.5-flash-lite';
      const writerModel = depth === 'deep' ? 'gemini-helium' : 'gemini-3.5-flash-lite';

      // Step 1 — Search (with fast-fail handling if search grounding hits 429 quota)
      currentStep = 'search';
      let stepStart = Date.now();
      emit('step', { step: 'search', status: 'running' });

      let searchSummary = '';
      let extractedSources: SourceLink[] = [];
      let searchNotice: string | undefined;

      try {
        const searchInteraction = await ai.interactions.create(
          {
            model: fastModel,
            system_instruction:
              'You are a diligent research analyst. Search the web for recent, reliable, authoritative information. Provide a crisp, factual research brief summarizing the most important facts, figures, dates, and perspectives found. Include markdown links to key sources where relevant.',
            input: `Find recent, reliable, and detailed information about: ${topic}`,
            tools: [{ type: 'google_search' }],
            store: false,
          },
          { retries: { strategy: 'none' }, timeout_ms: 20000 }
        );

        if (closed) return;

        searchSummary =
          searchInteraction.output_text?.trim() ||
          'No detailed summary was returned from search.';
        extractedSources = extractUrlCitations(
          searchInteraction as Parameters<typeof extractUrlCitations>[0]
        ).slice(0, cfg.maxSources);
      } catch (searchErr) {
        if (!isQuotaOrRateLimitError(searchErr)) {
          throw searchErr;
        }
        const info = extractErrorInfo(searchErr);
        console.warn(
          `[research:search] Live web search unavailable (${info.statusCode ?? info.code ?? '429'}); continuing with model knowledge.`
        );
        searchNotice =
          'Live Google Search grounding reached its API quota (429), so this report was researched using Gemini’s built-in knowledge without live web URLs. To enable live web citations, attach a billing-enabled key in Settings > Secrets.';

        const fallbackSearch = await ai.interactions.create(
          {
            model: fastModel,
            system_instruction:
              'You are a diligent research analyst. Provide a concise, balanced, factual research brief (around 250–350 words) covering core concepts, major developments, key trade-offs, and notable figures or organizations. Do NOT invent URLs or pretend to have browsed the live web.',
            input: `Compile a focused research brief about: ${topic}`,
            store: false,
          },
          { timeout_ms: 30000 }
        );

        if (closed) return;

        searchSummary =
          fallbackSearch.output_text?.trim() ||
          'No detailed summary was returned.';
      }

      emit('step', {
        step: 'search',
        status: 'done',
        content: searchSummary,
        sources: extractedSources,
        notice: searchNotice,
        durationMs: Date.now() - stepStart,
      });

      // Step 2 — Read top source (or deepen analysis when no live URL is available)
      currentStep = 'read';
      stepStart = Date.now();
      emit('step', { step: 'read', status: 'running' });

      const selectedSource = extractedSources[0];
      let scrapedContent = '';
      let selectedUrl = selectedSource?.url || '';

      if (selectedUrl) {
        try {
          const readInteraction = await ai.interactions.create(
            {
              model: fastModel,
              system_instruction:
                'You are a careful technical reader. Extract the most informative facts, concrete figures, technical claims, and notable quotes or nuances from the referenced webpage. Format clearly with short headings and bullet points in Markdown. If the page cannot be accessed directly, note that briefly and provide no fabricated quotes.',
              input: `Read and extract deeper insights relevant to "${topic}" from this URL: ${selectedUrl}`,
              tools: [{ type: 'url_context' }],
              store: false,
            },
            { retries: { strategy: 'none' }, timeout_ms: 20000 }
          );
          scrapedContent =
            readInteraction.output_text?.trim() ||
            'The page returned limited readable content.';
        } catch (readErr) {
          const info = extractErrorInfo(readErr);
          console.warn(
            `[research:read] URL context skipped (${info.statusCode ?? info.code ?? 'error'}).`
          );
          scrapedContent = `Could not directly extract full text from ${selectedUrl} (site may restrict automated reading). The writer will synthesize directly from the grounded search results.`;
        }
      } else {
        const deepNotes = await ai.interactions.create(
          {
            model: fastModel,
            system_instruction:
              'You are a technical research analyst. Expand concisely (~200–300 words) on the research brief by covering underlying mechanisms, practical constraints, adoption barriers, opposing viewpoints, and open questions in Markdown bullet points. Do NOT invent URLs or citations.',
            input: `Topic: ${topic}\n\nInitial research brief:\n${searchSummary}\n\nProvide concise deeper analytical notes to strengthen the final report.`,
            store: false,
          },
          { timeout_ms: 30000 }
        );
        scrapedContent =
          deepNotes.output_text?.trim() ||
          'Deeper analytical notes could not be generated.';
      }

      if (closed) return;

      emit('step', {
        step: 'read',
        status: 'done',
        selectedUrl,
        content: scrapedContent,
        durationMs: Date.now() - stepStart,
      });

      // Step 3 — Write report
      currentStep = 'write';
      stepStart = Date.now();
      emit('step', { step: 'write', status: 'running' });

      const sourcesBlock = extractedSources.length
        ? extractedSources
            .map((s, i) => `${i + 1}. [${s.title}](${s.url})`)
            .join('\n')
        : 'No live web URLs were retrieved for this run (synthesized from Gemini knowledge base).';

      const writerParams = {
        system_instruction: `You are an expert editorial research writer. Write a ${cfg.label} in clean Markdown. Be strictly factual, nuanced, clear, and well-structured. Never invent URLs or statistics that are not supported by the research gathered.

Required Markdown structure:
# [Clear, specific report title]

## Introduction
Set context, scope, and why this topic matters now.

## Key Findings
Present well-explained numbered subsections (### 1. ..., ### 2. ..., etc.) with concrete details, trade-offs, and evidence from the research.

## Conclusion
Synthesize the core takeaway and what to watch next.

## Sources
${extractedSources.length ? 'List the verified source URLs as clickable Markdown links.' : 'State clearly that live web search URLs were unavailable for this run and the synthesis drew on built-in model knowledge rather than live citations. Do not fabricate URLs.'}`,
        input: `Topic: ${topic}

SEARCH / RESEARCH BRIEF:
${searchSummary}

DETAILED NOTES (${selectedUrl || 'Analytical expansion'}):
${scrapedContent}

VERIFIED SOURCE LINKS:
${sourcesBlock}`,
        store: false as const,
      };

      let writerInteraction;
      try {
        writerInteraction = await ai.interactions.create(
          {
            model: writerModel,
            ...writerParams,
            ...(writerModel === 'gemini-helium'
              ? { generation_config: { thinking_level: cfg.thinking } }
              : {}),
          },
          { timeout_ms: 45000 }
        );
      } catch (writerErr) {
        if (writerModel === fastModel) throw writerErr;
        const info = extractErrorInfo(writerErr);
        console.warn(
          `[research:write] Falling back to ${fastModel} (${info.statusCode ?? info.code ?? 'error'}).`
        );
        writerInteraction = await ai.interactions.create(
          { model: fastModel, ...writerParams },
          { timeout_ms: 45000 }
        );
      }

      if (closed) return;

      const reportMarkdown =
        writerInteraction.output_text?.trim() ||
        'The writer agent did not produce report content.';

      emit('step', {
        step: 'write',
        status: 'done',
        content: reportMarkdown,
        durationMs: Date.now() - stepStart,
      });

      // Step 4 — Critic review
      currentStep = 'review';
      stepStart = Date.now();
      emit('step', { step: 'review', status: 'running' });

      const criticInteraction = await ai.interactions.create(
        {
          model: fastModel,
          system_instruction:
            'You are a sharp, fair, and constructive research editor and critic. Evaluate the report strictly on factual grounding, clarity, structural rigor, and missing counter-perspectives. Score from 1 to 10 (be realistic — strong reports typically score 7–9, rarely 10). Provide 3 concrete strengths, 3 actionable areas to improve, and a crisp one-line verdict.',
          input: `Evaluate this research report:\n\n${reportMarkdown}`,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                score: {
                  type: 'integer',
                  description: 'Integer score from 1 to 10.',
                },
                strengths: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '2 to 4 concrete strengths.',
                },
                improvements: {
                  type: 'array',
                  items: { type: 'string' },
                  description: '2 to 4 specific areas to improve.',
                },
                verdict: {
                  type: 'string',
                  description: 'A sharp, one-line editorial verdict.',
                },
              },
              required: ['score', 'strengths', 'improvements', 'verdict'],
            },
          },
          store: false,
        },
        { timeout_ms: 30000 }
      );

      if (closed) return;

      let critic: CriticReview;
      try {
        const parsed = JSON.parse(criticInteraction.output_text?.trim() || '{}');
        const clampedScore = Math.max(
          1,
          Math.min(10, Math.round(Number(parsed.score) || 7))
        );
        const strengths = Array.isArray(parsed.strengths)
          ? parsed.strengths.map(String).filter(Boolean)
          : ['Clear overall structure.'];
        const improvements = Array.isArray(parsed.improvements)
          ? parsed.improvements.map(String).filter(Boolean)
          : ['Add more primary source citations.'];
        const verdict = String(
          parsed.verdict || 'Solid synthesis with room for deeper primary sourcing.'
        );
        critic = {
          score: clampedScore,
          strengths,
          improvements,
          verdict,
          rawMarkdown: formatCriticMarkdown({
            score: clampedScore,
            strengths,
            improvements,
            verdict,
          }),
        };
      } catch {
        const fallbackRaw =
          criticInteraction.output_text?.trim() || 'Score: 7/10';
        critic = {
          score: 7,
          strengths: ['Report is well-structured and readable.'],
          improvements: ['Could not parse structured critique fields cleanly.'],
          verdict: 'Review completed.',
          rawMarkdown: fallbackRaw,
        };
      }

      emit('step', {
        step: 'review',
        status: 'done',
        content: critic.rawMarkdown,
        critic,
        durationMs: Date.now() - stepStart,
      });

      emit('complete', { totalDurationMs: Date.now() - pipelineStart });
    } catch (err) {
      const info = extractErrorInfo(err);
      console.error(
        `[research:${currentStep}] Failed (${info.statusCode ?? info.code ?? 'error'}): ${info.message}`
      );
      emit('error', {
        step: currentStep,
        message: formatFriendlyError(err),
      });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Research Desk listening on http://0.0.0.0:${PORT}`);
  });
}

createApp();
