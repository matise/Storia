/**
 * Authentic Dubrovnik Vernacular Dictionary (Raguzejski idiom / Dubrovačka gradska štokavština)
 *
 * Sources and Documentation:
 * - Bojanić & Trivunac (2002) / Tolja (2020): "Rječnik dubrovačkoga govora"
 * - Ligorio & Kapović (2011): "O naglasku dvosložnih o-osnova s kratkosilaznim naglaskom u Dubrovniku"
 * - Ljubičić & Kovačić (2019): "Prilagodba talijanskih pridjeva u dubrovačkom govoru Marina Držića"
 * - Brajčić (2022): "Poznavanje leksika dubrovačkoga govora kod učenika osnovne škole"
 * - Ligorio (2009, 2010): "Fonemika dubrovačkoga govora" & "Izgovor glasa o"
 * - Historical Ragusan drama corpus (Marin Držić, Ivan Gundulić, Junije Palmotić, Džore Držić)
 */

import type { DubrovnikRegister } from '../../types/storia';
import {
  DubrovnikAccentParadigm,
  DubrovnikEra,
  DubrovnikOrigin,
  lookupDubrovnikPhoneme,
} from './dubrovnikPhonemicLexicon';

export interface DubrovnikLexicalEntry {
  standard: string;
  dubrovnik: string;
  category:
  | 'household_food'
  | 'clothing_personal'
  | 'society_people'
  | 'verbs_expressions'
  | 'adjectives'
  | 'nature_topography'
  | 'names_proper'
  | 'historical_archaic';
  notes?: string;
  ipa?: string;
  era?: DubrovnikEra;
  origin?: DubrovnikOrigin;
  accentParadigm?: DubrovnikAccentParadigm;
  englishGloss?: string;
  registerScope?: DubrovnikRegister[];
  caseSensitive?: boolean;
}

/**
 * Raw master bidirectional lexical database before automatic IPA/metadata hydration.
 */
