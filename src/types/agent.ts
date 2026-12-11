import type {
  AgentToolAction,
  AgentToolType,
  AIAgentMode,
  BilingualAdaptationResult,
  CoWriterAttachment,
  CoWriterBeatCandidate,
  CoWriterWorkflowMode,
  CroatianDialect,
  DubrovnikRegister,
  GroundingSource,
  PersonaResearchRecord,
  Project,
  ScriptBlock,
  ScriptDoctorOption,
  ScriptTextSelection,
  Speaker,
  SpeakerAiDesignResult,
  SupportedLanguage,
} from './storia';

/**
 * Compartments in the unified chat-first AgentDock.
 * `studio_director` is the main system-level planning agent that orchestrates all skills.
 */
export type AgentCompartmentId =
  | 'studio_director'
  | 'cowriter'
  | 'dialogue_doctor'
  | 'bilingual_adapter'
  | 'persona_research'
  | 'cast_dsp_architect';

export const AGENT_COMPARTMENT_ORDER: readonly AgentCompartmentId[] = [
  'studio_director',
  'cowriter',
  'dialogue_doctor',
  'bilingual_adapter',
  'persona_research',
  'cast_dsp_architect',
];

/**
 * Granular modular skills registered in the SkillRegistry and callable by
 * both the Studio Director Planner and specialized agent compartments.
 */
export type AgentSkillId =
  | 'scene_cowriter'
  | 'complete_story'
  | 'podcast_architect'
  | 'script_doctor'
  | 'bilingual_adapter'
  | 'dubrovnik_dialect'
  | 'persona_research'
  | 'cast_extractor'
  | 'speaker_dsp_designer'
  | 'episode_blueprint'
  | 'sfx_director'
  | 'document_ingestor'
  | 'story_auditor';

export type AgentSkillScope =
  | 'selection'
  | 'multi_block'
  | 'speaker'
  | 'full_episode'
  | 'attachments';

/**
 * Modular Chat Context Block attached to a conversation (pinned) or a single prompt turn.
 */
export type ChatContextBlockType =
  | 'script_blocks'
  | 'text_selection'
  | 'speaker_profile'
  | 'full_episode'
  | 'attachment'
  | 'research_note'
  | 'custom_note';

export interface ChatContextBlockPayload {
  blockIds?: string[];
  selection?: ScriptTextSelection;
  speakerIds?: string[];
  attachment?: CoWriterAttachment;
  researchRecordId?: string;
  noteText?: string;
  includeFullText?: boolean;
}

export interface ChatContextBlock {
  id: string;
  type: ChatContextBlockType;
  label: string;
  enabled: boolean;
  pinned: boolean;
  autoSynced?: boolean;
  tokenEstimate: number;
  payload: ChatContextBlockPayload;
  createdAt: number;
}

/**
 * Multi-step plan produced by the Studio Director (Planner) Agent.
 */
export interface DirectorPlanStep {
  id: string;
  title: string;
  skillId: AgentSkillId;
  instruction: string;
  targetBlockIds?: string[];
  targetSpeakerIds?: string[];
  status: 'pending' | 'running' | 'done' | 'failed' | 'skipped';
  resultSummary?: string;
}

export interface ExecutionPlanCardData {
  goal: string;
  rationale: string;
  steps: DirectorPlanStep[];
}

export interface CastExtractionCardMember {
  name: string;
  gender: Speaker['gender'];
  age: string;
  archetype?: string;
  roleSummary?: string;
  personaPrompt: string;
  actingNotes: string;
  baseVoice?: string;
  stylePrompt?: string;
  speakingRate?: number;
  pitchAdjustment?: number;
  lowShelfGainDb?: number;
  midPeakGainDb?: number;
  highShelfGainDb?: number;
  sampleDialogue?: string;
  acousticRationale?: string;
  matchedExistingSpeakerId?: string;
  reconciliationAction?: 'create' | 'enrich_existing';
}

export interface CastExtractionCardData {
  summary: string;
  members: CastExtractionCardMember[];
}

export type DoctorTonePreset =
  | 'preserve'
  | 'tense_urgent'
  | 'intimate_whisper'
  | 'sardonic_ironic'
  | 'warm_empathetic'
  | 'confrontational'
  | 'playful_witty'
  | 'melancholic';

export type DoctorDynamicPreset =
  | 'tighten_punch'
  | 'escalate_tension'
  | 'soften_deescalate'
  | 'crosstalk_interruptions'
  | 'deepen_subtext'
  | 'smooth_handoff';

export type DoctorIntensity = 'subtle' | 'balanced' | 'bold';

