import {
  AgentChatMessage,
  AIAgentMode,
  CoWriterAttachment,
  CroatianDialect,
  DubrovnikRegister,
  PersonaResearchRecord,
  Project,
  ScriptBlock,
  ScriptTextSelection,
  Speaker,
  SupportedLanguage,
} from '../../types/storia';
import {
  AgentCompartmentId,
  AgentContextEnvelope,
  AgentConversation,
  AgentTurnMessage,
  ChatContextBlock,
  estimateContextTokens,
  NarrativeSceneNode,
} from '../../types/agent';
import {
  buildNarrativeTree,
  computeToneSpectrum,
  formatNarrativeTreeForPrompt,
} from './narrativeTreeEngine';
import {
  gatherGroundedContext,
  getSceneByOneBasedIndex,
} from './agentQueryTools';
import { estimateRecommendedChunkCount } from './contextChunker';

export type DetectedStoryTone =
  | 'comedy_satire'
  | 'scifi_tech'
  | 'podcast_talk'
  | 'coastal_mediterranean'
  | 'historical_period'
  | 'fantasy_myth'
  | 'intimate_drama'
  | 'thriller_mystery'
  | 'contemporary_drama';

export interface StudioContextSnapshot {
  episodeTitle: string;
  episodeDescription: string;
  episodeGenre: string;
  targetWpm: number;
  language: SupportedLanguage;
  dialect: CroatianDialect;
  dubrovnikRegister: DubrovnikRegister;
  detectedTone: DetectedStoryTone;
  speakers: Speaker[];
  allBlocks: ScriptBlock[];
  activeBlock?: ScriptBlock;
  activeBlockIndex: number;
  activeBlockSpeaker?: Speaker;
  selectedTextRange: ScriptTextSelection | null;
  /** Blocks strictly before the active block */
  beforeActiveBlocks: ScriptBlock[];
  /** Blocks up to and including the active block (ideal for continuing from selection) */
  precedingBlocks: ScriptBlock[];
  /** Blocks strictly after the active block */
  followingBlocks: ScriptBlock[];
  extractedThemes: string[];
  creativeDivergencePrompt: string;
  formattedContextSummary: string;
}

const STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'are', 'was', 'were',
  'what', 'when', 'where', 'which', 'who', 'will', 'would', 'could', 'should', 'into',
  'about', 'there', 'their', 'they', 'them', 'then', 'than', 'just', 'like', 'only',
  'some', 'more', 'very', 'here', 'over', 'after', 'before', 'between', 'through',
  'koji', 'koja', 'koje', 'nije', 'jesu', 'biti', 'samo', 'tako', 'kako', 'kada',
  'gdje', 'ovdje', 'tamo', 'nešto', 'ništa', 'nego', 'kroz', 'između', 'prije',
  'poslije', 'više', 'manje', 'svaki', 'svaka', 'svako', 'nego', 'iako', 'zato',
]);

export function detectStoryTone(textCorpus: string, dialect?: CroatianDialect): DetectedStoryTone {
  return computeToneSpectrum(textCorpus, dialect).primary;
}

export function extractContextKeywords(textCorpus: string, maxKeywords = 8): string[] {
  const words = textCorpus
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w.toLowerCase()));

  const counts = new Map<string, { original: string; count: number }>();
  for (const word of words) {
    const lower = word.toLowerCase();
    const existing = counts.get(lower);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(lower, { original: word, count: 1 });
    }
  }

  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, maxKeywords)
    .map((entry) => entry.original);
}

