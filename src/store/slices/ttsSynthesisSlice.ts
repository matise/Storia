import { Project, ScriptBlock, TtsEngineProvider } from '../../types/storia';
import { getApiKey, hasValidApiKey } from '../../core/storage/keyVault';
import {
  DEFAULT_PEAKS_PER_SECOND,
  DEFAULT_TTS_SAMPLE_RATE,
  encodePcm16ToWavBlob,
  extractWaveformPeaksFromPcm,
  GeminiTtsError,
  synthesizeGeminiAudioWithPeaks,
  synthesizeProceduralSpeechPcm,
} from '../../services/geminiTtsService';
import {
  speakWithBrowserTts,
  stopAllAudioPlayback,
} from '../../core/dsp/LiveAudioPreviewer';
import {
  synthesizeSfxAudio,
  decodeUploadedAudioFileToSfxResult,
  SfxSynthesisResult,
} from '../../services/sfxGeneratorService';
import { stableAudioClient } from '../../core/sfx/stableAudioClient';
import { studioTransportEngine } from '../../core/dsp/StudioTransportEngine';
import { recalculateProjectTimeline } from '../../core/pacing/pacingCalculator';
import {
  computeBlockCacheKey,
  evaluateBlockCacheStatus,
  extractWaveformPeaksFromWavBlob,
  saveBlockAudioToCache,
  deleteBlockAudioFromCache,
  clearAllAudioCache,
  getLatestBlockAudioEntry,
} from '../../core/storage/audioCache';
import {
  StoriaStoreState,
  StoreSliceContext,
  audioRuntimeControllers,
} from '../storeTypes';
import { persistProject } from '../projectPersistence';
import { createLogger } from '../../core/logging';

const log = createLogger('tts:slice');

export type TtsSynthesisSlice = Pick<
  StoriaStoreState,
  | 'synthesizeBlock'
  | 'importSfxAudioFile'
  | 'regenerateBlockAudio'
  | 'deleteBlockAudio'
  | 'rebuildBlockWaveform'
  | 'synthesizeAllBlocks'
  | 'regenerateAllBlocksAudio'
  | 'rebuildAllWaveforms'
  | 'regenerateSpeakerAudio'
  | 'abortBatchSynthesis'
  | 'abortBlockSynthesis'
  | 'abortAllSynthesis'
  | 'deleteSpeakerAudio'
  | 'syncCacheStatuses'
  | 'purgeAudioCache'
