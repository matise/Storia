import { GroundingSource } from '../types/storia';
import { stripMarkdownJsonFence } from './agent/dubrovnikAgentInstructions';
import { createLogger } from '../core/logging';

const log = createLogger('ai:gemini');

export type GeminiErrorCode =
  | 'MISSING_KEY'
  | 'ABORTED'
  | 'TIMEOUT'
  | 'RATE_LIMITED'
  | 'QUOTA_EXHAUSTED'
  | 'AUTH_ERROR'
  | 'BAD_REQUEST'
  | 'SERVER_ERROR'
  | 'SAFETY_BLOCKED'
  | 'EMPTY_RESPONSE'
  | 'NETWORK_ERROR';

export interface GeminiTokenUsage {
  promptTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
}

export interface GeminiCallOptions {
  modelId: string;
  apiKey?: string | null;
  contents: Array<Record<string, unknown>>;
  systemInstruction?: { parts: Array<Record<string, unknown>> };
  generationConfig?: Record<string, unknown>;
  tools?: Array<Record<string, unknown>>;
  timeoutMs?: number;
  maxRetries?: number;
  retryBaseDelayMs?: number;
  retryOnTimeout?: boolean;
  maxRetryDelayMs?: number;
  fetchImpl?: typeof fetch;
  abortSignal?: AbortSignal;
}

export interface GeminiCallResult {
  ok: boolean;
  status: number;
  rawText: string;
  rawResponse?: Record<string, unknown>;
  finishReason?: string;
  promptBlockReason?: string;
  sources: GroundingSource[];
  usage?: GeminiTokenUsage;
  errorCode?: GeminiErrorCode;
  errorMessage?: string;
  retryAfterMs?: number;
  isQuotaExhaustedZero?: boolean;
  latencyMs?: number;
  attempts: number;
}

const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);

/**
 * Clean Gemini REST endpoint URL without embedding the API key in query parameters.
 * The API key is transmitted via the `x-goog-api-key` HTTP header.
 */
