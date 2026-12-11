import {
  AgentToolAction,
  AudioEffectConfig,
  BlockType,
  CoWriterBeatBlockDraft,
  CoWriterBeatCandidate,
  CroatianDialect,
  DubrovnikRegister,
  normalizeGeminiVoiceName,
  PersonaResearchRecord,
  ScriptBlock,
  Speaker,
  SupportedLanguage,
} from '../../types/storia';
import { StoriaStoreState } from '../../store/storeTypes';
import { getSkillById } from './skills/skillRegistry';
import { AgentSkillId } from '../../types/agent';
import { createLogger } from '../../core/logging';

const log = createLogger('agent:tools');

/**
 * Resolves a speaker reference (id, exact name, partial name, or 1-based index like "Speaker 1" / "Voditelj 2")
 * to an existing Speaker in the project.
 */
export function resolveSpeakerFromReference(
  speakers: Speaker[],
  ref?: string | null,
  fallbackSpeakerId?: string
): Speaker | undefined {
  if (speakers.length === 0) return undefined;
  if (!ref || !ref.trim()) {
    return speakers.find((s) => s.id === fallbackSpeakerId) ?? speakers[0];
  }
  const trimmed = ref.trim();
  const byId = speakers.find((s) => s.id === trimmed);
  if (byId) return byId;

  const lower = trimmed.toLowerCase();
  const byExactName = speakers.find((s) => s.name.toLowerCase() === lower);
  if (byExactName) return byExactName;

  const byPartialName = speakers.find(
    (s) =>
      s.name.toLowerCase().includes(lower) ||
      lower.includes(s.name.toLowerCase())
  );
  if (byPartialName) return byPartialName;

  const numMatch = trimmed.match(/(\d+)\s*$/);
  if (numMatch) {
    const oneBased = Math.max(1, parseInt(numMatch[1], 10));
    return speakers[(oneBased - 1) % speakers.length];
  }

  return speakers.find((s) => s.id === fallbackSpeakerId) ?? speakers[0];
}

/**
 * Resolves a target block from an explicit blockId, 1-based blockOrder, or the store's currently selected block.
 */
export function resolveTargetBlock(
  blocks: ScriptBlock[],
  selectedBlockId: string | null,
  explicitBlockId?: string,
  blockOrderOneBased?: number
): ScriptBlock | undefined {
  if (blocks.length === 0) return undefined;
  if (explicitBlockId) {
    const byId = blocks.find((b) => b.id === explicitBlockId);
    if (byId) return byId;
  }
  if (
    typeof blockOrderOneBased === 'number' &&
    blockOrderOneBased >= 1 &&
    blockOrderOneBased <= blocks.length
  ) {
    return blocks[blockOrderOneBased - 1];
  }
  if (selectedBlockId) {
    const bySelected = blocks.find((b) => b.id === selectedBlockId);
    if (bySelected) return bySelected;
  }
  return blocks[0];
}

/**
 * Executes a list of AgentToolAction objects against the Storia store (backed by atomic CompositeCommand Undo/Redo).
 * Returns the updated list of actions with `applied: true` and resolved target IDs.
 */
