import React from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Feather,
  Headphones,
  Loader2,
  MessageSquarePlus,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  XCircle,
  Zap,
  Dices,
} from 'lucide-react';
import { createBlocksContextBlock } from '../../services/agent/agentContextBuilder';
import {
  BlockType,
  ScriptBlock,
  SfxCategoryPreset,
  SfxEngineType,
  Speaker,
} from '../../types/storia';
import { useStoriaStore } from '../../store/useStoriaStore';
import { useTranslation } from '../../i18n/useTranslation';
import {
  formatDurationReadout,
} from '../../core/pacing/pacingCalculator';
import { restoreCroatianDiacritics } from '../../core/tts/croatianTextNormalizer';
import { transformToDubrovnikDialect } from '../../core/dubrovnik/dubrovnikPhonetics';
import { getActivePreviewElapsedSec } from '../../core/dsp/LiveAudioPreviewer';
import { WaveformCanvas } from './WaveformCanvas';
import { UnifiedScriptEditor } from './UnifiedScriptEditor';
import { generateBlockThemeStyle } from '../../core/theme/scriptBlockTheme';
import { useUiProfile } from '../../hooks/useUiProfile';

interface ScriptBlockCardProps {
  block: ScriptBlock;
  index: number;
  totalBlocks: number;
  speakers?: Speaker[];
  isSelected: boolean;
  isActivePlayheadBlock?: boolean;
  blockPlayheadProgress?: number; // 0.0 to 1.0
  activeWordIndex?: number; // >= 0 when karaoke highlight is active
  onSeekWithinBlock?: (block: ScriptBlock, progress: number) => void;
  onScrubStateChange?: (isScrubbing: boolean) => void;
}