const RAW_DUBROVNIK_DICTIONARY: DubrovnikLexicalEntry[] = [
  // =========================================================================
  // 1. HOUSEHOLD, FOOD, UTENSILS & DAILY OBJECTS
  // =========================================================================
  { standard: 'vilica', dubrovnik: 'pantaruo', category: 'household_food', notes: 'tal. pantarola; u govoru i pantarul' },
  { standard: 'vilicu', dubrovnik: 'pantaruo', category: 'household_food' },
  { standard: 'vilice', dubrovnik: 'pantaruoli', category: 'household_food' },
  { standard: 'žlica', dubrovnik: 'ožica', category: 'household_food', notes: 'arhaični slavenski deminutiv' },
  { standard: 'žlice', dubrovnik: 'ožice', category: 'household_food' },
  { standard: 'žlicu', dubrovnik: 'ožicu', category: 'household_food' },
  { standard: 'tanjur', dubrovnik: 'pjat', category: 'household_food', notes: 'tal. piatto' },
  { standard: 'tanjura', dubrovnik: 'pjata', category: 'household_food' },
  { standard: 'tanjuri', dubrovnik: 'pjati', category: 'household_food' },
  { standard: 'lonac', dubrovnik: 'teća', category: 'household_food', notes: 'plitka posuda za kuhanje; tal. teggia' },
  { standard: 'lonca', dubrovnik: 'teće', category: 'household_food' },
  { standard: 'tava', dubrovnik: 'prosuja', category: 'household_food', notes: 'tavica za priganje' },
  { standard: 'tavu', dubrovnik: 'prosuju', category: 'household_food' },
  { standard: 'vrč', dubrovnik: 'broka', category: 'household_food', notes: 'vrč za vodu ili vino; tal. brocca' },
  { standard: 'vrča', dubrovnik: 'broke', category: 'household_food' },
  { standard: 'vrčem', dubrovnik: 'brokom', category: 'household_food' },
  { standard: 'čaša', dubrovnik: 'žmuo', category: 'household_food', notes: 'također žmul; tal. smussato' },
  { standard: 'čašu', dubrovnik: 'žmuo', category: 'household_food' },
  { standard: 'čaše', dubrovnik: 'žmuli', category: 'household_food' },
  { standard: 'šalica', dubrovnik: 'kikara', category: 'household_food', notes: 'tal. chicchera' },
  { standard: 'šalice', dubrovnik: 'kikare', category: 'household_food' },
  { standard: 'šalicu', dubrovnik: 'kikaru', category: 'household_food' },
  { standard: 'boca', dubrovnik: 'utija', category: 'household_food', notes: 'staklena boca' },
  { standard: 'boce', dubrovnik: 'utije', category: 'household_food' },
  { standard: 'bocu', dubrovnik: 'utiju', category: 'household_food' },
  { standard: 'boca za vino', dubrovnik: 'boča', category: 'household_food', notes: 'tal. boccia' },
  { standard: 'staklenka', dubrovnik: 'bujola', category: 'household_food' },
  { standard: 'lavor', dubrovnik: 'kadin', category: 'household_food', notes: 'umivaonik / posuda za pranje; tal. catino' },
  { standard: 'lavora', dubrovnik: 'kadina', category: 'household_food' },
  { standard: 'umivaonik', dubrovnik: 'pilo', category: 'household_food', notes: 'kameni sudoper ili kupaonički umivaonik' },
  { standard: 'sudoper', dubrovnik: 'pilo', category: 'household_food' },
  { standard: 'sudopera', dubrovnik: 'pila', category: 'household_food' },
  { standard: 'ručnik', dubrovnik: 'šugaman', category: 'household_food', notes: 'tal. asciugamano' },
  { standard: 'ručnika', dubrovnik: 'šugamana', category: 'household_food' },
  { standard: 'ručnici', dubrovnik: 'šugamani', category: 'household_food' },
  { standard: 'ručnikom', dubrovnik: 'šugamanom', category: 'household_food' },
  { standard: 'jastuk', dubrovnik: 'kušin', category: 'household_food', notes: 'tal. cuscino' },
  { standard: 'jastuka', dubrovnik: 'kušina', category: 'household_food' },
  { standard: 'jastuci', dubrovnik: 'kušini', category: 'household_food' },
  { standard: 'plahta', dubrovnik: 'lincuo', category: 'household_food', notes: 'tal. lenzuolo' },
  { standard: 'plahte', dubrovnik: 'lincuola', category: 'household_food' },
  { standard: 'postelja', dubrovnik: 'postelja', category: 'household_food', notes: 'krevet; mlet. posteła' },
  { standard: 'krevet', dubrovnik: 'postelja', category: 'household_food' },
  { standard: 'kreveta', dubrovnik: 'postelje', category: 'household_food' },
  { standard: 'soba', dubrovnik: 'kamara', category: 'household_food', notes: 'tal. camera' },
  { standard: 'sobe', dubrovnik: 'kamare', category: 'household_food' },
  { standard: 'sobu', dubrovnik: 'kamaru', category: 'household_food' },
  { standard: 'dnevni boravak', dubrovnik: 'tinel', category: 'household_food', notes: 'tal. tinello' },
  { standard: 'salon', dubrovnik: 'saloča', category: 'household_food', notes: 'gospodski salon' },
  { standard: 'kamin', dubrovnik: 'komin', category: 'household_food', notes: 'ognjište / otvoreni kamin' },
  { standard: 'ognjište', dubrovnik: 'komin', category: 'household_food' },
  { standard: 'ognjišta', dubrovnik: 'komina', category: 'household_food' },
  { standard: 'blagovaonica', dubrovnik: 'trpezarija', category: 'household_food', notes: 'također i trpeza' },
  { standard: 'blagovaonice', dubrovnik: 'trpezarije', category: 'household_food' },
  { standard: 'stol', dubrovnik: 'trpeza', category: 'household_food', notes: 'blagovaonski stol' },
  { standard: 'stola', dubrovnik: 'trpeze', category: 'household_food' },
  { standard: 'prozor', dubrovnik: 'funjestra', category: 'household_food', notes: 'tal. finestra' },
  { standard: 'prozora', dubrovnik: 'funjestre', category: 'household_food' },
  { standard: 'prozori', dubrovnik: 'funjestre', category: 'household_food' },
  { standard: 'grilje', dubrovnik: 'persijane', category: 'household_food', notes: 'tal. persiane' },
  { standard: 'škure', dubrovnik: 'persijane', category: 'household_food' },
  { standard: 'zavjesa', dubrovnik: 'koltrina', category: 'household_food', notes: 'tal. coltrina' },
  { standard: 'zavjese', dubrovnik: 'koltrine', category: 'household_food' },
  { standard: 'tepih', dubrovnik: 'tapit', category: 'household_food', notes: 'tal. tappeto' },
  { standard: 'tepiha', dubrovnik: 'tapita', category: 'household_food' },
  { standard: 'krumpir', dubrovnik: 'patata', category: 'household_food', notes: 'tal. patata' },
  { standard: 'krumpira', dubrovnik: 'patata', category: 'household_food' },
  { standard: 'krumpire', dubrovnik: 'patate', category: 'household_food' },
  { standard: 'rajčica', dubrovnik: 'pomadora', category: 'household_food', notes: 'tal. pomodoro' },
  { standard: 'rajčice', dubrovnik: 'pomadore', category: 'household_food' },
  { standard: 'rajčicu', dubrovnik: 'pomadoru', category: 'household_food' },
  { standard: 'konšerva', dubrovnik: 'konzerva', category: 'household_food', notes: 'ukuhana rajčica sušena na suncu' },
  { standard: 'luk', dubrovnik: 'kapula', category: 'household_food', notes: 'tal. cipolla' },
  { standard: 'crveni luk', dubrovnik: 'kapula', category: 'household_food' },
  { standard: 'kapule', dubrovnik: 'kapule', category: 'household_food' },
  { standard: 'češnjak', dubrovnik: 'česan', category: 'household_food' },
  { standard: 'patlidžan', dubrovnik: 'balančana', category: 'household_food', notes: 'tal. melanzana' },
  { standard: 'patlidžana', dubrovnik: 'balančana', category: 'household_food' },
  { standard: 'patlidžani', dubrovnik: 'balančane', category: 'household_food' },
  { standard: 'lubenica', dubrovnik: 'dinja', category: 'household_food', notes: 'U Dubrovniku "dinja" je crvena lubenica!' },
  { standard: 'lubenice', dubrovnik: 'dinje', category: 'household_food' },
  { standard: 'lubenicu', dubrovnik: 'dinju', category: 'household_food' },
  { standard: 'dinja', dubrovnik: 'pipun', category: 'household_food', notes: 'Žuta slatka dinja je "pipun"' },
  { standard: 'dinje', dubrovnik: 'pipuni', category: 'household_food' },
  { standard: 'krastavac', dubrovnik: 'kukumar', category: 'household_food', notes: 'tal. cocomero' },
  { standard: 'krastavca', dubrovnik: 'kukumara', category: 'household_food' },
  { standard: 'krastavci', dubrovnik: 'kukumari', category: 'household_food' },
  { standard: 'grašak', dubrovnik: 'biž', category: 'household_food', notes: 'mlet. bisi' },
  { standard: 'graška', dubrovnik: 'biža', category: 'household_food' },
  { standard: 'celer', dubrovnik: 'selen', category: 'household_food', notes: 'apium graveolens' },
  { standard: 'celera', dubrovnik: 'selena', category: 'household_food' },
  { standard: 'jagoda', dubrovnik: 'fragola', category: 'household_food', notes: 'tal. fragola' },
  { standard: 'jagode', dubrovnik: 'fragole', category: 'household_food' },
  { standard: 'badem', dubrovnik: 'mjenduo', category: 'household_food', notes: 'gen. mn. mjendūlā' },
  { standard: 'bademi', dubrovnik: 'mjenduli', category: 'household_food' },
  { standard: 'šećer', dubrovnik: 'cukar', category: 'household_food', notes: 'tal. zucchero' },
  { standard: 'šećera', dubrovnik: 'cukara', category: 'household_food' },
  { standard: 'keks', dubrovnik: 'beškotin', category: 'household_food', notes: 'tal. biscottino' },
  { standard: 'keksi', dubrovnik: 'beškotini', category: 'household_food' },
  { standard: 'dvopek', dubrovnik: 'beškot', category: 'household_food' },
  { standard: 'čokolada', dubrovnik: 'čokolata', category: 'household_food', notes: 'pomak naglaska čokòlāta' },
  { standard: 'trgovina', dubrovnik: 'butiga', category: 'household_food', notes: 'tal. bottega' },
  { standard: 'trgovine', dubrovnik: 'butige', category: 'household_food' },
  { standard: 'trgovini', dubrovnik: 'butigi', category: 'household_food' },
  { standard: 'trgovinu', dubrovnik: 'butigu', category: 'household_food' },
  { standard: 'dućan', dubrovnik: 'butiga', category: 'household_food' },
  { standard: 'dućana', dubrovnik: 'butige', category: 'household_food' },
  { standard: 'dućanu', dubrovnik: 'butizi', category: 'household_food' },
  { standard: 'tržnica', dubrovnik: 'placa', category: 'household_food', notes: 'također i Stradun; tal. piazza' },
  { standard: 'tržnici', dubrovnik: 'placi', category: 'household_food' },
  { standard: 'tržnicu', dubrovnik: 'placu', category: 'household_food' },
  { standard: 'vrećica', dubrovnik: 'saket', category: 'household_food', notes: 'tal. sacchetto' },
  { standard: 'vrećice', dubrovnik: 'saketi', category: 'household_food' },
  { standard: 'vrećicu', dubrovnik: 'saket', category: 'household_food' },
  { standard: 'stepenica', dubrovnik: 'skalin', category: 'household_food', notes: 'kamena stuba; tal. scalino' },
  { standard: 'stepenice', dubrovnik: 'skalini', category: 'household_food' },
  { standard: 'stube', dubrovnik: 'skalini', category: 'household_food' },
  { standard: 'žarulja', dubrovnik: 'bumbeta', category: 'household_food', notes: 'tal. bombetta' },
  { standard: 'žarulje', dubrovnik: 'bumbete', category: 'household_food' },
  { standard: 'štednjak', dubrovnik: 'špaher', category: 'household_food', notes: 'kuhinjska peć' },
  { standard: 'štednjaka', dubrovnik: 'špahera', category: 'household_food' },
  { standard: 'pećnica', dubrovnik: 'špaher', category: 'household_food' },
  { standard: 'šibica', dubrovnik: 'sumporin', category: 'household_food', notes: 'palidrvce sa sumporom' },
  { standard: 'šibice', dubrovnik: 'sumporini', category: 'household_food' },
  { standard: 'slavina', dubrovnik: 'rubinet', category: 'household_food', notes: 'tal. rubinetto' },
  { standard: 'slavine', dubrovnik: 'rubineti', category: 'household_food' },
  { standard: 'čačkalica', dubrovnik: 'štikadenat', category: 'household_food', notes: 'tal. stuzzicadenti' },
  { standard: 'čačkalice', dubrovnik: 'štikadenti', category: 'household_food' },
  { standard: 'smeće', dubrovnik: 'škovace', category: 'household_food', notes: 'tal. scopature' },
  { standard: 'lopatica za smeće', dubrovnik: 'škovacijera', category: 'household_food', notes: 'također kanta za smeće' },
  { standard: 'kutijica', dubrovnik: 'škrabica', category: 'household_food', notes: 'drvena škrinjica / štedna kutijica' },
  { standard: 'kutija', dubrovnik: 'škatula', category: 'household_food', notes: 'tal. scatola' },
  { standard: 'daska', dubrovnik: 'štica', category: 'household_food', notes: 'drvena daska / plank' },
  { standard: 'daske', dubrovnik: 'štice', category: 'household_food' },
  { standard: 'kolica', dubrovnik: 'karijola', category: 'household_food', notes: 'građevinska ručna kolica; tal. carriola' },
  { standard: 'boca za piće', dubrovnik: 'napica', category: 'household_food' },
  { standard: 'piće', dubrovnik: 'napica', category: 'household_food' },
  { standard: 'talog od kave', dubrovnik: 'fundaća', category: 'household_food', notes: 'tal. fondata' },
  { standard: 'ručak', dubrovnik: 'objed', category: 'household_food' },
  { standard: 'večera', dubrovnik: 'večera', category: 'household_food' },
  { standard: 'slanina', dubrovnik: 'larad', category: 'household_food', notes: 'gen. larda; tal. lardo' },
  { standard: 'sirup', dubrovnik: 'letuarij', category: 'household_food', notes: 'medicinski sirup' },
  { standard: 'lopta', dubrovnik: 'balun', category: 'household_food', notes: 'tal. pallone' },
  { standard: 'lopte', dubrovnik: 'baluni', category: 'household_food' },
  { standard: 'loptu', dubrovnik: 'balun', category: 'household_food' },
  { standard: 'kupka', dubrovnik: 'banja', category: 'household_food', notes: 'tal. bagno' },
  { standard: 'kupku', dubrovnik: 'banju', category: 'household_food' },
  { standard: 'kupaonica', dubrovnik: 'banja', category: 'household_food', notes: 'tal. bagno' },
  { standard: 'komadić', dubrovnik: 'bokun', category: 'household_food', notes: 'tal. boccone' },
  { standard: 'komadića', dubrovnik: 'bokuna', category: 'household_food' },
  { standard: 'komadiće', dubrovnik: 'bokune', category: 'household_food' },
  { standard: 'farba', dubrovnik: 'pitura', category: 'household_food', notes: 'boja za ličenje; tal. pittura' },
  { standard: 'farbe', dubrovnik: 'piture', category: 'household_food' },
  { standard: 'farbu', dubrovnik: 'pituru', category: 'household_food' },
  { standard: 'bojanje', dubrovnik: 'pituravanje', category: 'household_food' },
  { standard: 'baština', dubrovnik: 'baština', category: 'household_food', notes: 'naslijeđe, djedovina' },

  // =========================================================================
  // 2. CLOTHING, BODY, PERSONAL BELONGINGS & ACCESSORIES
  // =========================================================================
  { standard: 'hlače', dubrovnik: 'gaće', category: 'clothing_personal', notes: 'U Dubrovniku "gaće" uvijek označavaju duge hlače!' },
  { standard: 'hlača', dubrovnik: 'gaća', category: 'clothing_personal' },
  { standard: 'donje rublje', dubrovnik: 'mudante', category: 'clothing_personal', notes: 'ili gaćice' },
  { standard: 'gaćice', dubrovnik: 'mudante', category: 'clothing_personal' },
  { standard: 'čarapa', dubrovnik: 'bječva', category: 'clothing_personal', notes: 'također škapin' },
  { standard: 'čarape', dubrovnik: 'bječve', category: 'clothing_personal' },
  { standard: 'čarapama', dubrovnik: 'bječvama', category: 'clothing_personal' },
  { standard: 'kratka čarapa', dubrovnik: 'škapin', category: 'clothing_personal', notes: 'tal. scarpino' },
  { standard: 'kratke čarape', dubrovnik: 'škapini', category: 'clothing_personal' },
  { standard: 'cipela', dubrovnik: 'crevlja', category: 'clothing_personal', notes: 'arhaično i crevje' },
  { standard: 'cipele', dubrovnik: 'crevlje', category: 'clothing_personal' },
  { standard: 'cipelama', dubrovnik: 'crevljama', category: 'clothing_personal' },
  { standard: 'patike', dubrovnik: 'crevlje', category: 'clothing_personal' },
  { standard: 'odijelo', dubrovnik: 'vestit', category: 'clothing_personal', notes: 'tal. vestito' },
  { standard: 'odijela', dubrovnik: 'vestita', category: 'clothing_personal' },
  { standard: 'odijelu', dubrovnik: 'vestitu', category: 'clothing_personal' },
  { standard: 'haljina', dubrovnik: 'vestit', category: 'clothing_personal', notes: 'ili kotula / roba' },
  { standard: 'suknja', dubrovnik: 'kotula', category: 'clothing_personal', notes: 'tal. gonnella' },
  { standard: 'kaput', dubrovnik: 'paletun', category: 'clothing_personal', notes: 'muški sako ili kaput; tal. palettone' },
  { standard: 'kaputa', dubrovnik: 'paletuna', category: 'clothing_personal' },
  { standard: 'sako', dubrovnik: 'paletun', category: 'clothing_personal' },
  { standard: 'prsluk', dubrovnik: 'dilet', category: 'clothing_personal', notes: 'tal. gilet' },
  { standard: 'džep', dubrovnik: 'špag', category: 'clothing_personal', notes: 'tal. spago' },
  { standard: 'džepa', dubrovnik: 'špaga', category: 'clothing_personal' },
  { standard: 'remen', dubrovnik: 'kajiš', category: 'clothing_personal', notes: 'kožni pojas' },
  { standard: 'remena', dubrovnik: 'kajiša', category: 'clothing_personal' },
  { standard: 'pojas', dubrovnik: 'kajiš', category: 'clothing_personal' },
  { standard: 'vezica', dubrovnik: 'špigeta', category: 'clothing_personal', notes: 'vezica za cipele; tal. spighetta' },
  { standard: 'vezice', dubrovnik: 'špigete', category: 'clothing_personal' },
  { standard: 'vezicama', dubrovnik: 'špigetama', category: 'clothing_personal' },
  { standard: 'tregeri', dubrovnik: 'tirake', category: 'clothing_personal', notes: 'naramenice za hlače; tal. tiracche' },
  { standard: 'naramenice', dubrovnik: 'tirake', category: 'clothing_personal' },
  { standard: 'naramenica', dubrovnik: 'tiraka', category: 'clothing_personal' },
  { standard: 'novčanik', dubrovnik: 'takujin', category: 'clothing_personal', notes: 'tal. taccuino' },
  { standard: 'novčanika', dubrovnik: 'takujina', category: 'clothing_personal' },
  { standard: 'olovka', dubrovnik: 'lapis', category: 'clothing_personal', notes: 'tal. lapis' },
  { standard: 'olovke', dubrovnik: 'lapisa', category: 'clothing_personal' },
  { standard: 'naočale', dubrovnik: 'očale', category: 'clothing_personal', notes: 'također oćali; tal. occhiali' },
  { standard: 'ogrlica', dubrovnik: 'kolana', category: 'clothing_personal', notes: 'tal. collana' },
  { standard: 'ogrlice', dubrovnik: 'kolane', category: 'clothing_personal' },
  { standard: 'ogrlicu', dubrovnik: 'kolanu', category: 'clothing_personal' },
  { standard: 'mašna', dubrovnik: 'fjoka', category: 'clothing_personal', notes: 'leptir-mašna ili vrpca za kosu; tal. fiocco' },
  { standard: 'mašne', dubrovnik: 'fjoke', category: 'clothing_personal' },
  { standard: 'kišobran', dubrovnik: 'ombrela', category: 'clothing_personal', notes: 'tal. ombrello' },
  { standard: 'kišobrana', dubrovnik: 'ombrele', category: 'clothing_personal' },
  { standard: 'torba', dubrovnik: 'bursa', category: 'clothing_personal', notes: 'tal. borsa' },
  { standard: 'ženska torba', dubrovnik: 'bursa', category: 'clothing_personal' },
  { standard: 'knjiga', dubrovnik: 'libro', category: 'clothing_personal', notes: 'tal. libro' },
  { standard: 'knjige', dubrovnik: 'libri', category: 'clothing_personal' },
  { standard: 'prsten', dubrovnik: 'anio', category: 'clothing_personal', notes: 'nakitni prsten; tal. anello; prsten se čuva za ptice' },
  { standard: 'biser', dubrovnik: 'perla', category: 'clothing_personal', notes: 'tal. perla' },
  { standard: 'škare', dubrovnik: 'nožice', category: 'clothing_personal' },
  { standard: 'frizura', dubrovnik: 'petinatura', category: 'clothing_personal', notes: 'tal. pettinatura' },
  { standard: 'podočnjaci', dubrovnik: 'kalature', category: 'clothing_personal', notes: 'tamni kolobari pod očima' },
  { standard: 'lutka', dubrovnik: 'pupica', category: 'clothing_personal', notes: 'dječja igračka; tal. pupa' },
  { standard: 'trbuh', dubrovnik: 'stomak', category: 'clothing_personal', notes: 'tal. stomaco' },
  { standard: 'trbuha', dubrovnik: 'stomaka', category: 'clothing_personal' },
  { standard: 'madež', dubrovnik: 'madež', category: 'clothing_personal', notes: 'mobilna deklinacija g. madéšā' },
  { standard: 'mišić', dubrovnik: 'gušter', category: 'clothing_personal', notes: 'u Dubrovniku "gušter" označava butni mišić' },

  // =========================================================================
  // 3. PEOPLE, KINSHIP, ROLES & SOCIAL REGISTER
  // =========================================================================
  { standard: 'ljudi', dubrovnik: 'čeljad', category: 'society_people', notes: 'ukućani, obitelj, puk; fonetski i čejad' },
  { standard: 'skupina ljudi', dubrovnik: 'čeljad', category: 'society_people' },
  { standard: 'ukućani', dubrovnik: 'čeljad', category: 'society_people' },
  { standard: 'domaći', dubrovnik: 'našjenac', category: 'society_people', notes: 'Dubrovčanin, sunarodnjak' },
  { standard: 'domaćin', dubrovnik: 'našjenac', category: 'society_people' },
  { standard: 'stranci', dubrovnik: 'furesti', category: 'society_people', notes: 'mlet. foresto' },
  { standard: 'stranac', dubrovnik: 'furest', category: 'society_people' },
  { standard: 'turisti', dubrovnik: 'furesti', category: 'society_people' },
  { standard: 'turist', dubrovnik: 'furest', category: 'society_people' },
  { standard: 'pas', dubrovnik: 'kučak', category: 'society_people', notes: 'tal. cucciolo' },
  { standard: 'psa', dubrovnik: 'kučka', category: 'society_people' },
  { standard: 'psi', dubrovnik: 'kučci', category: 'society_people' },
  { standard: 'djevojka', dubrovnik: 'manjgura', category: 'society_people', notes: 'mlada cura / djevojčurak' },
  { standard: 'cura', dubrovnik: 'manjgura', category: 'society_people' },
  { standard: 'djevojčica', dubrovnik: 'manjgurica', category: 'society_people' },
  { standard: 'dječaci', dubrovnik: 'dječaci', category: 'society_people', notes: 'dubr. izgovor dʒɛ\'tʃaːtsi' },
  { standard: 'djevojčice', dubrovnik: 'djevojčice', category: 'society_people', notes: 'dubr. izgovor dʒɛʋɔj\'tʃǐtse' },
  { standard: 'očuh', dubrovnik: 'očuh', category: 'society_people', notes: 'paradigma a' },
  { standard: 'gospođica', dubrovnik: 'sinjorina', category: 'society_people', notes: 'tal. signorina' },
  { standard: 'baka', dubrovnik: 'baba', category: 'society_people', notes: 'također nona' },
  { standard: 'djed', dubrovnik: 'nono', category: 'society_people', notes: 'tal. nonno' },
  { standard: 'bratić', dubrovnik: 'bratučed', category: 'society_people', notes: 'prvi rođak po stricu/tetki' },
  { standard: 'rođak', dubrovnik: 'bratučed', category: 'society_people' },
  { standard: 'nećak', dubrovnik: 'neput', category: 'society_people', notes: 'tal. nipote' },
  { standard: 'nećakinja', dubrovnik: 'nepuća', category: 'society_people' },
  { standard: 'stric', dubrovnik: 'dundo', category: 'society_people', notes: 'također ujak; tal. donno' },
  { standard: 'ujak', dubrovnik: 'dundo', category: 'society_people' },
  { standard: 'tetka', dubrovnik: 'tete', category: 'society_people' },
  { standard: 'vragolan', dubrovnik: 'huncut', category: 'society_people', notes: 'također džilit' },
  { standard: 'mangup', dubrovnik: 'džilit', category: 'society_people' },
  { standard: 'lopov', dubrovnik: 'lupež', category: 'society_people', notes: 'također električni razdjelnik!' },
  { standard: 'kradljivac', dubrovnik: 'lupež', category: 'society_people' },
  { standard: 'gospodin', dubrovnik: 'gospar', category: 'society_people', notes: 'vlastelin / ugledni građanin' },
  { standard: 'gospođa', dubrovnik: 'sinjora', category: 'society_people', notes: 'tal. signora' },
  { standard: 'gostioničar', dubrovnik: 'oštijer', category: 'society_people', notes: 'tal. oste' },
  { standard: 'krčmar', dubrovnik: 'tovijernar', category: 'society_people', notes: 'tal. taverniere' },
  { standard: 'zidar', dubrovnik: 'kamenar', category: 'society_people' },
  { standard: 'liječnik', dubrovnik: 'doktur', category: 'society_people' },
  { standard: 'Nijemac', dubrovnik: 'Tudešak', category: 'society_people', notes: 'tal. todesco; mn. Tudešci' },
  { standard: 'đavo', dubrovnik: 'đāvo', category: 'society_people', notes: 'gen. đavola; prilog dođavola' },
  { standard: 'anđeo', dubrovnik: 'anjeo', category: 'society_people' },

  // =========================================================================
  // 4. VERBS, MOVEMENTS & TIME-HONORED EXPRESSIONS
  // =========================================================================
  { standard: 'šutjeti', dubrovnik: 'mučat', category: 'verbs_expressions', notes: '"Muči, ne govori ništa!"' },
  { standard: 'šuti', dubrovnik: 'muči', category: 'verbs_expressions' },
  { standard: 'ići', dubrovnik: 'hodit', category: 'verbs_expressions', notes: 'infinitiv bez krajnjeg -i' },
  { standard: 'hodati', dubrovnik: 'hodit', category: 'verbs_expressions' },
  { standard: 'proći', dubrovnik: 'pasat', category: 'verbs_expressions', notes: '"Pasalo je podne."' },
  { standard: 'prošlo', dubrovnik: 'pasalo', category: 'verbs_expressions' },
  { standard: 'zaustaviti', dubrovnik: 'fermat', category: 'verbs_expressions', notes: 'tal. fermare' },
  { standard: 'stati', dubrovnik: 'fermat se', category: 'verbs_expressions' },
  { standard: 'stići', dubrovnik: 'arivat', category: 'verbs_expressions', notes: 'tal. arrivare' },
  { standard: 'stigao', dubrovnik: 'arivō', category: 'verbs_expressions' },
  { standard: 'uživati', dubrovnik: 'guštat', category: 'verbs_expressions', notes: 'tal. gustare' },
  { standard: 'plesati', dubrovnik: 'balat', category: 'verbs_expressions', notes: 'tal. ballare' },
  { standard: 'pjevati', dubrovnik: 'kantat', category: 'verbs_expressions', notes: 'tal. cantare' },
  { standard: 'častiti', dubrovnik: 'tratat', category: 'verbs_expressions', notes: 'ugostiti; tal. trattare' },
  { standard: 'lutati', dubrovnik: 'skitat', category: 'verbs_expressions' },
  { standard: 'šetati', dubrovnik: 'điravat', category: 'verbs_expressions', notes: 'ići u đir po Gradu' },
  { standard: 'šetnja', dubrovnik: 'đir', category: 'verbs_expressions', notes: 'krug po Stradunu / Uvali' },
  { standard: 'iznajmljivati', dubrovnik: 'afitavat', category: 'verbs_expressions', notes: 'iznajmljivati sobu/stan; tal. affittare' },
  { standard: 'iznajmiti', dubrovnik: 'afitat', category: 'verbs_expressions' },
  { standard: 'završiti', dubrovnik: 'finut', category: 'verbs_expressions', notes: 'tal. finire' },
  { standard: 'započeti', dubrovnik: 'načimat', category: 'verbs_expressions', notes: 'tal. incimare' },
  { standard: 'pokvariti', dubrovnik: 'ruinat', category: 'verbs_expressions', notes: 'također oštetiti; tal. rovinare' },
  { standard: 'oštetiti', dubrovnik: 'ruinat', category: 'verbs_expressions' },
  { standard: 'upropastiti', dubrovnik: 'ruinat', category: 'verbs_expressions' },
  { standard: 'uprljati', dubrovnik: 'šporkat', category: 'verbs_expressions', notes: 'tal. sporcare' },
  { standard: 'isprljati', dubrovnik: 'šporkat', category: 'verbs_expressions' },
  { standard: 'isprljati se', dubrovnik: 'šporkat se', category: 'verbs_expressions' },
  { standard: 'umrljati se', dubrovnik: 'maćat se', category: 'verbs_expressions', notes: 'napraviti mrlju na robi; tal. macchiare' },
  { standard: 'napraviti mrlju', dubrovnik: 'maćat se', category: 'verbs_expressions' },
  { standard: 'pomaknuti', dubrovnik: 'movit', category: 'verbs_expressions', notes: 'tal. muovere' },
  { standard: 'sanjati', dubrovnik: 'senjat', category: 'verbs_expressions', notes: 'tal. sognare' },
  { standard: 'tražiti', dubrovnik: 'iskat', category: 'verbs_expressions', notes: 'arhaični štokavski glagol' },
  { standard: 'pripremiti', dubrovnik: 'prontat', category: 'verbs_expressions', notes: 'tal. prontare' },
  { standard: 'darovati', dubrovnik: 'regalat', category: 'verbs_expressions', notes: 'tal. regalare' },
  { standard: 'dar', dubrovnik: 'regal', category: 'verbs_expressions', notes: 'tal. regalo' },
  { standard: 'dara', dubrovnik: 'regala', category: 'verbs_expressions' },
  { standard: 'poklon', dubrovnik: 'regalo', category: 'verbs_expressions', notes: 'također regō' },
  { standard: 'ostao', dubrovnik: 'osto', category: 'verbs_expressions', notes: 'sažeti glagolski pridjev radni od ostati' },
  { standard: 'vući', dubrovnik: 'teglit', category: 'verbs_expressions' },
  { standard: 'sviđati se', dubrovnik: 'pjažat', category: 'verbs_expressions', notes: 'mlet. piaser' },
  { standard: 'zabrinuti se', dubrovnik: 'kurat se', category: 'verbs_expressions', notes: '"ja ne kuram se"' },
  { standard: 'doživjeti', dubrovnik: 'provat', category: 'verbs_expressions', notes: 'iskusiti' },
  { standard: 'šala', dubrovnik: 'škerac', category: 'verbs_expressions', notes: 'dosjetka, spačka; tal. scherzo' },
  { standard: 'potajno', dubrovnik: 'šotokuco', category: 'verbs_expressions', notes: 'ispod ruke; tal. sottocuccia' },
  { standard: 'ravno', dubrovnik: 'drito', category: 'verbs_expressions', notes: 'tal. dritto' },
  { standard: 'doviđenja', dubrovnik: 'adio', category: 'verbs_expressions', notes: 'tal. addio' },
  { standard: 'zbogom', dubrovnik: 'adio', category: 'verbs_expressions' },
  { standard: 'hvala', dubrovnik: 'fála', category: 'verbs_expressions', notes: 'zamjena hv -> f' },
  { standard: 'danas', dubrovnik: 'danaske', category: 'verbs_expressions', notes: 'arhaični prilog' },
  { standard: 'kut', dubrovnik: 'kantun', category: 'verbs_expressions', notes: 'ugao ulice ili sobe; tal. cantone' },
  { standard: 'ugao', dubrovnik: 'kantun', category: 'verbs_expressions' },
  { standard: 'novac', dubrovnik: 'soldi', category: 'verbs_expressions', notes: 'tal. soldi' },
  { standard: 'novci', dubrovnik: 'soldi', category: 'verbs_expressions' },
  { standard: 'pretplata', dubrovnik: 'abonamenat', category: 'verbs_expressions', notes: 'tal. abbonamento' },
  { standard: 'praznik', dubrovnik: 'festa', category: 'verbs_expressions', notes: 'blagdan; tal. festa' },
  { standard: 'blagdan', dubrovnik: 'festa', category: 'verbs_expressions' },
  { standard: 'propuha', dubrovnik: 'promaha', category: 'verbs_expressions', notes: 'u govoru i promaja' },
  { standard: 'propuh', dubrovnik: 'promaha', category: 'verbs_expressions' },
  { standard: 'promaja', dubrovnik: 'promaja', category: 'verbs_expressions', notes: 'varijanta uz promaha' },
  { standard: 'govor', dubrovnik: 'govor', category: 'verbs_expressions', notes: 'paradigma c' },
  { standard: 'običaj', dubrovnik: 'običaj', category: 'verbs_expressions', notes: 'paradigma c' },
  { standard: 'obzir', dubrovnik: 'obzir', category: 'verbs_expressions', notes: 'paradigma c' },
  { standard: 'korak', dubrovnik: 'korak', category: 'verbs_expressions', notes: 'paradigma c' },
  { standard: 'komad', dubrovnik: 'komad', category: 'verbs_expressions', notes: 'paradigma c' },
  { standard: 'čemer', dubrovnik: 'čemer', category: 'verbs_expressions', notes: 'paradigma a' },
  { standard: 'vrlo', dubrovnik: 'vele', category: 'verbs_expressions', notes: '"vele mi je drago"' },
  { standard: 'mnogo', dubrovnik: 'vele', category: 'verbs_expressions' },
  { standard: 'uistinu', dubrovnik: 'čertamente', category: 'verbs_expressions', notes: 'tal. certamente' },
  { standard: 'naravno', dubrovnik: 'čertamente', category: 'verbs_expressions' },
  { standard: 'mišljenje', dubrovnik: 'parer', category: 'verbs_expressions', notes: 'tal. parere' },
  { standard: 'barem', dubrovnik: 'almanko', category: 'verbs_expressions', notes: 'tal. almanco' },
  { standard: 'iznenada', dubrovnik: "all' improvviso", category: 'verbs_expressions' },
  { standard: 'dela', dubrovnik: "radi", category: 'verbs_expressions' },

  // =========================================================================
  // 5. ROMANCE ADJECTIVES & DESCRIPTIVE QUALIFIERS
  // =========================================================================
  { standard: 'star', dubrovnik: 'antik', category: 'adjectives', notes: 'tal. antico; G. antika' },
  { standard: 'stara', dubrovnik: 'antika', category: 'adjectives' },
  { standard: 'staro', dubrovnik: 'antiko', category: 'adjectives' },
  { standard: 'starinski', dubrovnik: 'antik', category: 'adjectives' },
  { standard: 'oprezan', dubrovnik: 'akort', category: 'adjectives', notes: 'tal. accorto; pametan' },
  { standard: 'oprezna', dubrovnik: 'akorta', category: 'adjectives' },
  { standard: 'lukav', dubrovnik: 'astut', category: 'adjectives', notes: 'tal. astuto' },
  { standard: 'lukava', dubrovnik: 'astuta', category: 'adjectives' },
  { standard: 'škrt', dubrovnik: 'avar', category: 'adjectives', notes: 'tal. avaro' },
  { standard: 'škrta', dubrovnik: 'avara', category: 'adjectives' },
  { standard: 'pohlepan', dubrovnik: 'ingordo', category: 'adjectives', notes: 'također ingorad; tal. ingordo' },
  { standard: 'zadovoljan', dubrovnik: 'kontent', category: 'adjectives', notes: 'tradicionalno kontent; suvremeno i kontenat' },
  { standard: 'zadovoljna', dubrovnik: 'kontenta', category: 'adjectives' },
  { standard: 'uglađen', dubrovnik: 'galant', category: 'adjectives', notes: 'tal. galante; komparativ galantiji' },
  { standard: 'uglađena', dubrovnik: 'galanta', category: 'adjectives' },
  { standard: 'ljubazan', dubrovnik: 'džintio', category: 'adjectives', notes: 'tal. gentile; ž. džintila' },
  { standard: 'otmjen', dubrovnik: 'džintio', category: 'adjectives' },
  { standard: 'plemenit', dubrovnik: 'džintio', category: 'adjectives' },
  { standard: 'okrutan', dubrovnik: 'krudeo', category: 'adjectives', notes: 'tal. crudele; ž. krudela' },
  { standard: 'okrutna', dubrovnik: 'krudela', category: 'adjectives' },
  { standard: 'slab na želucu', dubrovnik: 'stomakao', category: 'adjectives', notes: 'tal. stomacale; dat. stomakalijem' },
  { standard: 'spreman', dubrovnik: 'dispos', category: 'adjectives', notes: 'apokopa -t; tal. disposto; ž. disposta' },
  { standard: 'spremna', dubrovnik: 'disposta', category: 'adjectives' },
  { standard: 'slobodan', dubrovnik: 'liber', category: 'adjectives', notes: 'tal. libero; ž. libera' },
  { standard: 'slobodna', dubrovnik: 'libera', category: 'adjectives' },
  { standard: 'darežljiv', dubrovnik: 'liberal', category: 'adjectives', notes: 'tal. liberale' },
  { standard: 'širokogrudan', dubrovnik: 'liberal', category: 'adjectives' },
  { standard: 'siguran', dubrovnik: 'sikur', category: 'adjectives', notes: 'tal. sicuro; komparativ sikuriji' },
  { standard: 'sigurna', dubrovnik: 'sikura', category: 'adjectives' },
  { standard: 'najsigurniji', dubrovnik: 'sikurisim', category: 'adjectives', notes: 'tal. sicurissimo' },
  { standard: 'sposoban', dubrovnik: 'valent', category: 'adjectives', notes: 'tal. valente' },
  { standard: 'valjan', dubrovnik: 'valent', category: 'adjectives' },
  { standard: 'izvrstan', dubrovnik: 'ekčelent', category: 'adjectives', notes: 'lat.-tal. eccellente' },
  { standard: 'sjajan', dubrovnik: 'ekčelent', category: 'adjectives' },
  { standard: 'dostojan', dubrovnik: 'denj', category: 'adjectives', notes: 'tal. degno' },
  { standard: 'oronuo', dubrovnik: 'dekrepit', category: 'adjectives', notes: 'tal. decrepito' },
  { standard: 'neobičan', dubrovnik: 'fantastik', category: 'adjectives', notes: 'tal. fantastico' },
  { standard: 'čudan', dubrovnik: 'fantastik', category: 'adjectives' },
  { standard: 'neuk', dubrovnik: 'injorant', category: 'adjectives', notes: 'tal. ignorante; suvremeno i injoranat' },
  { standard: 'prostran', dubrovnik: 'komod', category: 'adjectives', notes: 'tal. comodo; suvremeno komodan' },
  { standard: 'udoban', dubrovnik: 'komod', category: 'adjectives' },
  { standard: 'kratkovidan', dubrovnik: 'kurte viste', category: 'adjectives', notes: 'tal. corta vista' },
  { standard: 'ljubak', dubrovnik: 'pjaževol', category: 'adjectives', notes: 'mlet. piasevole' },
  { standard: 'mio', dubrovnik: 'pjaževol', category: 'adjectives' },
  { standard: 'iskusan', dubrovnik: 'pratik', category: 'adjectives', notes: 'tal. pratico' },
  { standard: 'vješt', dubrovnik: 'pratik', category: 'adjectives' },
  { standard: 'tajan', dubrovnik: 'sekret', category: 'adjectives', notes: 'tal. secreto' },
  { standard: 'tajna', dubrovnik: 'sekreta', category: 'adjectives' },
  { standard: 'strpljiv', dubrovnik: 'pacijent', category: 'adjectives', notes: 'tal. paziente' },
  { standard: 'strpljiva', dubrovnik: 'pacijenta', category: 'adjectives' },
  { standard: 'krjepostan', dubrovnik: 'virtuoz', category: 'adjectives', notes: 'lat. virtuosus; i vjertuoz' },
  { standard: 'ljubomoran', dubrovnik: 'džiljoz', category: 'adjectives', notes: 'tal. geloso; u govoru i điloz' },
  { standard: 'dosadan', dubrovnik: 'fastidijoz', category: 'adjectives', notes: 'tal. fastidioso; mučan' },
  { standard: 'oštrouman', dubrovnik: 'indženjoz', category: 'adjectives', notes: 'tal. ingegnoso' },
  { standard: 'ponosan', dubrovnik: 'zdenjoz', category: 'adjectives', notes: 'otresit, dostojanstven; tal. sdegnoso' },
  { standard: 'otresit', dubrovnik: 'zdenjoz', category: 'adjectives' },
  { standard: 'tvrdoglav', dubrovnik: 'kapricijoz', category: 'adjectives', notes: 'tal. capriccioso' },
  { standard: 'sladak', dubrovnik: 'delicijoz', category: 'adjectives', notes: 'tal. delizioso' },
  { standard: 'zavistan', dubrovnik: 'invidijoz', category: 'adjectives', notes: 'tal. invidioso' },
  { standard: 'radoznao', dubrovnik: 'kurijoz', category: 'adjectives', notes: 'tal. curioso' },
  { standard: 'znatiželjan', dubrovnik: 'kurijoz', category: 'adjectives' },
  { standard: 'svjež', dubrovnik: 'fresak', category: 'adjectives', notes: 'sekundarno a; tal. fresco; ž. freska' },
  { standard: 'svježa', dubrovnik: 'freska', category: 'adjectives' },
  { standard: 'svježe', dubrovnik: 'fresko', category: 'adjectives' },
  { standard: 'plinast', dubrovnik: 'spelan', category: 'adjectives', notes: 'olinjao; tal. spelato' },
  { standard: 'odan', dubrovnik: 'zvišeran', category: 'adjectives', notes: 'privržen; tal. sviscerato' },
  { standard: 'razuzdan', dubrovnik: 'dezvijan', category: 'adjectives', notes: 'mlet. desviar' },
  { standard: 'zaljubljen', dubrovnik: 'namuran', category: 'adjectives', notes: 'tal. innamorato; komp. namuraniji' },
  { standard: 'zahvalan', dubrovnik: 'oblegan', category: 'adjectives', notes: 'obvezan; tal. obbligato' },
  { standard: 'dužan', dubrovnik: 'oblegan', category: 'adjectives' },
  { standard: 'napušten', dubrovnik: 'pjantan', category: 'adjectives', notes: 'ostavljen na cjedilu; tal. piantato' },
  { standard: 'očajan', dubrovnik: 'desperan', category: 'adjectives', notes: 'tal. disperato' },
  { standard: 'namirisan', dubrovnik: 'profuman', category: 'adjectives', notes: 'tal. profumato' },
  { standard: 'nakinđuren', dubrovnik: 'frapan', category: 'adjectives', notes: 'tal. frappato' },
  { standard: 'uništen', dubrovnik: 'spačan', category: 'adjectives', notes: 'gotov, likvidiran; tal. spacciato' },
  { standard: 'upropašten', dubrovnik: 'ruinan', category: 'adjectives', notes: 'kasnolat. ruinare' },
  { standard: 'opsjednut', dubrovnik: 'inspiritan', category: 'adjectives', notes: 'bjesomučan; tal. spiritato' },
  { standard: 'obaviješten', dubrovnik: 'informan', category: 'adjectives', notes: 'tal. informato' },
  { standard: 'začaran', dubrovnik: 'zamađijan', category: 'adjectives', notes: 'tal. magia + hrv. prefiks za-' },
  { standard: 'teleći', dubrovnik: 'vitelji', category: 'adjectives', notes: 'tal. vitello; vitelje meso od mlijeka' },
  { standard: 'teleća', dubrovnik: 'vitelja', category: 'adjectives' },
  { standard: 'ružin', dubrovnik: 'rusat', category: 'adjectives', notes: 'dalmatoromanski sloj; rusata vodica' },
  { standard: 'njemački', dubrovnik: 'tudeški', category: 'adjectives', notes: 'tal. todesco; samo određeni vid' },
  { standard: 'hrđav', dubrovnik: 'ružinav', category: 'adjectives', notes: 'mlet. rusene' },
  { standard: 'hitan', dubrovnik: 'prješan', category: 'adjectives', notes: 'od prješa (žurba)' },
  { standard: 'žuran', dubrovnik: 'prješan', category: 'adjectives' },
  { standard: 'skladan', dubrovnik: 'šesan', category: 'adjectives', notes: 'lijep, privlačan, naočit' },
  { standard: 'lijep', dubrovnik: 'šesan', category: 'adjectives' },
  { standard: 'jadan', dubrovnik: 'mizer', category: 'adjectives', notes: 'tal. misero; u govoru i mizeran' },
  { standard: 'bijedan', dubrovnik: 'mizer', category: 'adjectives' },
  { standard: 'melankoličan', dubrovnik: 'malankonik', category: 'adjectives', notes: 'Držić (16. st.); tal. malinconico', registerScope: ['classical'] },
  { standard: 'sjetan', dubrovnik: 'malankonik', category: 'adjectives', notes: 'Držić (16. st.); tal. malinconico', registerScope: ['classical'] },

  // =========================================================================
  // 6. NATURE, FAUNA & ARCHAIC O-STEM NOUNS (Ligorio & Kapović Corpus)
  // =========================================================================
  { standard: 'pijesak', dubrovnik: 'pržina', category: 'nature_topography', notes: 'pješčano tlo / žalo' },
  { standard: 'luka', dubrovnik: 'porat', category: 'nature_topography', notes: 'tal. porto; dubr. gradski Porat' },
  { standard: 'luci', dubrovnik: 'portu', category: 'nature_topography' },
  { standard: 'plaža', dubrovnik: 'spjađa', category: 'nature_topography', notes: 'tal. spiaggia' },
  { standard: 'sidro', dubrovnik: 'ankora', category: 'nature_topography', notes: 'tal. ancora' },
  { standard: 'brod', dubrovnik: 'vapor', category: 'nature_topography', notes: 'parobrod / brod' },
  { standard: 'barka', dubrovnik: 'barka', category: 'nature_topography' },
  { standard: 'vrt', dubrovnik: 'đardin', category: 'nature_topography', notes: 'tal. giardino' },
  { standard: 'dvorište', dubrovnik: 'dvor', category: 'nature_topography' },
  { standard: 'štakor', dubrovnik: 'pantagana', category: 'nature_topography', notes: 'mlet. pantagana' },
  { standard: 'kamen', dubrovnik: 'kamen', category: 'nature_topography', notes: 'paradigma a; G. kamena' },
  { standard: 'kamenje', dubrovnik: 'kamenje', category: 'nature_topography' },
  { standard: 'plamen', dubrovnik: 'plamen', category: 'nature_topography', notes: 'također plam' },
  { standard: 'korijen', dubrovnik: 'korijen', category: 'nature_topography', notes: 'paradigma c; G. korijena, g. korjénā' },
  { standard: 'oblaci', dubrovnik: 'oblaci', category: 'nature_topography', notes: 'paradigma c; g. oblākā' },
  { standard: 'oblak', dubrovnik: 'oblak', category: 'nature_topography' },
  { standard: 'sumrak', dubrovnik: 'sumrak', category: 'nature_topography', notes: 'paradigma c; A. u sumrak' },
  { standard: 'sjever', dubrovnik: 'sjever', category: 'nature_topography', notes: 'paradigma a; sa sjevera' },
  { standard: 'hobotnica', dubrovnik: 'hobotnica', category: 'nature_topography', notes: 'velika: hobot' },
  { standard: 'golub', dubrovnik: 'golub', category: 'nature_topography', notes: 'paradigma c:; g. golúbā; i vrsta ribe!' },
  { standard: 'golubovi', dubrovnik: 'golubovi', category: 'nature_topography' },
  { standard: 'galeb', dubrovnik: 'galeb', category: 'nature_topography', notes: 'paradigma c; g. galēbā' },
  { standard: 'galebovi', dubrovnik: 'galebi', category: 'nature_topography' },
  { standard: 'gavran', dubrovnik: 'gavran', category: 'nature_topography', notes: 'paradigma a; g. gavrānā' },
  { standard: 'jastreb', dubrovnik: 'jastreb', category: 'nature_topography', notes: 'paradigma a; g. jastrēbā' },
  { standard: 'sokol', dubrovnik: 'soko', category: 'nature_topography', notes: 'vokalizacija -l; G. sokola' },
  { standard: 'pauka', dubrovnik: 'pauka', category: 'nature_topography' },
  { standard: 'pauk', dubrovnik: 'pauk', category: 'nature_topography', notes: 'i otrovna morska riba!' },
  { standard: 'paun', dubrovnik: 'paun', category: 'nature_topography' },
  { standard: 'pijetao', dubrovnik: 'kokot', category: 'nature_topography', notes: 'paradigma c; i morska riba' },
  { standard: 'gušter', dubrovnik: 'gušterica', category: 'nature_topography', notes: 'sama životinja je gušterica' },
  { standard: 'jastog', dubrovnik: 'jastog', category: 'nature_topography', notes: 'Palinurus vulgaris bez kliješta' },
  { standard: 'leptir', dubrovnik: 'leptir', category: 'nature_topography', notes: 'paradigma c; g. leptírā' },
  { standard: 'obad', dubrovnik: 'obad', category: 'nature_topography', notes: 'kukac ili vrsta ribe' },
  { standard: 'jasen', dubrovnik: 'jasen', category: 'nature_topography', notes: 'paradigma a' },
  { standard: 'javor', dubrovnik: 'javor', category: 'nature_topography', notes: 'paradigma a' },
  { standard: 'jablan', dubrovnik: 'jablan', category: 'nature_topography', notes: 'paradigma a' },
  { standard: 'ugljen', dubrovnik: 'ugljen', category: 'nature_topography' },
  { standard: 'greben', dubrovnik: 'greben', category: 'nature_topography', notes: 'paradigma c' },
  { standard: 'grumen', dubrovnik: 'grumen', category: 'nature_topography', notes: 'paradigma a' },
  { standard: 'kolut', dubrovnik: 'kolut', category: 'nature_topography', notes: 'paradigma c' },
  { standard: 'kostur', dubrovnik: 'kostur', category: 'nature_topography', notes: 'paradigma c' },
  { standard: 'kremen', dubrovnik: 'kremen', category: 'nature_topography', notes: 'paradigma c' },
  { standard: 'labud', dubrovnik: 'labud', category: 'nature_topography', notes: 'paradigma a' },
  { standard: 'mjehur', dubrovnik: 'mjehur', category: 'nature_topography', notes: 'paradigma c' },
  { standard: 'mjesec', dubrovnik: 'mjesec', category: 'nature_topography', notes: 'paradigma a' },
  { standard: 'mramor', dubrovnik: 'mramor', category: 'nature_topography', notes: 'paradigma a' },
  { standard: 'oblik', dubrovnik: 'oblik', category: 'nature_topography', notes: 'paradigma c' },
  { standard: 'obruč', dubrovnik: 'obruč', category: 'nature_topography', notes: 'paradigma c' },
  { standard: 'gavrana', dubrovnik: 'gavrana', category: 'nature_topography', notes: 'G. mn. gȁvrānā (paradigma a — nepomičan naglasak)' },
  { standard: 'goluba', dubrovnik: 'goluba', category: 'nature_topography', notes: 'G. mn. golúbā (paradigma c — pomičan naglasak)' },

  // =========================================================================
  // 7. TRADITIONAL PROPER NAMES (Anthropo-toponyms)
  // =========================================================================
  { standard: 'Blaž', dubrovnik: 'Vlaho', category: 'names_proper', notes: 'sv. Vlaho, parca Grada' },
  { standard: 'Vlaho', dubrovnik: 'Vlaho', category: 'names_proper', notes: 'G. Vlaha, D. Vlahu' },
  { standard: 'Maro', dubrovnik: 'Maro', category: 'names_proper', notes: 'G. Mara, D. Maru' },
  { standard: 'Maroje', dubrovnik: 'Maroje', category: 'names_proper' },
  { standard: 'Ivan', dubrovnik: 'Đivo', category: 'names_proper', notes: 'klasično Dživo' },
  { standard: 'Luka', dubrovnik: 'Luko', category: 'names_proper', notes: 'G. Luka, D. Luku', caseSensitive: true },
  { standard: 'Lukša', dubrovnik: 'Lukša', category: 'names_proper', notes: 'G. Lukše' },
  { standard: 'Baro', dubrovnik: 'Baro', category: 'names_proper', notes: 'G. Bara, D. Baru' },
  { standard: 'Dubrovnik', dubrovnik: 'Dubrovnik', category: 'names_proper', notes: 'dûbroːʋniːk; u lokalnom govoru i Grad', caseSensitive: true },
  { standard: 'Baldo', dubrovnik: 'Baldo', category: 'names_proper', notes: 'G. Balda' },
  { standard: 'Đuro', dubrovnik: 'Đuro', category: 'names_proper', notes: 'G. Đura' },
  { standard: 'Miho', dubrovnik: 'Miho', category: 'names_proper', notes: 'G. Miha' },
  { standard: 'Nikola', dubrovnik: 'Niko', category: 'names_proper', notes: 'G. Nika' },
  { standard: 'Nikša', dubrovnik: 'Nikša', category: 'names_proper' },
  { standard: 'Antun', dubrovnik: 'Antun', category: 'names_proper', notes: 'arhaično i Antunko' },
  { standard: 'Frano', dubrovnik: 'Frano', category: 'names_proper', notes: 'G. Frana' },
  { standard: 'Mato', dubrovnik: 'Mato', category: 'names_proper', notes: 'G. Mata, posv. Matov' },
  { standard: 'Stjepan', dubrovnik: 'Stijepo', category: 'names_proper' },
  { standard: 'Cvijeto', dubrovnik: 'Cvijeto', category: 'names_proper' },
  { standard: 'Sabo', dubrovnik: 'Sabo', category: 'names_proper' },
  { standard: 'Šiško', dubrovnik: 'Šiško', category: 'names_proper' },
  { standard: 'Jozo', dubrovnik: 'Jozo', category: 'names_proper' },
  { standard: 'Vice', dubrovnik: 'Vice', category: 'names_proper' },
  { standard: 'Marija', dubrovnik: 'Mare', category: 'names_proper', notes: 'tradicionalno na -e: Mare, Mara' },
  { standard: 'Jela', dubrovnik: 'Jele', category: 'names_proper' },
  { standard: 'Kata', dubrovnik: 'Kate', category: 'names_proper' },
  { standard: 'Katarina', dubrovnik: 'Kate', category: 'names_proper' },
  { standard: 'Lucija', dubrovnik: 'Luce', category: 'names_proper' },
  { standard: 'Franka', dubrovnik: 'Frane', category: 'names_proper' },
  { standard: 'Pave', dubrovnik: 'Pave', category: 'names_proper' },
  { standard: 'Tereza', dubrovnik: 'Tere', category: 'names_proper' },
  { standard: 'Nika', dubrovnik: 'Nike', category: 'names_proper' },
  { standard: 'Ivana', dubrovnik: 'Džive', category: 'names_proper', notes: 'i Đive' },

  // =========================================================================
  // 8. HISTORICAL & CLASSICAL RAGUSAN FORMS (16th–18th C., Classical Register)
  // =========================================================================
  { standard: 'prikladno', dubrovnik: 'adato', category: 'historical_archaic', notes: 'povijesni talijanizam (adatto)', registerScope: ['classical'] },
  { standard: 'primjereno', dubrovnik: 'adato', category: 'historical_archaic', notes: 'povijesni talijanizam (adatto)', registerScope: ['classical'] },
  { standard: 'napretek', dubrovnik: 'depju', category: 'historical_archaic', notes: 'povijesni talijanizam (di più)', registerScope: ['classical'] },
  { standard: 'perpera', dubrovnik: 'perpera', category: 'historical_archaic', notes: '17. st.; dubrovačka novčana jedinica', registerScope: ['classical'] },
  { standard: 'četiri', dubrovnik: 'četire', category: 'historical_archaic', notes: '17. st.; arhaični oblik broja četiri', registerScope: ['classical'] },
  { standard: 'četr', dubrovnik: 'četr', category: 'historical_archaic', notes: '17. st.; četiri ispred imenice', registerScope: ['classical'] },
  { standard: 'sav', dubrovnik: 'vas', category: 'historical_archaic', notes: '17. st.; arhaični oblik zamjenice sav', registerScope: ['classical'] },
  { standard: 'ovaj', dubrovnik: 'ovi', category: 'historical_archaic', notes: '17. st.; pokazna zamjenica ovaj', registerScope: ['classical'] },
  { standard: 'toga', dubrovnik: 'tega', category: 'historical_archaic', notes: '17. st.; genitiv zamjenice taj', registerScope: ['classical'] },
  { standard: 'njoj', dubrovnik: 'jom', category: 'historical_archaic', notes: '17. st.; dativ zamjenice ona', registerScope: ['classical'] },
  { standard: 'kažem', dubrovnik: 'velim', category: 'historical_archaic', notes: '17. st.; 1. l. jd. od veljeti', registerScope: ['classical'] },
  { standard: 'velju', dubrovnik: 'velju', category: 'historical_archaic', notes: '17. st.; arhaično 1. l. jd. od veljeti', registerScope: ['classical'] },
  { standard: 'kći', dubrovnik: 'kći', category: 'historical_archaic', notes: '17. st.; dubrovački izgovor ktɕî', registerScope: ['classical'] },
  { standard: 'ci', dubrovnik: 'ci', category: 'historical_archaic', notes: '17. st.; reducirani oblik od kći', registerScope: ['classical'] },
  { standard: 'kcer', dubrovnik: 'kcer', category: 'historical_archaic', notes: '17. st.; akuzativ od kći', registerScope: ['classical'] },
  { standard: 'kceri', dubrovnik: 'kceri', category: 'historical_archaic', notes: '17. st.; dativ od kći', registerScope: ['classical'] },
  { standard: 'dne', dubrovnik: 'dne', category: 'historical_archaic', notes: '17. st.; genitiv jednine od dan', registerScope: ['classical'] },
  { standard: 'dnevi', dubrovnik: 'dnevi', category: 'historical_archaic', notes: '17. st.; genitiv množine od dan', registerScope: ['classical'] },
  { standard: 'dni', dubrovnik: 'dni', category: 'historical_archaic', notes: '17. st.; dvojina od dan', registerScope: ['classical'] },
  { standard: 'dana', dubrovnik: 'dana', category: 'historical_archaic', notes: '17. st.; genitiv množine od dan (dâːnaː)', registerScope: ['classical'] },
  { standard: 'bratučedam', dubrovnik: 'bratučedam', category: 'historical_archaic', notes: '17. st.; dativ množine od bratučed', registerScope: ['classical'] },
  { standard: 'nepućam', dubrovnik: 'nepućam', category: 'historical_archaic', notes: '17. st.; dativ množine od nepuća', registerScope: ['classical'] },
  { standard: 'kmetima', dubrovnik: 'kmetima', category: 'historical_archaic', notes: '17. st.; dativ množine od kmet (kratka množina)', registerScope: ['classical'] },
  { standard: 'sinom', dubrovnik: 'sinom', category: 'historical_archaic', notes: '17. st.; dativ množine od sin (kratka množina)', registerScope: ['classical'] },
  { standard: 'haljin', dubrovnik: 'haljin', category: 'historical_archaic', notes: '17. st.; genitiv množine od haljina (nulti nastavak)', registerScope: ['classical'] },
  { standard: 'imetim', dubrovnik: 'imetim', category: 'historical_archaic', notes: '17. st.; instrumental od pamet', registerScope: ['classical'] },
  { standard: 'rukome', dubrovnik: 'rukome', category: 'historical_archaic', notes: '17. st.; instrumental od ruka', registerScope: ['classical'] },
  { standard: 'kondicijonima', dubrovnik: 'kondicijonima', category: 'historical_archaic', notes: '18. st.; dativ množine od kondicija', registerScope: ['classical'] },
  { standard: 'kreditima', dubrovnik: 'kreditima', category: 'historical_archaic', notes: '18. st.; dativ množine od kredit', registerScope: ['classical'] },
];