export interface DoctorDirectionConfig {
  tone: DoctorTonePreset;
  dynamic: DoctorDynamicPreset;
  intensity: DoctorIntensity;
}

export type CoWriterEnergyPreset =
  | 'natural_flow'
  | 'building_tension'
  | 'intimate_confessional'
  | 'rapid_banter'
  | 'eerie_stillness'
  | 'explosive_clash';

export interface SequenceDoctorBlockDiff {
  blockId: string;
  blockOrder: number;
  speakerName: string;
  beforeText: string;
  afterText: string;
  beforeDirectorNotes?: string;
  afterDirectorNotes?: string;
  beforePauseMs?: number;
  afterPauseMs?: number;
  rationale: string;
}

export interface SequenceDoctorResult {
  arcSummary: string;
  emotionalTrajectory: string;
  direction: DoctorDirectionConfig;
  diffs: SequenceDoctorBlockDiff[];
  chunksProcessed?: number;
  executionSource?: 'gemini_live' | 'local_fallback' | 'hybrid';
  modelUsed?: string;
  fallbackReason?: string;
  tokenUsage?: {
    promptTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
}

export interface BilingualSequenceBlockDiff {
  blockId: string;
  blockOrder: number;
  speakerName: string;
  beforeText: string;
  afterText: string;
  beforeDirectorNotes?: string;
  afterDirectorNotes?: string;
  genderAgreementApplied: string;
  culturalNotes?: string;
}

export interface BilingualSequenceResult {
  sourceLang: SupportedLanguage;
  targetLang: SupportedLanguage;
  dialectApplied?: CroatianDialect;
  dubrovnikRegister?: DubrovnikRegister;
  summary: string;
  glossaryTerms: Record<string, string>;
  diffs: BilingualSequenceBlockDiff[];
  chunksProcessed?: number;
  executionSource?: 'gemini_live' | 'local_fallback' | 'hybrid';
  modelUsed?: string;
  fallbackReason?: string;
  tokenUsage?: {
    promptTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
}

/**
 * Storytelling Tree & Narrative Graph Schemas
 */
export type NarrativeToneDimension =
  | 'comedy_satire'
  | 'scifi_tech'
  | 'podcast_talk'
  | 'coastal_mediterranean'
  | 'historical_period'
  | 'fantasy_myth'
  | 'intimate_drama'
  | 'thriller_mystery'
  | 'contemporary_drama';

export interface ToneSpectrum {
  primary: NarrativeToneDimension;
  secondary?: NarrativeToneDimension;
  weights: Partial<Record<NarrativeToneDimension, number>>;
}

export interface NarrativeBeatCluster {
  id: string;
  sceneId: string;
  kind: 'exchange' | 'monologue' | 'narration_bridge' | 'acoustic_transition';
  blockIds: string[];
  startOrder: number;
  endOrder: number;
  speakerIds: string[];
  energySummary: string;
}

export interface NarrativeSceneNode {
  id: string;
  index: number;
  title: string;
  blockIds: string[];
  startOrder: number;
  endOrder: number;
  participatingSpeakerIds: string[];
  dominantSpeakerId?: string;
  acousticSetting: string;
  emotionalArc: string;
  estimatedDurationSec: number;
  compactDigest: string;
  beats: NarrativeBeatCluster[];
}

export interface SpeakerVoiceFingerprint {
  speakerId: string;
  speakerName: string;
  gender: Speaker['gender'];
  age: string;
  lineCount: number;
  avgWordsPerTurn: number;
  sampleSignatureLines: string[];
  recurringVocab: string[];
  dominantDirectorCues: string[];
  primaryInterlocutors: string[];
  baseVoice: string;
  eqTilt: 'warm' | 'bright' | 'mid_forward' | 'balanced';
  hasReverb: boolean;
}

export interface NarrativeContinuityHotspot {
  kind:
    | 'long_monologue'
    | 'missing_director_notes'
    | 'flat_pacing'
    | 'duplicate_base_voice'
    | 'gender_concord_suspect'
    | 'dubrovnik_dialect_slip';
  severity: 'info' | 'warning';
  blockIds: string[];
  speakerIds?: string[];
  message: string;
}

export interface NarrativeTree {
  contentHash: string;
  episodeTitle: string;
  episodeSynopsis: string;
  genre: string;
  language: SupportedLanguage;
  dialect: CroatianDialect;
  dubrovnikRegister: DubrovnikRegister;
  toneSpectrum: ToneSpectrum;
  totalBlocks: number;
  totalEstimatedDurationSec: number;
  avgPauseMs: number;
  scenes: NarrativeSceneNode[];
  speakerFingerprints: SpeakerVoiceFingerprint[];
  keyEntities: string[];
  linkedResearchByScene: Record<string, string[]>;
  hotspots: NarrativeContinuityHotspot[];
}

/**
 * Two-Pass Document Intelligence Schemas
 */
export type DetectedDocumentKind =
  | 'podcast_transcript'
  | 'screenplay_fountain'
  | 'stage_play'
  | 'audio_drama_script'
  | 'prose_narrative'
  | 'character_bible'
  | 'interview_notes'
  | 'mixed_document';

export interface DocumentDiscoveredSpeaker {
  canonicalName: string;
  aliases: string[];
  inferredGender: Speaker['gender'];
  inferredAge: string;
  roleSummary: string;
  personaHints: string;
  speakingStyle: string;
  estimatedTurns: number;
  matchedExistingSpeakerId?: string;
  matchedExistingSpeakerName?: string;
}

export interface DocumentSectionSpan {
  index: number;
  title: string;
  timestamp?: string;
  startChar: number;
  endChar: number;
  summary?: string;
}

export interface DocumentStructureMap {
  documentName: string;
  documentKind: DetectedDocumentKind;
  detectedLanguage: SupportedLanguage;
  detectedDialect: CroatianDialect;
  detectedRegister?: DubrovnikRegister;
  inferredTitle: string;
  inferredSynopsis: string;
  inferredGenre: string;
  scriptStartChar: number;
  scriptEndChar: number;
  hasNonScriptPreamble: boolean;
  formulationPattern: string;
  discoveredSpeakers: DocumentDiscoveredSpeaker[];
  sections: DocumentSectionSpan[];
  totalChars: number;
  confidence: number;
  executionSource: 'gemini_live' | 'local_fallback';
}

export interface DocumentAnalysisCardData {
  structureMap: DocumentStructureMap;
  extractedCandidate?: CoWriterBeatCandidate;
  producedCandidate?: CoWriterBeatCandidate;
  extractedCast?: CastExtractionCardMember[];
  chunksProcessed?: number;
}

/**
 * Story Continuity & Craft Audit Schemas
 */
export interface StoryAuditFinding {
  id: string;
  category:
    | 'pacing'
    | 'voice_consistency'
    | 'gender_concord'
    | 'dialect_integrity'
    | 'continuity'
    | 'acoustic_staging';
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  blockIds: string[];
  speakerIds?: string[];
  suggestedFixPrompt?: string;
}

export interface StoryAuditResult {
  summary: string;
  overallHealthScore: number;
  sceneCount: number;
  findings: StoryAuditFinding[];
  executionSource: 'gemini_live' | 'local_fallback' | 'hybrid';
  modelUsed?: string;
  fallbackReason?: string;
}

/**
 * Cognitive Agent Pipeline Progress, Trace & Blackboard
 */
export type AgentPipelinePhase =
  | 'preparing'
  | 'grounding'
  | 'chunking'
  | 'executing'
  | 'fusing'
  | 'verifying'
  | 'completed';

export interface AgentPipelineProgress {
  phase: AgentPipelinePhase;
  label: string;
  detail?: string;
  chunkIndex?: number;
  totalChunks?: number;
  stepIndex?: number;
  totalSteps?: number;
}

export interface AgentPipelineTrace {
  phasesExecuted: AgentPipelinePhase[];
  groundedCallbackBlockOrders: number[];
  documentsAnalyzed: string[];
  chunksProcessed: number;
  verificationNotes: string[];
  durationMs: number;
}

export interface ChunkCarryForwardState {
  emotionalTemperature: string;
  lastSpeakerName?: string;
  lastLineClosing?: string;
  glossary: Record<string, string>;
  continuityDecisions: string[];
}

export interface AgentRunBlackboard {
  runId: string;
  narrativeTree: NarrativeTree;
  documentMaps: Record<string, DocumentStructureMap>;
  findings: string[];
  glossary: Record<string, string>;
  modifiedBlockIds: string[];
  createdSpeakerIds: string[];
  researchRecords: PersonaResearchRecord[];
  trace: AgentPipelineTrace;
}

export interface AgentTaskRun {
  id: string;
  conversationId: string;
  compartmentId: AgentCompartmentId;
  skillId?: AgentSkillId;
  label: string;
  targetSummary: string;
  phase?: AgentPipelinePhase;
  phaseDetail?: string;
  chunkIndex?: number;
  totalChunks?: number;
  status: 'running' | 'completed' | 'failed' | 'aborted';
  startedAt: number;
  completedAt?: number;
  stepIndex?: number;
  totalSteps?: number;
}

export type AgentOperationCardKind =
  | 'execution_plan'
  | 'beat_candidates'
  | 'doctor_options'
  | 'doctor_sequence_diff'
  | 'bilingual_diff'
  | 'bilingual_sequence_diff'
  | 'research_card'
  | 'speaker_dsp_card'
  | 'cast_extraction'
  | 'document_analysis'
  | 'continuity_audit';

export interface AgentOperationCard {
  id: string;
  kind: AgentOperationCardKind;
  skillId: AgentSkillId;
  title?: string;
  status: 'proposed' | 'applied' | 'dismissed';
  targetBlockId?: string;
  targetSpeakerId?: string;
  data: {
    plan?: ExecutionPlanCardData;
    beats?: CoWriterBeatCandidate[];
    doctorOptions?: ScriptDoctorOption[];
    sequenceDiff?: SequenceDoctorResult;
    bilingualResult?: BilingualAdaptationResult;
    bilingualSequenceDiff?: BilingualSequenceResult;
    researchRecord?: PersonaResearchRecord;
    speakerDspDesign?: SpeakerAiDesignResult;
    castExtraction?: CastExtractionCardData;
    documentAnalysis?: DocumentAnalysisCardData;
    continuityAudit?: StoryAuditResult;
  };
}

export interface AgentTurnMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  compartmentId: AgentCompartmentId;
  content: string;
  timestamp: number;
  invokedSkills?: AgentSkillId[];
  attachedContextBlocks?: ChatContextBlock[];
  operationCards?: AgentOperationCard[];
  toolActions?: AgentToolAction[];
  undoGroupId?: string;
  sources?: GroundingSource[];
  suggestedFollowUps?: string[];
  executionSource?: 'gemini_live' | 'local_fallback' | 'hybrid';
  modelUsed?: string;
  fallbackReason?: string;
  pipelineTrace?: AgentPipelineTrace;
  tokenUsage?: {
    promptTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
}

export interface AgentConversation {
  id: string;
  compartmentId: AgentCompartmentId;
  title: string;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
  activeSkillIds: AgentSkillId[];
  contextBlocks: ChatContextBlock[];
  autoSyncSelection: boolean;
  coWriterWorkflowMode?: CoWriterWorkflowMode;
  coWriterEnergy?: CoWriterEnergyPreset;
  doctorDirection?: DoctorDirectionConfig;
  deepResearchEnabled?: boolean;
  targetAdaptationLang?: SupportedLanguage;
  messages: AgentTurnMessage[];
}

/**
 * Unified context envelope passed to the Studio Director and every Skill.
 */
export interface AgentContextEnvelope {
  project: Project;
  compartmentId: AgentCompartmentId;
  conversation: AgentConversation;
  language: SupportedLanguage;
  dialect: CroatianDialect;
  dubrovnikRegister: DubrovnikRegister;
  activeBlock?: ScriptBlock;
  activeBlockIndex: number;
  selectedBlocks: ScriptBlock[];
  beforeNeighbors: ScriptBlock[];
  afterNeighbors: ScriptBlock[];
  resolvedReferenceLabels: string[];
  selectedTextRange: ScriptTextSelection | null;
  focusedSpeakers: Speaker[];
  attachments: CoWriterAttachment[];
  researchNotes: PersonaResearchRecord[];
  customNotes: string[];
  includeFullEpisode: boolean;
  enabledContextBlocks: ChatContextBlock[];
  totalContextTokens: number;
  episodeIndexSummary: string;
  formattedContextPrompt: string;
  narrativeTree?: NarrativeTree;
  groundedCallbacks?: ScriptBlock[];
  recommendedChunks?: number;
}

export interface SkillRuntimeOptions {
  apiKey?: string | null;
  modelId?: import('./storia').GeminiTextModelId;
  enableSearchGrounding?: boolean;
  temperature?: number;
  fetchImpl?: typeof fetch;
  abortSignal?: AbortSignal;
  blackboard?: AgentRunBlackboard;
  onProgress?: (progress: AgentPipelineProgress) => void;
}

export interface SkillExecutionResult {
  reply: string;
  invokedSkills: AgentSkillId[];
  toolActions: AgentToolAction[];
  operationCards: AgentOperationCard[];
  suggestedFollowUps: string[];
  sources?: GroundingSource[];
  executionSource?: 'gemini_live' | 'local_fallback' | 'hybrid';
  modelUsed?: string;
  fallbackReason?: string;
  pipelineTrace?: AgentPipelineTrace;
  tokenUsage?: {
    promptTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
  };
}

export interface AgentSkillCapabilities {
  supportsChunking?: boolean;
  usesDocumentIntelligence?: boolean;
  readsStoryTree?: boolean;
  mutatesScript?: boolean;
  readOnly?: boolean;
}

export interface AgentSkillDefinition {
  id: AgentSkillId;
  compartment: AgentCompartmentId;
  slashCommand: string;
  labelEn: string;
  labelHr: string;
  descriptionEn: string;
  descriptionHr: string;
  supportedScopes: AgentSkillScope[];
  allowedTools: AgentToolType[];
  capabilities?: AgentSkillCapabilities;
  buildPromptFragment: (ctx: AgentContextEnvelope) => string;
  buildQuickChips: (ctx: AgentContextEnvelope) => string[];
  /** Unified skill execution entry point (live Gemini + Split-and-Fuse + verified local fallback). */
  execute?: (
    ctx: AgentContextEnvelope,
    instruction: string,
    runtime?: SkillRuntimeOptions
  ) => Promise<SkillExecutionResult>;
  /** Backward-compatible alias that routes to `execute`. */
  runLocalFallback: (
    ctx: AgentContextEnvelope,
    instruction: string,
    runtime?: SkillRuntimeOptions
  ) => Promise<SkillExecutionResult>;
}

/**
 * Helper to map legacy AIAgentMode <-> AgentCompartmentId cleanly.
 */
export function legacyModeToCompartment(mode: AIAgentMode): AgentCompartmentId {
  return mode;
}

export function compartmentToLegacyMode(
  compartment: AgentCompartmentId
): AIAgentMode {
  if (
    compartment === 'persona_research' ||
    compartment === 'cowriter' ||
    compartment === 'dialogue_doctor' ||
    compartment === 'bilingual_adapter'
  ) {
    return compartment;
  }
  return 'cowriter';
}

export function getDefaultSkillsForCompartment(
  compartment: AgentCompartmentId
): AgentSkillId[] {
  switch (compartment) {
    case 'studio_director':
      return [
        'scene_cowriter',
        'script_doctor',
        'bilingual_adapter',
        'persona_research',
        'speaker_dsp_designer',
        'document_ingestor',
        'story_auditor',
      ];
    case 'cowriter':
      return [
        'scene_cowriter',
        'complete_story',
        'podcast_architect',
        'document_ingestor',
        'sfx_director',
      ];
    case 'dialogue_doctor':
      return ['script_doctor', 'story_auditor'];
    case 'bilingual_adapter':
      return ['bilingual_adapter', 'dubrovnik_dialect'];
    case 'persona_research':
      return ['persona_research'];
    case 'cast_dsp_architect':
      return ['cast_extractor', 'speaker_dsp_designer', 'episode_blueprint'];
  }
}

export function estimateContextTokens(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;
  return Math.max(1, Math.ceil(cleaned.length / 4));
}

export function createDefaultConversation(
  compartmentId: AgentCompartmentId,
  language: SupportedLanguage = 'en',
  customTitle?: string
): AgentConversation {
  const now = Date.now();
  const defaultTitles: Record<AgentCompartmentId, { en: string; hr: string }> = {
    studio_director: { en: 'Studio Director Session', hr: 'Sesija Redatelja Studija' },
    cowriter: { en: 'Co-Writer Room', hr: 'Soba Ko-Scenarista' },
    dialogue_doctor: { en: 'Script Doctor Clinic', hr: 'Klinika Dijaloškog Doktora' },
    bilingual_adapter: { en: 'Bilingual & Dialect Lab', hr: 'Jezični i Dijalektalni Lab' },
    persona_research: { en: 'Persona Research Desk', hr: 'Istraživanje Likova' },
    cast_dsp_architect: { en: 'Cast & DSP Studio', hr: 'Glumačka Postava i DSP' },
  };
  const title =
    customTitle?.trim() ||
    defaultTitles[compartmentId][language === 'hr' ? 'hr' : 'en'];

  return {
    id: `conv_${compartmentId}_${now}_${Math.random().toString(36).slice(2, 6)}`,
    compartmentId,
    title,
    pinned: false,
    createdAt: now,
    updatedAt: now,
    activeSkillIds: getDefaultSkillsForCompartment(compartmentId),
    contextBlocks: [],
    autoSyncSelection: true,
    coWriterWorkflowMode: 'scene_beats',
    deepResearchEnabled: false,
    targetAdaptationLang: language === 'hr' ? 'en' : 'hr',
    messages: [],
  };
}
