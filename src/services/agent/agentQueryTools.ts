import {
  CoWriterAttachment,
  Project,
  ScriptBlock,
} from '../../types/storia';
import {
  NarrativeSceneNode,
  NarrativeTree,
  SpeakerVoiceFingerprint,
} from '../../types/agent';
import {
  buildNarrativeTree,
  findGroundedCallbacks,
} from './narrativeTreeEngine';

export interface ScriptSearchHit {
  blockId: string;
  blockOrder: number;
  speakerName: string;
  type: ScriptBlock['type'];
  text: string;
  score: number;
}

/**
 * Read-only logical search across all script blocks in the episode.
 */
export function searchScriptBlocks(
  project: Project,
  query: string,
  limit = 6
): ScriptSearchHit[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return [];

  const tokens = trimmed
    .split(/\s+/)
    .map((t) => t.replace(/[^\p{L}\p{N}-]/gu, ''))
    .filter((t) => t.length >= 2);

  if (tokens.length === 0) return [];

  const hits: ScriptSearchHit[] = [];
  for (const blk of project.blocks) {
    const spk = project.speakers.find((s) => s.id === blk.speakerId);
    const haystack = `${spk?.name ?? ''} ${blk.directorNotes ?? ''} ${blk.text}`.toLowerCase();
    let score = 0;
    if (haystack.includes(trimmed)) score += 4;
    for (const tok of tokens) {
      if (haystack.includes(tok)) score += 1;
    }
    if (score > 0) {
      hits.push({
        blockId: blk.id,
        blockOrder: blk.order,
        speakerName: spk?.name ?? blk.type.toUpperCase(),
        type: blk.type,
        text: blk.text,
        score,
      });
    }
  }

  return hits
    .sort((a, b) => b.score - a.score || a.blockOrder - b.blockOrder)
    .slice(0, limit);
}

/**
 * Read-only speaker line & voice DNA inspector.
 */
export function inspectSpeakerLines(
  project: Project,
  speakerIdOrName: string,
  maxLines = 8
): {
  fingerprint?: SpeakerVoiceFingerprint;
  lines: Array<{ blockId: string; blockOrder: number; text: string; directorNotes?: string }>;
} {
  const tree = buildNarrativeTree(project);
  const lower = speakerIdOrName.trim().toLowerCase();
  const speaker = project.speakers.find(
    (s) =>
      s.id === speakerIdOrName ||
      s.name.toLowerCase() === lower ||
      s.name.toLowerCase().includes(lower)
  );
  if (!speaker) return { lines: [] };

  const fingerprint = tree.speakerFingerprints.find((f) => f.speakerId === speaker.id);
  const lines = project.blocks
    .filter((b) => b.speakerId === speaker.id)
    .slice(0, maxLines)
    .map((b) => ({
      blockId: b.id,
      blockOrder: b.order,
      text: b.text,
      directorNotes: b.directorNotes,
    }));

  return { fingerprint, lines };
}

/**
 * Read-only window inspector for large text attachments so agents can search inside attached docs
 * without truncating them blindly at 2,500 chars.
 */
export function inspectAttachmentSection(
  attachment: CoWriterAttachment,
  queryOrOffset: string | { startChar: number; length: number }
): string {
  const content = attachment.textContent ?? '';
  if (!content) return `[Binary/Visual Attachment: ${attachment.name} (${attachment.mimeType})]`;

  if (typeof queryOrOffset === 'object') {
    const start = Math.max(0, queryOrOffset.startChar);
    const end = Math.min(content.length, start + Math.max(200, queryOrOffset.length));
    return content.slice(start, end);
  }

  const query = queryOrOffset.trim().toLowerCase();
  if (!query) {
    return content.slice(0, 4000);
  }
  const idx = content.toLowerCase().indexOf(query);
  if (idx < 0) {
    return content.slice(0, 3000);
  }
  const start = Math.max(0, idx - 600);
  const end = Math.min(content.length, idx + 2400);
  return content.slice(start, end);
}

/**
 * Resolves a 1-based scene number (`@scene:2` / `Scene 2`) to its NarrativeSceneNode & ScriptBlocks.
 */
export function getSceneByOneBasedIndex(
  project: Project,
  tree: NarrativeTree,
  sceneNumberOneBased: number
): { scene?: NarrativeSceneNode; blocks: ScriptBlock[] } {
  const scene = tree.scenes[sceneNumberOneBased - 1];
  if (!scene) return { blocks: [] };
  const idSet = new Set(scene.blockIds);
  const blocks = project.blocks.filter((b) => idSet.has(b.id));
  return { scene, blocks };
}

/**
 * Phase 2 Grounding helper: gathers long-range callbacks from distant scenes plus matching
 * research records relevant to the active prompt and target blocks.
 */
export function gatherGroundedContext(options: {
  project: Project;
  targetBlocks: ScriptBlock[];
  beforeNeighbors: ScriptBlock[];
  afterNeighbors: ScriptBlock[];
  promptText: string;
}): {
  narrativeTree: NarrativeTree;
  callbacks: ScriptBlock[];
  promptSearchHits: ScriptSearchHit[];
} {
  const { project, targetBlocks, beforeNeighbors, afterNeighbors, promptText } = options;
  const narrativeTree = buildNarrativeTree(project);

  const excludeIds = new Set<string>([
    ...targetBlocks.map((b) => b.id),
    ...beforeNeighbors.map((b) => b.id),
    ...afterNeighbors.map((b) => b.id),
  ]);

  const callbacks = findGroundedCallbacks({
    project,
    targetBlocks,
    promptText,
    excludeBlockIds: excludeIds,
    maxCallbacks: 4,
  });

  const promptSearchHits = promptText.trim()
    ? searchScriptBlocks(project, promptText, 4).filter((h) => !excludeIds.has(h.blockId))
    : [];

  return { narrativeTree, callbacks, promptSearchHits };
}
