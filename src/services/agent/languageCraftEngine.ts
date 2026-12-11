import {
  CroatianDialect,
  DubrovnikRegister,
  Speaker,
  SupportedLanguage,
} from '../../types/storia';
import {
  NarrativeTree,
  SpeakerVoiceFingerprint,
  ToneSpectrum,
} from '../../types/agent';
import { buildDubrovnikAgentInstructions } from './dubrovnikAgentInstructions';

export interface LinguisticValidationIssue {
  kind: 'gender_concord' | 'dubrovnik_integrity';
  blockId?: string;
  speakerName?: string;
  detail: string;
}

/**
 * Deep working-language prosody, spoken syntax, clitic rhythm, and cultural register rules.
 * Ensures Storia agents write living spoken audio drama rather than stiff "translated" prose.
 */
export function buildWorkingLanguageResonance(options: {
  language: SupportedLanguage;
  dialect?: CroatianDialect;
  dubrovnikRegister?: DubrovnikRegister;
  toneSpectrum?: ToneSpectrum;
}): string {
  const {
    language,
    dialect = 'standard',
    dubrovnikRegister = 'contemporary',
    toneSpectrum,
  } = options;

  const toneNote = toneSpectrum
    ? toneSpectrum.secondary
      ? `Primary tone: ${toneSpectrum.primary}, blended with ${toneSpectrum.secondary}.`
      : `Primary tone: ${toneSpectrum.primary}.`
    : '';

  if (language === 'hr') {
    const dubrovnikSection =
      dialect === 'dubrovnik'
        ? buildDubrovnikAgentInstructions(dubrovnikRegister)
        : '';

    return [
      'JEZIČNA I IZRAŽAJNA REZONANCA (HRVATSKI GOVORNI JEZIK ZA AUDIO-DRAMU):',
      '- Prirodan govorni poredak i enklitike: Piši živ, govorni hrvatski (pravilan položaj enklitika sam/si/je/ga/mu/se), bez ukočenih anglicizama i doslovnih prijevoda (npr. umjesto "napravio sam odluku" -> "odlučio sam"; umjesto "to čini smisla" -> "ima smisla").',
      '- Strogo slaganje gramatičkog roda: Provjeri spol govornika ZA SVAKU repliku (ženski rod: "rekla sam, vidjela sam, bila sam, sigurna sam"; muški rod: "rekao sam, vidio sam, bio sam, siguran sam") TE spol sugovornika kojem se lik obraća (vokativ i 2. lice: "jesi li čula" vs "jesi li čuo").',
      '- Ritam daha i podtekst: Rečenice se izgovaraju naglas pred mikrofonom — kombiniraj kratke emotivne udarce (2–6 riječi), stanke (...), nagla prekidanja (—) i prirodne poštapalice specifične za pojedinog lika.',
      '- Izbjegavaj papirnatu ekspoziciju: Ne objašnjavaj naglas ono što likovi već znaju; neka tenzija, ironija ili bliskost žive u izboru riječi i onome što je prešućeno.',
      toneNote ? `- Žanrovski spektar: ${toneNote}` : '',
      dubrovnikSection,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    'WORKING LANGUAGE & SPOKEN EXPRESSION RESONANCE (ENGLISH AUDIO DRAMA):',
    '- Write for the human ear and microphone, never the printed page: favor natural contractions, concrete sensory verbs, and breathable clause lengths.',
    '- Subtext & living rhythm: alternate crisp 2–6 word reactions with rising emotional waves; use interruptions (—), hesitant pauses (...), and callbacks rather than flat expository speeches.',
    '- Perspective & voice separation: each speaker filters reality through their own desire, status, and defense mechanism—never let two speakers sound like the same writer.',
    toneNote ? `- Genre/Tone blend: ${toneNote}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Narrative craftsmanship & emotional choreography directives shared across agents.
 */
export function buildNarrativeExpressionDirectives(
  language: SupportedLanguage
): string {
  if (language === 'hr') {
    return [
      'NARATIVNA EKSPERIMENTALNA I EMOCIONALNA REŽIJA:',
      '1. EMOCIONALNA ŠTAFETA: Svaki blok mora osjetiti i reagirati na emocionalni naboj prethodnog bloka — prati uspone, padove i podtekst umjesto da resetiraš scenu na neutralan ton.',
      '2. JEDINSTVENA PARTITURA (TEKST + GLUMA + TIŠINA + ZVUK): Tekst replike, glumačka uputa (directorNotes), pauza (pauseAfterMs) i zvučni efekti (sound_effect) čine jednu cjelinu. Kratke pauze (90–180ms) ubrzavaju sukob i upadanje u riječ; duge (650–1200ms) nose šok, tugu ili neizgovoreno priznanje.',
      '3. SVJESNOST STABLA PRIČE: Povezuj detalje, motive i obećanja iz ranijih scena kako bi epizoda disala kao koherentno umjetničko djelo.',
    ].join('\n');
  }

  return [
    'NARRATIVE EXPRESSION & EMOTIONAL CHOREOGRAPHY:',
    '1. EMOTIONAL BATON-PASSING: Every block must inherit, resist, or escalate the emotional residue of the preceding turn—never reset a scene to flat exposition.',
    '2. UNIFIED ACOUSTIC SCORE: Dialogue text, vocal acting cues (directorNotes), silence timing (pauseAfterMs), and Foley/SFX (sound_effect) operate as one score. Short pauses (90–180ms) drive friction/interruptions; long pauses (650–1200ms) hold shock, vulnerability, or unspoken subtext.',
    '3. STORY-TREE COHERENCE: Honor planted clues, character relationships, and callbacks established in earlier scenes so the episode resonates as a single unified work.',
  ].join('\n');
}

/**
 * Builds the Character Voice DNA block from live Script Fingerprints + Speaker profiles.
 * Grounds agents in how each character ACTUALLY speaks in this episode.
 */
export function buildCastVoiceDnaBlock(
  speakers: Speaker[],
  fingerprints: SpeakerVoiceFingerprint[],
  focusedSpeakerIds?: string[]
): string {
  if (speakers.length === 0) return '';
  const focusSet = new Set(focusedSpeakerIds ?? []);
  const ordered = [...speakers].sort((a, b) => {
    const aFocus = focusSet.has(a.id) ? 1 : 0;
    const bFocus = focusSet.has(b.id) ? 1 : 0;
    return bFocus - aFocus;
  });

  const lines = ordered.map((spk) => {
    const fp = fingerprints.find((f) => f.speakerId === spk.id);
    const sigSamples =
      fp && fp.sampleSignatureLines.length > 0
        ? ` | Signature lines: ${fp.sampleSignatureLines.map((l) => `"${l}"`).join(' / ')}`
        : '';
    const cadence =
      fp && fp.lineCount > 0
        ? ` | Avg ${fp.avgWordsPerTurn} words/turn (${fp.lineCount} lines), Interlocutors: ${fp.primaryInterlocutors.join(', ') || 'ensemble'}`
        : '';
    const cues =
      fp && fp.dominantDirectorCues.length > 0
        ? ` | Typical cues: [${fp.dominantDirectorCues.join('; ')}]`
        : '';
    return `- ${spk.name} (id:${spk.id}, ${spk.gender}, age:${spk.age}, Voice:${spk.voice.baseVoice}, Rate:${spk.voice.speakingRate}x): Persona="${spk.personaPrompt}" | Acting="${spk.actingNotes}"${cadence}${cues}${sigSamples}`;
  });

  return `CAST VOICE DNA & ESTABLISHED IDIOLECTS:\n${lines.join('\n')}`;
}

/**
 * Composes the complete unified craft kernel for any agent turn or skill call.
 */
export function buildUnifiedCraftKernel(options: {
  language: SupportedLanguage;
  dialect?: CroatianDialect;
  dubrovnikRegister?: DubrovnikRegister;
  narrativeTree?: NarrativeTree;
  speakers?: Speaker[];
  focusedSpeakerIds?: string[];
  includeVoiceDna?: boolean;
}): string {
  const {
    language,
    dialect = 'standard',
    dubrovnikRegister = 'contemporary',
    narrativeTree,
    speakers = [],
    focusedSpeakerIds,
    includeVoiceDna = true,
  } = options;

  const sections: string[] = [
    buildWorkingLanguageResonance({
      language,
      dialect,
      dubrovnikRegister,
      toneSpectrum: narrativeTree?.toneSpectrum,
    }),
    buildNarrativeExpressionDirectives(language),
  ];

  if (includeVoiceDna && speakers.length > 0) {
    sections.push(
      buildCastVoiceDnaBlock(
        speakers,
        narrativeTree?.speakerFingerprints ?? [],
        focusedSpeakerIds
      )
    );
  }

  return sections.filter(Boolean).join('\n\n');
}

/**
 * Post-generation validator checking Croatian first-person gender concord for dialogue lines.
 */
export function validateCroatianGenderConcord(
  text: string,
  speaker?: Speaker,
  blockId?: string
): LinguisticValidationIssue[] {
  if (!speaker || !text) return [];
  const issues: LinguisticValidationIssue[] = [];

  const maleFirstPerson =
    /\b(rekao|vidio|bio|znao|došao|otišao|čuo|mislio|htio|mogao|uzeo|našao|siguran|spreman|umoran)\s+sam\b|\bsam\s+(rekao|vidio|bio|znao|došao|otišao|čuo|mislio|htio|mogao|uzeo|našao|siguran|spreman|umoran)\b/i;
  const femaleFirstPerson =
    /\b(rekla|vidjela|bila|znala|došla|otišla|čula|mislila|htjela|mogla|uzela|našla|sigurna|spremna|umorna)\s+sam\b|\bsam\s+(rekla|vidjela|bila|znala|došla|otišla|čula|mislila|htjela|mogla|uzela|našla|sigurna|spremna|umorna)\b/i;

  if (speaker.gender === 'female') {
    const m = text.match(maleFirstPerson);
    if (m) {
      issues.push({
        kind: 'gender_concord',
        blockId,
        speakerName: speaker.name,
        detail: `Female speaker "${speaker.name}" used masculine 1st-person form "${m[0]}".`,
      });
    }
  } else if (speaker.gender === 'male') {
    const f = text.match(femaleFirstPerson);
    if (f) {
      issues.push({
        kind: 'gender_concord',
        blockId,
        speakerName: speaker.name,
        detail: `Male speaker "${speaker.name}" used feminine 1st-person form "${f[0]}".`,
      });
    }
  }

  return issues;
}

/**
 * Post-generation Dubrovnik dialect integrity validator:
 * Detects ikavica / čakavica leaks, forbidden pronouns ("ča", "ćaća"),
 * and incorrect masculine -o name declensions ("Mari", "Vlahi", "Đuri", "Matin").
 */
export function validateDubrovnikIntegrity(
  text: string,
  blockId?: string
): LinguisticValidationIssue[] {
  if (!text) return [];
  const issues: LinguisticValidationIssue[] = [];
  const checks: Array<{ pattern: RegExp; reason: string }> = [
    {
      pattern: /\b(ča|ćaća)\b/i,
      reason: 'Used non-Ragusan čakavian pronoun/noun ("ča"/"ćaća" instead of "što"/"tata/otac").',
    },
    {
      pattern: /\b(mliko|vrime|dite|svit|snig|lip|lipo|lipa|di\s+si)\b/i,
      reason: 'Used Split/Dalmatian ikavica instead of Dubrovnik (i)jekavski reflex.',
    },
    {
      pattern: /\b(Mari|Đuri|Vlahi|Baldi|Niki|Matin|Đurin|Vlahin)\b/,
      reason: 'Incorrect masculine -o name declension (Dubrovnik uses a-declension: Mara/Maru/Marov, Vlaha/Vlahu/Vlahov).',
    },
  ];

  for (const check of checks) {
    const match = text.match(check.pattern);
    if (match) {
      issues.push({
        kind: 'dubrovnik_integrity',
        blockId,
        detail: `Dubrovnik integrity slip ("${match[0]}"): ${check.reason}`,
      });
    }
  }

  return issues;
}
