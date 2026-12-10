import { redactString, sanitizeLogData } from './redactor';
import { captureCallStack, serializeError } from './stackTrace';
import {
  BrowserConsoleTransport,
  RingBufferTransport,
  ViteTerminalTransport,
} from './transports';
import {
  LOG_LEVEL_PRIORITY,
  LogLevel,
  LogMetaProvider,
  LogRecord,
  LogTransport,
  Logger,
  LoggerConfig,
  NamespaceFilterRule,
  VALID_LOG_LEVELS,
} from './types';

const STORAGE_KEY_LEVEL = 'storia:logLevel';
const STORAGE_KEY_FILTER = 'storia:logFilter';
const STORAGE_KEY_TERMINAL = 'storia:logToTerminal';

export function isValidLogLevel(value: unknown): value is LogLevel {
  return typeof value === 'string' && (VALID_LOG_LEVELS as readonly string[]).includes(value);
}

/**
 * Parses a comma-separated namespace filter string like:
 *   "tts:*=verbose,audio:*=warn,store:persistence=debug"
 */
export function parseNamespaceFilters(filter: string): NamespaceFilterRule[] {
  if (!filter || !filter.trim()) return [];
  const rules: NamespaceFilterRule[] = [];

  for (const rawPart of filter.split(',')) {
    const part = rawPart.trim();
    if (!part) continue;
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;

    const pattern = part.slice(0, eqIdx).trim();
    const levelStr = part.slice(eqIdx + 1).trim().toLowerCase();
    if (!pattern || !isValidLogLevel(levelStr)) continue;

    const escaped = pattern
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*');

    rules.push({
      pattern,
      regex: new RegExp(`^${escaped}$`, 'i'),
      level: levelStr,
    });
  }

  return rules;
}

function isVitestRuntime(): boolean {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> }).env;
    if (metaEnv && (metaEnv.VITEST || metaEnv.MODE === 'test')) return true;
  } catch {
    // Ignore
  }
  if (typeof process !== 'undefined' && process.env && process.env.VITEST) {
    return true;
  }
  return false;
}

function isDevRuntime(): boolean {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> }).env;
    if (metaEnv && typeof metaEnv.DEV === 'boolean') return metaEnv.DEV;
  } catch {
    // Ignore
  }
  return false;
}

function readEnvString(key: string): string | undefined {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> }).env;
    const val = metaEnv?.[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  } catch {
    // Ignore
  }
  return undefined;
}

function readStorage(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
  } catch {
    // Ignore storage access errors (private mode / jsdom)
  }
  return null;
}

function writeStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage errors
  }
}

function readUrlParam(name: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.location?.search) {
      return new URLSearchParams(window.location.search).get(name);
    }
  } catch {
    // Ignore
  }
  return null;
}

function resolveInitialConfig(): LoggerConfig {
  const inTest = isVitestRuntime();
  const inDev = isDevRuntime();

  // Default level: silent in tests, debug in dev, warn in production
  let level: LogLevel = inTest ? 'silent' : inDev ? 'debug' : 'warn';

  const envLevel = readEnvString('VITE_LOG_LEVEL')?.toLowerCase();
  if (!inTest && isValidLogLevel(envLevel)) {
    level = envLevel;
  }

  const storedLevel = readStorage(STORAGE_KEY_LEVEL)?.toLowerCase();
  if (!inTest && isValidLogLevel(storedLevel)) {
    level = storedLevel;
  }

  const urlLevel = readUrlParam('logLevel')?.toLowerCase();
  if (!inTest && isValidLogLevel(urlLevel)) {
    level = urlLevel;
  }

  const filter =
    (!inTest && (readUrlParam('logFilter') ?? readStorage(STORAGE_KEY_FILTER) ?? readEnvString('VITE_LOG_FILTER'))) ||
    '';

  const envTerminal = readEnvString('VITE_LOG_TO_TERMINAL')?.toLowerCase();
  const storedTerminal = readStorage(STORAGE_KEY_TERMINAL)?.toLowerCase();
  let mirrorToTerminal = inDev && !inTest;
  if (envTerminal === 'false' || envTerminal === '0') mirrorToTerminal = false;
  if (envTerminal === 'true' || envTerminal === '1') mirrorToTerminal = !inTest;
  if (storedTerminal === 'false' || storedTerminal === '0') mirrorToTerminal = false;
  if (storedTerminal === 'true' || storedTerminal === '1') mirrorToTerminal = inDev && !inTest;

  return {
    level,
    filter,
    includeCallSite: inDev && !inTest,
    includeStackOnVerbose: true,
    mirrorToTerminal,
    maxRingBufferSize: 500,
  };
}

export type ConfigListener = (config: LoggerConfig) => void;

