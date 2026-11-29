# Implementation Plan: Unified Skill-Based Agent System & Deep UI Context Integration

> **Scope:** Rework Storia's AI agent architecture from fragmented tab-specific forms and a bolted-on Role-Master chat into a **unified, skill-driven, chat-first agentic system** with compartmentalized conversations, modular **Chat Context Blocks**, a system-level **Studio Director (Planner)** agent that orchestrates specialized agents as skills across the entire episode dataset, and deep **multi-item UI selection & context control**.

---

## 1. High-Level Architecture

```mermaid
flowchart TD
  subgraph UI["Studio UI & Multi-Selection Layer"]
    SW["ScriptWorkbench + ScriptBlockCard\n(Multi-select: Checkbox / Ctrl / Shift+Click)"]
    USE["UnifiedScriptEditor\n(Text Span Selection -> Pin/Quote)"]
    CS["CastSidebar + SpeakerConfigModal\n(Add Speaker / DSP to Context)"]
    EWT["EpisodeWaveformTransport\n(Timeline Focus)"]
  end

  subgraph Dock["Unified Chat-First AgentDock (src/components/agent/)"]
    CSW["Compartment Switcher\n(Director | Co-Writer | Doctor | Adapter | Research | Cast/DSP)"]
    CL["Conversation Collection Drawer\n(Per-compartment threads: New, Pin, Rename, Delete)"]
    CT["Chat Context Tray\n(Toggle, Pin, Inspect, Reorder, Auto-Sync, +Add, Files)"]
    CS_FEED["Chat Stream with Modular Operation Cards\n(Plans, Beats, Doctor Options, Diffs, Citations, Tool Undo)"]
    COMP["Chat Composer\n(/skill commands, @context mentions, Skill Pills, Dropzone)"]
  end

  subgraph Store["Zustand Store + Persistence"]
    SEL["Multi-Selection State\n(selectedBlockId + selectedBlockIds[])"]
    CONV["agentWorkspaceSlice\n(Conversations, ContextBlocks, Prompt Staging)"]
    HIST["HistoryManager + CompositeCommand\n(Single-click grouped Undo)"]
  end

  subgraph Runtime["Unified Agent & Skill Runtime (src/services/agent/)"]
    DIR["Studio Director / Planner Agent\n(Whole-dataset reasoning & multi-step plans)"]
    REG["SkillRegistry\n(Unified catalog & cross-skill awareness)"]
    CTX["Unified Context Engine\n(ContextEnvelope from ChatContextBlocks + Full Dataset)"]
    TOOL["Expanded Studio Tool Executor\n(Batch block ops, Speaker/DSP, Episode, invoke_skill)"]
  end

  UI -->|"Add to Context / Send to Prompt / Run Skill"| Store
  Store <--> Dock
  Dock --> Runtime
  DIR --> REG
  REG --> TOOL
  CTX --> DIR
  CTX --> REG
  TOOL -->|"CompositeCommand"| HIST
```

---

## 2. Core Data Schemas (`src/types/agent.ts` & `src/types/storia.ts`)

Create `src/types/agent.ts` (re-exported from `src/types/storia.ts`) to cleanly model the new system without bloating `storia.ts`.

### A. Compartments & Skills

- **`AgentCompartmentId`**:
  - `'studio_director'` — Main system-level planning & orchestration agent (uses all skills across the full dataset)
  - `'cowriter'` — Scene beats, complete story arcs, podcast scripts & transcript ingestion
  - `'dialogue_doctor'` — Spoken cadence, pacing, vocal direction & multi-block script polish
  - `'bilingual_adapter'` — EN ↔ HR cultural/gender adaptation & Dubrovnik vernacular
  - `'persona_research'` — Character psychology, worldbuilding & Google Search grounded facts
  - `'cast_dsp_architect'` — Cast extraction from story bibles + voice & modular DSP stack design
- **`AgentSkillId`**:
  - `'scene_cowriter'`
  - `'complete_story'`
  - `'podcast_architect'`
  - `'script_doctor'`
  - `'bilingual_adapter'`
  - `'dubrovnik_dialect'`
  - `'persona_research'`
  - `'cast_extractor'`
  - `'speaker_dsp_designer'`
  - `'episode_blueprint'`
  - `'sfx_director'`
