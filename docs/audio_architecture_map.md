# Storia Audio Architecture Map & Planning-Agent Reference

> **Purpose**: This document is a complete, ground-truth architectural map and engineering briefing for planning agents working on Storia's audio subsystem. It catalogs every audio-related object, singleton, Web Audio node graph, cache, worker/worklet, external service, and UI/store binding; traces all references, instantiation frequencies, lifecycles, and recursion/re-entrancy paths; quantifies performance penalties and memory leaks; and lists concrete defects, architectural gaps, and prioritized refactoring directives.

---

## 1. Executive Architecture Overview

Storia has **five distinct audio execution pipelines** that share state through Zustand (`useStoriaStore`), a two-tier audio cache (`audioCache.ts`), and a singleton Web Audio transport engine (`studioTransportEngine`):

1. **Master Timeline Playback ("Play All")**: `ScriptWorkbench` -> `DemandFrameLoop` + `ClockInterpolator` + `TemporalBVH` -> `studioTransportEngine.triggerBlockOnTimeline()` -> Web Audio graph (`AudioBufferSourceNode` -> per-block gain/fade/split -> `SpeakerDspChain` + `AuxBusEngine` -> `masterLimiter` -> `masterAnalyser` -> `ctx.destination`).
2. **Single-Block Audition & Speaker Preview**: `dspAndAuditionSlice` -> `LiveAudioPreviewer.playAudioWithSpeakerDsp()` (or `speakWithBrowserTts()`) -> shares `studioTransportEngine`'s `AudioContext`, `SpeakerDspChain`, `AuxBusEngine`, and `masterAnalyser`, but manages its own `ActiveWebAudioSession` and `AudioBufferSourceNode`.
3. **Synthesis & Ingestion (TTS / SFX / Upload)**:
   - Cloud Neural TTS: `geminiTtsService.ts` (24 kHz 16-bit mono PCM -> WAV Blob + SoA `WaveformPeakData`).
   - Local Browser TTS: `window.speechSynthesis` (live speech) + `synthesizeProceduralSpeechPcm()` (48 kHz synthetic cadence WAV for timeline/peaks).
   - Procedural Physical-Modeling SFX: `sfxGeneratorService.ts` (24 kHz 16-bit mono PCM + optional Gemini 3 Flash recipe compiler).
   - Local Neural SFX/Music Daemon: `services/stable-audio/` (FastAPI + PyTorch CUDA on `127.0.0.1:8000`, proxied via `/api/stable-audio`, 44.1 kHz WAV).
   - Local Audio File Upload: `decodeUploadedAudioFileToSfxResult()` (temporary `AudioContext` -> mono mixdown -> WAV).
4. **Offline Master & Stem Export**: `masterExportService.ts` -> pure-JS software DSP (`processSpeakerDspBuffer`, `applyVolumeEnvelope`, linear resampling to 48 kHz, `LoudnessMeter` LUFS normalization, `TpdfDither` WAV encoder, `@breezystack/lamejs` 320 kbps MP3 encoder). **Does not use `OfflineAudioContext` or `AuxBusEngine`.**
5. **Dormant / Unwired Lock-Free Worklet Pipeline**: `RingBufferSPSC.ts` + `public/worklets/spsc-playback-processor.js` (implemented and unit-tested, COOP/COEP headers enabled in `vite.config.ts`, but **zero production references**).

### High-Level Signal & Control Topology

```mermaid
flowchart TD
    subgraph UI ["UI & Render Loops (Main Thread)"]
        SW["ScriptWorkbench.tsx\nDemandFrameLoop (60-144Hz)\nClockInterpolator + TemporalBVH"]
        SBC["ScriptBlockCard.tsx\nLocal rAF Loop (60-144Hz)\nWaveformCanvas + Knobs"]
        EWT["EpisodeWaveformTransport.tsx\nCanvas 2D + BroadcastVuMeter"]
        CS["CastSidebar.tsx\nMeter Subscriber (20Hz)"]
        SCM["SpeakerConfigModal.tsx\nEffectStackEditor (UI)"]
        ABM["AuxBusRackModal.tsx\nAux Bus Editor (UI)"]
    end

    subgraph Store ["Zustand Store & Persistence"]
        DSP["dspAndAuditionSlice.ts"]
        TTS["ttsSynthesisSlice.ts"]
        SAC["scriptAndCastSlice.ts"]
        SAU["stableAudioSlice.ts"]
        ARC["audioRuntimeControllers\n& transientPlaybackRef"]
    end

    subgraph Cache ["Storage & Caching"]
        AC["audioCache.ts\nL1: memoryCache + blockLatestEntryMap\nL2: IndexedDB (idb-keyval)"]
        PCM["StudioTransportEngine\nactiveRawPcmCache (Map)"]
    end

    subgraph Playback ["Live Web Audio & Speech Graph"]
        LAP["LiveAudioPreviewer.ts\nactiveWebAudioSession\nwindow.speechSynthesis"]
        STE["StudioTransportEngine (Singleton)\n1x AudioContext"]
        SRC["AudioBufferSourceNode\n-> fadeGain -> volGain"]
        DIR["directGain -> SpeakerDspChain\n(3x Biquad + Comp + Dry/Wet)"]
        AUX["auxSendGain -> AuxBusEngine\n(Modular IAudioEffectModule[])"]
        MST["masterLimiter (DynamicsCompressor)\n-> masterAnalyser (fftSize=256)\n-> ctx.destination"]
    end

    subgraph Offline ["Synthesis & Offline Export"]
        GTS["geminiTtsService.ts"]
        SFX["sfxGeneratorService.ts"]
        SACLI["stableAudioClient.ts\n-> Python FastAPI :8000"]
        MES["masterExportService.ts\n(Software DSP + LUFS + WAV/MP3)"]
    end

    SW -->|"triggerBlockOnTimeline()"| STE
    DSP -->|"playAudioWithSpeakerDsp()"| LAP
    DSP -->|"toggle/update Aux"| STE
    SAC -->|"updateLiveBlockAudio / updateLiveDsp"| LAP
    LAP -->|"shares ctx, chains, busses"| STE
    LAP -.->|"globalThis.__storia_tts_speaker"| STE

    STE --> SRC
    LAP --> SRC
    SRC --> DIR --> MST
    SRC --> AUX --> MST

    MST -->|"50ms setInterval (20Hz)"| CS
    MST -->|"50ms setInterval (20Hz)"| SW
    MST -->|"50ms setInterval (20Hz)"| EWT

    TTS --> GTS & SFX & SACLI
    TTS --> AC
    AC -->|"invalidation callback"| STE
    STE --> AC & PCM
    MES -->|"resolveBlockPcm()"| STE
```

