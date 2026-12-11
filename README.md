# 🎙️ Storia — The Intelligent Audio Drama, Podcast & Narration Studio

> **"From the midnight limestone vaults of Dubrovnik's Lazareti to the modern browser soundstage — where centuries of Mediterranean oral storytelling converge with cognitive AI orchestration and real-time Web Audio DSP."**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![React 19](https://img.shields.io/badge/React-19.0-61dafb.svg?logo=react)](https://react.dev/)
[![TypeScript 5.7](https://img.shields.io/badge/TypeScript-5.7-3178c6.svg?logo=typescript)](https://www.typescriptlang.org/)
[![Vite 6](https://img.shields.io/badge/Vite-6.1-646cff.svg?logo=vite)](https://vitejs.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/TailwindCSS-v4.0-38bdf8.svg?logo=tailwindcss)](https://tailwindcss.com/)
[![Tests Passing](https://img.shields.io/badge/Tests-258%2F258%20Passing%20(58%20Suites)-emerald.svg)](https://vitest.dev/)
[![Web Audio API](https://img.shields.io/badge/Web%20Audio-Modular%20DSP%20%2B%20Worklet-purple.svg)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API)
[![Broadcast Compliant](https://img.shields.io/badge/Loudness-ITU--R%20BS.1770--4-amber.svg)](https://www.itu.int/rec/R-REC-BS.1770)

---

## 🌟 What is Storia?

**Storia** is a browser-native **Digital Audio Workstation (DAW)**, **intelligent screenplay workbench**, and **multi-agent cognitive writers' room** engineered from the ground up for audio drama (*radiodrama*), investigative podcasts, and multi-speaker narrative fiction.

Most text-to-speech tools treat voice synthesis as a flat assembly line of disconnected clips. **Storia** replaces that with an integrated theatrical soundstage where script structure, character acoustics, linguistic craft, and broadcast mastering live in one synchronized loop:

* 🧠 **Cognitive Multi-Agent Writers' Room (`AgentDock`):** A unified chat-first studio assistant with **6 specialized compartments**, **13 slash-command skills**, a deterministic **Narrative Tree Engine**, a **4-phase Split-and-Fuse block pipeline**, and **two-pass Document Intelligence** for ingesting `.docx`, `.pdf`, `.fountain`, `.md`, and transcripts.
* 🎚️ **Modular Web Audio DSP Rack & Aux Send Bus:** Per-speaker serial effect chains (3-band Parametric Biquad EQ, Dynamics Compressor, State-Variable Filter, Gain/Polarity Trim, and **Jon Dattorro's 1997 Plate Reverberator**) with click-free ramps, bit-transparent bypass, per-block rotary Gain & Aux Send knobs, and a shared studio Aux Return Bus.
* ⚡ **60 FPS Data-Oriented Timeline & Lock-Free Audio Core:** Contiguous `Float32Array` Structure-of-Arrays (SoA) peak pyramids, a 1D **Temporal BVH** ($O(\log N)$ scrubbing & hit-testing), `DemandFrameLoop` / `ClockInterpolator`, and a lock-free **SPSC Ring Buffer** (`SharedArrayBuffer` + `Atomics` AudioWorklet with automatic `ArrayBuffer` fallback).
* 🎙️ **Zero-Layout-Shift Editor & Live Karaoke Transport:** Seamless switching between edit mode and 60 FPS character-weighted phonetic word highlighting with punctuation pause modeling and click-word-to-seek.
* 🔊 **Tri-Engine Hybrid Audio Synthesis:**
  1. **Google Gemini 2.5 TTS** across all **30 official voices** (`GEMINI_VOICE_CATALOG`) with Croatian diacritic normalization and deterministic clause-aware chunking.
  2. **Zero-Token Offline Browser TTS** (`SpeechSynthesis`) for network-free drafting.
  3. **Hybrid SFX Engine:** Optional local **Stable Audio 3 CUDA Daemon** (`small-sfx`, `small-music`, `small-music-base`) with automatic fallback to **pure procedural physical-modeling Foley** and custom audio uploads.
* 🏰 **Authentic Dubrovnik Dialect & Phonemic Engine:** **534** Ragusan lexical entries across 8 semantic categories, a **283-entry IPA Phonemic Lexicon & W3C PLS 1.0 XML generator**, jekavski štokavski phonological rules, and 3 historical registers (*Classical*, *Traditional*, *Contemporary*).
* 🎛️ **Client-Side Broadcast Mastering Suite:** In-browser **ITU-R BS.1770-4** ($-16\text{ LUFS}$) loudness normalization, $4\times$ oversampled True Peak limiting, XorShift128+ **TPDF dither**, non-blocking **320 kbps LAME MP3** encoding (`@breezystack/lamejs`), 16/24/32-bit WAV export, and time-aligned multitrack speaker stems.

---

## 📊 Current Project State & Implementation Matrix

All **6 architectural phases** plus post-phase cognitive agent, local Stable Audio 3 daemon, responsive UI profile, and structured logging subsystems are implemented and verified (`115` TypeScript/TSX modules in `src/`, `58` test suites, `258/258` tests passing, clean `tsc --noEmit`).

| Subsystem | Status | Grounded Implementation |
|---|---|---|
| **Workbench & Multi-Project Library** | ✅ Implemented | 7-slice Zustand store (`useStoriaStore`), 100-step command undo/redo (`HistoryManager`), multi-episode switcher, bilingual UI (`EN` / `HR`), 5 responsive UI profiles (`ultrawide` → `mobile`). |
| **Gemini 2.5 TTS & Content-Addressed Cache** | ✅ Implemented | 30 official voices (`GEMINI_VOICE_CATALOG`), Flash & Pro TTS models, `croatianTextNormalizer`, `ttsTextChunker` (800/500 char deterministic splitting), SHA-256 `idb-keyval` IndexedDB cache, abortable requests. |
| **DOD Waveform, BVH Timeline & Karaoke** | ✅ Implemented | 96-slice SoA `Float32Array` peak pyramids, `TemporalBVH` ($O(\log N)$), `ClockInterpolator`, zoom ($1.0\times$–$10.0\times$), drag-reorder, pause-gap dragging, collapsed mini transports, auto-advance, click-word-to-seek. |
| **Cognitive AI Agent System** | ✅ Implemented | 6 compartments, 13 slash skills, `NarrativeTreeEngine` (9-dim tone spectrum, voice fingerprints, continuity hotspots), 4-phase `Split-and-Fuse` pipeline, `AgentRunBlackboard`, `DocumentIntelligenceAgent`, Google Search grounding, deterministic local fallbacks. |
| **Modular Real-Time DSP & Aux Bus** | ✅ Implemented | `AudioEffectModule`, `BiquadChain`, `DattorroReverb` (1997 figure-eight FDN), `AuxBusEngine`, `RingBufferSPSC` + `spsc-playback-processor.js` worklet, Canvas 2D visualizers (`EqResponseCurve`, `GainReductionMeter`, `ReverbDecayCurve`). |
| **Broadcast Mastering & Interchange** | ✅ Implemented | `masterExportService.ts`, `LoudnessMeter` (ITU-R BS.1770-4), `TpdfDither` + WAV encoder (16/24/32-bit, 44.1/48 kHz), chunked 320 kbps MP3 (`@breezystack/lamejs`), time-aligned stems, `.fountain` / `.md` / `.storia.json` export. |
| **Local Stable Audio 3 SFX Daemon** | ✅ Implemented (Optional GPU Service) | Python FastAPI daemon (`services/stable-audio/`) with FP16/BF16 CUDA inference, <150 ms DiT hot-swap, 5-min idle GPU hibernation, Vite `/api/stable-audio` proxy with silent offline guard, seamless procedural SFX fallback. |
| **Structured Logging & Dev Bridge** | ✅ Implemented | `src/core/logging/*` with secret redaction, stack frame parsing, ring buffer + console + Vite `/__storia_log` ANSI terminal mirroring. |

---

## 🏛️ Studio Workspace & System Architecture

```
┌──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
│                                             STORIA STUDIO WORKSPACE                                                  │
│  [TopBar: Episode Switcher • Triad Demo • AI Key • Services Telemetry • Undo/Redo • UI Profile • EN/HR • Export]     │
├──────────────────────────┬─────────────────────────────────────────────────────────┬─────────────────────────────────┤
│     CAST SIDEBAR         │               EPISODE WAVEFORM TRANSPORT                │       UNIFIED AGENT DOCK        │
│                          │  [Play All] [Auto] [Loop]  00:26.0 / 02:54.2  [VU/LUFS] │  6 Compartments • 13 /skills    │
│ • Cast Roster (HR/EN)    │  ───[#1 SFX]───[#2 Mara]───[#3 Foxy]───[#4 eNa]──────── │  • Studio Director (Planner)    │
│ • Quick-Assign Alt+1..9  ├─────────────────────────────────────────────────────────┤  • Co-Writer (Scene/Story/Pod)  │
│ • Quick-Access [FX] Pill │                    SCRIPT WORKBENCH                     │  • Script Doctor & Auditor      │
│ • 3-Tab Speaker Modal:   │                                                         │  • Bilingual & Dubrovnik Engine │
│   1. Voice & TTS (30)    │  [#1 SFX: Lazareti Surf]  [Stable Audio / Procedural]   │  • Persona Research (Search)    │
│   2. Modular DSP [FX]    │  [#2 Mara: Dialogue]      [Waveform + Fade Handles]     │  • Cast & DSP Architect         │
│   3. Persona & Notes     │  [#3 Foxy: Dialogue]      [Gain] [Aux Send] [Karaoke]   │  • Context Tray & @scene Picker │
│ • AI Voice/DSP Architect │  • 1D Temporal BVH (O(log N)) • Drag Pause Handles      │  • Narrative Tree & Blackboard  │
│                          │  • Collapsed Mini Transport   • Click-Word-to-Seek      │  • Two-Pass Document Dropzone   │
└──────────────────────────┴───────────────────────────┬─────────────────────────────┴────────────────┬────────────────┘
                                                       │                                              │
                       ┌───────────────────────────────▼───────────────────────────────┐   ┌──────────▼───────────────┐
                       │         REAL-TIME WEB AUDIO DSP & MASTERING PIPELINE          │   │    AI & AUDIO BACKENDS   │
                       │ • StudioTransportEngine & LiveAudioPreviewer                  │   │ • Google Gemini API      │
                       │ • Serial Insert Rack: Biquad EQ, Comp, SVF, Gain, Dattorro    │   │   - Gemini 3 / 3.1 / 2.5 │
                       │ • Shared Aux Bus Rack + SPSC RingBuffer AudioWorklet          │   │   - Gemini 2.5 TTS (30)  │
                       │ • Offline Export: BS.1770-4 (-16 LUFS), True Peak, TPDF, MP3  │   │ • Local Stable Audio 3   │
                       └───────────────────────────────────────────────────────────────┘   │   FastAPI CUDA (:8000)   │
                                                                                           └──────────────────────────┘
```

---

## 🧠 Cognitive AI Agent System

Storia's right-hand `AgentDock` is not a generic chat sidebar—it is a **structured, context-aware cognitive production engine** backed by a shared `AgentRunBlackboard`, a deterministic `NarrativeTree`, and interactive `OperationCard` diffs with one-click apply and inline undo.

### 6 Compartments & 13 Registered Slash-Command Skills

| Compartment | Slash Command | Skill ID | Responsibility |
|---|---|---|---|
| **Studio Director** | *(Auto-Orchestrated)* | *All 13 skills* | System-level planner that decomposes multi-step requests into editable `ExecutionPlanCard` workflows and delegates across skills. |
| **Co-Writer** | `/cowrite` | `scene_cowriter` | Drafts 3 distinct dramatic beat continuations with creative rationales and energy presets. |
| **Co-Writer** | `/story` | `complete_story` | Generates multi-act episodic scripts with speaker handoffs, SFX cues, and pacing. |
| **Co-Writer** | `/podcast` | `podcast_architect` | Crafts multi-host conversational episodes and parses verbatim podcast transcripts. |
| **Co-Writer** | `/sfx` | `sfx_director` | Designs layered soundscape and Foley blocks synchronized to scene mood. |
| **Co-Writer** | `/import` | `document_ingestor` | **Two-Pass Document Intelligence**: classifies `.docx`, `.pdf`, `.fountain`, `.md`, `.txt`, `.json` into 8 document kinds, maps speakers, and yields both verbatim and produced candidates. |
| **Dialogue Doctor** | `/doctor` | `script_doctor` | Single-block and multi-block sequence polishing with tone, dynamic, and intensity presets (`SequenceDoctorResult` diffs). |
| **Dialogue Doctor** | `/audit` | `story_auditor` | Audits pacing, monologue fatigue, missing stage directions, duplicate voices, Croatian gender concord, and Dubrovnik dialect integrity. |
| **Bilingual Adapter** | `/adapt` | `bilingual_adapter` | Cultural EN ↔ HR adaptation preserving Slavic past-participle gender concord (*-o* vs *-la*), vocatives, and glossary continuity. |
| **Bilingual Adapter** | `/dubrovnik` | `dubrovnik_dialect` | Transforms standard Croatian or English into authentic jekavski Dubrovnik vernacular across 3 historical registers. |
| **Persona Research** | `/research` | `persona_research` | Google Search–grounded factual research filtered strictly through a character's worldview, producing actionable story hooks. |
| **Cast & DSP Architect** | `/cast` | `cast_extractor` | Extracts and reconciles cast rosters from scripts or documents with voice & EQ proposals. |
| **Cast & DSP Architect** | `/dsp` | `speaker_dsp_designer` | Translates natural-language acoustic briefs (*Stone Vault Reverb*, *Noir Close-Mic*, *Radio*) into live Gemini voice + modular DSP stacks. |
| **Cast & DSP Architect** | `/episode` | `episode_blueprint` | Generates complete episode metadata, synopsis, cast roster, and structural beats. |

### Under the Hood: Narrative Tree & 4-Phase Split-and-Fuse Pipeline

* **Narrative Tree Engine (`narrativeTreeEngine.ts`):** Deterministically builds an LRU-cached (FNV-1a hashed) structural graph of the entire episode:
  * **9-Dimensional Weighted Tone Spectrum:** Scores hybrid genres (`comedy_satire`, `scifi_tech`, `podcast_talk`, `coastal_mediterranean`, `historical_period`, `fantasy_myth`, `intimate_drama`, `thriller_mystery`, `contemporary_drama`).
  * **Scene Nodes & Beat Clusters:** Segments the script into scenes (`exchange`, `monologue`, `narration_bridge`, `acoustic_transition`) with acoustic settings and emotional arcs.
  * **Speaker Voice Fingerprints:** Tracks word-per-turn averages, recurring vocabulary, dominant director cues, EQ tilt, and reverb usage per speaker.
  * **Continuity Hotspots:** Automatically flags `long_monologue`, `missing_director_notes`, `flat_pacing`, `duplicate_base_voice`, `gender_concord_suspect`, and `dubrovnik_dialect_slip`.
* **4-Phase Cognitive Split-and-Fuse Executor (`agentPipeline.ts`):** Long-episode operations (`script_doctor`, `bilingual_adapter`, `dubrovnik_dialect`) execute across scene-aware chunks (`contextChunker.ts`) with sliding overlap, carry-forward glossary & emotional state (`agentBlackboard.ts`), and post-fusion linguistic validation (`languageCraftEngine.ts`).
* **Offline Resilience:** Every skill provides a deterministic local fallback when no Gemini API key is configured or when offline.

---

## 🎛️ Audio Core, Modular DSP & Broadcast Mastering

### 1. Master Episode Waveform Transport & Script Workbench
* **Data-Oriented Peak Pyramid:** Contiguous `Float32Array` `minPeaks`, `maxPeaks`, and `rmsLevels` slices avoid GC pauses during 60 FPS scrubbing and zooming ($1.0\times$–$10.0\times$).
* **1D Temporal BVH (`TemporalBVH.ts`):** Binary interval tree providing $O(\log N)$ block hit-testing for hover, scrubbing, and playhead tracking.
* **Interactive Timeline Editing:** Drag-to-reorder blocks on the master canvas, drag silence handles (`pauseAfterMs`) directly between segments, and toggle `Auto-Advance` to unfold and scroll through blocks continuously.
* **Unified Script Editor (`UnifiedScriptEditor.tsx`):** Zero-layout-shift toggle between textarea editing and 60 FPS emerald karaoke word highlighting (`WordTimingMapper`), supporting click-word-to-seek and double-click-to-edit.
* **Script Block Cards (`ScriptBlockCard.tsx`):** Expanded waveform view with Adobe Audition–style power-law fade-in/fade-out handles starting strictly from $-\infty\text{ dB}$, rotary Volume Gain (`-60 dB` to `+10 dB`) and Aux Send (`-48 dB` to `+10 dB`) knobs, direct-mute pre-fader routing, `EQ:ON` / `Dyn:ON` bypass badges, and collapsed mini transports with live 60 FPS progress needles.

### 2. Modular Web Audio DSP Rack & SPSC AudioWorklet
* **Serial Signal Flow (`EffectStackEditor.tsx`):** Reorderable insert chain (`In ➔ Module 1 ➔ … ➔ Out`) with click-free constant-power crossfade bypass ($\tau = 15\text{ ms}$).
* **5 Studio DSP Modules (`EffectDescriptorRegistry.ts`):**
  1. **3-Band Parametric Biquad EQ** (`BiquadChain.ts`): Low Shelf ($120\text{ Hz}$), Mid Peaking ($2.5\text{ kHz}$, adjustable $Q$), High Shelf ($8.0\text{ kHz}$), $\pm 12\text{ dB}$.
  2. **Studio Dynamics Compressor:** Threshold, Ratio, Attack, Release, Knee with live gain-reduction telemetry.
  3. **Jon Dattorro's 1997 Plate Reverberator (`DattorroReverb.ts`):** Figure-eight feedback delay network (FDN) with 4 coprime series input diffusers, dual cross-coupled decay tanks, high-frequency damping, asynchronous dual sinusoidal LFO modal dispersion, and decorrelated stereo multi-taps.
  4. **State-Variable Filter (SVF):** Lowpass, Highpass, Bandpass, and Notch ($40\text{ Hz} - 16\text{ kHz}$, $Q \in [0.5, 10.0]$).
  5. **Gain Trim & Polarity Inverter:** Pre/post trim with $180^\circ$ phase invert.
* **Canvas 2D Telemetry Visualizers:** `EqResponseCurve` ($20\text{ Hz} - 20\text{ kHz}$ composite magnitude response), `GainReductionMeter` (60 FPS logarithmic attenuation), and `ReverbDecayCurve` (pre-delay + exponential $T_{60}$ decay).
* **Shared Aux Bus Rack (`AuxBusEngine.ts`, `AuxBusRackModal.tsx`):** Routes per-block aux sends through a shared serial FX bus with master return gain and dual stereo VU meters.
* **Lock-Free SPSC Ring Buffer (`RingBufferSPSC.ts` + `public/worklets/spsc-playback-processor.js`):** Backed by `SharedArrayBuffer` + `Atomics` (enabled via `COOP`/`COEP` headers in `vite.config.ts`) with IEEE-754 denormal flushing (`ANTI_DENORMAL_OFFSET`) and automatic `ArrayBuffer` fallback.

### 3. Hybrid Voice & SFX Engines
* **Gemini 2.5 TTS (`geminiTtsService.ts`):** All **30 official voices** (`Achernar` through `Zubenelgenubi`) with automatic legacy name migration (`Orpheus` → `Orus`, `Helios` → `Sadaltager`), style prompts, director notes, SSML support, Croatian diacritic restoration (`croatianTextNormalizer.ts`), and sentence/clause chunking (`ttsTextChunker.ts`: 800 chars for Flash TTS, 500 chars for Pro TTS).
* **Local Stable Audio 3 CUDA Service (`services/stable-audio/`):** Optional FastAPI + PyTorch daemon on `127.0.0.1:8000` supporting `small-sfx`, `small-music`, and `small-music-base` with FP16/BF16 inference, shared T5Gemma conditioner, `<150 ms` DiT hot-swapping, and automatic 5-minute idle GPU→CPU hibernation. Proxied via `/api/stable-audio` with a silent offline proxy guard in Vite.
* **Procedural Physical-Modeling SFX (`sfxGeneratorService.ts`):** Zero-dependency bilingual prompt compiler generating multi-layer Foley (`tram_rail`, `footsteps`, `weather_rain`, `wind_storm`, `thunder`, `door_creak`, `impact_knock`, `cinematic_drone`, `radio_static`) with distance lowpass absorption and reverb mix, plus custom `.wav`/`.mp3`/`.ogg`/`.flac` uploads.

### 4. Broadcast Mastering & Interchange (`masterExportService.ts` & `scriptExportService.ts`)
* **ITU-R BS.1770-4 Loudness Normalization (`LoudnessMeter.ts`):** Single-pass K-weighting pre-filter targeting $-16\text{ LUFS}$ (podcast) or EBU R128 broadcast standards, paired with $4\times$ oversampled True Peak limiting (`-1.0 dBFS`).
* **TPDF Dither & Non-Blocking Encoding (`TpdfDither.ts`):** XorShift128+ triangular dither for 16-bit / 24-bit / 32-bit float WAV ($44.1\text{ kHz}$ or $48\text{ kHz}$) and cooperatively yielded **320 kbps CBR MP3** via `@breezystack/lamejs`.
* **Multitrack Stems & Screenplay Formats:** Time-aligned per-speaker audio stems alongside `.fountain`, Markdown `.md`, and native `.storia.json` project bundles.

---

## 🏰 Authentic Dubrovnik Dialect & Phonemic Engine

Built strictly on historical **jekavski štokavski** (*dubrovačka gradska štokavština / Raguzejski idiom*)—isolated from Chakavian and Central Dalmatian Ikavian (no *ča*, no *ćaća*, no ikavisms):

* **Bidirectional Lexical Database (`dubrovnikDictionary.ts`):** **534** grounded Ragusan entries across 8 semantic categories (`household_food`, `clothing_personal`, `society_people`, `verbs_expressions`, `adjectives`, `nature_topography`, `names_proper`, `historical_archaic`), hydrated with IPA, era, etymological origin, and accent paradigms.
* **IPA Phonemic Lexicon & W3C PLS 1.0 XML (`dubrovnikPhonemicLexicon.ts`):** **283** NFC-normalized phonemic entries (`245` master PLS entries + `38` core phonological/accent paradigm entries) covering Držić 16th C., 17th–18th C. archival, and modern urban Dubrovnik speech.
* **Phonological & Morphological Engine (`dubrovnikPhonetics.ts`):**
  * **Masculine a-Declension:** `-o` male names (*Vlaho, Maro, Baldo, Đuro, Niko, Mato, Pero*) decline strictly as *Vlaha/Vlahu, Mara/Maru* with possessives *Vlahov, Marov*.
  * **Infinitive Truncation & Contraction:** `-ti` → `-t` (*gledat, radit, hodit*), `-ao / -uo` → `-ō` (*rekō, nestō*), final nasal shift `-m` → `-n` (*sam* → *san*, *nam* → *nan*).
  * **TTS Breath-Pause Modeling:** Inserts natural prosodic pauses around Ragusan vocatives and exclamations (*gosparu, Mare, muči, adio, čertamente*).
  * **3 Historical Registers:** *Classical* (16th–18th C. Držić & Gundulić), *Traditional* (19th–mid 20th C. Old Walled City), and *Contemporary* (Living Urban).

---

## 🎭 The Story World & Flagship Demo: *The Triad of the Bass Frame*

Storia ships with a 4-episode starter studio library (`src/i18n/sampleProject.ts`) anchored by its flagship Dubrovnik audio drama, ***The Triad of the Bass Frame*** (*Trijada Bas Okvira — Žerava, Odjeci i Ponoćni Svodovi Lazareta*, source treatment in [the_triad_of_the_bass_frame.md](docs/the_triad_of_the_bass_frame.md)):

```
                              [ APEX ]
                                FOXY
                     (Mate Fox Banchilo, 43)
                 The Selector & Sonic Alchemist
               Voice: Fenrir • θ_K = 137.5077°
                                /  \
                               /    \
                              /      \
                             /  THE   \
                            /  TRIAD   \
                           /            \
            eNa (Emothelia) ──────────── Mara (Maravexia)
         The Spatial Anchor & Muse     The Dancefloor Phoenix
             Voice: Aoede                  Voice: Zephyr
       (Water, Architecture, Wave)   (Kinetic Fire, Rhythm, Spark)
```

* **eNa (Emothelia):** 4th-year architecture student driving down the midnight Adriatic highway from Split to Lazareti; lunar empathy, spatial geometry, and the *Living Carrier Wave* (`Aoede`).
* **Mara (Maravexia):** Media & communications specialist; amber curls, leather, unstoppable dancefloor fire (`Zephyr`).
* **Foxy (Mate Fox Banchilo):** Electronic specialist, DJ, and programmer working the decks beneath the limestone quarantine vaults of Lazareti with dry coastal wit, Keplerian acoustic proportions ($\theta_K = 137.5077^\circ$), and zero master clipping (`Fenrir`).

### Built-in 4-Episode Starter Library
1. **Ep 1 — *Trijada Bas Okvira* (*The Triad of the Bass Frame*):** Dubrovnik vernacular audio drama in the midnight vaults of Lazareti (eNa, Mara, Foxy).
2. **Ep 2 — *Magla nad Zagrebom*:** 1930s Croatian noir radio drama (Inspector Marko & Journalist Ana).
3. **Ep 3 — *Signals from Palagruža*:** Oceanic sci-fi thriller set around the remote Adriatic lighthouse island.
4. **Ep 4 — *Noćni arhiv Republike*:** Historical secret-diplomacy and cipher documentary podcast from the Old Dubrovnik archives.

> **Instant Access:** Click the **`Triad Demo` / `Trijada Demo`** button in the Top Bar to load the flagship episode, inspect per-speaker Biquad EQ & compression, and audition all three voices.

---

## 🧩 Codebase Map

| Layer | Key Paths | Responsibility |
|---|---|---|
| **App & Layout** | `src/App.tsx`, `src/components/layout/{TopBar,CastSidebar,ScriptWorkbench,AgentDock}.tsx` | Adaptive 3-pane / drawer / mobile studio shell with persisted resizable splitters. |
| **Workbench UI** | `src/components/workbench/{EpisodeWaveformTransport,ScriptBlockCard,UnifiedScriptEditor,WaveformCanvas,BroadcastVuMeter,VolumeGainKnob,AuxSendKnob}.tsx` | 60 FPS waveform timeline, karaoke word transport, fade curves, rotary controls, and VU/LUFS metering. |
| **Agent UI** | `src/components/agent/{ChatComposer,ChatMessageFeed,CompartmentSwitcher,ContextTray,ConversationListDrawer,OperationCardRenderer}.tsx` | Chat-first multi-compartment workspace, `@scene` / context chips, and diff/plan operation cards. |
| **DSP UI & Modals** | `src/components/dsp/{EffectStackEditor,visualizers/*}.tsx`, `src/components/modals/{SpeakerConfigModal,AuxBusRackModal,ExportMasterModal,BackgroundServicesModal,ProjectPropertiesModal,ApiKeyModal}.tsx` | Modular FX rack, FFT/GR/Decay Canvas visualizers, 3-tab speaker workspace, mastering & daemon telemetry modals. |
| **Audio & DSP Core** | `src/core/dsp/{StudioTransportEngine,LiveAudioPreviewer,BiquadChain,LoudnessMeter,TpdfDither,VolumeEnvelope,RingBufferSPSC}.ts`, `src/core/dsp/modular/{AudioEffectModule,AuxBusEngine,DattorroReverb,EffectDescriptorRegistry}.ts`, `public/worklets/spsc-playback-processor.js` | Real-time playback graph, modular insert/aux DSP, Dattorro reverb, BS.1770-4 metering, TPDF dither, and lock-free worklet ring buffer. |
| **Spatial, Pacing & TTS** | `src/core/spatial/{TemporalBVH,ClockInterpolator}.ts`, `src/core/pacing/{pacingCalculator,wordTimingMapper}.ts`, `src/core/tts/{croatianTextNormalizer,ttsTextChunker}.ts`, `src/core/storage/{audioCache,keyVault}.ts` | $O(\log N)$ timeline indexing, phonetic word timing, Croatian normalization, deterministic TTS chunking, and SHA-256 IndexedDB cache. |
| **Dubrovnik Engine** | `src/core/dubrovnik/{dubrovnikDictionary,dubrovnikPhonemicLexicon,dubrovnikPhonetics}.ts` | 534-entry dictionary, 283-entry IPA/PLS lexicon, and Ragusan phonological rule engine. |
| **Cognitive Agents** | `src/services/agent/{studioDirectorAgent,narrativeTreeEngine,agentPipeline,agentBlackboard,contextChunker,documentIntelligenceAgent,languageCraftEngine,coWriterAgent,scriptDoctorAgent,bilingualAdapterAgent,personaResearchAgent,castArchitectAgent,speakerDspArchitectAgent,episodeArchitectAgent,sfxDirectorAgent,storyAuditAgent,podcastTranscriptParser,agentContextBuilder,agentQueryTools,agentToolExecutor,studioChatAgent,dubrovnikAgentInstructions}.ts`, `src/services/agent/skills/*` | Multi-agent orchestration, Narrative Tree, Split-and-Fuse pipeline, Document Intelligence, and 13 registered skills. |
| **Services & Export** | `src/services/{geminiClient,geminiTtsService,geminiAgentService,sfxGeneratorService,masterExportService,scriptExportService}.ts`, `src/core/sfx/stableAudioClient.ts` | Gemini REST & TTS clients, procedural + Stable Audio 3 SFX, offline WAV/MP3/stem mastering, and screenplay export. |
| **State & Infrastructure** | `src/store/{useStoriaStore,storeTypes,projectPersistence}.ts`, `src/store/slices/{uiAndSettings,projectLibrary,scriptAndCast,dspAndAudition,ttsSynthesis,stableAudio,agentWorkspace}Slice.ts`, `src/core/logging/*`, `src/core/layout/uiProfiles.ts`, `src/components/icons/StoriaIcons.tsx` | 7-slice Zustand store, command history, structured logging + Vite terminal bridge, responsive UI profiles, and custom SVG icons. |
| **Stable Audio 3 Service** | `services/stable-audio/{server,engine,downloader,setup_env,download_models}.py`, `install_services.bat` | Optional local FastAPI + PyTorch CUDA SFX & music generation daemon. |

---

## 🚀 Quick Start

### Prerequisites
* **Node.js 18+** (Node 20 or 22 LTS recommended)
* **npm** (or pnpm)
* Modern browser with Web Audio API support (Chrome, Edge, Firefox, Brave, Safari)
* *(Optional)* **Google Gemini API Key** — configured directly in the Studio UI (`API Key` modal, stored locally in `keyVault`). Without a key, Storia runs fully offline with browser TTS, procedural SFX, and local agent fallbacks.
* *(Optional)* **NVIDIA CUDA GPU + Python 3.10+** — only required if running the local Stable Audio 3 SFX daemon.

### 1. Run the Studio (Browser App)

```bash
# Clone & install
git clone https://github.com/robothandmade/storia.git
cd storia
npm install

# Start Vite dev server (binds 127.0.0.1:5173 with COOP/COEP headers)
npm run dev
```

Open `http://127.0.0.1:5173` in your browser.
*(Tip: Browser logs automatically mirror to your Vite terminal via `/__storia_log`. Control verbosity with `STORIA_SERVER_LOG_LEVEL=info|debug|verbose|warn|error|silent`.)*

### 2. *(Optional)* Start the Local Stable Audio 3 GPU Daemon

```powershell
# Windows: create venv & install PyTorch CUDA + FastAPI dependencies
.\install_services.bat

# Download Stable Audio 3 Small checkpoints (small-sfx / small-music)
.\services\stable-audio\download_models.bat

# Launch the daemon on http://127.0.0.1:8000 (auto-hibernates GPU after 5 min idle)
.\services\stable-audio\run_service.bat
```

Monitor VRAM usage, active checkpoints, downloads, and hibernate/wake controls from the **Background Services** telemetry pill in the Top Bar.

### 3. Typecheck, Test & Build

```bash
# TypeScript typecheck
npm run typecheck

# Run full Vitest suite (58 files, 258 tests)
npm test

# Production build & local preview
npm run build
npm run preview
```

---

## 🛠️ Technology Stack

| Layer | Technology | Role |
|---|---|---|
| **UI & Language** | React 19 + TypeScript 5.7 | Concurrent UI rendering, strict domain models |
| **Build & Test** | Vite 6.1 + Vitest 3 + Testing Library | Sub-second HMR, COOP/COEP isolation, dev log bridge, 258 unit/integration tests |
| **Styling** | Tailwind CSS v4 | Studio dark theme, adaptive density & responsive layout profiles |
| **State & History** | Zustand 5 + Command Pattern | 7 modular slices, 100-step undo/redo, multi-episode local persistence |
| **Audio & DSP** | Web Audio API + AudioWorklet + `SharedArrayBuffer` | Modular insert/aux DSP, Dattorro 1997 Plate Reverb, lock-free SPSC ring buffer, procedural Foley |
| **Mastering & Codecs** | ITU-R BS.1770-4 + TPDF + `@breezystack/lamejs` | Offline $-16\text{ LUFS}$ normalization, True Peak limiting, 16/24/32-bit WAV, 320 kbps MP3 |
| **Persistence** | `idb-keyval` (IndexedDB) | SHA-256 content-addressed audio caching |
| **AI & Diffusion** | Google Gemini API + Stable Audio 3 (FastAPI/PyTorch) | Gemini 3 / 3.1 / 2.5 reasoning, Gemini 2.5 TTS (30 voices), optional local CUDA SFX/Music |

---

## ⌨️ Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Space` | Play / Pause master timeline transport |
| `Ctrl + Z` / `Cmd + Z` | Undo last script edit, block reorder, or DSP change |
| `Ctrl + Y` / `Cmd + Shift + Z` | Redo action |
| `Ctrl + Enter` | Insert a new dialogue block below the current line |
| `Alt + 1` .. `Alt + 9` | Quick-assign speaker to the selected block |
| `Alt + ↑` / `Alt + ↓` | Reorder the selected block up or down |

---

## 👤 Author & Attribution

**Storia** is designed, architected, and built by:

* **Creator:** **Mate Fox Banchilo (Matija Miloslavić)**
* **Studio:** [Robot Hand Made](https://github.com/robothandmade)
* **Contact:** `robothandmade.du@gmail.com`
* **Location:** Dubrovnik, Croatia 🇭🇷

> *"Dedicated to the voice actors, sound sculptors, playwrights, and the immortal spirit of the Ragusa storytellers who proved that true resonance can never be silenced by the grid."*

---

## 📄 License

Open-source software licensed under the **[MIT License](LICENSE)**.
