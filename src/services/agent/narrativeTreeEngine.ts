import {
  CroatianDialect,
  DubrovnikRegister,
  PersonaResearchRecord,
  Project,
  ScriptBlock,
  Speaker,
  SupportedLanguage,
} from '../../types/storia';
import {
  NarrativeBeatCluster,
  NarrativeContinuityHotspot,
  NarrativeSceneNode,
  NarrativeToneDimension,
  NarrativeTree,
  SpeakerVoiceFingerprint,
  ToneSpectrum,
} from '../../types/agent';
import { calculateBlockPacing } from '../../core/pacing/pacingCalculator';

const TREE_STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'have', 'are', 'was', 'were',
  'what', 'when', 'where', 'which', 'who', 'will', 'would', 'could', 'should', 'into',
  'about', 'there', 'their', 'they', 'them', 'then', 'than', 'just', 'like', 'only',
  'some', 'more', 'very', 'here', 'over', 'after', 'before', 'between', 'through',
  'koji', 'koja', 'koje', 'nije', 'jesu', 'biti', 'samo', 'tako', 'kako', 'kada',
  'gdje', 'ovdje', 'tamo', 'nešto', 'ništa', 'nego', 'kroz', 'između', 'prije',
  'poslije', 'više', 'manje', 'svaki', 'svaka', 'svako', 'iako', 'zato', 'onda',
  'nego', 'ipak', 'uvijek', 'nikad', 'treba', 'može', 'hoću', 'neću',
]);

const TONE_PATTERNS: Record<NarrativeToneDimension, RegExp[]> = {
  comedy_satire: [
    /\b(comedy|komedij|satir|humor|funny|smiješ|škerac|sitcom|parodij|ironi|witty|joke|šala|banter|farsa|deadpan)\b/gi,
  ],
  podcast_talk: [
    /\b(podcast|interview|intervju|voditelj|host|debata|debate|panel|talk\s+show|emisij|analiz|epizoda|slušatelj|listener)\b/gi,
  ],
  scifi_tech: [
    /\b(sci-?fi|svemir|space|orbital|cyber|quantum|kvant|telemetr|fuzij|signal|station|postaj|dron|algorit|frekvencij|carrier\s+wave)\b/gi,
  ],
  coastal_mediterranean: [
    /\b(dubrovnik|ragus|stradun|lazaret|kupari|mlini|bura|jugo|more|morsk|obal|otok|jadrans|gospar|porat|furesti|skalin|funjestra|volat)\b/gi,
  ],
  historical_period: [
    /\b(15\d\d|16\d\d|17\d\d|18\d\d|19[0-4]\d|republika|renesans|barok|povijes|historical|stoljeć|century|kralj|knež|arhiv|redarstvo)\b/gi,
  ],
  fantasy_myth: [
    /\b(fantasy|fantazij|myth|mitolog|magic|magij|dragon|zmaj|legend|ancient|drevn|kraljevstv|prophecy|proročanstv|rune)\b/gi,
  ],
  intimate_drama: [
    /\b(ljubav|love|romance|romans|brak|marriage|obitelj|family|prijatelj|friend|srce|heart|intimat|confess|oprost|sjećanj|tuga|ranjiv)\b/gi,
  ],
  thriller_mystery: [
    /\b(triler|thriller|mystery|misterij|detektiv|inspektor|murder|ubojstv|clue|trag|noir|istrag|conspirac|urot|dosje|dossier|šifr|cipher|tajna|secret)\b/gi,
  ],
  contemporary_drama: [
    /\b(drama|grad|city|posao|work|život|life|odluka|decision|odnos|relationship|istina|truth)\b/gi,
  ],
};

// Lightweight LRU cache keyed by project content hash so repeated agent calls stay instant
const narrativeTreeCache = new Map<string, NarrativeTree>();
const MAX_CACHE_ENTRIES = 16;

