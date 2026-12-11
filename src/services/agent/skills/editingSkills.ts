import { AgentOperationCard, AgentSkillDefinition } from '../../../types/agent';
import { SupportedLanguage } from '../../../types/storia';
import {
  DEFAULT_DOCTOR_DIRECTION,
  doctorDialogueBlock,
  doctorDialogueSequence,
} from '../scriptDoctorAgent';
import {
  adaptBlockBilingually,
  adaptDialogueSequence,
} from '../bilingualAdapterAgent';
import { runStoryAuditWithAi } from '../storyAuditAgent';
import { recordBlackboardFinding } from '../agentBlackboard';
import { defineSkill, hasLiveKey, makeCardId, makeTool } from './skillHelpers';

export const EDITING_SKILLS: readonly AgentSkillDefinition[] = [
  defineSkill({
    id: 'script_doctor',
    compartment: 'dialogue_doctor',
    slashCommand: '/doctor',
    labelEn: 'Script Doctor',
    labelHr: 'Dijaloški Doktor',
    descriptionEn:
      'Polish spoken cadence, breath pacing, and vocal direction for 1 block, multi-selected blocks (auto Split-and-Fuse), or the entire episode.',
    descriptionHr:
      'Polira govorni ritam, dah i glumačke upute za 1 blok, više blokova (automatski Split-and-Fuse) ili cijelu epizodu.',
    supportedScopes: ['selection', 'multi_block', 'full_episode'],
    allowedTools: [
      'update_block',
      'replace_selected_text',
      'batch_update_blocks',
      'apply_scene_pacing',
      'merge_blocks',
    ],
    capabilities: { supportsChunking: true, readsStoryTree: true, mutatesScript: true },
    buildPromptFragment: () =>
      'SKILL [script_doctor]: Tighten spoken rhythm, deepen subtext, calibrate pauseAfterMs & directorNotes across single or multi-block sequences with Split-and-Fuse continuity.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? [
            ctx.selectedBlocks.length > 1
              ? `Ispoliraj svih ${ctx.selectedBlocks.length} označenih blokova`
              : 'Predloži 3 verzije poliranja',
            'Skrati za brži govorni ritam',
            'Promijeni glumačku uputu u šapat',
          ]
        : [
            ctx.selectedBlocks.length > 1
              ? `Batch-polish all ${ctx.selectedBlocks.length} selected blocks`
              : 'Generate 3 polish options',
            'Tighten spoken rhythm',
            'Set delivery cue to whispered',
          ],
    execute: async (ctx, instruction, runtime) => {
      const targetBlocks =
        ctx.includeFullEpisode
          ? ctx.project.blocks.filter(
              (b) => b.type === 'dialogue' || b.type === 'narration'
            )
          : ctx.selectedBlocks.length > 0
            ? ctx.selectedBlocks
            : ctx.activeBlock
              ? [ctx.activeBlock]
              : [];

      // Holistic multi-block or whole-episode Split-and-Fuse sequence polish
      if (targetBlocks.length > 1) {
        const direction = ctx.conversation.doctorDirection ?? DEFAULT_DOCTOR_DIRECTION;
        const seqResult = await doctorDialogueSequence({
          selectedBlocks: targetBlocks,
          allBlocks: ctx.project.blocks,
          project: ctx.project,
          beforeNeighbors: ctx.beforeNeighbors,
          afterNeighbors: ctx.afterNeighbors,
          speakers: ctx.project.speakers,
          language: ctx.language,
          direction,
          customInstruction: instruction,
          researchNotes: ctx.researchNotes,
          episodeTitle: ctx.project.title,
          episodeGenre: ctx.project.metadata?.genre,
          dialect: ctx.dialect,
          dubrovnikRegister: ctx.dubrovnikRegister,
          apiKey: runtime?.apiKey ?? null,
          modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
          fetchImpl: runtime?.fetchImpl,
          abortSignal: runtime?.abortSignal,
          blackboard: runtime?.blackboard,
          onProgress: runtime?.onProgress,
        });

        const updates = seqResult.diffs.map((d) => ({
          blockId: d.blockId,
          text: d.afterText,
          directorNotes: d.afterDirectorNotes,
          pauseAfterMs: d.afterPauseMs,
        }));

        recordBlackboardFinding(runtime?.blackboard, seqResult.arcSummary);

        const diffCard: AgentOperationCard = {
          id: makeCardId('seq_doctor'),
          kind: 'doctor_sequence_diff',
          skillId: 'script_doctor',
          title:
            ctx.language === 'hr'
              ? `Dinamika niza (${targetBlocks.length} blokova${(seqResult.chunksProcessed ?? 1) > 1 ? ` • ${seqResult.chunksProcessed} koraka` : ''})`
              : `Sequence Dynamic (${targetBlocks.length} blocks${(seqResult.chunksProcessed ?? 1) > 1 ? ` • ${seqResult.chunksProcessed} chunks` : ''})`,
          status: 'proposed',
          data: { sequenceDiff: seqResult },
        };

        return {
          reply: seqResult.arcSummary,
          invokedSkills: ['script_doctor'],
          executionSource: seqResult.executionSource,
          modelUsed: seqResult.modelUsed,
          fallbackReason: seqResult.fallbackReason,
          tokenUsage: seqResult.tokenUsage,
          toolActions: [
            makeTool(
              'batch_update_blocks',
              ctx.language === 'hr'
                ? `Skupno usklađeno ${updates.length} blokova (${direction.tone})`
                : `Sequence-polished ${updates.length} blocks (${direction.tone})`,
              { updates }
            ),
          ],
          operationCards: [diffCard],
          suggestedFollowUps:
            ctx.language === 'hr'
              ? ['/dubrovnik Prilagodi ove blokove dubrovačkom', '/cowrite Dodaj nastavak']
              : ['/adapt Translate selected blocks', '/cowrite Continue scene'],
        };
      }

      const blk = targetBlocks[0];
      if (!blk) {
        return {
          reply:
            ctx.language === 'hr'
              ? 'Nema odabranog bloka za poliranje.'
              : 'No block selected to polish.',
          invokedSkills: ['script_doctor'],
          toolActions: [],
          operationCards: [],
          suggestedFollowUps: [],
        };
      }

      const live = hasLiveKey(runtime);
      const spk = ctx.project.speakers.find((s) => s.id === blk.speakerId);
      const doctorOptions = await doctorDialogueBlock({
        block: blk,
        speaker: spk,
        targetWpm: ctx.project.metadata?.targetWpm ?? 140,
        language: ctx.language,
        dialect: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        direction: ctx.conversation.doctorDirection ?? DEFAULT_DOCTOR_DIRECTION,
        precedingBlocks: ctx.beforeNeighbors,
        followingBlocks: ctx.afterNeighbors,
        researchNotes: ctx.researchNotes,
        selectedText: ctx.selectedTextRange?.selectedText,
        customInstruction: instruction,
        apiKey: runtime?.apiKey ?? null,
        modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
      });

      return {
        reply:
          ctx.language === 'hr'
            ? `Pripremio sam ${doctorOptions.length} varijante poliranja za blok #${blk.order + 1}. Klikni "Primijeni" na željenu verziju.`
            : `Prepared ${doctorOptions.length} polish variants for block #${blk.order + 1}. Click Apply on your preferred version.`,
        invokedSkills: ['script_doctor'],
        toolActions: [],
        executionSource: live ? 'gemini_live' : 'local_fallback',
        modelUsed: live ? (runtime?.modelId ?? ctx.project.aiSettings.textModel) : undefined,
        operationCards: [
          {
            id: makeCardId('doctor'),
            kind: 'doctor_options',
            skillId: 'script_doctor',
            title: `Script Doctor (#${blk.order + 1})`,
            status: 'proposed',
            targetBlockId: blk.id,
            data: { doctorOptions },
          },
        ],
        suggestedFollowUps:
          ctx.language === 'hr'
            ? ['Promijeni ton u šapat', 'Podijeli u dvije replike']
            : ['Make delivery whispered', 'Split into two turns'],
      };
    },
  }),

  defineSkill({
    id: 'bilingual_adapter',
    compartment: 'bilingual_adapter',
    slashCommand: '/adapt',
    labelEn: 'Bilingual Adapter',
    labelHr: 'Dvojezični Adapter',
    descriptionEn:
      'Culturally & grammatically adapt 1 block, multi-selected blocks (Split-and-Fuse with glossary), or the full episode between EN and HR.',
    descriptionHr:
      'Kulturološki i gramatički prilagođava 1 blok, više blokova (Split-and-Fuse s glosarom) ili cijelu epizodu između EN i HR.',
    supportedScopes: ['selection', 'multi_block', 'full_episode'],
    allowedTools: ['update_block', 'replace_selected_text', 'batch_update_blocks'],
    capabilities: { supportsChunking: true, readsStoryTree: true, mutatesScript: true },
    buildPromptFragment: () =>
      'SKILL [bilingual_adapter]: Translate EN <-> HR preserving speaker & addressee gender morphology (-o vs -la), spoken idioms, and consistent terminology across scenes.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? [
            'Prevedi odabrano na engleski',
            'Prilagodi dubrovačkom govoru',
            'Prilagodi cijelu epizodu',
          ]
        : [
            'Translate selection to Croatian',
            'Adapt to Dubrovnik dialect',
            'Translate to English',
          ],
    execute: async (ctx, instruction, runtime) => {
      const lower = instruction.toLowerCase();
      const targetLang: SupportedLanguage =
        /\b(en|english|englesk)\b/i.test(lower)
          ? 'en'
          : /\b(hr|croatian|hrvatsk|dubrovnik|dubrovačk)\b/i.test(lower)
            ? 'hr'
            : (ctx.conversation.targetAdaptationLang ?? (ctx.language === 'hr' ? 'en' : 'hr'));
      const sourceLang: SupportedLanguage = targetLang === 'en' ? 'hr' : 'en';
      const wantsDubrovnik = /dubrovnik|dubrovačk|raguz/i.test(lower);

      const targetBlocks = ctx.includeFullEpisode
        ? ctx.project.blocks.filter(
            (b) => b.type === 'dialogue' || b.type === 'narration'
          )
        : ctx.selectedBlocks.length > 0
          ? ctx.selectedBlocks
          : ctx.activeBlock
            ? [ctx.activeBlock]
            : [];

      if (targetBlocks.length > 1) {
        const seqRes = await adaptDialogueSequence({
          project: ctx.project,
          selectedBlocks: targetBlocks,
          sourceLang,
          targetLang,
          dialect: wantsDubrovnik ? 'dubrovnik' : ctx.dialect,
          dubrovnikRegister: ctx.dubrovnikRegister,
          customInstruction: instruction,
          apiKey: runtime?.apiKey ?? null,
          modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
          fetchImpl: runtime?.fetchImpl,
          abortSignal: runtime?.abortSignal,
          blackboard: runtime?.blackboard,
          onProgress: runtime?.onProgress,
        });

        const updates = seqRes.diffs.map((d) => ({
          blockId: d.blockId,
          text: d.afterText,
          directorNotes: d.afterDirectorNotes,
        }));

        const seqCard: AgentOperationCard = {
          id: makeCardId('bi_seq'),
          kind: 'bilingual_sequence_diff',
          skillId: wantsDubrovnik ? 'dubrovnik_dialect' : 'bilingual_adapter',
          title: `${sourceLang.toUpperCase()} → ${targetLang.toUpperCase()} (${seqRes.diffs.length} ${ctx.language === 'hr' ? 'blokova' : 'blocks'})`,
          status: 'proposed',
          data: { bilingualSequenceDiff: seqRes },
        };

        return {
          reply: seqRes.summary,
          invokedSkills: wantsDubrovnik
            ? ['bilingual_adapter', 'dubrovnik_dialect']
            : ['bilingual_adapter'],
          executionSource: seqRes.executionSource,
          modelUsed: seqRes.modelUsed,
          fallbackReason: seqRes.fallbackReason,
          tokenUsage: seqRes.tokenUsage,
          toolActions: [
            makeTool(
              'batch_update_blocks',
              ctx.language === 'hr'
                ? `Prilagođeno ${updates.length} blokova (${targetLang.toUpperCase()})`
                : `Adapted ${updates.length} blocks (${targetLang.toUpperCase()})`,
              { updates }
            ),
          ],
          operationCards: [seqCard],
          suggestedFollowUps: [],
        };
      }

      const blk = targetBlocks[0];
      if (!blk) {
        return {
          reply:
            ctx.language === 'hr'
              ? 'Nema bloka za adaptaciju.'
              : 'No block selected to adapt.',
          invokedSkills: ['bilingual_adapter'],
          toolActions: [],
          operationCards: [],
          suggestedFollowUps: [],
        };
      }

      const live = hasLiveKey(runtime);
      const spk = ctx.project.speakers.find((s) => s.id === blk.speakerId);
      const bilingualResult = await adaptBlockBilingually({
        block: blk,
        speaker: spk,
        sourceLang,
        targetLang,
        precedingBlocks: ctx.beforeNeighbors,
        selectedText: ctx.selectedTextRange?.selectedText,
        customInstruction: instruction,
        dialect: wantsDubrovnik ? 'dubrovnik' : ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        apiKey: runtime?.apiKey ?? null,
        modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
      });

      return {
        reply:
          ctx.language === 'hr'
            ? `Pripremio sam jezičnu adaptaciju za blok #${blk.order + 1} (${bilingualResult.genderAgreementApplied}).`
            : `Prepared bilingual adaptation for block #${blk.order + 1} (${bilingualResult.genderAgreementApplied}).`,
        invokedSkills: wantsDubrovnik
          ? ['bilingual_adapter', 'dubrovnik_dialect']
          : ['bilingual_adapter'],
        toolActions: [],
        executionSource: live ? 'gemini_live' : 'local_fallback',
        modelUsed: live ? (runtime?.modelId ?? ctx.project.aiSettings.textModel) : undefined,
        operationCards: [
          {
            id: makeCardId('adapt'),
            kind: 'bilingual_diff',
            skillId: 'bilingual_adapter',
            title: `${sourceLang.toUpperCase()} → ${targetLang.toUpperCase()} (#${blk.order + 1})`,
            status: 'proposed',
            targetBlockId: blk.id,
            data: { bilingualResult },
          },
        ],
        suggestedFollowUps: [],
      };
    },
  }),

  defineSkill({
    id: 'dubrovnik_dialect',
    compartment: 'bilingual_adapter',
    slashCommand: '/dubrovnik',
    labelEn: 'Dubrovnik Dialect',
    labelHr: 'Dubrovački Govor',
    descriptionEn:
      'Live hybrid Ragusan jekavski štokavski adaptation with phonetic integrity verification and Split-and-Fuse multi-block support.',
    descriptionHr:
      'Živa hibridna prilagodba u autentični dubrovački govor s provjerom ijekavice, a-deklinacije i Split-and-Fuse obradom.',
    supportedScopes: ['selection', 'multi_block', 'full_episode'],
    allowedTools: ['update_block', 'batch_update_blocks'],
    capabilities: { supportsChunking: true, readsStoryTree: true, mutatesScript: true },
    buildPromptFragment: () =>
      'SKILL [dubrovnik_dialect]: Apply authentic Ragusan jekavski štokavski vocabulary, masculine a-declension, diphthong contractions (-ō), and verified dialect integrity.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/dubrovnik Prilagodi označene blokove', '/dubrovnik Klasični registar (Držić)']
        : ['/dubrovnik Adapt selected blocks to Ragusan vernacular'],
    execute: async (ctx, instruction, runtime) => {
      const targetBlocks = ctx.includeFullEpisode
        ? ctx.project.blocks.filter(
            (b) => b.type === 'dialogue' || b.type === 'narration'
          )
        : ctx.selectedBlocks.length > 0
          ? ctx.selectedBlocks
          : ctx.activeBlock
            ? [ctx.activeBlock]
            : [];

      if (targetBlocks.length === 0) {
        return {
          reply: ctx.language === 'hr' ? 'Nema odabranih blokova.' : 'No blocks selected.',
          invokedSkills: ['dubrovnik_dialect'],
          toolActions: [],
          operationCards: [],
          suggestedFollowUps: [],
        };
      }

      const lower = instruction.toLowerCase();
      const registerOverride = /klasičn|držić|gundulić|classical/i.test(lower)
        ? 'classical'
        : /tradicion|traditional|pučk/i.test(lower)
          ? 'traditional'
          : ctx.dubrovnikRegister;

      const seqRes = await adaptDialogueSequence({
        project: ctx.project,
        selectedBlocks: targetBlocks,
        sourceLang: 'hr',
        targetLang: 'hr',
        dialect: 'dubrovnik',
        dubrovnikRegister: registerOverride,
        customInstruction: instruction,
        apiKey: runtime?.apiKey ?? null,
        modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
        blackboard: runtime?.blackboard,
        onProgress: runtime?.onProgress,
      });

      const updates = seqRes.diffs.map((d) => ({
        blockId: d.blockId,
        text: d.afterText,
        directorNotes: d.afterDirectorNotes,
      }));

      return {
        reply: seqRes.summary,
        invokedSkills: ['dubrovnik_dialect'],
        executionSource: seqRes.executionSource,
        modelUsed: seqRes.modelUsed,
        fallbackReason: seqRes.fallbackReason,
        tokenUsage: seqRes.tokenUsage,
        toolActions: [
          makeTool(
            'batch_update_blocks',
            ctx.language === 'hr'
              ? `Dubrovački govor (${registerOverride}) primijenjen na ${updates.length} blok(ova)`
              : `Dubrovnik dialect (${registerOverride}) applied to ${updates.length} block(s)`,
            { updates }
          ),
        ],
        operationCards:
          seqRes.diffs.length > 1
            ? [
                {
                  id: makeCardId('dub_seq'),
                  kind: 'bilingual_sequence_diff',
                  skillId: 'dubrovnik_dialect',
                  title: `Dubrovački (${registerOverride}) • ${seqRes.diffs.length} blokova`,
                  status: 'proposed',
                  data: { bilingualSequenceDiff: seqRes },
                },
              ]
            : [],
        suggestedFollowUps: [],
      };
    },
  }),

  defineSkill({
    id: 'story_auditor',
    compartment: 'dialogue_doctor',
    slashCommand: '/audit',
    labelEn: 'Story Continuity Auditor',
    labelHr: 'Revizor Priče i Ritma',
    descriptionEn:
      'Audit the Storytelling Tree for pacing bottlenecks, voice consistency, Croatian gender concord, Dubrovnik integrity, and continuity gaps.',
    descriptionHr:
      'Provjerava stablo priče na ritam, dosljednost glasova, gramatički rod, dubrovački govor i rupe u kontinuitetu.',
    supportedScopes: ['full_episode', 'multi_block'],
    allowedTools: [],
    capabilities: { readsStoryTree: true, readOnly: true },
    buildPromptFragment: () =>
      'SKILL [story_auditor]: Inspect the NarrativeTree for pacing, emotional arc continuity, voice differentiation, grammatical concord, and acoustic staging.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/audit Provjeri ritam i kontinuitet cijele epizode']
        : ['/audit Audit pacing, voices & continuity across episode'],
    execute: async (ctx, instruction, runtime) => {
      runtime?.onProgress?.({
        phase: 'grounding',
        label:
          ctx.language === 'hr'
            ? 'Revizor Priče • Analiza stabla priče i kontinuiteta'
            : 'Story Auditor • Auditing Narrative Tree & continuity',
      });
      const audit = await runStoryAuditWithAi({
        project: ctx.project,
        focusInstruction: instruction,
        apiKey: runtime?.apiKey ?? null,
        modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
      });

      recordBlackboardFinding(runtime?.blackboard, audit.summary);

      return {
        reply: audit.summary,
        invokedSkills: ['story_auditor'],
        executionSource: audit.executionSource,
        modelUsed: audit.modelUsed,
        fallbackReason: audit.fallbackReason,
        toolActions: [],
        operationCards: [
          {
            id: makeCardId('audit'),
            kind: 'continuity_audit',
            skillId: 'story_auditor',
            title:
              ctx.language === 'hr'
                ? `Revizija priče (${audit.overallHealthScore}/100)`
                : `Story Continuity Audit (${audit.overallHealthScore}/100)`,
            status: 'proposed',
            data: { continuityAudit: audit },
          },
        ],
        suggestedFollowUps: audit.findings
          .map((f) => f.suggestedFixPrompt)
          .filter((p): p is string => Boolean(p))
          .slice(0, 3),
      };
    },
  }),
];
