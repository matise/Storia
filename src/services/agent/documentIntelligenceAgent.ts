import {
  BlockType,
  CoWriterAttachment,
  CoWriterBeatBlockDraft,
  CoWriterBeatCandidate,
  CroatianDialect,
  DubrovnikRegister,
  GeminiTextModelId,
  Gender,
  Speaker,
  SupportedLanguage,
} from '../../types/storia';
import {
  AgentPipelineProgress,
  AgentRunBlackboard,
  CastExtractionCardMember,
  DetectedDocumentKind,
  DocumentAnalysisCardData,
  DocumentDiscoveredSpeaker,
  DocumentSectionSpan,
  DocumentStructureMap,
} from '../../types/agent';
import {
  callGeminiGenerateContent,
  extractJsonFromGeminiText,
  GeminiTokenUsage,
} from '../geminiClient';
import { parsePodcastTranscriptDocument } from './podcastTranscriptParser';
import {
  DEFAULT_MAX_DOC_CHARS_PER_CHUNK,
  mergeTokenUsage,
  partitionDocumentIntoChunks,
} from './contextChunker';
import {
  recordBlackboardDocumentMap,
  recordBlackboardFinding,
  recordBlackboardPhase,
} from './agentBlackboard';
import { buildWorkingLanguageResonance } from './languageCraftEngine';

export interface DocumentReconOptions {
  attachment?: CoWriterAttachment;
  rawText?: string;
  documentName?: string;
  existingSpeakers?: Speaker[];
  languageHint?: SupportedLanguage;
  dialectHint?: CroatianDialect;
  dubrovnikRegister?: DubrovnikRegister;
  apiKey?: string | null;
  modelId?: GeminiTextModelId;
  fetchImpl?: typeof fetch;
  abortSignal?: AbortSignal;
  blackboard?: AgentRunBlackboard;
  onProgress?: (progress: AgentPipelineProgress) => void;
}

export interface DocumentExtractionOptions extends DocumentReconOptions {
  structureMap?: DocumentStructureMap;
  instruction?: string;
  maxCharsPerChunk?: number;
}

export interface DocumentExtractionResult {
  analysis: DocumentAnalysisCardData;
  executionSource: 'gemini_live' | 'local_fallback' | 'hybrid';
  modelUsed?: string;
  fallbackReason?: string;
  tokenUsage?: GeminiTokenUsage;
}

const VALID_DOC_KINDS: ReadonlySet<DetectedDocumentKind> = new Set([
  'podcast_transcript',
  'screenplay_fountain',
  'stage_play',
  'audio_drama_script',
  'prose_narrative',
  'character_bible',
  'interview_notes',
  'mixed_document',
]);

function normalizeGender(raw?: string): Gender {
  const lower = (raw ?? '').trim().toLowerCase();
  if (lower === 'female' || lower === 'ženski' || lower === 'f') return 'female';
  if (lower === 'male' || lower === 'muški' || lower === 'm') return 'male';
  if (lower === 'non-binary' || lower === 'nonbinary') return 'non-binary';
  if (lower === 'other') return 'other';
  return 'neutral';
}

function detectLanguageFromText(
  text: string,
  fallback: SupportedLanguage
): SupportedLanguage {
  const sample = text.slice(0, 4000).toLowerCase();
  const hrHits = (
    sample.match(/\b(je|sam|nije|što|kako|ali|samo|već|nego|ovdje|kada|gdje|voditelj|sugovornici|epizoda|scena|č|ć|ž|š|đ)\b/g) ??
    []
  ).length;
  const enHits = (
    sample.match(/\b(the|and|that|with|from|have|this|what|when|where|speaker|host|episode|scene|dialogue)\b/g) ??
    []
  ).length;
  if (hrHits > enHits * 1.25 && hrHits >= 3) return 'hr';
  if (enHits > hrHits * 1.25 && enHits >= 3) return 'en';
  return fallback;
}

function detectDialectFromText(
  text: string,
  lang: SupportedLanguage,
  fallback: CroatianDialect = 'standard'
): CroatianDialect {
  if (lang !== 'hr') return 'standard';
  const sample = text.slice(0, 6000).toLowerCase();
  if (
    /\b(gospar|sinjora|furesti|funjestra|skalin|pantaruo|ožica|butiga|škerac|lazaret|stradun|dubrovačk|raguz|čeljad|mučat|pasat|arivat)\b/.test(
      sample
    )
  ) {
    return 'dubrovnik';
  }
  return fallback;
}

function matchExistingSpeaker(
  canonicalName: string,
  aliases: string[],
  existingSpeakers: Speaker[]
): Speaker | undefined {
  if (existingSpeakers.length === 0) return undefined;
  const candidates = [canonicalName, ...aliases]
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  for (const cand of candidates) {
    const exact = existingSpeakers.find((s) => s.name.toLowerCase() === cand);
    if (exact) return exact;
  }
  for (const cand of candidates) {
    if (cand.length < 3) continue;
    const partial = existingSpeakers.find(
      (s) =>
        s.name.toLowerCase().includes(cand) || cand.includes(s.name.toLowerCase())
    );
    if (partial) return partial;
  }
  return undefined;
}

/**
 * Deterministic multi-format local reconnaissance fallback:
 * Handles podcast transcripts, Fountain/screenplays (`UPPERCASE NAME\nLine`),
 * stage plays (`Name (cue): Line`), markdown bold cues (`**Name**: Line`),
 * character bibles, and mixed documents with non-script preamble notes.
 */
