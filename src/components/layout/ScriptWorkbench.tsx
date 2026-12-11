import React from 'react';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  ChevronsDownUp,
  ChevronsUpDown,
  FileText,
  Globe,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { ScriptBlock } from '../../types/storia';
import { transientPlaybackRef, useStoriaStore } from '../../store/useStoriaStore';
import { useTranslation } from '../../i18n/useTranslation';
import { ScriptBlockCard } from '../workbench/ScriptBlockCard';
import { EpisodeWaveformTransport } from '../workbench/EpisodeWaveformTransport';
import { TemporalBVH } from '../../core/spatial/TemporalBVH';
import {
  ClockInterpolator,
  DemandFrameLoop,
} from '../../core/spatial/ClockInterpolator';
import { studioTransportEngine, LiveMeterSnapshot } from '../../core/dsp/StudioTransportEngine';
import { getActivePreviewElapsedSec } from '../../core/dsp/LiveAudioPreviewer';
import { createBlocksContextBlock } from '../../services/agent/agentContextBuilder';
import { useUiProfile } from '../../hooks/useUiProfile';

export const ScriptWorkbench: React.FC = () => {
  const { t } = useTranslation();
  const uiProfile = useUiProfile();
  const project = useStoriaStore((s) => s.project);
  const selectedBlockId = useStoriaStore((s) => s.selectedBlockId);
  const selectedBlockIds = useStoriaStore((s) => s.selectedBlockIds);
  const selectAllBlocks = useStoriaStore((s) => s.selectAllBlocks);
  const clearBlockSelection = useStoriaStore((s) => s.clearBlockSelection);
  const addContextBlockToActiveChat = useStoriaStore(
    (s) => s.addContextBlockToActiveChat
  );
  const stagePromptText = useStoriaStore((s) => s.stagePromptText);
  const setActiveCompartment = useStoriaStore((s) => s.setActiveCompartment);
  const playingBlockId = useStoriaStore((s) => s.playingBlockId);
  const stopAudioPreview = useStoriaStore((s) => s.stopAudioPreview);
  const selectBlock = useStoriaStore((s) => s.selectBlock);
  const addBlock = useStoriaStore((s) => s.addBlock);
  const isBatchSynthesizing = useStoriaStore((s) => s.isBatchSynthesizing);
  const abortBatchSynthesis = useStoriaStore((s) => s.abortBatchSynthesis);
  const synthesizeAllBlocks = useStoriaStore((s) => s.synthesizeAllBlocks);
  const regenerateAllBlocksAudio = useStoriaStore((s) => s.regenerateAllBlocksAudio);
  const rebuildAllWaveforms = useStoriaStore((s) => s.rebuildAllWaveforms);
  const purgeAudioCache = useStoriaStore((s) => s.purgeAudioCache);
  const missingAudioCount = React.useMemo(
    () =>
      project.blocks.filter(
        (b) => b.ttsStatus !== 'ok' || !b.generatedAudioUrl
      ).length,
    [project.blocks]
  );
  const updateProjectProperties = useStoriaStore((s) => s.updateProjectProperties);
  const setEpisodePropertiesModalOpen = useStoriaStore(
    (s) => s.setEpisodePropertiesModalOpen
  );
  const updateBlock = useStoriaStore((s) => s.updateBlock);
  const setAllBlocksCollapsed = useStoriaStore((s) => s.setAllBlocksCollapsed);
  const reorderBlocks = useStoriaStore((s) => s.reorderBlocks);
  const scrollContainerRef = React.useRef<HTMLDivElement | null>(null);

  // Auto-scroll to selected block when selectedBlockId changes
  const scrollToBlock = React.useCallback((blockId: string | null) => {
    if (!blockId) return;
    const el = document.getElementById(`script-block-card-${blockId}`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, []);

  const lastTriggeredBlockRef = React.useRef<{
    blockId: string | null;
    inPause: boolean;
  }>({ blockId: null, inPause: false });

  React.useEffect(() => {
    if (selectedBlockId) {
      scrollToBlock(selectedBlockId);
    }
  }, [selectedBlockId, scrollToBlock]);

  // Episode "Play All" state lives in the store so single-block audition can stop it atomically
  const isPlaying = useStoriaStore((s) => s.isMasterPlaying);
  const setMasterPlaying = useStoriaStore((s) => s.setMasterPlaying);
  const isAutoAdvanceEnabled = useStoriaStore((s) => s.isAutoAdvanceEnabled);
  const toggleAutoAdvance = useStoriaStore((s) => s.toggleAutoAdvance);
  const [isLooping, setIsLooping] = React.useState(false);
  const [isScrubbing, setIsScrubbing] = React.useState(false);
  const [playheadSec, setPlayheadSec] = React.useState(0);
  const [playbackSpeed, setPlaybackSpeed] = React.useState(1.0);
  const [showEpisodeBanner, setShowEpisodeBanner] = React.useState(true);
  const [showWaveformTransport, setShowWaveformTransport] = React.useState(true);
  const [meterSnapshot, setMeterSnapshot] = React.useState<LiveMeterSnapshot>(() =>
    studioTransportEngine.getLatestSnapshot()
  );

  React.useEffect(() => {
    return studioTransportEngine.subscribeMeter(setMeterSnapshot);
  }, []);

  // Build 1D Temporal BVH over ordered project blocks in O(N) whenever blocks or durations change
  const temporalBvh = React.useMemo(
    () => new TemporalBVH(project.blocks),
    [project.blocks]
  );

  const totalDurationSec = temporalBvh.getTotalDurationSec();

  // Decoupled Clock Interpolator & On-Demand FrameLoop
  const clockRef = React.useRef<ClockInterpolator>(new ClockInterpolator());
  const frameLoopRef = React.useRef<DemandFrameLoop | null>(null);
  const isLoopingRef = React.useRef(isLooping);
  isLoopingRef.current = isLooping;
  const playbackSpeedRef = React.useRef(playbackSpeed);
  playbackSpeedRef.current = playbackSpeed;
  const totalDurationRef = React.useRef(totalDurationSec);
  totalDurationRef.current = totalDurationSec;
  const playingBlockRef = React.useRef<ScriptBlock | null>(null);
  playingBlockRef.current = project.blocks.find((b) => b.id === playingBlockId) ?? null;

  React.useEffect(() => {
    const loop = new DemandFrameLoop((deltaSec) => {
      if (deltaSec <= 0) return;

      // If a single block is being auditioned, synchronize its current seconds from LiveAudioPreviewer or frame delta
      const singleBlock = playingBlockRef.current;
      if (singleBlock && !transientPlaybackRef.current.isPlaying) {
        const blkStart = singleBlock.startTimeSec ?? 0;
        const blkDur = Math.max(0.1, singleBlock.estimatedDurationSec ?? 1);
        const liveElapsed = getActivePreviewElapsedSec();
        let nextTimeSec: number;
        if (liveElapsed !== null) {
          nextTimeSec = blkStart + Math.min(blkDur, liveElapsed);
        } else {
          const { renderTimeSec } = clockRef.current.stepFrame(
            deltaSec,
            blkStart + blkDur
          );
          nextTimeSec = Math.max(blkStart, Math.min(blkStart + blkDur, renderTimeSec));
        }
        clockRef.current.seek(nextTimeSec);
        transientPlaybackRef.current.playheadTimeSec = nextTimeSec;
        setPlayheadSec(nextTimeSec);
        return;
      }

      const maxDur = totalDurationRef.current;
      const scaledDelta = deltaSec * playbackSpeedRef.current;
      const { renderTimeSec } = clockRef.current.stepFrame(scaledDelta, maxDur);

      if (maxDur > 0 && renderTimeSec >= maxDur - 0.005) {
        if (isLoopingRef.current) {
          clockRef.current.seek(0);
          transientPlaybackRef.current.playheadTimeSec = 0;
          setPlayheadSec(0);
        } else {
          useStoriaStore.getState().setMasterPlaying(false);
          loop.pause();
          transientPlaybackRef.current.playheadTimeSec = maxDur;
          setPlayheadSec(maxDur);
        }
        return;
      }

      transientPlaybackRef.current.playheadTimeSec = renderTimeSec;
      setPlayheadSec(renderTimeSec);
    });

    frameLoopRef.current = loop;
    return () => loop.dispose();
  }, []);

  // When a single block starts auditioning, position playhead at that block's start if outside its bounds
  React.useEffect(() => {
    if (!playingBlockId) return;
    const blk = project.blocks.find((b) => b.id === playingBlockId);
    if (!blk) return;
    const start = blk.startTimeSec ?? 0;
    const end = blk.endTimeSec ?? start + (blk.estimatedDurationSec ?? 0);
    const current = clockRef.current.getRenderTimeSec();
    if (current < start || current >= end - 0.05) {
      clockRef.current.seek(start);
      transientPlaybackRef.current.playheadTimeSec = start;
      setPlayheadSec(start);
    }
  }, [playingBlockId, project.blocks]);

  React.useEffect(() => {
    const loop = frameLoopRef.current;
    if (!loop) return;
    const isAnyPlaying = isPlaying || Boolean(playingBlockId);
    transientPlaybackRef.current.isPlaying = isPlaying;
    transientPlaybackRef.current.frameloopMode =
      isAnyPlaying || isScrubbing ? 'active' : 'demand';

    if (isAnyPlaying) {
      loop.start();
    } else {
      loop.pause();
      studioTransportEngine.stop();
    }
  }, [isPlaying, playingBlockId, isScrubbing]);

  const handleToggleMasterPlay = React.useCallback(() => {
    void studioTransportEngine.resume();
    if (isPlaying) {
      setMasterPlaying(false);
      return;
    }
    if (useStoriaStore.getState().playingBlockId) {
      stopAudioPreview();
    }
    // Starting Play All: setMasterPlaying(true) also stops any block audition / speaker preview
    const current = clockRef.current.getRenderTimeSec();
    if (current >= totalDurationSec - 0.05 && totalDurationSec > 0) {
      clockRef.current.seek(0);
      transientPlaybackRef.current.playheadTimeSec = 0;
      setPlayheadSec(0);
    }
    setMasterPlaying(true);
  }, [isPlaying, setMasterPlaying, stopAudioPreview, totalDurationSec]);

  // O(log N) 1D BVH lookup at current interpolated playhead
  const bvhHit = React.useMemo(
    () => temporalBvh.findBlockAtTime(playheadSec),
    [temporalBvh, playheadSec]
  );

  // Trigger multi-speaker sequential DSP playback & ITU-R BS.1770-4 loudness metering when playhead enters a block
  React.useEffect(() => {
    if (!isPlaying) {
      lastTriggeredBlockRef.current = { blockId: null, inPause: false };
      return;
    }
    if (!bvhHit.block) {
      if (lastTriggeredBlockRef.current.blockId !== null) {
        lastTriggeredBlockRef.current = { blockId: null, inPause: false };
        studioTransportEngine.stop();
      }
      return;
    }

    const blockStart = bvhHit.block.startTimeSec ?? 0;
    const pauseSec = Math.max(0, (bvhHit.block.pauseAfterMs ?? 0) / 1000);
    const totalBlkDur = bvhHit.block.estimatedDurationSec ?? 0;
    const spokenDur = Math.max(0.1, totalBlkDur - pauseSec);
    const spokenEnd = blockStart + spokenDur;

    if (playheadSec > spokenEnd) {
      // Crossed into the inter-block pause gap: stop audio once
      if (
        !lastTriggeredBlockRef.current.inPause ||
        lastTriggeredBlockRef.current.blockId !== bvhHit.block.id
      ) {
        lastTriggeredBlockRef.current = {
          blockId: bvhHit.block.id,
          inPause: true,
        };
        studioTransportEngine.stop();
      }
      return;
    }

    // Within spoken duration: trigger once when entering block or after a seek/pause
    if (
      lastTriggeredBlockRef.current.blockId !== bvhHit.block.id ||
      lastTriggeredBlockRef.current.inPause
    ) {
      lastTriggeredBlockRef.current = {
        blockId: bvhHit.block.id,
        inPause: false,
      };
      const offsetSec = Math.max(0, playheadSec - blockStart);
      void studioTransportEngine.triggerBlockOnTimeline(
        bvhHit.block,
        project,
        offsetSec
      );
    }
  }, [isPlaying, bvhHit.block, project, playheadSec]);

  // When Auto-Advance is enabled during Play All: open newly entered blocks and keep view in sync
  const lastActiveBlockIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!isPlaying) {
      lastActiveBlockIdRef.current = bvhHit.block?.id ?? null;
      return;
    }
    if (!isAutoAdvanceEnabled || !bvhHit.block) {
      return;
    }

    if (bvhHit.block.id !== lastActiveBlockIdRef.current) {
      const prevBlockId = lastActiveBlockIdRef.current;
      lastActiveBlockIdRef.current = bvhHit.block.id;
      if (prevBlockId && bvhHit.block.isCollapsed) {
        updateBlock(prevBlockId, { isCollapsed: true });
      }
      updateBlock(bvhHit.block.id, { isCollapsed: false });
      selectBlock(bvhHit.block.id);
      const el = document.getElementById(`script-block-card-${bvhHit.block.id}`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [
    isPlaying,
    isAutoAdvanceEnabled,
    bvhHit.block?.id,
    bvhHit.block?.isCollapsed,
    updateBlock,
    selectBlock,
  ]);

  const activeTimepointHit = React.useMemo(() => {
    if (!bvhHit.block) return { timepoint: null, wordIndex: -1 };
    return temporalBvh.findActiveTimepoint(bvhHit.block, playheadSec);
  }, [temporalBvh, bvhHit.block, playheadSec]);

  const handleSeekEpisodeTime = React.useCallback(
    (targetSec: number) => {
      lastTriggeredBlockRef.current = { blockId: null, inPause: false };
      const clamped = Math.max(0, Math.min(totalDurationSec, targetSec));
      clockRef.current.seek(clamped);
      transientPlaybackRef.current.playheadTimeSec = clamped;
      setPlayheadSec(clamped);
      const hit = temporalBvh.findBlockAtTime(clamped);
      if (hit.block) {
        selectBlock(hit.block.id);
      }
      frameLoopRef.current?.invalidate();
    },
    [totalDurationSec, temporalBvh, selectBlock]
  );

  const handleJumpBlockIndex = React.useCallback(
    (blockIndex: number) => {
      lastTriggeredBlockRef.current = { blockId: null, inPause: false };
      const targetBlock = project.blocks[blockIndex];
      if (!targetBlock) return;
      const startSec = targetBlock.startTimeSec ?? 0;
      clockRef.current.seek(startSec);
      transientPlaybackRef.current.playheadTimeSec = startSec;
      setPlayheadSec(startSec);
      selectBlock(targetBlock.id);
      frameLoopRef.current?.invalidate();
    },
    [project.blocks, selectBlock]
  );

  const handleStopTransport = React.useCallback(() => {
    lastTriggeredBlockRef.current = { blockId: null, inPause: false };
    setMasterPlaying(false);
    if (useStoriaStore.getState().playingBlockId) {
      stopAudioPreview();
    }
    studioTransportEngine.stop();
    clockRef.current.seek(0);
    transientPlaybackRef.current.playheadTimeSec = 0;
    setPlayheadSec(0);
    frameLoopRef.current?.invalidate();
  }, [stopAudioPreview, setMasterPlaying]);

  const handleSeekWithinBlock = React.useCallback(
    (block: ScriptBlock, progress: number) => {
      lastTriggeredBlockRef.current = { blockId: null, inPause: false };
      const start = block.startTimeSec ?? 0;
      const dur = Math.max(0.01, block.estimatedDurationSec ?? 0);
      const clampedProg = Math.max(0, Math.min(1, progress));
      // Keep targetSec strictly within [start, start + dur) so 1D BVH stays on this block at progress=1
      const safeLocalOffset = Math.min(dur - 0.0005, dur * clampedProg);
      const targetSec = start + Math.max(0, safeLocalOffset);
      clockRef.current.seek(targetSec);
      transientPlaybackRef.current.playheadTimeSec = targetSec;
      setPlayheadSec(targetSec);
      selectBlock(block.id);
      frameLoopRef.current?.invalidate();
    },
    [selectBlock]
  );

  const handleScrubStateChange = React.useCallback((scrubbing: boolean) => {
    setIsScrubbing(scrubbing);
    frameLoopRef.current?.setScrubbing(scrubbing);
  }, []);

  const activeBlockIndex = bvhHit.blockIndex >= 0 ? bvhHit.blockIndex : 0;

  return (
    <main className="flex-1 flex flex-col bg-slate-950 min-w-0 overflow-hidden">
      {/* Studio Header: Unified Compact Action Bar */}
      <div className="min-h-10 py-1 border-b border-slate-700/70 bg-slate-900 shadow-sm px-3 flex flex-wrap items-center justify-between gap-1.5 shrink-0 select-none">
        {/* Left: Unified Panel Deck Toggles, Collapse All & Block Insertion */}
        <div className="flex items-center gap-1.5">
          {/* Group 1: Unified Panel Deck Toggles (Waveform Transport & Episode Settings) */}
          <div className="flex items-center bg-slate-950/90 border border-slate-800 rounded-md p-0.5 shrink-0">
            <button
              type="button"
              data-testid="toggle-waveform-transport-btn"
              onClick={() => setShowWaveformTransport((prev) => !prev)}
              title={
                showWaveformTransport
                  ? t('collapseWaveformTransportTooltip')
                  : t('expandWaveformTransportTooltip')
              }
              aria-label={t('waveformTransportBtn')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                showWaveformTransport
                  ? 'bg-cyan-950/80 border border-cyan-500/60 text-cyan-300 shadow-xs shadow-cyan-950/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent'
              }`}
            >
              <Activity className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              {showWaveformTransport ? (
                <ChevronUp className="w-3 h-3 text-cyan-400/80 shrink-0" />
              ) : (
                <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
              )}
            </button>

            <div className="h-3.5 w-px bg-slate-800 mx-0.5 shrink-0" />

            <button
              type="button"
              data-testid="toggle-episode-banner-btn"
              onClick={() => setShowEpisodeBanner((prev) => !prev)}
              title={t('toggleEpisodeMetaTooltip')}
              aria-label={t('episodePropertiesBtn')}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold transition-colors cursor-pointer ${
                showEpisodeBanner
                  ? 'bg-indigo-950/80 border border-indigo-500/60 text-indigo-200 shadow-xs shadow-indigo-950/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900 border border-transparent'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
              {showEpisodeBanner ? (
                <ChevronUp className="w-3 h-3 text-indigo-400/80 shrink-0" />
              ) : (
                <ChevronDown className="w-3 h-3 text-slate-500 shrink-0" />
              )}
            </button>
          </div>

          {/* Group 2: Global Blocks Collapse / Expand All */}
          <div className="flex items-center bg-slate-950/90 border border-slate-800 rounded-md p-0.5 shrink-0">
            <button
              type="button"
              data-testid="collapse-all-blocks-btn"
              onClick={() => setAllBlocksCollapsed(true)}
              title={t('collapseAllBlocksTooltip')}
              aria-label={t('collapseAllBlocksTooltip')}
              className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronsDownUp className="w-3.5 h-3.5" />
            </button>
            <div className="h-3.5 w-px bg-slate-800 mx-0.5 shrink-0" />
            <button
              type="button"
              data-testid="expand-all-blocks-btn"
              onClick={() => setAllBlocksCollapsed(false)}
              title={t('expandAllBlocksTooltip')}
              aria-label={t('expandAllBlocksTooltip')}
              className="p-1 rounded text-slate-400 hover:text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-4 w-px bg-slate-800 shrink-0" />

          {/* Group 3: Block Insertion */}
          <button
            type="button"
            onClick={() => addBlock('dialogue')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-slate-600 text-slate-100 hover:text-white shadow-xs whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span>{t('addLine')}</span>
          </button>
        </div>

        {/* Right: Audio Management Cache Tools */}
        <div className="flex items-center gap-2">
          {/* Episode-Wide Audio & Waveform Management Icon Tools */}
          <div className="flex items-center gap-0.5 bg-slate-950/90 border border-slate-800 rounded-lg p-0.5 shrink-0">
            {isBatchSynthesizing ? (
              <button
                type="button"
                data-testid="workbench-stop-synthesis-btn"
                onClick={() => abortBatchSynthesis()}
                className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold text-rose-300 bg-rose-950/80 hover:bg-rose-900 border border-rose-700/60 whitespace-nowrap shrink-0 transition-colors cursor-pointer animate-pulse"
                title={t('stopGeneration')}
              >
                <Square className="w-3 h-3 fill-current shrink-0" />
                <span className="hidden sm:inline">{t('stopGeneration')}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="regen-missing-audio-btn"
                  disabled={isBatchSynthesizing || missingAudioCount === 0}
                  onClick={() => void synthesizeAllBlocks()}
                  title={t('regenMissingAudioTooltip')}
                  className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-cyan-300 hover:text-cyan-200 hover:bg-cyan-950/70 disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 shrink-0" />
                  <span className="hidden xl:inline">{t('regenMissingAudio')}</span>
                  {missingAudioCount > 0 && (
                    <span
                      data-testid="regen-missing-audio-count"
                      className="px-1 py-0 rounded bg-cyan-950/90 border border-cyan-700/60 text-[10px] font-mono text-cyan-200"
                    >
                      {missingAudioCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="regen-all-audio-btn"
                  disabled={isBatchSynthesizing}
                  onClick={() => void regenerateAllBlocksAudio()}
                  title={t('regenAllAudio')}
                  className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-indigo-300 hover:text-indigo-200 hover:bg-indigo-950/70 disabled:opacity-40 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3 shrink-0" />
                  <span className="hidden xl:inline">{t('regenAllAudio')}</span>
                </button>
              </>
            )}

            <button
              type="button"
              data-testid="rebuild-all-waveforms-btn"
              disabled={isBatchSynthesizing}
              onClick={() => void rebuildAllWaveforms()}
              title={t('rebuildAllWaveforms')}
              className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-emerald-300 hover:text-emerald-200 hover:bg-emerald-950/70 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Activity className="w-3 h-3 shrink-0" />
              <span className="hidden xl:inline">{t('rebuildAllWaveforms')}</span>
            </button>

            <button
              type="button"
              data-testid="clear-all-audio-btn"
              disabled={isBatchSynthesizing}
              onClick={() => void purgeAudioCache()}
              title={t('clearAllAudio')}
              className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium text-rose-300 hover:text-rose-200 hover:bg-rose-950/70 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3 h-3 shrink-0" />
              <span className="hidden xl:inline">{t('clearAllAudio')}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Inline Episode Properties Strip — Framed High-Contrast Studio Group */}
      {showEpisodeBanner && (
        <section
          data-testid="workbench-episode-properties-strip"
          className={`mx-2.5 mt-2 mb-1 rounded-xl border border-indigo-500/45 bg-gradient-to-b from-slate-900 via-slate-900/95 to-slate-950 shrink-0 shadow-lg shadow-black/50 ring-1 ring-inset ring-indigo-500/20 ${
            uiProfile.density === 'compact' ? 'px-3 py-2' : 'px-4 py-2.5'
          }`}
        >
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
            {/* Episode Title */}
            <div className="md:col-span-4 flex flex-col gap-0.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-indigo-300/90">
                {t('episodeTitleLabel')}
              </label>
              <input
                type="text"
                data-testid="workbench-episode-title-input"
                value={project.title}
                onChange={(e) => updateProjectProperties({ title: e.target.value })}
                className="w-full px-2.5 py-1 rounded-md bg-slate-950 border border-slate-700/90 text-xs font-semibold text-slate-100 shadow-inner focus:outline-none focus:border-indigo-400"
              />
            </div>

            {/* Episode Primary Language */}
            {/* Language & Regional Dialect */}
            <div className="md:col-span-2 flex flex-col gap-0.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-indigo-300/90 flex items-center gap-1">
                <Globe className="w-3 h-3 text-indigo-400" />
                <span>{t('episodeLanguageLabel')}</span>
              </label>
              <select
                data-testid="workbench-episode-lang-select"
                value={
                  project.defaultLanguage === 'en'
                    ? 'en'
                    : project.dialect === 'dubrovnik'
                      ? 'hr-dubrovnik'
                      : 'hr'
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'en') {
                    updateProjectProperties({
                      defaultLanguage: 'en',
                      dialect: 'standard',
                    });
                  } else if (val === 'hr-dubrovnik') {
                    updateProjectProperties({
                      defaultLanguage: 'hr',
                      dialect: 'dubrovnik',
                    });
                  } else {
                    updateProjectProperties({
                      defaultLanguage: 'hr',
                      dialect: 'standard',
                    });
                  }
                }}
                className="w-full px-2 py-1 rounded-md bg-slate-950 border border-slate-700/90 text-xs font-medium text-indigo-200 shadow-inner focus:outline-none focus:border-indigo-400 cursor-pointer"
              >
                <option value="hr">Hrvatski (Standardni HR)</option>
                <option value="hr-dubrovnik">Hrvatski — Dubrovački govor (Ragusa)</option>
                <option value="en">English (EN)</option>
              </select>
            </div>

            {/* Dubrovnik Register Selector (when Dubrovnik dialect is active) */}
            {project.defaultLanguage === 'hr' && project.dialect === 'dubrovnik' && (
              <div className="md:col-span-2 flex flex-col gap-0.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1">
                  <span>{t('dubrovnikRegisterLabel')}</span>
                </label>
                <select
                  data-testid="workbench-dubrovnik-register-select"
                  value={project.dubrovnikRegister ?? 'contemporary'}
                  onChange={(e) =>
                    updateProjectProperties({
                      dubrovnikRegister: e.target.value as 'classical' | 'traditional' | 'contemporary',
                    })
                  }
                  className="w-full px-2 py-1 rounded-md bg-slate-950 border border-amber-700/90 text-xs font-medium text-amber-200 shadow-inner focus:outline-none focus:border-amber-400 cursor-pointer"
                >
                  <option value="contemporary">Suvremeni razgovorni</option>
                  <option value="traditional">Tradicionalni pučki govor Grada (19./20. st.)</option>
                  <option value="classical">Klasični barokni (Držić / Gundulić)</option>
                </select>
              </div>
            )}

            {/* Genre / Format */}
            <div className="md:col-span-2 flex flex-col gap-0.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-indigo-300/90">
                {t('episodeGenreLabel')}
              </label>
              <input
                type="text"
                data-testid="workbench-episode-genre-input"
                value={project.metadata?.genre ?? ''}
                onChange={(e) => updateProjectProperties({ genre: e.target.value })}
                className="w-full px-2 py-1 rounded-md bg-slate-950 border border-slate-700/90 text-xs text-slate-100 shadow-inner focus:outline-none focus:border-indigo-400"
              />
            </div>

            {/* Author / Showrunner */}
            <div className="md:col-span-2 flex flex-col gap-0.5">
              <label className="text-[10px] font-bold uppercase tracking-wider text-indigo-300/90">
                {t('episodeAuthorLabel')}
              </label>
              <input
                type="text"
                data-testid="workbench-episode-author-input"
                value={project.metadata?.author ?? ''}
                onChange={(e) => updateProjectProperties({ author: e.target.value })}
                className="w-full px-2 py-1 rounded-md bg-slate-950 border border-slate-700/90 text-xs text-slate-100 shadow-inner focus:outline-none focus:border-indigo-400"
              />
            </div>

            {/* Target WPM + Open Full Properties Modal */}
            <div className="md:col-span-2 flex items-end gap-1.5">
              <div className="flex-1 flex flex-col gap-0.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-indigo-300/90">
                  {t('episodeTargetWpmLabel')}
                </label>
                <input
                  type="number"
                  min={60}
                  max={260}
                  data-testid="workbench-episode-wpm-input"
                  value={project.metadata?.targetWpm ?? 140}
                  onChange={(e) =>
                    updateProjectProperties({
                      targetWpm: Number(e.target.value) || 140,
                    })
                  }
                  className="w-full px-2 py-1 rounded-md bg-slate-950 border border-slate-700/90 text-xs font-mono text-emerald-300 shadow-inner focus:outline-none focus:border-indigo-400"
                />
              </div>
              <button
                type="button"
                data-testid="workbench-open-episode-modal-btn"
                onClick={() => setEpisodePropertiesModalOpen(true)}
                title={t('episodePropertiesModalTitle')}
                className="px-2.5 py-1 rounded-md bg-indigo-950/90 hover:bg-indigo-900 border border-indigo-500/60 text-xs text-indigo-200 font-semibold transition-colors cursor-pointer shadow-xs"
              >
                ⚙
              </button>
            </div>
          </div>

          {/* Episode Synopsis / Description */}
          <div className="mt-2.5 pt-2 border-t border-slate-800/90 flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-300/80 shrink-0">
              {t('episodeDescriptionLabel')}:
            </span>
            <input
              type="text"
              data-testid="workbench-episode-desc-input"
              value={project.description ?? ''}
              onChange={(e) => updateProjectProperties({ description: e.target.value })}
              className="flex-1 px-2.5 py-1 rounded-md bg-slate-950 border border-slate-700/90 text-xs text-slate-200 shadow-inner focus:outline-none focus:border-indigo-400"
            />
            <span className="hidden lg:inline-block px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] font-mono text-emerald-300/90 shrink-0">
              {project.audioConfig.sampleRate}Hz / {project.audioConfig.bitDepth}-bit /{' '}
              {project.audioConfig.targetLufs} LUFS
            </span>
          </div>
        </section>
      )}

      {/* Master Episode Waveform Timeline & Transport View */}
      {showWaveformTransport && (
        <EpisodeWaveformTransport
          blocks={project.blocks}
          speakers={project.speakers}
          playheadSec={playheadSec}
          totalDurationSec={totalDurationSec}
          activeBlockIndex={activeBlockIndex}
          isPlaying={isPlaying || Boolean(playingBlockId)}
          isLooping={isLooping}
          isAutoAdvance={isAutoAdvanceEnabled}
          playbackSpeed={playbackSpeed}
          meterSnapshot={meterSnapshot}
          onTogglePlay={handleToggleMasterPlay}
          onStop={handleStopTransport}
          onToggleLoop={() => setIsLooping((l) => !l)}
          onToggleAutoAdvance={toggleAutoAdvance}
          onSeekTimeSec={handleSeekEpisodeTime}
          onJumpBlockIndex={(idx) => {
            handleJumpBlockIndex(idx);
            const blk = project.blocks[idx];
            if (blk) scrollToBlock(blk.id);
          }}
          onChangeSpeed={setPlaybackSpeed}
          onScrubStateChange={handleScrubStateChange}
          onUpdatePauseAfterMs={(blockId, pauseAfterMs) => {
            updateBlock(blockId, { pauseAfterMs });
          }}
          onSelectBlockId={(blockId) => {
            selectBlock(blockId);
            scrollToBlock(blockId);
          }}
          onReorderBlocks={reorderBlocks}
          onToggleCollapse={() => setShowWaveformTransport((prev) => !prev)}
        />
      )}

      {/* Multi-Selection Agentic Action Bar (shown when 2+ blocks are selected) */}
      {selectedBlockIds.length > 1 && (
        <div
          data-testid="workbench-multi-selection-bar"
          className="mx-3 mt-1.5 px-3 py-1.5 rounded-lg bg-indigo-950/75 border border-indigo-500/50 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 shadow-md"
        >
          <div className="flex items-center gap-2 text-indigo-100 font-medium">
            <span className="px-1.5 py-0.5 rounded bg-indigo-600 text-white font-mono text-[10px] font-bold">
              {selectedBlockIds.length}
            </span>
            <span>
              {project.defaultLanguage === 'hr'
                ? 'blokova odabrano za AI rad'
                : 'blocks selected for AI'}
            </span>
            <button
              type="button"
              data-testid="multi-select-all-btn"
              onClick={selectAllBlocks}
              className="text-[10px] text-indigo-300 hover:underline cursor-pointer"
            >
              {project.defaultLanguage === 'hr' ? 'Označi sve' : 'Select All'}
            </button>
            <button
              type="button"
              data-testid="multi-select-clear-btn"
              onClick={clearBlockSelection}
              className="text-[10px] text-slate-400 hover:text-rose-300 cursor-pointer"
            >
              {project.defaultLanguage === 'hr' ? 'Poništi' : 'Clear'}
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              data-testid="multi-select-add-context-btn"
              onClick={() => {
                const chosen = project.blocks.filter((b) =>
                  selectedBlockIds.includes(b.id)
                );
                if (chosen.length > 0) {
                  addContextBlockToActiveChat(
                    createBlocksContextBlock(chosen, { pinned: true })
                  );
                }
              }}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold cursor-pointer"
            >
              <MessageSquarePlus className="w-3 h-3" />
              <span>
                {project.defaultLanguage === 'hr'
                  ? 'Dodaj u kontekst chata'
                  : 'Add to Chat Context'}
              </span>
            </button>

            <button
              type="button"
              data-testid="multi-select-send-prompt-btn"
              onClick={() => {
                const chosen = project.blocks
                  .filter((b) => selectedBlockIds.includes(b.id))
                  .sort((a, b) => a.order - b.order);
                if (chosen.length === 0) return;
                addContextBlockToActiveChat(
                  createBlocksContextBlock(chosen, { pinned: true })
                );
                const nums = chosen.map((b) => `#${b.order + 1}`).join(', ');
                stagePromptText(
                  project.defaultLanguage === 'hr'
                    ? `Za blokove ${nums}: `
                    : `For blocks ${nums}: `,
                  'replace'
                );
              }}
              className="flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-indigo-500/40 text-indigo-100 text-[11px] font-medium cursor-pointer"
            >
              <Sparkles className="w-3 h-3 text-indigo-400" />
              <span>
                {project.defaultLanguage === 'hr'
                  ? 'Pošalji u prompt'
                  : 'Send to Prompt'}
              </span>
            </button>

            <button
              type="button"
              data-testid="multi-select-doctor-skill-btn"
              onClick={() => {
                const chosen = project.blocks.filter((b) =>
                  selectedBlockIds.includes(b.id)
                );
                setActiveCompartment('dialogue_doctor');
                if (chosen.length > 0) {
                  addContextBlockToActiveChat(
                    createBlocksContextBlock(chosen, { pinned: true })
                  );
                }
                stagePromptText(
                  project.defaultLanguage === 'hr'
                    ? '/doctor Ispoliraj označene blokove za prirodniji govorni ritam'
                    : '/doctor Batch-polish selected blocks for natural spoken cadence',
                  'replace'
                );
              }}
              className="px-2 py-0.5 rounded bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-200 text-[11px] font-medium cursor-pointer"
            >
              /doctor
            </button>

            <button
              type="button"
              data-testid="multi-select-adapt-skill-btn"
              onClick={() => {
                const chosen = project.blocks.filter((b) =>
                  selectedBlockIds.includes(b.id)
                );
                setActiveCompartment('bilingual_adapter');
                if (chosen.length > 0) {
                  addContextBlockToActiveChat(
                    createBlocksContextBlock(chosen, { pinned: true })
                  );
                }
                stagePromptText(
                  project.defaultLanguage === 'hr'
                    ? '/adapt Prilagodi označene blokove'
                    : '/adapt Adapt selected blocks',
                  'replace'
                );
              }}
              className="px-2 py-0.5 rounded bg-amber-950/80 hover:bg-amber-900 border border-amber-700/60 text-amber-200 text-[11px] font-medium cursor-pointer"
            >
              /adapt
            </button>

            <button
              type="button"
              data-testid="multi-select-cowrite-skill-btn"
              onClick={() => {
                const chosen = project.blocks.filter((b) =>
                  selectedBlockIds.includes(b.id)
                );
                setActiveCompartment('cowriter');
                if (chosen.length > 0) {
                  addContextBlockToActiveChat(
                    createBlocksContextBlock(chosen, { pinned: true })
                  );
                }
                stagePromptText(
                  project.defaultLanguage === 'hr'
                    ? '/cowrite Poveži i nastavi radnju iz označenih blokova'
                    : '/cowrite Bridge and continue narrative from selected blocks',
                  'replace'
                );
              }}
              className="px-2 py-0.5 rounded bg-indigo-950/80 hover:bg-indigo-900 border border-indigo-700/60 text-indigo-200 text-[11px] font-medium cursor-pointer"
            >
              /cowrite
            </button>

            <button
              type="button"
              data-testid="multi-select-audit-skill-btn"
              onClick={() => {
                const chosen = project.blocks.filter((b) =>
                  selectedBlockIds.includes(b.id)
                );
                setActiveCompartment('dialogue_doctor');
                if (chosen.length > 0) {
                  addContextBlockToActiveChat(
                    createBlocksContextBlock(chosen, { pinned: true })
                  );
                }
                stagePromptText(
                  project.defaultLanguage === 'hr'
                    ? '/audit Provjeri ritam, kontinuitet i glasove likova'
                    : '/audit Check pacing, voice consistency & continuity',
                  'replace'
                );
              }}
              className="px-2 py-0.5 rounded bg-cyan-950/80 hover:bg-cyan-900 border border-cyan-700/60 text-cyan-200 text-[11px] font-medium cursor-pointer"
            >
              /audit
            </button>

            <button
              type="button"
              data-testid="multi-select-toggle-collapse-btn"
              onClick={() => {
                const chosen = project.blocks.filter((b) =>
                  selectedBlockIds.includes(b.id)
                );
                const anyExpanded = chosen.some((b) => !b.isCollapsed);
                for (const blk of chosen) {
                  updateBlock(blk.id, { isCollapsed: anyExpanded });
                }
              }}
              className="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-medium cursor-pointer"
            >
              {project.defaultLanguage === 'hr' ? 'Sažmi/Proširi' : 'Collapse/Expand'}
            </button>
          </div>
        </div>
      )}

      {/* Script Blocks Scroll Container */}
      <div
        ref={scrollContainerRef}
        data-testid="script-blocks-scroll-container"
        className={`flex-1 overflow-y-auto border-t border-slate-800/90 bg-slate-950 ${
          uiProfile.density === 'compact' ? 'p-2 space-y-1' : 'p-2.5 sm:p-3 space-y-1.5'
        }`}
      >
        {project.blocks.map((block, index) => {
          const isCurrentPlayheadBlock = bvhHit.block?.id === block.id;
          const blockStart = block.startTimeSec ?? 0;
          const blockDur = Math.max(0.01, block.estimatedDurationSec ?? 0);
          const blockEnd = block.endTimeSec ?? (blockStart + blockDur);
          let blockProgress = 0;
          if (isCurrentPlayheadBlock) {
            blockProgress = bvhHit.blockProgress;
          } else if (playheadSec >= blockEnd && blockEnd > 0) {
            blockProgress = 1;
          } else {
            blockProgress = 0;
          }

          return (
            <ScriptBlockCard
              key={block.id}
              block={block}
              index={index}
              totalBlocks={project.blocks.length}
              speakers={project.speakers}
              isSelected={block.id === selectedBlockId}
              isActivePlayheadBlock={
                isCurrentPlayheadBlock &&
                (isPlaying || Boolean(playingBlockId) || isScrubbing)
              }
              blockPlayheadProgress={blockProgress}
              activeWordIndex={isCurrentPlayheadBlock ? activeTimepointHit.wordIndex : -1}
              onSeekWithinBlock={handleSeekWithinBlock}
              onScrubStateChange={handleScrubStateChange}
            />
          );
        })}

        {/* Bottom Block Insertion Bar */}
        <div className="pt-2 pb-6 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => addBlock('dialogue')}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-indigo-500/50 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-indigo-400" />
            <span>{t('addDialogue')}</span>
          </button>

          <button
            type="button"
            onClick={() => addBlock('narration')}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/50 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-emerald-400" />
            <span>{t('addNarration')}</span>
          </button>

          <button
            type="button"
            onClick={() => addBlock('sound_effect')}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/50 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 text-amber-400" />
            <span>{t('addSfx')}</span>
          </button>
        </div>
      </div>

      {/* Bottom DOD Waveform & 1D BVH Telemetry Status Bar */}
      <footer className="h-9 border-t border-slate-800/90 bg-slate-900/60 px-4 flex items-center justify-between text-[11px] font-mono text-slate-400 shrink-0 select-none">
        <div className="flex items-center gap-2 truncate">
          <span className="text-slate-300">{t('waveformStatusPrefix')}</span>
          <span className="text-slate-600">|</span>
          <span>
            {t('bvhActivePrefix')}: Block #{activeBlockIndex + 1} (t=
            {playheadSec.toFixed(1)}s, depth={bvhHit.depthVisited})
          </span>
        </div>
        <div className="text-slate-500 hidden sm:block">
          Ctrl+Z / Ctrl+Y • Alt+1..9 Speaker • Alt+↑/↓ Reorder
        </div>
      </footer>
    </main>
  );
};
