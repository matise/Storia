import {
  AgentCompartmentId,
  AgentOperationCard,
  AgentSkillDefinition,
  AgentSkillId,
  SkillRuntimeOptions,
} from '../../../types/agent';

function hasLiveKey(runtime?: SkillRuntimeOptions): boolean {
  return Boolean(runtime?.apiKey && runtime.apiKey.trim().length >= 10);
}
import { AgentToolAction, SupportedLanguage } from '../../../types/storia';
import { transformToDubrovnikDialect } from '../../../core/dubrovnik/dubrovnikPhonetics';
import { generateNextSceneBeats } from '../coWriterAgent';
import {
  DEFAULT_DOCTOR_DIRECTION,
  doctorDialogueBlock,
  doctorDialogueSequence,
} from '../scriptDoctorAgent';
import { adaptBlockBilingually } from '../bilingualAdapterAgent';
import { runPersonaResearch } from '../personaResearchAgent';
import { designSpeakerProfileWithAi } from '../speakerDspArchitectAgent';
import { extractCastFromDocumentWithAi } from '../castArchitectAgent';
import { generateEpisodeBlueprintWithAi } from '../episodeArchitectAgent';

function makeCardId(prefix: string): string {
  return `card_${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function makeTool(
  tool: AgentToolAction['tool'],
  summary: string,
  payload: Record<string, unknown>,
  targetBlockId?: string,
  targetSpeakerId?: string
): AgentToolAction {
  return {
    id: `tool_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    tool,
    summary,
    targetBlockId,
    targetSpeakerId,
    payload,
  };
}

/**
 * Unified Skill Registry — wraps every specialized Storia agent as a modular,
 * self-describing skill that can be invoked directly or orchestrated by Studio Director.
 */