---

## 2. Complete Inventory of Audio Objects, Instances & Frequencies

### 2.1 Core DSP & Transport (`src/core/dsp/` & `public/worklets/`)

| Object / Symbol | File Path | Kind | Instantiation Count & Frequency | Owner / Lifecycle |
| :--- | :--- | :--- | :--- | :--- |
| `studioTransportEngine` (`StudioTransportEngine`) | `src/core/dsp/StudioTransportEngine.ts` | Singleton class instance | **1** per app lifetime (module top-level, line 867) | Never disposed; subscribes to `audioCache` invalidation in constructor |
| `AudioContext` (primary) | `StudioTransportEngine.ts:178` | Web Audio `AudioContext` | **1** lazily created on first playback/access | Owned by `studioTransportEngine`; shared by `LiveAudioPreviewer` via `getAudioContext()` |
| `sharedAudioCtx` (fallback) | `LiveAudioPreviewer.ts:34,55` | Web Audio `AudioContext` | **0 or 1** (only if `studioTransportEngine.getAudioContext()` returns `null`) | Module-level singleton in `LiveAudioPreviewer.ts` |
| Temporary `AudioContext` | `sfxGeneratorService.ts:792` | Web Audio `AudioContext` | **1 per uploaded audio file** (`sampleRate: 24000`) | Closed on success (`ctx.close()`), **leaked on `decodeAudioData` error** |
| `masterLimiter` | `StudioTransportEngine.ts:179` | `DynamicsCompressorNode` | **1** per `AudioContext` | Permanent (`threshold -1.5, ratio 20, attack 1ms, release 50ms`) |
| `masterAnalyser` | `StudioTransportEngine.ts:187` | `AnalyserNode` (`fftSize = 256`) | **1** per `AudioContext` | Permanent; polled every **50ms (20 Hz)** during active playback |
| `SpeakerDspChain` | `src/core/dsp/BiquadChain.ts:255` | Class wrapping **7 Web Audio nodes** | **1 per unique `speakerId`** (plus `'default_bus'`), cached in `speakerChains` Map | **Never removed or disposed** when speakers are deleted or projects switched |
| `AuxBusEngine` | `src/core/dsp/modular/AuxBusEngine.ts:20` | Class wrapping **5 base GainNodes + N effect modules** | **1 per unique `busId`** (currently `'aux_bus_main'`), cached in `auxBusses` Map | **Never removed** on project switch; `rebuildModuleChain()` recreates all child modules on every add/remove |
| `BiquadEqEffectModule` | `src/core/dsp/modular/AudioEffectModule.ts:124` | `BaseEffectModule` (**7 nodes**: 4 Gain + 3 Biquad) | Created inside `AuxBusEngine.rebuildModuleChain()` | Disposed on bus rebuild |
| `DynamicsCompressorEffectModule` | `src/core/dsp/modular/AudioEffectModule.ts:195` | `BaseEffectModule` (**5 nodes**: 4 Gain + 1 Comp) | Created inside `AuxBusEngine.rebuildModuleChain()` | Disposed on bus rebuild |
| `GainTrimEffectModule` | `src/core/dsp/modular/AudioEffectModule.ts:249` | `BaseEffectModule` (**5 nodes**: 5 Gain) | Created inside `AuxBusEngine.rebuildModuleChain()` | Disposed on bus rebuild |
| `StateVariableFilterEffectModule` | `src/core/dsp/modular/AudioEffectModule.ts:292` | `BaseEffectModule` (**5 nodes**: 4 Gain + 1 Biquad) | Created inside `AuxBusEngine.rebuildModuleChain()` | Disposed on bus rebuild |
| `DattorroReverb` / `DattorroReverbEffectModule` | `src/core/dsp/modular/DattorroReverb.ts:83` | Class wrapping **63 Web Audio nodes** (incl. 13 `DelayNode`s, 2 `OscillatorNode`s, 8 `AllpassStage`s) | Created if added to `AuxBusEngine` (currently unreachable from `AuxBusRackModal` UI, reachable via store/tests) | **Leaks 22 nodes** (4 tank `AllpassStage`s + 2 branch mixer `GainNode`s) on every `dispose()` |
| `PassthroughEffectModule` | `src/core/dsp/modular/AudioEffectModule.ts:427` | `IAudioEffectModule` (**2 GainNodes**) | Fallback/utility module | Disposed on bus rebuild |
| Per-block playback chain | `StudioTransportEngine.ts:598-638` & `LiveAudioPreviewer.ts:359-408` | **1 `AudioBuffer` + 1 `AudioBufferSourceNode` + 4 `GainNode`s** (`fade`, `vol`, `direct`, `auxSend`) | **1 set per block trigger / audition** | Disconnected on `stopCurrentSourceOnly()` / `stopAllAudioPlayback()` |
| `LoudnessMeter` | `src/core/dsp/LoudnessMeter.ts:172` | Class (ITU-R BS.1770-4 K-Weighting + 4x True Peak) | **1 per `measureSpeakerProcessedLoudness()` call** (every block trigger + every DSP slider drag!) and **1 per `normalizeBufferToLufs()`** | Short-lived; allocates full-buffer `Float32Array` copy for K-weighting |
| `XorShift128Plus` (`defaultPrng`) | `src/core/dsp/TpdfDither.ts:7,42` | PRNG class | **1** module singleton + **1** per `encodeMasterWavBuffer()` call | Lightweight |
| `RingBufferSPSC` | `src/core/dsp/RingBufferSPSC.ts:31` | Lock-free SAB/AB SPSC ring buffer | **0 in production** (unit tests only) | Unwired |
| `SpscPlaybackProcessor` | `public/worklets/spsc-playback-processor.js` | `AudioWorkletProcessor` | **0 in production** (never loaded via `audioWorklet.addModule`) | Unwired |
| `EFFECT_DESCRIPTORS` | `src/core/dsp/modular/EffectDescriptorRegistry.ts` | Static metadata registry | **1** static map (6 descriptors) | Read by `EffectStackEditor` |