export class LogManager {
  private config: LoggerConfig;
  private filterRules: NamespaceFilterRule[];
  private transports: LogTransport[] = [];
  private nextId = 1;
  private configListeners = new Set<ConfigListener>();
  readonly ringBuffer: RingBufferTransport;
  readonly terminalTransport: ViteTerminalTransport;
  readonly browserTransport: BrowserConsoleTransport;

  constructor(initialConfig?: Partial<LoggerConfig>) {
    this.config = { ...resolveInitialConfig(), ...initialConfig };
    this.filterRules = parseNamespaceFilters(this.config.filter);

    this.ringBuffer = new RingBufferTransport(this.config.maxRingBufferSize);
    this.browserTransport = new BrowserConsoleTransport();
    this.terminalTransport = new ViteTerminalTransport({
      isEnabled: () => this.config.mirrorToTerminal,
    });

    this.transports = [this.ringBuffer, this.browserTransport, this.terminalTransport];
  }

  getConfig(): Readonly<LoggerConfig> {
    return { ...this.config };
  }

  setLevel(level: LogLevel, persist = true): void {
    if (!isValidLogLevel(level)) return;
    this.config = { ...this.config, level };
    if (persist) writeStorage(STORAGE_KEY_LEVEL, level);
    this.notifyConfigListeners();
  }

  setFilter(filter: string, persist = true): void {
    this.config = { ...this.config, filter };
    this.filterRules = parseNamespaceFilters(filter);
    if (persist) writeStorage(STORAGE_KEY_FILTER, filter);
    this.notifyConfigListeners();
  }

  setMirrorToTerminal(enabled: boolean, persist = true): void {
    this.config = { ...this.config, mirrorToTerminal: enabled };
    if (persist) writeStorage(STORAGE_KEY_TERMINAL, String(enabled));
    this.notifyConfigListeners();
  }

  setIncludeCallSite(enabled: boolean): void {
    this.config = { ...this.config, includeCallSite: enabled };
    this.notifyConfigListeners();
  }

  setTransports(transports: LogTransport[]): void {
    this.transports = [...transports];
  }

  addTransport(transport: LogTransport): () => void {
    this.transports.push(transport);
    return () => {
      this.transports = this.transports.filter((t) => t !== transport);
    };
  }

  subscribeConfig(listener: ConfigListener): () => void {
    this.configListeners.add(listener);
    return () => {
      this.configListeners.delete(listener);
    };
  }

  subscribeRecords(listener: () => void): () => void {
    return this.ringBuffer.subscribe(listener);
  }

  getRecords(): readonly LogRecord[] {
    return this.ringBuffer.getRecords();
  }

  clearRecords(): void {
    this.ringBuffer.clear();
  }

  exportLogsJson(): string {
    return JSON.stringify(this.ringBuffer.getRecords(), null, 2);
  }

  flush(): void {
    for (const transport of this.transports) {
      transport.flush?.();
    }
  }

  /**
   * Resolves the effective max LogLevel for a given namespace using filter rules + global level.
   */
  getEffectiveLevel(namespace: string): LogLevel {
    for (let i = this.filterRules.length - 1; i >= 0; i--) {
      if (this.filterRules[i].regex.test(namespace)) {
        return this.filterRules[i].level;
      }
    }
    return this.config.level;
  }

  isEnabled(namespace: string, level: Exclude<LogLevel, 'silent'>): boolean {
    const effective = this.getEffectiveLevel(namespace);
    return LOG_LEVEL_PRIORITY[level] <= LOG_LEVEL_PRIORITY[effective];
  }

  logWithLevel(
    namespace: string,
    level: Exclude<LogLevel, 'silent'>,
    message: string,
    metaOrError?: LogMetaProvider,
    extraMeta?: LogMetaProvider
  ): void {
    if (!this.isEnabled(namespace, level)) return;

    const resolvedFirst =
      typeof metaOrError === 'function' ? (metaOrError as () => unknown)() : metaOrError;
    const resolvedSecond =
      typeof extraMeta === 'function' ? (extraMeta as () => unknown)() : extraMeta;

    let errorObj: Error | undefined;
    let rawData: unknown;

    if (resolvedFirst instanceof Error) {
      errorObj = resolvedFirst;
      rawData = resolvedSecond;
    } else if (resolvedSecond instanceof Error) {
      errorObj = resolvedSecond;
      rawData = resolvedFirst;
    } else if (resolvedSecond !== undefined) {
      rawData = { primary: resolvedFirst, extra: resolvedSecond };
    } else {
      rawData = resolvedFirst;
    }

    const needFullStack =
      level === 'error' || (level === 'verbose' && this.config.includeStackOnVerbose);
    const needCallSite =
      needFullStack || level === 'warn' || this.config.includeCallSite;

    const trace = needCallSite
      ? captureCallStack({ includeStack: needFullStack })
      : {};

    const serializedErr = errorObj ? serializeError(errorObj) : undefined;
    if (serializedErr) {
      serializedErr.message = redactString(serializedErr.message);
      if (serializedErr.stack) {
        serializedErr.stack = serializedErr.stack.map(redactString);
      }
    }

    const record: LogRecord = {
      id: this.nextId++,
      timestamp: new Date().toISOString(),
      level,
      namespace,
      message: redactString(message),
      ...(rawData !== undefined ? { data: sanitizeLogData(rawData) } : {}),
      ...(serializedErr ? { error: serializedErr } : {}),
      ...(trace.callSite ? { callSite: trace.callSite } : {}),
      ...(trace.stack && trace.stack.length > 0 ? { stack: trace.stack } : {}),
    };

    this.emitRecord(record);
  }

