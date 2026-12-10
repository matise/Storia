import {
  AgentChatMessage,
  AgentToolAction,
  AIAgentMode,
  AppSettings,
  AudioEffectConfig,
  BlockType,
  CoWriterBeatBlockDraft,
  CoWriterBeatCandidate,
  CroatianDialect,
  DubrovnikRegister,
  GeminiTextModelId,
  GeminiTtsModelId,
  PersonaResearchRecord,
  Project,
  ScriptBlock,
  ScriptTextSelection,
  Speaker,
  SupportedLanguage,
  TtsEngineProvider,
} from '../types/storia';
import {
  AgentCompartmentId,
  AgentConversation,
  AgentOperationCard,
  AgentSkillId,
  AgentTaskRun,
  AgentTurnMessage,
  ChatContextBlock,
} from '../types/agent';
import { HistoryManager } from '../core/history/Command';
import { ProjectStateAccessor } from '../core/history/commands/scriptCommands';

/**
 * Shared mutable runtime session tokens and AbortController registry for audio playback & synthesis.
 */
export const audioRuntimeControllers = {
  auditionSessionToken: 0,
  batchSynthesisAbortController: null as AbortController | null,
  activeBlockSynthesisAbortControllers: new Map<string, AbortController>(),
  speakerPreviewAbortController: null as AbortController | null,
};

/**
 * Transient high-frequency state (playhead, active BVH block, VU metering)
 * kept outside React render cascades for 60-144Hz zero-jitter updates.
 */
export interface TransientPlaybackState {
  playheadTimeSec: number;
  activeBlockId: string | null;
  activeBlockIndex: number;
  isPlaying: boolean;
  isLooping: boolean;
  frameloopMode: 'demand' | 'active';
}

export const transientPlaybackRef: { current: TransientPlaybackState } = {
  current: {
    playheadTimeSec: 0,
    activeBlockId: 'blk_1',
    activeBlockIndex: 0,
    isPlaying: false,
    isLooping: false,
    frameloopMode: 'demand',
  },
};

export interface ProjectPropertiesPatch {
  title?: string;
  description?: string;
  defaultLanguage?: SupportedLanguage;
  dialect?: CroatianDialect;
  dubrovnikRegister?: DubrovnikRegister;
  author?: string;
  genre?: string;
  targetWpm?: number;
  sampleRate?: 44100 | 48000;
  bitDepth?: 16 | 24 | 32;
  targetLufs?: number;
}

export interface StoriaStoreState {
  project: Project;
  projects: Project[];
  appSettings: AppSettings;
  selectedBlockId: string | null;
  selectedBlockIds: string[];
  selectedTextRange: ScriptTextSelection | null;
  activeCompartmentId: AgentCompartmentId;
  activeConversationIdByCompartment: Partial<Record<AgentCompartmentId, string>>;
  stagedPromptText: string;
  stagedPromptNonce: number;
  activeTasks: AgentTaskRun[];
  editingSpeakerId: string | null;
  editingSpeakerInitialTab?: 'voice' | 'dsp' | 'persona';
  isApiKeyModalOpen: boolean;
  isEpisodePropertiesModalOpen: boolean;
  isExportMasterModalOpen: boolean;
  isAuxBusModalOpen: boolean;
  isBackgroundServicesModalOpen: boolean;
  hasConfiguredApiKey: boolean;
  ttsProvider: TtsEngineProvider;
  useProceduralFallback: boolean;
  isBatchSynthesizing: boolean;
  previewingSpeakerId: string | null;
  playingBlockId: string | null;
  /** Episode-wide "Play All" transport state (mutually exclusive with single-block audition) */
  isMasterPlaying: boolean;
  setMasterPlaying: (playing: boolean) => void;
  isAutoAdvanceEnabled: boolean;
  toggleAutoAdvance: () => void;
  setAutoAdvance: (enabled: boolean) => void;
  ttsErrorMessage: string | null;
  undoCount: number;
  redoCount: number;
  historyManager: HistoryManager;

  // Background Services & Stable Audio 3 Telemetry & Lifecycle
  stableAudioStatus: import('../core/sfx/stableAudioClient').StableAudioStatus | null;
  stableAudioBridgeStatus: import('../core/sfx/stableAudioClient').ServiceBridgeStatus | null;
  stableAudioModels: import('../core/sfx/stableAudioClient').ModelStatusInfo[];
  isStableAudioDaemonOnline: boolean;
  isStartingOrStoppingDaemon: boolean;
  stableAudioError: string | null;

