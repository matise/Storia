import React from 'react';
import {
  Loader2,
  Paperclip,
  RotateCcw,
  Sparkles,
  Square,
  Wrench,
} from 'lucide-react';
import {
  AgentConversation,
  AgentOperationCard,
  AgentTaskRun,
  AgentTurnMessage,
  BilingualSequenceResult,
  DirectorPlanStep,
  DocumentAnalysisCardData,
  SequenceDoctorResult,
} from '../../types/agent';
import {
  BilingualAdaptationResult,
  CoWriterBeatCandidate,
  PersonaResearchRecord,
  Project,
  ScriptDoctorOption,
  SpeakerAiDesignResult,
  StoryDirectionSuggestion,
} from '../../types/storia';
import { OperationCardRenderer } from './OperationCardRenderer';

export interface ChatMessageFeedProps {
  project: Project;
  conversation: AgentConversation;
  activeTask?: AgentTaskRun;
  onAbortTask?: () => void;
  onUndo: () => void;
  onRunPlanStep: (messageId: string, cardId: string, step: DirectorPlanStep) => void;
  onRunAllPlanSteps: (messageId: string, cardId: string, steps: DirectorPlanStep[]) => void;
  onInsertBeat: (beat: CoWriterBeatCandidate) => void;
  onLoadBeatAsEpisode: (beat: CoWriterBeatCandidate) => void;
  onApplyDoctorOption: (opt: ScriptDoctorOption, targetBlockId?: string) => void;
  onApplySequenceDiff?: (seq: SequenceDoctorResult, selectedBlockIds?: string[]) => void;
  onApplyBilingualResult: (res: BilingualAdaptationResult, targetBlockId?: string) => void;
  onApplyBilingualSequence?: (
    seq: BilingualSequenceResult,
    selectedBlockIds?: string[]
  ) => void;
  onInsertResearchRecord: (rec: PersonaResearchRecord) => void;
  onSendStoryDirectionToCoWriter?: (
    rec: PersonaResearchRecord,
    dir: StoryDirectionSuggestion
  ) => void;
  onApplySpeakerDsp: (design: SpeakerAiDesignResult, targetSpeakerId?: string) => void;
  onAddExtractedCast: (
    members: NonNullable<AgentOperationCard['data']['castExtraction']>['members']
  ) => void;
  onImportDocumentAnalysis?: (
    analysis: DocumentAnalysisCardData,
    mode: 'load_episode' | 'insert_blocks' | 'reconcile_cast'
  ) => void;
  onJumpToBlock?: (blockId: string) => void;
  onStageFixPrompt?: (prompt: string) => void;
}