export function buildCreativeDivergencePrompt(options: {
  language: SupportedLanguage;
  tone: DetectedStoryTone;
  genre?: string;
}): string {
  const { language, tone, genre } = options;
  const isHr = language === 'hr';

  const toneDirective = (() => {
    switch (tone) {
      case 'comedy_satire':
        return isHr
          ? 'TON I ŽANR: Komedija / Satira. Koristi brz komični tajming, ironiju, neočekivane obrate, podtekst i živahnu međuigru likova.'
          : 'TONE & GENRE: Comedy / Satire. Prioritize sharp comic timing, dry wit, escalating absurdity, conversational interruptions, and character irony.';
      case 'podcast_talk':
        return isHr
          ? 'TON I ŽANR: Suvremeni Podcast / Analitički Razgovor. Prirodan studijski govor, spontane reakcije, konkretne analogije i intelektualna znatiželja.'
          : 'TONE & GENRE: Contemporary Podcast / Analytical Talk. Natural studio spontaneity, vivid analogies, sharp follow-up questions, and authentic host chemistry.';
      case 'scifi_tech':
        return isHr
          ? 'TON I ŽANR: Znanstvena fantastika / Tehnološki triler. Precizan tehnički vokabular, akustična prostornost, filozofska pitanja i osjetilni detalji.'
          : 'TONE & GENRE: Sci-Fi / High-Tech Drama. Ground dialogue in tactile technical realism, acoustic telemetry, philosophical stakes, and crisp pacing.';
      case 'coastal_mediterranean':
        return isHr
          ? 'TON I ŽANR: Mediteranska / Dubrovačka obalna drama. Osjetilni kontrast kamena, mora, vjetra i autentičnog lokalnog mentaliteta bez generičkih klišeja.'
          : 'TONE & GENRE: Mediterranean Coastal Drama. Sensory contrast of stone, sea currents, wind, and grounded local temperament.';
      case 'fantasy_myth':
        return isHr
          ? 'TON I ŽANR: Fantazija / Mitološka drama. Bogata zvučna tekstura, arhetipski motivi, poetičan ali govorno prirodan ritam.'
          : 'TONE & GENRE: Fantasy / Mythic Drama. Evocative acoustic worldbuilding, mythic resonance, and natural spoken rhythm.';
      case 'historical_period':
        return isHr
          ? 'TON I ŽANR: Povijesna drama. Vjerodostojni povijesni detalji, autentičan društveni registar i životni dijalozi.'
          : 'TONE & GENRE: Historical Period Drama. Period-accurate vocabulary, social subtext, and lived-in acoustic textures.';
      case 'intimate_drama':
        return isHr
          ? 'TON I ŽANR: Intimna psihološka / odnosna drama. Fokus na neizgovorenom podtekstu, mikro-pauzama, ranjivosti i autentičnim emocijama.'
          : 'TONE & GENRE: Intimate Character Drama. Focus on unspoken subtext, emotional honesty, breath pauses, and relational tension.';
      case 'thriller_mystery':
        return isHr
          ? 'TON I ŽANR: Napeti triler / Misterij. Gradi napetost kroz konkretne radnje, psihološko nadmudrivanje i specifične detalje iz konteksta.'
          : 'TONE & GENRE: Suspense Thriller / Mystery. Build tension through specific character stakes, psychological cat-and-mouse, and concrete context clues.';
      default:
        return isHr
          ? `TON I ŽANR: ${genre || 'Suvremena audio-drama'}. Prirodan govorni jezik, jasna motivacija likova i svježa dramaturgija.`
          : `TONE & GENRE: ${genre || 'Contemporary Audio Drama'}. Natural spoken cadence, distinct character voices, and fresh dramatic choices.`;
    }
  })();

  if (isHr) {
    return [
      toneDirective,
      'PRAVILA KREATIVNE RAZNOLIKOSTI (ANTI-KLIŠEJ):',
      '- NIKADA ne recikliraj generičke noir klišeje (poput "gusta magla na krovovima", "zaključaj oba zasuna", "pečat je još topao") osim ako to korisnik izričito ne traži.',
      '- Svaki lik mora govoriti svojim prepoznatljivim vokabularom, tempom i psihologijom iz opisa persone.',
      '- Nadoveži se IZRAVNO na odabrani blok, označeni tekst i dosadašnji tijek radnje.',
    ].join('\n');
  }

  return [
    toneDirective,
    'CREATIVE DIVERGENCE & ANTI-CLICHÉ RULES:',
    '- NEVER recycle generic noir filler clichés (such as "thick fog clung to the gas lamps", "lock both deadbolts", "the wax seal is still warm") unless explicitly requested.',
    '- Differentiate each speaker’s vocabulary, sentence length, and attitude based on their persona profile.',
    '- Anchor your writing directly in the currently selected block, highlighted text, and specific story context.',
  ].join('\n');
}

