import { LogRecord, LogTransport } from './types';

const BROWSER_LEVEL_STYLES: Record<LogRecord['level'], string> = {
  error: 'color:#fecaca;background:#7f1d1d;font-weight:700;padding:1px 4px;border-radius:3px',
  warn: 'color:#fef08a;background:#713f12;font-weight:700;padding:1px 4px;border-radius:3px',
  info: 'color:#bae6fd;background:#0c4a6e;font-weight:700;padding:1px 4px;border-radius:3px',
  debug: 'color:#c7d2fe;background:#312e81;font-weight:600;padding:1px 4px;border-radius:3px',
  verbose: 'color:#d4d4d8;background:#27272a;font-weight:500;padding:1px 4px;border-radius:3px',
};

const NAMESPACE_STYLE = 'color:#94a3b8;font-weight:600';
const TIME_STYLE = 'color:#64748b';
const CALLSITE_STYLE = 'color:#64748b;font-style:italic';

function formatShortTime(iso: string): string {
  const idx = iso.indexOf('T');
  if (idx === -1) return iso;
  return iso.slice(idx + 1, idx + 13); // HH:mm:ss.SSS
}

/**
 * Formats and emits logs to browser DevTools console with level badges and collapsible metadata.
 */
export class BrowserConsoleTransport implements LogTransport {
  readonly name = 'browser-console';

  emit(record: LogRecord): void {
    const time = formatShortTime(record.timestamp);
    const levelLabel = record.level.toUpperCase().padEnd(7, ' ').trim();
    const method: 'error' | 'warn' | 'info' | 'debug' | 'log' =
      record.level === 'verbose' ? 'debug' : record.level;

    const consoleFn =
      typeof console !== 'undefined' && typeof console[method] === 'function'
        ? console[method].bind(console)
        : console.log.bind(console);

    const header = record.callSite
      ? `%c${time} %c${levelLabel}%c [${record.namespace}] %c${record.message} %c(${record.callSite})`
      : `%c${time} %c${levelLabel}%c [${record.namespace}] %c${record.message}`;

    const args: unknown[] = [
      header,
      TIME_STYLE,
      BROWSER_LEVEL_STYLES[record.level],
      NAMESPACE_STYLE,
      'color:inherit',
    ];
    if (record.callSite) {
      args.push(CALLSITE_STYLE);
    }

    const details: Record<string, unknown> = {};
    if (record.data !== undefined) details.data = record.data;
    if (record.error !== undefined) details.error = record.error;
    if (record.stack && record.stack.length > 0) details.stack = record.stack;

    if (Object.keys(details).length > 0) {
      args.push(details);
    }

    consoleFn(...args);
  }
}

export type RingBufferListener = () => void;

/**
 * Stores recent LogRecords in a fixed-capacity ring buffer for runtime diagnostics & JSON export.
 */
export class RingBufferTransport implements LogTransport {
  readonly name = 'ring-buffer';
  private buffer: LogRecord[] = [];
  private listeners = new Set<RingBufferListener>();
  private maxSize: number;

  constructor(maxSize = 500) {
    this.maxSize = Math.max(10, maxSize);
  }

  setMaxSize(maxSize: number): void {
    this.maxSize = Math.max(10, maxSize);
    if (this.buffer.length > this.maxSize) {
      this.buffer = this.buffer.slice(this.buffer.length - this.maxSize);
      this.notify();
    }
  }

  emit(record: LogRecord): void {
    this.buffer.push(record);
    if (this.buffer.length > this.maxSize) {
      this.buffer.shift();
    }
    this.notify();
  }

  getRecords(): readonly LogRecord[] {
    return this.buffer;
  }

  clear(): void {
    if (this.buffer.length === 0) return;
    this.buffer = [];
    this.notify();
  }

  subscribe(listener: RingBufferListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Ignore subscriber errors to avoid recursive logging
      }
    }
  }
}

export interface ViteTerminalTransportOptions {
  endpoint?: string;
  batchIntervalMs?: number;
  maxBatchSize?: number;
  isEnabled: () => boolean;
  fetchImpl?: typeof fetch;
}

/**
 * Dev-only batched HTTP transport that forwards browser logs to the Vite dev server
 * (`POST /__storia_log`) so they appear live in the `npm run dev` terminal console.
 */
export class ViteTerminalTransport implements LogTransport {
  readonly name = 'vite-terminal';
  private readonly endpoint: string;
  private readonly batchIntervalMs: number;
  private readonly maxBatchSize: number;
  private readonly isEnabled: () => boolean;
  private readonly fetchImpl?: typeof fetch;
  private queue: LogRecord[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private pagehideBound = false;

  constructor(options: ViteTerminalTransportOptions) {
    this.endpoint = options.endpoint ?? '/__storia_log';
    this.batchIntervalMs = options.batchIntervalMs ?? 150;
    this.maxBatchSize = options.maxBatchSize ?? 40;
    this.isEnabled = options.isEnabled;
    this.fetchImpl = options.fetchImpl;
    this.bindUnloadFlush();
  }

  private bindUnloadFlush(): void {
    if (this.pagehideBound || typeof window === 'undefined') return;
    this.pagehideBound = true;
    window.addEventListener('pagehide', () => {
      this.flushWithBeacon();
    });
  }

  emit(record: LogRecord): void {
    if (!this.isEnabled()) return;

    this.queue.push(record);

    // Flush immediately on errors/warnings or when batch is full
    if (
      record.level === 'error' ||
      record.level === 'warn' ||
      this.queue.length >= this.maxBatchSize
    ) {
      this.flush();
      return;
    }

    if (this.timer === null) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.flush();
      }, this.batchIntervalMs);
    }
  }

  flush(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.queue.length === 0) return;

    const batch = this.queue.splice(0, this.queue.length);
    const fetcher =
      this.fetchImpl ?? (typeof fetch === 'function' ? fetch.bind(globalThis) : undefined);
    if (!fetcher) return;

    try {
      const payload = JSON.stringify({ entries: batch });
      const promise = fetcher(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      });
      if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
          // Silently ignore dev-server disconnection to avoid recursive error logging
        });
      }
    } catch {
      // Silently ignore serialization or transport errors
    }
  }

  private flushWithBeacon(): void {
    if (this.queue.length === 0) return;
    const batch = this.queue.splice(0, this.queue.length);
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const blob = new Blob([JSON.stringify({ entries: batch })], {
          type: 'application/json',
        });
        navigator.sendBeacon(this.endpoint, blob);
      } catch {
        // Ignore
      }
    }
  }
}