>;

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    if (signal?.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export function createTtsSynthesisSlice({
  set,
  get,
}: StoreSliceContext): TtsSynthesisSlice {
  const runBatchSynthesis = async (
    blocksToRender: ScriptBlock[],
    forceRegenerate: boolean
  ) => {
    if (get().isBatchSynthesizing) return;
    const ctrl = new AbortController();
    audioRuntimeControllers.batchSynthesisAbortController = ctrl;
    set({ isBatchSynthesizing: true, ttsErrorMessage: null });

    const { ttsProvider, project } = get();
    const isGeminiCloud = ttsProvider === 'gemini_tts' && hasValidApiKey();
    const isProTts = project.aiSettings.ttsModel.includes('-pro-');
    const pacingDelayMs = isProTts ? 1200 : 350;
    const concurrency = isGeminiCloud
      ? 1
      : Math.min(2, Math.max(1, blocksToRender.length));

    let cursor = 0;
    let failedCount = 0;
    let lastError = '';
    let abortedByFatal = false;

    try {
      await Promise.all(
        Array.from({ length: concurrency }, async () => {
          while (
            cursor < blocksToRender.length &&
            !ctrl.signal.aborted &&
            !abortedByFatal
          ) {
            const blk = blocksToRender[cursor++];
            if (!blk) break;

            const startedAt = Date.now();
            const outcome = await get().synthesizeBlock(blk.id, {
              forceRegenerate,
              preserveError: true,
              batchSignal: ctrl.signal,
            });
            const elapsedMs = Date.now() - startedAt;

            if (outcome && !outcome.ok) {
              failedCount++;
              if (outcome.errorMessage) {
                lastError = outcome.errorMessage;
              }
              if (outcome.fatal) {
                abortedByFatal = true;
                ctrl.abort();
                break;
              }
            }

            // Gentle pacing between real Gemini cloud calls to prevent 429 bursts
            if (
              isGeminiCloud &&
              elapsedMs >= 200 &&
              cursor < blocksToRender.length &&
              !ctrl.signal.aborted &&
              !abortedByFatal
            ) {
              await sleepAbortable(pacingDelayMs, ctrl.signal);
            }
          }
        })
      );

      if (failedCount > 0 && lastError) {
        const lang = get().project.defaultLanguage;
        const summary =
          failedCount > 1
            ? lang === 'hr'
              ? `${failedCount} od ${blocksToRender.length} blokova nije uspjelo. Zadnja greška: ${lastError}`
              : `${failedCount} of ${blocksToRender.length} blocks failed. Last error: ${lastError}`
            : lastError;
        set({ ttsErrorMessage: summary });
      }
    } finally {
      set({ isBatchSynthesizing: false });
      audioRuntimeControllers.batchSynthesisAbortController = null;
    }
  };

  return {
    synthesizeBlock: async (
      blockId: string,
      options?: {
        forceRegenerate?: boolean;
        preserveError?: boolean;
        batchSignal?: AbortSignal;
      }
    ) => {
      const { project, ttsProvider } = get();
      const blockIdx = project.blocks.findIndex((b) => b.id === blockId);
      if (blockIdx < 0) return { ok: true };

      const block = project.blocks[blockIdx];
      const speaker = project.speakers.find((s) => s.id === block.speakerId);
      const language = project.defaultLanguage;
      const ttsModel = project.aiSettings.ttsModel;
      const forceRegen = options?.forceRegenerate === true;
      const previousCacheKey = block.cacheKey;

      const effectiveProvider: TtsEngineProvider =
        ttsProvider === 'gemini_tts' && hasValidApiKey()
          ? 'gemini_tts'
          : 'browser_tts';

      if (
        block.type !== 'sound_effect' &&
        ttsProvider === 'gemini_tts' &&
        !hasValidApiKey()
      ) {
        if (!get().useProceduralFallback) {
          const msg =
            language === 'hr'
              ? 'Unesite Gemini API ključ za Gemini 2.5 TTS ili odaberite Lokalni Preglednik TTS.'
              : 'Enter a Gemini API key for Gemini 2.5 TTS or switch to Local Browser TTS.';
          set({
            ttsErrorMessage: msg,
            isApiKeyModalOpen: true,
          });
          return { ok: false, fatal: true, errorMessage: msg };
        }
      }

      // 1. Check content-addressed IndexedDB / L1 cache first (only when not forcing regen, not stale, and same provider)
      if (
        !forceRegen &&
        block.ttsStatus !== 'stale' &&
        (!block.renderedWithProvider || block.renderedWithProvider === effectiveProvider)
      ) {
        const cacheCheck = await evaluateBlockCacheStatus(
          block,
          speaker,
          language,
          ttsModel
        );
        if (cacheCheck.status === 'ok' && cacheCheck.cachedEntry) {
          const entry = cacheCheck.cachedEntry;
          const nextBlocks = get().project.blocks.map((b) =>
            b.id === blockId
              ? {
                  ...b,
                  ttsStatus: 'ok' as const,
                  lastTtsError: undefined,
                  ttsProgressLabel: undefined,
                  renderedWithProvider: effectiveProvider,
                  cacheKey: entry.cacheKey,
                  generatedAudioUrl: entry.audioUrl,
                  waveformPeaks: entry.waveformPeaks,
                  timepoints: entry.timepoints,
                  estimatedDurationSec: entry.durationSec,
                  audioTokenEstimate: entry.tokensUsed,
                }
              : b
          );
          const nextProject = { ...get().project, blocks: nextBlocks };
          persistProject(nextProject);
          set({ project: nextProject });
          if (block.type !== 'sound_effect' && effectiveProvider === 'browser_tts') {
            speakWithBrowserTts({ text: block.text, speaker, language });
          }
          return { ok: true };
        }
      }

      // 2. Mark block as 'rendering' (preserve existing batch error banner if requested)
      const prevController =
        audioRuntimeControllers.activeBlockSynthesisAbortControllers.get(blockId);
      if (prevController) {
        prevController.abort();
        audioRuntimeControllers.activeBlockSynthesisAbortControllers.delete(blockId);
      }
      const blockAbortController = new AbortController();
      const onBatchAbort = () => blockAbortController.abort();
      if (options?.batchSignal) {
        if (options.batchSignal.aborted) {
          blockAbortController.abort();
        } else {
          options.batchSignal.addEventListener('abort', onBatchAbort, { once: true });
        }
      }
      audioRuntimeControllers.activeBlockSynthesisAbortControllers.set(
        blockId,
        blockAbortController
      );

      set({
        ...(options?.preserveError ? {} : { ttsErrorMessage: null }),
        project: {
          ...get().project,
          blocks: get().project.blocks.map((b) =>
            b.id === blockId
              ? {
                  ...b,
                  ttsStatus: 'rendering' as const,
                  lastTtsError: undefined,
                  ttsProgressLabel: undefined,
                }
              : b
          ),
        },
      });

      try {
        const apiKey = getApiKey();

        let result: {
          audioBlob: Blob;
          waveformPeaks: NonNullable<ScriptBlock['waveformPeaks']>;
          timepoints: NonNullable<ScriptBlock['timepoints']>;
          durationSec: number;
          tokensUsed: number;
          providerUsed: TtsEngineProvider;
        };

        if (block.type === 'sound_effect') {
          const isStableRequested =
            block.sfxEngine === 'stable_audio' ||
            (block.sfxEngine !== 'procedural' &&
              get().isStableAudioDaemonOnline &&
              get().stableAudioModels.some(
                (m) => m.model_name === (block.sfxModelVariant ?? 'small-sfx') && m.is_installed
              ));

          let sfxResult: SfxSynthesisResult;

          if (isStableRequested) {
            try {
              const variant = block.sfxModelVariant ?? 'small-sfx';
              const durationSec = block.sfxDurationSec ?? 3.5;
              const prompt = block.text.trim() || 'Atmospheric sound effect';
              const steps = block.sfxSteps ?? 8;
              const seed = block.sfxSeed ?? -1;

              const audioContext = studioTransportEngine.getAudioContext() ?? undefined;
              const genRes =
                variant === 'small-music' || variant === 'small-music-base'
                  ? await stableAudioClient.generateMusic(
                      { prompt, duration_seconds: durationSec, steps, seed },
                      variant,
                      audioContext
                    )
                  : await stableAudioClient.generateSfx(
                      { prompt, duration_seconds: durationSec, steps, seed },
                      audioContext
                    );

              const extractedPeaks = await extractWaveformPeaksFromWavBlob(genRes.audioBlob);
              const waveformPeaks = extractedPeaks ?? {
                sampleRate: 24000,
                length: 100,
                minPeaks: new Float32Array(100),
                maxPeaks: new Float32Array(100),
                rmsLevels: new Float32Array(100),
              };
              const actualDuration = genRes.audioBuffer
                ? Number(genRes.audioBuffer.duration.toFixed(2))
                : durationSec;

              const words = prompt.split(/\s+/).filter(Boolean);
              const timepoints = words.map((_, idx) => ({
                markName: `blk_${block.id}_w_${idx}`,
                timeSeconds: Number(((idx / Math.max(1, words.length)) * actualDuration).toFixed(3)),
              }));

              sfxResult = {
                audioBlob: genRes.audioBlob,
                waveformPeaks,
                timepoints,
                durationSec: actualDuration,
                tokensUsed: 0,
                ssmlPayload: `<sfx engine="stable-audio-3" model="${variant}" duration="${actualDuration}s">${prompt}</sfx>`,
              };
            } catch (stableErr) {
              log.warn(
                'Stable Audio generation failed, falling back to procedural physical modeling',
                stableErr,
                { blockId: block.id }
              );
              sfxResult = await synthesizeSfxAudio({
                block,
                language,
                apiKey: effectiveProvider === 'gemini_tts' ? apiKey : null,
                useAiCompiler: effectiveProvider === 'gemini_tts' && hasValidApiKey(),
                abortSignal: blockAbortController.signal,
              });
            }
          } else {
            sfxResult = await synthesizeSfxAudio({
              block,
              language,
              apiKey: effectiveProvider === 'gemini_tts' ? apiKey : null,
              useAiCompiler: effectiveProvider === 'gemini_tts' && hasValidApiKey(),
              abortSignal: blockAbortController.signal,
            });
          }

          result = {
            ...sfxResult,
            providerUsed: effectiveProvider,
          };
        } else {
          const precedingBlocks = get().project.blocks.slice(
            Math.max(0, blockIdx - 2),
            blockIdx
          );
          result = await synthesizeGeminiAudioWithPeaks({
            block,
            speaker,
            apiKey,
            language,
            precedingBlocks,
            allSpeakers: get().project.speakers,
            provider: effectiveProvider,
            ttsModel,
            speakImmediatelyOnBrowserTts: effectiveProvider === 'browser_tts',
            abortSignal: blockAbortController.signal,
            onProgress: (prog) => {
              const label =
                prog.phase === 'retrying_minimal'
                  ? language === 'hr'
                    ? 'ponavljam…'
                    : 'retrying…'
                  : prog.totalChunks > 1
                    ? `${prog.chunkIndex}/${prog.totalChunks}`
                    : undefined;
              if (!label) return;
              set({
                project: {
                  ...get().project,
                  blocks: get().project.blocks.map((b) =>
                    b.id === blockId && b.ttsStatus === 'rendering'
                      ? { ...b, ttsProgressLabel: label }
                      : b
                  ),
                },
              });
            },
          });
        }

        const cacheKey = await computeBlockCacheKey(block, speaker, language, ttsModel);
        if (forceRegen && previousCacheKey && previousCacheKey !== cacheKey) {
          await deleteBlockAudioFromCache(block.id, previousCacheKey);
        }
        const savedEntry = await saveBlockAudioToCache({
          blockId: block.id,
          cacheKey,
          audioBlob: result.audioBlob,
          durationSec: result.durationSec,
          tokensUsed: result.tokensUsed,
          timepoints: result.timepoints,
          waveformPeaks: result.waveformPeaks,
        });

        const updatedRawBlocks = get().project.blocks.map((b) =>
          b.id === blockId
            ? {
                ...b,
                ttsStatus: 'ok' as const,
                lastTtsError: undefined,
                ttsProgressLabel: undefined,
                renderedWithProvider: result.providerUsed,
                cacheKey: savedEntry.cacheKey,
                generatedAudioUrl: savedEntry.audioUrl,
                waveformPeaks: savedEntry.waveformPeaks,
                timepoints: savedEntry.timepoints,
                estimatedDurationSec: savedEntry.durationSec,
                audioTokenEstimate: savedEntry.tokensUsed,
              }
            : b
        );

        const { blocks } = recalculateProjectTimeline(
          updatedRawBlocks,
          get().project.speakers,
          get().project.metadata?.targetWpm ?? 140
        );

        const mergedBlocks = blocks.map((b) => {
          if (b.id !== blockId) return b;
          return {
            ...b,
            waveformPeaks: savedEntry.waveformPeaks,
            timepoints: savedEntry.timepoints,
            generatedAudioUrl: savedEntry.audioUrl,
            cacheKey: savedEntry.cacheKey,
            renderedWithProvider: result.providerUsed,
            ttsStatus: 'ok' as const,
            lastTtsError: undefined,
            ttsProgressLabel: undefined,
            estimatedDurationSec: savedEntry.durationSec,
            audioTokenEstimate: savedEntry.tokensUsed,
          };
        });

        const finalProject: Project = {
          ...get().project,
          blocks: mergedBlocks,
          updatedAt: Date.now(),
        };
        persistProject(finalProject);
        set({ project: finalProject });
        return { ok: true };
      } catch (err) {
        if (
          blockAbortController.signal.aborted ||
          options?.batchSignal?.aborted
        ) {
          set({
            project: {
              ...get().project,
              blocks: get().project.blocks.map((b) =>
                b.id === blockId
                  ? {
                      ...b,
                      ttsStatus: b.generatedAudioUrl ? ('ok' as const) : ('stale' as const),
                      ttsProgressLabel: undefined,
                    }
                  : b
              ),
            },
          });
          return { ok: false };
        }
        const msg = err instanceof Error ? err.message : 'TTS Synthesis failed';
        const isFatal =
          err instanceof GeminiTtsError &&
          (err.isQuotaExhaustedZero ||
            err.errorCode === 'AUTH_ERROR' ||
            err.errorCode === 'MISSING_KEY' ||
            err.errorCode === 'QUOTA_EXHAUSTED');

        set({
          ttsErrorMessage: msg,
          project: {
            ...get().project,
            blocks: get().project.blocks.map((b) =>
              b.id === blockId
                ? {
                    ...b,
                    ttsStatus: 'stale' as const,
                    lastTtsError: msg,
                    ttsProgressLabel: undefined,
                  }
                : b
            ),
          },
        });
        return { ok: false, fatal: isFatal, errorMessage: msg };
      } finally {
        options?.batchSignal?.removeEventListener('abort', onBatchAbort);
        if (
          audioRuntimeControllers.activeBlockSynthesisAbortControllers.get(
            blockId
          ) === blockAbortController
        ) {
          audioRuntimeControllers.activeBlockSynthesisAbortControllers.delete(
            blockId
          );
        }
      }
    },

    importSfxAudioFile: async (blockId: string, file: File) => {
      const { project } = get();
      const block = project.blocks.find((b) => b.id === blockId);
      if (!block) return;

      set({
        ttsErrorMessage: null,
        project: {
          ...project,
          blocks: project.blocks.map((b) =>
            b.id === blockId ? { ...b, ttsStatus: 'rendering' as const } : b
          ),
        },
      });

      try {
        await deleteBlockAudioFromCache(block.id, block.cacheKey);
        const decoded = await decodeUploadedAudioFileToSfxResult(file, block.id);

        const updatedBlockSpec: ScriptBlock = {
          ...block,
          type: 'sound_effect',
          sfxCategory: 'custom_upload',
          customAudioFileName: file.name,
          sfxDurationSec: decoded.durationSec,
        };

        const cacheKey = await computeBlockCacheKey(
          updatedBlockSpec,
          undefined,
          project.defaultLanguage
        );

        const savedEntry = await saveBlockAudioToCache({
          blockId: block.id,
          cacheKey,
          audioBlob: decoded.audioBlob,
          durationSec: decoded.durationSec,
          tokensUsed: 0,
          timepoints: decoded.timepoints,
          waveformPeaks: decoded.waveformPeaks,
        });

        const updatedRawBlocks = get().project.blocks.map((b) =>
          b.id === blockId
            ? {
                ...b,
                type: 'sound_effect' as const,
                sfxCategory: 'custom_upload' as const,
                customAudioFileName: file.name,
                sfxDurationSec: decoded.durationSec,
                ttsStatus: 'ok' as const,
                cacheKey: savedEntry.cacheKey,
                generatedAudioUrl: savedEntry.audioUrl,
                waveformPeaks: savedEntry.waveformPeaks,
                timepoints: savedEntry.timepoints,
                estimatedDurationSec: savedEntry.durationSec,
                audioTokenEstimate: 0,
              }
            : b
        );

        const { blocks } = recalculateProjectTimeline(
          updatedRawBlocks,
          get().project.speakers,
          get().project.metadata?.targetWpm ?? 140
        );

        const mergedBlocks = blocks.map((b) => {
          if (b.id !== blockId) return b;
          return {
            ...b,
            sfxCategory: 'custom_upload' as const,
            customAudioFileName: file.name,
            sfxDurationSec: decoded.durationSec,
            estimatedDurationSec: savedEntry.durationSec,
            waveformPeaks: savedEntry.waveformPeaks,
            timepoints: savedEntry.timepoints,
            generatedAudioUrl: savedEntry.audioUrl,
            cacheKey: savedEntry.cacheKey,
            ttsStatus: 'ok' as const,
          };
        });

        const finalProject: Project = {
          ...get().project,
          blocks: mergedBlocks,
          updatedAt: Date.now(),
        };
        persistProject(finalProject);
        set({ project: finalProject });
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Failed to decode uploaded audio file';
        set({
          ttsErrorMessage: msg,
          project: {
            ...get().project,
            blocks: get().project.blocks.map((b) =>
              b.id === blockId ? { ...b, ttsStatus: 'stale' as const } : b
            ),
          },
        });
      }
    },

    regenerateBlockAudio: async (blockId: string) => {
      await get().synthesizeBlock(blockId, { forceRegenerate: true });
    },

    deleteBlockAudio: async (blockId: string) => {
      if (get().playingBlockId === blockId) {
        get().stopAudioPreview();
      }
      const target = get().project.blocks.find((b) => b.id === blockId);
      if (!target) return;

      await deleteBlockAudioFromCache(blockId, target.cacheKey);

      const rawCleared = get().project.blocks.map((b) => {
        if (b.id !== blockId) return b;
        return {
          ...b,
          ttsStatus: 'unrendered' as const,
          cacheKey: undefined,
          generatedAudioUrl: undefined,
          waveformPeaks: undefined,
          timepoints: undefined,
          renderedWithProvider: undefined,
        };
      });

      const { blocks } = recalculateProjectTimeline(
        rawCleared,
        get().project.speakers,
        get().project.metadata?.targetWpm ?? 140
      );

      // Preserve existing waveformPeaks on other blocks that weren't deleted
      const prevPeaksMap = new Map(
        get()
          .project.blocks.filter((b) => b.id !== blockId && b.waveformPeaks)
          .map((b) => [b.id, b.waveformPeaks])
      );
      const merged = blocks.map((b) => ({
        ...b,
        waveformPeaks: prevPeaksMap.get(b.id) ?? b.waveformPeaks,
      }));

      const nextProject: Project = {
        ...get().project,
        blocks: merged,
        updatedAt: Date.now(),
      };
      persistProject(nextProject);
      set({ project: nextProject });
    },

    rebuildBlockWaveform: async (blockId: string) => {
      const { project } = get();
      const block = project.blocks.find((b) => b.id === blockId);
      if (!block) return;
      const speaker = project.speakers.find((s) => s.id === block.speakerId);

      // 1. Check if a cached WAV blob exists for this block so we can re-extract exact PCM peaks
      const cached = await getLatestBlockAudioEntry(block.id, block.cacheKey);
      if (cached && cached.audioBlob) {
        const extractedPeaks = await extractWaveformPeaksFromWavBlob(
          cached.audioBlob,
          DEFAULT_PEAKS_PER_SECOND
        );
        const nextPeaks = extractedPeaks ?? cached.waveformPeaks;
        const saved = await saveBlockAudioToCache({
          blockId: block.id,
          cacheKey: cached.cacheKey,
          audioBlob: cached.audioBlob,
          durationSec: cached.durationSec,
          tokensUsed: cached.tokensUsed,
          timepoints: cached.timepoints,
          waveformPeaks: nextPeaks,
        });

        const nextRawBlocks = get().project.blocks.map((b) =>
          b.id === blockId
            ? {
                ...b,
                waveformPeaks: saved.waveformPeaks,
                timepoints: saved.timepoints,
                generatedAudioUrl: saved.audioUrl,
                estimatedDurationSec: saved.durationSec,
                audioTokenEstimate: saved.tokensUsed,
                ttsStatus: 'ok' as const,
              }
            : b
        );
        const { blocks } = recalculateProjectTimeline(
          nextRawBlocks,
          get().project.speakers,
          get().project.metadata?.targetWpm ?? 140
        );
        const nextProject = { ...get().project, blocks, updatedAt: Date.now() };
        persistProject(nextProject);
        set({ project: nextProject });
        return;
      }

      // 2. If sound_effect block, synthesize via Stable Audio 3 (if active) or physical-modeling SFX
      if (block.type === 'sound_effect') {
        const isStableRequested =
          block.sfxEngine === 'stable_audio' ||
          (block.sfxEngine !== 'procedural' &&
            get().isStableAudioDaemonOnline &&
            get().stableAudioModels.some(
              (m) => m.model_name === (block.sfxModelVariant ?? 'small-sfx') && m.is_installed
            ));

        let sfxResult: SfxSynthesisResult;

        if (isStableRequested) {
          try {
            const variant = block.sfxModelVariant ?? 'small-sfx';
            const durationSec = block.sfxDurationSec ?? 3.5;
            const prompt = block.text.trim() || 'Atmospheric sound effect';
            const steps = block.sfxSteps ?? 8;
            const seed = block.sfxSeed ?? -1;

            const audioContext = studioTransportEngine.getAudioContext() ?? undefined;
            const genRes =
              variant === 'small-music' || variant === 'small-music-base'
                ? await stableAudioClient.generateMusic(
                    { prompt, duration_seconds: durationSec, steps, seed },
                    variant,
                    audioContext
                  )
                : await stableAudioClient.generateSfx(
                    { prompt, duration_seconds: durationSec, steps, seed },
                    audioContext
                  );

            const extractedPeaks = await extractWaveformPeaksFromWavBlob(genRes.audioBlob);
            const waveformPeaks = extractedPeaks ?? {
              sampleRate: 24000,
              length: 100,
              minPeaks: new Float32Array(100),
              maxPeaks: new Float32Array(100),
              rmsLevels: new Float32Array(100),
            };
            const actualDuration = genRes.audioBuffer
              ? Number(genRes.audioBuffer.duration.toFixed(2))
              : durationSec;

            const words = prompt.split(/\s+/).filter(Boolean);
            const timepoints = words.map((_, idx) => ({
              markName: `blk_${block.id}_w_${idx}`,
              timeSeconds: Number(((idx / Math.max(1, words.length)) * actualDuration).toFixed(3)),
            }));

            sfxResult = {
              audioBlob: genRes.audioBlob,
              waveformPeaks,
              timepoints,
              durationSec: actualDuration,
              tokensUsed: 0,
              ssmlPayload: `<sfx engine="stable-audio-3" model="${variant}" duration="${actualDuration}s">${prompt}</sfx>`,
            };
          } catch (stableErr) {
            log.warn(
              'Stable Audio batch generation failed, falling back to procedural physical modeling',
              stableErr,
              { blockId: block.id }
            );
            sfxResult = await synthesizeSfxAudio({
              block,
              language: project.defaultLanguage,
              useAiCompiler: false,
            });
          }
        } else {
          sfxResult = await synthesizeSfxAudio({
            block,
            language: project.defaultLanguage,
            useAiCompiler: false,
          });
        }
        const cacheKey = await computeBlockCacheKey(
          block,
          undefined,
          project.defaultLanguage
        );
        const saved = await saveBlockAudioToCache({
          blockId: block.id,
          cacheKey,
          audioBlob: sfxResult.audioBlob,
          durationSec: sfxResult.durationSec,
          tokensUsed: sfxResult.tokensUsed,
          timepoints: sfxResult.timepoints,
          waveformPeaks: sfxResult.waveformPeaks,
        });

        const nextRawBlocks = get().project.blocks.map((b) =>
          b.id === blockId
            ? {
                ...b,
                waveformPeaks: saved.waveformPeaks,
                timepoints: saved.timepoints,
                generatedAudioUrl: saved.audioUrl,
                cacheKey: saved.cacheKey,
                estimatedDurationSec: saved.durationSec,
                audioTokenEstimate: saved.tokensUsed,
                ttsStatus: 'ok' as const,
              }
            : b
        );
        const { blocks } = recalculateProjectTimeline(
          nextRawBlocks,
          get().project.speakers,
          get().project.metadata?.targetWpm ?? 140
        );
        const nextProject = { ...get().project, blocks, updatedAt: Date.now() };
        persistProject(nextProject);
        set({ project: nextProject });
        return;
      }

      // 3. Otherwise compute fresh speech-cadence PCM & SoA WaveformPeakData pyramid
      const envelope = synthesizeProceduralSpeechPcm({
        block,
        speaker,
        sampleRate: DEFAULT_TTS_SAMPLE_RATE,
        targetWpm: project.metadata?.targetWpm ?? 140,
      });
      const waveformPeaks = extractWaveformPeaksFromPcm(
        envelope.pcmInt16,
        DEFAULT_TTS_SAMPLE_RATE,
        DEFAULT_PEAKS_PER_SECOND
      );
      const audioBlob = encodePcm16ToWavBlob(
        envelope.pcmBytes,
        DEFAULT_TTS_SAMPLE_RATE,
        1
      );
      const cacheKey = await computeBlockCacheKey(
        block,
        speaker,
        project.defaultLanguage,
        project.aiSettings.ttsModel
      );
      const tokensUsed = Math.ceil(envelope.durationSec * 25);

      const saved = await saveBlockAudioToCache({
        blockId: block.id,
        cacheKey,
        audioBlob,
        durationSec: envelope.durationSec,
        tokensUsed,
        timepoints: envelope.timepoints,
        waveformPeaks,
      });

      const nextRawBlocks = get().project.blocks.map((b) =>
        b.id === blockId
          ? {
              ...b,
              waveformPeaks: saved.waveformPeaks,
              timepoints: saved.timepoints,
              generatedAudioUrl: saved.audioUrl,
              cacheKey: saved.cacheKey,
              estimatedDurationSec: saved.durationSec,
              audioTokenEstimate: saved.tokensUsed,
              ttsStatus: 'ok' as const,
            }
          : b
      );
      const { blocks } = recalculateProjectTimeline(
        nextRawBlocks,
        get().project.speakers,
        get().project.metadata?.targetWpm ?? 140
      );
      const nextProject = { ...get().project, blocks, updatedAt: Date.now() };
      persistProject(nextProject);
      set({ project: nextProject });
    },

    synthesizeAllBlocks: async () => {
      const blocksToRender = get().project.blocks.filter(
        (b) => b.ttsStatus !== 'ok' || !b.generatedAudioUrl
      );
      await runBatchSynthesis(blocksToRender, true);
    },

    regenerateAllBlocksAudio: async () => {
      const allBlocks = [...get().project.blocks];
      await runBatchSynthesis(allBlocks, true);
    },

    rebuildAllWaveforms: async () => {
      const allBlocks = [...get().project.blocks];
      for (const blk of allBlocks) {
        await get().rebuildBlockWaveform(blk.id);
      }
    },

    regenerateSpeakerAudio: async (speakerId: string) => {
      const speakerBlocks = get().project.blocks.filter(
        (b) => b.speakerId === speakerId
      );
      await runBatchSynthesis(speakerBlocks, true);
    },

    abortBatchSynthesis: () => {
      if (audioRuntimeControllers.batchSynthesisAbortController) {
        audioRuntimeControllers.batchSynthesisAbortController.abort();
        audioRuntimeControllers.batchSynthesisAbortController = null;
      }
      for (const ctrl of audioRuntimeControllers.activeBlockSynthesisAbortControllers.values()) {
        ctrl.abort();
      }
      audioRuntimeControllers.activeBlockSynthesisAbortControllers.clear();

      set({
        isBatchSynthesizing: false,
        project: {
          ...get().project,
          blocks: get().project.blocks.map((b) =>
            b.ttsStatus === 'rendering'
              ? {
                  ...b,
                  ttsStatus: b.generatedAudioUrl ? ('ok' as const) : ('stale' as const),
                }
              : b
          ),
        },
      });
    },

    abortBlockSynthesis: (blockId: string) => {
      const ctrl =
        audioRuntimeControllers.activeBlockSynthesisAbortControllers.get(blockId);
      if (ctrl) {
        ctrl.abort();
        audioRuntimeControllers.activeBlockSynthesisAbortControllers.delete(
          blockId
        );
      }
      set({
        project: {
          ...get().project,
          blocks: get().project.blocks.map((b) =>
            b.id === blockId && b.ttsStatus === 'rendering'
              ? {
                  ...b,
                  ttsStatus: b.generatedAudioUrl ? ('ok' as const) : ('stale' as const),
                }
              : b
          ),
        },
      });
    },

    abortAllSynthesis: () => {
      get().abortBatchSynthesis();
    },

    deleteSpeakerAudio: async (speakerId: string) => {
      const speakerBlocks = get().project.blocks.filter(
        (b) => b.speakerId === speakerId
      );
      for (const blk of speakerBlocks) {
        await get().deleteBlockAudio(blk.id);
      }
    },

    syncCacheStatuses: async () => {
      const currentProject = get().project;
      const speakerMap = new Map(currentProject.speakers.map((s) => [s.id, s]));
      let changed = false;

      const updatedBlocks = await Promise.all(
        currentProject.blocks.map(async (b) => {
          if (b.ttsStatus === 'rendering') return b;
          const spk = b.speakerId ? speakerMap.get(b.speakerId) : undefined;
          const res = await evaluateBlockCacheStatus(
            b,
            spk,
            currentProject.defaultLanguage,
            currentProject.aiSettings.ttsModel
          );
          if (res.status === 'ok' && res.cachedEntry) {
            if (b.ttsStatus !== 'ok' || !b.waveformPeaks) {
              changed = true;
              return {
                ...b,
                ttsStatus: 'ok' as const,
                cacheKey: res.cachedEntry.cacheKey,
                generatedAudioUrl: res.cachedEntry.audioUrl,
                waveformPeaks: res.cachedEntry.waveformPeaks,
                timepoints: res.cachedEntry.timepoints,
              };
            }
          } else if (b.ttsStatus === 'ok' && res.status === 'stale') {
            changed = true;
            return {
              ...b,
              ttsStatus: 'stale' as const,
            };
          }
          return b;
        })
      );

      if (changed) {
        const latestProject = get().project;
        if (latestProject.id !== currentProject.id) return;
        const updatedById = new Map(updatedBlocks.map((b) => [b.id, b]));
        const mergedBlocks = latestProject.blocks.map((latestBlock) => {
          if (latestBlock.ttsStatus === 'rendering') return latestBlock;
          const synced = updatedById.get(latestBlock.id);
          if (!synced || synced.text !== latestBlock.text) return latestBlock;
          return {
            ...latestBlock,
            ttsStatus: synced.ttsStatus,
            cacheKey: synced.cacheKey,
            generatedAudioUrl: synced.generatedAudioUrl,
            waveformPeaks: synced.waveformPeaks,
            timepoints: synced.timepoints,
          };
        });
        const nextProject = { ...latestProject, blocks: mergedBlocks };
        persistProject(nextProject);
        set({ project: nextProject });
      }
    },

    purgeAudioCache: async () => {
      stopAllAudioPlayback();
      await clearAllAudioCache();
      const rawCleared = get().project.blocks.map((b) => ({
        ...b,
        ttsStatus: 'unrendered' as const,
        cacheKey: undefined,
        generatedAudioUrl: undefined,
        waveformPeaks: undefined,
        timepoints: undefined,
        renderedWithProvider: undefined,
      }));
      const { blocks } = recalculateProjectTimeline(
        rawCleared,
        get().project.speakers,
        get().project.metadata?.targetWpm ?? 140
      );
      const nextProject = { ...get().project, blocks };
      persistProject(nextProject);
      set({
        project: nextProject,
        playingBlockId: null,
        previewingSpeakerId: null,
      });
    },
  };
}
