import { AgentSkillDefinition } from '../../../types/agent';
import { runPersonaResearch } from '../personaResearchAgent';
import { designSpeakerProfileWithAi } from '../speakerDspArchitectAgent';
import { extractCastFromDocumentWithAi } from '../castArchitectAgent';
import { generateEpisodeBlueprintWithAi } from '../episodeArchitectAgent';
import { extractScriptFromDocument } from '../documentIntelligenceAgent';
import {
  recordBlackboardFinding,
  recordBlackboardResearch,
} from '../agentBlackboard';
import { defineSkill, hasLiveKey, makeCardId, makeTool } from './skillHelpers';

export const ARCHITECT_SKILLS: readonly AgentSkillDefinition[] = [
  defineSkill({
    id: 'persona_research',
    compartment: 'persona_research',
    slashCommand: '/research',
    labelEn: 'Persona Research',
    labelHr: 'Istraživanje Likova',
    descriptionEn:
      'Research historical, technical, or cultural facts through a character’s in-voice POV with real citations and dramatic story hooks.',
    descriptionHr:
      'Istražuje povijesne, tehničke ili kulturne činjenice iz perspektive lika sa stvarnim izvorima i prijedlozima za priču.',
    supportedScopes: ['selection', 'speaker', 'full_episode'],
    allowedTools: ['insert_blocks', 'update_speaker', 'add_research_note'],
    capabilities: { readsStoryTree: true },
    buildPromptFragment: () =>
      'SKILL [persona_research]: Answer factual queries strictly in-character using verified facts, citing sources, and generating dramatic story hooks.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/research Provjeri povijesni kontekst scene', 'Učini glas dubljim i sporijim']
        : ['/research Fact-check scene historical details', 'Make voice deeper and slower'],
    execute: async (ctx, instruction, runtime) => {
      const live = hasLiveKey(runtime);
      const speaker = ctx.focusedSpeakers[0] ?? ctx.project.speakers[0];
      if (!speaker) {
        return {
          reply:
            ctx.language === 'hr'
              ? 'Dodaj barem jednog govornika za istraživanje.'
              : 'Add at least one speaker to run persona research.',
          invokedSkills: ['persona_research'],
          toolActions: [],
          operationCards: [],
          suggestedFollowUps: [],
        };
      }
      runtime?.onProgress?.({
        phase: 'executing',
        label:
          ctx.language === 'hr'
            ? `Istraživanje (${speaker.name})`
            : `Persona Research (${speaker.name})`,
      });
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

      recordBlackboardResearch(runtime?.blackboard, record);
      recordBlackboardFinding(
        runtime?.blackboard,
        `Research (${speaker.name}): ${record.objectiveSummary || record.personaResponse.slice(0, 120)}`
      );

      return {
        reply:
          ctx.language === 'hr'
            ? `${speaker.name} odgovara iz svoje perspektive — možeš izravno umetnuti repliku u scenarij ili poslati smjer u Co-Writer.`
            : `${speaker.name} responded in-character with grounded notes — insert directly as dialogue or send a story hook to Co-Writer.`,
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
  }),

  defineSkill({
    id: 'speaker_dsp_designer',
    compartment: 'cast_dsp_architect',
    slashCommand: '/dsp',
    labelEn: 'Voice & DSP Architect',
    labelHr: 'Glas i DSP Arhitekt',
    descriptionEn:
      'Design a speaker’s Gemini voice, acting notes, and modular Web Audio DSP stack with full ensemble acoustic awareness.',
    descriptionHr:
      'Dizajnira glas govornika, glumačke upute i modularni DSP lanac usklađen s ostatkom glumačke postave.',
    supportedScopes: ['speaker', 'full_episode'],
    allowedTools: ['update_speaker', 'update_speaker_dsp'],
    capabilities: { readsStoryTree: true },
    buildPromptFragment: () =>
      'SKILL [speaker_dsp_designer]: Configure Gemini 2.5 baseVoice, speakingRate, pitchAdjustment, personaPrompt, and modular Web Audio DSP effectStack without clashing with sibling speakers.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/dsp Kameni svod s Dattorro reverbom', '/dsp Vintage radio filter', '/dsp Studijski voditelj']
        : ['/dsp Stone vault with Dattorro reverb', '/dsp Vintage radio filter', '/dsp Broadcast host'],
    execute: async (ctx, instruction, runtime) => {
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
        project: ctx.project,
        siblingSpeakers: ctx.project.speakers,
        language: ctx.language,
        dialect: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        apiKey: runtime?.apiKey ?? null,
        textModel: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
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
  }),

  defineSkill({
    id: 'cast_extractor',
    compartment: 'cast_dsp_architect',
    slashCommand: '/cast',
    labelEn: 'Cast Bible Extractor',
    labelHr: 'Ekstraktor Uloga',
    descriptionEn:
      'Extract characters, personas, and full voice/EQ profiles from attached story bibles or scripts while reconciling with existing cast.',
    descriptionHr:
      'Izvlači likove, persone i glasovne/EQ profile iz priloženih dokumenata uz usklađivanje s postojećom postavom.',
    supportedScopes: ['attachments', 'full_episode'],
    allowedTools: ['create_speaker', 'update_speaker', 'reconcile_cast'],
    capabilities: { usesDocumentIntelligence: true },
    buildPromptFragment: () =>
      'SKILL [cast_extractor]: Analyze attached story bibles/scripts and extract structured cast profiles reconciled against existing speakers.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/cast Izvuci uloge iz priloženog dokumenta']
        : ['/cast Extract cast from attached documents'],
    execute: async (ctx, instruction, runtime) => {
      const live = hasLiveKey(runtime);
      const result = await extractCastFromDocumentWithAi({
        attachments: ctx.attachments,
        existingSpeakers: ctx.project.speakers,
        prompt: instruction,
        language: ctx.language,
        dialect: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        apiKey: runtime?.apiKey ?? null,
        textModel: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
      });

      return {
        reply:
          ctx.language === 'hr'
            ? `Pronašao sam ${result.characters.length} likova. Pregledaj i uskladi ih s glumačkom postavom jednim klikom.`
            : `Extracted ${result.characters.length} cast member(s). Review and reconcile them into your project cast below.`,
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
                  archetype: c.archetype,
                  personaPrompt: c.personaPrompt,
                  actingNotes: c.actingNotes,
                  baseVoice: c.voiceId,
                  stylePrompt: c.stylePrompt,
                  speakingRate: c.speakingRate,
                  pitchAdjustment: c.pitchAdjustment,
                  lowShelfGainDb: c.lowShelfGainDb,
                  midPeakGainDb: c.midPeakGainDb,
                  highShelfGainDb: c.highShelfGainDb,
                  sampleDialogue: c.sampleDialogue,
                  acousticRationale: c.acousticRationale,
                  matchedExistingSpeakerId: c.matchedExistingSpeakerId,
                  reconciliationAction: c.reconciliationAction,
                })),
              },
            },
          },
        ],
        suggestedFollowUps: [],
      };
    },
  }),

  defineSkill({
    id: 'episode_blueprint',
    compartment: 'cast_dsp_architect',
    slashCommand: '/episode',
    labelEn: 'Episode Architect',
    labelHr: 'Arhitekt Epizode',
    descriptionEn:
      'Generate a complete episode blueprint with metadata, cast, and full script blocks (or intelligently import an attached script).',
    descriptionHr:
      'Generira kompletan nacrt epizode s metapodacima, glumačkom postavom i blokovima (ili pametno uvozi priloženi scenarij).',
    supportedScopes: ['full_episode', 'attachments'],
    allowedTools: ['load_full_episode', 'update_episode_metadata'],
    capabilities: { usesDocumentIntelligence: true, readsStoryTree: true },
    buildPromptFragment: () =>
      'SKILL [episode_blueprint]: Architect a full episode structure with title, genre, cast, and scenes without artificial block truncation.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/episode Osmisli novu epizodu u Dubrovniku']
        : ['/episode Architect a new audio drama episode'],
    execute: async (ctx, instruction, runtime) => {
      const live = hasLiveKey(runtime);
      const bp = await generateEpisodeBlueprintWithAi({
        prompt: instruction || ctx.project.title,
        attachments: ctx.attachments,
        language: ctx.language,
        dialect: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        apiKey: runtime?.apiKey ?? null,
        textModel: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
        onProgress: runtime?.onProgress,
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
  }),

  defineSkill({
    id: 'document_ingestor',
    compartment: 'cowriter',
    slashCommand: '/import',
    labelEn: 'Smart Document Importer',
    labelHr: 'Pametni Uvoz Dokumenta',
    descriptionEn:
      'Two-pass intuitive document reader: discovers speakers, script boundaries, formulation & language first, then extracts full dialogue without truncation.',
    descriptionHr:
      'Dvofazni čitač dokumenata: prvo otkriva govornike, granice scenarija i jezik, a zatim izvlači cijeli dijalog bez rezanja.',
    supportedScopes: ['attachments', 'full_episode'],
    allowedTools: ['load_full_episode', 'insert_blocks', 'reconcile_cast'],
    capabilities: { supportsChunking: true, usesDocumentIntelligence: true },
    buildPromptFragment: () =>
      'SKILL [document_ingestor]: Run Two-Pass Document Intelligence (Pass 1 Reconnaissance -> Pass 2 Chunked Grounded Extraction) on attached documents or pasted transcripts.',
    buildQuickChips: (ctx) =>
      ctx.language === 'hr'
        ? ['/import Analiziraj i izvuci scenarij iz dokumenta']
        : ['/import Analyze & extract script from attached document'],
    execute: async (ctx, instruction, runtime) => {
      const primaryAtt = ctx.attachments[0];
      if (!primaryAtt && instruction.trim().length < 40) {
        return {
          reply:
            ctx.language === 'hr'
              ? 'Priloži dokument (DOCX, PDF, TXT, MD, Fountain) ili zalijepi tekst transkripta nakon naredbe `/import`.'
              : 'Attach a document (DOCX, PDF, TXT, MD, Fountain) or paste a script after `/import`.',
          invokedSkills: ['document_ingestor'],
          toolActions: [],
          operationCards: [],
          suggestedFollowUps: [],
        };
      }

      const res = await extractScriptFromDocument({
        attachment: primaryAtt,
        rawText: primaryAtt ? undefined : instruction,
        documentName: primaryAtt?.name ?? 'pasted-script.txt',
        existingSpeakers: ctx.project.speakers,
        languageHint: ctx.language,
        dialectHint: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        instruction: primaryAtt ? instruction : '',
        apiKey: runtime?.apiKey ?? null,
        modelId: runtime?.modelId ?? ctx.project.aiSettings.textModel,
        fetchImpl: runtime?.fetchImpl,
        abortSignal: runtime?.abortSignal,
        blackboard: runtime?.blackboard,
        onProgress: runtime?.onProgress,
      });

      const map = res.analysis.structureMap;
      const blockCount = res.analysis.extractedCandidate?.blocks.length ?? 0;

      return {
        reply:
          ctx.language === 'hr'
            ? `Dvofazna analiza dokumenta **${map.documentName}** dovršena (${map.documentKind}, ${map.detectedLanguage.toUpperCase()}): otkriveno ${map.discoveredSpeakers.length} govornika i izvučeno ${blockCount} blokova kroz ${res.analysis.chunksProcessed ?? 1} korak(a).`
            : `Two-pass analysis of **${map.documentName}** complete (${map.documentKind}, ${map.detectedLanguage.toUpperCase()}): discovered ${map.discoveredSpeakers.length} speaker(s) and extracted ${blockCount} block(s) across ${res.analysis.chunksProcessed ?? 1} chunk(s).`,
        invokedSkills: ['document_ingestor'],
        executionSource: res.executionSource,
        modelUsed: res.modelUsed,
        fallbackReason: res.fallbackReason,
        tokenUsage: res.tokenUsage,
        toolActions: [],
        operationCards: [
          {
            id: makeCardId('doc'),
            kind: 'document_analysis',
            skillId: 'document_ingestor',
            title: map.inferredTitle || map.documentName,
            status: 'proposed',
            data: { documentAnalysis: res.analysis },
          },
        ],
        suggestedFollowUps:
          ctx.language === 'hr'
            ? ['/audit Provjeri uvezeni scenarij', '/doctor Ispoliraj dinamiku dijaloga']
            : ['/audit Audit imported script', '/doctor Polish dialogue cadence'],
      };
    },
  }),
];