- **`AgentSkillDefinition`**:
  ```ts
  export interface AgentSkillDefinition {
    id: AgentSkillId;
    compartment: AgentCompartmentId;
    slashCommand: string; // e.g. '/doctor', '/cowrite', '/dubrovnik', '/dsp'
    labelEn: string;
    labelHr: string;
    descriptionEn: string;
    descriptionHr: string;
    supportedScopes: Array<
      'selection' | 'multi_block' | 'speaker' | 'full_episode' | 'attachments'
    >;
    allowedTools: AgentToolType[];
    buildPromptFragment: (ctx: AgentContextEnvelope) => string;
    buildQuickChips: (ctx: AgentContextEnvelope) => string[];
    runLocalFallback: (
      ctx: AgentContextEnvelope,
      instruction: string
    ) => Promise<SkillExecutionResult>;
  }
  ```

### B. Modular Chat Context Blocks (`ChatContextBlock`)

Every piece of context sent to an agent is an explicit, inspectable, toggleable **compartmentalized block**:

```ts
export type ChatContextBlockType =
  | 'script_blocks'   // 1 or N selected ScriptBlocks (multi-selection)
  | 'text_selection'  // Exact blockId + char offsets + quoted span
  | 'speaker_profile' // 1 or N Speakers (persona, acting notes, voice & DSP)
  | 'full_episode'    // Complete episode outline + metadata + all blocks
  | 'attachment'      // Uploaded PDF / DOCX / Image / TXT / MD / Fountain / JSON
  | 'research_note'   // Linked PersonaResearchRecord or grounding citations
  | 'custom_note';    // User-authored style rule / story bible note

export interface ChatContextBlock {
  id: string;
  type: ChatContextBlockType;
  label: string;              // e.g. "Blocks #2, #4, #5" or "Speaker: Mara"
  enabled: boolean;           // User can mute/unmute without deleting
  pinned: boolean;            // Persists across turns vs single-turn
  autoSynced?: boolean;       // Managed by live UI selection sync
  tokenEstimate: number;
  payload: {
    blockIds?: string[];
    selection?: ScriptTextSelection;
    speakerIds?: string[];
    attachment?: CoWriterAttachment;
    researchRecordId?: string;
    noteText?: string;
    includeFullText?: boolean;
  };
  createdAt: number;
}
```

### C. Conversations & Rich Operation Cards (`AgentConversation`)

Stored per project in `project.agentConversations: AgentConversation[]` (with automatic migration from legacy `project.chatHistory`):

```ts
export interface AgentConversation {
  id: string;
  compartmentId: AgentCompartmentId;
  title: string;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
  activeSkillIds: AgentSkillId[];     // Enabled skill pills for this thread
  contextBlocks: ChatContextBlock[];  // Persistent/pinned thread context blocks
  autoSyncSelection: boolean;         // Controls whether UI selection auto-updates context
  messages: AgentTurnMessage[];
}

export interface AgentOperationCard {
  id: string;
  kind:
    | 'execution_plan'    // Multi-step Director plan with per-step status & Run/Approve
    | 'beat_candidates'   // Co-Writer beat proposals (Insert / Load as Full Episode)
    | 'doctor_options'    // Script Doctor polish variants (Apply to block / batch)
    | 'bilingual_diff'    // Bilingual / Dubrovnik before-after diff (Apply)
    | 'research_card'     // Persona Research quote + citations (Insert as Dialogue / Save)
    | 'speaker_dsp_card'  // Proposed Voice + DSP stack (Apply to Speaker / Preview)
    | 'cast_extraction';  // Extracted cast members (Add Selected to Cast)
  skillId: AgentSkillId;
  status: 'proposed' | 'applied' | 'dismissed';
  data: Record<string, unknown>;
}

export interface AgentTurnMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  invokedSkills?: AgentSkillId[];
  attachedContextBlocks?: ChatContextBlock[]; // Snapshot of context blocks used on this turn
  operationCards?: AgentOperationCard[];
  toolActions?: AgentToolAction[];
  undoGroupId?: string;
  sources?: GroundingSource[];
}
```

