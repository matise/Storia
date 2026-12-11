import React from 'react';
import {
  Compass,
  Cpu,
  Globe,
  Languages,
  Loader2,
  Search,
  Sparkles,
  Square,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  AgentCompartmentId,
  AgentOperationCard,
  AgentPipelineProgress,
  AgentRunBlackboard,
  AgentTurnMessage,
  BilingualSequenceResult,
  CoWriterEnergyPreset,
  DirectorPlanStep,
  DoctorDirectionConfig,
  DoctorDynamicPreset,
  DoctorIntensity,
  DoctorTonePreset,
  DocumentAnalysisCardData,
  SequenceDoctorResult,
} from '../../types/agent';
import {
  BilingualAdaptationResult,
  CoWriterAttachment,
  CoWriterWorkflowMode,
  GEMINI_TEXT_MODELS,
  GeminiTextModelId,
  PersonaResearchRecord,
  ScriptDoctorOption,
  SpeakerAiDesignResult,
  StoryDirectionSuggestion,
  SupportedLanguage,
} from '../../types/storia';
import { useStoriaStore } from '../../store/useStoriaStore';
import { useTranslation } from '../../i18n/useTranslation';
import { getApiKey } from '../../core/storage/keyVault';
import { createLogger } from '../../core/logging';

const log = createLogger('ui:agent');
import {
  adaptBlockBilingually,
  adaptDialogueSequence,
  buildAgentContextEnvelope,
  buildStudioContextSnapshot,
  createAgentRunBlackboard,
  createAttachmentContextBlock,
  createResearchNoteContextBlock,
  DEFAULT_DOCTOR_DIRECTION,
  doctorDialogueBlock,
  doctorDialogueSequence,
  executeDirectorPlanStep,
  extractTextFromDocxArrayBuffer,
  generateNextSceneBeats,
  getSkillsForCompartment,
  runPersonaResearch,
  runUnifiedAgentTurn,
} from '../../services/geminiAgentService';
import { CompartmentSwitcher } from '../agent/CompartmentSwitcher';
import { ConversationListDrawer } from '../agent/ConversationListDrawer';
import { ContextTray } from '../agent/ContextTray';
import { ChatMessageFeed } from '../agent/ChatMessageFeed';
import { ChatComposer } from '../agent/ChatComposer';

export interface AgentDockProps {
  width?: number | string;
}

