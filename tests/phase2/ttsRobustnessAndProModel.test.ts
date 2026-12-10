import { describe, expect, it, vi, beforeEach } from 'vitest';
import { splitTextForTts } from '../../src/core/tts/ttsTextChunker';
import { callGeminiGenerateContent } from '../../src/services/geminiClient';
import {
  computeAdaptiveTtsTimeoutMs,
  GeminiTtsError,
  probeGeminiTtsModel,
  stitchPcm16Chunks,
  synthesizeGeminiAudioWithPeaks,
} from '../../src/services/geminiTtsService';
import {
  clearAllAudioCache,
  computeBlockCacheKey,
  getBlockAudioFromCache,
  saveBlockAudioToCache,
} from '../../src/core/storage/audioCache';
import {
  hydrateProjectTimeline,
  stripPeaksForStorage,
} from '../../src/store/projectPersistence';
import { useStoriaStore } from '../../src/store/useStoriaStore';
import { setApiKey, setTtsProvider } from '../../src/core/storage/keyVault';
import { Project, ScriptBlock } from '../../src/types/storia';

function makePcmBase64(sampleCount: number, amplitude = 1000): string {
  const pcm = new Int16Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    pcm[i] = Math.round(Math.sin(i * 0.1) * amplitude);
  }
  const bytes = new Uint8Array(pcm.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

describe('TTS Robustness, Timeouts & Gemini Pro Compatibility', () => {
  beforeEach(async () => {
    await clearAllAudioCache();
    vi.restoreAllMocks();
  });

  it('splits lengthy Croatian and English monologues cleanly at sentence boundaries', () => {
    const sentences = Array.from(
      { length: 12 },
      (_, i) =>
        `Ovo je rečenica broj ${i + 1} s hrvatskim znakovima č, ć, ž, š, đ i jasnim završetkom.`
    );
    const longText = sentences.join(' ');
    const chunks = splitTextForTts(longText, 300);

    expect(chunks.length).toBeGreaterThan(2);
    for (const c of chunks) {
      expect(c.length).toBeLessThanOrEqual(300);
    }
    expect(chunks.join(' ')).toBe(longText);
  });

  it('computes adaptive timeouts scaled by text length and model tier', () => {
    const flashShort = computeAdaptiveTtsTimeoutMs(40, 'gemini-2.5-flash-preview-tts');
    const flashLong = computeAdaptiveTtsTimeoutMs(1000, 'gemini-2.5-flash-preview-tts');
    const proShort = computeAdaptiveTtsTimeoutMs(40, 'gemini-2.5-pro-preview-tts');
    const proLong = computeAdaptiveTtsTimeoutMs(2000, 'gemini-2.5-pro-preview-tts');

    expect(flashShort).toBeGreaterThanOrEqual(90_000);
    expect(flashLong).toBeGreaterThan(flashShort);
    expect(flashLong).toBeLessThanOrEqual(180_000);
    expect(proShort).toBeGreaterThanOrEqual(120_000);
    expect(proLong).toBe(240_000);
  });

  it('does not retry TIMEOUT when retryOnTimeout is false', async () => {
    const mockFetch = vi.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('Timed out');
            err.name = 'AbortError';
            reject(err);
          });
        })
    );

    const res = await callGeminiGenerateContent({
      modelId: 'gemini-2.5-flash-preview-tts',
      apiKey: 'AIzaSyFakeTestKey1234567890',
      contents: [{ parts: [{ text: 'Hello' }] }],
      timeoutMs: 30,
      maxRetries: 2,
      retryOnTimeout: false,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.ok).toBe(false);
    expect(res.errorCode).toBe('TIMEOUT');
    expect(res.attempts).toBe(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('detects Free Tier limit: 0 quota exhaustion on Pro TTS and fails fast without retries', async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers(),
      json: async () => ({
        error: {
          message:
            'Quota exceeded for quota metric GenerateRequestsPerDayPerProjectPerModel-FreeTier, limit: 0',
        },
      }),
    });

    const res = await callGeminiGenerateContent({
      modelId: 'gemini-2.5-pro-preview-tts',
      apiKey: 'AIzaSyFakeTestKey1234567890',
      contents: [{ parts: [{ text: 'Hello' }] }],
      maxRetries: 2,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(res.ok).toBe(false);
    expect(res.isQuotaExhaustedZero).toBe(true);
    expect(res.errorCode).toBe('QUOTA_EXHAUSTED');
    expect(res.attempts).toBe(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('retries with minimal spoken-only prompt when Gemini Pro returns HTTP 200 with empty audio / OTHER', async () => {
    const validBase64 = makePcmBase64(2400);
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              finishReason: 'OTHER',
              content: { parts: [{ text: 'Cannot comply with style' }] },
            },
          ],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'audio/L16;rate=24000',
                      data: validBase64,
                    },
                  },
                ],
              },
            },
          ],
        }),
      });

    const block: ScriptBlock = {
      id: 'blk_pro_test',
      type: 'dialogue',
      text: 'Dobro došli u večerašnju emisiju.',
      pauseAfterMs: 0,
      order: 0,
    };

    const progressEvents: string[] = [];
    const result = await synthesizeGeminiAudioWithPeaks({
      block,
      apiKey: 'AIzaSyFakeTestKey1234567890',
      language: 'hr',
      provider: 'gemini_tts',
      ttsModel: 'gemini-2.5-pro-preview-tts',
      onProgress: (p) => progressEvents.push(p.phase),
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(progressEvents).toContain('retrying_minimal');
    expect(result.durationSec).toBeCloseTo(0.1, 2);
    expect(result.audioBlob.size).toBeGreaterThan(44);
  });

  it('chunks long text and stitches multiple PCM buffers into a single WAV', async () => {
    const validBase64 = makePcmBase64(2400); // 0.1s per chunk
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'audio/L16;rate=24000',
                    data: validBase64,
                  },
                },
              ],
            },
          },
        ],
      }),
    });

    const longText = Array.from(
      { length: 14 },
      (_, i) => `Sentence number ${i + 1} is long enough to require multi-chunk TTS synthesis across boundaries.`
    ).join(' ');

    const block: ScriptBlock = {
      id: 'blk_long_chunk',
      type: 'narration',
      text: longText,
      pauseAfterMs: 0,
      order: 0,
    };

    const result = await synthesizeGeminiAudioWithPeaks({
      block,
      apiKey: 'AIzaSyFakeTestKey1234567890',
      language: 'en',
      provider: 'gemini_tts',
      ttsModel: 'gemini-2.5-pro-preview-tts',
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(mockFetch.mock.calls.length).toBeGreaterThan(1);
    const stitched = stitchPcm16Chunks(
      [new Int16Array(2400), new Int16Array(2400)],
      24000,
      80
    );
    expect(stitched.length).toBe(2400 + 2400 + Math.floor(0.08 * 24000));
    expect(result.durationSec).toBeGreaterThan(0.2);
  });

  it('produces distinct cache keys for Flash vs Pro TTS models', async () => {
    const block: ScriptBlock = {
      id: 'blk_cache_model',
      type: 'dialogue',
      text: 'Hello world',
      pauseAfterMs: 250,
      order: 0,
    };

    const flashKey = await computeBlockCacheKey(
      block,
      undefined,
      'en',
      'gemini-2.5-flash-preview-tts'
    );
    const proKey = await computeBlockCacheKey(
      block,
      undefined,
      'en',
      'gemini-2.5-pro-preview-tts'
    );

    expect(flashKey).not.toBe(proKey);
  });

  it('strips persisted rendering status during storage and hydration so blocks never lock permanently', () => {
    const baseProject = useStoriaStore.getState().project;
    const stuckProject: Project = {
      ...baseProject,
      blocks: [
        {
          ...baseProject.blocks[0],
          ttsStatus: 'rendering',
          generatedAudioUrl: undefined,
          lastTtsError: 'timeout',
          ttsProgressLabel: '2/4',
        },
      ],
    };

    const stripped = stripPeaksForStorage(stuckProject);
    expect(stripped.blocks[0].ttsStatus).toBe('stale');
    expect(stripped.blocks[0].lastTtsError).toBeUndefined();
    expect(stripped.blocks[0].ttsProgressLabel).toBeUndefined();

    const hydrated = hydrateProjectTimeline(stuckProject);
    expect(hydrated.blocks[0].ttsStatus).toBe('stale');
  });

  it('preserves existing cached audio when forceRegenerate fails and aborts batch on fatal quota error', async () => {
    setApiKey('AIzaSyFakeTestKey1234567890');
    setTtsProvider('gemini_tts');

    const state = useStoriaStore.getState();
    const firstBlock =
      state.project.blocks.find(
        (b) => b.type === 'dialogue' || b.type === 'narration'
      ) ?? state.project.blocks[0];
    const speaker = state.project.speakers.find((s) => s.id === firstBlock.speakerId);
    const existingKey = await computeBlockCacheKey(
      firstBlock,
      speaker,
      state.project.defaultLanguage,
      state.project.aiSettings.ttsModel
    );

    await saveBlockAudioToCache({
      blockId: firstBlock.id,
      cacheKey: existingKey,
      audioBlob: new Blob([new Uint8Array(64)], { type: 'audio/wav' }),
      durationSec: 1.5,
      tokensUsed: 38,
      timepoints: [],
      waveformPeaks: {
        sampleRate: 100,
        length: 4,
        minPeaks: new Float32Array(4),
        maxPeaks: new Float32Array(4),
        rmsLevels: new Float32Array(4),
      },
    });

    useStoriaStore.setState({
      ttsProvider: 'gemini_tts',
      hasConfiguredApiKey: true,
      project: {
        ...state.project,
        blocks: state.project.blocks.map((b) =>
          b.id === firstBlock.id
            ? { ...b, cacheKey: existingKey, ttsStatus: 'ok' as const }
            : b
        ),
      },
    });

    // Mock global fetch to simulate Free Tier limit: 0 on Pro TTS
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers(),
      json: async () => ({
        error: {
          message: 'Quota exceeded for FreeTier, limit: 0',
        },
      }),
    } as unknown as Response);

    const outcome = await useStoriaStore
      .getState()
      .synthesizeBlock(firstBlock.id, { forceRegenerate: true });

    expect(outcome && !outcome.ok).toBe(true);
    expect(outcome && outcome.fatal).toBe(true);
    // Existing cache entry must still be intact because synthesis failed!
    const stillCached = await getBlockAudioFromCache(existingKey);
    expect(stillCached).not.toBeNull();
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('probeGeminiTtsModel reports structured latency and quota diagnostics', async () => {
    const validBase64 = makePcmBase64(1200);
    const okFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                {
                  inlineData: {
                    mimeType: 'audio/L16;rate=24000',
                    data: validBase64,
                  },
                },
              ],
            },
          },
        ],
      }),
    });

    const probeOk = await probeGeminiTtsModel({
      apiKey: 'AIzaSyFakeTestKey1234567890',
      modelId: 'gemini-2.5-pro-preview-tts',
      language: 'en',
      fetchImpl: okFetch as unknown as typeof fetch,
    });

    expect(probeOk.ok).toBe(true);
    expect(probeOk.sampleRate).toBe(24000);
    expect(probeOk.audioBytes).toBeGreaterThan(0);

    const quotaFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      headers: new Headers(),
      json: async () => ({
        error: { message: 'Quota exceeded for FreeTier, limit: 0' },
      }),
    });

    const probeFail = await probeGeminiTtsModel({
      apiKey: 'AIzaSyFakeTestKey1234567890',
      modelId: 'gemini-2.5-pro-preview-tts',
      language: 'en',
      fetchImpl: quotaFetch as unknown as typeof fetch,
    });

    expect(probeFail.ok).toBe(false);
    expect(probeFail.isQuotaExhaustedZero).toBe(true);
    expect(probeFail.message).toContain('Free Tier');
    expect(GeminiTtsError).toBeDefined();
  });
});
