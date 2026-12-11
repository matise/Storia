import { Project, ScriptBlock, Speaker } from '../../types/storia';
import {
  AgentPipelinePhase,
  AgentPipelineProgress,
  AgentPipelineTrace,
  AgentRunBlackboard,
  ChunkCarryForwardState,
  NarrativeTree,
} from '../../types/agent';
import { GeminiTokenUsage } from '../geminiClient';
import {
  BlockExecutionChunk,
  createInitialCarryForwardState,
  mergeTokenUsage,
  partitionBlocksIntoSceneChunks,
  updateCarryForwardFromOutputs,
} from './contextChunker';
import {
  createAgentRunBlackboard,
  mergeBlackboardGlossary,
  recordBlackboardPhase,
} from './agentBlackboard';
import {
  LinguisticValidationIssue,
  validateCroatianGenderConcord,
  validateDubrovnikIntegrity,
} from './languageCraftEngine';

export interface SplitAndFuseChunkResult<TItem> {
  items: TItem[];
  executionSource: 'gemini_live' | 'local_fallback';
  modelUsed?: string;
  fallbackReason?: string;
  tokenUsage?: GeminiTokenUsage;
  glossaryUpdates?: Record<string, string>;
  emotionalSummary?: string;
  /** Normalized text/speaker/directorNotes entries for carry-forward & linguistic verification */
  verificationEntries: Array<{
    blockId: string;
    speakerId?: string;
    text: string;
    directorNotes?: string;
  }>;
}

export interface SplitAndFusePipelineResult<TItem> {
  items: TItem[];
  chunksProcessed: number;
  executionSource: 'gemini_live' | 'local_fallback' | 'hybrid';
  modelUsed?: string;
  fallbackReason?: string;
  tokenUsage?: GeminiTokenUsage;
  finalCarryForward: ChunkCarryForwardState;
  validationIssues: LinguisticValidationIssue[];
  trace: AgentPipelineTrace;
}

function emitProgress(
  onProgress: ((p: AgentPipelineProgress) => void) | undefined,
  blackboard: AgentRunBlackboard | undefined,
  progress: AgentPipelineProgress
): void {
  recordBlackboardPhase(blackboard, progress.phase);
  onProgress?.(progress);
}

/**
 * Reusable 4-Phase Cognitive Split-and-Fuse Executor for any block-level agent operation
 * (Script Doctor Sequence, Bilingual Sequence Adaptation, Dubrovnik Dialect Adaptation, etc.).
 *
 * Phases:
 * 1. Preparing & Scene-Aware Partitioning
 * 2. Grounding (Narrative Tree + Blackboard)
 * 3. Chunk-by-Chunk Execution with Sliding Overlap & Carry-Forward State
 * 4. Fusion & Linguistic/Continuity Verification
 */