### 2.2 Spatial, Timing, Storage & Services

| Object / Symbol | File Path | Kind | Instantiation Count & Frequency | Owner / Lifecycle |
| :--- | :--- | :--- | :--- | :--- |
| `TemporalBVH` | `src/core/spatial/TemporalBVH.ts:30` | 1D Interval Tree | **1** in `ScriptWorkbench` (`useMemo` rebuilt whenever `project.blocks` ref changes) | Rebuilt on every block edit, collapse toggle, or synthesis completion |
| `ClockInterpolator` | `src/core/spatial/ClockInterpolator.ts:11` | Playhead Lerp accumulator | **1** in `ScriptWorkbench` (`useRef`, line 121) | Lives for `ScriptWorkbench` mount |
| `DemandFrameLoop` | `src/core/spatial/ClockInterpolator.ts:106` | `requestAnimationFrame` manager | **1** in `ScriptWorkbench` (`useEffect`, line 133) | Disposed on unmount |
| `memoryCache` & `blockLatestEntryMap` | `src/core/storage/audioCache.ts:46-47` | Module-level `Map<string, CachedBlockAudioEntry>` | **2** unbounded Maps | **No LRU/cap**; holds all WAV `Blob`s & peak arrays in RAM indefinitely |
| `cacheInvalidationListeners` | `src/core/storage/audioCache.ts:48` | Module-level `Set` | **1** (`studioTransportEngine` registers 1 listener) | App lifetime |
| `activeRawPcmCache` | `StudioTransportEngine.ts:146` | Instance `Map<string, {fingerprint, samples, sampleRate}>` | **1** unbounded Map | Holds decoded `Float32Array` per played block; cleared on invalidation or export |
| `stableAudioClient` | `src/core/sfx/stableAudioClient.ts:314` | Singleton HTTP client | **1** per app lifetime | Talks to `/api/stable-audio` or `http://127.0.0.1:8000` |
| `audioRuntimeControllers` | `src/store/storeTypes.ts:37` | Mutable token & `AbortController` registry | **1** module object | Tracks `auditionSessionToken`, batch/block/preview `AbortController`s |
| `transientPlaybackRef` | `src/store/storeTypes.ts:57` | Mutable playhead ref | **1** module object | Written at 60–144 Hz by `ScriptWorkbench` |
| Stable Audio Python Daemon | `services/stable-audio/server.py` | FastAPI + PyTorch CUDA singleton (`engine`) + `asyncio.Lock` | **1** external OS process (`:8000`) | Auto-hibernates VRAM after 300s idle |

---

## 3. Detailed Web Audio Signal Chain & Component Setup

### 3.1 Live Web Audio Graph Topology

Both `StudioTransportEngine.triggerBlockOnTimeline()` and `LiveAudioPreviewer.playAudioWithSpeakerDsp()` construct the **exact same per-block node topology** and feed it into the same persistent `SpeakerDspChain`, `AuxBusEngine`, and Master Bus:

```text
[AudioBufferSourceNode] (mono Float32 AudioBuffer)
         │
         ▼
[clipFadeGain] (GainNode — Adobe Audition power curve v(t)=t^p via setValueCurveAtTime, 32..256 pts)
         │
         ▼
[volumeGainNode] (GainNode — block.volumeGainDb: <= -48dB -> 0.0, else 10^(dB/20))
         │
         ├──────────────────────────────────────────────┐
         ▼ (Direct Dry Branch)                          ▼ (Parallel Aux Send Branch)
[directGain] (0.0 if block.directMute else 1.0)  [auxSendGain] (block.auxSendDb ?? 0.0 dB -> 1.0!)
         │                                              │
         ▼                                              ▼
[SpeakerDspChain (per speakerId)]                [AuxBusEngine ('aux_bus_main')]
 ├─ lowShelfNode (120Hz, lowshelf)                ├─ inputNode (Gain)
 ├─ midPeakNode (2500Hz, Q=1.0, peaking)          ├─┬─► [masterBypassDryGain] (1.0 when bus disabled!)
 ├─ highShelfNode (8000Hz, highshelf)             │ └─► [Module 0] -> ... -> [Module N] -> [returnGain] -> [masterBypassWetGain]
 ├─┬─► dryGainNode (bypass comp)                  └─► outputNode (Gain)
 │ └─► compressorNode -> wetCompGainNode                │
 └─► outputNode (Gain)                                  │
         │                                              │
         └──────────────────────┬───────────────────────┘
                                ▼
                   [masterLimiter] (DynamicsCompressorNode: -1.5dB, 20:1, 1ms/50ms, knee 0)
                                │
                                ▼
                   [masterAnalyser] (AnalyserNode: fftSize=256, polled every 50ms)
                                │
                                ▼
                       [ctx.destination]
```

