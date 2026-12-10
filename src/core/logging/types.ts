export type LogLevel = 'silent' | 'error' | 'warn' | 'info' | 'debug' | 'verbose';

export const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  silent: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
  verbose: 5,
};

export const VALID_LOG_LEVELS: readonly LogLevel[] = [
  'silent',
  'error',
  'warn',
  'info',
  'debug',
  'verbose',
] as const;

export interface SerializedError {
  name: string;
  message: string;
  stack?: string[];
  cause?: unknown;
}

export interface LogRecord {
  id: number;
  timestamp: string;
  level: Exclude<LogLevel, 'silent'>;
  namespace: string;
  message: string;
  data?: unknown;
  error?: SerializedError;
  callSite?: string;
  stack?: string[];
}

export type LogMetaProvider = unknown | (() => unknown);

export interface LogTransport {
  readonly name: string;
  emit(record: LogRecord): void;
  flush?(): void;
}

export interface NamespaceFilterRule {
  pattern: string;
  regex: RegExp;
  level: LogLevel;
}

export interface LoggerConfig {
  level: LogLevel;
  filter: string;
  includeCallSite: boolean;
  includeStackOnVerbose: boolean;
  mirrorToTerminal: boolean;
  maxRingBufferSize: number;
}

export interface Logger {
  readonly namespace: string;
  isEnabled(level: Exclude<LogLevel, 'silent'>): boolean;
  error(message: string, metaOrError?: LogMetaProvider, extraMeta?: LogMetaProvider): void;
  warn(message: string, metaOrError?: LogMetaProvider, extraMeta?: LogMetaProvider): void;
  info(message: string, meta?: LogMetaProvider): void;
  debug(message: string, meta?: LogMetaProvider): void;
  verbose(message: string, meta?: LogMetaProvider): void;
  child(subNamespace: string): Logger;
  time<T>(label: string, fn: () => Promise<T> | T, level?: 'info' | 'debug' | 'verbose'): Promise<T>;
}