  // UI & Modal Actions
  setUiLanguage: (lang: SupportedLanguage) => void;
  setUiProfile: (profile: import('../core/layout/uiProfiles').UiProfileMode) => void;
  selectBlock: (blockId: string | null) => void;
  toggleBlockSelection: (blockId: string) => void;
  selectBlockRange: (targetBlockId: string) => void;
  selectAllBlocks: () => void;
  clearBlockSelection: () => void;
  setSelectedBlockIds: (blockIds: string[]) => void;
  setSelectedTextRange: (range: ScriptTextSelection | null) => void;
  addChatMessage: (message: AgentChatMessage) => void;
  clearChatHistory: (agentMode?: AIAgentMode) => void;
  executeAgentToolActions: (actions: AgentToolAction[]) => AgentToolAction[];

  // Unified Agent Workspace, Compartments, Conversations & Context Blocks
  setActiveCompartment: (compartmentId: AgentCompartmentId) => void;
  ensureCompartmentConversations: () => void;
  createConversation: (compartmentId: AgentCompartmentId, title?: string) => AgentConversation;
  selectConversation: (compartmentId: AgentCompartmentId, conversationId: string) => void;
  renameConversation: (conversationId: string, title: string) => void;
  togglePinConversation: (conversationId: string) => void;
  deleteConversation: (conversationId: string) => void;
  clearConversation: (conversationId: string) => void;
  updateConversationSettings: (
    conversationId: string,
    patch: Partial<
      Pick<
        AgentConversation,
        | 'autoSyncSelection'
        | 'coWriterWorkflowMode'
        | 'coWriterEnergy'
        | 'doctorDirection'
        | 'deepResearchEnabled'
        | 'targetAdaptationLang'
        | 'activeSkillIds'
      >
    >
  ) => void;
  startAgentTask: (task: Omit<AgentTaskRun, 'id' | 'startedAt' | 'status'>) => string;
  updateAgentTask: (taskId: string, patch: Partial<AgentTaskRun>) => void;
  finishAgentTask: (taskId: string, status: 'completed' | 'failed' | 'aborted') => void;
  toggleConversationSkill: (conversationId: string, skillId: AgentSkillId) => void;
  addContextBlock: (conversationId: string, block: ChatContextBlock) => void;
  addContextBlockToActiveChat: (block: ChatContextBlock) => void;
  updateContextBlock: (
    conversationId: string,
    blockId: string,
    patch: Partial<ChatContextBlock>
  ) => void;
  removeContextBlock: (conversationId: string, blockId: string) => void;
  pruneUnpinnedContextBlocks: (conversationId: string) => void;
  setAutoSyncSelection: (conversationId: string, enabled: boolean) => void;
  addTurnMessage: (conversationId: string, message: AgentTurnMessage) => void;
  updateOperationCardStatus: (
    conversationId: string,
    messageId: string,
    cardId: string,
    status: AgentOperationCard['status'],
    updatedData?: AgentOperationCard['data']
  ) => void;
  stagePromptText: (text: string, mode?: 'append' | 'replace') => void;
  clearStagedPrompt: () => void;
  openSpeakerModal: (
    speakerId: string | null,
    initialTab?: 'voice' | 'dsp' | 'persona'
  ) => void;
  setApiKeyModalOpen: (open: boolean) => void;
  setEpisodePropertiesModalOpen: (open: boolean) => void;
  setExportMasterModalOpen: (open: boolean) => void;
  setAuxBusModalOpen: (open: boolean) => void;
  setBackgroundServicesModalOpen: (open: boolean) => void;
  refreshStableAudioStatus: () => Promise<void>;
  startStableAudioDaemon: () => Promise<void>;
  stopStableAudioDaemon: () => Promise<void>;
  restartStableAudioDaemon: () => Promise<void>;
  hibernateStableAudioDaemon: () => Promise<void>;
  wakeStableAudioDaemon: () => Promise<void>;
  downloadStableAudioModel: (modelName: string) => Promise<void>;
  importProjectFromBundle: (bundle: Project) => void;
  setActiveTtsProvider: (provider: TtsEngineProvider) => void;
  setGeminiTextModel: (modelId: GeminiTextModelId) => void;
  setGeminiTtsModel: (modelId: GeminiTtsModelId) => void;
  setEnableSearchGrounding: (enabled: boolean) => void;
  addResearchRecord: (record: PersonaResearchRecord) => void;
  insertSceneBeatBlocks: (
    drafts: CoWriterBeatBlockDraft[],
    afterBlockId?: string
  ) => string[];
  loadCoWriterBeatAsEpisode: (beat: CoWriterBeatCandidate) => string[];
  saveApiConfiguration: (
    apiKey: string,
    browserFallbackOrProvider: boolean | TtsEngineProvider,
    textModel?: GeminiTextModelId,
    ttsModel?: GeminiTtsModelId
  ) => void;
  clearTtsError: () => void;
  updateProjectTitle: (title: string) => void;
  updateProjectProperties: (patch: ProjectPropertiesPatch) => void;