### 3.2 Node Count Breakdown

| Subsystem | Nodes per Instance | Notes |
| :--- | :--- | :--- |
| Master Bus (persistent) | **2** | `masterLimiter` + `masterAnalyser` |
| Per-Speaker Chain (`SpeakerDspChain`) | **7** | 3 `BiquadFilterNode` + 1 `DynamicsCompressorNode` + 3 `GainNode` |
| Default `AuxBusEngine` (`aux_bus_main`) | **17** | 5 bus `GainNode`s + `BiquadEqEffectModule` (7) + `DynamicsCompressorEffectModule` (5) |
| Each `DattorroReverbEffectModule` | **63** | 8 `AllpassStage` (40) + 5 `DelayNode`s + 4 `BiquadFilterNode`s + 2 `OscillatorNode`s + 11 `GainNode`s + 1 `ChannelMergerNode` |
| Active Playing Block (ephemeral) | **5** | 1 `AudioBufferSourceNode` + 4 `GainNode`s (`fade`, `vol`, `direct`, `auxSend`) |

### 3.3 Real-Time Parameter Smoothing
- Almost all Web Audio parameter updates use `setTargetAtTime(val, ctx.currentTime, 0.015)` (15 ms exponential time constant) with a fallback to `.value = val` for JSDOM/test mocks.
- Clip fade envelopes (`VolumeEnvelope.ts:scheduleFadeEnvelope`) call `cancelScheduledValues(now)` and `setValueCurveAtTime(curve, now, remainingSec)` with a freshly allocated `Float32Array(32..256)`.

---

## 4. Reference Map, Call Chains & Recursion / Re-entrancy Analysis

### 4.1 Cross-Module Coupling & Circular Initialization
- **`StudioTransportEngine.ts` <-> `LiveAudioPreviewer.ts`**:
  - `LiveAudioPreviewer.ts` statically imports `studioTransportEngine` and `registerTtsSpeaker` from `StudioTransportEngine.ts`.
  - At module load time (`LiveAudioPreviewer.ts:592`), it executes `registerTtsSpeaker(speakWithBrowserTts)`, stashing the function on `globalThis.__storia_tts_speaker` so `StudioTransportEngine` can invoke Browser TTS without a direct static import cycle.
  - **Fragility**: If `StudioTransportEngine` is imported in isolation before `LiveAudioPreviewer` is ever evaluated, `getRegisteredTtsSpeaker()` returns `null` and unrendered blocks fall back to procedural sine-wave speech instead of Browser TTS.

### 4.2 Recursion & Re-entrancy Points

1. **Async Mutual Recursion — Auto-Advance Audition (`dspAndAuditionSlice.ts:377-406`)**:
   - `auditionBlock(blockId)` -> `playAudioWithSpeakerDsp({ onEnded: handleDone })` -> `handleDone()` checks `isAutoAdvanceEnabled`, mutates `isCollapsed` on previous & next blocks via `updateBlock()`, sets `playingBlockId: null`, and recursively calls `void get().auditionBlock(nextBlock.id, 0)`.
   - Bounded by `curIdx < currentBlocks.length - 1` and guarded by `audioRuntimeControllers.auditionSessionToken`.
   - **Side-effect storm**: Each transition calls `updateBlock()` up to 2 times, each triggering `recalculateProjectTimeline()`, `persistProject()` (`localStorage.setItem`), and `syncCacheStatuses()` (SHA-256 across all blocks).

2. **Structural Tree Recursion — `TemporalBVH` (`src/core/spatial/TemporalBVH.ts`)**:
   - `buildSubtree(startIdx, endIdx)` (line 56): Balanced binary recursion, depth $O(\log_2 N)$. Safe even for 100k+ blocks.
   - `collectRange(node, minTime, maxTime, out)` (line 212): Recursive interval tree traversal, depth $O(\log_2 N)$.
   - `findBlockAtTime()` and `findActiveTimepoint()` are iterative loops (no stack growth).

3. **Audio-Graph Feedback Cycles — `DattorroReverb` (`src/core/dsp/modular/DattorroReverb.ts`)**:
   - **8 local feedback cycles** inside `AllpassStage`: `delay -> fbGain -> delay`.
   - **1 cross-coupled figure-eight tank cycle**: `branch1Input -> apDecay1A -> modDelay1 -> dampFilter1 -> apDecay1B -> delayTank1 -> decayGain1 -> branch2Input -> apDecay2A -> modDelay2 -> dampFilter2 -> apDecay2B -> delayTank2 -> decayGain2 -> branch1Input`.
   - In Web Audio, every graph cycle enforces a **minimum 128-sample (1 render quantum ≈ 2.67 ms at 48 kHz) delay** and disables SIMD/fast-path block optimizations for all nodes in the strongly connected component.