export const ScriptBlockCard: React.FC<ScriptBlockCardProps> = ({
  block,
  index,
  totalBlocks,
  speakers,
  isSelected,
  isActivePlayheadBlock = false,
  blockPlayheadProgress = 0,
  activeWordIndex = -1,
  onSeekWithinBlock,
  onScrubStateChange,
}) => {
  const { t } = useTranslation();
  const uiProfile = useUiProfile();
  const selectBlock = useStoriaStore((s) => s.selectBlock);
  const selectedBlockIds = useStoriaStore((s) => s.selectedBlockIds);
  const toggleBlockSelection = useStoriaStore((s) => s.toggleBlockSelection);
  const selectBlockRange = useStoriaStore((s) => s.selectBlockRange);
  const addContextBlockToActiveChat = useStoriaStore(
    (s) => s.addContextBlockToActiveChat
  );
  const updateBlock = useStoriaStore((s) => s.updateBlock);
  const deleteBlock = useStoriaStore((s) => s.deleteBlock);
  const moveBlockRelative = useStoriaStore((s) => s.moveBlockRelative);
  const addBlock = useStoriaStore((s) => s.addBlock);
  const synthesizeBlock = useStoriaStore((s) => s.synthesizeBlock);
  const abortBlockSynthesis = useStoriaStore((s) => s.abortBlockSynthesis);
  const importSfxAudioFile = useStoriaStore((s) => s.importSfxAudioFile);
  const regenerateBlockAudio = useStoriaStore((s) => s.regenerateBlockAudio);
  const rebuildBlockWaveform = useStoriaStore((s) => s.rebuildBlockWaveform);
  const deleteBlockAudio = useStoriaStore((s) => s.deleteBlockAudio);
  const auditionBlock = useStoriaStore((s) => s.auditionBlock);
  const playingBlockId = useStoriaStore((s) => s.playingBlockId);
  const stopAudioPreview = useStoriaStore((s) => s.stopAudioPreview);
  const previewSpeakerVoice = useStoriaStore((s) => s.previewSpeakerVoice);
  const previewingSpeakerId = useStoriaStore((s) => s.previewingSpeakerId);
  const toggleSpeakerEq = useStoriaStore((s) => s.toggleSpeakerEq);
  const toggleSpeakerDynamics = useStoriaStore((s) => s.toggleSpeakerDynamics);
  const isStableAudioDaemonOnline = useStoriaStore((s) => s.isStableAudioDaemonOnline);
  const stableAudioModels = useStoriaStore((s) => s.stableAudioModels);
  const setBackgroundServicesModalOpen = useStoriaStore(
    (s) => s.setBackgroundServicesModalOpen
  );
  const sfxFileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [localScrubProgress, setLocalScrubProgress] = React.useState(0);
  const [isLocalScrubbing, setIsLocalScrubbing] = React.useState(false);
  const isPlayingThisBlock = playingBlockId === block.id;
  const [liveAuditionElapsedSec, setLiveAuditionElapsedSec] = React.useState<number | null>(null);

  React.useEffect(() => {
    if (!isPlayingThisBlock) {
      setLiveAuditionElapsedSec(null);
      return;
    }

    let animId: number;
    const update = () => {
      const elapsed = getActivePreviewElapsedSec();
      if (elapsed !== null) {
        setLiveAuditionElapsedSec(elapsed);
      }
      animId = requestAnimationFrame(update);
    };
    animId = requestAnimationFrame(update);
    return () => {
      cancelAnimationFrame(animId);
    };
  }, [isPlayingThisBlock]);

  React.useEffect(() => {
    if (!isLocalScrubbing && (isSelected || isActivePlayheadBlock)) {
      setLocalScrubProgress(blockPlayheadProgress);
    }
  }, [blockPlayheadProgress, isLocalScrubbing, isSelected, isActivePlayheadBlock]);

  const storeSpeakers = useStoriaStore((s) => s.project.speakers);
  const resolvedSpeakers = speakers ?? storeSpeakers;
  const activeSpeaker = resolvedSpeakers.find((s) => s.id === block.speakerId);
  const durationSec = block.estimatedDurationSec ?? 0;
  const tokens = block.audioTokenEstimate ?? 0;

  const auditionProgress =
    isPlayingThisBlock && liveAuditionElapsedSec !== null && durationSec > 0
      ? Math.min(1, Math.max(0, liveAuditionElapsedSec / durationSec))
      : null;

  const effectiveProgress = isLocalScrubbing
    ? localScrubProgress
    : auditionProgress !== null
      ? auditionProgress
      : blockPlayheadProgress;

  const handleScrubberClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    selectBlock(block.id);
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const prog = Math.max(0, Math.min(1, clickX / rect.width));
    setLocalScrubProgress(prog);
    onSeekWithinBlock?.(block, prog);
    if (isPlayingThisBlock || Boolean(isActivePlayheadBlock)) {
      void auditionBlock(block.id, prog * durationSec);
    }
  };

  const handleScrubberPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    selectBlock(block.id);
    const target = e.currentTarget;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture fails in test environments
    }
    setIsLocalScrubbing(true);
    onScrubStateChange?.(true);

    const rect = target.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const prog = Math.max(0, Math.min(1, clickX / rect.width));
    setLocalScrubProgress(prog);
    onSeekWithinBlock?.(block, prog);
    if (isPlayingThisBlock || Boolean(isActivePlayheadBlock)) {
      void auditionBlock(block.id, prog * durationSec);
    }
  };

  const handleScrubberPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isLocalScrubbing) return;
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const prog = Math.max(0, Math.min(1, clickX / rect.width));
    setLocalScrubProgress(prog);
    onSeekWithinBlock?.(block, prog);
  };

  const handleScrubberPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isLocalScrubbing) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    setIsLocalScrubbing(false);
    onScrubStateChange?.(false);
  };
  const isPreviewingThisSpeaker =
    Boolean(activeSpeaker) && previewingSpeakerId === activeSpeaker?.id;

  const eqEnabled = activeSpeaker?.voice?.acoustics?.biquadEq?.enabled ?? true;
  const dynEnabled = activeSpeaker?.voice?.acoustics?.compression?.enabled ?? true;
  const hasGeneratedAudioOrPeaks =
    block.ttsStatus === 'ok' ||
    block.ttsStatus === 'stale' ||
    Boolean(block.waveformPeaks) ||
    Boolean(block.generatedAudioUrl);

  const placeholder =
    block.type === 'dialogue'
      ? t('dialoguePlaceholder')
      : block.type === 'narration'
        ? t('narrationPlaceholder')
        : block.type === 'sound_effect'
          ? t('sfxPlaceholder')
          : t('directionPlaceholder');

  const statusBadge =
    block.ttsStatus === 'ok' ? (
      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-950/70 border border-emerald-700/60 text-emerald-300">
        {t('ttsOk')}
      </span>
    ) : block.ttsStatus === 'stale' ? (
      <span
        className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold border ${
          block.lastTtsError
            ? 'bg-rose-950/70 border-rose-700/60 text-rose-300'
            : 'bg-amber-950/70 border-amber-700/60 text-amber-300'
        }`}
        title={block.lastTtsError || undefined}
      >
        {block.lastTtsError ? 'ERR' : t('ttsStale')}
      </span>
    ) : block.ttsStatus === 'rendering' ? (
      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-indigo-950/80 border border-indigo-600/60 text-indigo-300 flex items-center gap-1">
        <Loader2 className="w-2.5 h-2.5 animate-spin" />
        <span>
          {block.ttsProgressLabel
            ? `${t('ttsRendering')} (${block.ttsProgressLabel})`
            : t('ttsRendering')}
        </span>
      </span>
    ) : (
      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-medium bg-slate-900 border border-slate-800 text-slate-400">
        {t('ttsUnrendered')}
      </span>
    );

  const handleAutoRestoreCroatianDiacritics = (e: React.MouseEvent) => {
    e.stopPropagation();
    const fixedText = restoreCroatianDiacritics(block.text);
    const fixedNotes = block.directorNotes
      ? restoreCroatianDiacritics(block.directorNotes)
      : block.directorNotes;
    updateBlock(block.id, {
      text: fixedText,
      directorNotes: fixedNotes,
    });
  };

  const project = useStoriaStore((s) => s.project);

  const handleApplyDubrovnikDialect = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!block.text) return;
    const transformed = transformToDubrovnikDialect(
      block.text,
      project.dubrovnikRegister ?? 'contemporary'
    );
    updateBlock(block.id, {
      text: transformed,
    });
  };

  const isCollapsed = Boolean(block.isCollapsed);

  const accentColor =
    block.type === 'sound_effect'
      ? '#f59e0b'
      : (activeSpeaker?.color ?? '#6366f1');

  const [isHovered, setIsHovered] = React.useState(false);
  const themeStyle = React.useMemo(() => {
    return generateBlockThemeStyle(
      accentColor,
      isSelected,
      isPlayingThisBlock || Boolean(isActivePlayheadBlock),
      isHovered
    );
  }, [accentColor, isSelected, isPlayingThisBlock, isActivePlayheadBlock, isHovered]);

  const isMultiSelected = selectedBlockIds.includes(block.id);

  const handleCardClick = (e: React.MouseEvent) => {
    if (e.shiftKey) {
      e.preventDefault();
      selectBlockRange(block.id);
    } else if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      toggleBlockSelection(block.id);
    } else {
      selectBlock(block.id);
    }
  };

  return (
    <div
      id={`script-block-card-${block.id}`}
      data-testid={`script-block-card-${block.id}`}
      data-multi-selected={isMultiSelected ? 'true' : 'false'}
      onClick={handleCardClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        background: themeStyle.background,
        borderTopColor: isMultiSelected && !isSelected ? '#818cf8' : themeStyle.borderTopColor,
        borderRightColor: isMultiSelected && !isSelected ? '#818cf8' : themeStyle.borderRightColor,
        borderBottomColor: isMultiSelected && !isSelected ? '#818cf8' : themeStyle.borderBottomColor,
        borderLeftColor: themeStyle.borderLeftColor,
        borderLeftWidth: '3.5px',
        boxShadow: themeStyle.boxShadow,
      }}
      className={`rounded-md border transition-all [container-type:inline-size] ${
        isCollapsed
          ? 'px-2 py-1'
          : uiProfile.density === 'compact'
            ? 'px-2 py-1.5'
            : 'px-2.5 py-2'
      }`}
    >
      {/* 1. Collapsed Mode: Single Clean Compact Summary Strip */}
      {isCollapsed ? (
        <div className="flex items-center justify-between gap-2 text-xs">
          {/* Left: Multi-Select Checkbox + Collapse Toggle + Index + Speaker Badge + Dialogue Text Snippet */}
          <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
            <button
              type="button"
              data-testid={`select-block-checkbox-${block.id}`}
              onClick={(e) => {
                e.stopPropagation();
                toggleBlockSelection(block.id);
              }}
              title="Toggle block multi-selection (Ctrl+Click / Shift+Click)"
              className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
                isMultiSelected
                  ? 'text-indigo-400 hover:text-indigo-300'
                  : 'text-slate-600 hover:text-slate-300'
              }`}
            >
              {isMultiSelected ? (
                <CheckSquare className="w-3.5 h-3.5" />
              ) : (
                <Square className="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              data-testid={`pin-block-to-chat-${block.id}`}
              onClick={(e) => {
                e.stopPropagation();
                addContextBlockToActiveChat(
                  createBlocksContextBlock([block], { pinned: true })
                );
              }}
              title="Add block to Agent Chat context"
              className="p-0.5 rounded bg-slate-950 hover:bg-indigo-950/80 border border-slate-800 hover:border-indigo-600/60 text-slate-400 hover:text-indigo-300 transition-colors cursor-pointer shrink-0"
            >
              <MessageSquarePlus className="w-3 h-3" />
            </button>
            <div className="flex items-center rounded bg-slate-950 border border-slate-800 p-0.5 shrink-0">
              <button
                type="button"
                data-testid={`toggle-collapse-block-${block.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  updateBlock(block.id, { isCollapsed: false });
                }}
                title={t('expandBlockTooltip')}
                className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <span className="px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-400">
                #{index + 1}
              </span>
            </div>

            {/* Speaker / SFX Badge */}
            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{
                  backgroundColor:
                    block.type === 'sound_effect'
                      ? '#f59e0b'
                      : (activeSpeaker?.color ?? '#6366f1'),
                }}
              />
              <span className="font-semibold text-slate-200 text-xs">
                {block.type === 'sound_effect' ? 'SFX' : (activeSpeaker?.name ?? 'Narrator')}:
              </span>
            </div>

            {/* Spoken text preview - flexes to fill available space */}
            <span className="truncate text-slate-300 text-xs italic flex-1">
              {block.text || placeholder}
            </span>

            {/* Director Notes if present */}
            {block.directorNotes && (
              <span className="hidden md:inline-block px-1.5 py-0.2 rounded bg-indigo-950/60 border border-indigo-800/40 text-[10px] font-mono text-indigo-300 truncate max-w-[200px] shrink-0">
                {block.directorNotes}
              </span>
            )}
          </div>

          {/* Right: Mini Transport Controls, duration, minimal reorder & delete */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Collapsed Mode Mini Transport Controls (replaces static TTS badge) */}
            {block.ttsStatus === 'rendering' ? (
              <button
                type="button"
                data-testid={`abort-block-btn-${block.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  abortBlockSynthesis(block.id);
                }}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono bg-rose-950/80 border border-rose-700/60 text-rose-300 animate-pulse cursor-pointer"
                title={t('stopGeneration')}
              >
                <Square className="w-2.5 h-2.5 fill-current text-rose-400" />
                <span className="hidden sm:inline">{t('stopGeneration')}</span>
              </button>
            ) : (
              <div
                data-testid={`collapsed-transport-${block.id}`}
                className="flex items-center gap-1 bg-slate-950/90 border border-slate-800 rounded px-1.5 py-0.5"
              >
                {/* Play / Pause Toggle Button */}
                <button
                  type="button"
                  data-testid={`collapsed-play-btn-${block.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectBlock(block.id);
                    const isCurrentlyPlaying = isPlayingThisBlock || Boolean(isActivePlayheadBlock);
                    if (isCurrentlyPlaying) {
                      stopAudioPreview();
                    } else {
                      const startOffset =
                        effectiveProgress >= 0.98 ? 0 : effectiveProgress * durationSec;
                      if (effectiveProgress >= 0.98) {
                        setLocalScrubProgress(0);
                        onSeekWithinBlock?.(block, 0);
                      } else {
                        onSeekWithinBlock?.(block, effectiveProgress);
                      }
                      void auditionBlock(block.id, startOffset);
                    }
                  }}
                  title={
                    isPlayingThisBlock || Boolean(isActivePlayheadBlock)
                      ? t('pause')
                      : t('blockWaveformPlayTooltip')
                  }
                  className={`p-1 rounded text-xs transition-colors cursor-pointer ${isPlayingThisBlock || Boolean(isActivePlayheadBlock)
                    ? 'bg-emerald-600 text-white shadow-xs shadow-emerald-950/40'
                    : 'hover:bg-slate-800 text-emerald-400 hover:text-emerald-300'
                    }`}
                >
                  {isPlayingThisBlock || Boolean(isActivePlayheadBlock) ? (
                    <Pause className="w-2.5 h-2.5 fill-current" />
                  ) : (
                    <Play className="w-2.5 h-2.5 fill-current" />
                  )}
                </button>

                {/* Restart / Jump to 0:00 Button */}
                <button
                  type="button"
                  data-testid={`collapsed-restart-btn-${block.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectBlock(block.id);
                    setLocalScrubProgress(0);
                    onSeekWithinBlock?.(block, 0);
                    if (isPlayingThisBlock || Boolean(isActivePlayheadBlock)) {
                      void auditionBlock(block.id, 0);
                    }
                  }}
                  title={t('blockWaveformRestartTooltip')}
                  className="p-1 rounded hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                </button>

                {/* Mini Progress Scrubber Bar with Playhead Needle */}
                <div
                  data-testid={`collapsed-scrubber-${block.id}`}
                  title="Click and drag to seek within block"
                  onClick={handleScrubberClick}
                  onPointerDown={handleScrubberPointerDown}
                  onPointerMove={handleScrubberPointerMove}
                  onPointerUp={handleScrubberPointerUp}
                  onPointerCancel={handleScrubberPointerUp}
                  className="w-14 sm:w-20 h-2.5 bg-slate-900 border border-slate-800/80 rounded-xs relative overflow-hidden cursor-pointer shrink-0 select-none group/scrubber"
                >
                  <div
                    className={`h-full bg-emerald-500/85 ${isPlayingThisBlock || Boolean(isActivePlayheadBlock)
                      ? 'transition-none'
                      : 'transition-[width] duration-75'
                      }`}
                    style={{
                      width: `${Math.max(0, Math.min(100, effectiveProgress * 100))}%`,
                    }}
                  />
                  {/* Scrubber Playhead Needle Thumb */}
                  <div
                    className={`absolute top-0 bottom-0 w-1 bg-white shadow-xs rounded-full pointer-events-none transition-opacity ${effectiveProgress > 0 && effectiveProgress < 1
                      ? 'opacity-100'
                      : 'opacity-0 group-hover/scrubber:opacity-100'
                      }`}
                    style={{
                      left: `calc(${Math.max(0, Math.min(100, effectiveProgress * 100))}% - 2px)`,
                    }}
                  />
                </div>
              </div>
            )}

            <span
              className={`font-mono text-[11px] tabular-nums shrink-0 ${isActivePlayheadBlock || isPlayingThisBlock
                ? 'text-emerald-400 font-semibold'
                : 'text-slate-400'
                }`}
              title={`Position: ${formatDurationReadout(effectiveProgress * durationSec, true)} / ${formatDurationReadout(durationSec, true)}`}
            >
              {isActivePlayheadBlock || isPlayingThisBlock
                ? `${formatDurationReadout(effectiveProgress * durationSec, true)} / ${formatDurationReadout(durationSec, true)}`
                : formatDurationReadout(durationSec, true)}
            </span>

            {/* Quick Reorder & Delete */}
            <div className="flex items-center gap-0.5 bg-slate-950/90 border border-slate-800/90 rounded p-0.5">
              <button
                type="button"
                disabled={index === 0}
                onClick={(e) => {
                  e.stopPropagation();
                  moveBlockRelative(block.id, 'up');
                }}
                title={t('moveUp')}
                className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              >
                <ArrowUp className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={index === totalBlocks - 1}
                onClick={(e) => {
                  e.stopPropagation();
                  moveBlockRelative(block.id, 'down');
                }}
                title={t('moveDown')}
                className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              >
                <ArrowDown className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={totalBlocks <= 1}
                onClick={(e) => {
                  e.stopPropagation();
                  deleteBlock(block.id);
                }}
                title={t('deleteBlock')}
                className="p-0.5 rounded hover:bg-rose-950/60 text-slate-500 hover:text-rose-400 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* 2. Expanded Mode: Full Top Bar, Script Editor & Waveform Strip */
        <>
          {/* Top Bar: Block Index + Collapse Toggle, Type, Speaker, Didaskalije, Status, Tools, Reorder & Delete */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
            {/* Left Side: Multi-Select Checkbox, Collapse Button, Index, Type, Speaker, SFX Controls, Director Notes */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                data-testid={`select-block-checkbox-${block.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleBlockSelection(block.id);
                }}
                title="Toggle block multi-selection (Ctrl+Click / Shift+Click)"
                className={`p-0.5 rounded transition-colors cursor-pointer shrink-0 ${
                  isMultiSelected
                    ? 'text-indigo-400 hover:text-indigo-300'
                    : 'text-slate-600 hover:text-slate-300'
                }`}
              >
                {isMultiSelected ? (
                  <CheckSquare className="w-3.5 h-3.5" />
                ) : (
                  <Square className="w-3.5 h-3.5" />
                )}
              </button>

              {/* Quick Pin Block to Agent Chat Context */}
              <button
                type="button"
                data-testid={`pin-block-to-chat-${block.id}`}
                onClick={(e) => {
                  e.stopPropagation();
                  addContextBlockToActiveChat(
                    createBlocksContextBlock([block], { pinned: true })
                  );
                }}
                title="Add block to Agent Chat context"
                className="p-0.5 rounded bg-slate-950 hover:bg-indigo-950/80 border border-slate-800 hover:border-indigo-600/60 text-slate-400 hover:text-indigo-300 transition-colors cursor-pointer shrink-0"
              >
                <MessageSquarePlus className="w-3 h-3" />
              </button>

              {/* Collapse / Expand Toggle Button + Index Pill */}
              <div className="flex items-center rounded bg-slate-950 border border-slate-800 p-0.5">
                <button
                  type="button"
                  data-testid={`toggle-collapse-block-${block.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    updateBlock(block.id, { isCollapsed: true });
                  }}
                  title={t('collapseBlockTooltip')}
                  className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <span className="px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-300">
                  #{index + 1}
                </span>
              </div>

              {/* Block Type Selector */}
              <select
                aria-label="Block Type"
                value={block.type}
                onChange={(e) =>
                  updateBlock(block.id, { type: e.target.value as BlockType })
                }
                className="bg-slate-950 border border-slate-800 rounded px-2 py-0.5 text-xs font-medium text-slate-300 focus:outline-none focus:border-indigo-500"
              >
                <option value="dialogue">{t('typeDialogue')}</option>
                <option value="narration">{t('typeNarration')}</option>
                <option value="sound_effect">{t('typeSfx')}</option>
                <option value="direction">{t('typeDirection')}</option>
              </select>

              {/* Speaker Selector + Inline Speaker Preview & EQ/Dynamics Toggles */}
              {(block.type === 'dialogue' || block.type === 'narration') && activeSpeaker && (
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: activeSpeaker.color }}
                  />
                  <select
                    aria-label="Speaker"
                    value={block.speakerId ?? ''}
                    onChange={(e) =>
                      updateBlock(block.id, { speakerId: e.target.value })
                    }
                    className="bg-slate-950 border border-slate-800 rounded px-2 py-0.5 text-xs font-semibold text-slate-100 focus:outline-none focus:border-indigo-500"
                  >
                    {resolvedSpeakers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>

                  {/* Inline Speaker Preview Audition Tool on Block Editor */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void previewSpeakerVoice(activeSpeaker.id, block.text);
                    }}
                    title={`${t('previewSpeakerVoice')}: ${activeSpeaker.name}`}
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium border flex items-center gap-1 transition-colors cursor-pointer ${isPreviewingThisSpeaker
                      ? 'bg-emerald-600 border-emerald-500 text-white'
                      : 'bg-slate-950 hover:bg-slate-800 border-slate-800 text-slate-300'
                      }`}
                  >
                    <Headphones className="w-3 h-3 text-indigo-400" />
                    <span>{activeSpeaker.voice.baseVoice}</span>
                  </button>

                  {/* Inline Speaker EQ Toggle */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSpeakerEq(activeSpeaker.id);
                    }}
                    title="Toggle Speaker 3-Band Biquad EQ"
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${eqEnabled
                      ? 'bg-indigo-950/70 border-indigo-700/60 text-indigo-300'
                      : 'bg-slate-950 border-slate-800 text-slate-500 line-through'
                      }`}
                  >
                    {t('eqToggleLabel')}:{eqEnabled ? 'ON' : 'OFF'}
                  </button>

                  {/* Inline Speaker Dynamics Compressor Toggle */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleSpeakerDynamics(activeSpeaker.id);
                    }}
                    title="Toggle Speaker Dynamics Compressor"
                    className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold border transition-colors cursor-pointer ${dynEnabled
                      ? 'bg-emerald-950/70 border-emerald-700/60 text-emerald-300'
                      : 'bg-slate-950 border-slate-800 text-slate-500 line-through'
                      }`}
                  >
                    {t('dynToggleLabel')}:{dynEnabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              )}

              {/* Inline SFX Studio Controls for sound_effect Blocks */}
              {block.type === 'sound_effect' && (
                <div className="flex flex-wrap items-center gap-1.5 bg-amber-950/30 border border-amber-700/40 rounded px-2 py-1">
                  <Volume2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />

                  {/* Engine Selector */}
                  <select
                    aria-label="SFX Engine"
                    data-testid={`sfx-engine-select-${block.id}`}
                    value={block.sfxEngine ?? 'auto'}
                    onChange={(e) =>
                      updateBlock(block.id, {
                        sfxEngine: e.target.value as SfxEngineType,
                      })
                    }
                    className="bg-slate-950 border border-slate-800 rounded px-1.5 py-0.5 text-[11px] font-medium text-amber-200 focus:outline-none focus:border-amber-500"
                  >
                    <option value="auto">Auto (AI Diffusion if available)</option>
                    <option value="stable_audio">Stable Audio 3 (AI Diffusion)</option>
                    <option value="procedural">Procedural Engine (Physical)</option>
                    <option value="custom_upload">Custom Audio File</option>
                  </select>

                  {/* Stable Audio 3 Controls */}
                  {(block.sfxEngine === 'stable_audio' ||
                    ((block.sfxEngine === 'auto' || !block.sfxEngine) && isStableAudioDaemonOnline)) ? (
                    <>
                      <select
                        aria-label="Stable Audio Model Variant"
                        value={block.sfxModelVariant ?? 'small-sfx'}
                        onChange={(e) =>
                          updateBlock(block.id, {
                            sfxModelVariant: e.target.value as 'small-sfx' | 'small-music' | 'small-music-base',
                          })
                        }
                        className="bg-slate-950 border border-violet-900/60 rounded px-1.5 py-0.5 text-[11px] font-medium text-violet-300 focus:outline-none focus:border-violet-500"
                      >
                        <option value="small-sfx">Model: small-sfx (Foley & SFX)</option>
                        <option value="small-music">Model: small-music (Score & Stems)</option>
                        <option value="small-music-base">Model: small-music-base</option>
                      </select>

                      <label className="flex items-center gap-1 text-[10px] font-mono text-violet-300">
                        <span>Steps:</span>
                        <input
                          type="number"
                          min={2}
                          max={30}
                          step={1}
                          value={block.sfxSteps ?? 8}
                          onChange={(e) =>
                            updateBlock(block.id, {
                              sfxSteps: Math.min(30, Math.max(2, Number(e.target.value) || 8)),
                            })
                          }
                          className="w-10 bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-right text-violet-200 focus:outline-none focus:border-violet-500"
                        />
                      </label>

                      {/* Randomize Seed Button */}
                      <button
                        type="button"
                        onClick={() =>
                          updateBlock(block.id, {
                            sfxSeed: Math.floor(Math.random() * 1000000),
                          })
                        }
                        title={`Seed: ${block.sfxSeed ?? 'Random (-1)'}. Click to randomize.`}
                        className="p-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-violet-300 cursor-pointer"
                      >
                        <Dices className="w-3 h-3" />
                      </button>

                      {/* Status indicator / Modal trigger */}
                      {isStableAudioDaemonOnline ? (
                        stableAudioModels.some(
                          (m) =>
                            m.model_name === (block.sfxModelVariant ?? 'small-sfx') &&
                            m.is_installed
                        ) ? (
                          <span className="flex items-center gap-1 text-[10px] font-medium text-emerald-400 bg-emerald-950/60 border border-emerald-800/40 px-1.5 py-0.5 rounded">
                            <Zap className="w-3 h-3 text-emerald-400" />
                            <span>CUDA Ready</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setBackgroundServicesModalOpen(true)}
                            className="flex items-center gap-1 text-[10px] font-medium text-violet-300 hover:text-violet-200 bg-violet-950/60 hover:bg-violet-900/60 border border-violet-800/50 px-1.5 py-0.5 rounded cursor-pointer"
                          >
                            <Zap className="w-3 h-3 text-violet-400" />
                            <span>Download Model</span>
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => setBackgroundServicesModalOpen(true)}
                          className="flex items-center gap-1 text-[10px] font-medium text-amber-300 hover:text-amber-200 bg-amber-950/60 hover:bg-amber-900/60 border border-amber-800/50 px-1.5 py-0.5 rounded cursor-pointer"
                        >
                          <Zap className="w-3 h-3 text-amber-400" />
                          <span>Start Daemon</span>
                        </button>
                      )}
                    </>
                  ) : (
                    /* Procedural Engine Controls */
                    <select
                      aria-label="SFX Category Preset"
                      data-testid={`sfx-category-select-${block.id}`}
                      value={block.sfxCategory ?? 'auto'}
                      onChange={(e) =>
                        updateBlock(block.id, {
                          sfxCategory: e.target.value as SfxCategoryPreset,
                        })
                      }
                      className="bg-slate-950 border border-slate-800 rounded px-1.5 py-0.5 text-[11px] font-medium text-amber-200 focus:outline-none focus:border-amber-500"
                    >
                      <option value="auto">{t('sfxPresetAuto')}</option>
                      <option value="tram_rail">{t('sfxPresetTramRail')}</option>
                      <option value="footsteps">{t('sfxPresetFootsteps')}</option>
                      <option value="weather_rain">{t('sfxPresetWeatherRain')}</option>
                      <option value="wind_storm">{t('sfxPresetWindStorm')}</option>
                      <option value="thunder">{t('sfxPresetThunder')}</option>
                      <option value="door_creak">{t('sfxPresetDoorCreak')}</option>
                      <option value="impact_knock">{t('sfxPresetImpactKnock')}</option>
                      <option value="cinematic_drone">{t('sfxPresetCinematicDrone')}</option>
                      <option value="radio_static">{t('sfxPresetRadioStatic')}</option>
                      {block.sfxCategory === 'custom_upload' && (
                        <option value="custom_upload">
                          {t('sfxPresetCustomUpload')}{' '}
                          {block.customAudioFileName ? `(${block.customAudioFileName})` : ''}
                        </option>
                      )}
                    </select>
                  )}

                  <label className="flex items-center gap-1 text-[10px] font-mono text-amber-300/90">
                    <span>{t('sfxDurationLabel')}:</span>
                    <input
                      type="number"
                      data-testid={`sfx-duration-input-${block.id}`}
                      min={0.5}
                      max={60.0}
                      step={0.5}
                      value={block.sfxDurationSec ?? 3.5}
                      onChange={(e) =>
                        updateBlock(block.id, {
                          sfxDurationSec: Math.min(
                            60.0,
                            Math.max(0.5, Number(e.target.value) || 3.5)
                          ),
                        })
                      }
                      className="w-12 bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-right text-amber-100 focus:outline-none focus:border-amber-500"
                    />
                  </label>

                  {/* Upload Custom Audio File (.wav, .mp3, .ogg) */}
                  <input
                    ref={sfxFileInputRef}
                    type="file"
                    accept="audio/*,.wav,.mp3,.ogg,.flac,.m4a"
                    data-testid={`sfx-file-input-${block.id}`}
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        void importSfxAudioFile(block.id, file);
                        e.target.value = '';
                      }
                    }}
                  />
                  <button
                    type="button"
                    data-testid={`sfx-import-btn-${block.id}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      sfxFileInputRef.current?.click();
                    }}
                    title={t('importSfxTooltip')}
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[10px] font-medium text-amber-200 transition-colors cursor-pointer"
                  >
                    <Upload className="w-3 h-3 text-amber-400" />
                    <span>{t('importSfxBtn')}</span>
                  </button>
                </div>
              )}

              {/* Clean Director's Notes (Didaskalije) Input */}
              <div className="flex items-center bg-slate-950/90 border border-slate-800/90 rounded px-1.5 py-0.5 text-xs text-indigo-300">
                <input
                  type="text"
                  value={block.directorNotes ?? ''}
                  onChange={(e) =>
                    updateBlock(block.id, { directorNotes: e.target.value })
                  }
                  placeholder={t('directorNotesPlaceholder')}
                  className="bg-transparent text-xs text-indigo-200 placeholder:text-slate-600 focus:outline-none w-28 sm:w-44 font-mono"
                />
              </div>
            </div>

            {/* Right Side: Dialect / Diacritics Tools (Dialogue/Narration only), Status Badge, Audio Tools, Order & Delete */}
            <div className="flex flex-wrap items-center gap-1 shrink-0">
              {/* Dialect & Diacritics Tools for dialogue/narration */}
              {(block.type === 'dialogue' || block.type === 'narration') && (
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    data-testid={`transform-dubrovnik-dialect-${block.id}`}
                    onClick={handleApplyDubrovnikDialect}
                    title={t('dubrovnikDialectButtonTooltip')}
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950 hover:bg-amber-950/70 border border-slate-800 hover:border-amber-600/50 text-[10px] text-amber-300 font-mono transition-colors cursor-pointer"
                  >
                    <Feather className="w-2.5 h-2.5 text-amber-400" />
                    <span className="hidden md:inline">Dubrovački</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`restore-croatian-diacritics-${block.id}`}
                    onClick={handleAutoRestoreCroatianDiacritics}
                    title="Automatski dodaj hrvatske dijakritičke znakove (č, ć, ž, š, đ) / Auto-restore Croatian diacritics"
                    className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950 hover:bg-indigo-950/70 border border-slate-800 hover:border-indigo-600/50 text-[10px] text-indigo-300 font-mono transition-colors cursor-pointer"
                  >
                    <Sparkles className="w-2.5 h-2.5 text-indigo-400" />
                    <span className="hidden md:inline">Auto čćžšđ</span>
                  </button>
                </div>
              )}

              {statusBadge}

              {/* Per-Block Audio & Waveform Regeneration / Deletion Toolbar in Top Bar */}
              <div className="flex items-center gap-0.5 bg-slate-950/90 border border-slate-800/90 rounded p-0.5">
                {/* Force Regenerate Audio & Waveform */}
                <button
                  type="button"
                  data-testid={`regen-block-audio-${block.id}`}
                  disabled={block.ttsStatus === 'rendering'}
                  onClick={(e) => {
                    e.stopPropagation();
                    void regenerateBlockAudio(block.id);
                  }}
                  title={t('regenerateAudioTooltip')}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-indigo-300 hover:bg-indigo-950/80 hover:text-indigo-200 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span className="hidden lg:inline">{t('regenerateAudioBtn')}</span>
                </button>

                {/* Rebuild SoA Waveform Peaks */}
                <button
                  type="button"
                  data-testid={`rebuild-block-waveform-${block.id}`}
                  disabled={block.ttsStatus === 'rendering'}
                  onClick={(e) => {
                    e.stopPropagation();
                    void rebuildBlockWaveform(block.id);
                  }}
                  title={t('rebuildWaveformTooltip')}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-emerald-300 hover:bg-emerald-950/80 hover:text-emerald-200 disabled:opacity-40 transition-colors cursor-pointer"
                >
                  <Activity className="w-3 h-3" />
                  <span className="hidden lg:inline">{t('rebuildWaveformBtn')}</span>
                </button>

                {/* Delete / Clear Block Audio & Waveform Data */}
                <button
                  type="button"
                  data-testid={`delete-block-audio-${block.id}`}
                  disabled={!hasGeneratedAudioOrPeaks || block.ttsStatus === 'rendering'}
                  onClick={(e) => {
                    e.stopPropagation();
                    void deleteBlockAudio(block.id);
                  }}
                  title={t('deleteAudioTooltip')}
                  className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium text-rose-300 hover:bg-rose-950/80 hover:text-rose-200 disabled:opacity-30 disabled:pointer-events-none transition-colors cursor-pointer"
                >
                  <XCircle className="w-3 h-3" />
                  <span className="hidden lg:inline">{t('deleteAudioBtn')}</span>
                </button>
              </div>

              {/* Reorder & Delete Block Controls */}
              <div className="flex items-center gap-0.5 bg-slate-950/90 border border-slate-800/90 rounded p-0.5">
                <button
                  type="button"
                  disabled={index === 0}
                  onClick={(e) => {
                    e.stopPropagation();
                    moveBlockRelative(block.id, 'up');
                  }}
                  title={t('moveUp')}
                  className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={index === totalBlocks - 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    moveBlockRelative(block.id, 'down');
                  }}
                  title={t('moveDown')}
                  className="p-0.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-200 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={totalBlocks <= 1}
                  onClick={(e) => {
                    e.stopPropagation();
                    deleteBlock(block.id);
                  }}
                  title={t('deleteBlock')}
                  className="p-0.5 rounded hover:bg-rose-950/60 text-slate-500 hover:text-rose-400 disabled:opacity-30 disabled:pointer-events-none cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Script Textarea + Live Karaoke Word Synchronizer Strip */}
          <div className="mb-1.5">
            <UnifiedScriptEditor
              blockId={block.id}
              text={block.text}
              placeholder={placeholder}
              isPlaying={isPlayingThisBlock || Boolean(isActivePlayheadBlock)}
              playheadProgress={effectiveProgress}
              activeWordIndex={isPlayingThisBlock || isLocalScrubbing ? undefined : activeWordIndex}
              durationSec={durationSec}
              onChangeText={(val) => updateBlock(block.id, { text: val })}
              onAddNextBlock={() => addBlock('dialogue', block.id)}
              onSeekWord={(prog) => {
                setLocalScrubProgress(prog);
                onSeekWithinBlock?.(block, prog);
                if (isPlayingThisBlock) {
                  void auditionBlock(block.id, prog * durationSec);
                }
              }}
              onStopPlayback={stopAudioPreview}
            />
          </div>

          {/* Bottom Strip: DOD Canvas 2D SoA Waveform, Audition/Render, Pause & Timing (overlap-proof flex-wrap) */}
          <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-1.5 pt-1.5 border-t border-slate-800/60 text-xs">
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 flex-1 min-w-[200px]">
              <WaveformCanvas
                peaks={block.waveformPeaks}
                fallbackSeed={`${block.id}_${block.text}`}
                playheadProgress={
                  isActivePlayheadBlock || isPlayingThisBlock
                    ? effectiveProgress
                    : localScrubProgress
                }
                accentColor={
                  block.type === 'sound_effect'
                    ? '#f59e0b'
                    : (activeSpeaker?.color ?? '#6366f1')
                }
                isRenderedAudio={hasGeneratedAudioOrPeaks}
                blockId={block.id}
                durationSec={durationSec}
                height={
                  hasGeneratedAudioOrPeaks
                    ? uiProfile.waveformHeightRendered
                    : uiProfile.waveformHeightUnrendered
                }
                isPlaying={isPlayingThisBlock || isActivePlayheadBlock}
                showTransportControls={true}
                playTooltip={t('blockWaveformPlayTooltip')}
                restartTooltip={t('blockWaveformRestartTooltip')}
                volumeGainDb={block.volumeGainDb ?? 0}
                onChangeGainDb={(gainDb) => updateBlock(block.id, { volumeGainDb: gainDb })}
                gainKnobLabel={t('gainKnobLabel')}
                auxSendDb={block.auxSendDb ?? 0}
                onChangeAuxSendDb={(sendDb) => updateBlock(block.id, { auxSendDb: sendDb })}
                auxKnobLabel={t('auxKnobLabel')}
                fadeInMs={block.fadeInMs ?? 0}
                fadeOutMs={block.fadeOutMs ?? 0}
                fadeInCurve={block.fadeInCurve ?? 0}
                fadeOutCurve={block.fadeOutCurve ?? 0}
                onUpdateFade={(fades) => updateBlock(block.id, fades)}
                onTogglePlay={() => {
                  selectBlock(block.id);
                  const startOffset =
                    effectiveProgress >= 0.98 ? 0 : effectiveProgress * durationSec;
                  if (effectiveProgress >= 0.98) {
                    setLocalScrubProgress(0);
                    onSeekWithinBlock?.(block, 0);
                  } else {
                    onSeekWithinBlock?.(block, effectiveProgress);
                  }
                  void auditionBlock(block.id, startOffset);
                }}
                onRestart={() => {
                  selectBlock(block.id);
                  setLocalScrubProgress(0);
                  onSeekWithinBlock?.(block, 0);
                }}
                onSeekProgress={(prog) => {
                  setLocalScrubProgress(prog);
                  onSeekWithinBlock?.(block, prog);
                  if (isPlayingThisBlock) {
                    void auditionBlock(block.id, prog * durationSec);
                  }
                }}
                onScrubStateChange={onScrubStateChange}
              />

              {/* Primary Generation / Synthesis Button (shown when unrendered, stale, or rendering) */}
              {block.ttsStatus === 'rendering' ? (
                <button
                  type="button"
                  data-testid={`abort-block-btn-${block.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    abortBlockSynthesis(block.id);
                  }}
                  className="flex items-center gap-1.5 px-2.5 py-1 rounded-md font-mono text-[11px] shrink-0 bg-rose-950/90 hover:bg-rose-900 border border-rose-700/60 text-rose-200 transition-colors cursor-pointer animate-pulse"
                  title={t('stopGeneration')}
                >
                  <Square className="w-3 h-3 fill-current text-rose-400" />
                  <span>{t('stopGeneration')}</span>
                </button>
              ) : block.ttsStatus !== 'ok' ? (
                <button
                  type="button"
                  data-testid={`generate-block-btn-${block.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    void synthesizeBlock(block.id);
                  }}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md font-mono text-[11px] shrink-0 disabled:opacity-50 transition-colors cursor-pointer ${block.type === 'sound_effect'
                    ? 'bg-amber-950/70 hover:bg-amber-900/80 border border-amber-700/50 text-amber-200'
                    : 'bg-indigo-950/70 hover:bg-indigo-900/80 border border-indigo-700/50 text-indigo-200'
                    }`}
                >
                  <Sparkles
                    className={`w-3 h-3 ${block.type === 'sound_effect' ? 'text-amber-400' : 'text-indigo-400'
                      }`}
                  />
                  <span>
                    ▶{' '}
                    {block.type === 'sound_effect'
                      ? block.ttsStatus === 'stale'
                        ? t('reGenerateSfxBtn')
                        : t('generateSfxBtn')
                      : block.ttsStatus === 'stale'
                        ? t('reRenderLine')
                        : t('renderLine')}{' '}
                    ({tokens} {t('tokensAbbrev')})
                  </span>
                </button>
              ) : null}
            </div>

            {/* Trailing Pause & Timeline Interval Metadata */}
            <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400 shrink-0 whitespace-nowrap">
              <label className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-slate-500" />
                <span>{t('pauseMsLabel')}:</span>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  step={50}
                  value={block.pauseAfterMs ?? 0}
                  onChange={(e) =>
                    updateBlock(block.id, {
                      pauseAfterMs: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-16 bg-slate-950 border border-slate-800 rounded px-1.5 py-0.5 text-right text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </label>

              <span className="text-slate-500">
                {formatDurationReadout(block.startTimeSec ?? 0, true)} –{' '}
                {formatDurationReadout(block.endTimeSec ?? 0, true)}
              </span>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
