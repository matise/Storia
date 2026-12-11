import { ScriptBlock, Speaker } from '../../types/storia';
import {
  ChunkCarryForwardState,
  DocumentSectionSpan,
  estimateContextTokens,
  NarrativeTree,
} from '../../types/agent';
import { GeminiTokenUsage } from '../geminiClient';

export const DEFAULT_MAX_BLOCKS_PER_CHUNK = 8;
export const DEFAULT_MAX_TARGET_TOKENS_PER_CHUNK = 2400;
export const DEFAULT_MAX_DOC_CHARS_PER_CHUNK = 10000;

export interface BlockExecutionChunk {
  index: number;
  totalChunks: number;
  sceneTitle?: string;
  targetBlocks: ScriptBlock[];
  beforeOverlap: ScriptBlock[];
  afterOverlap: ScriptBlock[];
  tokenEstimate: number;
}

export interface DocumentTextChunk {
  index: number;
  totalChunks: number;
  sectionTitle?: string;
  startChar: number;
  endChar: number;
  text: string;
}

/**
 * Estimates how many Split-and-Fuse chunks a target block set will require.
 * Used both by the runtime and by ContextTray UI to inform the user proactively.
 */
export function estimateRecommendedChunkCount(
  targetBlocks: ScriptBlock[],
  maxBlocksPerChunk = DEFAULT_MAX_BLOCKS_PER_CHUNK,
  maxTokensPerChunk = DEFAULT_MAX_TARGET_TOKENS_PER_CHUNK
): number {
  if (targetBlocks.length === 0) return 0;
  const totalTokens = targetBlocks.reduce(
    (acc, b) => acc + estimateContextTokens(b.text) + 18,
    0
  );
  if (
    targetBlocks.length <= maxBlocksPerChunk &&
    totalTokens <= maxTokensPerChunk
  ) {
    return 1;
  }
  const byCount = Math.ceil(targetBlocks.length / maxBlocksPerChunk);
  const byTokens = Math.ceil(totalTokens / maxTokensPerChunk);
  return Math.max(byCount, byTokens);
}

/**
 * Splits a set of target ScriptBlocks into scene/beat-aligned chunks with sliding overlap windows.
 * Never splits unnecessarily when everything fits inside one budget; when splitting is required,
 * prefers snapping boundaries to NarrativeTree scenes so emotional exchanges stay intact.
 */
export function partitionBlocksIntoSceneChunks(options: {
  allBlocks: ScriptBlock[];
  targetBlocks: ScriptBlock[];
  narrativeTree?: NarrativeTree;
  maxBlocksPerChunk?: number;
  maxTokensPerChunk?: number;
  beforeOverlapCount?: number;
  afterOverlapCount?: number;
}): BlockExecutionChunk[] {
  const {
    allBlocks,
    targetBlocks,
    narrativeTree,
    maxBlocksPerChunk = DEFAULT_MAX_BLOCKS_PER_CHUNK,
    maxTokensPerChunk = DEFAULT_MAX_TARGET_TOKENS_PER_CHUNK,
    beforeOverlapCount = 3,
    afterOverlapCount = 2,
  } = options;

  if (targetBlocks.length === 0) return [];

  const sortedTargets = [...targetBlocks].sort((a, b) => a.order - b.order);
  const sortedAll = [...allBlocks].sort((a, b) => a.order - b.order);
  const blockIndexById = new Map(sortedAll.map((b, i) => [b.id, i]));

  // Map blockId -> sceneId for scene-boundary preference
  const sceneByBlockId = new Map<string, { id: string; title: string }>();
  if (narrativeTree) {
    for (const sc of narrativeTree.scenes) {
      for (const bid of sc.blockIds) {
        sceneByBlockId.set(bid, { id: sc.id, title: sc.title });
      }
    }
  }

  const rawGroups: ScriptBlock[][] = [];
  let currentGroup: ScriptBlock[] = [];
  let currentTokens = 0;

  for (let i = 0; i < sortedTargets.length; i++) {
    const blk = sortedTargets[i];
    const blkTokens = estimateContextTokens(blk.text) + 18;
    const prevBlk = currentGroup[currentGroup.length - 1];
    const prevSceneId = prevBlk ? sceneByBlockId.get(prevBlk.id)?.id : undefined;
    const curSceneId = sceneByBlockId.get(blk.id)?.id;

    const crossedSceneBoundary =
      Boolean(prevSceneId && curSceneId && prevSceneId !== curSceneId) &&
      currentGroup.length >= Math.max(3, Math.floor(maxBlocksPerChunk * 0.5));

    const exceedsBudget =
      currentGroup.length >= maxBlocksPerChunk ||
      (currentGroup.length > 0 && currentTokens + blkTokens > maxTokensPerChunk);

    if (currentGroup.length > 0 && (exceedsBudget || crossedSceneBoundary)) {
      rawGroups.push(currentGroup);
      currentGroup = [blk];
      currentTokens = blkTokens;
    } else {
      currentGroup.push(blk);
      currentTokens += blkTokens;
    }
  }
  if (currentGroup.length > 0) {
    rawGroups.push(currentGroup);
  }

  const totalChunks = rawGroups.length;
  return rawGroups.map((group, idx) => {
    const firstAllIdx = blockIndexById.get(group[0].id) ?? 0;
    const lastAllIdx = blockIndexById.get(group[group.length - 1].id) ?? firstAllIdx;

    const beforeOverlap =
      firstAllIdx > 0
        ? sortedAll.slice(Math.max(0, firstAllIdx - beforeOverlapCount), firstAllIdx)
        : [];
    const afterOverlap =
      lastAllIdx + 1 < sortedAll.length
        ? sortedAll.slice(lastAllIdx + 1, lastAllIdx + 1 + afterOverlapCount)
        : [];

    const tokenEstimate = group.reduce(
      (acc, b) => acc + estimateContextTokens(b.text) + 18,
      0
    );
    const sceneTitle = sceneByBlockId.get(group[0].id)?.title;

    return {
      index: idx,
      totalChunks,
      sceneTitle,
      targetBlocks: group,
      beforeOverlap,
      afterOverlap,
      tokenEstimate,
    };
  });
}