4. **Async Generation-Token Concurrency Guards (Re-entrancy Protection)**:
   - `StudioTransportEngine.triggerGeneration` (line 143): Bumped on every `triggerBlockOnTimeline()` and `stop()`. Checked after `getLatestBlockAudioEntry()` and `resolveBlockPcm()` so stale async decodes never overlap.
   - `LiveAudioPreviewer.previewGeneration` (line 37): Bumped on every `stopAllAudioPlayback()`. Checked after `blob.arrayBuffer()` / `fetch()` and `ctx.decodeAudioData()`.
   - `audioRuntimeControllers.auditionSessionToken` (storeTypes.ts:38): Bumped on `auditionBlock()`, `stopAudioPreview()`, and `setMasterPlaying(true)`.

5. **Reactive Feedback Loop — `ScriptWorkbench` Playhead -> `useEffect` -> Transport (`ScriptWorkbench.tsx:133-291`)**:
   - `DemandFrameLoop` ticks at 60–144 Hz -> calls `setPlayheadSec(renderTimeSec)` -> React re-renders `ScriptWorkbench` -> `useMemo` recomputes `bvhHit` -> `useEffect([isPlaying, bvhHit.block, project, playheadSec])` runs on **every animation frame** to check whether playhead entered a block or pause gap, calling `studioTransportEngine.triggerBlockOnTimeline()`.
   - When `isAutoAdvanceEnabled` is true, entering a new block triggers `updateBlock(isCollapsed)` -> updates `project` reference -> rebuilds `TemporalBVH` in `useMemo` -> re-runs the transport `useEffect` again.

### 4.3 Store & UI Reference Matrix (Who Calls What, How Often)

| Caller | Audio API Called | Frequency |
| :--- | :--- | :--- |
| `ScriptWorkbench.tsx` | `DemandFrameLoop` -> `ClockInterpolator.stepFrame` -> `setPlayheadSec` | **60–144 Hz** while playing/auditioning |
| `ScriptWorkbench.tsx` | `studioTransportEngine.subscribeMeter(setMeterSnapshot)` | **20 Hz** (every 50ms) while playing |
| `CastSidebar.tsx` | `studioTransportEngine.subscribeMeter(setMeterSnapshot)` | **20 Hz** (every 50ms) while playing |
| `EpisodeWaveformTransport.tsx` | `studioTransportEngine.subscribeMeter(setInternalMeterSnapshot)` (only if `meterSnapshot` prop omitted) | **0 Hz** when mounted inside `ScriptWorkbench`, **20 Hz** standalone |
| `ScriptBlockCard.tsx` | Own `requestAnimationFrame` -> `getActivePreviewElapsedSec()` -> `setLiveAuditionElapsedSec` | **60–144 Hz** during single-block audition (redundant with `ScriptWorkbench`!) |
| `WaveformCanvas.tsx` | `updateLiveBlockAudio()` on knob/fade pointer move | **60 Hz** during pointer drag |
| `SpeakerConfigModal.tsx` | `updateLiveDspIfPlaying(next)` on EVERY slider/knob change | **60 Hz** during drag -> triggers synchronous full-buffer LUFS+DSP recompute! |
| `scriptAndCastSlice.ts` (`updateBlock`) | `updateLiveBlockAudio()` + `syncCacheStatuses()` | Every keystroke, knob commit, fade change, collapse toggle |
| `scriptAndCastSlice.ts` (`updateSpeaker`) | `updateLiveDspIfPlaying()` + `syncCacheStatuses()` | Every speaker save / EQ toggle |
| `dspAndAuditionSlice.ts` | `playAudioWithSpeakerDsp`, `speakWithBrowserTts`, `stopAllAudioPlayback`, `studioTransportEngine.*` | On user play/preview/DSP actions |
| `projectLibrarySlice.ts` (7 sites) | `stopAllAudioPlayback()` | On project switch/create/delete/import/reset |
| `masterExportService.ts` | `studioTransportEngine.invalidateBlockCache()` + `resolveBlockPcm()` | Once per block during Master/Stem export |

---

## 5. Critical Performance Penalties, Memory Leaks & Logic Bugs

> Planning agents should treat the items below as **verified defects in the current codebase** (with exact file/line citations).

### 5.1 Critical Bugs & Audio Correctness Defects

