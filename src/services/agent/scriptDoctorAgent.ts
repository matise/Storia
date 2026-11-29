import {
  AgentChatMessage,
  CroatianDialect,
  DubrovnikRegister,
  GeminiTextModelId,
  PersonaResearchRecord,
  ScriptBlock,
  ScriptDoctorOption,
  Speaker,
  SupportedLanguage,
} from '../../types/storia';
import {
  DoctorDirectionConfig,
  SequenceDoctorBlockDiff,
  SequenceDoctorResult,
} from '../../types/agent';
import { calculateBlockPacing } from '../../core/pacing/pacingCalculator';
import { transformToDubrovnikDialect } from '../../core/dubrovnik/dubrovnikPhonetics';
import {
  buildDubrovnikAgentInstructions,
} from './dubrovnikAgentInstructions';
import {
  callGeminiGenerateContent,
  extractJsonFromGeminiText,
} from '../geminiClient';
import { formatRecentChatHistoryForPrompt } from './agentContextBuilder';

export const DEFAULT_DOCTOR_DIRECTION: DoctorDirectionConfig = {
  tone: 'preserve',
  dynamic: 'smooth_handoff',
  intensity: 'balanced',
};

export function describeDoctorDirection(
  direction: DoctorDirectionConfig,
  language: SupportedLanguage
): string {
  const toneMap: Record<DoctorDirectionConfig['tone'], string> = {
    preserve: 'Preserve existing emotional tone while sharpening authenticity',
    tense_urgent: 'Shift tone to TENSE & URGENT — clipped phrasing, breathless pressure, high stakes',
    intimate_whisper: 'Shift tone to INTIMATE & WHISPERED — close-mic vulnerability, soft subtext, gentle pauses',
    sardonic_ironic: 'Shift tone to SARDONIC & IRONIC — dry wit, understated bite, knowing pauses',
    warm_empathetic: 'Shift tone to WARM & EMPATHETIC — grounded compassion, open cadence, reassuring rhythm',
    confrontational: 'Shift tone to CONFRONTATIONAL — sharp pushback, interrupting energy, direct challenge',
    playful_witty: 'Shift tone to PLAYFUL & WITTY — agile banter, light teasing, snappy timing',
    melancholic: 'Shift tone to MELANCHOLIC & REFLECTIVE — lingering weight, softer consonants, thoughtful beats',
  };
  const dynamicMap: Record<DoctorDirectionConfig['dynamic'], string> = {
    tighten_punch: 'Tighten phrasing & trim filler for crisp broadcast punch',
    escalate_tension: 'Escalate emotional intensity & shorten pauses across the exchange',
    soften_deescalate: 'De-escalate heat, widen breathing space, and soften edges',
    crosstalk_interruptions: 'Introduce conversational friction, quick interruptions (—), and rapid handoffs (100-180ms pauses)',
    deepen_subtext: 'Pull meaning underneath the surface — less literal exposition, more unspoken subtext',
    smooth_handoff: 'Ensure each block emotionally inherits and reacts to the previous speaker’s energy and closing beat',
  };
  return [
    `TONE OF VOICE DIRECTION: ${toneMap[direction.tone]}`,
    `CONVERSATIONAL DYNAMIC ARC: ${dynamicMap[direction.dynamic]}`,
    `REWRITE INTENSITY: ${direction.intensity.toUpperCase()} (${language === 'hr' ? 'Croatian' : 'English'})`,
  ].join('\n');
}