export const SKILL_REGISTRY: readonly AgentSkillDefinition[] = [
  {
    id: 'scene_cowriter',
    compartment: 'cowriter',
    slashCommand: '/cowrite',
    labelEn: 'Scene Co-Writer',
    labelHr: 'Ko-Scenarist Scena',
    descriptionEn: 'Generate 3 dramatic scene beat continuations anchored to selected blocks or full episode.',
    descriptionHr: 'Generira 3 dramska prijedloga nastavka scene vezana uz odabrane blokove ili cijelu epizodu.',
    supportedScopes: ['selection', 'multi_block', 'full_episode', 'attachments'],
    allowedTools: ['insert_blocks', 'split_block', 'update_block', 'move_block'],
    buildPromptFragment: () =>
      'SKILL [scene_cowriter]: Craft vivid dramatic continuations, dialogue turns, and SFX anchored in the selected blocks and character personas.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['Generiraj 3 nastavka scene', 'Podijeli odabrani blok u dijalog', 'Dodaj zvučni efekt prije ovoga']
        : ['Generate 3 scene beat continuations', 'Split selected block into dialogue', 'Insert SFX before this block'],
    runLocalFallback: async (ctx, instruction, runtime) => {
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
        researchNotes: ctx.researchNotes,
        energyPreset: ctx.conversation.coWriterEnergy ?? 'natural_flow',
        deepResearch: Boolean(ctx.conversation.deepResearchEnabled),
        mode: ctx.conversation.coWriterWorkflowMode ?? 'scene_beats',
        apiKey: runtime?.apiKey ?? null,
        modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
      });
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
            ? `Pripremio sam ${beats.length} prijedloga nastavka scene na temelju tvog konteksta (${ctx.selectedBlocks.length || 1} blokova). Odaberi prijedlog za umetanje u scenarij.`
            : `Drafted ${beats.length} scene beat proposals anchored to your context (${ctx.selectedBlocks.length || 1} block(s)). Choose a proposal below to insert into the script.`,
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
  },
  {
    id: 'complete_story',
    compartment: 'cowriter',
    slashCommand: '/story',
    labelEn: 'Complete Story Arc',
    labelHr: 'Cijela Priča',
    descriptionEn: 'Draft a complete multi-act audio drama arc or rewrite the entire episode script.',
    descriptionHr: 'Stvara cjelovitu višedijelnu audio-dramu ili prerađuje cijeli scenarij epizode.',
    supportedScopes: ['full_episode', 'attachments'],
    allowedTools: ['insert_blocks', 'load_full_episode', 'update_episode_metadata'],
    buildPromptFragment: () =>
      'SKILL [complete_story]: Architect multi-act narrative arcs with rising tension, speaker handoffs, and atmospheric SFX cues.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/story Napiši cijelu epizodu iz privitaka', '/story Izgradi dramatični vrhunac']
        : ['/story Draft full episode from attachments', '/story Build dramatic climax'],
    runLocalFallback: async (ctx, instruction, runtime) => {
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
        deepResearch: Boolean(ctx.conversation.deepResearchEnabled),
        mode: 'complete_story',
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
            ? ['/doctor Provjeri ritam cijele epizode']
            : ['/doctor Audit full episode pacing'],
      };
    },
  },
  {
    id: 'podcast_architect',
    compartment: 'cowriter',
    slashCommand: '/podcast',
    labelEn: 'Podcast & Transcript',
    labelHr: 'Podcast i Transkript',
    descriptionEn: 'Generate conversational podcast episodes or parse uploaded verbatim transcripts.',
    descriptionHr: 'Generira razgovorne podcast epizode ili parsira učitane transkripte.',
    supportedScopes: ['full_episode', 'attachments'],
    allowedTools: ['insert_blocks', 'load_full_episode', 'update_episode_metadata'],
    buildPromptFragment: () =>
      'SKILL [podcast_architect]: Produce lively multi-host podcast episodes or extract verbatim speaker turns from attached transcripts.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/podcast Pretvori priloženi transkript u epizodu', '/podcast Napiši uvodnu debatu']
        : ['/podcast Import attached transcript as episode', '/podcast Draft opening host debate'],
    runLocalFallback: async (ctx, instruction, runtime) => {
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
  },
  {
    id: 'script_doctor',
    compartment: 'dialogue_doctor',
    slashCommand: '/doctor',
    labelEn: 'Script Doctor',
    labelHr: 'Dijaloški Doktor',
    descriptionEn: 'Polish spoken cadence, breath pacing, and director notes for 1 block, multi-selected blocks, or the entire episode.',
    descriptionHr: 'Polira govorni ritam, dah i glumačke upute za 1 blok, više označenih blokova ili cijelu epizodu.',
    supportedScopes: ['selection', 'multi_block', 'full_episode'],
    allowedTools: ['update_block', 'replace_selected_text', 'batch_update_blocks'],
    buildPromptFragment: () =>
      'SKILL [script_doctor]: Tighten spoken rhythm, remove filler words, add natural breath pauses, and sharpen directorNotes across single or multiple blocks.',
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
    runLocalFallback: async (ctx, instruction, runtime) => {
      const live = hasLiveKey(runtime);
      const targetBlocks =
        ctx.includeFullEpisode
          ? ctx.project.blocks.filter((b) => b.type === 'dialogue' || b.type === 'narration')
          : ctx.selectedBlocks.length > 0
            ? ctx.selectedBlocks
            : ctx.activeBlock
              ? [ctx.activeBlock]
              : [];

      // Holistic multi-block or whole-episode sequence polish (with neighbors & conversational arc!)
      if (targetBlocks.length > 1) {
        const direction = ctx.conversation.doctorDirection ?? DEFAULT_DOCTOR_DIRECTION;
        const seqResult = await doctorDialogueSequence({
          selectedBlocks: targetBlocks,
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
        });

        const updates = seqResult.diffs.map((d) => ({
          blockId: d.blockId,
          text: d.afterText,
          directorNotes: d.afterDirectorNotes,
          pauseAfterMs: d.afterPauseMs,
        }));

        const diffCard: AgentOperationCard = {
          id: makeCardId('seq_doctor'),
          kind: 'doctor_sequence_diff',
          skillId: 'script_doctor',
          title:
            ctx.language === 'hr'
              ? `Dinamika niza (${targetBlocks.length} blokova)`
              : `Sequence Dynamic (${targetBlocks.length} blocks)`,
          status: 'proposed',
          data: { sequenceDiff: seqResult },
        };

        return {
          reply: seqResult.arcSummary,
          invokedSkills: ['script_doctor'],
          executionSource: live ? 'gemini_live' : 'local_fallback',
          modelUsed: live ? (runtime?.modelId ?? ctx.project.aiSettings.textModel) : undefined,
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
          reply: ctx.language === 'hr' ? 'Nema odabranog bloka za poliranje.' : 'No block selected to polish.',
          invokedSkills: ['script_doctor'],
          toolActions: [],
          operationCards: [],
          suggestedFollowUps: [],
        };
      }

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
  },
  {
    id: 'bilingual_adapter',
    compartment: 'bilingual_adapter',
    slashCommand: '/adapt',
    labelEn: 'Bilingual Adapter',
    labelHr: 'Dvojezični Adapter',
    descriptionEn: 'Culturally & grammatically adapt single or multiple blocks between Croatian and English.',
    descriptionHr: 'Kulturološki i gramatički prilagođava jedan ili više blokova između hrvatskog i engleskog.',
    supportedScopes: ['selection', 'multi_block', 'full_episode'],
    allowedTools: ['update_block', 'replace_selected_text', 'batch_update_blocks'],
    buildPromptFragment: () =>
      'SKILL [bilingual_adapter]: Translate EN <-> HR preserving speaker gender morphology (-o vs -la participles), idioms, and spoken pacing.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['Prevedi odabrano na engleski', 'Prilagodi dubrovačkom govoru', 'Prilagodi cijelu epizodu']
        : ['Translate selection to Croatian', 'Adapt to Dubrovnik dialect', 'Translate to English'],
    runLocalFallback: async (ctx, instruction, runtime) => {
      const live = hasLiveKey(runtime);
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
        ? ctx.project.blocks.filter((b) => b.type === 'dialogue' || b.type === 'narration')
        : ctx.selectedBlocks.length > 0
          ? ctx.selectedBlocks
          : ctx.activeBlock
            ? [ctx.activeBlock]
            : [];

      if (targetBlocks.length > 1) {
        const updates: Array<{ blockId: string; text: string; directorNotes?: string }> = [];
        for (const blk of targetBlocks) {
          const spk = ctx.project.speakers.find((s) => s.id === blk.speakerId);
          const adapted = await adaptBlockBilingually({
            block: blk,
            speaker: spk,
            sourceLang,
            targetLang,
            customInstruction: instruction,
            dialect: wantsDubrovnik ? 'dubrovnik' : ctx.dialect,
            dubrovnikRegister: ctx.dubrovnikRegister,
            apiKey: runtime?.apiKey ?? null,
            modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
            fetchImpl: runtime?.fetchImpl,
            abortSignal: runtime?.abortSignal,
          });
          updates.push({
            blockId: blk.id,
            text: adapted.adaptedText,
            directorNotes: adapted.adaptedDirectorNotes ?? blk.directorNotes,
          });
        }
        return {
          reply:
            ctx.language === 'hr'
              ? `Skupno sam jezično prilagodio ${updates.length} blokova (${sourceLang.toUpperCase()} → ${targetLang.toUpperCase()}).`
              : `Batch-adapted ${updates.length} blocks (${sourceLang.toUpperCase()} → ${targetLang.toUpperCase()}) with speaker gender agreement.`,
          invokedSkills: wantsDubrovnik
            ? ['bilingual_adapter', 'dubrovnik_dialect']
            : ['bilingual_adapter'],
          executionSource: live ? 'gemini_live' : 'local_fallback',
          modelUsed: live ? (runtime?.modelId ?? ctx.project.aiSettings.textModel) : undefined,
          toolActions: [
            makeTool(
              'batch_update_blocks',
              ctx.language === 'hr'
                ? `Prilagođeno ${updates.length} blokova (${targetLang.toUpperCase()})`
                : `Adapted ${updates.length} blocks (${targetLang.toUpperCase()})`,
              { updates }
            ),
          ],
          operationCards: [],
          suggestedFollowUps: [],
        };
      }

      const blk = targetBlocks[0];
      if (!blk) {
        return {
          reply: ctx.language === 'hr' ? 'Nema bloka za adaptaciju.' : 'No block selected to adapt.',
          invokedSkills: ['bilingual_adapter'],
          toolActions: [],
          operationCards: [],
          suggestedFollowUps: [],
        };
      }

      const spk = ctx.project.speakers.find((s) => s.id === blk.speakerId);
      const bilingualResult = await adaptBlockBilingually({
        block: blk,
        speaker: spk,
        sourceLang,
        targetLang,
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
  },
  {
    id: 'dubrovnik_dialect',
    compartment: 'bilingual_adapter',
    slashCommand: '/dubrovnik',
    labelEn: 'Dubrovnik Dialect',
    labelHr: 'Dubrovački Govor',
    descriptionEn: 'Transform selected or full-episode lines into authentic jekavski štokavski Dubrovnik vernacular.',
    descriptionHr: 'Pretvara odabrane ili sve replike u autentični dubrovački (raguzejski) govor.',
    supportedScopes: ['selection', 'multi_block', 'full_episode'],
    allowedTools: ['update_block', 'batch_update_blocks'],
    buildPromptFragment: () =>
      'SKILL [dubrovnik_dialect]: Apply authentic Ragusan jekavski štokavski vocabulary, masculine a-declension, infinitive truncation (-t), and natural vocative pauses.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/dubrovnik Prilagodi označene blokove', '/dubrovnik Klasični registar (Držić)']
        : ['/dubrovnik Adapt selected blocks to Ragusan vernacular'],
    runLocalFallback: async (ctx) => {
      const targetBlocks = ctx.includeFullEpisode
        ? ctx.project.blocks.filter((b) => b.type === 'dialogue' || b.type === 'narration')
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

      const updates = targetBlocks.map((b) => ({
        blockId: b.id,
        text: transformToDubrovnikDialect(b.text, ctx.dubrovnikRegister),
      }));

      return {
        reply:
          ctx.language === 'hr'
            ? `Primijenio sam autentični dubrovački govor (${ctx.dubrovnikRegister}) na ${updates.length} blok(ova).`
            : `Applied authentic Dubrovnik vernacular (${ctx.dubrovnikRegister} register) across ${updates.length} block(s).`,
        invokedSkills: ['dubrovnik_dialect'],
        toolActions: [
          makeTool(
            'batch_update_blocks',
            ctx.language === 'hr'
              ? `Dubrovački govor primijenjen na ${updates.length} blok(ova)`
              : `Dubrovnik dialect applied to ${updates.length} block(s)`,
            { updates }
          ),
        ],
        operationCards: [],
        suggestedFollowUps: [],
      };
    },
  },
  {
    id: 'persona_research',
    compartment: 'persona_research',
    slashCommand: '/research',
    labelEn: 'Persona Research',
    labelHr: 'Istraživanje Likova',
    descriptionEn: 'Research historical, technical, or cultural facts through a character’s in-voice POV with citations.',
    descriptionHr: 'Istražuje povijesne, tehničke ili kulturne činjenice iz perspektive lika s izvorima.',
    supportedScopes: ['selection', 'speaker', 'full_episode'],
    allowedTools: ['insert_blocks', 'update_speaker', 'add_research_note'],
    buildPromptFragment: () =>
      'SKILL [persona_research]: Answer factual queries strictly in-character using verified facts and citing sources, ready to insert as dialogue.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/research Provjeri povijesni kontekst scene', 'Učini glas dubljim i sporijim']
        : ['/research Fact-check scene historical details', 'Make voice deeper and slower'],
    runLocalFallback: async (ctx, instruction, runtime) => {
      const live = hasLiveKey(runtime);
      const speaker = ctx.focusedSpeakers[0] ?? ctx.project.speakers[0];
      if (!speaker) {
        return {
          reply: ctx.language === 'hr' ? 'Dodaj barem jednog govornika za istraživanje.' : 'Add at least one speaker to run persona research.',
          invokedSkills: ['persona_research'],
          toolActions: [],
          operationCards: [],
          suggestedFollowUps: [],
        };
      }
      const record = await runPersonaResearch({
        speaker,
        query: instruction || ctx.activeBlock?.text || ctx.project.title,
        language: ctx.language,
        dialect: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        activeBlock: ctx.activeBlock,
        selectedText: ctx.selectedTextRange?.selectedText,
        episodeTitle: ctx.project.title,
        episodeGenre: ctx.project.metadata?.genre,
        enableSearchGrounding:
          runtime?.enableSearchGrounding ?? ctx.project.aiSettings.enableSearchGrounding,
        apiKey: runtime?.apiKey ?? null,
        modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
      });

      return {
        reply:
          ctx.language === 'hr'
            ? `${speaker.name} odgovara iz svoje perspektive — možeš izravno umetnuti repliku u scenarij.`
            : `${speaker.name} responded in-character with grounded notes — insert directly as dialogue below.`,
        invokedSkills: ['persona_research'],
        executionSource: live ? 'gemini_live' : 'local_fallback',
        modelUsed: live ? (runtime?.modelId ?? ctx.project.aiSettings.textModel) : undefined,
        toolActions: [
          makeTool(
            'add_research_note',
            ctx.language === 'hr'
              ? `Spremljena bilješka istraživanja (${speaker.name})`
              : `Saved research record (${speaker.name})`,
            { record }
          ),
        ],
        operationCards: [
          {
            id: makeCardId('research'),
            kind: 'research_card',
            skillId: 'persona_research',
            title: `${speaker.name} — Persona POV`,
            status: 'proposed',
            targetSpeakerId: speaker.id,
            data: { researchRecord: record },
          },
        ],
        sources: record.sources,
        suggestedFollowUps: [],
      };
    },
  },
  {
    id: 'speaker_dsp_designer',
    compartment: 'cast_dsp_architect',
    slashCommand: '/dsp',
    labelEn: 'Voice & DSP Architect',
    labelHr: 'Glas i DSP Arhitekt',
    descriptionEn: 'Design a speaker’s Gemini voice, acting notes, and modular Web Audio DSP stack (EQ, Compressor, SVF, Dattorro Reverb).',
    descriptionHr: 'Dizajnira glas govornika, glumačke upute i modularni DSP lanac (EQ, Kompresor, SVF, Dattorro Reverb).',
    supportedScopes: ['speaker', 'full_episode'],
    allowedTools: ['update_speaker', 'update_speaker_dsp'],
    buildPromptFragment: () =>
      'SKILL [speaker_dsp_designer]: Configure Gemini 2.5 baseVoice, speakingRate, pitchAdjustment, personaPrompt, and modular Web Audio DSP effectStack.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/dsp Kameni svod s Dattorro reverbom', '/dsp Vintage radio filter', '/dsp Studijski voditelj']
        : ['/dsp Stone vault with Dattorro reverb', '/dsp Vintage radio filter', '/dsp Broadcast host'],
    runLocalFallback: async (ctx, instruction, runtime) => {
      const live = hasLiveKey(runtime);
      const speaker = ctx.focusedSpeakers[0] ?? ctx.project.speakers[0];
      if (!speaker) {
        return {
          reply: ctx.language === 'hr' ? 'Nema govornika u projektu.' : 'No speakers in project.',
          invokedSkills: ['speaker_dsp_designer'],
          toolActions: [],
          operationCards: [],
          suggestedFollowUps: [],
        };
      }
      const design = await designSpeakerProfileWithAi({
        prompt: instruction || 'Broadcast studio voice with warm presence',
        speaker,
        language: ctx.language,
        dialect: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        apiKey: runtime?.apiKey ?? null,
        textModel: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        abortSignal: runtime?.abortSignal,
      });

      return {
        reply:
          ctx.language === 'hr'
            ? `Dizajnirao sam glas i modularni DSP lanac za **${speaker.name}** (${design.baseVoice}, ${design.effectStack.length} DSP modula). Klikni "Primijeni na govornika" za ažuriranje.`
            : `Designed voice & modular DSP chain for **${speaker.name}** (${design.baseVoice}, ${design.effectStack.length} DSP modules). Click Apply below to update.`,
        invokedSkills: ['speaker_dsp_designer'],
        toolActions: [],
        executionSource: live ? 'gemini_live' : 'local_fallback',
        modelUsed: live ? (runtime?.modelId ?? ctx.project.aiSettings.textModel) : undefined,
        operationCards: [
          {
            id: makeCardId('dsp'),
            kind: 'speaker_dsp_card',
            skillId: 'speaker_dsp_designer',
            title: `${speaker.name} — Voice & DSP Design`,
            status: 'proposed',
            targetSpeakerId: speaker.id,
            data: { speakerDspDesign: design },
          },
        ],
        suggestedFollowUps: [],
      };
    },
  },
  {
    id: 'cast_extractor',
    compartment: 'cast_dsp_architect',
    slashCommand: '/cast',
    labelEn: 'Cast Bible Extractor',
    labelHr: 'Ekstraktor Uloga',
    descriptionEn: 'Extract characters, personas, and voice profiles from attached story bibles or script documents.',
    descriptionHr: 'Izvlači likove, persone i glasovne profile iz priloženih dokumenata i biblija priče.',
    supportedScopes: ['attachments', 'full_episode'],
    allowedTools: ['create_speaker', 'update_speaker'],
    buildPromptFragment: () =>
      'SKILL [cast_extractor]: Analyze attached story bibles/scripts and extract structured cast profiles with voice recommendations.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/cast Izvuci uloge iz priloženog dokumenta']
        : ['/cast Extract cast from attached documents'],
    runLocalFallback: async (ctx, instruction, runtime) => {
      const live = hasLiveKey(runtime);
      const result = await extractCastFromDocumentWithAi({
        attachments: ctx.attachments,
        prompt: instruction,
        language: ctx.language,
        dialect: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        apiKey: runtime?.apiKey ?? null,
        textModel: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        abortSignal: runtime?.abortSignal,
      });

      return {
        reply:
          ctx.language === 'hr'
            ? `Pronašao sam ${result.characters.length} likova. Pregledaj i dodaj ih u glumačku postavu jednim klikom.`
            : `Extracted ${result.characters.length} cast member(s). Review and add them to your project cast below.`,
        invokedSkills: ['cast_extractor'],
        toolActions: [],
        executionSource: live ? 'gemini_live' : 'local_fallback',
        modelUsed: live ? (runtime?.modelId ?? ctx.project.aiSettings.textModel) : undefined,
        operationCards: [
          {
            id: makeCardId('cast'),
            kind: 'cast_extraction',
            skillId: 'cast_extractor',
            title: ctx.language === 'hr' ? 'Ekstrahirana glumačka postava' : 'Extracted Cast Roster',
            status: 'proposed',
            data: {
              castExtraction: {
                summary: result.rationale ?? '',
                members: result.characters.map((c) => ({
                  name: c.name,
                  gender: c.gender,
                  age: c.age,
                  personaPrompt: c.personaPrompt,
                  actingNotes: c.actingNotes,
                  baseVoice: c.voiceId,
                  stylePrompt: c.stylePrompt,
                })),
              },
            },
          },
        ],
        suggestedFollowUps: [],
      };
    },
  },
  {
    id: 'episode_blueprint',
    compartment: 'cast_dsp_architect',
    slashCommand: '/episode',
    labelEn: 'Episode Architect',
    labelHr: 'Arhitekt Epizode',
    descriptionEn: 'Generate a complete episode blueprint with metadata, cast, and initial script blocks.',
    descriptionHr: 'Generira kompletan nacrt epizode s metapodacima, glumačkom postavom i početnim blokovima.',
    supportedScopes: ['full_episode', 'attachments'],
    allowedTools: ['load_full_episode', 'update_episode_metadata'],
    buildPromptFragment: () =>
      'SKILL [episode_blueprint]: Architect a full episode structure with title, genre, cast, and opening scenes.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/episode Osmisli novu epizodu u Dubrovniku']
        : ['/episode Architect a new audio drama episode'],
    runLocalFallback: async (ctx, instruction, runtime) => {
      const live = hasLiveKey(runtime);
      const bp = await generateEpisodeBlueprintWithAi({
        prompt: instruction || ctx.project.title,
        language: ctx.language,
        dialect: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        apiKey: runtime?.apiKey ?? null,
        textModel: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        abortSignal: runtime?.abortSignal,
      });
      return {
        reply:
          ctx.language === 'hr'
            ? `Osmislio sam nacrt epizode "${bp.title}" (${bp.speakers.length} govornika, ${bp.blocks.length} blokova).`
            : `Architected episode blueprint "${bp.title}" (${bp.speakers.length} speakers, ${bp.blocks.length} blocks).`,
        invokedSkills: ['episode_blueprint'],
        toolActions: [],
        executionSource: live ? 'gemini_live' : 'local_fallback',
        modelUsed: live ? (runtime?.modelId ?? ctx.project.aiSettings.textModel) : undefined,
        operationCards: [
          {
            id: makeCardId('ep'),
            kind: 'beat_candidates',
            skillId: 'episode_blueprint',
            title: bp.title,
            status: 'proposed',
            data: {
              beats: [
                {
                  id: `bp_${Date.now()}`,
                  title: bp.title,
                  rationale: bp.rationale,
                  blocks: bp.blocks.map((b) => ({
                    type: b.type,
                    speakerId: b.speakerId,
                    text: b.text,
                    directorNotes: b.directorNotes,
                    pauseAfterMs: b.pauseAfterMs,
                  })),
                  isParsedTranscript: true,
                  parsedEpisodeTitle: bp.title,
                  parsedEpisodeTopic: bp.description,
                },
              ],
            },
          },
        ],
        suggestedFollowUps: [],
      };
    },
  },
  {
    id: 'sfx_director',
    compartment: 'cowriter',
    slashCommand: '/sfx',
    labelEn: 'SFX & Foley Director',
    labelHr: 'Redatelj Zvuka i SFX-a',
    descriptionEn: 'Insert atmospheric sound effects and Foley transitions at exact script positions.',
    descriptionHr: 'Umeće atmosferske zvučne efekte i Foley prijelaze na točna mjesta u scenariju.',
    supportedScopes: ['selection', 'multi_block', 'full_episode'],
    allowedTools: ['insert_blocks', 'update_block'],
    buildPromptFragment: () =>
      'SKILL [sfx_director]: Place tactile Foley and atmospheric sound_effect blocks (rain, wind, footsteps, doors, radio static, drones) to heighten acoustic immersion.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/sfx Dodaj udar bure prije ovog bloka', '/sfx Dodaj korake po kamenu']
        : ['/sfx Add coastal wind before this block', '/sfx Add footsteps on stone'],
    runLocalFallback: async (ctx, instruction) => {
      const lower = instruction.toLowerCase();
      const position: 'before' | 'after' = /\b(before|prije|ispred)\b/i.test(lower)
        ? 'before'
        : 'after';
      const sfxText =
        instruction.replace(/^\/sfx\s*/i, '').trim() ||
        (ctx.language === 'hr'
          ? 'Atmosferski prijelaz — tihi šum prostora i udaljeni koraci'
          : 'Atmospheric acoustic transition — subtle room tone and distant footsteps');

      return {
        reply:
          ctx.language === 'hr'
            ? `Umetnuo sam zvučni efekt "${sfxText}" ${position === 'before' ? 'prije' : 'nakon'} aktivnog bloka.`
            : `Inserted sound effect "${sfxText}" ${position} the active block.`,
        invokedSkills: ['sfx_director'],
        toolActions: [
          makeTool(
            'insert_blocks',
            ctx.language === 'hr' ? `Umetnut SFX blok (${position})` : `Inserted SFX block (${position})`,
            {
              position,
              blocks: [{ type: 'sound_effect', text: sfxText }],
            },
            ctx.activeBlock?.id
          ),
        ],
        operationCards: [],
        suggestedFollowUps: [],
      };
    },
  },
];

