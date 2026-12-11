export {
  type GeminiErrorCode,
  type GeminiTokenUsage,
  type GeminiCallOptions,
  type GeminiCallResult,
  buildGeminiModelUrl,
  extractGroundingSourcesFromResponse,
  extractJsonFromGeminiText,
  callGeminiGenerateContent,
} from './geminiClient';

export {
  buildDubrovnikAgentInstructions,
  buildGeminiEndpoint,
  stripMarkdownJsonFence,
} from './agent/dubrovnikAgentInstructions';

export {
  buildPersonaResearchSystemPrompt,
  extractGroundingSources,
  buildFallbackPersonaResearch,
  runPersonaResearch,
} from './agent/personaResearchAgent';

export {
  type ParsedPodcastTranscriptResult,
  extractTextFromDocxArrayBuffer,
  parsePodcastTranscriptDocument,
  extractPodcastTranscriptCandidatesFromInputs,
} from './agent/podcastTranscriptParser';

export {
  buildFallbackSceneBeats,
  buildConversationalFlowDirectives,
  generateNextSceneBeats,
} from './agent/coWriterAgent';

export {
  DEFAULT_DOCTOR_DIRECTION,
  describeDoctorDirection,
  buildFallbackDoctorOptions,
  doctorDialogueBlock,
  doctorDialogueSequence,
} from './agent/scriptDoctorAgent';

export {
  buildBilingualAdapterPrompt,
  buildFallbackBilingualAdaptation,
  adaptBlockBilingually,
  adaptDialogueSequence,
} from './agent/bilingualAdapterAgent';

export {
  type SpeakerArchetypePresetId,
  buildSpeakerDspSystemPrompt,
  buildFallbackSpeakerDspDesign,
  designSpeakerProfileWithAi,
} from './agent/speakerDspArchitectAgent';

export {
  buildEpisodeArchitectSystemPrompt,
  buildFallbackEpisodeBlueprint,
  generateEpisodeBlueprintWithAi,
} from './agent/episodeArchitectAgent';

export {
  type ExtractedCastMember,
  type CastExtractionResult,
  buildCastExtractionSystemPrompt,
  buildFallbackCastExtraction,
  extractCastFromDocumentWithAi,
  castMemberToSpeaker,
} from './agent/castArchitectAgent';

export {
  type DetectedStoryTone,
  type StudioContextSnapshot,
  detectStoryTone,
  extractContextKeywords,
  buildCreativeDivergencePrompt,
  buildStudioContextSnapshot,
  formatRecentChatHistoryForPrompt,
  formatConversationHistoryForPrompt,
  resolvePromptReferences,
  buildAgentContextEnvelope,
  createBlocksContextBlock,
  createSceneContextBlock,
  createSelectionContextBlock,
  createSpeakerContextBlock,
  createFullEpisodeContextBlock,
  createAttachmentContextBlock,
  createResearchNoteContextBlock,
  createCustomNoteContextBlock,
} from './agent/agentContextBuilder';

export {
  computeToneSpectrum,
  extractSpeakerVoiceFingerprints,
  buildNarrativeTree,
  findSceneForBlock,
  findGroundedCallbacks,
  formatNarrativeTreeForPrompt,
} from './agent/narrativeTreeEngine';

export {
  type LinguisticValidationIssue,
  buildWorkingLanguageResonance,
  buildNarrativeExpressionDirectives,
  buildCastVoiceDnaBlock,
  buildUnifiedCraftKernel,
  validateCroatianGenderConcord,
  validateDubrovnikIntegrity,
} from './agent/languageCraftEngine';

export {
  createAgentRunBlackboard,
  refreshBlackboardNarrativeTree,
  recordBlackboardPhase,
  recordBlackboardDocumentMap,
  recordBlackboardFinding,
  mergeBlackboardGlossary,
  recordBlackboardResearch,
  formatBlackboardForPrompt,
} from './agent/agentBlackboard';

export {
  DEFAULT_MAX_BLOCKS_PER_CHUNK,
  DEFAULT_MAX_TARGET_TOKENS_PER_CHUNK,
  DEFAULT_MAX_DOC_CHARS_PER_CHUNK,
  type BlockExecutionChunk,
  type DocumentTextChunk,
  estimateRecommendedChunkCount,
  partitionBlocksIntoSceneChunks,
  partitionDocumentIntoChunks,
  createInitialCarryForwardState,
  formatCarryForwardStateForPrompt,
  updateCarryForwardFromOutputs,
  mergeTokenUsage,
} from './agent/contextChunker';

export {
  type ScriptSearchHit,
  searchScriptBlocks,
  inspectSpeakerLines,
  inspectAttachmentSection,
  getSceneByOneBasedIndex,
  gatherGroundedContext,
} from './agent/agentQueryTools';

export {
  type SplitAndFuseChunkResult,
  type SplitAndFusePipelineResult,
  runSplitAndFuseBlockPipeline,
} from './agent/agentPipeline';

export {
  type DocumentReconOptions,
  type DocumentExtractionOptions,
  type DocumentExtractionResult,
  buildLocalDocumentStructureMap,
  analyzeDocumentStructure,
  extractScriptFromDocument,
} from './agent/documentIntelligenceAgent';

export {
  type SfxDesignProposal,
  buildFallbackSfxDesign,
  designSfxCueWithAi,
} from './agent/sfxDirectorAgent';

export {
  buildDeterministicStoryAudit,
  runStoryAuditWithAi,
} from './agent/storyAuditAgent';

export {
  SKILL_REGISTRY,
  getSkillById,
  getSkillsForCompartment,
  resolveSlashCommand,
  executeSkillById,
  buildSkillCatalogPrompt,
} from './agent/skills/skillRegistry';

export {
  type UnifiedAgentTurnOptions,
  buildUnifiedSystemPrompt,
  executeDirectorPlanStep,
  runUnifiedAgentTurn,
} from './agent/studioDirectorAgent';

export {
  resolveSpeakerFromReference,
  resolveTargetBlock,
  executeStudioToolActions,
} from './agent/agentToolExecutor';

export {
  type RoleMasterChatResponse,
  type RoleMasterChatOptions,
  buildRoleMasterSystemPrompt,
  buildLocalRoleMasterChatTurn,
  runRoleMasterChatTurn,
} from './agent/studioChatAgent';