export const AgentDock: React.FC<AgentDockProps> = ({ width = 360 }) => {
  const { t, uiLanguage } = useTranslation();
  const project = useStoriaStore((s) => s.project);
  const selectedBlockId = useStoriaStore((s) => s.selectedBlockId);
  const selectedBlockIds = useStoriaStore((s) => s.selectedBlockIds);
  const selectedTextRange = useStoriaStore((s) => s.selectedTextRange);
  const setSelectedTextRange = useStoriaStore((s) => s.setSelectedTextRange);
  const activeCompartmentId = useStoriaStore((s) => s.activeCompartmentId);
  const activeConversationIdByCompartment = useStoriaStore(
    (s) => s.activeConversationIdByCompartment
  );
  const setActiveCompartment = useStoriaStore((s) => s.setActiveCompartment);
  const ensureCompartmentConversations = useStoriaStore(
    (s) => s.ensureCompartmentConversations
  );
  const createConversation = useStoriaStore((s) => s.createConversation);
  const selectConversation = useStoriaStore((s) => s.selectConversation);
  const renameConversation = useStoriaStore((s) => s.renameConversation);
  const togglePinConversation = useStoriaStore((s) => s.togglePinConversation);
  const deleteConversation = useStoriaStore((s) => s.deleteConversation);
  const clearConversation = useStoriaStore((s) => s.clearConversation);
  const updateConversationSettings = useStoriaStore(
    (s) => s.updateConversationSettings
  );
  const toggleConversationSkill = useStoriaStore((s) => s.toggleConversationSkill);
  const addContextBlock = useStoriaStore((s) => s.addContextBlock);
  const updateContextBlock = useStoriaStore((s) => s.updateContextBlock);
  const removeContextBlock = useStoriaStore((s) => s.removeContextBlock);
  const pruneUnpinnedContextBlocks = useStoriaStore(
    (s) => s.pruneUnpinnedContextBlocks
  );
  const setAutoSyncSelection = useStoriaStore((s) => s.setAutoSyncSelection);
  const addTurnMessage = useStoriaStore((s) => s.addTurnMessage);
  const updateOperationCardStatus = useStoriaStore(
    (s) => s.updateOperationCardStatus
  );
  const stagedPromptText = useStoriaStore((s) => s.stagedPromptText);
  const stagedPromptNonce = useStoriaStore((s) => s.stagedPromptNonce);
  const stagePromptText = useStoriaStore((s) => s.stagePromptText);
  const clearStagedPrompt = useStoriaStore((s) => s.clearStagedPrompt);
  const activeTasks = useStoriaStore((s) => s.activeTasks);
  const startAgentTask = useStoriaStore((s) => s.startAgentTask);
  const updateAgentTask = useStoriaStore((s) => s.updateAgentTask);
  const finishAgentTask = useStoriaStore((s) => s.finishAgentTask);
  const selectBlock = useStoriaStore((s) => s.selectBlock);

  const addBlock = useStoriaStore((s) => s.addBlock);
  const updateBlock = useStoriaStore((s) => s.updateBlock);
  const updateSpeaker = useStoriaStore((s) => s.updateSpeaker);
  const setGeminiTextModel = useStoriaStore((s) => s.setGeminiTextModel);
  const setEnableSearchGrounding = useStoriaStore((s) => s.setEnableSearchGrounding);
  const addResearchRecord = useStoriaStore((s) => s.addResearchRecord);
  const insertSceneBeatBlocks = useStoriaStore((s) => s.insertSceneBeatBlocks);
  const loadCoWriterBeatAsEpisode = useStoriaStore((s) => s.loadCoWriterBeatAsEpisode);
  const executeAgentToolActions = useStoriaStore((s) => s.executeAgentToolActions);
  const undo = useStoriaStore((s) => s.undo);

  // Ensure every compartment always has at least one conversation
  React.useEffect(() => {
    ensureCompartmentConversations();
  }, [ensureCompartmentConversations, project.id]);

  const allConversations = project.agentConversations ?? [];
  const compartmentConversations = React.useMemo(
    () => allConversations.filter((c) => c.compartmentId === activeCompartmentId),
    [allConversations, activeCompartmentId]
  );

  const activeConversation = React.useMemo(() => {
    const mappedId = activeConversationIdByCompartment[activeCompartmentId];
    return (
      compartmentConversations.find((c) => c.id === mappedId) ??
      compartmentConversations[0]
    );
  }, [compartmentConversations, activeConversationIdByCompartment, activeCompartmentId]);

  const conversationCounts = React.useMemo(() => {
    const counts: Partial<Record<AgentCompartmentId, number>> = {};
    for (const c of allConversations) {
      counts[c.compartmentId] = (counts[c.compartmentId] ?? 0) + 1;
    }
    return counts;
  }, [allConversations]);

  const [chatInput, setChatInput] = React.useState('');
  const [isRunning, setIsRunning] = React.useState(false);
  const [suggestedFollowUps, setSuggestedFollowUps] = React.useState<string[]>([]);
  const [selectedSpeakerId, setSelectedSpeakerId] = React.useState<string>(
    project.speakers[0]?.id ?? ''
  );
  const [quickDirectionHint, setQuickDirectionHint] = React.useState('');
  const [quickResearchQuery, setQuickResearchQuery] = React.useState(
    project.researchNotebook?.[0]?.query ??
    'Kakve je pištolje koristila zagrebačka policija 1938. godine?'
  );

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const composerInputRef = React.useRef<HTMLTextAreaElement | null>(null);
  const abortControllerRef = React.useRef<AbortController | null>(null);

  // Sync externally staged prompt text from ScriptWorkbench / CastSidebar / ContextTray
  React.useEffect(() => {
    if (stagedPromptNonce > 0 && stagedPromptText) {
      setChatInput(stagedPromptText);
      clearStagedPrompt();
      setTimeout(() => composerInputRef.current?.focus(), 20);
    }
  }, [stagedPromptNonce, stagedPromptText, clearStagedPrompt]);

  React.useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  const handleAbort = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setIsRunning(false);
  };

  const activeBlock =
    project.blocks.find((b) => b.id === selectedBlockId) ?? project.blocks[0];
  const activeBlockSpeaker = project.speakers.find(
    (s) => s.id === activeBlock?.speakerId
  );

  const studioSnapshot = React.useMemo(
    () =>
      buildStudioContextSnapshot({
        project,
        selectedBlockId,
        selectedTextRange,
      }),
    [project, selectedBlockId, selectedTextRange]
  );

  const contextEnvelope = React.useMemo(() => {
    if (!activeConversation) return null;
    return buildAgentContextEnvelope({
      project,
      compartmentId: activeCompartmentId,
      conversation: activeConversation,
      selectedBlockId,
      selectedBlockIds,
      selectedTextRange,
    });
  }, [
    project,
    activeCompartmentId,
    activeConversation,
    selectedBlockId,
    selectedBlockIds,
    selectedTextRange,
  ]);

  const quickChips = React.useMemo(() => {
    if (suggestedFollowUps.length > 0) return suggestedFollowUps;
    if (!contextEnvelope) return [];
    const skills = getSkillsForCompartment(activeCompartmentId);
    const chips: string[] = [];
    for (const sk of skills) {
      for (const c of sk.buildQuickChips(contextEnvelope)) {
        if (!chips.includes(c)) chips.push(c);
      }
      if (chips.length >= 3) break;
    }
    return chips.slice(0, 3);
  }, [suggestedFollowUps, contextEnvelope, activeCompartmentId]);

  const handleFilesAdded = async (fileList: FileList | File[] | null) => {
    if (!fileList || fileList.length === 0 || !activeConversation) return;
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      const isImage = file.type.startsWith('image/');
      const isPdf = file.type === 'application/pdf';
      const isDocx =
        file.name.toLowerCase().endsWith('.docx') ||
        file.type ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

      let attachment: CoWriterAttachment;
      if (isImage || isPdf) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.readAsDataURL(file);
        });
        attachment = {
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: file.type || (isImage ? 'image/png' : 'application/pdf'),
          sizeBytes: file.size,
          dataUrl,
          isImage,
        };
      } else if (isDocx) {
        const buffer = await new Promise<ArrayBuffer>((resolve) => {
          const reader = new FileReader();
          reader.onload = () =>
            resolve(
              reader.result instanceof ArrayBuffer ? reader.result : new ArrayBuffer(0)
            );
          reader.readAsArrayBuffer(file);
        });
        const textContent = await extractTextFromDocxArrayBuffer(buffer);
        attachment = {
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType:
            file.type ||
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          sizeBytes: file.size,
          textContent,
          isImage: false,
        };
      } else {
        const textContent = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ''));
          reader.readAsText(file);
        });
        attachment = {
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: file.type || 'text/plain',
          sizeBytes: file.size,
          textContent,
          isImage: false,
        };
      }

      addContextBlock(
        activeConversation.id,
        createAttachmentContextBlock(attachment)
      );
    }
  };

  const handleSendChat = async (overrideMessage?: string) => {
    if (!activeConversation) return;
    const textToSend = (overrideMessage ?? chatInput).trim();
    if (!textToSend || isRunning) return;
    if (!overrideMessage) setChatInput('');

    abortControllerRef.current?.abort();
    const ctrl = new AbortController();
    abortControllerRef.current = ctrl;

    const userMsg: AgentTurnMessage = {
      id: `msg_usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: 'user',
      compartmentId: activeCompartmentId,
      content: textToSend,
      timestamp: Date.now(),
      attachedContextBlocks: activeConversation.contextBlocks.filter((b) => b.enabled),
    };
    addTurnMessage(activeConversation.id, userMsg);

    setIsRunning(true);
    const taskId = startAgentTask({
      conversationId: activeConversation.id,
      compartmentId: activeCompartmentId,
      label:
        activeCompartmentId === 'studio_director'
          ? 'Studio Director • Planning & Orchestrating'
          : `${activeCompartmentId.replace('_', ' ')} • Working`,
      targetSummary:
        selectedBlockIds.length > 1
          ? `${selectedBlockIds.length} selected blocks + neighbors`
          : activeBlock
            ? `Block #${activeBlock.order + 1} + neighbors`
            : project.title,
    });
    const makeProgressUpdater = (tid: string) => (progress: AgentPipelineProgress) => {
      updateAgentTask(tid, {
        label: progress.label,
        phase: progress.phase,
        phaseDetail: progress.detail,
        chunkIndex: progress.chunkIndex,
        totalChunks: progress.totalChunks,
        stepIndex: progress.stepIndex,
        totalSteps: progress.totalSteps,
      });
    };

    try {
      const result = await runUnifiedAgentTurn({
        userMessage: textToSend,
        compartmentId: activeCompartmentId,
        project,
        conversation: {
          ...activeConversation,
          messages: [...activeConversation.messages, userMsg],
        },
        selectedBlockId: activeBlock?.id ?? selectedBlockId,
        selectedBlockIds,
        selectedTextRange,
        apiKey: getApiKey(),
        modelId: project.aiSettings.textModel,
        abortSignal: ctrl.signal,
        onProgress: makeProgressUpdater(taskId),
      });

      if (ctrl.signal.aborted) {
        finishAgentTask(taskId, 'aborted');
        return;
      }

      const executedTools =
        result.toolActions.length > 0
          ? executeAgentToolActions(result.toolActions)
          : [];

      const assistantMsg: AgentTurnMessage = {
        id: `msg_ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        role: 'assistant',
        compartmentId: activeCompartmentId,
        content: result.reply,
        timestamp: Date.now(),
        invokedSkills: result.invokedSkills,
        toolActions: executedTools,
        operationCards: result.operationCards,
        sources: result.sources,
        suggestedFollowUps: result.suggestedFollowUps,
        executionSource: result.executionSource,
        modelUsed: result.modelUsed,
        fallbackReason: result.fallbackReason,
        pipelineTrace: result.pipelineTrace,
        tokenUsage: result.tokenUsage,
      };
      addTurnMessage(activeConversation.id, assistantMsg);
      pruneUnpinnedContextBlocks(activeConversation.id);
      setSuggestedFollowUps(result.suggestedFollowUps);
      finishAgentTask(taskId, 'completed');
    } catch (err) {
      if (ctrl.signal.aborted || (err as Error)?.name === 'AbortError') {
        finishAgentTask(taskId, 'aborted');
        return;
      }
      finishAgentTask(taskId, 'failed');
      log.error('Unified agent turn failed', err, {
        conversationId: activeConversation.id,
        compartment: activeConversation.compartmentId,
      });
    } finally {
      if (abortControllerRef.current === ctrl) {
        abortControllerRef.current = null;
        setIsRunning(false);
      }
    }
  };

  // One-click skill triggers that push structured Operation Cards directly into the active chat!
  const handleQuickCoWriterGenerate = async () => {
    if (!activeConversation || isRunning) return;
    abortControllerRef.current?.abort();
    const ctrl = new AbortController();
    abortControllerRef.current = ctrl;
    setIsRunning(true);
    const mode: CoWriterWorkflowMode =
      activeConversation.coWriterWorkflowMode ?? 'scene_beats';
    const attachments = activeConversation.contextBlocks
      .filter((b) => b.enabled && b.type === 'attachment' && b.payload.attachment)
      .map((b) => b.payload.attachment!);

    try {
      const beats = await generateNextSceneBeats({
        precedingBlocks: project.blocks,
        speakers: project.speakers,
        language: project.defaultLanguage,
        dialect: project.dialect,
        dubrovnikRegister: project.dubrovnikRegister,
        selectedBlockId: activeBlock?.id ?? selectedBlockId,
        selectedText: selectedTextRange?.selectedText,
        followingBlocks: studioSnapshot.followingBlocks,
        episodeTitle: project.title,
        episodeDescription: project.description,
        episodeGenre: project.metadata?.genre,
        apiKey: getApiKey(),
        modelId: project.aiSettings.textModel,
        directionHint: quickDirectionHint,
        attachments,
        researchNotes: contextEnvelope?.researchNotes,
        energyPreset: activeConversation.coWriterEnergy ?? 'natural_flow',
        deepResearch: Boolean(activeConversation.deepResearchEnabled),
        mode,
        abortSignal: ctrl.signal,
      });
      if (ctrl.signal.aborted) return;

      const card: AgentOperationCard = {
        id: `card_cw_${Date.now()}`,
        kind: 'beat_candidates',
        skillId:
          mode === 'podcast_episode'
            ? 'podcast_architect'
            : mode === 'complete_story'
              ? 'complete_story'
              : 'scene_cowriter',
        status: 'proposed',
        data: { beats },
      };
      addTurnMessage(activeConversation.id, {
        id: `msg_ast_${Date.now()}`,
        role: 'assistant',
        compartmentId: activeCompartmentId,
        content:
          project.defaultLanguage === 'hr'
            ? `Generirano ${beats.length} prijedloga (${mode}).`
            : `Generated ${beats.length} proposal(s) (${mode}).`,
        timestamp: Date.now(),
        invokedSkills: [card.skillId],
        operationCards: [card],
      });
    } finally {
      if (abortControllerRef.current === ctrl) {
        abortControllerRef.current = null;
        setIsRunning(false);
      }
    }
  };

  const handleQuickDoctorPolish = async () => {
    if (!activeConversation || !activeBlock || isRunning) return;
    setIsRunning(true);
    const direction: DoctorDirectionConfig =
      activeConversation.doctorDirection ?? DEFAULT_DOCTOR_DIRECTION;
    const multiSelected =
      selectedBlockIds.length > 1
        ? project.blocks.filter((b) => selectedBlockIds.includes(b.id))
        : [];
    const taskId = startAgentTask({
      conversationId: activeConversation.id,
      compartmentId: activeCompartmentId,
      skillId: 'script_doctor',
      label:
        multiSelected.length > 1
          ? `Script Doctor • Sequence Arc (${multiSelected.length} blocks)`
          : `Script Doctor • Polishing Block #${activeBlock.order + 1}`,
      targetSummary: `${direction.tone} • ${direction.dynamic}`,
    });

    try {
      if (multiSelected.length > 1) {
        const seqResult = await doctorDialogueSequence({
          selectedBlocks: multiSelected,
          allBlocks: project.blocks,
          project,
          beforeNeighbors: contextEnvelope?.beforeNeighbors,
          afterNeighbors: contextEnvelope?.afterNeighbors,
          speakers: project.speakers,
          language: project.defaultLanguage,
          direction,
          researchNotes: contextEnvelope?.researchNotes,
          episodeTitle: project.title,
          episodeGenre: project.metadata?.genre,
          dialect: project.dialect,
          dubrovnikRegister: project.dubrovnikRegister,
          apiKey: getApiKey(),
          modelId: project.aiSettings.textModel,
          onProgress: (p) =>
            updateAgentTask(taskId, {
              label: p.label,
              phase: p.phase,
              phaseDetail: p.detail,
              chunkIndex: p.chunkIndex,
              totalChunks: p.totalChunks,
            }),
        });
        addTurnMessage(activeConversation.id, {
          id: `msg_seq_${Date.now()}`,
          role: 'assistant',
          compartmentId: activeCompartmentId,
          content: seqResult.arcSummary,
          timestamp: Date.now(),
          invokedSkills: ['script_doctor'],
          executionSource: seqResult.executionSource,
          modelUsed: seqResult.modelUsed,
          fallbackReason: seqResult.fallbackReason,
          tokenUsage: seqResult.tokenUsage,
          operationCards: [
            {
              id: `card_seq_${Date.now()}`,
              kind: 'doctor_sequence_diff',
              skillId: 'script_doctor',
              title:
                project.defaultLanguage === 'hr'
                  ? `Dinamika niza (${multiSelected.length} blokova)`
                  : `Sequence Dynamic (${multiSelected.length} blocks)`,
              status: 'proposed',
              data: { sequenceDiff: seqResult },
            },
          ],
        });
      } else {
        const doctorOptions = await doctorDialogueBlock({
          block: activeBlock,
          speaker: activeBlockSpeaker,
          targetWpm: project.metadata?.targetWpm ?? 140,
          language: project.defaultLanguage,
          dialect: project.dialect,
          dubrovnikRegister: project.dubrovnikRegister,
          direction,
          selectedText: selectedTextRange?.selectedText,
          precedingBlocks: contextEnvelope?.beforeNeighbors ?? studioSnapshot.beforeActiveBlocks,
          followingBlocks: contextEnvelope?.afterNeighbors ?? studioSnapshot.followingBlocks,
          researchNotes: contextEnvelope?.researchNotes,
          episodeGenre: project.metadata?.genre,
          apiKey: getApiKey(),
          modelId: project.aiSettings.textModel,
        });
        addTurnMessage(activeConversation.id, {
          id: `msg_doc_${Date.now()}`,
          role: 'assistant',
          compartmentId: activeCompartmentId,
          content:
            project.defaultLanguage === 'hr'
              ? `Pripremljene opcije poliranja za blok #${activeBlock.order + 1} (${direction.tone}).`
              : `Prepared polish variants for block #${activeBlock.order + 1} (${direction.tone}).`,
          timestamp: Date.now(),
          invokedSkills: ['script_doctor'],
          operationCards: [
            {
              id: `card_doc_${Date.now()}`,
              kind: 'doctor_options',
              skillId: 'script_doctor',
              status: 'proposed',
              targetBlockId: activeBlock.id,
              data: { doctorOptions },
            },
          ],
        });
      }
      finishAgentTask(taskId, 'completed');
    } catch {
      finishAgentTask(taskId, 'failed');
    } finally {
      setIsRunning(false);
    }
  };

  const handleQuickBilingualAdapt = async () => {
    if (!activeConversation || !activeBlock || isRunning) return;
    const targetLang: SupportedLanguage =
      activeConversation.targetAdaptationLang ??
      (project.defaultLanguage === 'hr' ? 'en' : 'hr');
    const sourceLang: SupportedLanguage = targetLang === 'en' ? 'hr' : 'en';
    const multiSelected =
      selectedBlockIds.length > 1
        ? project.blocks.filter((b) => selectedBlockIds.includes(b.id))
        : [];
    setIsRunning(true);
    const taskId = startAgentTask({
      conversationId: activeConversation.id,
      compartmentId: activeCompartmentId,
      skillId: 'bilingual_adapter',
      label:
        multiSelected.length > 1
          ? `Adapter • ${sourceLang.toUpperCase()}→${targetLang.toUpperCase()} (${multiSelected.length} blocks)`
          : `Adapter • #${activeBlock.order + 1} (${sourceLang.toUpperCase()}→${targetLang.toUpperCase()})`,
      targetSummary: `${multiSelected.length > 1 ? `${multiSelected.length} blocks` : `Block #${activeBlock.order + 1}`}`,
    });
    try {
      if (multiSelected.length > 1) {
        const seqRes = await adaptDialogueSequence({
          project,
          selectedBlocks: multiSelected,
          sourceLang,
          targetLang,
          dialect: project.dialect,
          dubrovnikRegister: project.dubrovnikRegister,
          apiKey: getApiKey(),
          modelId: project.aiSettings.textModel,
          onProgress: (p) =>
            updateAgentTask(taskId, {
              label: p.label,
              phase: p.phase,
              phaseDetail: p.detail,
              chunkIndex: p.chunkIndex,
              totalChunks: p.totalChunks,
            }),
        });
        addTurnMessage(activeConversation.id, {
          id: `msg_adp_seq_${Date.now()}`,
          role: 'assistant',
          compartmentId: activeCompartmentId,
          content: seqRes.summary,
          timestamp: Date.now(),
          invokedSkills: ['bilingual_adapter'],
          executionSource: seqRes.executionSource,
          modelUsed: seqRes.modelUsed,
          fallbackReason: seqRes.fallbackReason,
          tokenUsage: seqRes.tokenUsage,
          operationCards: [
            {
              id: `card_adp_seq_${Date.now()}`,
              kind: 'bilingual_sequence_diff',
              skillId: 'bilingual_adapter',
              title: `${sourceLang.toUpperCase()} → ${targetLang.toUpperCase()} (${seqRes.diffs.length} ${project.defaultLanguage === 'hr' ? 'blokova' : 'blocks'})`,
              status: 'proposed',
              data: { bilingualSequenceDiff: seqRes },
            },
          ],
        });
      } else {
        const bilingualResult = await adaptBlockBilingually({
          block: activeBlock,
          speaker: activeBlockSpeaker,
          sourceLang,
          targetLang,
          selectedText: selectedTextRange?.selectedText,
          precedingBlocks: studioSnapshot.beforeActiveBlocks,
          dialect: project.dialect,
          dubrovnikRegister: project.dubrovnikRegister,
          apiKey: getApiKey(),
          modelId: project.aiSettings.textModel,
        });
        addTurnMessage(activeConversation.id, {
          id: `msg_adp_${Date.now()}`,
          role: 'assistant',
          compartmentId: activeCompartmentId,
          content: `${sourceLang.toUpperCase()} → ${targetLang.toUpperCase()} (#${activeBlock.order + 1})`,
          timestamp: Date.now(),
          invokedSkills: ['bilingual_adapter'],
          operationCards: [
            {
              id: `card_adp_${Date.now()}`,
              kind: 'bilingual_diff',
              skillId: 'bilingual_adapter',
              status: 'proposed',
              targetBlockId: activeBlock.id,
              data: { bilingualResult },
            },
          ],
        });
      }
      finishAgentTask(taskId, 'completed');
    } catch {
      finishAgentTask(taskId, 'failed');
    } finally {
      setIsRunning(false);
    }
  };

  const handleQuickPersonaResearch = async () => {
    if (!activeConversation || isRunning) return;
    const speaker =
      project.speakers.find((s) => s.id === selectedSpeakerId) ?? project.speakers[0];
    if (!speaker || !quickResearchQuery.trim()) return;
    setIsRunning(true);
    try {
      const record = await runPersonaResearch({
        speaker,
        query: quickResearchQuery,
        language: project.defaultLanguage,
        dialect: project.dialect,
        dubrovnikRegister: project.dubrovnikRegister,
        activeBlock,
        selectedText: selectedTextRange?.selectedText,
        episodeTitle: project.title,
        episodeGenre: project.metadata?.genre,
        apiKey: getApiKey(),
        modelId: project.aiSettings.textModel,
        enableSearchGrounding: project.aiSettings.enableSearchGrounding,
      });
      addResearchRecord(record);
      addTurnMessage(activeConversation.id, {
        id: `msg_res_${Date.now()}`,
        role: 'assistant',
        compartmentId: activeCompartmentId,
        content: `${speaker.name}: "${record.query}"`,
        timestamp: Date.now(),
        invokedSkills: ['persona_research'],
        sources: record.sources,
        operationCards: [
          {
            id: `card_res_${Date.now()}`,
            kind: 'research_card',
            skillId: 'persona_research',
            title: `${speaker.name} — Persona POV`,
            status: 'proposed',
            targetSpeakerId: speaker.id,
            data: { researchRecord: record },
          },
        ],
      });
    } finally {
      setIsRunning(false);
    }
  };

  // Execution handlers for Studio Director Plan Steps (with shared Blackboard & live progress!)
  const handleRunPlanStep = async (
    messageId: string,
    cardId: string,
    step: DirectorPlanStep,
    sharedBlackboard?: AgentRunBlackboard,
    stepMeta?: { stepIndex: number; totalSteps: number; abortSignal?: AbortSignal }
  ) => {
    if (!activeConversation) return;
    const freshProject = useStoriaStore.getState().project;
    const blackboard = sharedBlackboard ?? createAgentRunBlackboard(freshProject);

    // Mark step running on the plan card
    const currentConv = (useStoriaStore.getState().project.agentConversations ?? []).find(
      (c) => c.id === activeConversation.id
    );
    const currentCard = currentConv?.messages
      .find((m) => m.id === messageId)
      ?.operationCards?.find((c) => c.id === cardId);
    if (currentCard?.data.plan) {
      const runningSteps = currentCard.data.plan.steps.map((s) =>
        s.id === step.id ? { ...s, status: 'running' as const } : s
      );
      updateOperationCardStatus(
        activeConversation.id,
        messageId,
        cardId,
        'proposed',
        { plan: { ...currentCard.data.plan, steps: runningSteps } }
      );
    }

    const taskId = startAgentTask({
      conversationId: activeConversation.id,
      compartmentId: activeCompartmentId,
      skillId: step.skillId,
      label: `Director Step • ${step.title}`,
      targetSummary: step.skillId,
      stepIndex: stepMeta?.stepIndex,
      totalSteps: stepMeta?.totalSteps,
    });

    try {
      const res = await executeDirectorPlanStep({
        step,
        project: useStoriaStore.getState().project,
        conversation: activeConversation,
        selectedBlockId,
        selectedTextRange,
        apiKey: getApiKey(),
        modelId: project.aiSettings.textModel,
        enableSearchGrounding: project.aiSettings.enableSearchGrounding,
        blackboard,
        abortSignal: stepMeta?.abortSignal,
        onProgress: (p) =>
          updateAgentTask(taskId, {
            label: p.label,
            phase: p.phase,
            phaseDetail: p.detail,
            chunkIndex: p.chunkIndex,
            totalChunks: p.totalChunks,
          }),
      });
      const executed =
        res.toolActions.length > 0 ? executeAgentToolActions(res.toolActions) : [];

      const latestConv = (useStoriaStore.getState().project.agentConversations ?? []).find(
        (c) => c.id === activeConversation.id
      );
      const card = latestConv?.messages
        .find((m) => m.id === messageId)
        ?.operationCards?.find((c) => c.id === cardId);
      if (card?.data.plan) {
        const updatedSteps = card.data.plan.steps.map((s) =>
          s.id === step.id
            ? { ...s, status: 'done' as const, resultSummary: res.reply.slice(0, 110) }
            : s
        );
        updateOperationCardStatus(
          activeConversation.id,
          messageId,
          cardId,
          updatedSteps.every((s) => s.status === 'done') ? 'applied' : 'proposed',
          { plan: { ...card.data.plan, steps: updatedSteps } }
        );
      }

      if (res.operationCards.length > 0 || executed.length > 0) {
        addTurnMessage(activeConversation.id, {
          id: `msg_step_${Date.now()}`,
          role: 'assistant',
          compartmentId: activeCompartmentId,
          content: res.reply,
          timestamp: Date.now(),
          invokedSkills: res.invokedSkills,
          toolActions: executed,
          operationCards: res.operationCards,
          executionSource: res.executionSource,
          modelUsed: res.modelUsed,
          fallbackReason: res.fallbackReason,
          pipelineTrace: res.pipelineTrace,
          tokenUsage: res.tokenUsage,
        });
      }
      finishAgentTask(taskId, 'completed');
    } catch (err) {
      finishAgentTask(taskId, (err as Error)?.name === 'AbortError' ? 'aborted' : 'failed');
    }
  };

  const handleRunAllPlanSteps = async (
    messageId: string,
    cardId: string,
    steps: DirectorPlanStep[]
  ) => {
    abortControllerRef.current?.abort();
    const ctrl = new AbortController();
    abortControllerRef.current = ctrl;
    const sharedBlackboard = createAgentRunBlackboard(useStoriaStore.getState().project);
    const pending = steps.filter((s) => s.status === 'pending');
    for (let i = 0; i < pending.length; i++) {
      if (ctrl.signal.aborted) break;
      await handleRunPlanStep(messageId, cardId, pending[i], sharedBlackboard, {
        stepIndex: i + 1,
        totalSteps: pending.length,
        abortSignal: ctrl.signal,
      });
    }
    if (abortControllerRef.current === ctrl) {
      abortControllerRef.current = null;
    }
  };

  const handleApplyDoctorOption = (
    opt: ScriptDoctorOption,
    targetBlockId?: string
  ) => {
    const id = targetBlockId ?? activeBlock?.id;
    if (!id) return;
    updateBlock(id, { text: opt.text, directorNotes: opt.directorNotes });
  };

  const handleApplySequenceDiff = (
    seq: SequenceDoctorResult,
    selectedIds?: string[]
  ) => {
    const allowSet = selectedIds ? new Set(selectedIds) : null;
    const chosen = allowSet
      ? seq.diffs.filter((d) => allowSet.has(d.blockId))
      : seq.diffs;
    if (chosen.length === 0) return;
    executeAgentToolActions([
      {
        id: `seq_apply_${Date.now()}`,
        tool: 'batch_update_blocks',
        summary: seq.arcSummary,
        payload: {
          updates: chosen.map((d) => ({
            blockId: d.blockId,
            text: d.afterText,
            directorNotes: d.afterDirectorNotes,
            pauseAfterMs: d.afterPauseMs,
          })),
        },
      },
    ]);
  };

  const handleApplyBilingualSequence = (
    seq: BilingualSequenceResult,
    selectedIds?: string[]
  ) => {
    const allowSet = selectedIds ? new Set(selectedIds) : null;
    const chosen = allowSet
      ? seq.diffs.filter((d) => allowSet.has(d.blockId))
      : seq.diffs;
    if (chosen.length === 0) return;
    executeAgentToolActions([
      {
        id: `bi_seq_apply_${Date.now()}`,
        tool: 'batch_update_blocks',
        summary: seq.summary,
        payload: {
          updates: chosen.map((d) => ({
            blockId: d.blockId,
            text: d.afterText,
            directorNotes: d.afterDirectorNotes,
          })),
        },
      },
    ]);
  };

  const handleImportDocumentAnalysis = (
    analysis: DocumentAnalysisCardData,
    mode: 'load_episode' | 'insert_blocks' | 'reconcile_cast'
  ) => {
    if (mode === 'reconcile_cast' && analysis.extractedCast?.length) {
      handleAddExtractedCast(analysis.extractedCast);
      return;
    }
    if (mode === 'load_episode' && analysis.extractedCandidate) {
      loadCoWriterBeatAsEpisode(analysis.extractedCandidate);
      return;
    }
    if (mode === 'insert_blocks' && analysis.extractedCandidate) {
      insertSceneBeatBlocks(analysis.extractedCandidate.blocks);
    }
  };

  const handleSendStoryDirectionToCoWriter = (
    rec: PersonaResearchRecord,
    dir: StoryDirectionSuggestion
  ) => {
    setActiveCompartment('cowriter');
    useStoriaStore
      .getState()
      .addContextBlockToActiveChat(createResearchNoteContextBlock(rec));
    stagePromptText(dir.suggestedPromptForCoWriter, 'replace');
  };

  const handleApplyBilingualResult = (
    res: BilingualAdaptationResult,
    targetBlockId?: string
  ) => {
    const id = targetBlockId ?? activeBlock?.id;
    if (!id) return;
    updateBlock(id, {
      text: res.adaptedText,
      directorNotes: res.adaptedDirectorNotes ?? activeBlock?.directorNotes,
    });
  };

  const handleInsertResearchRecord = (rec: PersonaResearchRecord) => {
    addBlock('dialogue', selectedBlockId ?? undefined, {
      speakerId: rec.speakerId || selectedSpeakerId,
      text: rec.personaResponse,
      directorNotes: 'znalački / knowingly',
    });
  };

  const handleApplySpeakerDsp = (
    design: SpeakerAiDesignResult,
    targetSpeakerId?: string
  ) => {
    const spk =
      project.speakers.find((s) => s.id === targetSpeakerId) ?? project.speakers[0];
    if (!spk) return;
    updateSpeaker({
      ...spk,
      personaPrompt: design.personaPrompt || spk.personaPrompt,
      actingNotes: design.actingNotes || spk.actingNotes,
      voice: {
        ...spk.voice,
        baseVoice: design.baseVoice,
        speakingRate: design.speakingRate,
        pitchAdjustment: design.pitchAdjustment,
        stylePrompt: design.stylePrompt,
        acoustics: {
          ...spk.voice.acoustics,
          effectStack: design.effectStack,
        },
      },
    });
  };

  const handleAddExtractedCast = (
    members: NonNullable<AgentOperationCard['data']['castExtraction']>['members']
  ) => {
    // Reconcile atomically via `reconcile_cast`, preserving full voice, rate, pitch & EQ settings
    executeAgentToolActions([
      {
        id: `cast_reconcile_${Date.now()}`,
        tool: 'reconcile_cast',
        summary: `Reconciled ${members.length} cast member(s)`,
        payload: { members },
      },
    ]);
  };

  const activeTextModel = project.aiSettings.textModel;
  const searchGroundingEnabled = project.aiSettings.enableSearchGrounding;
  const isHr = project.defaultLanguage === 'hr';

  return (
    <aside
      data-testid="role-master-chat-panel"
      style={{ width, minWidth: width, maxWidth: width }}
      className="border-l border-slate-800/90 bg-slate-950 flex flex-col shrink-0 select-none overflow-hidden"
    >
      <div className="p-2.5 flex-1 flex flex-col gap-2 min-h-0 overflow-hidden">
        {/* 1. Header + Model Picker + Search Grounding */}
        <div className="space-y-1.5 border-b border-slate-800/80 pb-2 shrink-0">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-bold tracking-wider uppercase text-slate-400">
              {t('aiDockTitle')}
            </h2>
            <button
              type="button"
              data-testid="search-grounding-toggle"
              onClick={() => setEnableSearchGrounding(!searchGroundingEnabled)}
              title={t('searchGroundingToggle')}
              className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono border transition-colors cursor-pointer ${searchGroundingEnabled
                ? 'bg-emerald-950/70 border-emerald-700/60 text-emerald-300'
                : 'bg-slate-900 border-slate-800 text-slate-500'
                }`}
            >
              <Globe className="w-2.5 h-2.5" />
              <span>Grounding:{searchGroundingEnabled ? 'ON' : 'OFF'}</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-900/90 border border-slate-800 rounded-md px-2 py-1">
            <Cpu className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <select
              aria-label={t('geminiModelPickerLabel')}
              data-testid="agent-dock-model-picker"
              value={activeTextModel}
              onChange={(e) =>
                setGeminiTextModel(e.target.value as GeminiTextModelId)
              }
              className="w-full bg-transparent text-[11px] font-mono text-indigo-200 focus:outline-none cursor-pointer"
            >
              {GEMINI_TEXT_MODELS.map((m) => (
                <option key={m.id} value={m.id} className="bg-slate-900 text-slate-100">
                  {m.id} ({m.badge})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 2. Unified 6-Compartment Switcher */}
        <CompartmentSwitcher
          activeCompartment={activeCompartmentId}
          onSelect={(comp) => {
            setActiveCompartment(comp);
            setSuggestedFollowUps([]);
          }}
          language={uiLanguage}
          conversationCounts={conversationCounts}
        />

        {/* Sticky Live Task Activity Banner (visible across all compartments) */}
        {activeTasks.length > 0 && (
          <div
            data-testid="agent-live-task-banner"
            className="flex items-center justify-between gap-2 px-2 py-1 rounded-md bg-indigo-950/80 border border-indigo-500/60 text-[10px] font-mono text-indigo-200 shrink-0"
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <Loader2 className="w-3 h-3 animate-spin text-indigo-400 shrink-0" />
              <span className="truncate font-semibold">{activeTasks[0].label}</span>
            </span>
            <button
              type="button"
              onClick={handleAbort}
              className="px-1.5 py-0.2 rounded bg-rose-600/90 hover:bg-rose-500 text-white text-[9px] font-semibold cursor-pointer shrink-0"
            >
              {isHr ? 'Stop' : 'Stop'}
            </button>
          </div>
        )}

        {/* Dubrovnik Active Pill */}
        {project.defaultLanguage === 'hr' && project.dialect === 'dubrovnik' && (
          <div
            data-testid="dock-dubrovnik-active-pill"
            className="flex items-center justify-between px-2 py-0.5 rounded bg-amber-950/40 border border-amber-600/40 text-[10px] text-amber-200 font-mono shrink-0"
          >
            <span className="flex items-center gap-1.5 truncate">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
              <span className="font-semibold truncate">Dubrovački govor</span>
            </span>
            <span className="text-amber-400/80 capitalize shrink-0">
              {project.dubrovnikRegister ?? 'contemporary'}
            </span>
          </div>
        )}

        {/* 3. Per-Compartment Conversation Collection Bar & Drawer */}
        {activeConversation && (
          <ConversationListDrawer
            compartmentId={activeCompartmentId}
            conversations={compartmentConversations}
            activeConversation={activeConversation}
            language={uiLanguage}
            onSelect={(id) => selectConversation(activeCompartmentId, id)}
            onCreate={() => createConversation(activeCompartmentId)}
            onRename={renameConversation}
            onTogglePin={togglePinConversation}
            onDelete={deleteConversation}
            onClearActive={() => clearConversation(activeConversation.id)}
          />
        )}

        {/* 4. Modular Chat Context Blocks Tray */}
        {activeConversation && (
          <ContextTray
            project={project}
            conversation={activeConversation}
            activeBlock={activeBlock}
            selectedBlockIds={selectedBlockIds}
            selectedTextRange={selectedTextRange}
            totalContextTokens={contextEnvelope?.totalContextTokens ?? 0}
            detectedTone={studioSnapshot.detectedTone}
            narrativeTree={contextEnvelope?.narrativeTree}
            recommendedChunks={contextEnvelope?.recommendedChunks}
            onToggleAutoSync={(enabled) =>
              setAutoSyncSelection(activeConversation.id, enabled)
            }
            onAddContextBlock={(blk) => addContextBlock(activeConversation.id, blk)}
            onUpdateContextBlock={(blkId, patch) =>
              updateContextBlock(activeConversation.id, blkId, patch)
            }
            onRemoveContextBlock={(blkId) =>
              removeContextBlock(activeConversation.id, blkId)
            }
            onClearTextSelection={() => setSelectedTextRange(null)}
            onInsertIntoPrompt={(snippet) =>
              setChatInput((prev) =>
                prev.trim() ? `${prev.trimEnd()} ${snippet}` : snippet
              )
            }
            onTriggerFileUpload={() => fileInputRef.current?.click()}
          />
        )}

        {/* 5. Compact Compartment Skill Quick-Action Bar (outputs directly into chat!) */}
        {activeConversation && activeCompartmentId === 'cowriter' && (
          <div className="rounded-lg bg-slate-900/70 border border-slate-800/80 p-2 space-y-1.5 text-[10px] shrink-0">
            <div className="flex items-center justify-between gap-1">
              <div
                data-testid="cowriter-mode-selector"
                className="grid grid-cols-3 gap-0.5 bg-slate-950 p-0.5 rounded border border-slate-800 flex-1"
              >
                {(['scene_beats', 'complete_story', 'podcast_episode'] as const).map(
                  (m) => (
                    <button
                      key={m}
                      type="button"
                      data-testid={`cowriter-mode-${m}`}
                      onClick={() =>
                        updateConversationSettings(activeConversation.id, {
                          coWriterWorkflowMode: m,
                        })
                      }
                      className={`px-1 py-0.5 rounded text-[9px] font-medium truncate cursor-pointer ${(activeConversation.coWriterWorkflowMode ?? 'scene_beats') === m
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                        }`}
                    >
                      {m === 'scene_beats'
                        ? t('coWriterModeSceneBeats')
                        : m === 'complete_story'
                          ? t('coWriterModeCompleteStory')
                          : t('coWriterModePodcastEpisode')}
                    </button>
                  )
                )}
              </div>
              <button
                type="button"
                data-testid="cowriter-deep-research-toggle"
                onClick={() =>
                  updateConversationSettings(activeConversation.id, {
                    deepResearchEnabled: !activeConversation.deepResearchEnabled,
                  })
                }
                className={`px-1.5 py-0.5 rounded border text-[9px] font-mono cursor-pointer shrink-0 flex items-center gap-1 ${activeConversation.deepResearchEnabled
                  ? 'bg-cyan-950/80 border-cyan-500/70 text-cyan-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
              >
                <Compass className="w-2.5 h-2.5" />
                <span>
                  {activeConversation.deepResearchEnabled
                    ? t('coWriterDeepResearchActive')
                    : t('coWriterDeepResearchIdle')}
                </span>
              </button>
            </div>
            {/* Co-Writer Emotional Energy / Flow Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-[9px] font-mono text-slate-400 shrink-0">
                {isHr ? 'Energija:' : 'Flow:'}
              </span>
              <select
                data-testid="cowriter-energy-select"
                value={activeConversation.coWriterEnergy ?? 'natural_flow'}
                onChange={(e) =>
                  updateConversationSettings(activeConversation.id, {
                    coWriterEnergy: e.target.value as CoWriterEnergyPreset,
                  })
                }
                className="flex-1 bg-slate-950 border border-slate-800 rounded px-1.5 py-0.5 text-[10px] text-indigo-200 focus:outline-none"
              >
                <option value="natural_flow">Natural Living Flow</option>
                <option value="building_tension">Building Tension</option>
                <option value="intimate_confessional">Intimate / Confessional</option>
                <option value="rapid_banter">Rapid Banter & Interruptions</option>
                <option value="eerie_stillness">Eerie Stillness</option>
                <option value="explosive_clash">Explosive Confrontation</option>
              </select>
            </div>
            <div className="flex items-center gap-1">
              <input
                type="text"
                data-testid="cowriter-direction-input"
                value={quickDirectionHint}
                onChange={(e) => setQuickDirectionHint(e.target.value)}
                placeholder={t('coWriterDirectionHintPlaceholder')}
                className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] text-slate-100 focus:outline-none focus:border-indigo-500"
              />
              <button
                type="button"
                data-testid="cowriter-dropzone"
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleFilesAdded(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                title={t('coWriterDropzoneLabel')}
                className="p-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-800 text-indigo-400 cursor-pointer shrink-0"
              >
                <Upload className="w-3 h-3" />
              </button>
              <button
                type="button"
                data-testid="generate-beats-btn"
                disabled={isRunning}
                onClick={() => void handleQuickCoWriterGenerate()}
                className="px-2 py-1 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                {isRunning ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Sparkles className="w-3 h-3" />
                )}
                <span>
                  {(activeConversation.coWriterWorkflowMode ?? 'scene_beats') ===
                    'complete_story'
                    ? t('coWriterGenerateStoryBtn')
                    : (activeConversation.coWriterWorkflowMode ?? 'scene_beats') ===
                      'podcast_episode'
                      ? t('coWriterGeneratePodcastBtn')
                      : t('generateBeatsBtn')}
                  {activeConversation.contextBlocks.filter(
                    (b) => b.enabled && b.type === 'attachment'
                  ).length > 0
                    ? ` (${activeConversation.contextBlocks.filter(
                      (b) => b.enabled && b.type === 'attachment'
                    ).length
                    })`
                    : ''}
                </span>
              </button>
            </div>
          </div>
        )}

        {activeConversation && activeCompartmentId === 'dialogue_doctor' && (
          <div
            data-testid="doctor-direction-controls"
            className="rounded-lg bg-slate-900/70 border border-slate-800/80 p-2 space-y-1.5 text-[10px] shrink-0"
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-slate-400 truncate font-mono text-[9px]">
                {selectedBlockIds.length > 1
                  ? `${selectedBlockIds.length} ${isHr ? 'blokova (niz)' : 'blocks (sequence)'}`
                  : activeBlock
                    ? `#${activeBlock.order + 1} (${activeBlockSpeaker?.name ?? activeBlock.type})`
                    : ''}
              </span>
              <button
                type="button"
                data-testid="run-doctor-btn"
                disabled={!activeBlock || isRunning}
                onClick={() => void handleQuickDoctorPolish()}
                className="px-2 py-0.5 rounded bg-emerald-600/90 hover:bg-emerald-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Wand2 className="w-3 h-3" />
                <span>{t('runDoctorBtn')}</span>
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1">
              <select
                aria-label="Doctor Tone"
                data-testid="doctor-tone-select"
                value={(activeConversation.doctorDirection ?? DEFAULT_DOCTOR_DIRECTION).tone}
                onChange={(e) =>
                  updateConversationSettings(activeConversation.id, {
                    doctorDirection: {
                      ...(activeConversation.doctorDirection ?? DEFAULT_DOCTOR_DIRECTION),
                      tone: e.target.value as DoctorTonePreset,
                    },
                  })
                }
                className="bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-[9px] text-emerald-200 focus:outline-none"
              >
                <option value="preserve">Tone: Keep</option>
                <option value="tense_urgent">Tense / Urgent</option>
                <option value="intimate_whisper">Intimate / Whisper</option>
                <option value="sardonic_ironic">Sardonic / Ironic</option>
                <option value="warm_empathetic">Warm / Empathetic</option>
                <option value="confrontational">Confrontational</option>
                <option value="playful_witty">Playful / Witty</option>
                <option value="melancholic">Melancholic</option>
              </select>

              <select
                aria-label="Doctor Dynamic"
                data-testid="doctor-dynamic-select"
                value={(activeConversation.doctorDirection ?? DEFAULT_DOCTOR_DIRECTION).dynamic}
                onChange={(e) =>
                  updateConversationSettings(activeConversation.id, {
                    doctorDirection: {
                      ...(activeConversation.doctorDirection ?? DEFAULT_DOCTOR_DIRECTION),
                      dynamic: e.target.value as DoctorDynamicPreset,
                    },
                  })
                }
                className="bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-[9px] text-indigo-200 focus:outline-none"
              >
                <option value="smooth_handoff">Flow: Smooth Handoff</option>
                <option value="tighten_punch">Tighten & Punch</option>
                <option value="escalate_tension">Escalate Tension</option>
                <option value="soften_deescalate">Soften / De-escalate</option>
                <option value="crosstalk_interruptions">Cross-talk / Interrupt</option>
                <option value="deepen_subtext">Deepen Subtext</option>
              </select>

              <select
                aria-label="Doctor Intensity"
                data-testid="doctor-intensity-select"
                value={(activeConversation.doctorDirection ?? DEFAULT_DOCTOR_DIRECTION).intensity}
                onChange={(e) =>
                  updateConversationSettings(activeConversation.id, {
                    doctorDirection: {
                      ...(activeConversation.doctorDirection ?? DEFAULT_DOCTOR_DIRECTION),
                      intensity: e.target.value as DoctorIntensity,
                    },
                  })
                }
                className="bg-slate-950 border border-slate-800 rounded px-1 py-0.5 text-[9px] text-slate-200 focus:outline-none"
              >
                <option value="subtle">Subtle</option>
                <option value="balanced">Balanced</option>
                <option value="bold">Bold</option>
              </select>
            </div>
          </div>
        )}

        {activeConversation && activeCompartmentId === 'bilingual_adapter' && (
          <div className="flex items-center gap-1.5 rounded-lg bg-slate-900/70 border border-slate-800/80 px-2 py-1.5 text-[10px] shrink-0">
            <select
              data-testid="adapter-direction-select"
              value={
                activeConversation.targetAdaptationLang ??
                (project.defaultLanguage === 'hr' ? 'en' : 'hr')
              }
              onChange={(e) =>
                updateConversationSettings(activeConversation.id, {
                  targetAdaptationLang: e.target.value as SupportedLanguage,
                })
              }
              className="flex-1 bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[10px] text-slate-200 focus:outline-none"
            >
              <option value="en">HR → EN</option>
              <option value="hr">EN → HR</option>
            </select>
            <button
              type="button"
              data-testid="run-adapter-btn"
              disabled={!activeBlock || isRunning}
              onClick={() => void handleQuickBilingualAdapt()}
              className="px-2 py-1 rounded bg-amber-600/90 hover:bg-amber-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Languages className="w-3 h-3" />
              <span>{t('runAdapterBtn')}</span>
            </button>
          </div>
        )}

        {activeConversation && activeCompartmentId === 'persona_research' && (
          <div className="rounded-lg bg-slate-900/70 border border-slate-800/80 p-2 space-y-1.5 text-[10px] shrink-0">
            <div className="flex items-center gap-1">
              <select
                data-testid="persona-research-speaker-select"
                value={selectedSpeakerId}
                onChange={(e) => setSelectedSpeakerId(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded px-1.5 py-1 text-[10px] text-slate-200 max-w-[120px] focus:outline-none"
              >
                {project.speakers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                data-testid="persona-research-query-input"
                value={quickResearchQuery}
                onChange={(e) => setQuickResearchQuery(e.target.value)}
                placeholder={t('queryPlaceholder')}
                className="flex-1 min-w-0 bg-slate-950 border border-slate-800 rounded px-2 py-1 text-[10px] text-slate-100 focus:outline-none"
              />
              {isRunning ? (
                <button
                  type="button"
                  data-testid="abort-persona-research-btn"
                  onClick={handleAbort}
                  className="p-1 rounded bg-rose-600 text-white cursor-pointer shrink-0"
                >
                  <Square className="w-3 h-3 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="run-persona-research-btn"
                  disabled={!quickResearchQuery.trim()}
                  onClick={() => void handleQuickPersonaResearch()}
                  className="px-2 py-1 rounded bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Search className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        )}

        {/* 6. Unified Conversation Stream with Rich Operation Cards */}
        {activeConversation && (
          <ChatMessageFeed
            project={project}
            conversation={activeConversation}
            activeTask={activeTasks.find(
              (tk) => tk.conversationId === activeConversation.id
            )}
            onAbortTask={handleAbort}
            onUndo={undo}
            onRunPlanStep={(mId, cId, step) => void handleRunPlanStep(mId, cId, step)}
            onRunAllPlanSteps={(mId, cId, steps) =>
              void handleRunAllPlanSteps(mId, cId, steps)
            }
            onInsertBeat={(beat) => insertSceneBeatBlocks(beat.blocks)}
            onLoadBeatAsEpisode={(beat) => loadCoWriterBeatAsEpisode(beat)}
            onApplyDoctorOption={handleApplyDoctorOption}
            onApplySequenceDiff={handleApplySequenceDiff}
            onApplyBilingualResult={handleApplyBilingualResult}
            onApplyBilingualSequence={handleApplyBilingualSequence}
            onInsertResearchRecord={handleInsertResearchRecord}
            onSendStoryDirectionToCoWriter={handleSendStoryDirectionToCoWriter}
            onApplySpeakerDsp={handleApplySpeakerDsp}
            onAddExtractedCast={handleAddExtractedCast}
            onImportDocumentAnalysis={handleImportDocumentAnalysis}
            onJumpToBlock={(bid) => selectBlock(bid)}
            onStageFixPrompt={(prompt) => stagePromptText(prompt, 'replace')}
          />
        )}

        {/* 7. Unified Chat Composer (/skills, @mentions, drag-drop attachments) */}
        {activeConversation && (
          <ChatComposer
            project={project}
            compartmentId={activeCompartmentId}
            conversation={activeConversation}
            inputValue={chatInput}
            onChangeInput={setChatInput}
            onSend={(override) => void handleSendChat(override)}
            onAbort={handleAbort}
            isLoading={isRunning}
            quickChips={quickChips}
            onToggleSkill={(skId) =>
              toggleConversationSkill(activeConversation.id, skId)
            }
            onFilesDropped={(files) => void handleFilesAdded(files)}
            fileInputRef={fileInputRef}
            inputRef={composerInputRef}
          />
        )}
      </div>
    </aside>
  );
};