export function getSkillById(id: AgentSkillId): AgentSkillDefinition | undefined {
  return SKILL_REGISTRY.find((s) => s.id === id);
}

export function getSkillsForCompartment(
  compartment: AgentCompartmentId
): AgentSkillDefinition[] {
  if (compartment === 'studio_director') {
    return [...SKILL_REGISTRY];
  }
  return SKILL_REGISTRY.filter((s) => s.compartment === compartment);
}

export function resolveSlashCommand(
  input: string
): { skill: AgentSkillDefinition; rest: string } | null {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) return null;
  const match = trimmed.match(/^(\/[a-z_-]+)(?:\s+(.*))?$/i);
  if (!match) return null;
  const cmd = match[1].toLowerCase();
  const rest = (match[2] ?? '').trim();
  const found = SKILL_REGISTRY.find((s) => s.slashCommand.toLowerCase() === cmd);
  if (!found) return null;
  return { skill: found, rest };
}

export function buildSkillCatalogPrompt(language: SupportedLanguage): string {
  const isHr = language === 'hr';
  const header = isHr
    ? 'REGISTRIRANE VJEŠTINE SUSTAVA (dostupne za delegiranje ili kombiniranje):'
    : 'REGISTERED STUDIO SKILLS (available for orchestration or cross-skill delegation):';
  const lines = SKILL_REGISTRY.map(
    (s) =>
      `- ${s.id} (${s.slashCommand}): ${isHr ? s.descriptionHr : s.descriptionEn} [Scopes: ${s.supportedScopes.join(', ')}]`
  );
  return [header, ...lines].join('\n');
}
