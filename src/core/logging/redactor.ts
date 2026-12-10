import { serializeError } from './stackTrace';

const SENSITIVE_KEY_PATTERN =
  /(?:api[-_]?key|authorization|auth[-_]?token|access[-_]?token|refresh[-_]?token|secret|password|passwd|private[-_]?key|bearer)/i;

const URL_KEY_QUERY_PATTERN = /([?&](?:key|api_key|apikey|token|access_token)=)([^&#\s]+)/gi;
const BEARER_PATTERN = /\b(Bearer\s+)[A-Za-z0-9._~+/=-]{8,}/gi;
const GEMINI_KEY_PATTERN = /\bAIza[0-9A-Za-z_-]{20,}\b/g;

export const REDACTED_PLACEHOLDER = '[REDACTED]';

const MAX_DEPTH = 6;
const MAX_ARRAY_ITEMS = 50;
const MAX_STRING_LENGTH = 2000;

/**
 * Masks sensitive query parameters, Bearer tokens, and Gemini API keys inside arbitrary strings.
 */
export function redactString(input: string): string {
  let out = input
    .replace(URL_KEY_QUERY_PATTERN, `$1${REDACTED_PLACEHOLDER}`)
    .replace(BEARER_PATTERN, `$1${REDACTED_PLACEHOLDER}`)
    .replace(GEMINI_KEY_PATTERN, REDACTED_PLACEHOLDER);

  if (out.length > MAX_STRING_LENGTH) {
    out = `${out.slice(0, MAX_STRING_LENGTH)}… [truncated ${out.length - MAX_STRING_LENGTH} chars]`;
  }
  return out;
}

/**
 * Deeply sanitizes metadata for safe JSON serialization and transport emission:
 * - Redacts secrets by key name and value pattern
 * - Handles circular references safely
 * - Serializes Error instances, Maps, Sets, and typed arrays cleanly
 */
export function sanitizeLogData(
  value: unknown,
  depth = 0,
  seen: WeakSet<object> = new WeakSet()
): unknown {
  if (value === null || value === undefined) return value;

  const type = typeof value;
  if (type === 'string') return redactString(value as string);
  if (type === 'number' || type === 'boolean') return value;
  if (type === 'bigint') return `${(value as bigint).toString()}n`;
  if (type === 'symbol') return String(value);
  if (type === 'function') return `[Function ${(value as { name?: string }).name || 'anonymous'}]`;

  if (value instanceof Date) return value.toISOString();
  if (value instanceof RegExp) return value.toString();
  if (value instanceof Error) {
    const serialized = serializeError(value);
    if (!serialized) return String(value);
    return {
      ...serialized,
      message: redactString(serialized.message),
      stack: serialized.stack?.map(redactString),
    };
  }

  if (ArrayBuffer.isView(value)) {
    const view = value as ArrayBufferView;
    return `[${view.constructor.name} byteLength=${view.byteLength}]`;
  }
  if (value instanceof ArrayBuffer) {
    return `[ArrayBuffer byteLength=${value.byteLength}]`;
  }

  if (typeof Blob !== 'undefined' && value instanceof Blob) {
    return `[Blob type=${value.type || 'unknown'} size=${value.size}]`;
  }

  if (depth >= MAX_DEPTH) {
    return '[MaxDepth]';
  }

  const obj = value as object;
  if (seen.has(obj)) {
    return '[Circular]';
  }
  seen.add(obj);

  if (Array.isArray(value)) {
    const slice = value.slice(0, MAX_ARRAY_ITEMS).map((item) => sanitizeLogData(item, depth + 1, seen));
    if (value.length > MAX_ARRAY_ITEMS) {
      slice.push(`[+${value.length - MAX_ARRAY_ITEMS} more items]`);
    }
    return slice;
  }

  if (value instanceof Map) {
    const entries: Record<string, unknown> = {};
    let count = 0;
    for (const [k, v] of value.entries()) {
      if (count++ >= MAX_ARRAY_ITEMS) {
        entries.__truncated = `+${value.size - MAX_ARRAY_ITEMS} more entries`;
        break;
      }
      const keyStr = String(k);
      entries[keyStr] = SENSITIVE_KEY_PATTERN.test(keyStr)
        ? REDACTED_PLACEHOLDER
        : sanitizeLogData(v, depth + 1, seen);
    }
    return entries;
  }

  if (value instanceof Set) {
    return Array.from(value)
      .slice(0, MAX_ARRAY_ITEMS)
      .map((item) => sanitizeLogData(item, depth + 1, seen));
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      out[key] = REDACTED_PLACEHOLDER;
    } else {
      out[key] = sanitizeLogData(val, depth + 1, seen);
    }
  }
  return out;
}