/**
 * Splits a long document (screenplay, transcript, novel chapter) into clean section/paragraph-aligned
 * chunks so helper agents never silently truncate text past 10k chars.
 */
export function partitionDocumentIntoChunks(options: {
  text: string;
  scriptStartChar?: number;
  scriptEndChar?: number;
  sections?: DocumentSectionSpan[];
  maxCharsPerChunk?: number;
  overlapChars?: number;
}): DocumentTextChunk[] {
  const {
    text,
    scriptStartChar = 0,
    scriptEndChar = text.length,
    sections = [],
    maxCharsPerChunk = DEFAULT_MAX_DOC_CHARS_PER_CHUNK,
    overlapChars = 350,
  } = options;

  const safeStart = Math.max(0, Math.min(text.length, scriptStartChar));
  const safeEnd = Math.max(safeStart, Math.min(text.length, scriptEndChar));
  const slice = text.slice(safeStart, safeEnd);
  if (!slice.trim()) return [];

  if (slice.length <= maxCharsPerChunk) {
    return [
      {
        index: 0,
        totalChunks: 1,
        sectionTitle: sections[0]?.title,
        startChar: safeStart,
        endChar: safeEnd,
        text: slice,
      },
    ];
  }

  const rawChunks: Array<{
    sectionTitle?: string;
    startChar: number;
    endChar: number;
    text: string;
  }> = [];

  // Prefer section boundaries when valid sections cover the script region
  const validSections = sections.filter(
    (s) => s.endChar > s.startChar && s.startChar >= safeStart && s.startChar < safeEnd
  );

  if (validSections.length >= 2) {
    let curStart = validSections[0].startChar;
    let curEnd = validSections[0].endChar;
    let curTitle = validSections[0].title;

    const pushSpan = (start: number, end: number, title?: string) => {
      if (end - start <= maxCharsPerChunk) {
        rawChunks.push({
          sectionTitle: title,
          startChar: start,
          endChar: end,
          text: text.slice(start, end),
        });
      } else {
        // Sub-split an oversized section on line/paragraph breaks
        let subPos = start;
        while (subPos < end) {
          let subEnd = Math.min(end, subPos + maxCharsPerChunk);
          if (subEnd < end) {
            const breakIdx = text.lastIndexOf('\n\n', subEnd);
            const lineIdx = text.lastIndexOf('\n', subEnd);
            if (breakIdx > subPos + maxCharsPerChunk * 0.5) {
              subEnd = breakIdx + 2;
            } else if (lineIdx > subPos + maxCharsPerChunk * 0.6) {
              subEnd = lineIdx + 1;
            }
          }
          rawChunks.push({
            sectionTitle: title,
            startChar: subPos,
            endChar: subEnd,
            text: text.slice(subPos, subEnd),
          });
          if (subEnd >= end) break;
          subPos = Math.max(subPos + 1, subEnd - overlapChars);
        }
      }
    };

    for (let i = 1; i < validSections.length; i++) {
      const next = validSections[i];
      if (next.endChar - curStart <= maxCharsPerChunk) {
        curEnd = next.endChar;
      } else {
        pushSpan(curStart, curEnd, curTitle);
        curStart = next.startChar;
        curEnd = next.endChar;
        curTitle = next.title;
      }
    }
    pushSpan(curStart, Math.max(curEnd, safeEnd), curTitle);
  } else {
    // Line/paragraph-aligned splitting
    let pos = safeStart;
    while (pos < safeEnd) {
      let end = Math.min(safeEnd, pos + maxCharsPerChunk);
      if (end < safeEnd) {
        const paraBreak = text.lastIndexOf('\n\n', end);
        const lineBreak = text.lastIndexOf('\n', end);
        if (paraBreak > pos + maxCharsPerChunk * 0.5) {
          end = paraBreak + 2;
        } else if (lineBreak > pos + maxCharsPerChunk * 0.6) {
          end = lineBreak + 1;
        }
      }
      rawChunks.push({
        startChar: pos,
        endChar: end,
        text: text.slice(pos, end),
      });
      if (end >= safeEnd) break;
      pos = Math.max(pos + 1, end - overlapChars);
    }
  }

  return rawChunks.map((c, idx) => ({
    ...c,
    index: idx,
    totalChunks: rawChunks.length,
  }));
}