export function executeStudioToolActions(
  getStore: () => StoriaStoreState,
  actions: AgentToolAction[]
): AgentToolAction[] {
  const executed: AgentToolAction[] = [];
  if (actions.length === 0) return executed;

  const groupDescription =
    actions.length === 1
      ? actions[0].summary || `Agent tool: ${actions[0].tool}`
      : `Agent batch (${actions.length} operations)`;

  const runAll = () => {
    for (const action of actions) {
      const state = getStore();
      const { project, selectedBlockId, selectedTextRange } = state;
      const payload = action.payload ?? {};

      try {
        switch (action.tool) {
        case 'update_block': {
          const target = resolveTargetBlock(
            project.blocks,
            selectedBlockId,
            action.targetBlockId || (payload.blockId as string | undefined),
            typeof payload.blockNumber === 'number'
              ? payload.blockNumber
              : undefined
          );
          if (!target) break;

          const patch: Partial<ScriptBlock> = {};
          if (typeof payload.text === 'string' && payload.text.trim().length > 0) {
            patch.text = payload.text.trim();
          }
          if (typeof payload.directorNotes === 'string') {
            patch.directorNotes = payload.directorNotes.trim();
          }
          if (
            payload.type === 'dialogue' ||
            payload.type === 'narration' ||
            payload.type === 'sound_effect' ||
            payload.type === 'direction'
          ) {
            patch.type = payload.type;
          }
          if (typeof payload.speakerId === 'string' || typeof payload.speakerName === 'string') {
            const spk = resolveSpeakerFromReference(
              project.speakers,
              (payload.speakerId as string) || (payload.speakerName as string),
              target.speakerId
            );
            if (spk) {
              patch.speakerId = spk.id;
            }
          }
          if (typeof payload.pauseAfterMs === 'number') {
            patch.pauseAfterMs = Math.max(50, Math.min(5000, payload.pauseAfterMs));
          }

          state.updateBlock(target.id, patch);
          executed.push({
            ...action,
            targetBlockId: target.id,
            applied: true,
          });
          break;
        }

        case 'replace_selected_text': {
          const target = resolveTargetBlock(
            project.blocks,
            selectedBlockId,
            action.targetBlockId || (payload.blockId as string | undefined)
          );
          if (!target) break;

          const replacementText = String(payload.replacementText ?? payload.text ?? '').trim();
          if (!replacementText) break;

          const originalText = target.text;
          let nextText = originalText;

          const activeSelection =
            selectedTextRange && selectedTextRange.blockId === target.id
              ? selectedTextRange
              : null;

          const targetSubstring =
            (typeof payload.selectedText === 'string' && payload.selectedText) ||
            activeSelection?.selectedText ||
            '';

          if (
            activeSelection &&
            activeSelection.startOffset >= 0 &&
            activeSelection.endOffset <= originalText.length &&
            activeSelection.endOffset > activeSelection.startOffset
          ) {
            nextText =
              originalText.slice(0, activeSelection.startOffset) +
              replacementText +
              originalText.slice(activeSelection.endOffset);
          } else if (targetSubstring && originalText.includes(targetSubstring)) {
            nextText = originalText.replace(targetSubstring, replacementText);
          } else {
            nextText = replacementText;
          }

          const patch: Partial<ScriptBlock> = { text: nextText };
          if (typeof payload.directorNotes === 'string' && payload.directorNotes.trim()) {
            patch.directorNotes = payload.directorNotes.trim();
          }

          state.updateBlock(target.id, patch);
          state.setSelectedTextRange(null);

          executed.push({
            ...action,
            targetBlockId: target.id,
            applied: true,
          });
          break;
        }

        case 'insert_blocks': {
          const rawBlocks = Array.isArray(payload.blocks) ? payload.blocks : [];
          if (rawBlocks.length === 0) break;

          const position = payload.position === 'before' ? 'before' : 'after';
          const anchorBlock = resolveTargetBlock(
            project.blocks,
            selectedBlockId,
            action.targetBlockId || (payload.afterBlockId as string | undefined),
            typeof payload.blockNumber === 'number'
              ? payload.blockNumber
              : undefined
          );

          const drafts: CoWriterBeatBlockDraft[] = rawBlocks
            .filter((b) => b && typeof (b as { text?: unknown }).text === 'string')
            .map((b) => {
              const item = b as Record<string, unknown>;
              const rawType = String(item.type || 'dialogue');
              const bType: BlockType =
                rawType === 'narration' ||
                rawType === 'sound_effect' ||
                rawType === 'direction'
                  ? rawType
                  : 'dialogue';
              const spk =
                bType === 'dialogue' || bType === 'narration'
                  ? resolveSpeakerFromReference(
                      project.speakers,
                      String(item.speakerId || item.speakerName || ''),
                      anchorBlock?.speakerId ?? project.speakers[0]?.id
                    )
                  : undefined;

              return {
                type: bType,
                speakerId: spk?.id,
                text: String(item.text).trim(),
                directorNotes:
                  typeof item.directorNotes === 'string'
                    ? item.directorNotes.trim()
                    : 'prirodno / natural',
                pauseAfterMs: Number(item.pauseAfterMs) || 450,
              };
            });

          if (drafts.length === 0) break;

          if (position === 'before' && anchorBlock) {
            const anchorIdx = project.blocks.findIndex((b) => b.id === anchorBlock.id);
            if (anchorIdx === 0) {
              // Insert after block 0, then move block 0 below the newly inserted blocks
              const insertedIds = state.insertSceneBeatBlocks(drafts, anchorBlock.id);
              for (let i = 0; i < insertedIds.length; i++) {
                getStore().moveBlockRelative(anchorBlock.id, 'down');
              }
            } else {
              const prevBlock = project.blocks[anchorIdx - 1];
              state.insertSceneBeatBlocks(drafts, prevBlock?.id);
            }
          } else {
            state.insertSceneBeatBlocks(drafts, anchorBlock?.id);
          }

          executed.push({
            ...action,
            targetBlockId: anchorBlock?.id,
            applied: true,
          });
          break;
        }

        case 'split_block': {
          const target = resolveTargetBlock(
            project.blocks,
            selectedBlockId,
            action.targetBlockId || (payload.blockId as string | undefined)
          );
          if (!target) break;

          const rawParts = Array.isArray(payload.blocks) ? payload.blocks : [];
          if (rawParts.length < 2) break;

          const normalizedParts = rawParts
            .filter((p) => p && typeof (p as { text?: unknown }).text === 'string')
            .map((p, idx) => {
              const item = p as Record<string, unknown>;
              const rawType = String(item.type || target.type || 'dialogue');
              const bType: BlockType =
                rawType === 'narration' ||
                rawType === 'sound_effect' ||
                rawType === 'direction'
                  ? rawType
                  : 'dialogue';
              const fallbackSpk =
                project.speakers[idx % project.speakers.length]?.id ?? target.speakerId;
              const spk =
                bType === 'dialogue' || bType === 'narration'
                  ? resolveSpeakerFromReference(
                      project.speakers,
                      String(item.speakerId || item.speakerName || ''),
                      fallbackSpk
                    )
                  : undefined;

              return {
                type: bType,
                speakerId: spk?.id,
                text: String(item.text).trim(),
                directorNotes:
                  typeof item.directorNotes === 'string'
                    ? item.directorNotes.trim()
                    : target.directorNotes || 'prirodno / natural',
                pauseAfterMs: Number(item.pauseAfterMs) || 400,
              };
            });

          if (normalizedParts.length < 2) break;

          const first = normalizedParts[0];
          state.updateBlock(target.id, {
            type: first.type,
            speakerId: first.speakerId,
            text: first.text,
            directorNotes: first.directorNotes,
            pauseAfterMs: first.pauseAfterMs,
          });

          state.insertSceneBeatBlocks(normalizedParts.slice(1), target.id);
          executed.push({
            ...action,
            targetBlockId: target.id,
            applied: true,
          });
          break;
        }

        case 'delete_block': {
          const target = resolveTargetBlock(
            project.blocks,
            selectedBlockId,
            action.targetBlockId || (payload.blockId as string | undefined),
            typeof payload.blockNumber === 'number'
              ? payload.blockNumber
              : undefined
          );
          if (!target || project.blocks.length <= 1) break;
          state.deleteBlock(target.id);
          executed.push({
            ...action,
            targetBlockId: target.id,
            applied: true,
          });
          break;
        }

        case 'move_block': {
          const target = resolveTargetBlock(
            project.blocks,
            selectedBlockId,
            action.targetBlockId || (payload.blockId as string | undefined),
            typeof payload.blockNumber === 'number'
              ? payload.blockNumber
              : undefined
          );
          if (!target) break;
          const direction = payload.direction === 'up' ? 'up' : 'down';
          state.moveBlockRelative(target.id, direction);
          executed.push({
            ...action,
            targetBlockId: target.id,
            applied: true,
          });
          break;
        }

        case 'batch_update_blocks': {
          const updates = Array.isArray(payload.updates) ? payload.updates : [];
          for (const rawUpd of updates) {
            const u = rawUpd as Record<string, unknown>;
            const blk = resolveTargetBlock(
              getStore().project.blocks,
              selectedBlockId,
              typeof u.blockId === 'string' ? u.blockId : undefined,
              typeof u.blockNumber === 'number' ? u.blockNumber : undefined
            );
            if (blk) {
              const patch: Partial<ScriptBlock> = {};
              if (typeof u.text === 'string' && u.text.trim()) {
                patch.text = u.text.trim();
              }
              if (typeof u.directorNotes === 'string') {
                patch.directorNotes = u.directorNotes.trim();
              }
              if (typeof u.pauseAfterMs === 'number') {
                patch.pauseAfterMs = Math.max(50, Math.min(5000, Math.round(u.pauseAfterMs)));
              }
              getStore().updateBlock(blk.id, patch);
            }
          }
          executed.push({
            ...action,
            applied: true,
          });
          break;
        }

        case 'update_speaker': {
          const spk = resolveSpeakerFromReference(
            project.speakers,
            action.targetSpeakerId ||
              (payload.speakerId as string | undefined) ||
              (payload.speakerName as string | undefined),
            project.blocks.find((b) => b.id === selectedBlockId)?.speakerId
          );
          if (!spk) break;

          const nextSpeaker: Speaker = JSON.parse(JSON.stringify(spk)) as Speaker;
          if (typeof payload.name === 'string' && payload.name.trim()) {
            nextSpeaker.name = payload.name.trim();
          }
          if (typeof payload.personaPrompt === 'string' && payload.personaPrompt.trim()) {
            nextSpeaker.personaPrompt = payload.personaPrompt.trim();
          }
          if (typeof payload.actingNotes === 'string' && payload.actingNotes.trim()) {
            nextSpeaker.actingNotes = payload.actingNotes.trim();
          }
          if (typeof payload.stylePrompt === 'string' && payload.stylePrompt.trim()) {
            nextSpeaker.voice.stylePrompt = payload.stylePrompt.trim();
          }
          if (typeof payload.baseVoice === 'string' && payload.baseVoice.trim()) {
            nextSpeaker.voice.baseVoice = normalizeGeminiVoiceName(
              payload.baseVoice,
              nextSpeaker.gender
            );
          }
          if (typeof payload.speakingRate === 'number') {
            nextSpeaker.voice.speakingRate = Math.max(
              0.5,
              Math.min(2.0, payload.speakingRate)
            );
          }
          if (typeof payload.pitchAdjustment === 'number') {
            nextSpeaker.voice.pitchAdjustment = Math.max(
              -10,
              Math.min(10, Math.round(payload.pitchAdjustment))
            );
          }
          if (typeof payload.lowShelfGainDb === 'number' && nextSpeaker.voice.acoustics.biquadEq) {
            nextSpeaker.voice.acoustics.biquadEq.lowShelfGainDb = payload.lowShelfGainDb;
          }
          if (typeof payload.midPeakGainDb === 'number' && nextSpeaker.voice.acoustics.biquadEq) {
            nextSpeaker.voice.acoustics.biquadEq.midPeakGainDb = payload.midPeakGainDb;
          }
          if (typeof payload.highShelfGainDb === 'number' && nextSpeaker.voice.acoustics.biquadEq) {
            nextSpeaker.voice.acoustics.biquadEq.highShelfGainDb = payload.highShelfGainDb;
          }

          state.updateSpeaker(nextSpeaker);
          executed.push({
            ...action,
            targetSpeakerId: nextSpeaker.id,
            applied: true,
          });
          break;
        }

        case 'update_episode_metadata': {
          state.updateProjectProperties({
            title: typeof payload.title === 'string' ? payload.title : undefined,
            description:
              typeof payload.description === 'string' ? payload.description : undefined,
            genre: typeof payload.genre === 'string' ? payload.genre : undefined,
            targetWpm:
              typeof payload.targetWpm === 'number' ? payload.targetWpm : undefined,
            defaultLanguage:
              payload.defaultLanguage === 'hr' || payload.defaultLanguage === 'en'
                ? (payload.defaultLanguage as SupportedLanguage)
                : undefined,
            dialect:
              payload.dialect === 'dubrovnik' || payload.dialect === 'standard'
                ? (payload.dialect as CroatianDialect)
                : undefined,
            dubrovnikRegister:
              payload.dubrovnikRegister === 'classical' ||
              payload.dubrovnikRegister === 'traditional' ||
              payload.dubrovnikRegister === 'contemporary'
                ? (payload.dubrovnikRegister as DubrovnikRegister)
                : undefined,
          });
          executed.push({
            ...action,
            applied: true,
          });
          break;
        }

        case 'batch_delete_blocks': {
          const ids = Array.isArray(payload.blockIds)
            ? (payload.blockIds as string[])
            : [];
          for (const id of ids) {
            if (getStore().project.blocks.length <= 1) break;
            getStore().deleteBlock(id);
          }
          executed.push({ ...action, applied: true });
          break;
        }

        case 'create_speaker': {
          const created = state.addSpeaker({
            name: typeof payload.name === 'string' ? payload.name : undefined,
            gender:
              payload.gender === 'female' ||
              payload.gender === 'male' ||
              payload.gender === 'non-binary' ||
              payload.gender === 'neutral'
                ? payload.gender
                : 'neutral',
            age: typeof payload.age === 'string' ? payload.age : '30s',
            personaPrompt:
              typeof payload.personaPrompt === 'string'
                ? payload.personaPrompt
                : undefined,
            actingNotes:
              typeof payload.actingNotes === 'string'
                ? payload.actingNotes
                : undefined,
          });
          executed.push({
            ...action,
            targetSpeakerId: created.id,
            applied: true,
          });
          break;
        }

        case 'update_speaker_dsp': {
          const spk = resolveSpeakerFromReference(
            project.speakers,
            action.targetSpeakerId ||
              (payload.speakerId as string | undefined) ||
              (payload.speakerName as string | undefined),
            project.blocks.find((b) => b.id === selectedBlockId)?.speakerId
          );
          if (!spk) break;
          const nextSpeaker: Speaker = JSON.parse(JSON.stringify(spk)) as Speaker;
          if (Array.isArray(payload.effectStack)) {
            nextSpeaker.voice.acoustics.effectStack =
              payload.effectStack as AudioEffectConfig[];
          }
          if (typeof payload.baseVoice === 'string') {
            nextSpeaker.voice.baseVoice = normalizeGeminiVoiceName(
              payload.baseVoice,
              nextSpeaker.gender
            );
          }
          if (typeof payload.stylePrompt === 'string') {
            nextSpeaker.voice.stylePrompt = payload.stylePrompt;
          }
          if (typeof payload.speakingRate === 'number') {
            nextSpeaker.voice.speakingRate = Math.max(
              0.5,
              Math.min(2.0, payload.speakingRate)
            );
          }
          if (typeof payload.pitchAdjustment === 'number') {
            nextSpeaker.voice.pitchAdjustment = Math.max(
              -10,
              Math.min(10, Math.round(payload.pitchAdjustment))
            );
          }
          state.updateSpeaker(nextSpeaker);
          executed.push({
            ...action,
            targetSpeakerId: nextSpeaker.id,
            applied: true,
          });
          break;
        }

        case 'load_full_episode': {
          if (payload.beat && typeof payload.beat === 'object') {
            state.loadCoWriterBeatAsEpisode(payload.beat as CoWriterBeatCandidate);
            executed.push({ ...action, applied: true });
          }
          break;
        }

        case 'add_research_note': {
          if (payload.record && typeof payload.record === 'object') {
            state.addResearchRecord(payload.record as PersonaResearchRecord);
            executed.push({ ...action, applied: true });
          }
          break;
        }

        case 'merge_blocks': {
          const rawIds = Array.isArray(payload.blockIds)
            ? (payload.blockIds as string[])
            : [];
          const blocksToMerge = rawIds
            .map((id) => getStore().project.blocks.find((b) => b.id === id))
            .filter((b): b is ScriptBlock => Boolean(b))
            .sort((a, b) => a.order - b.order);
          if (blocksToMerge.length < 2) break;

          const primary = blocksToMerge[0];
          const separator =
            typeof payload.separator === 'string' ? payload.separator : ' ';
          const mergedText =
            typeof payload.text === 'string' && payload.text.trim()
              ? payload.text.trim()
              : blocksToMerge.map((b) => b.text.trim()).filter(Boolean).join(separator);
          const mergedNotes =
            typeof payload.directorNotes === 'string'
              ? payload.directorNotes.trim()
              : primary.directorNotes;
          const trailingPause = blocksToMerge[blocksToMerge.length - 1].pauseAfterMs;

          getStore().updateBlock(primary.id, {
            text: mergedText,
            directorNotes: mergedNotes,
            pauseAfterMs: trailingPause,
          });
          for (const extra of blocksToMerge.slice(1)) {
            if (getStore().project.blocks.length > 1) {
              getStore().deleteBlock(extra.id);
            }
          }
          executed.push({
            ...action,
            targetBlockId: primary.id,
            applied: true,
          });
          break;
        }

        case 'reorder_blocks': {
          const orderedIds = Array.isArray(payload.blockIds)
            ? (payload.blockIds as string[])
            : [];
          if (orderedIds.length < 2) break;
          // Move each target block into its requested relative sequence cleanly via store reorder
          for (let targetIdx = 0; targetIdx < orderedIds.length; targetIdx++) {
            const bid = orderedIds[targetIdx];
            const curBlocks = getStore().project.blocks;
            const curIdx = curBlocks.findIndex((b) => b.id === bid);
            if (curIdx < 0 || curIdx === targetIdx) continue;
            if (typeof getStore().reorderBlocks === 'function') {
              getStore().reorderBlocks(curIdx, targetIdx);
            } else {
              const dir = curIdx > targetIdx ? 'up' : 'down';
              const steps = Math.abs(curIdx - targetIdx);
              for (let s = 0; s < steps; s++) {
                getStore().moveBlockRelative(bid, dir);
              }
            }
          }
          executed.push({ ...action, applied: true });
          break;
        }

        case 'assign_speaker_to_blocks': {
          const spk = resolveSpeakerFromReference(
            project.speakers,
            action.targetSpeakerId ||
              (payload.speakerId as string | undefined) ||
              (payload.speakerName as string | undefined)
          );
          const ids = Array.isArray(payload.blockIds)
            ? (payload.blockIds as string[])
            : [];
          if (!spk || ids.length === 0) break;
          for (const id of ids) {
            const blk = getStore().project.blocks.find((b) => b.id === id);
            if (blk && (blk.type === 'dialogue' || blk.type === 'narration')) {
              getStore().updateBlock(blk.id, { speakerId: spk.id });
            }
          }
          executed.push({
            ...action,
            targetSpeakerId: spk.id,
            applied: true,
          });
          break;
        }

        case 'update_sfx_block': {
          const target = resolveTargetBlock(
            project.blocks,
            selectedBlockId,
            action.targetBlockId || (payload.blockId as string | undefined),
            typeof payload.blockNumber === 'number' ? payload.blockNumber : undefined
          );
          if (!target) break;
          const patch: Partial<ScriptBlock> = { type: 'sound_effect' };
          if (typeof payload.text === 'string' && payload.text.trim()) {
            patch.text = payload.text.trim();
          }
          if (typeof payload.sfxPrompt === 'string') {
            patch.sfxPrompt = payload.sfxPrompt.trim();
          }
          if (typeof payload.sfxNegativePrompt === 'string') {
            patch.sfxNegativePrompt = payload.sfxNegativePrompt.trim();
          }
          if (typeof payload.sfxCategory === 'string') {
            patch.sfxCategory = payload.sfxCategory as ScriptBlock['sfxCategory'];
          }
          if (typeof payload.sfxDurationSec === 'number') {
            patch.sfxDurationSec = Math.max(0.5, Math.min(20, payload.sfxDurationSec));
          }
          if (typeof payload.sfxIntensity === 'number') {
            patch.sfxIntensity = Math.max(0.1, Math.min(1.0, payload.sfxIntensity));
          }
          if (typeof payload.directorNotes === 'string') {
            patch.directorNotes = payload.directorNotes.trim();
          }
          if (typeof payload.pauseAfterMs === 'number') {
            patch.pauseAfterMs = Math.max(50, Math.min(5000, Math.round(payload.pauseAfterMs)));
          }
          state.updateBlock(target.id, patch);
          executed.push({
            ...action,
            targetBlockId: target.id,
            applied: true,
          });
          break;
        }

        case 'apply_scene_pacing': {
          const updates = Array.isArray(payload.updates)
            ? (payload.updates as Array<{
                blockId?: string;
                blockNumber?: number;
                pauseAfterMs?: number;
                directorNotes?: string;
              }>)
            : [];
          for (const u of updates) {
            const blk = resolveTargetBlock(
              getStore().project.blocks,
              selectedBlockId,
              u.blockId,
              u.blockNumber
            );
            if (!blk) continue;
            const patch: Partial<ScriptBlock> = {};
            if (typeof u.pauseAfterMs === 'number') {
              patch.pauseAfterMs = Math.max(80, Math.min(3000, Math.round(u.pauseAfterMs)));
            }
            if (typeof u.directorNotes === 'string' && u.directorNotes.trim()) {
              patch.directorNotes = u.directorNotes.trim();
            }
            if (Object.keys(patch).length > 0) {
              getStore().updateBlock(blk.id, patch);
            }
          }
          executed.push({ ...action, applied: true });
          break;
        }

        case 'reconcile_cast': {
          const members = Array.isArray(payload.members)
            ? (payload.members as Array<Record<string, unknown>>)
            : [];
          for (const m of members) {
            const name = typeof m.name === 'string' ? m.name.trim() : '';
            if (!name) continue;
            const existing =
              (typeof m.matchedExistingSpeakerId === 'string'
                ? getStore().project.speakers.find(
                    (s) => s.id === m.matchedExistingSpeakerId
                  )
                : undefined) ??
              getStore().project.speakers.find(
                (s) => s.name.toLowerCase() === name.toLowerCase()
              );

            if (existing) {
              const updated: Speaker = JSON.parse(JSON.stringify(existing)) as Speaker;
              if (typeof m.personaPrompt === 'string' && m.personaPrompt.trim()) {
                updated.personaPrompt = m.personaPrompt.trim();
              }
              if (typeof m.actingNotes === 'string' && m.actingNotes.trim()) {
                updated.actingNotes = m.actingNotes.trim();
              }
              if (typeof m.baseVoice === 'string' && m.baseVoice.trim()) {
                updated.voice.baseVoice = normalizeGeminiVoiceName(
                  m.baseVoice,
                  updated.gender
                );
              }
              if (typeof m.stylePrompt === 'string' && m.stylePrompt.trim()) {
                updated.voice.stylePrompt = m.stylePrompt.trim();
              }
              if (typeof m.speakingRate === 'number') {
                updated.voice.speakingRate = Math.max(0.5, Math.min(2.0, m.speakingRate));
              }
              if (typeof m.pitchAdjustment === 'number') {
                updated.voice.pitchAdjustment = Math.max(
                  -10,
                  Math.min(10, Math.round(m.pitchAdjustment))
                );
              }
              getStore().updateSpeaker(updated);
            } else {
              const validGender =
                m.gender === 'female' ||
                m.gender === 'male' ||
                m.gender === 'non-binary' ||
                m.gender === 'neutral' ||
                m.gender === 'other'
                  ? m.gender
                  : 'neutral';
              const created = getStore().addSpeaker({
                name,
                gender: validGender,
                age: typeof m.age === 'string' ? m.age : '30s',
                personaPrompt:
                  typeof m.personaPrompt === 'string' ? m.personaPrompt : undefined,
                actingNotes:
                  typeof m.actingNotes === 'string' ? m.actingNotes : undefined,
              });
              if (
                typeof m.baseVoice === 'string' ||
                typeof m.stylePrompt === 'string' ||
                typeof m.speakingRate === 'number' ||
                typeof m.pitchAdjustment === 'number'
              ) {
                const enriched: Speaker = JSON.parse(JSON.stringify(created)) as Speaker;
                if (typeof m.baseVoice === 'string' && m.baseVoice.trim()) {
                  enriched.voice.baseVoice = normalizeGeminiVoiceName(
                    m.baseVoice,
                    enriched.gender
                  );
                }
                if (typeof m.stylePrompt === 'string' && m.stylePrompt.trim()) {
                  enriched.voice.stylePrompt = m.stylePrompt.trim();
                }
                if (typeof m.speakingRate === 'number') {
                  enriched.voice.speakingRate = Math.max(0.5, Math.min(2.0, m.speakingRate));
                }
                if (typeof m.pitchAdjustment === 'number') {
                  enriched.voice.pitchAdjustment = Math.max(
                    -10,
                    Math.min(10, Math.round(m.pitchAdjustment))
                  );
                }
                if (
                  enriched.voice.acoustics.biquadEq &&
                  (typeof m.lowShelfGainDb === 'number' ||
                    typeof m.midPeakGainDb === 'number' ||
                    typeof m.highShelfGainDb === 'number')
                ) {
                  if (typeof m.lowShelfGainDb === 'number') {
                    enriched.voice.acoustics.biquadEq.lowShelfGainDb = m.lowShelfGainDb;
                  }
                  if (typeof m.midPeakGainDb === 'number') {
                    enriched.voice.acoustics.biquadEq.midPeakGainDb = m.midPeakGainDb;
                  }
                  if (typeof m.highShelfGainDb === 'number') {
                    enriched.voice.acoustics.biquadEq.highShelfGainDb = m.highShelfGainDb;
                  }
                }
                getStore().updateSpeaker(enriched);
              }
            }
          }
          executed.push({ ...action, applied: true });
          break;
        }

        case 'invoke_skill': {
          const skillId = payload.skillId as AgentSkillId | undefined;
          const skill = skillId ? getSkillById(skillId) : undefined;
          if (!skill) break;
          if (payload.switchCompartment === true) {
            state.setActiveCompartment(skill.compartment);
          }
          if (typeof payload.instruction === 'string' && payload.instruction.trim()) {
            state.stagePromptText(
              `${skill.slashCommand} ${payload.instruction.trim()}`,
              'replace'
            );
          }
          executed.push({
            ...action,
            summary: action.summary || `Delegated to skill ${skill.id}`,
            applied: true,
          });
          break;
        }
      }
    } catch (err) {
      log.warn(`Tool action ${action.tool} failed`, err, { tool: action.tool });
      executed.push({ ...action, applied: false });
    }
  }
  };

  const historyManager = getStore().historyManager;
  if (historyManager && typeof historyManager.runAtomicGroup === 'function') {
    historyManager.runAtomicGroup(groupDescription, runAll);
  } else {
    runAll();
  }

  return executed;
}