| ID | Issue | Location | Root Cause & Impact |
| :--- | :--- | :--- | :--- |
| **BUG-01** | **Unwired Modular `effectStack` on Speakers** | `BiquadChain.ts:193-355`, `SpeakerConfigModal.tsx:139-182` | `SpeakerDspChain` and `processSpeakerDspBuffer` ONLY read legacy `biquadEq` (fixed 120Hz/2.5kHz/8kHz) and `compression`. Any `DattorroReverb`, `StateVariableFilter`, `GainTrim`, or custom EQ frequencies/Q added via `EffectStackEditor` or AI `speakerDspArchitectAgent` are **silently ignored in both live playback and offline export**. |
| **BUG-02** | **Offline Export Omits Aux Busses & Silences `directMute` Blocks** | `masterExportService.ts:249-285, 449-481` | `renderMasterEpisodeMix` and `renderSpeakerStems` never process `project.auxBusses` (`DattorroReverb`, Aux EQ/Comp/Filter). Worse, if `block.directMute === true` (e.g., 100% wet aux send), `effectiveGain = 0` exports **total silence**. |
| **BUG-03** | **Double Trailing Pause in Master & Stem Exports** | `geminiTtsService.ts:572-576` & `masterExportService.ts:290-296, 483-484` | `geminiTtsService` (both Gemini TTS and procedural speech) **bakes `block.pauseAfterMs` of silence into the cached WAV Blob**. `masterExportService` then **appends `block.pauseAfterMs` a second time**, doubling every inter-block pause in exported WAV/MP3 files. |
| **BUG-04** | **Default +6 dB Parallel Dry + Aux Doubling & Comb Filtering** | `StudioTransportEngine.ts:618-638`, `LiveAudioPreviewer.ts:379-408`, `storia.ts:226,575` | `auxSendDb` defaults to `0.0` (unity gain = 1.0) while `directMute` defaults to `false` and `aux_bus_main` defaults to `enabled: true, returnGainDb: 0.0`. Every block is sent at full unity gain to **both** `SpeakerDspChain` and `AuxBusEngine` simultaneously, summing both into `masterLimiter` (+6 dB level jump + phase cancellation between parallel compressors/EQs). |
| **BUG-05** | **Aux Bus Bypass Passes Dry Signal Through Aux Return** | `AuxBusEngine.ts:53-68, 178-191` | Disabling an `AuxBusEngine` (`setEnabled(false)`) sets `masterBypassDryGain = 1.0`, routing unprocessed dry audio through the parallel aux return into `masterLimiter` instead of muting the aux return. |
| **BUG-06** | **Stereo WAVs Decoded as Mono (Half-Speed / Pitch-Down)** | `StudioTransportEngine.ts:57-115` | `decodeWavBufferToFloat32()` never reads `numChannels` (WAV byte offset 22). Stereo WAVs (such as 44.1 kHz stereo outputs from `services/stable-audio/server.py`) have interleaved `[L, R, L, R]` samples read as mono -> **2x duration, 1 octave pitch drop, corrupted peaks**. |
| **BUG-07** | **Double Volume Gain on Procedural Fallback** | `StudioTransportEngine.ts:470-485` & `608-613` | `resolveBlockPcm()` scales samples by `block.volumeGainDb` ONLY on the procedural speech fallback branch (lines 470-485), not on cached WAV branches. `triggerBlockOnTimeline()` then applies `block.volumeGainDb` **a second time** via `volGain`. |
| **BUG-08** | **`updateBlock()` Doesn't Push `auxSendDb`/`directMute` Live** | `scriptAndCastSlice.ts:316-330` | `updateBlock()` forwards `volumeGainDb` and fade params to `updateLiveBlockAudio()`, but omits `auxSendDb` and `directMute`. |
| **BUG-09** | **Per-Speaker EQ/Dyn Toolbar Toggle Mutates Global Aux Bus** | `dspAndAuditionSlice.ts:69-89, 118-138` | `toggleSpeakerEq(speakerId)` and `toggleSpeakerDynamics(speakerId)` also toggle `fx_main_eq` / `fx_main_dyn` on the shared `aux_bus_main`, affecting all other speakers. |
| **BUG-10** | **`AllpassStage` Math Error (+9.7 dB Gain Buildup)** | `DattorroReverb.ts:58-66` | `fbGain` feeds back to `delay` while `ffGain` feeds forward to `output`, creating a non-unitary comb-plus-feedforward response (`|H(1)| = (1+g+g^2)/(1+g) ≈ 1.32x` per stage; 4 series diffusers = **+9.7 dB** boost before the tank). |
| **BUG-11** | **Unimplemented Vite Service Bridge Endpoints** | `stableAudioClient.ts:217-266` vs `vite.config.ts` | `stableAudioClient` calls `/api/service-bridge/{status,start,stop,restart,logs,clear-logs}`, but `vite.config.ts` only proxies `/api/stable-audio`. |

### 5.2 Severe Performance Bottlenecks & Memory Leaks