export function buildLocalDocumentStructureMap(options: {
  text: string;
  documentName: string;
  existingSpeakers: Speaker[];
  languageHint: SupportedLanguage;
  dialectHint?: CroatianDialect;
  dubrovnikRegister?: DubrovnikRegister;
}): DocumentStructureMap {
  const {
    text,
    documentName,
    existingSpeakers,
    languageHint,
    dialectHint = 'standard',
    dubrovnikRegister = 'contemporary',
  } = options;

  const normalizedText = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const detectedLanguage = detectLanguageFromText(normalizedText, languageHint);
  const detectedDialect = detectDialectFromText(
    normalizedText,
    detectedLanguage,
    dialectHint
  );

  // First try structured podcast transcript parser
  const podcastParsed = parsePodcastTranscriptDocument({
    text: normalizedText,
    speakers: existingSpeakers,
    language: detectedLanguage,
    sourceFileName: documentName,
  });

  const lines = normalizedText.split('\n');
  const speakerCounts = new Map<string, number>();
  const sections: DocumentSectionSpan[] = [];
  let scriptStartChar = 0;
  let foundFirstCue = false;
  let runningOffset = 0;

  let colonCueCount = 0;
  let fountainCueCount = 0;
  let sfxCueCount = 0;
  let proseQuoteCount = 0;

  const fountainNameRegex = /^([A-ZČĆŽŠĐ][A-ZČĆŽŠĐ0-9 .'-]{1,28})(?:\s*\([^)]+\))?$/;
  const colonSpeakerRegex =
    /^(?:\*\*|__)?([A-ZČĆŽŠĐa-zčćžšđ][A-ZČĆŽŠĐa-zčćžšđ0-9 .'"-]{1,30}?)(?:\*\*|__)?(?:\s*\(([^)]+)\))?\s*:\s+(.+)$/;
  const sectionLineRegex =
    /^(?:#{1,4}\s+|\[(\d{1,2}:\d{2}(?::\d{2})?)\]\s*|((?:SCENE|SCENA|ACT|ČIN|PART|DIO|CHAPTER|POGLAVLJE|INT\.|EXT\.)\b.*))/i;
  const sfxLineRegex = /^\[(?:SFX|SOUND|ZVUK|FX)\s*[:\-]?\s*(.+)\]$/i;
  const metaSkipKeys = new Set([
    'format', 'vrsta', 'type', 'tema', 'topic', 'naslov', 'title', 'datum', 'date',
    'autor', 'author', 'author memo', 'memo', 'opis', 'description', 'sažetak', 'summary',
    'sugovornici', 'speakers', 'hosts', 'voditelji', 'trajanje', 'duration', 'napomena',
    'note', 'notes', 'production notes', 'director note', 'premise', 'synopsis', 'logline',
    'background', 'http', 'https',
  ]);
  const metaSkipPattern = /\b(memo|note|notes|bilješk|napomen|premise|synopsis|format|topic|tema|summary|sažetak|production|background)\b/i;

  // Pre-count colon labels across the whole document so single-occurrence preamble headers
  // (e.g. "Author memo: ...") are never mistaken for recurring dialogue speakers.
  const preColonCounts = new Map<string, number>();
  for (const rawLine of lines) {
    const m = rawLine.trim().match(colonSpeakerRegex);
    if (m) {
      const lbl = m[1].trim();
      preColonCounts.set(lbl.toLowerCase(), (preColonCounts.get(lbl.toLowerCase()) ?? 0) + 1);
    }
  }

  let inferredTitle = '';

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    const lineStart = runningOffset;
    runningOffset += rawLine.length + 1;

    if (!trimmed) continue;

    if (!inferredTitle && i < 6 && trimmed.length <= 100 && !trimmed.includes(':')) {
      inferredTitle = trimmed.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim();
    }

    if (sfxLineRegex.test(trimmed)) {
      sfxCueCount += 1;
      if (!foundFirstCue) {
        scriptStartChar = lineStart;
        foundFirstCue = true;
      }
      continue;
    }

    const secMatch = trimmed.match(sectionLineRegex);
    if (secMatch && trimmed.length <= 110) {
      if (sections.length > 0) {
        sections[sections.length - 1].endChar = lineStart;
      }
      sections.push({
        index: sections.length,
        title: trimmed.replace(/^#+\s*/, '').replace(/\*\*/g, '').trim(),
        timestamp: secMatch[1]?.trim(),
        startChar: lineStart,
        endChar: normalizedText.length,
      });
      if (
        !foundFirstCue &&
        /^(?:SCENE|SCENA|ACT|ČIN|INT\.|EXT\.|\[\d{1,2}:\d{2})/i.test(trimmed)
      ) {
        scriptStartChar = lineStart;
        foundFirstCue = true;
      }
      continue;
    }

    const colonMatch = trimmed.match(colonSpeakerRegex);
    if (colonMatch) {
      const label = colonMatch[1].trim();
      const labelLower = label.toLowerCase();
      const occurrences = preColonCounts.get(labelLower) ?? 0;
      const isUppercaseCue = label === label.toUpperCase() && /[A-ZČĆŽŠĐ]/.test(label);
      const isKnownSpeaker = Boolean(matchExistingSpeaker(label, [], existingSpeakers));
      if (
        !metaSkipKeys.has(labelLower) &&
        !metaSkipPattern.test(label) &&
        label.split(/\s+/).length <= 3 &&
        (occurrences >= 2 || isUppercaseCue || isKnownSpeaker)
      ) {
        colonCueCount += 1;
        speakerCounts.set(label, (speakerCounts.get(label) ?? 0) + 1);
        if (!foundFirstCue) {
          scriptStartChar = lineStart;
          foundFirstCue = true;
        }
        continue;
      }
    }

    // Screenplay / Fountain cue: UPPERCASE line followed by non-empty dialogue line
    const nextTrimmed = (lines[i + 1] ?? '').trim();
    if (
      fountainNameRegex.test(trimmed) &&
      trimmed === trimmed.toUpperCase() &&
      !/^(INT\.|EXT\.|FADE|CUT TO|SCENE|ACT)/.test(trimmed) &&
      nextTrimmed.length > 0 &&
      nextTrimmed !== nextTrimmed.toUpperCase()
    ) {
      const cleanName = trimmed.replace(/\s*\([^)]+\)$/, '').trim();
      fountainCueCount += 1;
      speakerCounts.set(cleanName, (speakerCounts.get(cleanName) ?? 0) + 1);
      if (!foundFirstCue) {
        scriptStartChar = lineStart;
        foundFirstCue = true;
      }
      continue;
    }

    if (/["„“«»].+["“”»]|^[—–-]\s+\S/.test(trimmed)) {
      proseQuoteCount += 1;
    }
  }

  let documentKind: DetectedDocumentKind = 'prose_narrative';
  let formulationPattern = 'Narrative prose with embedded dialogue';

  const hasExplicitPodcastMarkers = Boolean(
    podcastParsed &&
      (podcastParsed.format ||
        podcastParsed.declaredSpeakers.length > 0 ||
        /\b(podcast|transkript|voditelj\s+\d|host\s+\d)\b/i.test(normalizedText.slice(0, 800)))
  );

  if (hasExplicitPodcastMarkers && sfxCueCount === 0) {
    documentKind = 'podcast_transcript';
    formulationPattern =
      'Structured podcast transcript (Metadata header + Timestamped sections + Speaker: dialogue)';
  } else if (fountainCueCount >= 2 && fountainCueCount >= colonCueCount) {
    documentKind = 'screenplay_fountain';
    formulationPattern = 'Fountain/Screenplay format (UPPERCASE SPEAKER cue above dialogue lines)';
  } else if (colonCueCount >= 2 && sfxCueCount >= 1) {
    documentKind = 'audio_drama_script';
    formulationPattern = 'Audio drama script (Speaker: dialogue + [SFX] cues)';
  } else if (podcastParsed && scriptStartChar <= 220) {
    documentKind = 'podcast_transcript';
    formulationPattern = 'Structured dialogue/podcast transcript (Speaker: dialogue)';
  } else if (colonCueCount >= 2) {
    documentKind = scriptStartChar > 220 ? 'mixed_document' : 'stage_play';
    formulationPattern =
      scriptStartChar > 220
        ? 'Mixed document (preamble/notes followed by Speaker: dialogue script)'
        : 'Dialogue script (Speaker: line format)';
  } else if (/\b(character bible|likovi|persona|archetype|biografij|uloga)\b/i.test(normalizedText)) {
    documentKind = 'character_bible';
    formulationPattern = 'Character bible / cast dossier prose';
  }

  const discoveredSpeakers: DocumentDiscoveredSpeaker[] = [];
  const rankedLabels = podcastParsed
    ? podcastParsed.declaredSpeakers.length > 0
      ? podcastParsed.declaredSpeakers
      : Array.from(speakerCounts.keys())
    : Array.from(speakerCounts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([k]) => k);

  for (const lbl of rankedLabels.slice(0, 12)) {
    const matched = matchExistingSpeaker(lbl, [], existingSpeakers);
    discoveredSpeakers.push({
      canonicalName: lbl,
      aliases: [],
      inferredGender: matched?.gender ?? 'neutral',
      inferredAge: matched?.age ?? '30s',
      roleSummary:
        documentKind === 'podcast_transcript' ? 'Podcast participant' : 'Script speaker',
      personaHints: matched?.personaPrompt ?? `Discovered speaker "${lbl}" in ${documentName}.`,
      speakingStyle: matched?.actingNotes ?? 'Natural conversational delivery',
      estimatedTurns: speakerCounts.get(lbl) ?? 1,
      matchedExistingSpeakerId: matched?.id,
      matchedExistingSpeakerName: matched?.name,
    });
  }

  return {
    documentName,
    documentKind,
    detectedLanguage,
    detectedDialect,
    detectedRegister: detectedDialect === 'dubrovnik' ? dubrovnikRegister : undefined,
    inferredTitle:
      podcastParsed?.title ||
      inferredTitle ||
      documentName.replace(/\.[^.]+$/, '') ||
      'Imported Document',
    inferredSynopsis:
      podcastParsed?.topic ||
      normalizedText.slice(0, 260).replace(/\s+/g, ' ').trim(),
    inferredGenre:
      documentKind === 'podcast_transcript'
        ? detectedLanguage === 'hr'
          ? 'Analitički Podcast'
          : 'Podcast Episode'
        : detectedLanguage === 'hr'
          ? 'Audio-Drama'
          : 'Audio Drama',
    scriptStartChar,
    scriptEndChar: normalizedText.length,
    hasNonScriptPreamble: scriptStartChar > 220,
    formulationPattern,
    discoveredSpeakers,
    sections,
    totalChars: normalizedText.length,
    confidence:
      podcastParsed || colonCueCount >= 2 || fountainCueCount >= 2
        ? 0.85
        : proseQuoteCount >= 2
          ? 0.65
          : 0.5,
    executionSource: 'local_fallback',
  };
}

/**
 * Pass 1 — Structural Reconnaissance & Contextual Document Mapping.
 * Intuitively scans the document to locate where the script lives, who is speaking (merging aliases),
 * what language/dialect/tone it uses, and how it maps onto existing cast members.
 */
export async function analyzeDocumentStructure(
  options: DocumentReconOptions
): Promise<{
  structureMap: DocumentStructureMap;
  tokenUsage?: GeminiTokenUsage;
  fallbackReason?: string;
}> {
  const {
    attachment,
    rawText,
    documentName = attachment?.name ?? 'document.txt',
    existingSpeakers = [],
    languageHint = 'hr',
    dialectHint = 'standard',
    dubrovnikRegister = 'contemporary',
    apiKey,
    modelId = 'gemini-3-flash-preview',
    fetchImpl = typeof fetch !== 'undefined' ? fetch : undefined,
    abortSignal,
    blackboard,
    onProgress,
  } = options;

  const text = rawText ?? attachment?.textContent ?? '';
  const docKey = attachment?.id ?? `${documentName}:${text.length}`;

  if (blackboard?.documentMaps[docKey]) {
    return { structureMap: blackboard.documentMaps[docKey] };
  }

  onProgress?.({
    phase: 'grounding',
    label:
      languageHint === 'hr'
        ? `Analiza strukture dokumenta: ${documentName}`
        : `Pass 1: Analyzing document structure (${documentName})`,
    detail:
      languageHint === 'hr'
        ? 'Otkrivanje govornika, granica scenarija, jezika i tona...'
        : 'Discovering speakers, script boundaries, formulation pattern & language...',
  });
  recordBlackboardPhase(blackboard, 'grounding');

  const localMap = buildLocalDocumentStructureMap({
    text,
    documentName,
    existingSpeakers,
    languageHint,
    dialectHint,
    dubrovnikRegister,
  });

  if (!apiKey || apiKey.trim().length < 10 || !fetchImpl) {
    recordBlackboardDocumentMap(blackboard, docKey, localMap);
    return {
      structureMap: localMap,
      fallbackReason: 'No Gemini API key configured',
    };
  }

  // Construct smart reconnaissance sample (full text if <= 14k chars; otherwise head + mid + tail)
  const sampleText =
    text.length <= 14000
      ? text
      : [
          `[DOCUMENT HEAD (chars 0..6000 of ${text.length})]:\n${text.slice(0, 6000)}`,
          `[DOCUMENT MIDDLE (chars ${Math.floor(text.length * 0.45)}..${Math.floor(text.length * 0.45) + 4000})]:\n${text.slice(
            Math.floor(text.length * 0.45),
            Math.floor(text.length * 0.45) + 4000
          )}`,
          `[DOCUMENT TAIL (last 3500 chars)]:\n${text.slice(-3500)}`,
        ].join('\n\n---\n\n');

  const existingCastList =
    existingSpeakers.length > 0
      ? existingSpeakers
          .map((s) => `- ${s.id}: "${s.name}" (${s.gender}, ${s.age}) — ${s.personaPrompt.slice(0, 100)}`)
          .join('\n')
      : 'None yet';

  const reconPrompt = [
    `You are an elite Studio Script Supervisor performing PASS 1 DOCUMENT RECONNAISSANCE before extracting dialogue or cast.`,
    `Inspect "${documentName}" (${text.length} chars) carefully and figure out:`,
    `1. What kind of document is this? ("podcast_transcript" | "screenplay_fountain" | "stage_play" | "audio_drama_script" | "prose_narrative" | "character_bible" | "interview_notes" | "mixed_document")`,
    `2. WHERE does the actual performable script/dialogue begin and end? Provide an exact short verbatim anchor line "scriptStartSnippet" where dialogue/story begins (skipping notes, outlines, or metadata headers).`,
    `3. HOW is dialogue formulated? (e.g. "Speaker: line", "UPPERCASE NAME\\nline", prose quotes with attribution, timestamps, [SFX] cues).`,
    `4. WHO are all the speakers/characters? Merge aliases (e.g. "Matija", "Mate", "Foxy" -> one canonical speaker with aliases[]), infer gender/age/personality/speakingStyle from how they speak AND how others address them, and map to existing project speakers if they match!`,
    `5. What working language ("hr" | "en") and Croatian dialect ("standard" | "dubrovnik") does the document actually use?`,
    `EXISTING PROJECT CAST:\n${existingCastList}`,
    `Return ONLY valid JSON:`,
    `{`,
    `  "documentKind": "...",`,
    `  "detectedLanguage": "hr" | "en",`,
    `  "detectedDialect": "standard" | "dubrovnik",`,
    `  "detectedRegister": "contemporary" | "traditional" | "classical",`,
    `  "inferredTitle": "...",`,
    `  "inferredSynopsis": "1-2 sentences",`,
    `  "inferredGenre": "...",`,
    `  "scriptStartSnippet": "exact first line of performable script or empty string",`,
    `  "hasNonScriptPreamble": true | false,`,
    `  "formulationPattern": "clear description of how speakers, directions, and SFX are formatted",`,
    `  "discoveredSpeakers": [`,
    `    {`,
    `      "canonicalName": "...",`,
    `      "aliases": ["..."],`,
    `      "inferredGender": "male"|"female"|"non-binary"|"neutral",`,
    `      "inferredAge": "...",`,
    `      "roleSummary": "...",`,
    `      "personaHints": "2 sentences grounded in the document",`,
    `      "speakingStyle": "cadence, dialect, tone cues",`,
    `      "estimatedTurns": 5,`,
    `      "matchedExistingSpeakerId": "optional existing id or null"`,
    `    }`,
    `  ],`,
    `  "sectionTitles": ["Section 1", "..."]`,
    `}`,
  ].join('\n');

  const parts: Array<Record<string, unknown>> = [{ text: reconPrompt }];
  if (attachment?.dataUrl && attachment.dataUrl.startsWith('data:')) {
    const base64Data = attachment.dataUrl.slice(attachment.dataUrl.indexOf(',') + 1);
    parts.push({
      inlineData: {
        mimeType: attachment.mimeType || (attachment.isImage ? 'image/png' : 'application/pdf'),
        data: base64Data,
      },
    });
  } else if (sampleText) {
    parts.push({ text: `[DOCUMENT CONTENT]\n${sampleText}\n[END DOCUMENT CONTENT]` });
  }

  const apiRes = await callGeminiGenerateContent({
    modelId,
    apiKey,
    contents: [{ role: 'user', parts }],
    generationConfig: {
      temperature: 0.2,
      responseMimeType: 'application/json',
    },
    fetchImpl,
    abortSignal,
  });

  if (!apiRes.ok || !apiRes.rawText) {
    recordBlackboardDocumentMap(blackboard, docKey, localMap);
    return {
      structureMap: localMap,
      fallbackReason: apiRes.errorMessage || `Gemini API failed (${apiRes.errorCode})`,
    };
  }

  const parsed = extractJsonFromGeminiText<{
    documentKind?: string;
    detectedLanguage?: string;
    detectedDialect?: string;
    detectedRegister?: string;
    inferredTitle?: string;
    inferredSynopsis?: string;
    inferredGenre?: string;
    scriptStartSnippet?: string;
    hasNonScriptPreamble?: boolean;
    formulationPattern?: string;
    discoveredSpeakers?: Array<{
      canonicalName?: string;
      aliases?: string[];
      inferredGender?: string;
      inferredAge?: string;
      roleSummary?: string;
      personaHints?: string;
      speakingStyle?: string;
      estimatedTurns?: number;
      matchedExistingSpeakerId?: string | null;
    }>;
    sectionTitles?: string[];
  }>(apiRes.rawText);

  if (!parsed) {
    recordBlackboardDocumentMap(blackboard, docKey, localMap);
    return {
      structureMap: localMap,
      tokenUsage: apiRes.usage,
      fallbackReason: 'Could not parse document reconnaissance JSON',
    };
  }

  // Locate scriptStartChar accurately from scriptStartSnippet if provided
  let scriptStartChar = localMap.scriptStartChar;
  if (parsed.scriptStartSnippet && parsed.scriptStartSnippet.trim().length >= 4 && text) {
    const foundIdx = text.indexOf(parsed.scriptStartSnippet.trim());
    if (foundIdx >= 0) {
      scriptStartChar = foundIdx;
    }
  }

  const discoveredSpeakers: DocumentDiscoveredSpeaker[] = Array.isArray(
    parsed.discoveredSpeakers
  )
    ? parsed.discoveredSpeakers
        .filter((s) => s && typeof s.canonicalName === 'string' && s.canonicalName.trim())
        .map((s) => {
          const name = s.canonicalName!.trim();
          const aliases = Array.isArray(s.aliases)
            ? s.aliases.filter((a): a is string => typeof a === 'string' && a.trim().length > 0)
            : [];
          const explicitMatch = s.matchedExistingSpeakerId
            ? existingSpeakers.find((es) => es.id === s.matchedExistingSpeakerId)
            : undefined;
          const fallbackMatch =
            explicitMatch ?? matchExistingSpeaker(name, aliases, existingSpeakers);

          return {
            canonicalName: name,
            aliases,
            inferredGender: normalizeGender(s.inferredGender),
            inferredAge: s.inferredAge ? String(s.inferredAge) : '30s',
            roleSummary: s.roleSummary?.trim() || 'Speaker',
            personaHints: s.personaHints?.trim() || '',
            speakingStyle: s.speakingStyle?.trim() || 'Natural delivery',
            estimatedTurns: Math.max(1, Number(s.estimatedTurns) || 1),
            matchedExistingSpeakerId: fallbackMatch?.id,
            matchedExistingSpeakerName: fallbackMatch?.name,
          };
        })
    : localMap.discoveredSpeakers;

  const docKind: DetectedDocumentKind =
    parsed.documentKind && VALID_DOC_KINDS.has(parsed.documentKind as DetectedDocumentKind)
      ? (parsed.documentKind as DetectedDocumentKind)
      : localMap.documentKind;

  const detectedLanguage: SupportedLanguage =
    parsed.detectedLanguage === 'en' || parsed.detectedLanguage === 'hr'
      ? parsed.detectedLanguage
      : localMap.detectedLanguage;

  const detectedDialect: CroatianDialect =
    parsed.detectedDialect === 'dubrovnik' || parsed.detectedDialect === 'standard'
      ? parsed.detectedDialect
      : localMap.detectedDialect;

  const structureMap: DocumentStructureMap = {
    documentName,
    documentKind: docKind,
    detectedLanguage,
    detectedDialect,
    detectedRegister:
      parsed.detectedRegister === 'classical' ||
      parsed.detectedRegister === 'traditional' ||
      parsed.detectedRegister === 'contemporary'
        ? parsed.detectedRegister
        : localMap.detectedRegister,
    inferredTitle: parsed.inferredTitle?.trim() || localMap.inferredTitle,
    inferredSynopsis: parsed.inferredSynopsis?.trim() || localMap.inferredSynopsis,
    inferredGenre: parsed.inferredGenre?.trim() || localMap.inferredGenre,
    scriptStartChar,
    scriptEndChar: text.length,
    hasNonScriptPreamble:
      typeof parsed.hasNonScriptPreamble === 'boolean'
        ? parsed.hasNonScriptPreamble
        : scriptStartChar > 220,
    formulationPattern:
      parsed.formulationPattern?.trim() || localMap.formulationPattern,
    discoveredSpeakers:
      discoveredSpeakers.length > 0 ? discoveredSpeakers : localMap.discoveredSpeakers,
    sections: localMap.sections,
    totalChars: text.length,
    confidence: 0.94,
    executionSource: 'gemini_live',
  };

  recordBlackboardDocumentMap(blackboard, docKey, structureMap);
  recordBlackboardFinding(
    blackboard,
    `Document "${documentName}" identified as ${structureMap.documentKind} (${structureMap.detectedLanguage.toUpperCase()}) with ${structureMap.discoveredSpeakers.length} speakers: ${structureMap.discoveredSpeakers.map((s) => s.canonicalName).join(', ')}`
  );

  return {
    structureMap,
    tokenUsage: apiRes.usage,
  };
}

/**
 * Multi-format offline fallback extractor (handles Fountain, stage plays, colon dialogue,
 * podcast transcripts, and prose paragraphs without requiring a live API call).
 */
function extractBlocksLocallyFromDocument(options: {
  text: string;
  structureMap: DocumentStructureMap;
  existingSpeakers: Speaker[];
}): CoWriterBeatBlockDraft[] {
  const { text, structureMap, existingSpeakers } = options;

  // 1. Podcast transcript parser fast-path (only when document was classified as a podcast transcript)
  if (structureMap.documentKind === 'podcast_transcript') {
    const podcastParsed = parsePodcastTranscriptDocument({
      text,
      speakers: existingSpeakers,
      language: structureMap.detectedLanguage,
      sourceFileName: structureMap.documentName,
    });
    if (podcastParsed && podcastParsed.directCandidate.blocks.length > 0) {
      return podcastParsed.directCandidate.blocks;
    }
  }

  const scriptSlice = text.slice(
    structureMap.scriptStartChar,
    structureMap.scriptEndChar
  );
  const lines = scriptSlice.replace(/\r\n/g, '\n').split('\n');
  const blocks: CoWriterBeatBlockDraft[] = [];

  const speakerLookup = (label: string): string | undefined => {
    const lower = label.trim().toLowerCase();
    const disc = structureMap.discoveredSpeakers.find(
      (d) =>
        d.canonicalName.toLowerCase() === lower ||
        d.aliases.some((a) => a.toLowerCase() === lower)
    );
    if (disc?.matchedExistingSpeakerId) return disc.matchedExistingSpeakerId;
    const direct = existingSpeakers.find(
      (s) =>
        s.name.toLowerCase() === lower ||
        s.name.toLowerCase().includes(lower) ||
        lower.includes(s.name.toLowerCase())
    );
    if (direct) return direct.id;
    const idx = structureMap.discoveredSpeakers.findIndex(
      (d) => d.canonicalName.toLowerCase() === lower
    );
    if (idx >= 0 && existingSpeakers.length > 0) {
      return existingSpeakers[idx % existingSpeakers.length].id;
    }
    return existingSpeakers[0]?.id;
  };

  const sfxRegex = /^\[(?:SFX|SOUND|ZVUK|FX)\s*[:\-]?\s*(.+)\]$/i;
  const colonRegex =
    /^(?:\*\*|__)?([A-ZČĆŽŠĐa-zčćžšđ][A-ZČĆŽŠĐa-zčćžšđ0-9 .'"-]{1,30}?)(?:\*\*|__)?(?:\s*\(([^)]+)\))?\s*:\s+(.+)$/;
  const fountainRegex = /^([A-ZČĆŽŠĐ][A-ZČĆŽŠĐ0-9 .'-]{1,28})(?:\s*\(([^)]+)\))?$/;

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i += 1;
      continue;
    }

    const sfxMatch = trimmed.match(sfxRegex);
    if (sfxMatch) {
      blocks.push({
        type: 'sound_effect',
        text: sfxMatch[1].trim(),
        directorNotes: 'foley / atmosphere',
        pauseAfterMs: 400,
      });
      i += 1;
      continue;
    }

    // Scene heading / structural marker before colon speaker regex so "SCENE 1: KUPARI" isn't treated as a speaker
    if (/^(?:INT\.|EXT\.|SCENE|SCENA|ACT|ČIN|#{1,4}\s)/i.test(trimmed)) {
      blocks.push({
        type: 'direction',
        text: trimmed.replace(/^#+\s*/, '').trim(),
        pauseAfterMs: 500,
      });
      i += 1;
      continue;
    }

    const colonMatch = trimmed.match(colonRegex);
    if (colonMatch) {
      const spkName = colonMatch[1].trim();
      const cue = colonMatch[2]?.trim();
      const lineText = colonMatch[3].trim();
      blocks.push({
        type: 'dialogue',
        speakerId: speakerLookup(spkName),
        text: lineText,
        directorNotes: cue || `${spkName} — natural`,
        pauseAfterMs: 400,
      });
      i += 1;
      continue;
    }

    // Fountain uppercase speaker cue + subsequent lines
    const fountainMatch = trimmed.match(fountainRegex);
    if (
      fountainMatch &&
      trimmed === trimmed.toUpperCase() &&
      !/^(INT\.|EXT\.|FADE|CUT TO|SCENE|ACT)/.test(trimmed) &&
      i + 1 < lines.length &&
      lines[i + 1].trim().length > 0
    ) {
      const spkName = fountainMatch[1].trim();
      let cue = fountainMatch[2]?.trim() ?? '';
      let j = i + 1;
      const speechLines: string[] = [];
      while (j < lines.length && lines[j].trim().length > 0) {
        const l = lines[j].trim();
        if (l.startsWith('(') && l.endsWith(')') && speechLines.length === 0) {
          cue = l.slice(1, -1).trim();
        } else {
          speechLines.push(l);
        }
        j += 1;
      }
      if (speechLines.length > 0) {
        blocks.push({
          type: 'dialogue',
          speakerId: speakerLookup(spkName),
          text: speechLines.join(' '),
          directorNotes: cue || `${spkName} — natural`,
          pauseAfterMs: 400,
        });
      }
      i = j;
      continue;
    }

    // Scene heading / Narration fallback
    if (/^(?:INT\.|EXT\.|SCENE|SCENA|ACT|ČIN|#{1,4}\s)/i.test(trimmed)) {
      blocks.push({
        type: 'direction',
        text: trimmed.replace(/^#+\s*/, '').trim(),
        pauseAfterMs: 500,
      });
    } else if (trimmed.length >= 12) {
      blocks.push({
        type: 'narration',
        speakerId: existingSpeakers[0]?.id,
        text: trimmed,
        directorNotes: 'narrative delivery',
        pauseAfterMs: 500,
      });
    }
    i += 1;
  }

  return blocks;
}

/**
 * Pass 2 — Context-Grounded Chunked Script & Cast Extraction.
 * Runs Pass 1 Reconnaissance (or reuses cached DocumentStructureMap), then traverses the
 * script region in scene/section chunks carrying the canonical speaker map & formatting rules,
 * fusing ALL extracted turns cleanly with zero artificial 10-block cap.
 */
export async function extractScriptFromDocument(
  options: DocumentExtractionOptions
): Promise<DocumentExtractionResult> {
  const {
    attachment,
    rawText,
    documentName = attachment?.name ?? 'document.txt',
    existingSpeakers = [],
    languageHint = 'hr',
    dialectHint = 'standard',
    dubrovnikRegister = 'contemporary',
    instruction = '',
    maxCharsPerChunk = DEFAULT_MAX_DOC_CHARS_PER_CHUNK,
    apiKey,
    modelId = 'gemini-3-flash-preview',
    fetchImpl = typeof fetch !== 'undefined' ? fetch : undefined,
    abortSignal,
    blackboard,
    onProgress,
  } = options;

  const text = rawText ?? attachment?.textContent ?? '';
  let aggregatedUsage: GeminiTokenUsage | undefined;
  let fallbackReason: string | undefined;

  // Pass 1: Structural Reconnaissance
  let structureMap = options.structureMap;
  if (!structureMap) {
    const recon = await analyzeDocumentStructure({
      attachment,
      rawText: text,
      documentName,
      existingSpeakers,
      languageHint,
      dialectHint,
      dubrovnikRegister,
      apiKey,
      modelId,
      fetchImpl,
      abortSignal,
      blackboard,
      onProgress,
    });
    structureMap = recon.structureMap;
    aggregatedUsage = mergeTokenUsage(aggregatedUsage, recon.tokenUsage);
    if (recon.fallbackReason) fallbackReason = recon.fallbackReason;
  }

  const effectiveLang = structureMap.detectedLanguage;
  const effectiveDialect = structureMap.detectedDialect;
  const isHr = effectiveLang === 'hr';

  // Map discovered speakers to CastExtractionCardMember proposals
  const extractedCast: CastExtractionCardMember[] =
    structureMap.discoveredSpeakers.map((sp, idx) => ({
      name: sp.canonicalName,
      gender: sp.inferredGender,
      age: sp.inferredAge,
      roleSummary: sp.roleSummary,
      personaPrompt: sp.personaHints || `${sp.canonicalName} (${sp.roleSummary})`,
      actingNotes: sp.speakingStyle || 'Natural studio delivery',
      baseVoice:
        sp.inferredGender === 'female'
          ? idx % 2 === 0
            ? 'Aoede'
            : 'Kore'
          : idx % 2 === 0
            ? 'Fenrir'
            : 'Orus',
      stylePrompt: sp.speakingStyle,
      speakingRate: 1.0,
      pitchAdjustment: 0,
      matchedExistingSpeakerId: sp.matchedExistingSpeakerId,
      reconciliationAction: sp.matchedExistingSpeakerId ? 'enrich_existing' : 'create',
    }));

  const resolveSpeakerIdFromName = (rawName?: string): string | undefined => {
    if (!rawName || existingSpeakers.length === 0) return existingSpeakers[0]?.id;
    const lower = rawName.trim().toLowerCase();
    // 1. Check Pass 1 reconciled map first
    const disc = structureMap!.discoveredSpeakers.find(
      (d) =>
        d.canonicalName.toLowerCase() === lower ||
        d.aliases.some((a) => a.toLowerCase() === lower)
    );
    if (disc?.matchedExistingSpeakerId) return disc.matchedExistingSpeakerId;
    // 2. Direct project match
    const byExisting = existingSpeakers.find(
      (s) =>
        s.id === rawName ||
        s.name.toLowerCase() === lower ||
        s.name.toLowerCase().includes(lower) ||
        lower.includes(s.name.toLowerCase())
    );
    if (byExisting) return byExisting.id;
    // 3. Stable index mapping from discovered speaker order
    const discIdx = structureMap!.discoveredSpeakers.findIndex(
      (d) =>
        d.canonicalName.toLowerCase() === lower ||
        d.aliases.some((a) => a.toLowerCase() === lower)
    );
    if (discIdx >= 0) {
      return existingSpeakers[discIdx % existingSpeakers.length]?.id;
    }
    return existingSpeakers[0]?.id;
  };

  // Offline / no-key path
  if (!apiKey || apiKey.trim().length < 10 || !fetchImpl) {
    const localBlocks = extractBlocksLocallyFromDocument({
      text,
      structureMap,
      existingSpeakers,
    });
    const candidate: CoWriterBeatCandidate = {
      id: `doc_imp_${Date.now()}`,
      title: structureMap.inferredTitle,
      rationale: isHr
        ? `Izvučeno ${localBlocks.length} blokova iz "${documentName}" (${structureMap.documentKind}).`
        : `Extracted ${localBlocks.length} block(s) from "${documentName}" (${structureMap.documentKind}).`,
      blocks: localBlocks,
      analyzedFiles: [documentName],
      isParsedTranscript: true,
      parsedEpisodeTitle: structureMap.inferredTitle,
      parsedEpisodeTopic: structureMap.inferredSynopsis,
      speakerMappingSummary: structureMap.discoveredSpeakers.map(
        (d) =>
          `${d.canonicalName} → ${d.matchedExistingSpeakerName ?? (isHr ? 'Novi lik' : 'New Cast')}`
      ),
    };
    return {
      analysis: {
        structureMap,
        extractedCandidate: candidate,
        extractedCast,
        chunksProcessed: 1,
      },
      executionSource: 'local_fallback',
      fallbackReason: fallbackReason ?? 'No Gemini API key configured',
      tokenUsage: aggregatedUsage,
    };
  }

  // Pass 2: Chunked Grounded Extraction across the entire script region
  const docChunks = text
    ? partitionDocumentIntoChunks({
        text,
        scriptStartChar: structureMap.scriptStartChar,
        scriptEndChar: structureMap.scriptEndChar,
        sections: structureMap.sections,
        maxCharsPerChunk,
      })
    : [
        {
          index: 0,
          totalChunks: 1,
          startChar: 0,
          endChar: 0,
          text: '',
        },
      ];

  const speakerMapPrompt = structureMap.discoveredSpeakers
    .map(
      (d) =>
        `- "${d.canonicalName}" (aliases: ${d.aliases.join(', ') || 'none'}, gender: ${d.inferredGender}, mappedSpeakerId: ${d.matchedExistingSpeakerId ?? d.canonicalName}): ${d.speakingStyle}`
    )
    .join('\n');

  const languageResonance = buildWorkingLanguageResonance({
    language: effectiveLang,
    dialect: effectiveDialect,
    dubrovnikRegister: structureMap.detectedRegister ?? dubrovnikRegister,
  });

  const fusedBlocks: CoWriterBeatBlockDraft[] = [];
  let liveChunks = 0;
  let fallbackChunks = 0;
  let lastExtractedTail = '';

  for (const chunk of docChunks) {
    if (abortSignal?.aborted) {
      const err = new Error('Aborted');
      err.name = 'AbortError';
      throw err;
    }

    onProgress?.({
      phase: 'executing',
      label: isHr
        ? `Pass 2: Ekstrakcija scenarija (${chunk.index + 1}/${docChunks.length})`
        : `Pass 2: Extracting script chunk ${chunk.index + 1}/${docChunks.length}`,
      detail: chunk.sectionTitle || documentName,
      chunkIndex: chunk.index + 1,
      totalChunks: docChunks.length,
    });
    recordBlackboardPhase(blackboard, 'executing');

    const extractionPrompt = [
      `You are an elite Audio Drama Script Extractor performing PASS 2 GROUNDED EXTRACTION on chunk ${chunk.index + 1}/${docChunks.length} of "${documentName}".`,
      `PASS 1 DOCUMENT MAP:`,
      `- Kind: ${structureMap.documentKind} | Language: ${effectiveLang.toUpperCase()}${effectiveDialect === 'dubrovnik' ? ' (Dubrovnik)' : ''}`,
      `- Formulation Pattern: ${structureMap.formulationPattern}`,
      `- Canonical Speakers:\n${speakerMapPrompt || 'Infer from text'}`,
      lastExtractedTail
        ? `PREVIOUS CHUNK ENDED WITH (avoid duplicating overlapping lines!):\n"${lastExtractedTail}"`
        : '',
      instruction.trim() ? `USER INSTRUCTION: ${instruction.trim()}` : '',
      languageResonance,
      `EXTRACTION RULES:`,
      `- Extract EVERY dialogue turn, narration paragraph, direction marker, and [SFX] sound effect in this chunk in exact order—do NOT summarize or drop lines unless the document is pure prose being adapted into audio drama.`,
      `- If the chunk is prose narrative (novel/story), faithfully adapt its beats into vivid audio drama blocks (narration + dialogue + tactile sound_effect) preserving every spoken quote verbatim and respecting the author's tone & language.`,
      `- Assign "speakerName" using the exact canonical speaker names from the Pass 1 map, and provide nuanced "directorNotes" and natural "pauseAfterMs" (150-900).`,
      `Return ONLY valid JSON: { "blocks": [ { "type": "dialogue"|"narration"|"sound_effect"|"direction", "speakerName": "...", "text": "...", "directorNotes": "...", "pauseAfterMs": 420 } ] }`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const parts: Array<Record<string, unknown>> = [{ text: extractionPrompt }];
    if (chunk.text) {
      parts.push({
        text: `[CHUNK ${chunk.index + 1}/${docChunks.length}]\n${chunk.text}\n[END CHUNK]`,
      });
    } else if (attachment?.dataUrl && attachment.dataUrl.startsWith('data:')) {
      const base64Data = attachment.dataUrl.slice(attachment.dataUrl.indexOf(',') + 1);
      parts.push({
        inlineData: {
          mimeType: attachment.mimeType || (attachment.isImage ? 'image/png' : 'application/pdf'),
          data: base64Data,
        },
      });
    }

    const apiRes = await callGeminiGenerateContent({
      modelId,
      apiKey,
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.25,
        responseMimeType: 'application/json',
      },
      fetchImpl,
      abortSignal,
    });

    aggregatedUsage = mergeTokenUsage(aggregatedUsage, apiRes.usage);

    if (apiRes.ok && apiRes.rawText) {
      const parsed = extractJsonFromGeminiText<{
        blocks?: Array<{
          type?: string;
          speakerName?: string;
          speakerId?: string;
          text?: string;
          directorNotes?: string;
          pauseAfterMs?: number;
        }>;
      }>(apiRes.rawText);

      if (parsed && Array.isArray(parsed.blocks) && parsed.blocks.length > 0) {
        liveChunks += 1;
        for (const rawBlk of parsed.blocks) {
          const cleanText = typeof rawBlk?.text === 'string' ? rawBlk.text.trim() : '';
          if (!cleanText) continue;
          // Deduplicate overlap boundary line if repeated verbatim from end of previous chunk
          const prevBlock = fusedBlocks[fusedBlocks.length - 1];
          if (
            prevBlock &&
            prevBlock.text.trim().toLowerCase() === cleanText.toLowerCase()
          ) {
            continue;
          }
          const rawType = String(rawBlk.type || 'dialogue');
          const bType: BlockType =
            rawType === 'narration' ||
            rawType === 'sound_effect' ||
            rawType === 'direction'
              ? rawType
              : 'dialogue';

          fusedBlocks.push({
            type: bType,
            speakerId:
              bType === 'dialogue' || bType === 'narration'
                ? resolveSpeakerIdFromName(rawBlk.speakerId || rawBlk.speakerName)
                : undefined,
            text: cleanText,
            directorNotes: rawBlk.directorNotes?.trim() || 'prirodno / natural',
            pauseAfterMs: Math.max(
              100,
              Math.min(2500, Number(rawBlk.pauseAfterMs) || 420)
            ),
          });
        }
        const last = fusedBlocks[fusedBlocks.length - 1];
        if (last) lastExtractedTail = last.text.slice(-140);
        continue;
      }
    }

    // Chunk-level fallback to local parser on this chunk slice
    fallbackChunks += 1;
    if (!fallbackReason && !apiRes.ok) {
      fallbackReason = apiRes.errorMessage || `Gemini chunk failed (${apiRes.errorCode})`;
    }
    const chunkLocalBlocks = extractBlocksLocallyFromDocument({
      text: chunk.text || text,
      structureMap: {
        ...structureMap,
        scriptStartChar: 0,
        scriptEndChar: (chunk.text || text).length,
      },
      existingSpeakers,
    });
    fusedBlocks.push(...chunkLocalBlocks);
  }

  onProgress?.({
    phase: 'fusing',
    label: isHr
      ? `Spajanje ${fusedBlocks.length} izvučenih blokova`
      : `Fusing ${fusedBlocks.length} extracted blocks`,
    chunkIndex: docChunks.length,
    totalChunks: docChunks.length,
  });
  recordBlackboardPhase(blackboard, 'fusing');

  const extractedCandidate: CoWriterBeatCandidate = {
    id: `doc_ext_${Date.now()}`,
    title: structureMap.inferredTitle,
    rationale: isHr
      ? `Dvofazna analiza dokumenta "${documentName}" (${structureMap.documentKind}): otkriveno ${structureMap.discoveredSpeakers.length} govornika i izvučeno ${fusedBlocks.length} blokova kroz ${docChunks.length} korak(a).`
      : `Two-pass document analysis of "${documentName}" (${structureMap.documentKind}): discovered ${structureMap.discoveredSpeakers.length} speaker(s) and extracted ${fusedBlocks.length} block(s) across ${docChunks.length} chunk(s).`,
    blocks: fusedBlocks,
    analyzedFiles: [documentName],
    isParsedTranscript: true,
    parsedEpisodeTitle: structureMap.inferredTitle,
    parsedEpisodeTopic: structureMap.inferredSynopsis,
    speakerMappingSummary: structureMap.discoveredSpeakers.map(
      (d) =>
        `${d.canonicalName} → ${d.matchedExistingSpeakerName ?? (isHr ? 'Novi lik' : 'New Cast')}`
    ),
  };

  const executionSource: 'gemini_live' | 'local_fallback' | 'hybrid' =
    liveChunks > 0 && fallbackChunks === 0
      ? 'gemini_live'
      : liveChunks > 0 && fallbackChunks > 0
        ? 'hybrid'
        : 'local_fallback';

  return {
    analysis: {
      structureMap,
      extractedCandidate,
      extractedCast,
      chunksProcessed: docChunks.length,
    },
    executionSource,
    modelUsed: liveChunks > 0 ? modelId : undefined,
    fallbackReason,
    tokenUsage: aggregatedUsage,
  };
}