export const ChatMessageFeed: React.FC<ChatMessageFeedProps> = ({
  project,
  conversation,
  activeTask,
  onAbortTask,
  onUndo,
  onRunPlanStep,
  onRunAllPlanSteps,
  onInsertBeat,
  onLoadBeatAsEpisode,
  onApplyDoctorOption,
  onApplySequenceDiff,
  onApplyBilingualResult,
  onApplyBilingualSequence,
  onInsertResearchRecord,
  onSendStoryDirectionToCoWriter,
  onApplySpeakerDsp,
  onAddExtractedCast,
  onImportDocumentAnalysis,
  onJumpToBlock,
  onStageFixPrompt,
}) => {
  const isHr = project.defaultLanguage === 'hr';
  const bottomRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (typeof bottomRef.current?.scrollIntoView === 'function') {
      bottomRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [conversation.messages.length]);

  const getSenderLabel = (msg: AgentTurnMessage) => {
    if (msg.role === 'user') return isHr ? 'Ti' : 'You';
    switch (msg.compartmentId) {
      case 'studio_director':
        return isHr ? 'Redatelj Studija' : 'Studio Director';
      case 'cowriter':
        return isHr ? 'Ko-Scenarist' : 'Co-Writer';
      case 'dialogue_doctor':
        return isHr ? 'Dijaloški Doktor' : 'Script Doctor';
      case 'bilingual_adapter':
        return isHr ? 'Dvojezični Adapter' : 'Bilingual Adapter';
      case 'persona_research':
        return isHr ? 'Istraživač Likova' : 'Persona Researcher';
      case 'cast_dsp_architect':
        return isHr ? 'Glas i DSP Arhitekt' : 'Cast & DSP Architect';
    }
  };

  if (conversation.messages.length === 0 && !activeTask) {
    return (
      <div
        data-testid="agent-chat-empty-state"
        className="flex-1 min-h-[120px] flex flex-col items-center justify-center text-center px-4 py-6 rounded-lg bg-slate-900/40 border border-dashed border-slate-800/90 text-slate-400 space-y-2"
      >
        <Sparkles className="w-5 h-5 text-indigo-400/80" />
        <p className="text-xs font-medium text-slate-300">
          {conversation.compartmentId === 'studio_director'
            ? isHr
              ? 'Studio Redatelj ima pregled cijele epizode i svih vještina.'
              : 'Studio Director sees your full episode dataset and orchestrates all skills.'
            : isHr
              ? 'Započni razgovor, odaberi blokove u scenariju ili upiši / za vještine.'
              : 'Start a conversation, multi-select script blocks, or type / for skills.'}
        </p>
        <p className="text-[10px] text-slate-500 font-mono">
          {isHr
            ? 'Koristi kontekstne blokove iznad ili brze akcije ispod.'
            : 'Control exact context with the Context Tray above or quick chips below.'}
        </p>
      </div>
    );
  }

  return (
    <div
      data-testid="role-master-chat-messages"
      className="flex-1 min-h-[140px] overflow-y-auto space-y-2.5 rounded-lg bg-slate-900/45 border border-slate-800/80 p-2"
    >
      {conversation.messages.map((msg) => (
        <div
          key={msg.id}
          data-testid={`chat-message-${msg.role}`}
          className={`rounded-lg p-2.5 text-[11px] leading-snug space-y-2 ${
            msg.role === 'user'
              ? 'bg-indigo-950/60 border border-indigo-800/50 text-indigo-100 ml-3'
              : 'bg-slate-950/90 border border-slate-800/90 text-slate-200 mr-1'
          }`}
        >
          {/* Header Row: Sender + Live/Fallback Telemetry Badge + Invoked Skills */}
          <div className="flex items-center justify-between gap-1.5 text-[9px] font-mono text-slate-400">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="font-semibold text-slate-300 truncate">{getSenderLabel(msg)}</span>
              {msg.role === 'assistant' &&
                (msg.executionSource === 'gemini_live' || msg.executionSource === 'hybrid') && (
                  <span
                    data-testid="msg-execution-badge-live"
                    title={
                      msg.tokenUsage?.totalTokens
                        ? `${msg.modelUsed ?? 'Gemini'} • ${msg.tokenUsage.totalTokens} tokens`
                        : msg.modelUsed ?? 'Gemini Live API'
                    }
                    className="px-1 py-0 rounded bg-emerald-950/80 border border-emerald-700/60 text-emerald-300 shrink-0"
                  >
                    {msg.executionSource === 'hybrid' ? 'Hybrid' : 'Live'}
                    {msg.modelUsed
                      ? ` • ${msg.modelUsed.replace('gemini-', '').replace('-preview', '')}`
                      : ''}
                  </span>
                )}
              {msg.role === 'assistant' && msg.executionSource === 'local_fallback' && (
                <span
                  data-testid="msg-execution-badge-fallback"
                  title={msg.fallbackReason || 'Running local studio fallback'}
                  className="px-1 py-0 rounded bg-amber-950/70 border border-amber-700/50 text-amber-300 shrink-0"
                >
                  Fallback
                </span>
              )}
            </div>
            {msg.invokedSkills && msg.invokedSkills.length > 0 && (
              <div className="flex items-center gap-1 flex-wrap justify-end">
                {msg.invokedSkills.map((sk) => (
                  <span
                    key={sk}
                    className="px-1 py-0 rounded bg-indigo-950/80 border border-indigo-700/50 text-indigo-300"
                  >
                    {sk}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Attached Context Block Snapshot on User Turns */}
          {msg.role === 'user' &&
            msg.attachedContextBlocks &&
            msg.attachedContextBlocks.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {msg.attachedContextBlocks.map((ctxBlk) => (
                  <span
                    key={ctxBlk.id}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950/80 border border-indigo-700/40 text-[9px] font-mono text-indigo-200"
                  >
                    <Paperclip className="w-2.5 h-2.5 text-indigo-400" />
                    <span className="truncate max-w-[140px]">{ctxBlk.label}</span>
                  </span>
                ))}
              </div>
            )}

          {/* Message Body */}
          <p className="whitespace-pre-wrap">{msg.content}</p>

          {/* Compact Collapsible Pipeline Grounding & Split-Fuse Trace */}
          {msg.role === 'assistant' &&
            msg.pipelineTrace &&
            (msg.pipelineTrace.chunksProcessed > 1 ||
              msg.pipelineTrace.groundedCallbackBlockOrders.length > 0 ||
              msg.pipelineTrace.documentsAnalyzed.length > 0 ||
              msg.pipelineTrace.verificationNotes.length > 0) && (
              <details
                data-testid="msg-pipeline-trace"
                className="rounded bg-slate-900/70 border border-slate-800/80 px-2 py-1 text-[9px] font-mono text-slate-400"
              >
                <summary className="cursor-pointer select-none text-indigo-300/90 hover:text-indigo-200">
                  {isHr ? 'Trag uzemljenja i koraka' : 'Grounding & Pipeline Trace'}
                  {msg.pipelineTrace.chunksProcessed > 1
                    ? ` • ${msg.pipelineTrace.chunksProcessed} chunks`
                    : ''}
                  {msg.pipelineTrace.groundedCallbackBlockOrders.length > 0
                    ? ` • Callbacks: ${msg.pipelineTrace.groundedCallbackBlockOrders.map((n) => `#${n}`).join(', ')}`
                    : ''}
                </summary>
                <div className="pt-1 space-y-0.5 text-slate-400">
                  <div>
                    Phases: {msg.pipelineTrace.phasesExecuted.join(' → ')} ({msg.pipelineTrace.durationMs}ms)
                  </div>
                  {msg.pipelineTrace.documentsAnalyzed.length > 0 && (
                    <div>Docs: {msg.pipelineTrace.documentsAnalyzed.join(', ')}</div>
                  )}
                  {msg.pipelineTrace.verificationNotes.length > 0 && (
                    <div className="text-amber-300">
                      Notes: {msg.pipelineTrace.verificationNotes.join(' | ')}
                    </div>
                  )}
                </div>
              </details>
            )}

          {/* Applied Studio Tool Actions with Atomic Undo */}
          {msg.toolActions && msg.toolActions.length > 0 && (
            <div className="space-y-1 pt-1 border-t border-slate-800/80">
              {msg.toolActions.map((act, aIdx) => (
                <div
                  key={act.id || aIdx}
                  data-testid={`chat-tool-badge-${act.tool}`}
                  className="flex items-center justify-between gap-1.5 px-1.5 py-0.5 rounded bg-emerald-950/60 border border-emerald-700/50 text-[10px] font-mono text-emerald-300"
                >
                  <span className="flex items-center gap-1 truncate">
                    <Wrench className="w-2.5 h-2.5 shrink-0" />
                    <span className="truncate">{act.summary || act.tool}</span>
                  </span>
                  <button
                    type="button"
                    data-testid="chat-undo-tool-btn"
                    onClick={onUndo}
                    className="flex items-center gap-0.5 px-1 py-0.2 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-amber-300 shrink-0 cursor-pointer"
                    title={isHr ? 'Poništi radnju (Undo)' : 'Undo action'}
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>Undo</span>
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Modular Interactive Operation Cards */}
          {msg.operationCards && msg.operationCards.length > 0 && (
            <div className="space-y-2 pt-1">
              {msg.operationCards.map((card) => (
                <OperationCardRenderer
                  key={card.id}
                  card={card}
                  project={project}
                  onRunPlanStep={(step) => onRunPlanStep(msg.id, card.id, step)}
                  onRunAllPlanSteps={(steps) => onRunAllPlanSteps(msg.id, card.id, steps)}
                  onInsertBeat={onInsertBeat}
                  onLoadBeatAsEpisode={onLoadBeatAsEpisode}
                  onApplyDoctorOption={onApplyDoctorOption}
                  onApplySequenceDiff={onApplySequenceDiff}
                  onApplyBilingualResult={onApplyBilingualResult}
                  onApplyBilingualSequence={onApplyBilingualSequence}
                  onInsertResearchRecord={onInsertResearchRecord}
                  onSendStoryDirectionToCoWriter={onSendStoryDirectionToCoWriter}
                  onApplySpeakerDsp={onApplySpeakerDsp}
                  onAddExtractedCast={onAddExtractedCast}
                  onImportDocumentAnalysis={onImportDocumentAnalysis}
                  onJumpToBlock={onJumpToBlock}
                  onStageFixPrompt={onStageFixPrompt}
                />
              ))}
            </div>
          )}
        </div>
      ))}

      {/* Inline Live Running Task Bubble inside the Chat Stream */}
      {activeTask && activeTask.status === 'running' && (
        <div
          data-testid="chat-live-task-bubble"
          className="rounded-lg p-2.5 bg-indigo-950/60 border border-indigo-500/60 text-indigo-100 space-y-1.5 animate-pulse"
        >
          <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
            <span className="flex items-center gap-1.5 font-semibold text-indigo-200 truncate">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-400 shrink-0" />
              <span className="truncate">{activeTask.label}</span>
            </span>
            {onAbortTask && (
              <button
                type="button"
                data-testid="chat-live-task-stop-btn"
                onClick={onAbortTask}
                className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-600/90 hover:bg-rose-500 text-white text-[9px] font-semibold cursor-pointer shrink-0"
              >
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>{isHr ? 'Zaustavi' : 'Stop'}</span>
              </button>
            )}
          </div>
          <div className="flex items-center justify-between text-[9px] font-mono text-indigo-300/80">
            <span className="truncate">
              {activeTask.phase ? `[${activeTask.phase}] ` : ''}
              {activeTask.phaseDetail || activeTask.targetSummary}
            </span>
            {typeof activeTask.chunkIndex === 'number' &&
              typeof activeTask.totalChunks === 'number' &&
              activeTask.totalChunks > 1 ? (
                <span data-testid="chat-live-chunk-progress">
                  Chunk {activeTask.chunkIndex}/{activeTask.totalChunks}
                </span>
              ) : typeof activeTask.stepIndex === 'number' &&
                typeof activeTask.totalSteps === 'number' ? (
                <span>
                  Step {activeTask.stepIndex}/{activeTask.totalSteps}
                </span>
              ) : null}
          </div>
          {typeof activeTask.chunkIndex === 'number' &&
            typeof activeTask.totalChunks === 'number' &&
            activeTask.totalChunks > 1 && (
              <div className="w-full h-1 rounded-full bg-slate-900 overflow-hidden">
                <div
                  className="h-full bg-indigo-400 transition-all"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((activeTask.chunkIndex / activeTask.totalChunks) * 100)
                    )}%`,
                  }}
                />
              </div>
            )}
        </div>
      )}
      <div ref={bottomRef} />
    </div>
  );
};