  // Multi-Project (Episode) Library Actions
  switchProject: (projectId: string) => void;
  createProject: (options?: {
    title?: string;
    description?: string;
    defaultLanguage?: SupportedLanguage;
    dialect?: CroatianDialect;
    dubrovnikRegister?: DubrovnikRegister;
    genre?: string;
    author?: string;
    targetWpm?: number;
    targetLufs?: number;
    speakers?: Speaker[];
    blocks?: ScriptBlock[];
  }) => Project;
  duplicateProject: (projectId?: string) => Project;
  deleteProject: (projectId: string) => void;
  deleteProjectsBulk: (projectIds: string[]) => void;
  clearEntireLibrary: () => void;
  importProjectsBundle: (projects: Project[], activateFirst?: boolean) => number;

  // Command-backed mutations
  addBlock: (type: BlockType, afterBlockId?: string, customData?: Partial<ScriptBlock>) => string;
  updateBlock: (blockId: string, patch: Partial<ScriptBlock>) => void;
  setAllBlocksCollapsed: (collapsed: boolean) => void;
  deleteBlock: (blockId: string) => void;
  reorderBlocks: (fromIndex: number, toIndex: number) => void;
  moveBlockRelative: (blockId: string, direction: 'up' | 'down') => void;
  assignSpeakerByHotkey: (blockId: string, speakerIndex: number) => void;

  addSpeaker: (speaker?: Partial<Speaker>) => Speaker;
  updateSpeaker: (speaker: Speaker) => void;
  removeSpeaker: (speakerId: string) => void;

  // Speaker DSP Quick Toggles & Voice Preview Tools
  toggleSpeakerEq: (speakerId: string) => void;
  toggleSpeakerDynamics: (speakerId: string) => void;
  toggleAuxBusModule: (busId: string, moduleId: string) => void;
  setAuxBusReturnGainDb: (busId: string, returnGainDb: number) => void;
  updateAuxBusModuleConfig: (busId: string, moduleId: string, config: AudioEffectConfig) => void;
  addAuxBusModule: (busId: string, module: AudioEffectConfig) => void;
  removeAuxBusModule: (busId: string, moduleId: string) => void;
  previewSpeakerVoice: (
    speakerId: string,
    customSampleText?: string,
    overrideSpeaker?: Speaker
  ) => Promise<void>;
  auditionBlock: (blockId: string, startOffsetSec?: number) => Promise<void>;
  stopAudioPreview: () => void;

  // Phase 2 & 3 TTS & SFX Synthesis, Regeneration, Waveform Rebuild & Deletion Tools
  synthesizeBlock: (
    blockId: string,
    options?: {
      forceRegenerate?: boolean;
      preserveError?: boolean;
      batchSignal?: AbortSignal;
    }
  ) => Promise<{ ok: boolean; fatal?: boolean; errorMessage?: string } | void>;
  importSfxAudioFile: (blockId: string, file: File) => Promise<void>;
  regenerateBlockAudio: (blockId: string) => Promise<void>;
  deleteBlockAudio: (blockId: string) => Promise<void>;
  rebuildBlockWaveform: (blockId: string) => Promise<void>;
  synthesizeAllBlocks: () => Promise<void>;
  regenerateAllBlocksAudio: () => Promise<void>;
  rebuildAllWaveforms: () => Promise<void>;
  regenerateSpeakerAudio: (speakerId: string) => Promise<void>;
  deleteSpeakerAudio: (speakerId: string) => Promise<void>;
  abortBatchSynthesis: () => void;
  abortBlockSynthesis: (blockId: string) => void;
  abortAllSynthesis: () => void;
  syncCacheStatuses: () => Promise<void>;
  purgeAudioCache: () => Promise<void>;

  // History actions
  undo: () => void;
  redo: () => void;
  resetToSampleProject: () => void;
  loadGeodesicFlameDemo: () => void;
}

export type StoreSet = (
  partial:
    | Partial<StoriaStoreState>
    | ((state: StoriaStoreState) => Partial<StoriaStoreState>),
  replace?: false
) => void;

export type StoreGet = () => StoriaStoreState;

export interface StoreSliceContext {
  set: StoreSet;
  get: StoreGet;
  accessor: ProjectStateAccessor;
  singletonHistory: HistoryManager;
}

