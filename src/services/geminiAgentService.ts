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
  createSelectionContextBlock,
  createSpeakerContextBlock,
  createFullEpisodeContextBlock,
  createAttachmentContextBlock,
  createResearchNoteContextBlock,
  createCustomNoteContextBlock,
} from './agent/agentContextBuilder';

export {
  SKILL_REGISTRY,
  getSkillById,
  getSkillsForCompartment,
  resolveSlashCommand,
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