---

## 3. Unified Runtime, Skill Registry & Whole-Dataset Orchestration

### A. Skill Registry (`src/services/agent/skills/skillRegistry.ts`)
- Wraps and registers all existing specialized agents (`coWriterAgent`, `scriptDoctorAgent`, `bilingualAdapterAgent`, `personaResearchAgent`, `speakerDspArchitectAgent`, `castArchitectAgent`, `episodeArchitectAgent`, `dubrovnikAgentInstructions`) as modular `AgentSkillDefinition` modules.
- Exposes `getSkill(id)`, `getSkillsForCompartment(id)`, `resolveSlashCommand(input)`, and `buildSkillCatalogPrompt(language)` so **every agent is aware of all available skills** and can delegate or combine them.

### B. Unified Context Engine (`src/services/agent/agentContextBuilder.ts`)
- Add `buildAgentContextEnvelope({ project, conversation, liveSelection, extraContextBlocks })`:
  - Compiles all `enabled` `ChatContextBlock`s (multi-block selections, text spans, speakers, attachments, research notes, custom notes).
  - Always provides **whole-dataset awareness**: a compact Episode Index (all block numbers, types, speakers, first ~100 chars, total duration, cast roster, active dialect/register) + full verbatim text for all targeted/selected blocks (or the entire script when a `full_episode` context block is active or the script fits within token budget).
  - Computes per-block and total context token estimates for display in the Context Tray.

### C. Main Planning Agent (`src/services/agent/studioDirectorAgent.ts`)
- Supersedes the monolithic `studioChatAgent.ts` while keeping `runRoleMasterChatTurn` as a backward-compatible wrapper.
- **Studio Director (`studio_director`)**:
  - Receives the full `AgentContextEnvelope` + `SkillRegistry` catalog.
  - For single-step requests, directly emits studio tools or invokes the matching skill.
  - For multi-step / whole-episode requests (e.g., *"Audit blocks #1–#8 for pacing, inject Dubrovnik dialect for Foxy, and add a coastal wind SFX before block #3"*), produces a structured `execution_plan` card listing steps, target skills, and target blocks — executable step-by-step or via **Run All**.
- **Specialized Compartments (`cowriter`, `dialogue_doctor`, `bilingual_adapter`, `persona_research`, `cast_dsp_architect`)**:
  - Run through the same unified chat runtime, primed with their primary skill + peer skill awareness + whole-dataset tool access (e.g., Script Doctor can batch-polish 5 selected blocks or the entire episode; Co-Writer can rewrite/insert across any block range; Bilingual Adapter can translate a span, a multi-selection, or the whole script).

### D. Expanded Tool Executor & Atomic Undo (`src/services/agent/agentToolExecutor.ts`, `src/core/history/Command.ts`)
- Add `CompositeCommand` to `src/core/history/Command.ts` so multi-block edits (`batch_update_blocks`, multi-block delete/polish, `split_block`, multi-step Director plans) execute as **one atomic Undo/Redo entry**.
- Expand `AgentToolType` to support whole-dataset operations:
  - Existing: `update_block`, `replace_selected_text`, `insert_blocks`, `split_block`, `delete_block`, `move_block`, `batch_update_blocks`, `update_speaker`, `update_episode_metadata`
  - New: `batch_delete_blocks`, `create_speaker`, `update_speaker_dsp`, `load_full_episode`, `add_research_note`, `invoke_skill`
- Support `blockIds: string[]` in `batch_update_blocks` and multi-block targeting.

---

## 4. Store & Persistence Refactor (`src/store/`)

### A. New Slice: `src/store/slices/agentWorkspaceSlice.ts`
- **Conversation Management**:
  - `activeCompartmentId: AgentCompartmentId`
  - `activeConversationIdByCompartment: Record<AgentCompartmentId, string>`
  - `createConversation(compartmentId, title?)`
  - `selectConversation(compartmentId, conversationId)`
  - `renameConversation(id, title)`
  - `togglePinConversation(id)`
  - `deleteConversation(id)`
  - `clearConversation(id)`
