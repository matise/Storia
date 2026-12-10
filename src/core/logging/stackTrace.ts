import { SerializedError } from './types';

const INTERNAL_FRAME_PATTERNS = [
  /core[\\/]logging[\\/]/i,
  /at\s+(?:Object\.)?(?:captureCallStack|extractCallSite|emitRecord|logWithLevel)\b/i,
];

/**
 * Strips query strings (like Vite `?t=1234`) and long origin prefixes from stack URLs
 * so paths stay compact and readable in both browser DevTools and npm terminal output.
 */
function normalizeFramePath(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/[^/]+\//i, '')
    .replace(/^file:\/\/\/?/i, '')
    .replace(/\?[^:)]+(?=:\d+:\d+)/g, '');
}

/**
 * Parses a raw Error.stack string into cleaned frame lines, filtering out internal logger frames.
 */
export function parseStackFrames(rawStack?: string, maxFrames = 12): string[] {
  if (!rawStack) return [];
  const lines = rawStack.split(/\r?\n/);
  const frames: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    // Skip V8 header line ("Error", "Error: ...", "TypeError: ...", "DOMException: ...")
    if (/^(?:[A-Za-z_$][\w$]*(?:Error|Exception)|Error)(?::|$)/.test(trimmed) && !trimmed.includes('@')) {
      continue;
    }
    if (INTERNAL_FRAME_PATTERNS.some((pat) => pat.test(trimmed))) {
      continue;
    }

    // V8 format: "at fnName (http://localhost:5173/src/foo.ts:12:34)" or "at http://..."
    const v8Match = trimmed.match(/^at\s+(?:(.+?)\s+\((.+)\)|(.+))$/);
    if (v8Match) {
      const fnName = v8Match[1]?.trim();
      const loc = normalizeFramePath(v8Match[2] ?? v8Match[3] ?? '');
      frames.push(fnName ? `${fnName} (${loc})` : loc);
    } else {
      // Firefox/WebKit format: "fnName@http://localhost:5173/src/foo.ts:12:34"
      const ffMatch = trimmed.match(/^([^@]*)@(.+)$/);
      if (ffMatch) {
        const fnName = ffMatch[1]?.trim();
        const loc = normalizeFramePath(ffMatch[2]);
        frames.push(fnName ? `${fnName} (${loc})` : loc);
      } else {
        frames.push(normalizeFramePath(trimmed));
      }
    }

    if (frames.length >= maxFrames) break;
  }

  return frames;
}

/**
 * Captures the current caller site and optional stack frames, omitting internal logger frames.
 */
export function captureCallStack(options: {
  includeStack: boolean;
  maxFrames?: number;
}): { callSite?: string; stack?: string[] } {
  const err = new Error();
  const frames = parseStackFrames(err.stack, options.maxFrames ?? 10);
  if (frames.length === 0) return {};

  return {
    callSite: frames[0],
    stack: options.includeStack ? frames : undefined,
  };
}

/**
 * Extracts structured, serializable error details including cleaned stack frames.
 */
export function serializeError(err: unknown): SerializedError | undefined {
  if (!(err instanceof Error)) return undefined;
  const serialized: SerializedError = {
    name: err.name || 'Error',
    message: err.message || String(err),
    stack: parseStackFrames(err.stack, 14),
  };
  if ('cause' in err && (err as { cause?: unknown }).cause !== undefined) {
    const cause = (err as { cause?: unknown }).cause;
    serialized.cause = cause instanceof Error ? serializeError(cause) : String(cause);
  }
  return serialized;
}
