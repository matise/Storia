/**
 * Dubrovnik Dialect Phonemic Lexicon & W3C PLS 1.0 XML Generator
 *
 * Extracted and normalized from:
 * "A Phonemic Lexicon of the Dubrovnik Dialect for Advanced Speech Synthesis"
 * (docs/Dubrovnik Dialect Phonemic Dictionary Creation.pdf)
 *
 * Contains:
 * - All 245 entries from Section 2.2 / Appendix A (Master Dubrovnik Lexicon)
 * - 38 additional grounded phonological & IPA chart entries from Sections 1, 3, and Appendix B
 */

export type DubrovnikEra =
  | 'modern'
  | 'traditional_name'
  | 'drzic_16c'
  | 'historical_17c'
  | 'historical_18c'
  | 'accent_paradigm'
  | 'phonology_core';

export type DubrovnikOrigin =
  | 'slavic'
  | 'italianism'
  | 'latinism'
  | 'germanism'
  | 'proper_name';

export type DubrovnikAccentParadigm = 'a' | 'c';

export interface DubrovnikPhonemicEntry {
  grapheme: string;
  ipa: string;
  era: DubrovnikEra;
  origin: DubrovnikOrigin;
  englishGloss?: string;
  accentParadigm?: DubrovnikAccentParadigm;
  sourceNotes?: string;
  /** True for entries from Section 2.2 / Appendix A master PLS lexicon */
  inMasterPls: boolean;
}

/**
 * Complete grounded phonemic lexicon (245 master PLS entries + 38 Section 1/3/Appendix B entries = 283 total).
 * All IPA strings are Unicode NFC normalized with OCR whitespace artifacts removed.
 */