- **Chat Context Block Management**:
  - `addContextBlock(conversationId, block)` / `addContextBlockToActiveChat(block)`
  - `updateContextBlock(conversationId, blockId, patch)` (toggle `enabled`, `pinned`, `includeFullText`)
  - `removeContextBlock(conversationId, blockId)`
  - `setAutoSyncSelection(conversationId, enabled)`
  - `stagePromptText(text, mode?: 'append' | 'replace')` (allows any UI button to inject text directly into the chat composer)
- **Skill & Message Controls**:
  - `toggleConversationSkill(conversationId, skillId)`
  - `addTurnMessage(conversationId, message)`
  - `updateOperationCardStatus(conversationId, messageId, cardId, status)`

### B. Multi-Item Selection in `src/store/slices/scriptAndCastSlice.ts`
- Add `selectedBlockIds: string[]` alongside `selectedBlockId: string | null` (which remains synced to the primary/anchor block for 100% backward compatibility with transport, hotkeys, and existing tests).
- Actions: `toggleBlockSelection(blockId)`, `selectBlockRange(targetBlockId)`, `selectAllBlocks()`, `clearBlockSelection()`, `setSelectedBlockIds(ids)`.

### C. Persistence Migration (`src/store/projectPersistence.ts`)
- In `hydrateProjectTimeline`, if `project.agentConversations` is missing or empty, create default conversations per compartment and migrate any legacy `project.chatHistory` messages into their respective compartment's default thread.

---

## 5. Deep UI-to-Agentic Connection & Modular `AgentDock` Redesign

### A. Multi-Item Selection & Direct Context Triggers in Main Studio UI
1. **`src/components/workbench/ScriptBlockCard.tsx`**:
   - Add a compact selection checkbox/indicator on the left edge of both collapsed and expanded cards.
   - Support `Ctrl/Cmd + Click` (toggle block in `selectedBlockIds`) and `Shift + Click` (range select from anchor `selectedBlockId` to clicked block).
   - Add a quick-action button (`+ Context`) on hover/selection to pin that block into the active chat's Context Tray.
2. **`src/components/layout/ScriptWorkbench.tsx`**:
   - When `selectedBlockIds.length >= 1`, display a sticky **Multi-Selection Agent Bar** above the script list:
     - Shows count (`N blocks selected`) + `Select All` / `Clear`
     - **`+ Add to Chat Context`**: pins a grouped `script_blocks` `ChatContextBlock` into the active conversation
     - **`Send to Prompt`**: stages a formatted reference (e.g., `Regarding blocks #2, #4, #5: `) in the chat composer and focuses it
     - **Quick Skill Menu**: `Polish with Doctor`, `Adapt Language / Dialect`, `Co-Write Bridge`, `Collapse / Expand`
3. **`src/components/workbench/UnifiedScriptEditor.tsx`**:
   - When text is highlighted inside a textarea, display a non-intrusive floating pill (`+ Pin Quote to Chat` / `Ask Agent`) so users can explicitly add a quote even when `Auto-Sync Selection` is OFF.
4. **`src/components/layout/CastSidebar.tsx`**:
   - Add a compact `+ Chat` context-pin icon button on each Speaker card to add that speaker's persona + voice/DSP profile into the active conversation's Context Tray.