export function buildStudioContextSnapshot(options: {
  project: Project;
  selectedBlockId?: string | null;
  selectedTextRange?: ScriptTextSelection | null;
  directionHint?: string;
  attachments?: CoWriterAttachment[];
  maxWindowBlocks?: number;
}): StudioContextSnapshot {
  const {
    project,
    selectedBlockId,
    selectedTextRange = null,
    directionHint = '',
    attachments = [],
    maxWindowBlocks = 8,
  } = options;

  const allBlocks = project.blocks ?? [];
  const rawIdx = selectedBlockId
    ? allBlocks.findIndex((b) => b.id === selectedBlockId)
    : -1;
  const activeBlockIndex = rawIdx >= 0 ? rawIdx : Math.max(0, allBlocks.length - 1);
  const activeBlock = allBlocks[activeBlockIndex];
  const activeBlockSpeaker = project.speakers.find(
    (s) => s.id === activeBlock?.speakerId
  );

  const validTextSelection =
    selectedTextRange &&
    activeBlock &&
    selectedTextRange.blockId === activeBlock.id &&
    selectedTextRange.selectedText.trim().length > 0
      ? selectedTextRange
      : null;

  const beforeActiveBlocks = allBlocks.slice(
    Math.max(0, activeBlockIndex - maxWindowBlocks),
    activeBlockIndex
  );
  const precedingBlocks = allBlocks.slice(
    Math.max(0, activeBlockIndex - maxWindowBlocks + 1),
    activeBlockIndex + 1
  );
  const followingBlocks = allBlocks.slice(
    activeBlockIndex + 1,
    activeBlockIndex + 1 + Math.ceil(maxWindowBlocks / 2)
  );

  const episodeGenre = project.metadata?.genre?.trim() || 'Audio Drama / Podcast';
  const corpusParts = [
    project.title,
    project.description,
    episodeGenre,
    directionHint,
    ...precedingBlocks.map((b) => b.text),
    ...attachments.map((a) => `${a.name} ${(a.textContent ?? '').slice(0, 1500)}`),
  ];
  const fullCorpus = corpusParts.filter(Boolean).join(' ');

  const detectedTone = detectStoryTone(fullCorpus, project.dialect);
  const extractedThemes = extractContextKeywords(
    [
      directionHint,
      activeBlock?.text ?? '',
      project.title,
      project.description,
      ...precedingBlocks.slice(-4).map((b) => b.text),
    ].join(' ')
  );

  const creativeDivergencePrompt = buildCreativeDivergencePrompt({
    language: project.defaultLanguage,
    tone: detectedTone,
    genre: episodeGenre,
  });

  const formatBlockLine = (b: ScriptBlock, isCurrent = false) => {
    const spk =
      project.speakers.find((s) => s.id === b.speakerId)?.name ??
      b.type.toUpperCase();
    const notes = b.directorNotes ? ` (${b.directorNotes})` : '';
    const marker = isCurrent ? '>>> [SELECTED BLOCK] ' : '';
    return `${marker}#${b.order + 1} [${b.type}] ${spk}${notes}: "${b.text}"`;
  };

  const formattedContextSummary = [
    `EPISODE: "${project.title}" | Genre: ${episodeGenre} | Target WPM: ${project.metadata?.targetWpm ?? 140}`,
    project.description ? `SYNOPSIS: ${project.description}` : '',
    `CAST (${project.speakers.length}):`,
    ...project.speakers.map(
      (s) =>
        `- ${s.id} ("${s.name}", ${s.gender}, ${s.age}, Voice: ${s.voice.baseVoice}): ${s.personaPrompt} | Acting: ${s.actingNotes}`
    ),
    beforeActiveBlocks.length > 0
      ? `PRECEDING BLOCKS (Before Selection):\n${beforeActiveBlocks.map((b) => formatBlockLine(b, false)).join('\n')}`
      : '',
    activeBlock
      ? `CURRENTLY SELECTED BLOCK (#${activeBlock.order + 1} of ${allBlocks.length}):\n${formatBlockLine(activeBlock, true)}`
      : '',
    validTextSelection
      ? `HIGHLIGHTED TEXT SELECTION INSIDE BLOCK #${(activeBlock?.order ?? 0) + 1}: "${validTextSelection.selectedText}" (offsets ${validTextSelection.startOffset}..${validTextSelection.endOffset})`
      : '',
    followingBlocks.length > 0
      ? `FOLLOWING BLOCKS (After Selection):\n${followingBlocks.map((b) => formatBlockLine(b, false)).join('\n')}`
      : '',
    creativeDivergencePrompt,
  ]
    .filter(Boolean)
    .join('\n\n');

  return {
    episodeTitle: project.title,
    episodeDescription: project.description,
    episodeGenre,
    targetWpm: project.metadata?.targetWpm ?? 140,
    language: project.defaultLanguage,
    dialect: project.dialect ?? 'standard',
    dubrovnikRegister: project.dubrovnikRegister ?? 'contemporary',
    detectedTone,
    speakers: project.speakers,
    allBlocks,
    activeBlock,
    activeBlockIndex,
    activeBlockSpeaker,
    selectedTextRange: validTextSelection,
    beforeActiveBlocks,
    precedingBlocks,
    followingBlocks,
    extractedThemes,
    creativeDivergencePrompt,
    formattedContextSummary,
  };
}

export function formatRecentChatHistoryForPrompt(
  chatHistory: AgentChatMessage[] | undefined,
  agentMode?: AIAgentMode,
  maxMessages = 8
): string {
  if (!chatHistory || chatHistory.length === 0) return '';
  const filtered = agentMode
    ? chatHistory.filter((m) => m.agentMode === agentMode)
    : chatHistory;
  const recent = (filtered.length > 0 ? filtered : chatHistory).slice(-maxMessages);
  if (recent.length === 0) return '';

  return (
    `RECENT CONVERSATION HISTORY:\n` +
    recent
      .map((m) => {
        const roleLabel = m.role === 'user' ? 'USER' : `ASSISTANT (${m.agentMode})`;
        const toolsSummary =
          m.toolActions && m.toolActions.length > 0
            ? ` [Tools Applied: ${m.toolActions.map((t) => t.summary).join('; ')}]`
            : '';
        return `${roleLabel}: ${m.content}${toolsSummary}`;
      })
      .join('\n')
  );
}