  private emitRecord(record: LogRecord): void {
    for (const transport of this.transports) {
      try {
        transport.emit(record);
      } catch {
        // Never allow a faulty transport to crash the app or recurse
      }
    }
  }

  createLogger(namespace: string): Logger {
    const logger: Logger = {
      namespace,
      isEnabled: (level) => this.isEnabled(namespace, level),
      error: (message, metaOrError, extraMeta) =>
        this.logWithLevel(namespace, 'error', message, metaOrError, extraMeta),
      warn: (message, metaOrError, extraMeta) =>
        this.logWithLevel(namespace, 'warn', message, metaOrError, extraMeta),
      info: (message, meta) => this.logWithLevel(namespace, 'info', message, meta),
      debug: (message, meta) => this.logWithLevel(namespace, 'debug', message, meta),
      verbose: (message, meta) => this.logWithLevel(namespace, 'verbose', message, meta),
      child: (subNamespace) => this.createLogger(`${namespace}:${subNamespace}`),
      time: async <T>(
        label: string,
        fn: () => Promise<T> | T,
        level: 'info' | 'debug' | 'verbose' = 'debug'
      ): Promise<T> => {
        const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
        this.logWithLevel(namespace, level, `${label} started`);
        try {
          const result = await fn();
          const durationMs = Math.round(
            (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start
          );
          this.logWithLevel(namespace, level, `${label} completed`, { durationMs });
          return result;
        } catch (err) {
          const durationMs = Math.round(
            (typeof performance !== 'undefined' ? performance.now() : Date.now()) - start
          );
          this.logWithLevel(namespace, 'error', `${label} failed`, err, { durationMs });
          throw err;
        }
      },
    };
    return logger;
  }

  private notifyConfigListeners(): void {
    const snapshot = this.getConfig();
    for (const listener of this.configListeners) {
      try {
        listener(snapshot);
      } catch {
        // Ignore listener errors
      }
    }
  }
}

export const logManager = new LogManager();

/**
 * Creates a namespaced logger backed by the shared Storia LogManager.
 */
export function createLogger(namespace: string): Logger {
  return logManager.createLogger(namespace);
}

let globalErrorHooksInstalled = false;

/**
 * Installs global window error & unhandledrejection listeners and exposes
 * `window.__storiaLogger` for interactive debugging in DevTools.
 */
export function installGlobalErrorLogging(): void {
  if (typeof window === 'undefined') return;

  // Expose convenient DevTools control handle
  (window as unknown as Record<string, unknown>).__storiaLogger = {
    setLevel: (level: LogLevel) => logManager.setLevel(level),
    setFilter: (filter: string) => logManager.setFilter(filter),
    setMirrorToTerminal: (enabled: boolean) => logManager.setMirrorToTerminal(enabled),
    getConfig: () => logManager.getConfig(),
    tail: (count = 25) => logManager.getRecords().slice(-count),
    clear: () => logManager.clearRecords(),
    exportJson: () => logManager.exportLogsJson(),
    flush: () => logManager.flush(),
  };

  if (globalErrorHooksInstalled) return;
  globalErrorHooksInstalled = true;

  const globalLogger = createLogger('app:global');

  window.addEventListener('error', (event: ErrorEvent) => {
    globalLogger.error(
      event.message || 'Uncaught window error',
      event.error instanceof Error ? event.error : undefined,
      {
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
      }
    );
  });

  window.addEventListener('unhandledrejection', (event: PromiseRejectionEvent) => {
    const reason = event.reason;
    globalLogger.error(
      'Unhandled promise rejection',
      reason instanceof Error ? reason : undefined,
      reason instanceof Error ? undefined : { reason }
    );
  });

  globalLogger.info('Storia logging initialized', {
    config: logManager.getConfig(),
  });
}
