import { describe, expect, it } from 'vitest';
import {
  DUBROVNIK_DICTIONARY,
  STANDARD_TO_DUBROVNIK_MAP,
  CLASSICAL_STANDARD_TO_DUBROVNIK_MAP,
  CASE_SENSITIVE_STANDARD_TO_DUBROVNIK_MAP,
  lookupDubrovnikReplacement,
} from '../../src/core/dubrovnik/dubrovnikDictionary';
import {
  DUBROVNIK_PHONEMIC_LEXICON,
  lookupDubrovnikPhoneme,
  extractDubrovnikPhonemes,
  generateDubrovnikPlsXml,
} from '../../src/core/dubrovnik/dubrovnikPhonemicLexicon';
import {
  contractDiphthongs,
  insertEpentheticJ,
  replaceHvWithF,
  shiftFinalMtoN,
  simplifyDentalClusters,
  vocalizeFinalL,
  elideVernacularL,
  truncateInfinitives,
  enforceMaleNameDeclensions,
  applyThirdPersonPlural,
  transformToDubrovnikDialect,
  prepareDubrovnikTtsText,
  DUBROVNIK_MALE_NAMES,
  DUBROVNIK_FEMALE_NAMES,
} from '../../src/core/dubrovnik/dubrovnikPhonetics';
import {
  buildDubrovnikAgentInstructions,
  buildPersonaResearchSystemPrompt,
  doctorDialogueBlock,
  generateNextSceneBeats,
  adaptBlockBilingually,
} from '../../src/services/geminiAgentService';
import { Speaker, ScriptBlock } from '../../src/types/storia';

const createMockSpeaker = (overrides?: Partial<Speaker>): Speaker => ({
  id: 'spk_maro',
  name: 'Maro',
  age: '42',
  gender: 'male',
  personaPrompt: 'Dubrovački kapetan i trgovac',
  actingNotes: 'Samouvjereno i odmjereno',
  color: '#6366f1',
  createdAt: Date.now(),
  voice: {
    baseVoice: 'Puck',
    stylePrompt: 'Dubrovački pomorac',
    speakingRate: 1.0,
    pitchAdjustment: 0,
    enableDirectorNotes: true,
    ssmlEnabled: false,
    acoustics: {},
  },
  ...overrides,
});