/**
 * Truncated vernacular infinitive -> full PDF PLS infinitive map for IPA hydration.
 */
const INFINITIVE_PHONEME_ALIASES: Record<string, string> = {
  afitavat: 'afitavati',
  balat: 'balati',
  finut: 'finuti',
  kantat: 'kantati',
  regalat: 'regalati',
  teglit: 'tegliti',
};

/**
 * Master bidirectional lexical database hydrated with IPA, era, origin, and accent paradigm metadata
 * from DUBROVNIK_PHONEMIC_LEXICON.
 */
export const DUBROVNIK_DICTIONARY: DubrovnikLexicalEntry[] = RAW_DUBROVNIK_DICTIONARY.map((entry) => {
  const exact =
    lookupDubrovnikPhoneme(entry.dubrovnik) ??
    (INFINITIVE_PHONEME_ALIASES[entry.dubrovnik.toLowerCase()]
      ? lookupDubrovnikPhoneme(INFINITIVE_PHONEME_ALIASES[entry.dubrovnik.toLowerCase()])
      : undefined);

  if (!exact) return entry;

  return {
    ...entry,
    ipa: entry.ipa ?? exact.ipa,
    era: entry.era ?? exact.era,
    origin: entry.origin ?? exact.origin,
    accentParadigm: entry.accentParadigm ?? exact.accentParadigm,
    englishGloss: entry.englishGloss ?? exact.englishGloss,
  };
});