function computeProjectContentHash(project: Project): string {
  const parts = [
    project.id,
    project.title,
    project.description,
    project.defaultLanguage,
    project.dialect ?? 'standard',
    project.dubrovnikRegister ?? 'contemporary',
    project.metadata?.genre ?? '',
    String(project.metadata?.targetWpm ?? 140),
    ...project.speakers.map(
      (s) =>
        `${s.id}:${s.name}:${s.gender}:${s.voice.baseVoice}:${s.personaPrompt.slice(0, 40)}`
    ),
    ...project.blocks.map(
      (b) =>
        `${b.id}:${b.order}:${b.type}:${b.speakerId ?? ''}:${b.pauseAfterMs ?? 0}:${b.directorNotes ?? ''}:${b.text.length}:${b.text.slice(0, 32)}:${b.text.slice(-16)}`
    ),
    String((project.researchNotebook ?? []).length),
  ];
  const raw = parts.join('|');
  // Fast FNV-1a 32-bit hash
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `nt_${(hash >>> 0).toString(16)}`;
}

/**
 * Multi-dimensional weighted Tone Spectrum replacing single-match regex classification.
 * Allows hybrid stories (e.g., coastal Mediterranean + thriller mystery + dry satire) to resonate accurately.
 */
export function computeToneSpectrum(
  textCorpus: string,
  dialect?: CroatianDialect
): ToneSpectrum {
  const rawScores: Record<NarrativeToneDimension, number> = {
    comedy_satire: 0,
    scifi_tech: 0,
    podcast_talk: 0,
    coastal_mediterranean: dialect === 'dubrovnik' ? 3 : 0,
    historical_period: 0,
    fantasy_myth: 0,
    intimate_drama: 0,
    thriller_mystery: 0,
    contemporary_drama: 0.5,
  };

  for (const [dim, patterns] of Object.entries(TONE_PATTERNS) as Array<
    [NarrativeToneDimension, RegExp[]]
  >) {
    for (const pat of patterns) {
      const matches = textCorpus.match(pat);
      if (matches) {
        rawScores[dim] += matches.length;
      }
    }
  }

  const ranked = (
    Object.entries(rawScores) as Array<[NarrativeToneDimension, number]>
  )
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1]);

  if (ranked.length === 0) {
    return {
      primary: 'contemporary_drama',
      weights: { contemporary_drama: 1.0 },
    };
  }

  const maxScore = Math.max(1, ranked[0][1]);
  const weights: Partial<Record<NarrativeToneDimension, number>> = {};
  for (const [dim, score] of ranked.slice(0, 4)) {
    const normalized = Number((score / maxScore).toFixed(2));
    if (normalized >= 0.2) {
      weights[dim] = normalized;
    }
  }

  const primary = ranked[0][0];
  const secondary =
    ranked.length > 1 && ranked[1][1] >= maxScore * 0.35 && ranked[1][0] !== 'contemporary_drama'
      ? ranked[1][0]
      : undefined;

  return { primary, secondary, weights };
}

function extractSignificantWords(text: string): string[] {
  return text
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 4 && !TREE_STOPWORDS.has(w.toLowerCase()));
}

function extractTopTokens(texts: string[], limit: number): string[] {
  const counts = new Map<string, { word: string; count: number }>();
  for (const txt of texts) {
    for (const w of extractSignificantWords(txt)) {
      const key = w.toLowerCase();
      const prev = counts.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        counts.set(key, { word: w, count: 1 });
      }
    }
  }
  return Array.from(counts.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map((e) => e.word);
}