export function buildFallbackDoctorOptions(
  block: ScriptBlock,
  speaker: Speaker | undefined,
  targetWpm: number,
  language: SupportedLanguage,
  options?: {
    selectedText?: string;
    customInstruction?: string;
  }
): ScriptDoctorOption[] {
  const baseText = block.text.trim();
  const sel = options?.selectedText?.trim();
  const customHint = options?.customInstruction?.trim();

  if (sel && baseText.includes(sel)) {
    const selWords = sel.split(/\s+/).filter(Boolean);
    const tighterSpan =
      selWords.length > 3
        ? selWords.slice(0, Math.ceil(selWords.length * 0.65)).join(' ')
        : sel;
    const tightFull = baseText.replace(sel, tighterSpan);
    const subtextFull = baseText.replace(
      sel,
      language === 'hr' ? `[tiho] ${sel}` : `[softly] ${sel}`
    );
    const pauseFull = baseText.replace(
      sel,
      `${sel} <break time="300ms"/>`
    );

    const spanCandidates = [
      {
        id: 'doc_tight',
        styleLabel:
          language === 'hr'
            ? `Fokus na odabir: Sažeti izričaj${customHint ? ` (${customHint})` : ''}`
            : `Selection Focus: Tighter Phrasing${customHint ? ` (${customHint})` : ''}`,
        text: tightFull,
        directorNotes: customHint || (language === 'hr' ? 'odlučno, fokusirano' : 'brisk, focused'),
        rationale:
          language === 'hr'
            ? `Sažima označeni dio ("${sel.slice(0, 35)}") uz očuvanje ostatka replike.`
            : `Tightens the highlighted selection ("${sel.slice(0, 35)}") while preserving the surrounding line.`,
      },
      {
        id: 'doc_subtext',
        styleLabel:
          language === 'hr'
            ? 'Fokus na odabir: Naglašeni podtekst'
            : 'Selection Focus: Subtext & Intimacy',
        text: subtextFull,
        directorNotes: language === 'hr' ? 'polušapat, blizu mikrofona' : 'close-mic subtext',
        rationale:
          language === 'hr'
            ? `Dodaje suptilnu glumačku modulaciju na označenu frazu.`
            : `Adds an intimate vocal cue directly onto the selected phrase.`,
      },
      {
        id: 'doc_dramatic',
        styleLabel:
          language === 'hr'
            ? 'Fokus na odabir: Cezura nakon fraze'
            : 'Selection Focus: Dramatic Beat Pause',
        text: pauseFull,
        directorNotes: language === 'hr' ? 's pauzom za naglasak' : 'measured beat',
        rationale:
          language === 'hr'
            ? `Umeće SSML pauzu od 300ms odmah nakon označenog teksta.`
            : `Inserts a 300ms SSML beat immediately after the highlighted phrase.`,
      },
    ];

    return spanCandidates.map((cand) => {
      const pacing = calculateBlockPacing(
        { text: cand.text, type: block.type, pauseAfterMs: block.pauseAfterMs },
        speaker,
        targetWpm
      );
      return {
        ...cand,
        estimatedDurationSec: pacing.estimatedDurationSec,
        audioTokenEstimate: pacing.audioTokenEstimate,
      };
    });
  }

  const sentences = baseText
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const tightenedText =
    sentences.length > 1
      ? sentences[0]
      : baseText.length > 65
        ? `${baseText.slice(0, 62).trim()}...`
        : baseText;

  const subtextText =
    language === 'hr'
      ? `[kratak uzdah] ${baseText}`
      : `[short sigh] ${baseText}`;

  const dramaticText =
    language === 'hr'
      ? `${sentences[0] ?? baseText} <break time="350ms"/> ${sentences.slice(1).join(' ') || 'Ali u to više nitko ne vjeruje.'}`
      : `${sentences[0] ?? baseText} <break time="350ms"/> ${sentences.slice(1).join(' ') || 'Though nobody believes that anymore.'}`;

  const rawCandidates = [
    {
      id: 'doc_tight',
      styleLabel:
        language === 'hr'
          ? `Sažeti govorni ritam (Kraće)${customHint ? ` — ${customHint}` : ''}`
          : `Tighter Spoken Cadence${customHint ? ` — ${customHint}` : ''}`,
      text: tightenedText,
      directorNotes: customHint || (language === 'hr' ? 'odlučno, brzo / brisk' : 'brisk, focused'),
      rationale:
        language === 'hr'
          ? 'Uklanja suvišne klauzule radi prirodnijeg izgovora u jednom dahu.'
          : 'Trims literary clauses for punchier single-breath delivery.',
    },
    {
      id: 'doc_subtext',
      styleLabel:
        language === 'hr'
          ? 'Organska didaskalija i podtekst'
          : 'High Subtext & Breath Cue',
      text: subtextText,
      directorNotes:
        language === 'hr' ? 'šapatom, uz uzdah / whispered sigh' : 'whispered, weary',
      rationale:
        language === 'hr'
          ? 'Dodaje akustički udah prije replike za veću mikrofonsku intimnost.'
          : 'Injects an organic breath cue before the line for close-mic intimacy.',
    },
    {
      id: 'doc_dramatic',
      styleLabel:
        language === 'hr' ? 'Dramska cezura (SSML pauza)' : 'Dramatic Caesura (SSML Pause)',
      text: dramaticText.trim(),
      directorNotes: language === 'hr' ? 'ironično / sardonically' : 'sardonically',
      rationale:
        language === 'hr'
          ? 'Umeće preciznu cezuru od 350ms za naglašavanje poante.'
          : 'Inserts a 350ms theatrical beat before the closing clause.',
    },
  ];

  return rawCandidates.map((cand) => {
    const pacing = calculateBlockPacing(
      {
        text: cand.text,
        type: block.type,
        pauseAfterMs: block.pauseAfterMs,
      },
      speaker,
      targetWpm
    );
    return {
      ...cand,
      estimatedDurationSec: pacing.estimatedDurationSec,
      audioTokenEstimate: pacing.audioTokenEstimate,
    };
  });
}