/**
 * Case-sensitive lookup map for proper nouns that collide with common nouns (e.g., 'Luka' -> 'Luko' vs 'luka' -> 'porat').
 */
export const CASE_SENSITIVE_STANDARD_TO_DUBROVNIK_MAP: Map<string, string> = new Map(
  DUBROVNIK_DICTIONARY.filter((e) => e.caseSensitive && !e.registerScope).map((e) => [
    e.standard,
    e.dubrovnik,
  ])
);

/**
 * Fast lookup map for general single-word replacement (case-insensitive, excludes case-sensitive
 * proper-noun collisions and classical-only archaisms so contemporary speech stays clean).
 */
export const STANDARD_TO_DUBROVNIK_MAP: Map<string, string> = new Map(
  DUBROVNIK_DICTIONARY.filter((e) => !e.caseSensitive && !e.registerScope).map((e) => [
    e.standard.toLowerCase(),
    e.dubrovnik,
  ])
);

/**
 * Register-scoped lookup map for classical (16th–18th C. Držić/Gundulić/historical) replacements.
 */
export const CLASSICAL_STANDARD_TO_DUBROVNIK_MAP: Map<string, string> = new Map(
  DUBROVNIK_DICTIONARY.filter((e) => e.registerScope?.includes('classical')).map((e) => [
    e.standard.toLowerCase(),
    e.dubrovnik,
  ])
);