### B. Decomposed, Chat-First `AgentDock` (`src/components/agent/`)
Break the current 1,632-line `src/components/layout/AgentDock.tsx` into focused, maintainable components:
- `src/components/layout/AgentDock.tsx` — Thin layout shell (header, model picker, grounding toggle, compartment switcher, active workspace).
- `src/components/agent/CompartmentSwitcher.tsx` — Switch between **Director (Planner)**, **Co-Writer**, **Doctor**, **Adapter**, **Research**, and **Cast/DSP** (preserving backward-compatible `data-testid`s where appropriate).
- `src/components/agent/ConversationListDrawer.tsx` — Per-compartment conversation collection bar + expandable drawer (list of threads, `+ New Chat`, rename, pin, delete, search).
- `src/components/agent/ContextTray.tsx` — Displays all active `ChatContextBlock` chips with token estimate badge, `Auto-Sync` toggle, `+ Add Context` picker (Full Episode, Selected Blocks, Pick Blocks, Pick Speakers, Research Notes, Attach Files, Custom Note), and per-chip enable/pin/inspect/insert-into-prompt/remove controls.
- `src/components/agent/ChatMessageFeed.tsx` — Renders the conversation stream, showing each turn's attached context pills, invoked skill badges, reply text, tool execution badges with atomic Undo, and rich **Operation Cards**:
  - `src/components/agent/cards/ExecutionPlanCard.tsx`
  - `src/components/agent/cards/CoWriterBeatsCard.tsx`
  - `src/components/agent/cards/ScriptDoctorCard.tsx`
  - `src/components/agent/cards/BilingualDiffCard.tsx`
  - `src/components/agent/cards/PersonaResearchCard.tsx`
  - `src/components/agent/cards/SpeakerDspCard.tsx`
- `src/components/agent/ChatComposer.tsx` — Multi-line auto-growing prompt input with:
  - Active **Skill Pills** (`Deep Research`, `Dubrovnik`, `Scene Beats` / `Full Story` / `Podcast`, `Search Grounding`)
  - **`/` Slash Command autocomplete** (`/plan`, `/cowrite`, `/doctor`, `/adapt`, `/dubrovnik`, `/research`, `/dsp`, `/cast`)
  - **`@` Context mention autocomplete** (`@episode`, `@selection`, `@#3`, `@Mara`)
  - Unified drag-and-drop & click file upload across all compartments (PDF, DOCX, images, TXT, MD, Fountain, JSON)
  - Send / Abort button + context-aware quick-action chips.

---

## 6. Phased Delivery & Verification Plan

| Phase | Scope | Verification |
|---|---|---|
| **Phase A: Foundation & Data Model** | `src/types/agent.ts`, `CompositeCommand`, `agentWorkspaceSlice`, multi-select in `scriptAndCastSlice`, `projectPersistence.ts` migration | Unit tests for conversation CRUD, context block toggling/pinning, multi-block selection, `CompositeCommand` atomic undo, and legacy `chatHistory` migration. |
| **Phase B: Skill Registry & Director Runtime** | `src/services/agent/skills/*`, upgraded `agentContextBuilder.ts`, `studioDirectorAgent.ts`, expanded `agentToolExecutor.ts` | Unit tests for skill registration, slash command routing, whole-dataset context envelopes, multi-block batch operations, Director multi-step plans, and offline fallbacks. |
| **Phase C: Chat-First `AgentDock` UI** | `src/components/agent/*` (CompartmentSwitcher, ConversationListDrawer, ContextTray, ChatMessageFeed, Operation Cards, ChatComposer) + refactored `AgentDock.tsx` | Component/integration tests verifying per-compartment conversation collections, context tray controls, file attachments across all agents, and interactive operation cards. |
| **Phase D: Deep Studio UI Integration** | Multi-select in `ScriptBlockCard` + `ScriptWorkbench` Selection Action Bar, `UnifiedScriptEditor` quote-to-context pill, `CastSidebar` speaker-to-context button, EN/HR i18n keys | End-to-end UI tests for multi-block selection → Add to Context / Send to Prompt → Director/Doctor batch execution → single-click Undo; plus `npm run typecheck`, `npm test`, and `npm run build`. |

---

## 7. Design Decisions to Confirm

1. **Default landing compartment in `AgentDock`:** **`Studio Director` (Main Planner)** as the default open compartment, with `Co-Writer`, `Doctor`, `Adapter`, `Research`, and `Cast/DSP` alongside it.
2. **Tool execution mode:** Mutating chat edits (editing/splitting/batch-polishing blocks) **auto-apply immediately with one-click atomic Undo**, while multi-step Director plans and multi-option proposals (3 Beats / 3 Doctor options) render as **interactive Apply/Run cards**.