| ID | Category | Location | Quantified Penalty / Leak |
| :--- | :--- | :--- | :--- |
| **PERF-01** | **60–144 Hz Full-Tree React Re-renders** | `ScriptWorkbench.tsx:154, 177` & `ScriptBlockCard.tsx:110-128` | `DemandFrameLoop` calls `setPlayheadSec()` on **every animation frame**, re-rendering `ScriptWorkbench`, `EpisodeWaveformTransport`, and all `ScriptBlockCard`s at 60–144 FPS despite `transientPlaybackRef` existing specifically to avoid this. During single-block audition, `ScriptBlockCard` spawns a **second competing 60–144 Hz `rAF` + `setState` loop**. |
| **PERF-02** | **20 Hz Meter React Re-renders in Multiple Root Panels** | `StudioTransportEngine.ts:325`, `CastSidebar.tsx:63`, `ScriptWorkbench.tsx:109` | 50 ms `setInterval` triggers `setMeterSnapshot` in both `CastSidebar` and `ScriptWorkbench`, causing 20 full React tree reconciliations/sec on top of the 60–144 Hz playhead loop. |
| **PERF-03** | **Synchronous Main-Thread LUFS + Software DSP on Every Trigger & Slider Drag** | `StudioTransportEngine.ts:575-580, 779-784` | `triggerBlockOnTimeline()` and `updateSpeakerDsp()` synchronously run `processSpeakerDspBuffer()` + `new LoudnessMeter().analyzeBuffer()` (2x biquad passes + 12-tap 4x polyphase FIR True Peak + full `Float32Array` allocations) on the **entire block** on the main thread. Dragging an EQ slider at 60 Hz freezes audio/UI on long blocks. |
| **PERF-04** | **Massive `blob:` URL & GC Storm in `audioCache.ts` + `syncCacheStatuses()`** | `audioCache.ts:164-187`, `ttsSynthesisSlice.ts:894-950`, `scriptAndCastSlice.ts:331` | `hydrateEntry()` calls `URL.createObjectURL(raw.audioBlob)` on **every read** and **never calls `URL.revokeObjectURL()`**. Every `updateBlock()` (even typing or collapsing) calls `syncCacheStatuses()` -> SHA-256 + `hydrateEntry()` for **all $N$ blocks**, leaking $N$ `blob:` URLs and allocating $3N$ `Float32Array`s per edit. |
| **PERF-05** | **22 Leaked Web Audio Nodes per `DattorroReverb.dispose()`** | `DattorroReverb.ts:204-208, 268, 280, 471-504` | `apDecay1A`, `apDecay1B`, `apDecay2A`, `apDecay2B`, `branch1Input`, and `branch2Input` are local constructor variables never disconnected in `dispose()`. Each `DattorroReverb` also allocates **13 `DelayNode`s with 1.0s max buffers (~2.5–5 MB)** and keeps 2 `OscillatorNode`s running even when bypassed. |
| **PERF-06** | **Audio Graph Node Leaks in `AuxBusEngine` & `StudioTransportEngine`** | `AuxBusEngine.ts:241-249`, `StudioTransportEngine.ts:129-130` | `AuxBusEngine.disposeModules()` never disconnects `this.inputNode` from `oldModules[0].inputNode` (retaining orphaned chains in Chromium). `speakerChains` and `auxBusses` Maps grow monotonically across deleted speakers and switched projects without disposal. |
| **PERF-07** | **Master Export RAM Explosion (~2.7 GB on 60-min Episode)** | `masterExportService.ts:235-376` | Holds `processedSegments[]`, `concatenated`, `normalized`, `kWeighted`, `wavArrayBuffer`, `int16Samples`, and `mp3Chunks[]` simultaneously on the main thread. Risk of OOM tab crash for long podcasts. |
| **PERF-08** | **Unbounded RAM Caches + Redundant Peak Boxing** | `audioCache.ts:46-47, 219-221`, `StudioTransportEngine.ts:146` | `memoryCache`, `blockLatestEntryMap`, and `activeRawPcmCache` have no LRU cap. `audioCache.ts` converts `Float32Array` peaks to JS `number[]` (8 bytes/element + GC overhead) even though IndexedDB natively clones `Float32Array`. |
| **PERF-09** | **Full Canvas 2D Redraws on Every Playhead Frame** | `WaveformCanvas.tsx`, `EpisodeWaveformTransport.tsx` | Static grid + waveform bars + fade curves are redrawn from scratch at 60–144 Hz just to move a 2 px playhead line, instead of caching the waveform on an offscreen/backing canvas. |
| **PERF-10** | **Bypassed Effects Still Burn 100% Audio-Thread CPU** | `AudioEffectModule.ts:36-96` | `BaseEffectModule` routes `inputNode` into the wet DSP nodes permanently and zeroes `wetGainNode` on bypass; bypassed compressors/filters/reverbs still compute every 128-sample render quantum. |
| **PERF-11** | **Unfiltered Linear Resampling Aliasing** | `TpdfDither.ts:100-124`, `masterExportService.ts:255-265` | Linear interpolation between 24 kHz / 44.1 kHz / 48 kHz without a low-pass reconstruction/anti-aliasing filter introduces high-frequency imaging and aliasing. |

---

## 6. Improvement, Enrichment & Refactoring Directives for the Planning Agent

When planning work on Storia's audio architecture, organize changes into **isolated, verifiable phases** respecting the invariants below.

### Phase A — Correctness & Leak Containment (Highest Priority, Low Risk)
1. **Fix `audioCache.ts` Blob URL Lifecycle & Cache Eviction**:
   - Store a single cached `audioUrl` per `cacheKey` (or create it lazily only when needed by UI, never inside `getLatestBlockAudioEntry` for PCM decoding).
   - Revoke old URLs via `URL.revokeObjectURL()` on overwrite/delete/eviction.
   - Store `Float32Array` peaks directly in IndexedDB (with backward-compatible reader for legacy `number[]`).
   - Add an LRU byte/entry cap (e.g., 64 MB) to `memoryCache` and `StudioTransportEngine.activeRawPcmCache`.
   - Debounce/scope `syncCacheStatuses(blockId?)` so `updateBlock()` only re-hashes the **modified block**, not all $N$ blocks, and skips hashing when non-synthesis fields (`isCollapsed`, `volumeGainDb`, `auxSendDb`, `fade*`) change.
2. **Fix WAV Multi-Channel Decoding**:
   - Update `decodeWavBufferToFloat32()` in `StudioTransportEngine.ts` to read `numChannels = view.getUint16(22, true) || 1` and mix down stereo/multi-channel frames to mono (or preserve stereo cleanly).
3. **Fix Signal-Routing & Export Bugs**:
   - Default `block.auxSendDb` to `-Infinity` (muted send) unless explicitly turned up, OR make `aux_bus_main` a true insert/send with `setEnabled(false)` muting the aux return (`returnGain = 0`, no dry passthrough).
   - Remove duplicate `volumeGainDb` scaling from `StudioTransportEngine.resolveBlockPcm()` (lines 470-485).
   - Remove duplicate `pauseAfterMs` silence appending in `masterExportService.ts` (or stop baking `pauseAfterMs` into cached TTS WAVs so pause dragging updates timeline & export without re-synthesizing TTS!).
   - Forward `auxSendDb` and `directMute` in `scriptAndCastSlice.ts:updateBlock()`.
   - Decouple `toggleSpeakerEq`/`toggleSpeakerDynamics` from mutating global `aux_bus_main`.
   - Ensure `sfxGeneratorService.ts:792` closes its temporary `AudioContext` in a `finally` block.