/**
 * Resolves a single standard Croatian word into its authentic Dubrovnik equivalent
 * with case-sensitive proper-noun precedence and register awareness.
 */
export function lookupDubrovnikReplacement(
  word: string,
  register: DubrovnikRegister = 'contemporary'
): string | undefined {
  if (!word) return undefined;

  // 1. Exact case-sensitive proper noun match (e.g., 'Luka' -> 'Luko')
  const exactProper = CASE_SENSITIVE_STANDARD_TO_DUBROVNIK_MAP.get(word);
  if (exactProper) return exactProper;

  const lower = word.toLowerCase();

  // 2. Register-scoped classical archaisms when in 'classical' register
  if (register === 'classical') {
    const classical = CLASSICAL_STANDARD_TO_DUBROVNIK_MAP.get(lower);
    if (classical) return classical;
  }

  // 3. General contemporary/traditional Dubrovnik vernacular map
  return STANDARD_TO_DUBROVNIK_MAP.get(lower);
}

/**
 * Multi-word authentic Ragusan idiomatic phrase mappings.
 * Processed in order of precedence before single-word replacement.
 */
export const DUBROVNIK_PHRASE_MAPPINGS: Array<[RegExp, string]> = [
  // Geographic / Local prepositions
  [/\bu dubrovnik\b/gi, 'u Grad'],
  [/\bu dubrovniku\b/gi, 'u Gradu'],
  [/\biz dubrovnika\b/gi, 'iz Grada'],
  [/\bprema dubrovniku\b/gi, 'put Grada'],
  [/\bna stradun\b/gi, 'na placu'],
  [/\bna stradunu\b/gi, 'na placi'],
  [/\bsa straduna\b/gi, 's place'],
  [/\bu luku\b/gi, 'u Porat'],
  [/\bu luci\b/gi, 'u Portu'],
  [/\bna plažu\b/gi, 'na spjađu'],
  [/\bna plaži\b/gi, 'na spjađi'],

  // Greetings, Courtesies and Interjections
  [/\bkako si\b/gi, 'kako si mi'],
  [/\bdobar dan\b/gi, 'sluga van se'],
  [/\bdobro jutro\b/gi, 'dobro van jutro'],
  [/\blaku noć\b/gi, 'laku noć, u tišini Grada'],
  [/\bdoviđenja\b/gi, 'adio ti'],
  [/\bnema na čemu\b/gi, 'za ništa'],
  [/\bhvala lijepa\b/gi, 'fála van vele'],
  [/\bhvala puno\b/gi, 'fála vele'],
  [/\bmnogo hvala\b/gi, 'fála van vele'],
  [/\bnema veze\b/gi, 'ne mari'],
  [/\bšto radiš\b/gi, 'što činiš'],
  [/\bšto radi\b/gi, 'što čini'],
  [/\bšto rade\b/gi, 'što činu'],
  [/\bšto se događa\b/gi, 'što se intravenjaje'],
  [/\bšto je bilo\b/gi, 'što se pasalo'],
  [/\bostaviti na cjedilu\b/gi, 'ostavit pjantanog'],
  [/\bostavila ga je\b/gi, 'pjantala ga je'],
  [/\bostavio me je\b/gi, 'pjanto me je'],
  [/\bzaljubio se\b/gi, 'namurō se'],
  [/\bzaljubila se\b/gi, 'namurala se'],
  [/\bglavom bez obzira\b/gi, 'glavom bez obzīra'],
  [/\bu svakom pogledu\b/gi, 'u svakomu pogledu'],
  [/\bkorak po korak\b/gi, 'körāk pö korāk'],
  [/\bu jednom dahu\b/gi, 'u jednomu dahu'],
  [/\bjad i čemer\b/gi, 'jad i čemer'],
  [/\bgorak kao pelin\b/gi, 'grk ko čemer'],
];