/**
 * Step 4.3: Script Doctor & Vocal Cadence Polisher.
 * Rewrites a draft ScriptBlock (or highlighted text span) into 3 spoken-cadence alternatives with duration & token telemetry.
 */
export async function doctorDialogueBlock(options: {
  block: ScriptBlock;
  speaker?: Speaker;
  targetWpm?: number;
  language: SupportedLanguage;
  selectedText?: string;
  customInstruction?: string;
  direction?: DoctorDirectionConfig;
  precedingBlocks?: ScriptBlock[];
  followingBlocks?: ScriptBlock[];
  researchNotes?: PersonaResearchRecord[];
  episodeGenre?: string;
  chatHistory?: AgentChatMessage[];
  apiKey?: string | null;
  modelId?: GeminiTextModelId;
  dialect?: CroatianDialect;
  dubrovnikRegister?: DubrovnikRegister;
  fetchImpl?: typeof fetch;
  abortSignal?: AbortSignal;
}): Promise<ScriptDoctorOption[]> {
  const {
    block,
    speaker,
    targetWpm = 140,
    language,
    selectedText,
    customInstruction,
    direction = DEFAULT_DOCTOR_DIRECTION,
    precedingBlocks = [],
    followingBlocks = [],
    researchNotes = [],
    episodeGenre,
    chatHistory,
    apiKey,
    modelId = 'gemini-3-flash-preview',
    dialect,
    dubrovnikRegister,
    fetchImpl = fetch,
    abortSignal,
  } = options;

  if (!apiKey || apiKey.trim().length < 10) {
    const fallbacks = buildFallbackDoctorOptions(block, speaker, targetWpm, language, {
      selectedText,
      customInstruction,
    });
    if (dialect === 'dubrovnik' && language === 'hr') {
      return fallbacks.map((opt) => ({
        ...opt,
        text: transformToDubrovnikDialect(opt.text, dubrovnikRegister),
        styleLabel: opt.styleLabel + ' (Dubrovački)',
      }));
    }
    return fallbacks;
  }

  const dubrovnikDialectPrompt =
    language === 'hr' && dialect === 'dubrovnik'
      ? buildDubrovnikAgentInstructions(dubrovnikRegister)
      : '';

  const surroundingContext = [
    precedingBlocks.length > 0
      ? `Preceding Lines:\n${precedingBlocks.slice(-3).map((b) => `[${b.type}]: "${b.text}"`).join('\n')}`
      : '',
    followingBlocks.length > 0
      ? `Following Lines:\n${followingBlocks.slice(0, 2).map((b) => `[${b.type}]: "${b.text}"`).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const recentChat = formatRecentChatHistoryForPrompt(
    chatHistory,
    'dialogue_doctor',
    4
  );

  const researchContext =
    researchNotes.length > 0
      ? `Relevant World/Character Research:\n${researchNotes
          .slice(0, 2)
          .map((r) => `- ${r.query}: ${r.objectiveSummary || r.personaResponse}`)
          .join('\n')}`
      : '';

  const prompt = [
    `You are a master audio drama Script Doctor and Vocal Cadence Surgeon polishing a spoken line for ${
      speaker?.name ?? 'Speaker'
    } (Persona: ${speaker?.personaPrompt ?? 'natural voice'}, Acting: ${speaker?.actingNotes ?? 'studio delivery'}).`,
    episodeGenre ? `Episode Genre / Tone: ${episodeGenre}` : '',
    describeDoctorDirection(direction, language),
    surroundingContext,
    researchContext,
    `Target Line to Polish: "${block.text}"`,
    selectedText?.trim()
      ? `CRITICAL SELECTION FOCUS: The user specifically highlighted "${selectedText.trim()}" inside this line. Focus your rewrite on improving or transforming that highlighted span while returning the complete updated block text in "text".`
      : '',
    customInstruction?.trim()
      ? `User Direction / Rewrite Request: "${customInstruction.trim()}"`
      : '',
    `Current Director Notes: "${block.directorNotes ?? ''}"`,
    `Language: ${language === 'hr' ? 'Croatian (hr)' : 'English (en)'}`,
    recentChat,
    dubrovnikDialectPrompt,
    'Return ONLY a JSON object with property "options" containing 3 distinct, natural spoken-cadence alternatives (1: Tighter/Punchier, 2: Subtext & Breath/Intimacy, 3: Dramatic Pacing/Twist):',
    '{ "options": [ { "id": "doc_1", "styleLabel": "...", "text": "...", "directorNotes": "...", "rationale": "..." } ] }',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const apiRes = await callGeminiGenerateContent({
      modelId,
      apiKey,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.65,
        responseMimeType: 'application/json',
      },
      fetchImpl,
      abortSignal,
    });

    if (!apiRes.ok || !apiRes.rawText) {
      return buildFallbackDoctorOptions(block, speaker, targetWpm, language, {
        selectedText,
        customInstruction,
      });
    }

    const parsed = extractJsonFromGeminiText<{
      options?: Array<{
        id?: string;
        styleLabel?: string;
        text?: string;
        directorNotes?: string;
        rationale?: string;
      }>;
    }>(apiRes.rawText);

    if (!parsed || !Array.isArray(parsed.options) || parsed.options.length === 0) {
      return buildFallbackDoctorOptions(block, speaker, targetWpm, language, {
        selectedText,
        customInstruction,
      });
    }

    return parsed.options.slice(0, 3).map((opt, idx) => {
      const text = (opt.text || block.text).trim();
      const pacing = calculateBlockPacing(
        { text, type: block.type, pauseAfterMs: block.pauseAfterMs },
        speaker,
        targetWpm
      );
      return {
        id: opt.id || `doc_${idx + 1}`,
        styleLabel: opt.styleLabel || `Option ${idx + 1}`,
        text,
        directorNotes: opt.directorNotes || block.directorNotes || 'prirodno / natural',
        rationale: opt.rationale || '',
        estimatedDurationSec: pacing.estimatedDurationSec,
        audioTokenEstimate: pacing.audioTokenEstimate,
      };
    });
  } catch (err) {
    if (abortSignal?.aborted || (err as Error)?.name === 'AbortError') {
      throw err;
    }
    return buildFallbackDoctorOptions(block, speaker, targetWpm, language, {
      selectedText,
      customInstruction,
    });
  }
}

function buildFallbackSequenceDoctor(options: {
  selectedBlocks: ScriptBlock[];
  speakers: Speaker[];
  language: SupportedLanguage;
  direction: DoctorDirectionConfig;
  dialect?: CroatianDialect;
  dubrovnikRegister?: DubrovnikRegister;
}): SequenceDoctorResult {
  const { selectedBlocks, speakers, language, direction, dialect, dubrovnikRegister } = options;
  const isHr = language === 'hr';

  const toneCueMap: Record<DoctorDirectionConfig['tone'], { hr: string; en: string }> = {
    preserve: { hr: 'prirodno, povezano', en: 'natural, connected' },
    tense_urgent: { hr: 'napeto, ubrzan dah', en: 'tense, urgent cadence' },
    intimate_whisper: { hr: 'polušapat, blizu mikrofona', en: 'hushed whisper, close-mic' },
    sardonic_ironic: { hr: 'suha ironija, s osmijehom', en: 'dry irony, knowing edge' },
    warm_empathetic: { hr: 'toplo, smireno', en: 'warm, empathetic' },
    confrontational: { hr: 'oštro, izravno', en: 'sharp, confrontational' },
    playful_witty: { hr: 'zaigrano, brz ritam', en: 'playful, snappy timing' },
    melancholic: { hr: 'tiho, s težinom', en: 'melancholic, reflective' },
  };

  const pauseTarget =
    direction.dynamic === 'crosstalk_interruptions'
      ? 140
      : direction.dynamic === 'escalate_tension'
        ? 220
        : direction.dynamic === 'soften_deescalate'
          ? 650
          : 340;

  const diffs: SequenceDoctorBlockDiff[] = selectedBlocks.map((blk, idx) => {
    const spk = speakers.find((s) => s.id === blk.speakerId);
    let nextText = blk.text.trim();
    if (direction.dynamic === 'tighten_punch' || direction.dynamic === 'escalate_tension') {
      nextText = nextText
        .replace(/\b(dakle|zapravo|u suštini|basically|actually)\b\s*,?/gi, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
    }
    if (direction.dynamic === 'crosstalk_interruptions' && idx > 0 && !nextText.startsWith('—')) {
      nextText = `— ${nextText}`;
    }
    if (dialect === 'dubrovnik' && isHr) {
      nextText = transformToDubrovnikDialect(nextText, dubrovnikRegister);
    }
    const nextNotes = toneCueMap[direction.tone][isHr ? 'hr' : 'en'];
    return {
      blockId: blk.id,
      blockOrder: blk.order,
      speakerName: spk?.name ?? blk.type.toUpperCase(),
      beforeText: blk.text,
      afterText: nextText || blk.text,
      beforeDirectorNotes: blk.directorNotes,
      afterDirectorNotes: nextNotes,
      beforePauseMs: blk.pauseAfterMs,
      afterPauseMs: pauseTarget,
      rationale: isHr
        ? `Usklađen ton (${direction.tone}) i prijelaz ritma (${pauseTarget}ms) u nizu od ${selectedBlocks.length} blokova.`
        : `Aligned tone (${direction.tone}) and handoff rhythm (${pauseTarget}ms) across the ${selectedBlocks.length}-block exchange.`,
    };
  });

  return {
    arcSummary: isHr
      ? `Cjelovita dinamika za ${selectedBlocks.length} povezanih blokova (${direction.tone} / ${direction.dynamic}).`
      : `Holistic conversational dynamic across ${selectedBlocks.length} connected blocks (${direction.tone} / ${direction.dynamic}).`,
    emotionalTrajectory: isHr
      ? `Prijelaz kroz ${selectedBlocks.length} replika s usklađenim dahom i dinamikom (${direction.dynamic}).`
      : `Connected ${selectedBlocks.length}-turn arc tuned for ${direction.dynamic} and ${direction.tone} delivery.`,
    direction,
    diffs,
  };
}

/**
 * Holistic Multi-Block Sequence Doctor:
 * Rewrites a selected sequence of blocks TOGETHER as one connected conversation,
 * considering surrounding beforeNeighbors & afterNeighbors, emotional baton-passing,
 * tone of voice shift, dynamic arc, directorNotes, and inter-block pauseAfterMs.
 */
export async function doctorDialogueSequence(options: {
  selectedBlocks: ScriptBlock[];
  beforeNeighbors?: ScriptBlock[];
  afterNeighbors?: ScriptBlock[];
  speakers: Speaker[];
  language: SupportedLanguage;
  direction?: DoctorDirectionConfig;
  customInstruction?: string;
  researchNotes?: PersonaResearchRecord[];
  episodeTitle?: string;
  episodeGenre?: string;
  dialect?: CroatianDialect;
  dubrovnikRegister?: DubrovnikRegister;
  apiKey?: string | null;
  modelId?: GeminiTextModelId;
  fetchImpl?: typeof fetch;
  abortSignal?: AbortSignal;
}): Promise<SequenceDoctorResult> {
  const {
    selectedBlocks,
    beforeNeighbors = [],
    afterNeighbors = [],
    speakers,
    language,
    direction = DEFAULT_DOCTOR_DIRECTION,
    customInstruction,
    researchNotes = [],
    episodeTitle,
    episodeGenre,
    dialect,
    dubrovnikRegister,
    apiKey,
    modelId = 'gemini-3-flash-preview',
    fetchImpl = fetch,
    abortSignal,
  } = options;

  if (selectedBlocks.length === 0) {
    return buildFallbackSequenceDoctor({
      selectedBlocks: [],
      speakers,
      language,
      direction,
      dialect,
      dubrovnikRegister,
    });
  }

  if (!apiKey || apiKey.trim().length < 10) {
    return buildFallbackSequenceDoctor({
      selectedBlocks,
      speakers,
      language,
      direction,
      dialect,
      dubrovnikRegister,
    });
  }

  const fmt = (b: ScriptBlock) => {
    const spk = speakers.find((s) => s.id === b.speakerId)?.name ?? b.type.toUpperCase();
    return `#${b.order + 1} (id:${b.id}) [${b.type}] ${spk} (${b.directorNotes || 'neutral'}, pause:${b.pauseAfterMs ?? 400}ms): "${b.text}"`;
  };

  const dubrovnikPrompt =
    language === 'hr' && dialect === 'dubrovnik'
      ? buildDubrovnikAgentInstructions(dubrovnikRegister)
      : '';

  const prompt = [
    `You are an elite Audio Drama Script Doctor and Dialogue Director reworking a CONNECTED SEQUENCE of ${selectedBlocks.length} blocks as ONE unified conversational dynamic.`,
    episodeTitle ? `Episode: "${episodeTitle}" (${episodeGenre ?? 'Audio Drama'})` : '',
    describeDoctorDirection(direction, language),
    `CRITICAL CRAFT RULES:`,
    `- Treat the selected blocks as a SINGLE breathing conversation, NEVER as isolated lines.`,
    `- Pass emotional momentum from block N to block N+1: speakers must react to the previous speaker's exact tone, subtext, or closing beat.`,
    `- Bridge cleanly FROM the BEFORE NEIGHBORS into the first selected block, and hand off smoothly FROM the last selected block into the AFTER NEIGHBORS.`,
    `- Tune "pauseAfterMs" dynamically (90-180ms for interruptions/rapid banter, 300-450ms normal, 650-1100ms heavy emotional beat).`,
    `- Update "directorNotes" so the vocal acting arc evolves organically across the exchange.`,
    beforeNeighbors.length > 0
      ? `BEFORE NEIGHBORS (do NOT rewrite, use for emotional lead-in):\n${beforeNeighbors.map(fmt).join('\n')}`
      : '',
    `SELECTED SEQUENCE TO REWRITE AS ONE ARC (${selectedBlocks.length} blocks):\n${selectedBlocks.map(fmt).join('\n')}`,
    afterNeighbors.length > 0
      ? `AFTER NEIGHBORS (do NOT rewrite, bridge smoothly toward these):\n${afterNeighbors.map(fmt).join('\n')}`
      : '',
    researchNotes.length > 0
      ? `GENERALIZED RESEARCH CONTEXT:\n${researchNotes.slice(0, 2).map((r) => `- ${r.query}: ${r.objectiveSummary || r.personaResponse}`).join('\n')}`
      : '',
    customInstruction?.trim() ? `USER DIRECTION: "${customInstruction.trim()}"` : '',
    dubrovnikPrompt,
    `Language: ${language === 'hr' ? 'Croatian (hr)' : 'English (en)'}`,
    `Return ONLY valid JSON:`,
    `{`,
    `  "arcSummary": "1-sentence summary of the rewritten conversational flow",`,
    `  "emotionalTrajectory": "e.g. guarded hesitation -> sharp confrontation -> hushed realization",`,
    `  "updates": [ { "blockId": "...", "text": "...", "directorNotes": "...", "pauseAfterMs": 320, "rationale": "..." } ]`,
    `}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  try {
    const apiRes = await callGeminiGenerateContent({
      modelId,
      apiKey,
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: direction.intensity === 'bold' ? 0.8 : direction.intensity === 'subtle' ? 0.4 : 0.65,
        responseMimeType: 'application/json',
      },
      fetchImpl,
      abortSignal,
    });

    if (!apiRes.ok || !apiRes.rawText) {
      return buildFallbackSequenceDoctor({
        selectedBlocks,
        speakers,
        language,
        direction,
        dialect,
        dubrovnikRegister,
      });
    }

    const parsed = extractJsonFromGeminiText<{
      arcSummary?: string;
      emotionalTrajectory?: string;
      updates?: Array<{
        blockId?: string;
        text?: string;
        directorNotes?: string;
        pauseAfterMs?: number;
        rationale?: string;
      }>;
    }>(apiRes.rawText);

    if (!parsed || !Array.isArray(parsed.updates) || parsed.updates.length === 0) {
      return buildFallbackSequenceDoctor({
        selectedBlocks,
        speakers,
        language,
        direction,
        dialect,
        dubrovnikRegister,
      });
    }

    const updateById = new Map(
      parsed.updates
        .filter((u) => u && typeof u.blockId === 'string')
        .map((u) => [u.blockId!, u])
    );

    const diffs: SequenceDoctorBlockDiff[] = selectedBlocks.map((blk, idx) => {
      const spk = speakers.find((s) => s.id === blk.speakerId);
      const upd = updateById.get(blk.id) ?? parsed.updates![idx];
      return {
        blockId: blk.id,
        blockOrder: blk.order,
        speakerName: spk?.name ?? blk.type.toUpperCase(),
        beforeText: blk.text,
        afterText: (upd?.text || blk.text).trim(),
        beforeDirectorNotes: blk.directorNotes,
        afterDirectorNotes: (upd?.directorNotes ?? blk.directorNotes ?? '').trim(),
        beforePauseMs: blk.pauseAfterMs,
        afterPauseMs:
          typeof upd?.pauseAfterMs === 'number'
            ? Math.max(80, Math.min(2500, Math.round(upd.pauseAfterMs)))
            : blk.pauseAfterMs,
        rationale: upd?.rationale?.trim() || '',
      };
    });

    return {
      arcSummary:
        parsed.arcSummary?.trim() ||
        `Reworked ${selectedBlocks.length}-block sequence (${direction.tone} / ${direction.dynamic}).`,
      emotionalTrajectory: parsed.emotionalTrajectory?.trim() || '',
      direction,
      diffs,
    };
  } catch (err) {
    if (abortSignal?.aborted || (err as Error)?.name === 'AbortError') {
      throw err;
    }
    return buildFallbackSequenceDoctor({
      selectedBlocks,
      speakers,
      language,
      direction,
      dialect,
      dubrovnikRegister,
    });
  }
}