describe('Dubrovnik Vernacular (Raguzejski idiom) Extension', () => {
  it('contains comprehensive authentic Dubrovnik vocabulary mappings', () => {
    expect(STANDARD_TO_DUBROVNIK_MAP.get('vilica')).toBe('pantaruo');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('žlica')).toBe('ožica');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('tanjur')).toBe('pjat');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('rajčica')).toBe('pomadora');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('krumpir')).toBe('patata');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('lubenica')).toBe('dinja');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('dinja')).toBe('pipun');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('hlače')).toBe('gaće');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('prozor')).toBe('funjestra');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('zavjesa')).toBe('koltrina');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('gospodin')).toBe('gospar');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('šutjeti')).toBe('mučat');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('ići')).toBe('hodit');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('hvala')).toBe('fála');
    expect(DUBROVNIK_DICTIONARY.length).toBeGreaterThan(60);
  });

  it('performs accurate phonological contractions and epenthetic insertions', () => {
    // Diphthong contraction: -ao -> -ō
    expect(contractDiphthongs('rekao sam i poslao pismo')).toBe('rekō sam i poslō pismo');

    // Epenthetic j: -io -> -ijo
    expect(insertEpentheticJ('bio sam tamo i vidio sve')).toBe('bijo sam tamo i vidijo sve');
    expect(insertEpentheticJ('mislio je da je radio')).toBe('mislijo je da je radio');

    // /hv/ -> /f/
    expect(replaceHvWithF('hvala vam lijepa, pohvalite ga')).toBe('fála vam lijepa, pofalite ga');

    // Final -m -> -n
    expect(shiftFinalMtoN('vidio sam joj ruku')).toBe('vidio san jon ruku');

    // Dental cluster reduction
    expect(simplifyDentalClusters('čist zrak i teška bolest')).toBe('čis zrak i teška boles');

    // Vocalization of final -l / elision of -l
    expect(vocalizeFinalL('gentil stol sokol')).toBe('džintio sto soko');
    expect(elideVernacularL('biljet divlji ljubica')).toBe('bijet divji jubica');

    // Infinitive truncation (-ti -> -t)
    expect(truncateInfinitives('gledati raditi govoriti')).toBe('gledat radit govorit');

    // Name lists
    expect(DUBROVNIK_MALE_NAMES).toContain('Vlaho');
    expect(DUBROVNIK_MALE_NAMES).toContain('Maro');
    expect(DUBROVNIK_FEMALE_NAMES).toContain('Mare');
    expect(DUBROVNIK_FEMALE_NAMES).toContain('Luce');
  });

  it('enforces strict masculine a-declension and -ov possessives for names on -o', () => {
    // Dative: Mari -> Maru, Đuri -> Đuru
    const fixedDative = enforceMaleNameDeclensions('rekao sam Mari i Đuri');
    expect(fixedDative).toBe('rekao sam Maru i Đuru');

    // Possessive: Matin -> Matov, Đurin -> Đurov
    const fixedPossessive = enforceMaleNameDeclensions('Matin brat i Đurina kuća');
    expect(fixedPossessive).toBe('Matov brat i Đurova kuća');
  });

  it('transforms 3rd person plural verbs from -e to -u', () => {
    const res = applyThirdPersonPlural('oni govore, oni vide i misle što čine');
    expect(res).toBe('oni govoru, oni vidu i mislu što činu');
  });

  it('transforms full conversational sentences into authentic Dubrovnik vernacular dialogue', () => {
    const raw = 'Bio sam u trgovini i kupio rajčice i krumpir. Hvala lijepa, doviđenja!';
    const transformed = transformToDubrovnikDialect(raw, 'contemporary');

    expect(transformed.toLowerCase()).toContain('bijo');
    expect(transformed.toLowerCase()).toContain('san');
    expect(transformed.toLowerCase()).toContain('butigi');
    expect(transformed.toLowerCase()).toContain('pomadore');
    expect(transformed.toLowerCase()).toContain('patata');
    expect(transformed.toLowerCase()).toContain('fála');
    expect(transformed.toLowerCase()).toContain('adio');
  });

  it('supports classical Držić/Gundulić register archaisms', () => {
    const raw = 'Uistinu imam svoje mišljenje.';
    const classical = transformToDubrovnikDialect(raw, 'classical');
    expect(classical.toLowerCase()).toContain('čertamente');
    expect(classical).toContain('parer');
  });

  it('prepares text phonetically for TTS engines with theatrical breath pauses', () => {
    const ttsInput = 'Mare, bona, muči, gospar Vlaho je rekō da stiže.';
    const prepared = prepareDubrovnikTtsText(ttsInput);

    expect(prepared).not.toContain('ō'); // Contracted vowel normalized to clean spoken o
    expect(prepared).toContain('Mare, ...');
    expect(prepared).toContain('muči, ...');
  });

  it('injects Dubrovnik dialect system instructions into Gemini AI agents', () => {
    const instructions = buildDubrovnikAgentInstructions('traditional');
    expect(instructions).toContain('DUBROVAČKI GOVOR');
    expect(instructions).toContain('ISKLJUČIVO (i)jekavski');
    expect(instructions).toContain('a-deklinaciji');
    expect(instructions).toContain('pantaruo');
    expect(instructions).toContain('TRADICIONALNI PUČKI GOVOR GRADA');

    const testSpeaker = createMockSpeaker();

    const personaPrompt = buildPersonaResearchSystemPrompt(
      testSpeaker,
      'hr',
      'dubrovnik',
      'traditional'
    );
    expect(personaPrompt).toContain('DUBROVAČKI GOVOR');
  });

  it('generates Dubrovnik dialect alternatives in Script Doctor and Co-Writer fallbacks', async () => {
    const block: ScriptBlock = {
      id: 'blk_test',
      type: 'dialogue',
      text: 'Bio sam u gradu i vidio sam prijatelje.',
      order: 0,
    };

    const doctorOptions = await doctorDialogueBlock({
      block,
      language: 'hr',
      dialect: 'dubrovnik',
    });

    expect(doctorOptions.length).toBeGreaterThanOrEqual(1);
    expect(doctorOptions[0].styleLabel).toContain('Dubrovački');
    expect(doctorOptions[0].text).toContain('san');

    const testSpeaker = createMockSpeaker({
      id: 'spk_1',
      name: 'Gospar Frano',
      age: '50',
      personaPrompt: 'Plemić Dubrovačke Republike',
      actingNotes: 'Otmjeno',
    });

    const coWriterBeats = await generateNextSceneBeats({
      precedingBlocks: [block],
      speakers: [testSpeaker],
      language: 'hr',
      dialect: 'dubrovnik',
    });

    expect(coWriterBeats.length).toBeGreaterThanOrEqual(1);

    const adapted = await adaptBlockBilingually({
      block: {
        ...block,
        text: 'I told you already, turn off the light.',
      },
      sourceLang: 'en',
      targetLang: 'hr',
      dialect: 'dubrovnik',
    });

    expect(adapted.culturalNotes).toContain('dubrovačkom govoru');
  });

  it('contains all 245 PDF master lexicon entries plus 38 phonology/IPA entries with clean NFC IPA', () => {
    const masterEntries = DUBROVNIK_PHONEMIC_LEXICON.filter((e) => e.inMasterPls);
    const coreEntries = DUBROVNIK_PHONEMIC_LEXICON.filter((e) => !e.inMasterPls);

    expect(masterEntries.length).toBe(245);
    expect(coreEntries.length).toBe(38);
    expect(DUBROVNIK_PHONEMIC_LEXICON.length).toBe(283);

    // Every IPA entry must be non-empty, NFC normalized, and free of OCR whitespace artifacts
    for (const entry of DUBROVNIK_PHONEMIC_LEXICON) {
      expect(entry.ipa.length).toBeGreaterThan(0);
      expect(entry.ipa).toBe(entry.ipa.normalize('NFC'));
      expect(entry.ipa).not.toMatch(/\s/);
    }

    // Spot-check Ligorio vowel split & accent paradigm minimal pairs
    expect(lookupDubrovnikPhoneme('pộ')?.ipa).toBe('poː');
    expect(lookupDubrovnikPhoneme('pô')?.ipa).toBe('pɔː');
    expect(lookupDubrovnikPhoneme('Dubrovnik')?.ipa).toBe('dûbroːʋniːk');
    expect(lookupDubrovnikPhoneme('gavrana')?.accentParadigm).toBe('a');
    expect(lookupDubrovnikPhoneme('goluba')?.accentParadigm).toBe('c');
    expect(lookupDubrovnikPhoneme('golub')?.ipa).toBe('gɔ̂luːb');
  });

  it('transfers every grounded PDF match into DUBROVNIK_DICTIONARY with IPA hydration and fixes audit bugs', () => {
    // 1. All newly transferred modern vernacular matches
    expect(STANDARD_TO_DUBROVNIK_MAP.get('lopta')).toBe('balun');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('kupka')).toBe('banja');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('komadić')).toBe('bokun');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('farba')).toBe('pitura');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('ostao')).toBe('osto');
    expect(STANDARD_TO_DUBROVNIK_MAP.get('dar')).toBe('regal');

    // 2. Fixed luka vs Luka collision
    expect(STANDARD_TO_DUBROVNIK_MAP.get('luka')).toBe('porat');
    expect(CASE_SENSITIVE_STANDARD_TO_DUBROVNIK_MAP.get('Luka')).toBe('Luko');
    expect(lookupDubrovnikReplacement('luka')).toBe('porat');
    expect(lookupDubrovnikReplacement('Luka')).toBe('Luko');

    // 3. Fixed category & corrupted note bugs
    const ogrlicu = DUBROVNIK_DICTIONARY.find((e) => e.standard === 'ogrlicu');
    expect(ogrlicu?.category).toBe('clothing_personal');
    const vitelji = DUBROVNIK_DICTIONARY.find((e) => e.dubrovnik === 'vitelji');
    expect(vitelji?.notes).not.toMatch(/[\u3040-\u9FFF]/);
    expect(vitelji?.ipa).toBe("ʋi'tɛʎi");

    // 4. Every PDF master PLS entry (accounting for truncated -t infinitives) is covered in DUBROVNIK_DICTIONARY
    const dictDubSet = new Set(DUBROVNIK_DICTIONARY.map((e) => e.dubrovnik.toLowerCase()));
    const truncatedInfinitives: Record<string, string> = {
      afitavati: 'afitavat',
      balati: 'balat',
      finuti: 'finut',
      kantati: 'kantat',
      regalati: 'regalat',
      tegliti: 'teglit',
    };
    const masterEntries = DUBROVNIK_PHONEMIC_LEXICON.filter((e) => e.inMasterPls);
    const uncovered = masterEntries.filter((e) => {
      const lower = e.grapheme.toLowerCase();
      return !dictDubSet.has(lower) && !dictDubSet.has(truncatedInfinitives[lower] ?? '');
    });
    expect(uncovered).toEqual([]);

    // 5. Hydrated IPA & accent paradigm metadata on existing & new entries
    const pantaruo = DUBROVNIK_DICTIONARY.find((e) => e.dubrovnik === 'pantaruo');
    expect(pantaruo?.ipa).toBe("panta'ruɔ");
    expect(pantaruo?.origin).toBe('italianism');
    const greben = DUBROVNIK_DICTIONARY.find((e) => e.dubrovnik === 'greben');
    expect(greben?.ipa).toBe('grêbeːn');
    expect(greben?.accentParadigm).toBe('c');

    // 6. Zero duplicate standard keys within non-case-sensitive contemporary map
    const seen = new Set<string>();
    for (const entry of DUBROVNIK_DICTIONARY.filter((e) => !e.caseSensitive && !e.registerScope)) {
      const key = entry.standard.toLowerCase();
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it('scopes 16th-18th C. archaisms to classical register without polluting contemporary speech', () => {
    expect(CLASSICAL_STANDARD_TO_DUBROVNIK_MAP.get('prikladno')).toBe('adato');
    expect(CLASSICAL_STANDARD_TO_DUBROVNIK_MAP.get('melankoličan')).toBe('malankonik');
    expect(CLASSICAL_STANDARD_TO_DUBROVNIK_MAP.get('kažem')).toBe('velim');

    const modernSentence = 'Luka je ostao u gradu, kupio je loptu i komadić kruha, a luka je mirna.';
    const contemporary = transformToDubrovnikDialect(modernSentence, 'contemporary');
    expect(contemporary).toContain('Luko');
    expect(contemporary).toContain('osto');
    expect(contemporary).toContain('balun');
    expect(contemporary).toContain('bokun');
    expect(contemporary).toContain('porat');

    const archaicCandidate = 'Kažem da je sav melankoličan i prikladno je čekati četiri dana.';
    const contempOut = transformToDubrovnikDialect(archaicCandidate, 'contemporary');
    expect(contempOut.toLowerCase()).not.toContain('malankonik');
    expect(contempOut.toLowerCase()).not.toContain('četire');
    expect(contempOut.toLowerCase()).not.toContain('adato');

    const classicalOut = transformToDubrovnikDialect(archaicCandidate, 'classical');
    expect(classicalOut.toLowerCase()).toContain('velim');
    expect(classicalOut.toLowerCase()).toContain('vas');
    expect(classicalOut.toLowerCase()).toContain('malankonik');
    expect(classicalOut.toLowerCase()).toContain('adato');
    expect(classicalOut.toLowerCase()).toContain('četire');
  });

  it('generates valid W3C PLS 1.0 XML and extracts phonemes from Dubrovnik dialogue', () => {
    const plsFull = generateDubrovnikPlsXml({ includeCapitalizedVariants: true });
    expect(plsFull).toContain('<?xml version="1.0" encoding="UTF-8"?>');
    expect(plsFull).toContain('alphabet="ipa" xml:lang="hr-HR"');
    expect(plsFull).toContain('<grapheme>Dubrovnik</grapheme>');
    expect(plsFull).toContain('<grapheme>dubrovnik</grapheme>');
    expect(plsFull).toContain('<phoneme>dûbroːʋniːk</phoneme>');
    expect(plsFull).toContain('<grapheme>furesti</grapheme>');
    expect(plsFull).toContain('<grapheme>Furesti</grapheme>');

    const plsMasterOnly = generateDubrovnikPlsXml({ masterPlsOnly: true });
    const lexemeCount = (plsMasterOnly.match(/<lexeme>/g) ?? []).length;
    expect(lexemeCount).toBe(245);

    const extracted = extractDubrovnikPhonemes('Svi smo mi furesti u Dubrovnik butiga.');
    expect(extracted.map((x) => x.word)).toEqual(['furesti', 'Dubrovnik', 'butiga']);
    expect(extracted[0].entry.ipa).toBe("fu'rɛʃti");
  });

  it('normalizes Slavicist pitch-accent diacritics in prepareDubrovnikTtsText while preserving Croatian č/ć/ž/š/đ', () => {
    const input = 'Grậd, Vláho, pộ, pô, gȁvrān, gȍlūb, žèna, nòga, rúka, čeljad, đardin, šesan.';
    const normalized = prepareDubrovnikTtsText(input);
    expect(normalized).toContain('Grad');
    expect(normalized).toContain('Vlaho');
    expect(normalized).toContain('po, po');
    expect(normalized).toContain('gavran');
    expect(normalized).toContain('golub');
    expect(normalized).toContain('žena');
    expect(normalized).toContain('noga');
    expect(normalized).toContain('ruka');
    expect(normalized).toContain('čeljad');
    expect(normalized).toContain('đardin');
    expect(normalized).toContain('šesan');
  });
});