export function createInitialCarryForwardState(): ChunkCarryForwardState {
  return {
    emotionalTemperature: 'opening baseline',
    glossary: {},
    continuityDecisions: [],
  };
}

export function formatCarryForwardStateForPrompt(
  state: ChunkCarryForwardState,
  chunkIndex: number,
  totalChunks: number
): string {
  if (chunkIndex === 0) return '';
  const glossaryLines = Object.entries(state.glossary)
    .slice(0, 20)
    .map(([k, v]) => `"${k}" → "${v}"`)
    .join(', ');

  return [
    `CARRY-FORWARD NARRATIVE DIGEST (Entering Chunk ${chunkIndex + 1}/${totalChunks} — maintain seamless continuity with prior chunks!):`,
    `- Emotional temperature exiting prior chunk: ${state.emotionalTemperature}`,
    state.lastSpeakerName && state.lastLineClosing
      ? `- Previous chunk closed with ${state.lastSpeakerName}: "${state.lastLineClosing}"`
      : '',
    glossaryLines ? `- Established translation/dialect glossary: ${glossaryLines}` : '',
    state.continuityDecisions.length > 0
      ? `- Continuity choices made so far: ${state.continuityDecisions.slice(-5).join(' | ')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function updateCarryForwardFromOutputs(
  prev: ChunkCarryForwardState,
  outputs: Array<{
    speakerId?: string;
    text: string;
    directorNotes?: string;
  }>,
  speakers: Speaker[],
  newGlossary?: Record<string, string>,
  emotionalSummary?: string
): ChunkCarryForwardState {
  const last = outputs[outputs.length - 1];
  const lastSpeaker = last?.speakerId
    ? speakers.find((s) => s.id === last.speakerId)?.name
    : prev.lastSpeakerName;

  return {
    emotionalTemperature:
      emotionalSummary?.trim() ||
      last?.directorNotes?.trim() ||
      prev.emotionalTemperature,
    lastSpeakerName: lastSpeaker,
    lastLineClosing: last?.text ? last.text.slice(-110) : prev.lastLineClosing,
    glossary: { ...prev.glossary, ...(newGlossary ?? {}) },
    continuityDecisions: emotionalSummary
      ? [...prev.continuityDecisions, emotionalSummary].slice(-8)
      : prev.continuityDecisions,
  };
}

export function mergeTokenUsage(
  a?: GeminiTokenUsage,
  b?: GeminiTokenUsage
): GeminiTokenUsage | undefined {
  if (!a && !b) return undefined;
  return {
    promptTokens: (a?.promptTokens ?? 0) + (b?.promptTokens ?? 0),
    outputTokens: (a?.outputTokens ?? 0) + (b?.outputTokens ?? 0),
    totalTokens: (a?.totalTokens ?? 0) + (b?.totalTokens ?? 0),
  };
}