/**
 * Factory helpers for creating modular ChatContextBlocks from Studio UI selections.
 */
export function createBlocksContextBlock(
  blocks: ScriptBlock[],
  options?: { pinned?: boolean; autoSynced?: boolean; includeFullText?: boolean }
): ChatContextBlock {
  const sorted = [...blocks].sort((a, b) => a.order - b.order);
  const nums = sorted.map((b) => `#${b.order + 1}`);
  const label =
    nums.length === 1
      ? `Block ${nums[0]}`
      : nums.length <= 3
        ? `Blocks ${nums.join(', ')}`
        : `Blocks ${nums[0]}–${nums[nums.length - 1]} (${nums.length})`;
  const textPayload = sorted.map((b) => b.text).join('\n');
  return {
    id: `ctx_blks_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'script_blocks',
    label,
    enabled: true,
    pinned: options?.pinned ?? true,
    autoSynced: options?.autoSynced ?? false,
    tokenEstimate: estimateContextTokens(textPayload) + sorted.length * 8,
    payload: {
      blockIds: sorted.map((b) => b.id),
      includeFullText: options?.includeFullText ?? true,
    },
    createdAt: Date.now(),
  };
}

export function createSelectionContextBlock(
  selection: ScriptTextSelection,
  blockOrderOneBased?: number,
  options?: { pinned?: boolean; autoSynced?: boolean }
): ChatContextBlock {
  const snippet = selection.selectedText.trim();
  const shortSnippet = snippet.length > 28 ? `${snippet.slice(0, 28)}…` : snippet;
  return {
    id: `ctx_sel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'text_selection',
    label: blockOrderOneBased
      ? `Quote #${blockOrderOneBased}: "${shortSnippet}"`
      : `Quote: "${shortSnippet}"`,
    enabled: true,
    pinned: options?.pinned ?? false,
    autoSynced: options?.autoSynced ?? false,
    tokenEstimate: estimateContextTokens(snippet) + 12,
    payload: { selection },
    createdAt: Date.now(),
  };
}

export function createSpeakerContextBlock(
  speakers: Speaker[],
  options?: { pinned?: boolean }
): ChatContextBlock {
  const names = speakers.map((s) => s.name);
  const label =
    names.length === 1 ? `Speaker: ${names[0]}` : `Speakers: ${names.join(', ')}`;
  const raw = speakers
    .map((s) => `${s.name} ${s.personaPrompt} ${s.actingNotes} ${s.voice.stylePrompt}`)
    .join('\n');
  return {
    id: `ctx_spk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'speaker_profile',
    label,
    enabled: true,
    pinned: options?.pinned ?? true,
    tokenEstimate: estimateContextTokens(raw) + 20,
    payload: {
      speakerIds: speakers.map((s) => s.id),
    },
    createdAt: Date.now(),
  };
}

export function createFullEpisodeContextBlock(project: Project): ChatContextBlock {
  const raw = [
    project.title,
    project.description,
    ...project.blocks.map((b) => b.text),
  ].join('\n');
  return {
    id: `ctx_ep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'full_episode',
    label: `Full Episode (${project.blocks.length} blocks)`,
    enabled: true,
    pinned: true,
    tokenEstimate: estimateContextTokens(raw) + 40,
    payload: { includeFullText: true },
    createdAt: Date.now(),
  };
}

export function createAttachmentContextBlock(
  attachment: CoWriterAttachment
): ChatContextBlock {
  const tokenEstimate = attachment.textContent
    ? estimateContextTokens(attachment.textContent.slice(0, 12000))
    : Math.max(64, Math.round(attachment.sizeBytes / 1024));
  return {
    id: `ctx_att_${attachment.id}`,
    type: 'attachment',
    label: attachment.name,
    enabled: true,
    pinned: true,
    tokenEstimate,
    payload: { attachment },
    createdAt: Date.now(),
  };
}

export function createResearchNoteContextBlock(
  record: PersonaResearchRecord
): ChatContextBlock {
  const shortQuery =
    record.query.length > 32 ? `${record.query.slice(0, 32)}…` : record.query;
  return {
    id: `ctx_res_${record.id}`,
    type: 'research_note',
    label: `Research: ${shortQuery}`,
    enabled: true,
    pinned: true,
    tokenEstimate: estimateContextTokens(
      `${record.query} ${record.personaResponse} ${record.objectiveSummary ?? ''}`
    ),
    payload: { researchRecordId: record.id },
    createdAt: Date.now(),
  };
}