export async function runSplitAndFuseBlockPipeline<TItem>(options: {
  taskLabel: string;
  project: Project;
  targetBlocks: ScriptBlock[];
  narrativeTree?: NarrativeTree;
  blackboard?: AgentRunBlackboard;
  maxBlocksPerChunk?: number;
  maxTokensPerChunk?: number;
  onProgress?: (progress: AgentPipelineProgress) => void;
  abortSignal?: AbortSignal;
  executeChunk: (args: {
    chunk: BlockExecutionChunk;
    carryForward: ChunkCarryForwardState;
    liveBeforeOverlap: ScriptBlock[];
  }) => Promise<SplitAndFuseChunkResult<TItem>>;
}): Promise<SplitAndFusePipelineResult<TItem>> {
  const startedAt = Date.now();
  const {
    taskLabel,
    project,
    targetBlocks,
    blackboard = createAgentRunBlackboard(project),
    narrativeTree = blackboard.narrativeTree,
    maxBlocksPerChunk,
    maxTokensPerChunk,
    onProgress,
    abortSignal,
    executeChunk,
  } = options;

  const isHr = project.defaultLanguage === 'hr';

  emitProgress(onProgress, blackboard, {
    phase: 'preparing',
    label: isHr ? `${taskLabel} • Priprema zadatka` : `${taskLabel} • Preparing task`,
    detail: `${targetBlocks.length} block(s)`,
  });

  const chunks = partitionBlocksIntoSceneChunks({
    allBlocks: project.blocks,
    targetBlocks,
    narrativeTree,
    maxBlocksPerChunk,
    maxTokensPerChunk,
  });

  if (chunks.length > 1) {
    emitProgress(onProgress, blackboard, {
      phase: 'chunking',
      label: isHr
        ? `${taskLabel} • Razdvajanje u ${chunks.length} koraka`
        : `${taskLabel} • Split-and-Fuse (${chunks.length} chunks)`,
      detail: isHr
        ? `Podijeljeno duž granica scena radi duboke kontinuitetne obrade`
        : `Partitioned along scene boundaries for high-continuity processing`,
      chunkIndex: 0,
      totalChunks: chunks.length,
    });
  }

  let carryForward = createInitialCarryForwardState();
  carryForward.glossary = { ...blackboard.glossary };

  const allItems: TItem[] = [];
  const allVerificationEntries: Array<{
    blockId: string;
    speakerId?: string;
    text: string;
    directorNotes?: string;
  }> = [];
  const rewrittenBlockById = new Map<string, ScriptBlock>();

  let liveChunkCount = 0;
  let fallbackChunkCount = 0;
  let modelUsed: string | undefined;
  let fallbackReason: string | undefined;
  let aggregatedUsage: GeminiTokenUsage | undefined;

  for (const chunk of chunks) {
    if (abortSignal?.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      throw err;
    }

    const firstNum = (chunk.targetBlocks[0]?.order ?? 0) + 1;
    const lastNum =
      (chunk.targetBlocks[chunk.targetBlocks.length - 1]?.order ?? 0) + 1;

    emitProgress(onProgress, blackboard, {
      phase: 'executing',
      label:
        chunks.length > 1
          ? `${taskLabel} • Chunk ${chunk.index + 1}/${chunks.length}`
          : `${taskLabel} • Executing`,
      detail: `Blocks #${firstNum}–#${lastNum}${chunk.sceneTitle ? ` (${chunk.sceneTitle})` : ''}`,
      chunkIndex: chunk.index + 1,
      totalChunks: chunks.length,
    });

    // Feed already-rewritten blocks from previous chunks into beforeOverlap for seamless seam continuity!
    const liveBeforeOverlap = chunk.beforeOverlap.map(
      (b) => rewrittenBlockById.get(b.id) ?? b
    );

    const res = await executeChunk({
      chunk,
      carryForward,
      liveBeforeOverlap,
    });

    allItems.push(...res.items);
    allVerificationEntries.push(...res.verificationEntries);

    if (res.executionSource === 'gemini_live') {
      liveChunkCount += 1;
      if (res.modelUsed) modelUsed = res.modelUsed;
    } else {
      fallbackChunkCount += 1;
      if (res.fallbackReason && !fallbackReason) {
        fallbackReason = res.fallbackReason;
      }
    }

    aggregatedUsage = mergeTokenUsage(aggregatedUsage, res.tokenUsage);

    for (const entry of res.verificationEntries) {
      const orig = project.blocks.find((b) => b.id === entry.blockId);
      if (orig) {
        rewrittenBlockById.set(entry.blockId, {
          ...orig,
          text: entry.text,
          directorNotes: entry.directorNotes ?? orig.directorNotes,
        });
      }
    }

    carryForward = updateCarryForwardFromOutputs(
      carryForward,
      res.verificationEntries,
      project.speakers,
      res.glossaryUpdates,
      res.emotionalSummary
    );
    mergeBlackboardGlossary(blackboard, res.glossaryUpdates);
  }

  emitProgress(onProgress, blackboard, {
    phase: 'fusing',
    label: isHr
      ? `${taskLabel} • Spajanje i provjera kontinuiteta`
      : `${taskLabel} • Fusing & verifying continuity`,
    chunkIndex: chunks.length,
    totalChunks: chunks.length,
  });

  // Phase 4: Linguistic & Dialect Verification
  const validationIssues: LinguisticValidationIssue[] = [];
  const speakerById = new Map<string, Speaker>(
    project.speakers.map((s) => [s.id, s])
  );

  for (const entry of allVerificationEntries) {
    const spk = entry.speakerId ? speakerById.get(entry.speakerId) : undefined;
    if (project.defaultLanguage === 'hr') {
      validationIssues.push(
        ...validateCroatianGenderConcord(entry.text, spk, entry.blockId)
      );
      if (project.dialect === 'dubrovnik') {
        validationIssues.push(...validateDubrovnikIntegrity(entry.text, entry.blockId));
      }
    }
  }

  blackboard.trace.chunksProcessed += chunks.length;
  blackboard.trace.verificationNotes.push(
    ...validationIssues.map((v) => v.detail)
  );
  blackboard.trace.durationMs = Date.now() - startedAt;

  emitProgress(onProgress, blackboard, {
    phase: 'verifying',
    label: isHr ? `${taskLabel} • Verifikacija dovršena` : `${taskLabel} • Verified`,
    detail:
      validationIssues.length === 0
        ? 'All continuity & language checks passed'
        : `${validationIssues.length} language note(s) flagged`,
    chunkIndex: chunks.length,
    totalChunks: chunks.length,
  });

  const executionSource: 'gemini_live' | 'local_fallback' | 'hybrid' =
    liveChunkCount > 0 && fallbackChunkCount === 0
      ? 'gemini_live'
      : liveChunkCount > 0 && fallbackChunkCount > 0
        ? 'hybrid'
        : 'local_fallback';

  const phasesExecuted: AgentPipelinePhase[] = [
    ...blackboard.trace.phasesExecuted,
    'completed',
  ];

  return {
    items: allItems,
    chunksProcessed: chunks.length,
    executionSource,
    modelUsed,
    fallbackReason,
    tokenUsage: aggregatedUsage,
    finalCarryForward: carryForward,
    validationIssues,
    trace: {
      ...blackboard.trace,
      phasesExecuted: Array.from(new Set(phasesExecuted)),
      durationMs: Date.now() - startedAt,
    },
  };
}