export function buildGeminiModelUrl(modelId: string): string {
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    modelId
  )}:generateContent`;
}

/**
 * Extracts verified GroundingSource citations from Gemini's `groundingMetadata` payload.
 */
export function extractGroundingSourcesFromResponse(
  apiResponse: unknown
): GroundingSource[] {
  const sources: GroundingSource[] = [];
  const seenUris = new Set<string>();
  if (!apiResponse || typeof apiResponse !== 'object') return sources;

  const candidates = (apiResponse as { candidates?: unknown[] }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) return sources;

  const first = candidates[0] as {
    groundingMetadata?: {
      groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
    };
  };
  const chunks = first?.groundingMetadata?.groundingChunks;
  if (Array.isArray(chunks)) {
    for (const chunk of chunks) {
      const uri = chunk?.web?.uri?.trim();
      const title = chunk?.web?.title?.trim() || uri;
      if (uri && !seenUris.has(uri)) {
        seenUris.add(uri);
        sources.push({ uri, title: title ?? uri });
      }
    }
  }
  return sources;
}

/**
 * Robustly extracts and parses a JSON object/array from Gemini output,
 * handling markdown code fences or prose wrapping (common when Search Grounding is active).
 */
export function extractJsonFromGeminiText<T = unknown>(rawText: string): T | null {
  const stripped = stripMarkdownJsonFence(rawText);
  if (!stripped) return null;
  try {
    return JSON.parse(stripped) as T;
  } catch {
    // Attempt to isolate the outermost JSON object or array
    const objStart = stripped.indexOf('{');
    const objEnd = stripped.lastIndexOf('}');
    if (objStart >= 0 && objEnd > objStart) {
      try {
        return JSON.parse(stripped.slice(objStart, objEnd + 1)) as T;
      } catch {
        // continue
      }
    }
    const arrStart = stripped.indexOf('[');
    const arrEnd = stripped.lastIndexOf(']');
    if (arrStart >= 0 && arrEnd > arrStart) {
      try {
        return JSON.parse(stripped.slice(arrStart, arrEnd + 1)) as T;
      } catch {
        // fail cleanly
      }
    }
    return null;
  }
}

function detectZeroQuotaExhaustion(status: number, message: string): boolean {
  if (status !== 429 && status !== 403) return false;
  const lower = message.toLowerCase();
  return (
    /limit:\s*0\b/.test(lower) ||
    lower.includes('freetier') ||
    lower.includes('free_tier') ||
    lower.includes('free tier') ||
    lower.includes('billing account') ||
    lower.includes('not available on the free tier')
  );
}

function parseRetryAfterMs(headerValue: string | null | undefined, maxCapMs: number): number | undefined {
  if (!headerValue) return undefined;
  const trimmed = headerValue.trim();
  if (!trimmed) return undefined;

  const asSeconds = parseFloat(trimmed);
  if (!Number.isNaN(asSeconds) && asSeconds > 0) {
    return Math.min(maxCapMs, Math.round(asSeconds * 1000));
  }

  const asDateMs = Date.parse(trimmed);
  if (!Number.isNaN(asDateMs)) {
    const delta = asDateMs - Date.now();
    if (delta > 0) {
      return Math.min(maxCapMs, Math.round(delta));
    }
  }
  return undefined;
}

function classifyHttpStatus(status: number, isQuotaZero: boolean): GeminiErrorCode {
  if (isQuotaZero) return 'QUOTA_EXHAUSTED';
  if (status === 429) return 'RATE_LIMITED';
  if (status === 401 || status === 403) return 'AUTH_ERROR';
  if (status >= 400 && status < 500) return 'BAD_REQUEST';
  return 'SERVER_ERROR';
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      reject(err);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      const err = new Error('Aborted');
      err.name = 'AbortError';
      reject(err);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function createTimedSignal(
  externalSignal: AbortSignal | undefined,
  timeoutMs: number
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  const timer =
    timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      if (timer) clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

/**
 * Centralized, resilient Google Gemini REST API client:
 * - Transmits API key via `x-goog-api-key` header (never in URL query string)
 * - Automatic exponential backoff + jitter on 429/5xx respecting `Retry-After`
 * - Per-request timeout guard cleanly composed with caller AbortSignal
 * - Prevents Search Grounding + `responseMimeType: 'application/json'` HTTP 400 conflict
 * - Extracts `finishReason`, `usageMetadata`, and `groundingMetadata` sources
 */
export async function callGeminiGenerateContent(
  options: GeminiCallOptions
): Promise<GeminiCallResult> {
  const {
    modelId,
    apiKey,
    contents,
    systemInstruction,
    generationConfig,
    tools,
    timeoutMs = 45000,
    maxRetries = 2,
    retryBaseDelayMs = 400,
    retryOnTimeout = true,
    maxRetryDelayMs = 65000,
    fetchImpl = typeof fetch !== 'undefined' ? fetch : undefined,
    abortSignal,
  } = options;

  const trimmedKey = (apiKey ?? '').trim();
  if (trimmedKey.length < 10) {
    return {
      ok: false,
      status: 0,
      rawText: '',
      sources: [],
      errorCode: 'MISSING_KEY',
      errorMessage: 'Gemini API key is missing or too short.',
      attempts: 0,
    };
  }

  if (!fetchImpl) {
    return {
      ok: false,
      status: 0,
      rawText: '',
      sources: [],
      errorCode: 'NETWORK_ERROR',
      errorMessage: 'Fetch implementation is unavailable in this environment.',
      attempts: 0,
    };
  }

  // Gemini v1beta rejects combining Search Grounding tools with `responseMimeType: 'application/json'`
  const sanitizedGenConfig = generationConfig ? { ...generationConfig } : undefined;
  const hasSearchTool =
    Array.isArray(tools) &&
    tools.some(
      (t) =>
        t &&
        typeof t === 'object' &&
        ('google_search' in t || 'googleSearch' in t)
    );
  if (hasSearchTool && sanitizedGenConfig && 'responseMimeType' in sanitizedGenConfig) {
    delete sanitizedGenConfig.responseMimeType;
  }

  const requestBody: Record<string, unknown> = { contents };
  if (systemInstruction) requestBody.systemInstruction = systemInstruction;
  if (sanitizedGenConfig && Object.keys(sanitizedGenConfig).length > 0) {
    requestBody.generationConfig = sanitizedGenConfig;
  }
  if (tools && tools.length > 0) {
    requestBody.tools = tools;
  }

  const endpoint = buildGeminiModelUrl(modelId);
  const totalMaxAttempts = Math.max(1, maxRetries + 1);
  const callStartedAt = Date.now();
  log.debug('Calling Gemini API', {
    modelId,
    timeoutMs,
    maxAttempts: totalMaxAttempts,
    hasTools: Boolean(tools && tools.length > 0),
  });
  log.verbose('Gemini request payload', () => ({
    endpoint,
    generationConfig: sanitizedGenConfig,
    contentsCount: contents.length,
  }));
  let lastResult: GeminiCallResult = {
    ok: false,
    status: 0,
    rawText: '',
    sources: [],
    errorCode: 'NETWORK_ERROR',
    errorMessage: 'Request failed.',
    attempts: 0,
  };

  for (let attempt = 1; attempt <= totalMaxAttempts; attempt++) {
    if (abortSignal?.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      throw err;
    }

    const timed = createTimedSignal(abortSignal, timeoutMs);
    try {
      const response = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': trimmedKey,
        },
        signal: timed.signal,
        body: JSON.stringify(requestBody),
      });

      if (!response.ok) {
        let apiErrMsg = `Gemini API error (${response.status})`;
        try {
          const errJson = (await response.json()) as {
            error?: { message?: string };
          };
          if (errJson?.error?.message) {
            apiErrMsg = errJson.error.message;
          }
        } catch {
          // ignore non-json error body
        }

        const isQuotaZero = detectZeroQuotaExhaustion(response.status, apiErrMsg);
        const errorCode = classifyHttpStatus(response.status, isQuotaZero);
        const retryAfterMs = parseRetryAfterMs(
          response.headers?.get?.('retry-after'),
          maxRetryDelayMs
        );
        lastResult = {
          ok: false,
          status: response.status,
          rawText: '',
          sources: [],
          errorCode,
          errorMessage: apiErrMsg,
          retryAfterMs,
          isQuotaExhaustedZero: isQuotaZero,
          latencyMs: Date.now() - callStartedAt,
          attempts: attempt,
        };

        if (
          !isQuotaZero &&
          RETRYABLE_STATUSES.has(response.status) &&
          attempt < totalMaxAttempts
        ) {
          const delayMs =
            retryAfterMs !== undefined
              ? retryAfterMs
              : Math.min(
                  maxRetryDelayMs,
                  retryBaseDelayMs * Math.pow(2, attempt - 1) +
                    Math.round(Math.random() * 250)
                );
          log.warn('Gemini API transient error, retrying', {
            modelId,
            status: response.status,
            errorCode,
            attempt,
            delayMs,
          });
          timed.cleanup();
          await sleepWithAbort(delayMs, abortSignal);
          continue;
        }

        log.error('Gemini API request failed', {
          modelId,
          status: response.status,
          errorCode,
          attempts: attempt,
          latencyMs: lastResult.latencyMs,
          errorMessage: apiErrMsg,
        });
        return lastResult;
      }

      const rawResponse = (await response.json()) as Record<string, unknown>;
      const promptBlockReason = (
        rawResponse as { promptFeedback?: { blockReason?: string } }
      ).promptFeedback?.blockReason;
      const candidates = (rawResponse as {
        candidates?: Array<{
          finishReason?: string;
          content?: { parts?: Array<{ text?: string }> };
        }>;
      }).candidates;
      const firstCandidate = candidates?.[0];
      const finishReason = firstCandidate?.finishReason;
      const rawText =
        firstCandidate?.content?.parts
          ?.map((p) => (typeof p?.text === 'string' ? p.text : ''))
          .filter(Boolean)
          .join('\n')
          .trim() ?? '';

      const usageRaw = (rawResponse as {
        usageMetadata?: {
          promptTokenCount?: number;
          candidatesTokenCount?: number;
          totalTokenCount?: number;
        };
      }).usageMetadata;
      const usage: GeminiTokenUsage | undefined = usageRaw
        ? {
            promptTokens: usageRaw.promptTokenCount,
            outputTokens: usageRaw.candidatesTokenCount,
            totalTokens: usageRaw.totalTokenCount,
          }
        : undefined;

      const sources = extractGroundingSourcesFromResponse(rawResponse);

      if (
        finishReason === 'SAFETY' ||
        finishReason === 'RECITATION' ||
        promptBlockReason === 'SAFETY' ||
        promptBlockReason === 'PROHIBITED_CONTENT'
      ) {
        return {
          ok: false,
          status: response.status,
          rawText,
          rawResponse,
          finishReason,
          promptBlockReason,
          sources,
          usage,
          errorCode: 'SAFETY_BLOCKED',
          errorMessage: `Gemini blocked output (finishReason: ${finishReason ?? promptBlockReason}).`,
          latencyMs: Date.now() - callStartedAt,
          attempts: attempt,
        };
      }

      log.debug('Gemini API response received', {
        modelId,
        status: response.status,
        finishReason,
        attempts: attempt,
        latencyMs: Date.now() - callStartedAt,
        tokens: usage?.totalTokens,
        sourcesCount: sources.length,
      });

      return {
        ok: true,
        status: response.status,
        rawText,
        rawResponse,
        finishReason,
        promptBlockReason,
        sources,
        usage,
        latencyMs: Date.now() - callStartedAt,
        attempts: attempt,
      };
    } catch (err) {
      if (abortSignal?.aborted) {
        const abortErr = new Error('Aborted');
        abortErr.name = 'AbortError';
        throw abortErr;
      }
      const didTimeout = timed.didTimeout();
      if (didTimeout) {
        lastResult = {
          ok: false,
          status: 0,
          rawText: '',
          sources: [],
          errorCode: 'TIMEOUT',
          errorMessage: `Gemini request timed out after ${Math.round(timeoutMs / 1000)}s.`,
          latencyMs: Date.now() - callStartedAt,
          attempts: attempt,
        };
      } else {
        // Unexpected browser-level AbortError or network reset (not triggered by caller abortSignal)
        lastResult = {
          ok: false,
          status: 0,
          rawText: '',
          sources: [],
          errorCode: 'NETWORK_ERROR',
          errorMessage: (err as Error)?.message || 'Network error calling Gemini API.',
          latencyMs: Date.now() - callStartedAt,
          attempts: attempt,
        };
      }

      const shouldRetry =
        attempt < totalMaxAttempts && (!didTimeout || retryOnTimeout);
      if (shouldRetry) {
        const delayMs = Math.min(
          maxRetryDelayMs,
          retryBaseDelayMs * Math.pow(2, attempt - 1)
        );
        log.warn('Gemini network/timeout error, retrying', err, {
          modelId,
          didTimeout,
          attempt,
          delayMs,
        });
        timed.cleanup();
        await sleepWithAbort(delayMs, abortSignal);
        continue;
      }
      log.error('Gemini request terminated with error', err, {
        modelId,
        errorCode: lastResult.errorCode,
        attempts: attempt,
        latencyMs: lastResult.latencyMs,
      });
      return lastResult;
    } finally {
      timed.cleanup();
    }
  }

  return lastResult;
}