export function createSceneContextBlock(
  scene: NarrativeSceneNode,
  projectBlocks: ScriptBlock[],
  options?: { pinned?: boolean }
): ChatContextBlock {
  const idSet = new Set(scene.blockIds);
  const sceneBlocks = projectBlocks
    .filter((b) => idSet.has(b.id))
    .sort((a, b) => a.order - b.order);
  const textPayload = sceneBlocks.map((b) => b.text).join('\n');
  return {
    id: `ctx_scene_${scene.id}_${Date.now()}`,
    type: 'script_blocks',
    label: `Scene ${scene.index + 1} (#${scene.startOrder + 1}–#${scene.endOrder + 1})`,
    enabled: true,
    pinned: options?.pinned ?? true,
    autoSynced: false,
    tokenEstimate: estimateContextTokens(textPayload) + sceneBlocks.length * 8,
    payload: {
      blockIds: sceneBlocks.map((b) => b.id),
      includeFullText: true,
    },
    createdAt: Date.now(),
  };
}

export function createCustomNoteContextBlock(
  label: string,
  noteText: string
): ChatContextBlock {
  return {
    id: `ctx_note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    type: 'custom_note',
    label: label.trim() || 'Studio Note',
    enabled: true,
    pinned: true,
    tokenEstimate: estimateContextTokens(noteText),
    payload: { noteText: noteText.trim() },
    createdAt: Date.now(),
  };
}

export function formatConversationHistoryForPrompt(
  messages: AgentTurnMessage[] | undefined,
  maxMessages = 10
): string {
  if (!messages || messages.length === 0) return '';
  const recent = messages.slice(-maxMessages);
  return (
    `CONVERSATION HISTORY (${recent.length} turns):\n` +
    recent
      .map((m) => {
        const who = m.role === 'user' ? 'USER' : `ASSISTANT[${m.compartmentId}]`;
        const skills =
          m.invokedSkills && m.invokedSkills.length > 0
            ? ` (skills: ${m.invokedSkills.join(', ')})`
            : '';
        const tools =
          m.toolActions && m.toolActions.length > 0
            ? ` [Tools: ${m.toolActions.map((t) => t.summary).join('; ')}]`
            : '';
        return `${who}${skills}: ${m.content}${tools}`;
      })
      .join('\n')
  );
}

export interface ResolvedPromptReferences {
  blockIds: string[];
  speakerIds: string[];
  includeFullEpisode: boolean;
  labels: string[];
}

/**
 * Parses structured `@` context references (`@#3`, `@#2-5`, `@SpeakerName`, `@episode`)
 * from a user prompt so chat references cleanly bind into the AgentContextEnvelope.
 */
export function resolvePromptReferences(
  promptText: string,
  project: Project
): ResolvedPromptReferences {
  const blockIdSet = new Set<string>();
  const speakerIdSet = new Set<string>();
  const labels: string[] = [];
  let includeFullEpisode = false;

  if (!promptText || !promptText.includes('@')) {
    return { blockIds: [], speakerIds: [], includeFullEpisode: false, labels: [] };
  }

  // 1. @episode / @epizoda
  if (/@(?:episode|epizoda|full[_-]?episode)\b/i.test(promptText)) {
    includeFullEpisode = true;
    labels.push('@episode');
  }

  // 1b. @scene:N / @scena:N (Story Tree Scene binding!)
  const sceneRegex = /@(?:scene|scena)[:#]?(\d+)\b/gi;
  let sceneMatch: RegExpExecArray | null;
  let cachedTree: ReturnType<typeof buildNarrativeTree> | null = null;
  while ((sceneMatch = sceneRegex.exec(promptText)) !== null) {
    const sceneNum = parseInt(sceneMatch[1], 10);
    if (!cachedTree) cachedTree = buildNarrativeTree(project);
    const { scene, blocks } = getSceneByOneBasedIndex(project, cachedTree, sceneNum);
    if (scene && blocks.length > 0) {
      for (const blk of blocks) blockIdSet.add(blk.id);
      const tag = `@scene:${sceneNum}`;
      if (!labels.includes(tag)) labels.push(tag);
    }
  }

  // 2. Block ranges: @#2-5 or @#2–5
  const rangeRegex = /@#(\d+)\s*[-–]\s*#?(\d+)/g;
  let rangeMatch: RegExpExecArray | null;
  while ((rangeMatch = rangeRegex.exec(promptText)) !== null) {
    const start = Math.max(1, parseInt(rangeMatch[1], 10));
    const end = Math.min(project.blocks.length, parseInt(rangeMatch[2], 10));
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    for (let n = lo; n <= hi; n++) {
      const blk = project.blocks[n - 1];
      if (blk) blockIdSet.add(blk.id);
    }
    labels.push(`@#${lo}-${hi}`);
  }

  // 3. Single block refs: @#3
  const singleRegex = /@#(\d+)(?!\s*[-–])/g;
  let singleMatch: RegExpExecArray | null;
  while ((singleMatch = singleRegex.exec(promptText)) !== null) {
    const num = parseInt(singleMatch[1], 10);
    const blk = project.blocks[num - 1];
    if (blk) {
      blockIdSet.add(blk.id);
      const tag = `@#${num}`;
      if (!labels.includes(tag)) labels.push(tag);
    }
  }

  // 4. Speaker refs: @Mara, @Foxy, etc.
  const lowerPrompt = promptText.toLowerCase();
  for (const spk of project.speakers) {
    const nameLower = spk.name.toLowerCase();
    const firstWord = nameLower.split(/\s+/)[0];
    if (
      lowerPrompt.includes(`@${nameLower}`) ||
      (firstWord.length >= 2 && lowerPrompt.includes(`@${firstWord}`))
    ) {
      speakerIdSet.add(spk.id);
      labels.push(`@${spk.name}`);
    }
  }

  return {
    blockIds: Array.from(blockIdSet),
    speakerIds: Array.from(speakerIdSet),
    includeFullEpisode,
    labels,
  };
}

/**
 * Builds the Unified AgentContextEnvelope from explicit ChatContextBlocks,
 * resolved `@` prompt references, optional live UI selection, surrounding neighbor blocks,
 * generalized Research Notebook context, and a whole-dataset Episode Index.
 */
export function buildAgentContextEnvelope(options: {
  project: Project;
  compartmentId: AgentCompartmentId;
  conversation: AgentConversation;
  selectedBlockId?: string | null;
  selectedBlockIds?: string[];
  selectedTextRange?: ScriptTextSelection | null;
  promptText?: string;
  extraContextBlocks?: ChatContextBlock[];
}): AgentContextEnvelope {
  const {
    project,
    compartmentId,
    conversation,
    selectedBlockId = null,
    selectedBlockIds = [],
    selectedTextRange = null,
    promptText = '',
    extraContextBlocks = [],
  } = options;

  const allBlocks = project.blocks ?? [];
  const allSpeakers = project.speakers ?? [];
  const language = project.defaultLanguage ?? 'hr';
  const dialect = project.dialect ?? 'standard';
  const dubrovnikRegister = project.dubrovnikRegister ?? 'contemporary';

  const enabledBlocks = [
    ...conversation.contextBlocks.filter((b) => b.enabled),
    ...extraContextBlocks.filter((b) => b.enabled),
  ];

  // Collect explicit block IDs from enabled script_blocks context blocks
  const explicitBlockIdSet = new Set<string>();
  let includeFullEpisode = false;
  let explicitSelection: ScriptTextSelection | null = null;
  const focusedSpeakerIdSet = new Set<string>();
  const attachments: CoWriterAttachment[] = [];
  const researchNotes: PersonaResearchRecord[] = [];
  const customNotes: string[] = [];

  for (const ctxBlk of enabledBlocks) {
    switch (ctxBlk.type) {
      case 'full_episode':
        includeFullEpisode = true;
        break;
      case 'script_blocks':
        for (const id of ctxBlk.payload.blockIds ?? []) {
          explicitBlockIdSet.add(id);
        }
        break;
      case 'text_selection':
        if (ctxBlk.payload.selection) {
          explicitSelection = ctxBlk.payload.selection;
          explicitBlockIdSet.add(ctxBlk.payload.selection.blockId);
        }
        break;
      case 'speaker_profile':
        for (const sid of ctxBlk.payload.speakerIds ?? []) {
          focusedSpeakerIdSet.add(sid);
        }
        break;
      case 'attachment':
        if (ctxBlk.payload.attachment) {
          attachments.push(ctxBlk.payload.attachment);
        }
        break;
      case 'research_note':
        if (ctxBlk.payload.researchRecordId) {
          const found = (project.researchNotebook ?? []).find(
            (r) => r.id === ctxBlk.payload.researchRecordId
          );
          if (found) researchNotes.push(found);
        }
        break;
      case 'custom_note':
        if (ctxBlk.payload.noteText?.trim()) {
          customNotes.push(`[${ctxBlk.label}]: ${ctxBlk.payload.noteText.trim()}`);
        }
        break;
    }
  }

  // Merge structured @references parsed from promptText
  const promptRefs = resolvePromptReferences(promptText, project);
  if (promptRefs.includeFullEpisode) {
    includeFullEpisode = true;
  }
  for (const id of promptRefs.blockIds) {
    explicitBlockIdSet.add(id);
  }
  for (const sid of promptRefs.speakerIds) {
    focusedSpeakerIdSet.add(sid);
  }

  // Merge live UI selection if autoSyncSelection is enabled
  if (conversation.autoSyncSelection) {
    if (selectedBlockIds.length > 0) {
      for (const id of selectedBlockIds) {
        explicitBlockIdSet.add(id);
      }
    } else if (selectedBlockId) {
      explicitBlockIdSet.add(selectedBlockId);
    }
    if (!explicitSelection && selectedTextRange?.selectedText?.trim()) {
      explicitSelection = selectedTextRange;
      explicitBlockIdSet.add(selectedTextRange.blockId);
    }
  }

  const selectedBlocks = allBlocks.filter((b) => explicitBlockIdSet.has(b.id));
  const primaryBlock =
    (selectedBlockId ? allBlocks.find((b) => b.id === selectedBlockId) : undefined) ??
    selectedBlocks[0] ??
    allBlocks[0];
  const activeBlockIndex = primaryBlock
    ? allBlocks.findIndex((b) => b.id === primaryBlock.id)
    : -1;

  // Compute surrounding neighbor window strictly before earliest selected block & after latest selected block
  const selectedIndices = selectedBlocks
    .map((b) => allBlocks.findIndex((ab) => ab.id === b.id))
    .filter((i) => i >= 0);
  const firstSelIdx =
    selectedIndices.length > 0 ? Math.min(...selectedIndices) : activeBlockIndex;
  const lastSelIdx =
    selectedIndices.length > 0 ? Math.max(...selectedIndices) : activeBlockIndex;

  const beforeNeighbors =
    firstSelIdx > 0
      ? allBlocks.slice(Math.max(0, firstSelIdx - 3), firstSelIdx)
      : [];
  const afterNeighbors =
    lastSelIdx >= 0 && lastSelIdx + 1 < allBlocks.length
      ? allBlocks.slice(lastSelIdx + 1, lastSelIdx + 4)
      : [];

  // Generalized multi-source awareness: automatically include recent Research Notebook entries
  // so Co-Writer, Doctor, and Director all benefit from character research findings.
  const seenResearchIds = new Set(researchNotes.map((r) => r.id));
  for (const rec of (project.researchNotebook ?? []).slice(0, 3)) {
    if (!seenResearchIds.has(rec.id)) {
      researchNotes.push(rec);
      seenResearchIds.add(rec.id);
    }
  }

  const focusedSpeakers =
    focusedSpeakerIdSet.size > 0
      ? allSpeakers.filter((s) => focusedSpeakerIdSet.has(s.id))
      : primaryBlock?.speakerId
        ? allSpeakers.filter((s) => s.id === primaryBlock.speakerId)
        : allSpeakers.slice(0, 2);

  // Build Storytelling Tree & Phase-2 Grounded Long-Range Callbacks
  const grounded = gatherGroundedContext({
    project,
    targetBlocks: selectedBlocks.length > 0 ? selectedBlocks : primaryBlock ? [primaryBlock] : [],
    beforeNeighbors,
    afterNeighbors,
    promptText,
  });
  const narrativeTree = grounded.narrativeTree;
  const groundedCallbacks = grounded.callbacks;

  // Estimate Split-and-Fuse chunk count for the active target set
  const effectiveTargetBlocks = includeFullEpisode
    ? allBlocks.filter((b) => b.type === 'dialogue' || b.type === 'narration')
    : selectedBlocks.length > 0
      ? selectedBlocks
      : primaryBlock
        ? [primaryBlock]
        : [];
  const recommendedChunks = estimateRecommendedChunkCount(effectiveTargetBlocks);

  // Build whole-dataset Episode Index (always visible to Studio Director & all Skills)
  const formatLine = (b: ScriptBlock, full: boolean) => {
    const spkName =
      allSpeakers.find((s) => s.id === b.speakerId)?.name ?? b.type.toUpperCase();
    const notes = b.directorNotes ? ` (${b.directorNotes})` : '';
    const marker = explicitBlockIdSet.has(b.id) ? '[SELECTED] ' : '';
    const snippet =
      full || b.text.length <= 160 ? b.text : `${b.text.slice(0, 157)}...`;
    return `${marker}#${b.order + 1} (id:${b.id}) [${b.type}] ${spkName}${notes}: "${snippet}"`;
  };

  const showFullDataset = includeFullEpisode || allBlocks.length <= 18;
  const episodeIndexSummary = [
    `EPISODE DATASET: "${project.title}" | Genre: ${project.metadata?.genre ?? 'Audio Drama'} | Lang: ${language.toUpperCase()}${dialect === 'dubrovnik' ? ` (Dubrovnik / ${dubrovnikRegister})` : ''} | Blocks: ${allBlocks.length} | Scenes: ${narrativeTree.scenes.length}`,
    project.description ? `SYNOPSIS: ${project.description}` : '',
    formatNarrativeTreeForPrompt(narrativeTree, primaryBlock?.id),
    `CAST (${allSpeakers.length}):`,
    ...allSpeakers.map(
      (s) =>
        `- ${s.id} | ${s.name} (${s.gender}, ${s.age}, Voice: ${s.voice.baseVoice}, Rate: ${s.voice.speakingRate}x): ${s.personaPrompt} | Acting: ${s.actingNotes}`
    ),
    `SCRIPT INDEX (${showFullDataset ? 'FULL' : 'COMPACT'}):`,
    ...allBlocks.map((b) => formatLine(b, showFullDataset)),
  ]
    .filter(Boolean)
    .join('\n');

  const focusedSections: string[] = [episodeIndexSummary];

  if (selectedBlocks.length > 0 && !showFullDataset) {
    focusedSections.push(
      `FOCUSED / SELECTED BLOCKS (${selectedBlocks.length}):\n` +
        selectedBlocks.map((b) => formatLine(b, true)).join('\n')
    );
  }

  if (explicitSelection) {
    focusedSections.push(
      `HIGHLIGHTED TEXT SELECTION (block ${explicitSelection.blockId}, offsets ${explicitSelection.startOffset}..${explicitSelection.endOffset}): "${explicitSelection.selectedText}"`
    );
  }

  if (focusedSpeakerIdSet.size > 0) {
    focusedSections.push(
      `PINNED SPEAKER CONTEXT:\n` +
        focusedSpeakers
          .map(
            (s) =>
              `- ${s.name} (${s.id}): style="${s.voice.stylePrompt}", persona="${s.personaPrompt}", DSP=${(s.voice.acoustics.effectStack ?? []).map((e) => e.type).join('+') || 'default'}`
          )
          .join('\n')
    );
  }

  if (beforeNeighbors.length > 0 || afterNeighbors.length > 0) {
    focusedSections.push(
      [
        'SURROUNDING SCENE NEIGHBORS (for emotional flow & handoff continuity):',
        beforeNeighbors.length > 0
          ? `BEFORE SELECTION:\n${beforeNeighbors.map((b) => formatLine(b, true)).join('\n')}`
          : '',
        afterNeighbors.length > 0
          ? `AFTER SELECTION:\n${afterNeighbors.map((b) => formatLine(b, true)).join('\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n')
    );
  }

  if (groundedCallbacks.length > 0) {
    focusedSections.push(
      `GROUNDED LONG-RANGE STORY CALLBACKS (earlier/distant blocks linked by shared motifs/entities):\n` +
        groundedCallbacks.map((b) => formatLine(b, true)).join('\n')
    );
  }

  if (researchNotes.length > 0) {
    focusedSections.push(
      `GENERALIZED RESEARCH & WORLD NOTES:\n` +
        researchNotes
          .map((r) => `- Q: "${r.query}" -> ${r.personaResponse}${r.objectiveSummary ? ` [Facts: ${r.objectiveSummary}]` : ''}`)
          .join('\n')
    );
  }

  if (attachments.length > 0) {
    focusedSections.push(
      `ATTACHED DOCUMENTS (${attachments.length}):\n` +
        attachments
          .map((a) => {
            if (!a.textContent) return `- ${a.name} (${a.mimeType}) [binary/visual]`;
            const len = a.textContent.length;
            if (len <= 12000) {
              return `- ${a.name} (${a.mimeType}, ${len} chars):\n${a.textContent}`;
            }
            // High-signal head + middle + tail preview when very large; full chunking handles deep extraction
            const midStart = Math.floor(len * 0.45);
            return (
              `- ${a.name} (${a.mimeType}, ${len} chars — full text available via Split-and-Fuse / Document Intelligence):\n` +
              `[HEAD]:\n${a.textContent.slice(0, 4500)}\n` +
              `[... MID SAMPLE ...]:\n${a.textContent.slice(midStart, midStart + 2500)}\n` +
              `[... TAIL ...]:\n${a.textContent.slice(-2500)}`
            );
          })
          .join('\n')
    );
  }

  if (customNotes.length > 0) {
    focusedSections.push(`CUSTOM STUDIO NOTES:\n${customNotes.join('\n')}`);
  }

  const formattedContextPrompt = focusedSections.join('\n\n');
  const totalContextTokens =
    enabledBlocks.reduce((acc, b) => acc + b.tokenEstimate, 0) +
    estimateContextTokens(episodeIndexSummary);

  return {
    project,
    compartmentId,
    conversation,
    language,
    dialect,
    dubrovnikRegister,
    activeBlock: primaryBlock,
    activeBlockIndex,
    selectedBlocks,
    beforeNeighbors,
    afterNeighbors,
    resolvedReferenceLabels: promptRefs.labels,
    selectedTextRange: explicitSelection,
    focusedSpeakers,
    attachments,
    researchNotes,
    customNotes,
    includeFullEpisode,
    enabledContextBlocks: enabledBlocks,
    totalContextTokens,
    episodeIndexSummary,
    formattedContextPrompt,
    narrativeTree,
    groundedCallbacks,
    recommendedChunks,
  };
}
