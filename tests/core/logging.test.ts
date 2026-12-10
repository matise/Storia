import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  LogManager,
  LogRecord,
  LogTransport,
  ViteTerminalTransport,
  parseStackFrames,
  redactString,
  sanitizeLogData,
  REDACTED_PLACEHOLDER,
  parseNamespaceFilters,
} from '../../src/core/logging';

function createMemoryTransport(): LogTransport & { records: LogRecord[] } {
  const records: LogRecord[] = [];
  return {
    name: 'memory-test',
    records,
    emit(record) {
      records.push(record);
    },
  };
}

describe('Storia Structured Logging System', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('enforces numeric threshold gating across all 6 log levels (silent..verbose)', () => {
    const manager = new LogManager({
      level: 'info',
      mirrorToTerminal: false,
      includeCallSite: false,
    });
    const mem = createMemoryTransport();
    manager.setTransports([manager.ringBuffer, mem]);

    const log = manager.createLogger('tts:gemini');
    log.error('e1');
    log.warn('w1');
    log.info('i1');
    log.debug('d1');
    log.verbose('v1');

    expect(mem.records.map((r) => r.level)).toEqual(['error', 'warn', 'info']);

    // Escalate to verbose
    manager.setLevel('verbose', false);
    log.debug('d2');
    log.verbose('v2');
    expect(mem.records.map((r) => r.level)).toEqual(['error', 'warn', 'info', 'debug', 'verbose']);

    // Silence completely
    manager.setLevel('silent', false);
    log.error('e2');
    log.warn('w2');
    expect(mem.records.length).toBe(5);
  });

  it('supports per-namespace glob filter overrides', () => {
    const rules = parseNamespaceFilters('tts:*=verbose,audio:engine=silent,ai:*=error');
    expect(rules.length).toBe(3);

    const manager = new LogManager({
      level: 'warn',
      filter: 'tts:*=verbose,audio:engine=silent',
      mirrorToTerminal: false,
      includeCallSite: false,
    });
    const mem = createMemoryTransport();
    manager.setTransports([mem]);

    const ttsLog = manager.createLogger('tts:gemini');
    const audioLog = manager.createLogger('audio:engine');
    const storeLog = manager.createLogger('store:persistence');

    ttsLog.verbose('chunk detail');
    audioLog.error('should be muted');
    storeLog.info('below warn');
    storeLog.warn('warning emitted');

    expect(mem.records.map((r) => `${r.namespace}:${r.level}`)).toEqual([
      'tts:gemini:verbose',
      'store:persistence:warn',
    ]);
  });

  it('does not evaluate lazy metadata callbacks when a level is disabled', () => {
    const manager = new LogManager({
      level: 'info',
      mirrorToTerminal: false,
      includeCallSite: false,
    });
    manager.setTransports([]);
    const log = manager.createLogger('dsp:hotpath');

    const expensiveSnapshot = vi.fn(() => ({ heavy: true }));
    log.verbose('dsp frame telemetry', expensiveSnapshot);
    expect(expensiveSnapshot).not.toHaveBeenCalled();

    manager.setLevel('verbose', false);
    log.verbose('dsp frame telemetry', expensiveSnapshot);
    expect(expensiveSnapshot).toHaveBeenCalledTimes(1);
  });

  it('captures cleaned call stacks on error/verbose and strips internal logger frames', () => {
    const rawStack = [
      'Error: Boom',
      '    at captureCallStack (http://127.0.0.1:5173/src/core/logging/stackTrace.ts?t=123:62:15)',
      '    at LogManager.logWithLevel (http://127.0.0.1:5173/src/core/logging/logger.ts:241:12)',
      '    at synthesizeBlock (http://127.0.0.1:5173/src/services/geminiTtsService.ts?t=99:807:11)',
      '    at runQueue (http://127.0.0.1:5173/src/store/slices/ttsSynthesisSlice.ts:358:5)',
    ].join('\n');

    const cleaned = parseStackFrames(rawStack);
    expect(cleaned).toEqual([
      'synthesizeBlock (src/services/geminiTtsService.ts:807:11)',
      'runQueue (src/store/slices/ttsSynthesisSlice.ts:358:5)',
    ]);

    const manager = new LogManager({
      level: 'verbose',
      mirrorToTerminal: false,
      includeCallSite: true,
      includeStackOnVerbose: true,
    });
    const mem = createMemoryTransport();
    manager.setTransports([mem]);

    const log = manager.createLogger('test:stack');
    const boom = new Error('Synthesis failed');
    log.error('Caught failure', boom, { blockId: 'blk_1' });
    log.verbose('Deep trace', { step: 2 });

    expect(mem.records[0].error?.name).toBe('Error');
    expect(mem.records[0].error?.message).toBe('Synthesis failed');
    expect(mem.records[0].error?.stack?.length).toBeGreaterThan(0);
    expect(mem.records[0].callSite).toBeDefined();
    expect(mem.records[0].callSite).not.toContain('core/logging');
    expect(mem.records[1].stack?.length).toBeGreaterThan(0);
  });

  it('redacts API keys, Bearer tokens, URL query secrets, and handles circular objects safely', () => {
    const url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini:generateContent?key=AIzaSySecret1234567890abcdef';
    expect(redactString(url)).toContain(`?key=${REDACTED_PLACEHOLDER}`);
    expect(redactString('Authorization: Bearer super_secret_token_9999')).toBe(
      `Authorization: Bearer ${REDACTED_PLACEHOLDER}`
    );

    const circular: Record<string, unknown> = {
      apiKey: 'AIzaSyTopSecret1234567890abcdef',
      nested: { authorization: 'Bearer xyz12345678', safe: 'ok' },
    };
    circular.self = circular;

    const sanitized = sanitizeLogData(circular) as Record<string, unknown>;
    expect(sanitized.apiKey).toBe(REDACTED_PLACEHOLDER);
    expect((sanitized.nested as Record<string, unknown>).authorization).toBe(REDACTED_PLACEHOLDER);
    expect((sanitized.nested as Record<string, unknown>).safe).toBe('ok');
    expect(sanitized.self).toBe('[Circular]');
  });

  it('evicts old entries from the ring buffer when max capacity is exceeded', () => {
    const manager = new LogManager({
      level: 'info',
      mirrorToTerminal: false,
      includeCallSite: false,
      maxRingBufferSize: 12,
    });
    manager.setTransports([manager.ringBuffer]);

    const log = manager.createLogger('ring:test');
    for (let i = 1; i <= 20; i++) {
      log.info(`msg-${i}`);
    }

    const records = manager.getRecords();
    expect(records.length).toBe(12);
    expect(records[0].message).toBe('msg-9');
    expect(records[11].message).toBe('msg-20');
  });

  it('batches info/debug logs and flushes errors immediately via ViteTerminalTransport without throwing on offline server', async () => {
    const mockFetch = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const transport = new ViteTerminalTransport({
      endpoint: '/__storia_log',
      batchIntervalMs: 150,
      isEnabled: () => true,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    const sampleRecord = (id: number, level: LogRecord['level']): LogRecord => ({
      id,
      timestamp: new Date().toISOString(),
      level,
      namespace: 'tts:gemini',
      message: `entry-${id}`,
    });

    transport.emit(sampleRecord(1, 'info'));
    transport.emit(sampleRecord(2, 'debug'));
    expect(mockFetch).not.toHaveBeenCalled();

    // Advance batch timer -> single batched POST with 2 entries
    vi.advanceTimersByTime(160);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const firstBody = JSON.parse((mockFetch.mock.calls[0][1] as RequestInit).body as string);
    expect(firstBody.entries).toHaveLength(2);

    // Errors flush immediately without waiting for batch interval
    transport.emit(sampleRecord(3, 'error'));
    expect(mockFetch).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse((mockFetch.mock.calls[1][1] as RequestInit).body as string);
    expect(secondBody.entries[0].level).toBe('error');
  });

  it('supports child loggers and async timing helpers', async () => {
    vi.useRealTimers();
    const manager = new LogManager({
      level: 'debug',
      mirrorToTerminal: false,
      includeCallSite: false,
    });
    const mem = createMemoryTransport();
    manager.setTransports([mem]);

    const parent = manager.createLogger('audio');
    const child = parent.child('dsp');
    expect(child.namespace).toBe('audio:dsp');

    const result = await child.time('rebuildChain', async () => 42, 'debug');
    expect(result).toBe(42);
    expect(mem.records.map((r) => `${r.namespace}:${r.message}`)).toEqual([
      'audio:dsp:rebuildChain started',
      'audio:dsp:rebuildChain completed',
    ]);
  });
});