4. **Fix `DattorroReverb` Leaks & Allpass Math**:
   - Store `apDecay1A..2B` and `branch1Input`/`branch2Input` on `this` and disconnect them in `dispose()`.
   - Size `DelayNode` `maxDelayTime` tightly (e.g., `Math.max(0.05, delaySec * 1.5)` instead of `1.0s`).
   - Fix `AllpassStage` to true Schroeder allpass topology (`u = x - g*z^-D*u`, `y = g*u + z^-D*u` — or move Dattorro reverb into an `AudioWorkletProcessor` to eliminate Web Audio's 128-sample feedback-cycle penalty and 63-node overhead!).
   - Fix `AuxBusEngine.disposeModules()` to explicitly `this.inputNode.disconnect(this.modules[0].inputNode)`.

### Phase B — Unify Modular DSP Across Live Playback & Offline Export
1. **Replace Legacy `SpeakerDspChain` with Modular Effect Stack Engine**:
   - Refactor `SpeakerDspChain` to wrap an ordered `IAudioEffectModule[]` (reusing the same chain engine as `AuxBusEngine`) driven by `speaker.voice.acoustics.effectStack` (auto-migrating legacy `biquadEq` + `compression`).
   - Add `dattorro_reverb` to `AuxBusRackModal.tsx` (`handleAddModule`) so users can actually add the built-in plate reverb to Aux Busses.
   - Dispose `SpeakerDspChain` and `AuxBusEngine` instances on speaker deletion and project switch.
2. **Switch Offline Master & Stem Export to `OfflineAudioContext` (or Unified Graph Renderer)**:
   - Rendering via `OfflineAudioContext` guarantees **100% bit-for-bit parity** between live playback and exported masters (including `SpeakerDspChain` modular `effectStack`, `AuxBusEngine` sends/returns, `DattorroReverb` tails, `directMute`, and hardware-grade band-limited resampling).
   - Retain a pure-JS fallback only for JSDOM/Vitest environments where `OfflineAudioContext` is unavailable.
   - Free intermediate `processedSegments` as soon as they are copied, and run MP3 encoding in a Web Worker.

### Phase C — Decouple 60–144 Hz Render Loops & Offload Metering
1. **Eliminate 60–144 Hz React Re-renders**:
   - Keep `playheadSec` strictly in `transientPlaybackRef.current.playheadTimeSec`.
   - Drive `WaveformCanvas` and `EpisodeWaveformTransport` playhead needles via direct Canvas 2D overlay draws inside a single `DemandFrameLoop` (with an offscreen cached static waveform bitmap).
   - Only trigger React state updates when the **active `blockId` or `wordIndex` changes** (typically 0.5–4 Hz, not 144 Hz).
   - Remove the duplicate `requestAnimationFrame` loop in `ScriptBlockCard.tsx:110-128`.
2. **Isolate 20 Hz VU Metering**:
   - Move `studioTransportEngine.subscribeMeter()` directly inside a memoized leaf `<BroadcastVuMeter />` (or update bar `transform: scaleX(...)` via DOM refs), removing `setMeterSnapshot` from `ScriptWorkbench` and `CastSidebar`.
3. **Remove Synchronous Main-Thread LUFS Recomputation**:
   - Never run `measureSpeakerProcessedLoudness()` synchronously inside `triggerBlockOnTimeline()` or `updateSpeakerDsp()`. Rely on the real-time `AnalyserNode` (or an `AudioWorkletNode` true-peak/K-weighting meter) for live display, and run full-buffer ITU-R BS.1770-4 analysis asynchronously in a Web Worker when needed.

### Phase D — Optional High-End Audio Enrichments
1. **Wire or Retire `RingBufferSPSC` + `spsc-playback-processor.js`**:
   - Decide explicitly: either wire `spsc-playback-processor.js` for gapless streaming playback (eliminating per-block `AudioBufferSourceNode` scheduling gaps and enabling real-time pitch/rate/scrubbing + AudioWorklet DSP) or remove dead code to reduce maintenance surface.
2. **Gapless Lookahead Scheduler**:
   - Currently `StudioTransportEngine` only schedules a block **after** React's `useEffect` detects `bvhHit.block` changed, causing ~16–50 ms of decode/schedule jitter between consecutive lines. Pre-decode the next 1–2 blocks and schedule `source.start(exactAudioCtxTime)` on the hardware audio clock for sample-accurate transitions.
3. **True Stereo Metering & Spatial Panning**:
   - `BroadcastVuMeter.tsx:39-40` currently fakes stereo by multiplying the mono level by `0.94 + 1.5`. Once stereo SFX/Reverb are preserved, attach a `ChannelSplitterNode(2)` + dual `AnalyserNode`s on the master bus for authentic L/R metering and per-speaker stereo panning (`StereoPannerNode`).

---

## 7. Planning-Agent Invariants & Test Verification Checklist

Any refactor of the audio subsystem MUST preserve compatibility with Storia's JSDOM/Vitest test suite (where `window.AudioContext`, `OfflineAudioContext`, `AudioWorklet`, and `IndexedDB` may be mocked or absent). Always verify against:

- `tests/phase2/audioCache.test.ts`, `peakExtraction.test.ts`, `sfxGeneration.test.tsx`, `speakerPreviewAndDspToggles.test.tsx`
- `tests/phase3/audioTransportPipeline.test.ts`, `autoAdvance.test.tsx`, `broadcastVuMeter.test.tsx`, `clockInterpolator.test.ts`, `temporalBvh.test.ts`, `volumeEnvelopeRealtime.test.ts`, `waveformCanvas.test.tsx`
- `tests/phase5/auxBusEngine.test.ts`, `auxBusRackModal.test.tsx`, `biquadChain.test.ts`, `dattorroReverb.test.ts`, `modularEffectChain.test.ts`, `ringBufferSpsc.test.ts`
- `tests/phase6/masterNormalization.test.ts`, `tpdfAndWavEncoder.test.ts`, `exportMasterModal.test.tsx`
- `tests/services/stableAudioIntegration.test.tsx`
