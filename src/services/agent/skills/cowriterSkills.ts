import { AgentOperationCard, AgentSkillDefinition } from '../../../types/agent';
import { generateNextSceneBeats } from '../coWriterAgent';
import { designSfxCueWithAi } from '../sfxDirectorAgent';
import { recordBlackboardFinding } from '../agentBlackboard';
import { defineSkill, hasLiveKey, makeCardId, makeTool } from './skillHelpers';

export const COWRITER_SKILLS: readonly AgentSkillDefinition[] = [
  defineSkill({
    id: 'scene_cowriter',
    compartment: 'cowriter',
    slashCommand: '/cowrite',
    labelEn: 'Scene Co-Writer',
    labelHr: 'Ko-Scenarist Scena',
    descriptionEn:
      'Generate 3 dramatic scene beat continuations anchored to the Story Tree, selected blocks, and character voice DNA.',
    descriptionHr:
      'Generira 3 dramska prijedloga nastavka scene usklađena sa stablom priče, odabranim blokovima i glasom likova.',
    supportedScopes: ['selection', 'multi_block', 'full_episode', 'attachments'],
    allowedTools: ['insert_blocks', 'split_block', 'update_block', 'move_block'],
    capabilities: { readsStoryTree: true, mutatesScript: false },
    buildPromptFragment: () =>
      'SKILL [scene_cowriter]: Craft vivid dramatic continuations, dialogue turns, and SFX anchored in the Story Tree, character Voice DNA, and grounded callbacks.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? [
            'Generiraj 3 nastavka scene',
            'Podijeli odabrani blok u dijalog',
            'Dodaj zvučni efekt prije ovoga',
          ]
        : [
            'Generate 3 scene beat continuations',
            'Split selected block into dialogue',
            'Insert SFX before this block',
          ],
    execute: async (ctx, instruction, runtime) => {
      runtime?.onProgress?.({
        phase: 'executing',
        label:
          ctx.language === 'hr'
            ? 'Ko-Scenarist • Oblikovanje 3 dramska smjera'
            : 'Co-Writer • Drafting 3 scene beat directions',
        detail: `${ctx.selectedBlocks.length || 1} block(s) + Story Tree`,
      });
      const live = hasLiveKey(runtime);
      const beats = await generateNextSceneBeats({
        precedingBlocks: ctx.project.blocks,
        followingBlocks: ctx.afterNeighbors,
        speakers: ctx.project.speakers,
        language: ctx.language,
        dialect: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        selectedBlockId: ctx.activeBlock?.id ?? null,
        selectedText: ctx.selectedTextRange?.selectedText,
        episodeTitle: ctx.project.title,
        episodeDescription: ctx.project.description,
        episodeGenre: ctx.project.metadata?.genre,
        directionHint: instruction,
        attachments: ctx.attachments,
        researchNotes: [
          ...ctx.researchNotes,
          ...(runtime?.blackboard?.researchRecords ?? []),
        ].slice(0, 4),
        energyPreset: ctx.conversation.coWriterEnergy ?? 'natural_flow',
        deepResearch: Boolean(ctx.conversation.deepResearchEnabled),
        mode: ctx.conversation.coWriterWorkflowMode ?? 'scene_beats',
        narrativeTree: ctx.narrativeTree ?? runtime?.blackboard?.narrativeTree,
        groundedCallbacks: ctx.groundedCallbacks,
        apiKey: runtime?.apiKey ?? null,
        modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
      });

      recordBlackboardFinding(
        runtime?.blackboard,
        `Co-Writer drafted ${beats.length} scene continuation proposal(s).`
      );

      const card: AgentOperationCard = {
        id: makeCardId('beats'),
        kind: 'beat_candidates',
        skillId: 'scene_cowriter',
        title: ctx.language === 'hr' ? 'Prijedlozi nastavka scene' : 'Scene Beat Proposals',
        status: 'proposed',
        targetBlockId: ctx.activeBlock?.id,
        data: { beats },
      };
      return {
        reply:
          ctx.language === 'hr'
            ? `Pripremio sam ${beats.length} prijedloga nastavka scene na temelju stabla priče i tvog konteksta (${ctx.selectedBlocks.length || 1} blokova). Odaberi prijedlog za umetanje u scenarij.`
            : `Drafted ${beats.length} scene beat proposals anchored to the Story Tree and your context (${ctx.selectedBlocks.length || 1} block(s)). Choose a proposal below to insert.`,
        invokedSkills: ['scene_cowriter'],
        toolActions: [],
        operationCards: [card],
        executionSource: live ? 'gemini_live' : 'local_fallback',
        modelUsed: live ? (runtime?.modelId ?? ctx.project.aiSettings.textModel) : undefined,
        suggestedFollowUps:
          ctx.language === 'hr'
            ? ['/doctor Ispoliraj zadnju repliku', '/dubrovnik Prilagodi dubrovačkom']
            : ['/doctor Polish the latest line', '/sfx Add atmospheric transition'],
      };
    },
  }),

  defineSkill({
    id: 'complete_story',
    compartment: 'cowriter',
    slashCommand: '/story',
    labelEn: 'Complete Story Arc',
    labelHr: 'Cijela Priča',
    descriptionEn: 'Draft a complete multi-act audio drama arc or rewrite the entire episode script.',
    descriptionHr: 'Stvara cjelovitu višedijelnu audio-dramu ili prerađuje cijeli scenarij epizode.',
    supportedScopes: ['full_episode', 'attachments'],
    allowedTools: ['insert_blocks', 'load_full_episode', 'update_episode_metadata'],
    capabilities: { readsStoryTree: true, usesDocumentIntelligence: true },
    buildPromptFragment: () =>
      'SKILL [complete_story]: Architect multi-act narrative arcs with rising tension, speaker handoffs, and atmospheric SFX cues.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/story Napiši cijelu epizodu iz privitaka', '/story Izgradi dramatični vrhunac']
        : ['/story Draft full episode from attachments', '/story Build dramatic climax'],
    execute: async (ctx, instruction, runtime) => {
      runtime?.onProgress?.({
        phase: 'executing',
        label:
          ctx.language === 'hr'
            ? 'Ko-Scenarist • Oblikovanje cjelovite priče'
            : 'Co-Writer • Architecting complete story arc',
      });
      const live = hasLiveKey(runtime);
      const beats = await generateNextSceneBeats({
        precedingBlocks: ctx.project.blocks,
        speakers: ctx.project.speakers,
        language: ctx.language,
        dialect: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        selectedBlockId: ctx.activeBlock?.id ?? null,
        episodeTitle: ctx.project.title,
        episodeDescription: ctx.project.description,
        episodeGenre: ctx.project.metadata?.genre,
        directionHint: instruction,
        attachments: ctx.attachments,
        researchNotes: ctx.researchNotes,
        deepResearch: Boolean(ctx.conversation.deepResearchEnabled),
        mode: 'complete_story',
        narrativeTree: ctx.narrativeTree ?? runtime?.blackboard?.narrativeTree,
        groundedCallbacks: ctx.groundedCallbacks,
        apiKey: runtime?.apiKey ?? null,
        modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
      });
      return {
        reply:
          ctx.language === 'hr'
            ? `Sastavio sam cjelovitu strukturu priče (${beats.length} prijedloga). Možeš umetnuti blokove ili učitati kao cijelu epizodu.`
            : `Generated a complete story arc (${beats.length} proposal(s)). Insert blocks or load directly into the episode.`,
        invokedSkills: ['complete_story'],
        toolActions: [],
        executionSource: live ? 'gemini_live' : 'local_fallback',
        modelUsed: live ? (runtime?.modelId ?? ctx.project.aiSettings.textModel) : undefined,
        operationCards: [
          {
            id: makeCardId('story'),
            kind: 'beat_candidates',
            skillId: 'complete_story',
            title: ctx.language === 'hr' ? 'Cjelovita priča' : 'Complete Story Draft',
            status: 'proposed',
            data: { beats },
          },
        ],
        suggestedFollowUps:
          ctx.language === 'hr'
            ? ['/audit Provjeri kontinuitet cijele epizode']
            : ['/audit Audit full episode continuity & pacing'],
      };
    },
  }),

  defineSkill({
    id: 'podcast_architect',
    compartment: 'cowriter',
    slashCommand: '/podcast',
    labelEn: 'Podcast & Transcript',
    labelHr: 'Podcast i Transkript',
    descriptionEn: 'Generate conversational podcast episodes or parse uploaded verbatim transcripts.',
    descriptionHr: 'Generira razgovorne podcast epizode ili parsira učitane transkripte.',
    supportedScopes: ['full_episode', 'attachments'],
    allowedTools: ['insert_blocks', 'load_full_episode', 'update_episode_metadata'],
    capabilities: { readsStoryTree: true, usesDocumentIntelligence: true },
    buildPromptFragment: () =>
      'SKILL [podcast_architect]: Produce lively multi-host podcast episodes or extract verbatim speaker turns from attached transcripts.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/podcast Pretvori priloženi transkript u epizodu', '/podcast Napiši uvodnu debatu']
        : ['/podcast Import attached transcript as episode', '/podcast Draft opening host debate'],
    execute: async (ctx, instruction, runtime) => {
      const live = hasLiveKey(runtime);
      const beats = await generateNextSceneBeats({
        precedingBlocks: ctx.project.blocks,
        speakers: ctx.project.speakers,
        language: ctx.language,
        dialect: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        episodeTitle: ctx.project.title,
        episodeDescription: ctx.project.description,
        episodeGenre: ctx.project.metadata?.genre,
        directionHint: instruction,
        attachments: ctx.attachments,
        deepResearch: Boolean(ctx.conversation.deepResearchEnabled),
        mode: 'podcast_episode',
        narrativeTree: ctx.narrativeTree ?? runtime?.blackboard?.narrativeTree,
        apiKey: runtime?.apiKey ?? null,
        modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
      });
      return {
        reply:
          ctx.language === 'hr'
            ? `Pripremio sam podcast scenarij (${beats[0]?.blocks.length ?? 0} blokova).`
            : `Prepared podcast episode draft (${beats[0]?.blocks.length ?? 0} blocks).`,
        invokedSkills: ['podcast_architect'],
        toolActions: [],
        executionSource: live ? 'gemini_live' : 'local_fallback',
        modelUsed: live ? (runtime?.modelId ?? ctx.project.aiSettings.textModel) : undefined,
        operationCards: [
          {
            id: makeCardId('podcast'),
            kind: 'beat_candidates',
            skillId: 'podcast_architect',
            title: ctx.language === 'hr' ? 'Podcast scenarij' : 'Podcast Script',
            status: 'proposed',
            data: { beats },
          },
        ],
        suggestedFollowUps: [],
      };
    },
  }),

  defineSkill({
    id: 'sfx_director',
    compartment: 'cowriter',
    slashCommand: '/sfx',
    labelEn: 'SFX & Foley Director',
    labelHr: 'Redatelj Zvuka i SFX-a',
    descriptionEn:
      'Design and insert calibrated atmospheric SFX & Foley blocks with acoustic prompt, category, duration, and intensity.',
    descriptionHr:
      'Dizajnira i umeće kalibrirane zvučne efekte i Foley prijelaze s kategorijom, trajanjem i intenzitetom.',
    supportedScopes: ['selection', 'multi_block', 'full_episode'],
    allowedTools: ['insert_blocks', 'update_sfx_block', 'update_block'],
    capabilities: { readsStoryTree: true, mutatesScript: true },
    buildPromptFragment: () =>
      'SKILL [sfx_director]: Place tactile Foley and atmospheric sound_effect blocks calibrated with sfxCategory, sfxPrompt, sfxDurationSec, and sfxIntensity.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/sfx Dodaj udar bure prije ovog bloka', '/sfx Dodaj korake po kamenu']
        : ['/sfx Add coastal wind before this block', '/sfx Add footsteps on stone'],
    execute: async (ctx, instruction, runtime) => {
      runtime?.onProgress?.({
        phase: 'executing',
        label:
          ctx.language === 'hr'
            ? 'SFX Redatelj • Dizajn zvučnog efekta'
            : 'SFX Director • Designing acoustic Foley cue',
      });
      const proposal = await designSfxCueWithAi({
        project: ctx.project,
        activeBlock: ctx.activeBlock,
        beforeNeighbors: ctx.beforeNeighbors,
        afterNeighbors: ctx.afterNeighbors,
        instruction,
        apiKey: runtime?.apiKey ?? null,
        modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
      });

      return {
        reply:
          ctx.language === 'hr'
            ? `Umetnuo sam zvučni efekt "${proposal.text}" (${proposal.sfxCategory}, ${proposal.sfxDurationSec}s) ${proposal.position === 'before' ? 'prije' : 'nakon'} aktivnog bloka. ${proposal.rationale}`
            : `Inserted sound effect "${proposal.text}" (${proposal.sfxCategory}, ${proposal.sfxDurationSec}s) ${proposal.position} the active block. ${proposal.rationale}`,
        invokedSkills: ['sfx_director'],
        executionSource: proposal.executionSource,
        modelUsed: proposal.modelUsed,
        fallbackReason: proposal.fallbackReason,
        tokenUsage: proposal.tokenUsage,
        toolActions: [
          makeTool(
            'insert_blocks',
            ctx.language === 'hr'
              ? `Umetnut SFX blok (${proposal.sfxCategory}, ${proposal.position})`
              : `Inserted SFX block (${proposal.sfxCategory}, ${proposal.position})`,
            {
              position: proposal.position,
              blocks: [
                {
                  type: 'sound_effect',
                  text: proposal.text,
                  directorNotes: proposal.directorNotes,
                  pauseAfterMs: proposal.pauseAfterMs,
                  sfxCategory: proposal.sfxCategory,
                  sfxPrompt: proposal.sfxPrompt,
                  sfxNegativePrompt: proposal.sfxNegativePrompt,
                  sfxDurationSec: proposal.sfxDurationSec,
                  sfxIntensity: proposal.sfxIntensity,
                },
              ],
            },
            ctx.activeBlock?.id
          ),
        ],
        operationCards: [],
        suggestedFollowUps: [],
      };
    },
  }),
];