export const DUBROVNIK_PHONEMIC_LEXICON: DubrovnikPhonemicEntry[] = [
  // =========================================================================
  // SECTION 2.2 / APPENDIX A: MASTER DUBROVNIK LEXICON (245 ENTRIES)
  // =========================================================================
  { grapheme: 'abonamenat', ipa: 'abɔnaměnat', era: 'modern', origin: 'italianism', englishGloss: 'subscription', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'adato', ipa: "a'daːto", era: 'historical_17c', origin: 'italianism', englishGloss: 'appropriately', sourceNotes: 'Historical Italianism', inMasterPls: true },
  { grapheme: 'afitavati', ipa: "afita'vaːti", era: 'modern', origin: 'italianism', englishGloss: 'to rent out', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'akort', ipa: "a'kɔrt", era: 'drzic_16c', origin: 'italianism', englishGloss: 'clever', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'antik', ipa: 'ân̩tiːk', era: 'drzic_16c', origin: 'italianism', englishGloss: 'old, antique', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'Antun', ipa: 'ân̩tuːn', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'arivat', ipa: "ari'vaːt", era: 'modern', origin: 'italianism', englishGloss: 'to arrive', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'astut', ipa: 'astût', era: 'drzic_16c', origin: 'italianism', englishGloss: 'cunning', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'avar', ipa: "a'vaːr", era: 'drzic_16c', origin: 'italianism', englishGloss: 'stingy', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'baba', ipa: 'bǎːba', era: 'modern', origin: 'slavic', englishGloss: 'grandmother, old woman', inMasterPls: true },
  { grapheme: 'Baldo', ipa: 'bâl̩do', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'balančana', ipa: "balan'tʃaːna", era: 'modern', origin: 'italianism', englishGloss: 'eggplant', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'balati', ipa: "ba'laːti", era: 'modern', origin: 'italianism', englishGloss: 'to dance', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'balun', ipa: "ba'luːn", era: 'modern', origin: 'italianism', englishGloss: 'ball', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'banja', ipa: 'bâɲa', era: 'modern', origin: 'italianism', englishGloss: 'bath', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'barka', ipa: 'bârka', era: 'modern', origin: 'italianism', englishGloss: 'boat', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'Baro', ipa: 'bǎːro', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'baština', ipa: 'bâʃtina', era: 'modern', origin: 'slavic', englishGloss: 'heritage', inMasterPls: true },
  { grapheme: 'beškotin', ipa: "bɛʃkɔ'tiːn", era: 'modern', origin: 'italianism', englishGloss: 'biscotti, rusk', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'bječva', ipa: 'bjêtʃva', era: 'modern', origin: 'slavic', englishGloss: 'sock', inMasterPls: true },
  { grapheme: 'bokun', ipa: "bɔ'kuːn", era: 'modern', origin: 'italianism', englishGloss: 'piece, bit', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'bratučedam', ipa: "bratu'tʃêdam", era: 'historical_17c', origin: 'slavic', englishGloss: "dative plural of 'cousin'", sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'broka', ipa: 'brɔ̂ka', era: 'modern', origin: 'italianism', englishGloss: 'jug, pitcher', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'bumbeta', ipa: "bum'bêta", era: 'modern', origin: 'italianism', englishGloss: 'lightbulb', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'butiga', ipa: "bu'tiːga", era: 'modern', origin: 'italianism', englishGloss: 'shop', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'Cvijeto', ipa: 'tsʋjêto', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'čeljad', ipa: 'tʃêʎaːd', era: 'modern', origin: 'slavic', englishGloss: 'group of people, folk', inMasterPls: true },
  { grapheme: 'čemer', ipa: 'tʃêmer', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'četire', ipa: "tʃɛ'tiːre", era: 'historical_17c', origin: 'slavic', englishGloss: 'four', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'četr', ipa: 'tʃêtr', era: 'historical_17c', origin: 'slavic', englishGloss: 'four (before noun)', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'ci', ipa: 'tsî', era: 'historical_17c', origin: 'slavic', englishGloss: 'reduced form of kći', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'crevlje', ipa: 'tsrêʋʎe', era: 'modern', origin: 'slavic', englishGloss: 'shoes', inMasterPls: true },
  { grapheme: 'cukar', ipa: 'tsûkar', era: 'modern', origin: 'germanism', englishGloss: 'sugar', sourceNotes: 'Modern Germanism', inMasterPls: true },
  { grapheme: 'dana', ipa: 'dâːnaː', era: 'historical_17c', origin: 'slavic', englishGloss: 'genitive plural of dan', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'danaske', ipa: "da'nâske", era: 'modern', origin: 'slavic', englishGloss: 'today', inMasterPls: true },
  { grapheme: 'đardin', ipa: "dʒar'diːn", era: 'modern', origin: 'italianism', englishGloss: 'garden', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'delicijoz', ipa: 'dɛlitsijɔ̂ːz', era: 'drzic_16c', origin: 'italianism', englishGloss: 'delicious', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'depju', ipa: "'depju", era: 'historical_17c', origin: 'italianism', englishGloss: 'more than enough', sourceNotes: 'Historical Italianism', inMasterPls: true },
  { grapheme: 'desperan', ipa: "dɛspɛ'raːn", era: 'drzic_16c', origin: 'italianism', englishGloss: 'desperate', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'dezvijan', ipa: "dɛzʋi'jaːn", era: 'drzic_16c', origin: 'italianism', englishGloss: 'debauched', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'dinja', ipa: 'dîɲa', era: 'modern', origin: 'slavic', englishGloss: 'watermelon (Dubrovnik specific meaning)', inMasterPls: true },
  { grapheme: 'dispos', ipa: "'dispos", era: 'drzic_16c', origin: 'italianism', englishGloss: 'ready (final -t dropped)', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'dječaci', ipa: "dʒɛ'tʃaːtsi", era: 'modern', origin: 'slavic', englishGloss: 'boys', inMasterPls: true },
  { grapheme: 'djevojčice', ipa: "dʒɛʋɔj'tʃǐtse", era: 'modern', origin: 'slavic', englishGloss: 'girls', inMasterPls: true },
  { grapheme: 'dne', ipa: 'dnê', era: 'historical_17c', origin: 'slavic', englishGloss: 'genitive singular of dan', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'dnevi', ipa: 'dnjêʋi', era: 'historical_17c', origin: 'slavic', englishGloss: 'genitive plural of dan', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'dni', ipa: 'dnî', era: 'historical_17c', origin: 'slavic', englishGloss: 'dual form of dan', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'drito', ipa: 'drîto', era: 'modern', origin: 'italianism', englishGloss: 'straight', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'džiljoz', ipa: "dʒi'ʎɔ̂ːz", era: 'drzic_16c', origin: 'italianism', englishGloss: 'jealous', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'džintio', ipa: "dʒin'tiːo", era: 'drzic_16c', origin: 'italianism', englishGloss: 'gentle (final -l > -o)', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'Đivo', ipa: 'dʒîʋo', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'Đuro', ipa: 'dʒûro', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'ekčelent', ipa: "ɛktʃɛ'lɛnt", era: 'drzic_16c', origin: 'latinism', englishGloss: 'excellent', sourceNotes: 'Držić (16th C.) Latinism', inMasterPls: true },
  { grapheme: 'fermat', ipa: "fɛr'maːt", era: 'modern', origin: 'italianism', englishGloss: 'to stop', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'festa', ipa: 'fêʃta', era: 'modern', origin: 'italianism', englishGloss: 'festival, party', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'finuti', ipa: "fi'nuːti", era: 'modern', origin: 'italianism', englishGloss: 'to finish', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'fjoka', ipa: 'fjɔ̂ka', era: 'modern', origin: 'italianism', englishGloss: 'bow, ribbon', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'Frano', ipa: 'frǎːno', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'frapan', ipa: "fra'paːn", era: 'drzic_16c', origin: 'italianism', englishGloss: 'adorned', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'fresak', ipa: 'frɛ̂sak', era: 'drzic_16c', origin: 'italianism', englishGloss: 'fresh (with epenthetic -a-)', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'fundaća', ipa: "fun'dâtʃa", era: 'modern', origin: 'italianism', englishGloss: 'foundation', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'funjestra', ipa: "fu'ɲɛstra", era: 'modern', origin: 'italianism', englishGloss: 'window', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'furesti', ipa: "fu'rɛʃti", era: 'modern', origin: 'italianism', englishGloss: 'foreigners, tourists', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'gaće', ipa: 'gâtʃɛ', era: 'modern', origin: 'slavic', englishGloss: 'trousers (Dubrovnik specific meaning)', inMasterPls: true },
  { grapheme: 'galant', ipa: "ga'lant", era: 'drzic_16c', origin: 'italianism', englishGloss: 'gallant', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'galeb', ipa: 'gǎleːb', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'gavran', ipa: 'gâʋraːn', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'golub', ipa: 'gɔ̂luːb', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'govor', ipa: 'gɔ̂ʋoːr', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'greben', ipa: 'grêbeːn', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'grumen', ipa: 'grûmeːn', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a' (?)", inMasterPls: true },
  { grapheme: 'guštat', ipa: "guʃ'taːt", era: 'modern', origin: 'italianism', englishGloss: 'to enjoy', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'gušter', ipa: 'gûʃter', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'haljin', ipa: 'xâʎin', era: 'historical_17c', origin: 'slavic', englishGloss: 'genitive plural of haljina (zero ending)', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'huncut', ipa: 'xûn̩tsut', era: 'historical_17c', origin: 'germanism', englishGloss: 'rascal', sourceNotes: 'Historical Germanism', inMasterPls: true },
  { grapheme: 'imetim', ipa: "i'mêtîm", era: 'historical_17c', origin: 'slavic', englishGloss: 'instrumental of pamet', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'indženjoz', ipa: "indʒɛ'ɲɔ̂ːz", era: 'drzic_16c', origin: 'italianism', englishGloss: 'ingenious', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'informan', ipa: "infɔr'maːn", era: 'drzic_16c', origin: 'italianism', englishGloss: 'informed', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'inspiritan', ipa: "inspiri'taːn", era: 'drzic_16c', origin: 'italianism', englishGloss: 'possessed', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'iskat', ipa: 'îskat', era: 'modern', origin: 'slavic', englishGloss: 'to seek, to look for', inMasterPls: true },
  { grapheme: 'jablan', ipa: 'jâblaːn', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'jasen', ipa: 'jâseːn', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'jastreb', ipa: 'jâstreːb', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'javor', ipa: 'jâʋɔr', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'Jele', ipa: 'jêːle', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional female name', inMasterPls: true },
  { grapheme: 'jom', ipa: 'jɔ̂m', era: 'historical_17c', origin: 'slavic', englishGloss: "dative of ona ('her')", sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'Jozo', ipa: 'jɔ̂zo', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'kadin', ipa: "ka'diːn", era: 'modern', origin: 'italianism', englishGloss: 'basin', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'kajiš', ipa: "'kajiʃ", era: 'modern', origin: 'slavic', englishGloss: 'belt', inMasterPls: true },
  { grapheme: 'kalature', ipa: "kala'tuːre", era: 'historical_17c', origin: 'italianism', englishGloss: 'dark circles under eyes', sourceNotes: 'Historical', inMasterPls: true },
  { grapheme: 'kamara', ipa: "'kamara", era: 'modern', origin: 'italianism', englishGloss: 'room', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'kamen', ipa: 'kâmen', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'kantati', ipa: "kan'taːti", era: 'modern', origin: 'italianism', englishGloss: 'to sing', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'kantun', ipa: "kan'tuːn", era: 'modern', origin: 'italianism', englishGloss: 'corner', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'kapula', ipa: "'kapula", era: 'modern', origin: 'italianism', englishGloss: 'onion', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'karijola', ipa: "kari'jɔːla", era: 'modern', origin: 'italianism', englishGloss: 'wheelbarrow', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'Kate', ipa: 'kâːte', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional female name', inMasterPls: true },
  { grapheme: 'kcer', ipa: 'ktsêr', era: 'historical_17c', origin: 'slavic', englishGloss: 'accusative of kći', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'kceri', ipa: 'ktsêri', era: 'historical_17c', origin: 'slavic', englishGloss: 'dative of kći', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'kći', ipa: 'ktɕî', era: 'historical_17c', origin: 'slavic', englishGloss: 'daughter', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'kmetima', ipa: 'kmêtima', era: 'historical_17c', origin: 'slavic', englishGloss: 'dative plural of kmet (short plural)', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'kokot', ipa: 'kɔ̂kɔt', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'kolana', ipa: "kɔ'laːna", era: 'modern', origin: 'italianism', englishGloss: 'necklace', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'koltrina', ipa: "kɔl'triːna", era: 'modern', origin: 'italianism', englishGloss: 'curtain', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'kolut', ipa: 'kɔ̂luːt', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'komad', ipa: 'kɔ̂maːd', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'komin', ipa: "kɔ'miːn", era: 'modern', origin: 'italianism', englishGloss: 'fireplace, hearth', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'komod', ipa: "kɔ'mɔːd", era: 'drzic_16c', origin: 'italianism', englishGloss: 'comfortable', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'kondicijonima', ipa: "kɔnditsijɔ'niːma", era: 'historical_18c', origin: 'italianism', englishGloss: 'dative plural of kondicija (new ending)', sourceNotes: 'Historical (18th C.)', inMasterPls: true },
  { grapheme: 'kontent', ipa: "kɔn'tɛnt", era: 'drzic_16c', origin: 'italianism', englishGloss: 'content, satisfied', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'korak', ipa: 'kɔ̂raːk', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'korijen', ipa: 'kɔ̌rjeːn', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'kostur', ipa: 'kɔ̂stuːr', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'kreditima', ipa: "krɛ'diːtima", era: 'historical_18c', origin: 'italianism', englishGloss: 'dative plural of kredit (new ending)', sourceNotes: 'Historical (18th C.)', inMasterPls: true },
  { grapheme: 'kremen', ipa: 'krɛ̌meːn', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'krudeo', ipa: "kru'dɛːo", era: 'drzic_16c', origin: 'italianism', englishGloss: 'cruel (final -l > -o)', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'kučak', ipa: "'kutʃak", era: 'modern', origin: 'italianism', englishGloss: 'dog', inMasterPls: true },
  { grapheme: 'kušin', ipa: "ku'ʃiːn", era: 'modern', origin: 'italianism', englishGloss: 'pillow', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'labud', ipa: 'lǎbuːd', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'lapis', ipa: "'lapis", era: 'modern', origin: 'italianism', englishGloss: 'pencil', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'leptir', ipa: "'lɛptiːr", era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'liber', ipa: "'liːber", era: 'drzic_16c', origin: 'italianism', englishGloss: 'free', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'liberal', ipa: "libɛ'raːl", era: 'drzic_16c', origin: 'italianism', englishGloss: 'generous', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'lincuo', ipa: "lin'tsuɔ", era: 'modern', origin: 'italianism', englishGloss: 'bedsheet', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'Luce', ipa: 'lûːtse', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional female name', inMasterPls: true },
  { grapheme: 'Luko', ipa: 'lûko', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'Lukša', ipa: 'lûkʃa', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'lupež', ipa: "'lupeʒ", era: 'modern', origin: 'slavic', englishGloss: 'thief', inMasterPls: true },
  { grapheme: 'madež', ipa: 'mǎdeːʒ', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'malankonik', ipa: "malan'kɔnik", era: 'drzic_16c', origin: 'italianism', englishGloss: 'melancholic', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'manjgura', ipa: "maɲ'dʒuːra", era: 'historical_17c', origin: 'slavic', englishGloss: 'young girl', sourceNotes: 'Historical', inMasterPls: true },
  { grapheme: 'Mare', ipa: 'mǎːre', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional female name', inMasterPls: true },
  { grapheme: 'Maro', ipa: 'mǎːro', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'Mato', ipa: 'mǎːto', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'Miho', ipa: 'mîxo', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'mizer', ipa: "'mizer", era: 'drzic_16c', origin: 'italianism', englishGloss: 'miserable, wretched', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'mjehur', ipa: 'mjêxuːr', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'mjesec', ipa: 'mjêseːts', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'movit', ipa: "mɔ'ʋîːt", era: 'modern', origin: 'italianism', englishGloss: 'to move', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'mramor', ipa: 'mrâːmɔr', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'mučat', ipa: "mu'tʃaːt", era: 'modern', origin: 'slavic', englishGloss: 'to be silent', inMasterPls: true },
  { grapheme: 'načimat', ipa: "na'tʃiːmat", era: 'modern', origin: 'italianism', englishGloss: 'to start, to begin', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'namuran', ipa: "namu'raːn", era: 'drzic_16c', origin: 'italianism', englishGloss: 'in love', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'napica', ipa: "na'pǐtsa", era: 'modern', origin: 'slavic', englishGloss: 'drink', inMasterPls: true },
  { grapheme: 'našjenac', ipa: "naʃ'jêːnats", era: 'modern', origin: 'slavic', englishGloss: 'compatriot', inMasterPls: true },
  { grapheme: 'nepućam', ipa: "nɛ'putʃam", era: 'historical_17c', origin: 'italianism', englishGloss: "dative plural of nepuća ('niece')", sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'Nike', ipa: 'nîːke', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional female name', inMasterPls: true },
  { grapheme: 'Niko', ipa: 'nîko', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'Nikša', ipa: 'nîkʃa', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'obad', ipa: 'ɔ̂baːd', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'običaj', ipa: "ɔ'bǐtʃaːj", era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'oblak', ipa: 'ɔ̂blaːk', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'oblik', ipa: 'ɔ̂bliːk', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'obruč', ipa: 'ɔ̂brutʃ', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'obzir', ipa: 'ɔ̂bziːr', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', sourceNotes: "Accent Paradigm 'c'", inMasterPls: true },
  { grapheme: 'očuh', ipa: 'ɔ̂tʃuːx', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'ombrela', ipa: "ɔm'brɛla", era: 'modern', origin: 'italianism', englishGloss: 'umbrella', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'osto', ipa: 'ɔ̂sto', era: 'modern', origin: 'slavic', englishGloss: "past participle of ostati ('to stay/remain')", inMasterPls: true },
  { grapheme: 'ovi', ipa: 'ɔ̂ʋi', era: 'historical_17c', origin: 'slavic', englishGloss: "demonstrative pronoun 'this'", sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'ožica', ipa: "ɔ'ʒǐtsa", era: 'modern', origin: 'slavic', englishGloss: 'spoon', inMasterPls: true },
  { grapheme: 'pacijent', ipa: 'patsijɛnt', era: 'drzic_16c', origin: 'italianism', englishGloss: 'patient', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'paletun', ipa: "palɛ'tuːn", era: 'modern', origin: 'italianism', englishGloss: 'overcoat', inMasterPls: true },
  { grapheme: 'pantagana', ipa: "panta'gaːna", era: 'modern', origin: 'italianism', englishGloss: 'rat', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'pantaruo', ipa: "panta'ruɔ", era: 'modern', origin: 'italianism', englishGloss: 'fork', inMasterPls: true },
  { grapheme: 'pasat', ipa: "pa'saːt", era: 'modern', origin: 'italianism', englishGloss: 'to pass', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'patata', ipa: "pa'taːta", era: 'modern', origin: 'italianism', englishGloss: 'potato', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'pauk', ipa: 'pǎuːk', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'paun', ipa: 'pǎuːn', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'Pave', ipa: 'pǎːʋe', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional female name', inMasterPls: true },
  { grapheme: 'perpera', ipa: "'pɛrpera", era: 'historical_17c', origin: 'italianism', englishGloss: 'currency unit', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'petinatura', ipa: "pɛtina'tuːra", era: 'historical_17c', origin: 'italianism', englishGloss: 'hairstyle', sourceNotes: 'Historical Italianism', inMasterPls: true },
  { grapheme: 'pilo', ipa: 'pîlo', era: 'modern', origin: 'slavic', englishGloss: 'sink, washbasin', inMasterPls: true },
  { grapheme: 'pipun', ipa: "pi'puːn", era: 'modern', origin: 'slavic', englishGloss: 'melon (Dubrovnik specific meaning)', inMasterPls: true },
  { grapheme: 'pitura', ipa: "pi'tuːra", era: 'modern', origin: 'italianism', englishGloss: 'paint', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'pjat', ipa: 'pjât', era: 'modern', origin: 'italianism', englishGloss: 'plate', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'pjaževol', ipa: "pja'ʒɛʋɔl", era: 'drzic_16c', origin: 'italianism', englishGloss: 'pleasant', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'pjantan', ipa: "pjan'taːn", era: 'drzic_16c', origin: 'italianism', englishGloss: 'abandoned', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'placa', ipa: "'platsa", era: 'modern', origin: 'italianism', englishGloss: 'market square', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'plamen', ipa: 'plǎmeːn', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', sourceNotes: "Accent Paradigm 'a'", inMasterPls: true },
  { grapheme: 'pomadora', ipa: "pɔma'dɔːra", era: 'modern', origin: 'italianism', englishGloss: 'tomato', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'porat', ipa: 'pɔ̂rat', era: 'modern', origin: 'italianism', englishGloss: 'port, harbor', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'postelja', ipa: "pɔ'stɛʎa", era: 'modern', origin: 'slavic', englishGloss: 'bed', inMasterPls: true },
  { grapheme: 'pratik', ipa: "'pratik", era: 'drzic_16c', origin: 'italianism', englishGloss: 'experienced', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'profuman', ipa: "prɔfu'maːn", era: 'drzic_16c', origin: 'italianism', englishGloss: 'perfumed', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'promaja', ipa: "prɔ'maːja", era: 'modern', origin: 'slavic', englishGloss: 'draft (of air)', inMasterPls: true },
  { grapheme: 'prontat', ipa: "prɔn'taːt", era: 'historical_17c', origin: 'italianism', englishGloss: 'to prepare', sourceNotes: 'Historical Italianism', inMasterPls: true },
  { grapheme: 'prosuja', ipa: "prɔ'suja", era: 'modern', origin: 'slavic', englishGloss: 'frying pan', inMasterPls: true },
  { grapheme: 'pržina', ipa: "'pr̩ʒina", era: 'modern', origin: 'slavic', englishGloss: 'sand', inMasterPls: true },
  { grapheme: 'regal', ipa: "'rɛgal", era: 'modern', origin: 'italianism', englishGloss: 'gift', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'regalati', ipa: "rɛga'laːti", era: 'modern', origin: 'italianism', englishGloss: 'to give a gift', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'rukome', ipa: "'ruːkome", era: 'historical_17c', origin: 'slavic', englishGloss: 'instrumental of ruka', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'ruinan', ipa: "rui'naːn", era: 'drzic_16c', origin: 'latinism', englishGloss: 'ruined', sourceNotes: 'Držić (16th C.) Latinism', inMasterPls: true },
  { grapheme: 'Sabo', ipa: 'sǎːbo', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'saket', ipa: "sa'kɛt", era: 'modern', origin: 'italianism', englishGloss: 'bag', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'saloča', ipa: "sa'lɔtʃa", era: 'modern', origin: 'italianism', englishGloss: 'living room', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'sekret', ipa: "sɛ'krɛːt", era: 'drzic_16c', origin: 'italianism', englishGloss: 'secret', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'selen', ipa: 'sɛ̂lɛn', era: 'modern', origin: 'slavic', englishGloss: 'celery', inMasterPls: true },
  { grapheme: 'senjat', ipa: "sɛ'ɲaːt", era: 'modern', origin: 'italianism', englishGloss: 'to dream', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'sikur', ipa: "si'kuːr", era: 'drzic_16c', origin: 'italianism', englishGloss: 'sure, secure', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'sinom', ipa: 'sînom', era: 'historical_17c', origin: 'slavic', englishGloss: 'dative plural of sin (short plural)', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'skalin', ipa: "ska'liːn", era: 'modern', origin: 'italianism', englishGloss: 'stair, step', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'skitat', ipa: "ski'taːt", era: 'modern', origin: 'slavic', englishGloss: 'to wander', inMasterPls: true },
  { grapheme: 'soldi', ipa: 'sɔ̂ldi', era: 'modern', origin: 'italianism', englishGloss: 'money', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'spačan', ipa: "'spatʃan", era: 'drzic_16c', origin: 'italianism', englishGloss: 'ruined, done for', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'spjađa', ipa: "'spjaːdʒa", era: 'modern', origin: 'italianism', englishGloss: 'beach', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'Stijepo', ipa: 'stjêːpo', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'stomakao', ipa: "stɔma'kaːo", era: 'drzic_16c', origin: 'italianism', englishGloss: 'weak of stomach', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'sumporin', ipa: "sumpɔ'riːn", era: 'modern', origin: 'slavic', englishGloss: 'matchstick', inMasterPls: true },
  { grapheme: 'šesan', ipa: 'ʃêːsan', era: 'modern', origin: 'slavic', englishGloss: 'nice, neat', inMasterPls: true },
  { grapheme: 'škapin', ipa: "ʃka'piːn", era: 'modern', origin: 'italianism', englishGloss: 'sock', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'škerac', ipa: 'ʃkêrats', era: 'historical_17c', origin: 'italianism', englishGloss: 'sudden movement', sourceNotes: 'Historical', inMasterPls: true },
  { grapheme: 'škovacijera', ipa: "ʃkɔʋatsi'jɛːra", era: 'modern', origin: 'italianism', englishGloss: 'dustbin', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'šotokuco', ipa: "ʃɔtɔ'kuːtso", era: 'historical_17c', origin: 'italianism', englishGloss: 'underhandedly', sourceNotes: 'Historical', inMasterPls: true },
  { grapheme: 'špigeta', ipa: "ʃpi'gɛta", era: 'modern', origin: 'italianism', englishGloss: 'string, shoelace', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'štica', ipa: "'ʃtǐtsa", era: 'modern', origin: 'slavic', englishGloss: 'plank, board', inMasterPls: true },
  { grapheme: 'štikadenat', ipa: "ʃtika'dɛnat", era: 'modern', origin: 'italianism', englishGloss: 'toothpick', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'šugaman', ipa: "ʃuga'maːn", era: 'modern', origin: 'italianism', englishGloss: 'towel', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'takujin', ipa: "taku'jiːn", era: 'modern', origin: 'italianism', englishGloss: 'wallet', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'tapit', ipa: "'tapit", era: 'modern', origin: 'italianism', englishGloss: 'carpet', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'teća', ipa: 'têtʃa', era: 'modern', origin: 'italianism', englishGloss: 'pot', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'tega', ipa: 'têga', era: 'historical_17c', origin: 'slavic', englishGloss: "genitive of taj ('that')", sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'tegliti', ipa: "'tegliti", era: 'modern', origin: 'slavic', englishGloss: 'to pull, to tow', inMasterPls: true },
  { grapheme: 'Tere', ipa: 'têːre', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional female name', inMasterPls: true },
  { grapheme: 'tinel', ipa: "ti'nɛl", era: 'modern', origin: 'italianism', englishGloss: 'living room', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'tiraka', ipa: "ti'raka", era: 'modern', origin: 'italianism', englishGloss: 'strap, suspender', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'tratat', ipa: "tra'taːt", era: 'modern', origin: 'italianism', englishGloss: 'to treat', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'trpeza', ipa: "'tr̩peza", era: 'modern', origin: 'slavic', englishGloss: 'dining table', inMasterPls: true },
  { grapheme: 'trpezarija', ipa: "tr̩pɛ'zaːrija", era: 'modern', origin: 'slavic', englishGloss: 'dining room', inMasterPls: true },
  { grapheme: 'Tudešak', ipa: "tu'dɛʃak", era: 'drzic_16c', origin: 'germanism', englishGloss: 'German (noun)', sourceNotes: 'Držić (16th C.) Germanism', inMasterPls: true },
  { grapheme: 'tudeški', ipa: "tu'dɛʃki", era: 'drzic_16c', origin: 'germanism', englishGloss: 'German (adjective)', sourceNotes: 'Držić (16th C.) Germanism', inMasterPls: true },
  { grapheme: 'utija', ipa: "u'tiːja", era: 'modern', origin: 'slavic', englishGloss: 'bottle', inMasterPls: true },
  { grapheme: 'valent', ipa: "ʋa'lɛnt", era: 'drzic_16c', origin: 'italianism', englishGloss: 'worthy, capable', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'vapor', ipa: "'ʋapɔr", era: 'modern', origin: 'italianism', englishGloss: 'ship, steamer', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'vas', ipa: 'ʋâs', era: 'historical_17c', origin: 'slavic', englishGloss: 'all (form of sav)', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'vele', ipa: 'ʋêle', era: 'historical_17c', origin: 'slavic', englishGloss: 'very, much', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'velim', ipa: 'ʋêliːm', era: 'historical_17c', origin: 'slavic', englishGloss: "1st person sg. of veljeti ('to say')", sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'velju', ipa: 'ʋêʎu', era: 'historical_17c', origin: 'slavic', englishGloss: 'archaic 1st person sg. of veljeti', sourceNotes: 'Historical (17th C.)', inMasterPls: true },
  { grapheme: 'vestit', ipa: "ʋɛʃ'tiːt", era: 'modern', origin: 'italianism', englishGloss: 'dress, suit', sourceNotes: 'Modern Italianism', inMasterPls: true },
  { grapheme: 'Vice', ipa: 'ʋîtse', era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'virtuoz', ipa: "ʋirtu'ɔ̂ːz", era: 'drzic_16c', origin: 'italianism', englishGloss: 'virtuous', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'vitelji', ipa: "ʋi'tɛʎi", era: 'drzic_16c', origin: 'italianism', englishGloss: 'veal (adjective)', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'Vlaho', ipa: "'vlɑːxo", era: 'traditional_name', origin: 'proper_name', englishGloss: 'Traditional male name', inMasterPls: true },
  { grapheme: 'zamađijan', ipa: "zama'dʒijaːn", era: 'drzic_16c', origin: 'slavic', englishGloss: 'bewitched', sourceNotes: 'Držić (16th C.)', inMasterPls: true },
  { grapheme: 'zdenjoz', ipa: "zdɛ'ɲɔ̂ːz", era: 'drzic_16c', origin: 'italianism', englishGloss: 'haughty, scornful', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },
  { grapheme: 'zvišeran', ipa: "zʋi'ʃɛran", era: 'drzic_16c', origin: 'italianism', englishGloss: 'devoted', sourceNotes: 'Držić (16th C.) Italianism', inMasterPls: true },

  // =========================================================================
  // SECTIONS 1, 3 & APPENDIX B: CORE PHONOLOGY & IPA CHART CORPUS (38 ENTRIES)
  // =========================================================================
  { grapheme: 'Dubrovnik', ipa: 'dûbroːʋniːk', era: 'phonology_core', origin: 'proper_name', englishGloss: 'Dubrovnik (city)', sourceNotes: 'Section 3.2.2 & Appendix B', inMasterPls: false },
  { grapheme: 'grad', ipa: 'grɑ̂ːd', era: 'phonology_core', origin: 'slavic', englishGloss: 'city (retracted long /aː/)', sourceNotes: 'Section 1.1.2 & Appendix B', inMasterPls: false },
  { grapheme: 'gradom', ipa: "'graːdɔm", era: 'phonology_core', origin: 'slavic', englishGloss: 'instrumental singular of grad', sourceNotes: 'Section 3.2.1', inMasterPls: false },
  { grapheme: 'stol', ipa: 'stôː', era: 'phonology_core', origin: 'slavic', englishGloss: 'table (closed long /oː/)', sourceNotes: 'Section 1.1.2 & Appendix B', inMasterPls: false },
  { grapheme: 'pộ', ipa: 'poː', era: 'phonology_core', origin: 'slavic', englishGloss: 'half (closed long /oː/ minimal pair)', sourceNotes: 'Section 1.1.2 Ligorio split', inMasterPls: false },
  { grapheme: 'pô', ipa: 'pɔː', era: 'phonology_core', origin: 'slavic', englishGloss: 'he/it fell (half-open long /ɔː/ minimal pair)', sourceNotes: 'Section 1.1.2 Ligorio split', inMasterPls: false },
  { grapheme: 'mlijeko', ipa: 'mljeːko', era: 'phonology_core', origin: 'slavic', englishGloss: 'milk (Ijekavian jat diphthong)', sourceNotes: 'Section 1.1.3 & Appendix B', inMasterPls: false },
  { grapheme: 'grijeh', ipa: 'grieh', era: 'phonology_core', origin: 'slavic', englishGloss: 'sin (Ijekavian jat diphthong)', sourceNotes: 'Section 1.1.3', inMasterPls: false },
  { grapheme: 'prst', ipa: 'pr̩̂st', era: 'phonology_core', origin: 'slavic', englishGloss: 'finger (vocalic syllabic /r̩/)', sourceNotes: 'Section 1.2.2 & Appendix B', inMasterPls: false },
  { grapheme: 'žena', ipa: 'ʒêna', era: 'phonology_core', origin: 'slavic', englishGloss: 'woman (short-falling accent)', sourceNotes: 'Section 1.3.1 & Appendix B', inMasterPls: false },
  { grapheme: 'noga', ipa: 'nɔ̌ga', era: 'phonology_core', origin: 'slavic', englishGloss: 'leg (short-rising accent)', sourceNotes: 'Section 1.3.1 & Appendix B', inMasterPls: false },
  { grapheme: 'ruka', ipa: 'rûːka', era: 'phonology_core', origin: 'slavic', englishGloss: 'hand, arm (long-rising / falling)', sourceNotes: 'Section 1.3.1 & Appendix B', inMasterPls: false },
  { grapheme: 'gavrana', ipa: 'gâʋraːnaː', era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'a', englishGloss: 'genitive plural of gavran (fixed stem accent)', sourceNotes: 'Section 1.3.2 Paradigm a', inMasterPls: false },
  { grapheme: 'goluba', ipa: "go'luːbaː", era: 'accent_paradigm', origin: 'slavic', accentParadigm: 'c', englishGloss: 'genitive plural of golub (mobile ending accent)', sourceNotes: 'Section 1.3.2 Paradigm c', inMasterPls: false },
  { grapheme: 'dan', ipa: 'dân', era: 'phonology_core', origin: 'slavic', englishGloss: 'day', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'meso', ipa: 'mêːso', era: 'phonology_core', origin: 'slavic', englishGloss: 'meat', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'dim', ipa: 'dîm', era: 'phonology_core', origin: 'slavic', englishGloss: 'smoke', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'pao', ipa: 'pɔ̂ː', era: 'phonology_core', origin: 'slavic', englishGloss: 'fell (half-open /ɔː/ contraction)', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'put', ipa: 'pûːt', era: 'phonology_core', origin: 'slavic', englishGloss: 'road, way', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'bog', ipa: 'bɔ̂ːg', era: 'phonology_core', origin: 'slavic', englishGloss: 'god', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'tri', ipa: 'trî', era: 'phonology_core', origin: 'slavic', englishGloss: 'three', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'car', ipa: 'tsâr', era: 'phonology_core', origin: 'slavic', englishGloss: 'emperor', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'čaša', ipa: 'tʃâʃa', era: 'phonology_core', origin: 'slavic', englishGloss: 'glass, cup', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'noć', ipa: 'nɔ̂ːtɕ', era: 'phonology_core', origin: 'slavic', englishGloss: 'night', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'džep', ipa: 'dʒêp', era: 'phonology_core', origin: 'slavic', englishGloss: 'pocket', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'đak', ipa: 'dʑâːk', era: 'phonology_core', origin: 'slavic', englishGloss: 'pupil, student', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'fala', ipa: 'fǎːla', era: 'phonology_core', origin: 'slavic', englishGloss: 'thanks (hv > f)', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'sol', ipa: 'sôː', era: 'phonology_core', origin: 'slavic', englishGloss: 'salt (closed long /oː/)', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'zima', ipa: 'zîːma', era: 'phonology_core', origin: 'slavic', englishGloss: 'winter', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'šuma', ipa: 'ʃûma', era: 'phonology_core', origin: 'slavic', englishGloss: 'forest', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'kruh', ipa: 'krûx', era: 'phonology_core', origin: 'slavic', englishGloss: 'bread', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'more', ipa: 'mɔ̂ːre', era: 'phonology_core', origin: 'slavic', englishGloss: 'sea', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'nos', ipa: 'nôːs', era: 'phonology_core', origin: 'slavic', englishGloss: 'nose', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'njega', ipa: 'ɲěːga', era: 'phonology_core', origin: 'slavic', englishGloss: 'him (gen./acc.)', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'lako', ipa: 'lǎːko', era: 'phonology_core', origin: 'slavic', englishGloss: 'easily', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'ljubav', ipa: 'ʎûbaʋ', era: 'phonology_core', origin: 'slavic', englishGloss: 'love', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'jutro', ipa: 'jûtro', era: 'phonology_core', origin: 'slavic', englishGloss: 'morning', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
  { grapheme: 'voda', ipa: 'ʋɔ̌da', era: 'phonology_core', origin: 'slavic', englishGloss: 'water', sourceNotes: 'Appendix B IPA Chart', inMasterPls: false },
];

/**
 * Exact grapheme -> phonemic entry map (preserves case and diacritics like pộ vs pô).
 */
export const DUBROVNIK_EXACT_IPA_MAP: Map<string, DubrovnikPhonemicEntry> = new Map(
  DUBROVNIK_PHONEMIC_LEXICON.map((entry) => [entry.grapheme.normalize('NFC'), entry])
);

/**
 * Lowercase grapheme -> phonemic entry map for case-insensitive lookups.
 */
export const DUBROVNIK_IPA_MAP: Map<string, DubrovnikPhonemicEntry> = new Map(
  DUBROVNIK_PHONEMIC_LEXICON.map((entry) => [entry.grapheme.normalize('NFC').toLowerCase(), entry])
);

/**
 * Looks up a Dubrovnik phonemic entry by exact grapheme first, then lowercase fallback.
 */
export function lookupDubrovnikPhoneme(word: string): DubrovnikPhonemicEntry | undefined {
  if (!word) return undefined;
  const normalized = word.normalize('NFC').trim();
  return (
    DUBROVNIK_EXACT_IPA_MAP.get(normalized) ??
    DUBROVNIK_IPA_MAP.get(normalized.toLowerCase())
  );
}

/**
 * Extracts all phonemic lexicon matches found in a Dubrovnik text string, in order of appearance.
 */
export function extractDubrovnikPhonemes(
  text: string
): Array<{ word: string; entry: DubrovnikPhonemicEntry }> {
  if (!text) return [];
  const results: Array<{ word: string; entry: DubrovnikPhonemicEntry }> = [];
  const tokens = text.normalize('NFC').match(/\p{L}+/gu) ?? [];
  for (const token of tokens) {
    const entry = lookupDubrovnikPhoneme(token);
    if (entry) {
      results.push({ word: token, entry });
    }
  }
  return results;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface GeneratePlsXmlOptions {
  /** Filter to specific diachronic/stylistic eras. Defaults to all entries. */
  eras?: DubrovnikEra[];
  /** Include only the 245 Section 2.2 / Appendix A entries when true. Defaults to false (all 283 entries). */
  masterPlsOnly?: boolean;
  /**
   * When true, adds opposite-case variants (Capitalized for lowercase words, lowercase for proper nouns)
   * per Section 3.2.2 of the PDF documentation for case-sensitive PLS engines like ElevenLabs.
   */
  includeCapitalizedVariants?: boolean;
}

/**
 * Generates a W3C Pronunciation Lexicon Specification (PLS 1.0) XML document
 * with IPA transcriptions (alphabet="ipa" xml:lang="hr-HR").
 */
export function generateDubrovnikPlsXml(options: GeneratePlsXmlOptions = {}): string {
  const {
    eras,
    masterPlsOnly = false,
    includeCapitalizedVariants = false,
  } = options;

  const filtered = DUBROVNIK_PHONEMIC_LEXICON.filter((entry) => {
    if (masterPlsOnly && !entry.inMasterPls) return false;
    if (eras && eras.length > 0 && !eras.includes(entry.era)) return false;
    return true;
  });

  const seenGraphemes = new Set<string>();
  const lexemeBlocks: string[] = [];

  const pushLexeme = (grapheme: string, ipa: string) => {
    if (seenGraphemes.has(grapheme)) return;
    seenGraphemes.add(grapheme);
    lexemeBlocks.push(
      `  <lexeme>\n    <grapheme>${escapeXml(grapheme)}</grapheme>\n    <phoneme>${escapeXml(ipa)}</phoneme>\n  </lexeme>`
    );
  };

  for (const entry of filtered) {
    const g = entry.grapheme.normalize('NFC');
    const ipa = entry.ipa.normalize('NFC');
    pushLexeme(g, ipa);

    if (includeCapitalizedVariants && g.length > 0) {
      const first = g[0];
      const isUpper = first === first.toUpperCase() && first !== first.toLowerCase();
      if (isUpper) {
        pushLexeme(g.toLowerCase(), ipa);
      } else {
        pushLexeme(first.toUpperCase() + g.slice(1), ipa);
      }
    }
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<lexicon version="1.0"',
    '  xmlns="http://www.w3.org/2005/01/pronunciation-lexicon"',
    '  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
    '  xsi:schemaLocation="http://www.w3.org/2005/01/pronunciation-lexicon http://www.w3.org/TR/2007/CR-pronunciation-lexicon-20071212/pls.xsd"',
    '  alphabet="ipa" xml:lang="hr-HR">',
    ...lexemeBlocks,
    '</lexicon>',
  ].join('\n');
}