function isSceneBoundaryBlock(
  block: ScriptBlock,
  prevBlock: ScriptBlock | undefined,
  currentSceneSize: number
): boolean {
  if (!prevBlock) return false;
  // Explicit direction block or chapter/part header narration
  if (block.type === 'direction') return true;
  if (
    block.type === 'narration' &&
    (/^(?:\[?\d{1,2}:\d{2}|(?:act|čin|scene|scena|dio|part|chapter|poglavlje|segment)\s*[\dIVX]+)/i.test(
      block.text.trim()
    ) ||
      /^(?:INT\.|EXT\.|SCENA\s|PROLOG|EPILOG)/i.test(block.text.trim()))
  ) {
    return true;
  }
  // Sound effect transition after at least 3 blocks in the current scene
  if (
    block.type === 'sound_effect' &&
    currentSceneSize >= 3 &&
    prevBlock.type !== 'sound_effect'
  ) {
    return true;
  }
  // Long pause (> 1100ms) followed by narration after an established scene
  if (
    currentSceneSize >= 5 &&
    block.type === 'narration' &&
    (prevBlock.pauseAfterMs ?? 0) >= 1000
  ) {
    return true;
  }
  // Soft cap: prevent a single massive monolithic scene of 30+ blocks with zero breaks
  if (currentSceneSize >= 14 && (block.type === 'narration' || block.type === 'sound_effect')) {
    return true;
  }
  return false;
}

function buildBeatsForScene(
  sceneId: string,
  blocks: ScriptBlock[]
): NarrativeBeatCluster[] {
  const beats: NarrativeBeatCluster[] = [];
  let cursor = 0;

  while (cursor < blocks.length) {
    const start = blocks[cursor];
    if (start.type === 'sound_effect' || start.type === 'direction') {
      beats.push({
        id: `${sceneId}_beat_${beats.length + 1}`,
        sceneId,
        kind: 'acoustic_transition',
        blockIds: [start.id],
        startOrder: start.order,
        endOrder: start.order,
        speakerIds: start.speakerId ? [start.speakerId] : [],
        energySummary: start.directorNotes || start.text.slice(0, 48),
      });
      cursor += 1;
      continue;
    }

    if (start.type === 'narration') {
      const group = [start];
      let j = cursor + 1;
      while (j < blocks.length && blocks[j].type === 'narration') {
        group.push(blocks[j]);
        j += 1;
      }
      beats.push({
        id: `${sceneId}_beat_${beats.length + 1}`,
        sceneId,
        kind: 'narration_bridge',
        blockIds: group.map((b) => b.id),
        startOrder: group[0].order,
        endOrder: group[group.length - 1].order,
        speakerIds: Array.from(
          new Set(group.map((b) => b.speakerId).filter((id): id is string => Boolean(id)))
        ),
        energySummary: group[0].directorNotes || 'narration',
      });
      cursor = j;
      continue;
    }

    // Group consecutive dialogue blocks into exchange vs monologue clusters (max 6 turns per beat)
    const group = [start];
    let j = cursor + 1;
    while (j < blocks.length && blocks[j].type === 'dialogue' && group.length < 6) {
      group.push(blocks[j]);
      j += 1;
    }
    const uniqueSpeakers = Array.from(
      new Set(group.map((b) => b.speakerId).filter((id): id is string => Boolean(id)))
    );
    const cues = group
      .map((b) => b.directorNotes?.trim())
      .filter((c): c is string => Boolean(c));
    const energySummary =
      cues.length >= 2
        ? `${cues[0]} → ${cues[cues.length - 1]}`
        : cues[0] || (uniqueSpeakers.length <= 1 ? 'monologue' : 'dialogue exchange');

    beats.push({
      id: `${sceneId}_beat_${beats.length + 1}`,
      sceneId,
      kind: uniqueSpeakers.length <= 1 && group.length === 1 ? 'monologue' : 'exchange',
      blockIds: group.map((b) => b.id),
      startOrder: group[0].order,
      endOrder: group[group.length - 1].order,
      speakerIds: uniqueSpeakers,
      energySummary,
    });
    cursor = j;
  }

  return beats;
}

function inferAcousticSetting(blocks: ScriptBlock[], language: SupportedLanguage): string {
  const sfx = blocks.find((b) => b.type === 'sound_effect');
  if (sfx) {
    return sfx.text.slice(0, 90);
  }
  const dir = blocks.find((b) => b.type === 'direction');
  if (dir) {
    return dir.text.slice(0, 90);
  }
  return language === 'hr' ? 'Studijski / interijerski prostor' : 'Interior / studio soundstage';
}

function inferSceneTitle(
  blocks: ScriptBlock[],
  sceneIndex: number,
  speakers: Speaker[],
  language: SupportedLanguage
): string {
  const first = blocks[0];
  if (
    first &&
    (first.type === 'direction' ||
      (first.type === 'narration' && first.text.trim().length <= 75))
  ) {
    return first.text.trim().slice(0, 64);
  }
  const keywords = extractTopTokens(
    blocks.map((b) => b.text),
    2
  );
  const spkNames = Array.from(
    new Set(
      blocks
        .map((b) => speakers.find((s) => s.id === b.speakerId)?.name)
        .filter((n): n is string => Boolean(n))
    )
  ).slice(0, 2);

  const prefix = language === 'hr' ? `Scena ${sceneIndex + 1}` : `Scene ${sceneIndex + 1}`;
  if (spkNames.length > 0 && keywords.length > 0) {
    return `${prefix}: ${spkNames.join(' & ')} (${keywords.join(', ')})`;
  }
  if (spkNames.length > 0) {
    return `${prefix}: ${spkNames.join(' & ')}`;
  }
  return keywords.length > 0 ? `${prefix}: ${keywords.join(', ')}` : prefix;
}

function inferEmotionalArc(blocks: ScriptBlock[]): string {
  const cues = blocks
    .map((b) => b.directorNotes?.trim())
    .filter(
      (c): c is string =>
        typeof c === 'string' && c.length > 0 && !/^prirodno \/ natural$/i.test(c)
    );
  if (cues.length === 0) {
    const hasQuestions = blocks.some((b) => b.text.includes('?'));
    const hasExclamations = blocks.some((b) => b.text.includes('!'));
    if (hasExclamations && hasQuestions) return 'probing → heightened tension';
    if (hasExclamations) return 'assertive / heightened energy';
    if (hasQuestions) return 'inquisitive / conversational';
    return 'steady conversational flow';
  }
  if (cues.length === 1) return cues[0];
  if (cues.length === 2) return `${cues[0]} → ${cues[1]}`;
  const mid = cues[Math.floor(cues.length / 2)];
  return `${cues[0]} → ${mid} → ${cues[cues.length - 1]}`;
}

export function extractSpeakerVoiceFingerprints(
  project: Project
): SpeakerVoiceFingerprint[] {
  const blocks = project.blocks ?? [];
  const speakers = project.speakers ?? [];

  return speakers.map((spk) => {
    const spkBlocks = blocks.filter(
      (b) => b.speakerId === spk.id && (b.type === 'dialogue' || b.type === 'narration')
    );
    const wordCounts = spkBlocks.map(
      (b) => b.text.trim().split(/\s+/).filter(Boolean).length
    );
    const totalWords = wordCounts.reduce((acc, n) => acc + n, 0);
    const avgWordsPerTurn =
      spkBlocks.length > 0 ? Math.round((totalWords / spkBlocks.length) * 10) / 10 : 0;

    // Pick up to 3 representative lines (opening, longest/richest, latest)
    const signatureSet: string[] = [];
    if (spkBlocks.length > 0) {
      signatureSet.push(spkBlocks[0].text.trim().slice(0, 140));
    }
    if (spkBlocks.length > 2) {
      const mid = spkBlocks[Math.floor(spkBlocks.length / 2)];
      const snippet = mid.text.trim().slice(0, 140);
      if (!signatureSet.includes(snippet)) signatureSet.push(snippet);
    }
    if (spkBlocks.length > 1) {
      const last = spkBlocks[spkBlocks.length - 1].text.trim().slice(0, 140);
      if (!signatureSet.includes(last)) signatureSet.push(last);
    }

    const recurringVocab = extractTopTokens(
      spkBlocks.map((b) => b.text),
      6
    );

    const cueCounts = new Map<string, number>();
    for (const b of spkBlocks) {
      const c = b.directorNotes?.trim();
      if (c) cueCounts.set(c, (cueCounts.get(c) ?? 0) + 1);
    }
    const dominantDirectorCues = Array.from(cueCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([c]) => c);

    // Find primary interlocutors (adjacent speakers in the script)
    const interlocutorCounts = new Map<string, number>();
    for (let i = 0; i < blocks.length; i++) {
      if (blocks[i].speakerId !== spk.id) continue;
      const neighbors = [blocks[i - 1], blocks[i + 1]];
      for (const nb of neighbors) {
        if (nb?.speakerId && nb.speakerId !== spk.id) {
          const nbName = speakers.find((s) => s.id === nb.speakerId)?.name;
          if (nbName) {
            interlocutorCounts.set(nbName, (interlocutorCounts.get(nbName) ?? 0) + 1);
          }
        }
      }
    }
    const primaryInterlocutors = Array.from(interlocutorCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([name]) => name);

    // Analyze EQ tilt & reverb from acoustics
    const eq = spk.voice.acoustics.biquadEq;
    const low = eq?.lowShelfGainDb ?? 0;
    const mid = eq?.midPeakGainDb ?? 0;
    const high = eq?.highShelfGainDb ?? 0;
    const eqTilt: SpeakerVoiceFingerprint['eqTilt'] =
      low >= high + 1.5 && low >= 2
        ? 'warm'
        : high >= low + 1.5 && high >= 2
          ? 'bright'
          : mid >= 2.5
            ? 'mid_forward'
            : 'balanced';

    const hasReverb = Boolean(
      spk.voice.acoustics.effectStack?.some(
        (fx) => fx.type === 'dattorro_reverb' && fx.enabled
      )
    );

    return {
      speakerId: spk.id,
      speakerName: spk.name,
      gender: spk.gender,
      age: spk.age,
      lineCount: spkBlocks.length,
      avgWordsPerTurn,
      sampleSignatureLines: signatureSet,
      recurringVocab,
      dominantDirectorCues,
      primaryInterlocutors,
      baseVoice: spk.voice.baseVoice,
      eqTilt,
      hasReverb,
    };
  });
}

function detectHotspots(
  project: Project,
  scenes: NarrativeSceneNode[]
): NarrativeContinuityHotspot[] {
  const hotspots: NarrativeContinuityHotspot[] = [];
  const blocks = project.blocks ?? [];
  const speakers = project.speakers ?? [];
  const isHr = project.defaultLanguage === 'hr';

  // 1. Long monologue walls (> 85 words in a single dialogue block)
  for (const b of blocks) {
    const words = b.text.trim().split(/\s+/).filter(Boolean).length;
    if (b.type === 'dialogue' && words > 85) {
      hotspots.push({
        kind: 'long_monologue',
        severity: 'warning',
        blockIds: [b.id],
        speakerIds: b.speakerId ? [b.speakerId] : undefined,
        message: isHr
          ? `Blok #${b.order + 1} je dugačak monolog (${words} riječi) — razmisli o podjeli ili reakciji sugovornika.`
          : `Block #${b.order + 1} is a long monologue (${words} words) — consider splitting or adding an interlocutor beat.`,
      });
    }
  }

  // 2. Duplicate baseVoice collisions among active cast
  const voiceMap = new Map<string, Speaker[]>();
  for (const s of speakers) {
    const key = s.voice.baseVoice.toLowerCase();
    const arr = voiceMap.get(key) ?? [];
    arr.push(s);
    voiceMap.set(key, arr);
  }
  for (const [voice, list] of voiceMap.entries()) {
    if (list.length > 1) {
      hotspots.push({
        kind: 'duplicate_base_voice',
        severity: 'warning',
        blockIds: [],
        speakerIds: list.map((s) => s.id),
        message: isHr
          ? `Govornici ${list.map((s) => s.name).join(', ')} dijele isti osnovni glas (${voice}) — riskira se sličnost u audio miksu.`
          : `Speakers ${list.map((s) => s.name).join(', ')} share the same base voice (${voice}) — differentiate voices for acoustic clarity.`,
      });
    }
  }

  // 3. Flat pacing across a scene (5+ dialogue blocks with identical pauseAfterMs)
  for (const scene of scenes) {
    const sceneDialogue = blocks.filter(
      (b) => scene.blockIds.includes(b.id) && b.type === 'dialogue'
    );
    if (sceneDialogue.length >= 5) {
      const uniquePauses = new Set(sceneDialogue.map((b) => b.pauseAfterMs ?? 450));
      if (uniquePauses.size === 1) {
        hotspots.push({
          kind: 'flat_pacing',
          severity: 'info',
          blockIds: sceneDialogue.map((b) => b.id),
          message: isHr
            ? `${scene.title} ima ujednačene pauze (${sceneDialogue[0].pauseAfterMs ?? 450}ms) u svih ${sceneDialogue.length} replika — dinamične pauze pojačavaju ritam.`
            : `${scene.title} uses identical pauses (${sceneDialogue[0].pauseAfterMs ?? 450}ms) across ${sceneDialogue.length} lines — varied pacing adds realism.`,
        });
      }
    }
  }

  // 4. Croatian first-person gender concord suspicion
  if (isHr) {
    const maleParticiple = /\b(rekao|vidio|bio|znao|došao|otišao|čuo|mislio|htio|mogao|siguran|spreman)\s+sam\b|\bsam\s+(rekao|vidio|bio|znao|došao|otišao|čuo|mislio|htio|mogao|siguran|spreman)\b/i;
    const femaleParticiple = /\b(rekla|vidjela|bila|znala|došla|otišla|čula|mislila|htjela|mogla|sigurna|spremna)\s+sam\b|\bsam\s+(rekla|vidjela|bila|znala|došla|otišla|čula|mislila|htjela|mogla|sigurna|spremna)\b/i;

    for (const b of blocks) {
      if (b.type !== 'dialogue' || !b.speakerId) continue;
      const spk = speakers.find((s) => s.id === b.speakerId);
      if (!spk) continue;
      if (spk.gender === 'female' && maleParticiple.test(b.text)) {
        hotspots.push({
          kind: 'gender_concord_suspect',
          severity: 'warning',
          blockIds: [b.id],
          speakerIds: [spk.id],
          message: `Blok #${b.order + 1} (${spk.name}, ženski rod) sadrži muški glagolski pridjev u 1. licu.`,
        });
      } else if (spk.gender === 'male' && femaleParticiple.test(b.text)) {
        hotspots.push({
          kind: 'gender_concord_suspect',
          severity: 'warning',
          blockIds: [b.id],
          speakerIds: [spk.id],
          message: `Blok #${b.order + 1} (${spk.name}, muški rod) sadrži ženski glagolski pridjev u 1. licu.`,
        });
      }
    }
  }

  // 5. Dubrovnik dialect integrity slips (when dialect === 'dubrovnik')
  if (isHr && project.dialect === 'dubrovnik') {
    const antiRagusanPattern = /\b(ča|ćaća|mliko|vrime|dite|svit|snig|lip|lipo|di\s+si|šta\s+(?:radiš|je|si)|Mari|Đuri|Vlahi|Matin|Đurin)\b/;
    for (const b of blocks) {
      if (b.type !== 'dialogue' && b.type !== 'narration') continue;
      const match = b.text.match(antiRagusanPattern);
      if (match) {
        hotspots.push({
          kind: 'dubrovnik_dialect_slip',
          severity: 'warning',
          blockIds: [b.id],
          speakerIds: b.speakerId ? [b.speakerId] : undefined,
          message: `Blok #${b.order + 1} sadrži ne-dubrovački oblik ("${match[0]}") dok je aktivan Dubrovački govor.`,
        });
      }
    }
  }

  return hotspots;
}

/**
 * Builds (or retrieves from hash cache) the complete hierarchical Storytelling Tree for a Project.
 */
export function buildNarrativeTree(project: Project): NarrativeTree {
  const hash = computeProjectContentHash(project);
  const cached = narrativeTreeCache.get(hash);
  if (cached) return cached;

  const blocks = [...(project.blocks ?? [])].sort((a, b) => a.order - b.order);
  const speakers = project.speakers ?? [];
  const language = project.defaultLanguage ?? 'hr';
  const dialect: CroatianDialect = project.dialect ?? 'standard';
  const dubrovnikRegister: DubrovnikRegister = project.dubrovnikRegister ?? 'contemporary';
  const targetWpm = project.metadata?.targetWpm ?? 140;

  const fullCorpus = [
    project.title,
    project.description,
    project.metadata?.genre ?? '',
    ...blocks.map((b) => `${b.directorNotes ?? ''} ${b.text}`),
  ].join(' ');

  const toneSpectrum = computeToneSpectrum(fullCorpus, dialect);

  // Segment blocks into Scenes
  const sceneBuckets: ScriptBlock[][] = [];
  let currentBucket: ScriptBlock[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const blk = blocks[i];
    const prev = blocks[i - 1];
    if (currentBucket.length > 0 && isSceneBoundaryBlock(blk, prev, currentBucket.length)) {
      sceneBuckets.push(currentBucket);
      currentBucket = [blk];
    } else {
      currentBucket.push(blk);
    }
  }
  if (currentBucket.length > 0) {
    sceneBuckets.push(currentBucket);
  }

  let totalDurationSec = 0;
  let pauseSum = 0;
  let pauseCount = 0;

  const scenes: NarrativeSceneNode[] = sceneBuckets.map((bucket, sIdx) => {
    const sceneId = `scene_${sIdx + 1}`;
    let sceneDurationSec = 0;
    const speakerTurns = new Map<string, number>();

    for (const blk of bucket) {
      const spk = speakers.find((s) => s.id === blk.speakerId);
      const pacing = calculateBlockPacing(blk, spk, targetWpm);
      sceneDurationSec += blk.estimatedDurationSec ?? pacing.estimatedDurationSec;
      if (typeof blk.pauseAfterMs === 'number') {
        pauseSum += blk.pauseAfterMs;
        pauseCount += 1;
      }
      if (blk.speakerId) {
        speakerTurns.set(blk.speakerId, (speakerTurns.get(blk.speakerId) ?? 0) + 1);
      }
    }
    totalDurationSec += sceneDurationSec;

    const participatingSpeakerIds = Array.from(speakerTurns.keys());
    const dominantSpeakerId = Array.from(speakerTurns.entries()).sort(
      (a, b) => b[1] - a[1]
    )[0]?.[0];

    const title = inferSceneTitle(bucket, sIdx, speakers, language);
    const acousticSetting = inferAcousticSetting(bucket, language);
    const emotionalArc = inferEmotionalArc(bucket);
    const beats = buildBeatsForScene(sceneId, bucket);

    const firstSpoken = bucket.find((b) => b.type === 'dialogue' || b.type === 'narration');
    const lastSpoken = [...bucket]
      .reverse()
      .find((b) => b.type === 'dialogue' || b.type === 'narration');
    const compactDigest =
      firstSpoken && lastSpoken && firstSpoken.id !== lastSpoken.id
        ? `Opens: "${firstSpoken.text.slice(0, 70)}" ... Closes: "${lastSpoken.text.slice(0, 70)}"`
        : firstSpoken
          ? `"${firstSpoken.text.slice(0, 120)}"`
          : acousticSetting;

    return {
      id: sceneId,
      index: sIdx,
      title,
      blockIds: bucket.map((b) => b.id),
      startOrder: bucket[0].order,
      endOrder: bucket[bucket.length - 1].order,
      participatingSpeakerIds,
      dominantSpeakerId,
      acousticSetting,
      emotionalArc,
      estimatedDurationSec: Math.round(sceneDurationSec * 10) / 10,
      compactDigest,
      beats,
    };
  });

  const speakerFingerprints = extractSpeakerVoiceFingerprints(project);
  const keyEntities = extractTopTokens(
    [project.title, project.description, ...blocks.map((b) => b.text)],
    10
  );

  // Link researchNotebook entries to scenes that share significant terms or target speaker
  const linkedResearchByScene: Record<string, string[]> = {};
  const researchNotebook: PersonaResearchRecord[] = project.researchNotebook ?? [];
  for (const scene of scenes) {
    const sceneTextLower = blocks
      .filter((b) => scene.blockIds.includes(b.id))
      .map((b) => b.text)
      .join(' ')
      .toLowerCase();
    const matchedIds: string[] = [];
    for (const rec of researchNotebook) {
      const qWords = extractSignificantWords(rec.query).map((w) => w.toLowerCase());
      const speakerPresent =
        Boolean(rec.speakerId) && scene.participatingSpeakerIds.includes(rec.speakerId);
      const termOverlap = qWords.some((w) => sceneTextLower.includes(w));
      if (termOverlap || (speakerPresent && qWords.length === 0)) {
        matchedIds.push(rec.id);
      }
    }
    if (matchedIds.length > 0) {
      linkedResearchByScene[scene.id] = matchedIds;
    }
  }

  const hotspots = detectHotspots(project, scenes);

  const tree: NarrativeTree = {
    contentHash: hash,
    episodeTitle: project.title,
    episodeSynopsis: project.description,
    genre: project.metadata?.genre ?? 'Audio Drama',
    language,
    dialect,
    dubrovnikRegister,
    toneSpectrum,
    totalBlocks: blocks.length,
    totalEstimatedDurationSec: Math.round(totalDurationSec * 10) / 10,
    avgPauseMs: pauseCount > 0 ? Math.round(pauseSum / pauseCount) : 450,
    scenes,
    speakerFingerprints,
    keyEntities,
    linkedResearchByScene,
    hotspots,
  };

  narrativeTreeCache.set(hash, tree);
  if (narrativeTreeCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = narrativeTreeCache.keys().next().value;
    if (oldestKey) narrativeTreeCache.delete(oldestKey);
  }

  return tree;
}

export function findSceneForBlock(
  tree: NarrativeTree,
  blockId?: string | null
): NarrativeSceneNode | undefined {
  if (!blockId) return tree.scenes[0];
  return tree.scenes.find((s) => s.blockIds.includes(blockId));
}

/**
 * Intuitive Logical Callback Retrieval:
 * Given a target set of blocks and a user prompt, searches distant scenes for earlier
 * setup blocks that share key entities, motifs, or unresolved threads so agents maintain
 * long-range story continuity without flooding the prompt with the entire script.
 */
export function findGroundedCallbacks(options: {
  project: Project;
  targetBlocks: ScriptBlock[];
  promptText?: string;
  excludeBlockIds?: Set<string>;
  maxCallbacks?: number;
}): ScriptBlock[] {
  const {
    project,
    targetBlocks,
    promptText = '',
    excludeBlockIds = new Set<string>(),
    maxCallbacks = 4,
  } = options;

  const allBlocks = project.blocks ?? [];
  if (allBlocks.length <= 6) return [];

  const targetIds = new Set(targetBlocks.map((b) => b.id));
  const queryCorpus = [promptText, ...targetBlocks.map((b) => b.text)].join(' ');
  const queryTerms = Array.from(
    new Set(extractSignificantWords(queryCorpus).map((w) => w.toLowerCase()))
  );
  if (queryTerms.length === 0) return [];

  const scored: Array<{ block: ScriptBlock; score: number }> = [];
  for (const blk of allBlocks) {
    if (targetIds.has(blk.id) || excludeBlockIds.has(blk.id)) continue;
    const lower = blk.text.toLowerCase();
    let hits = 0;
    for (const term of queryTerms) {
      if (lower.includes(term)) hits += 1;
    }
    if (hits > 0) {
      scored.push({ block: blk, score: hits });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || a.block.order - b.block.order)
    .slice(0, maxCallbacks)
    .map((s) => s.block)
    .sort((a, b) => a.order - b.order);
}

/**
 * Formats the NarrativeTree into a compact, high-signal hierarchical map for LLM prompts.
 */
export function formatNarrativeTreeForPrompt(
  tree: NarrativeTree,
  activeBlockId?: string | null
): string {
  const activeScene = findSceneForBlock(tree, activeBlockId);
  const toneLabel = tree.toneSpectrum.secondary
    ? `${tree.toneSpectrum.primary} + ${tree.toneSpectrum.secondary}`
    : tree.toneSpectrum.primary;

  const sceneLines = tree.scenes.map((sc) => {
    const marker = activeScene?.id === sc.id ? '>>> [ACTIVE SCENE] ' : '';
    return `${marker}Scene ${sc.index + 1} (Blocks #${sc.startOrder + 1}–#${sc.endOrder + 1}, ~${sc.estimatedDurationSec}s): "${sc.title}" | Acoustic: ${sc.acousticSetting} | Arc: ${sc.emotionalArc} | ${sc.compactDigest}`;
  });

  const hotspotLines =
    tree.hotspots.length > 0
      ? `STORY HEALTH & CONTINUITY SIGNALS (${tree.hotspots.length}):\n` +
        tree.hotspots
          .slice(0, 5)
          .map((h) => `- [${h.severity.toUpperCase()} / ${h.kind}] ${h.message}`)
          .join('\n')
      : '';

  return [
    `STORYTELLING TREE MAP ("${tree.episodeTitle}" | ${tree.scenes.length} scene(s) | ${tree.totalBlocks} blocks | ~${tree.totalEstimatedDurationSec}s | Avg Pause: ${tree.avgPauseMs}ms | Tone Spectrum: ${toneLabel}):`,
    ...sceneLines,
    tree.keyEntities.length > 0 ? `KEY MOTIFS / ENTITIES: ${tree.keyEntities.join(', ')}` : '',
    hotspotLines,
  ]
    .filter(Boolean)
    .join('\n');
}
