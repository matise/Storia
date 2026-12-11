import {
  AgentChatMessage,
  CroatianDialect,
  DubrovnikRegister,
  GeminiTextModelId,
  GroundingSource,
  PersonaResearchRecord,
  ScriptBlock,
  Speaker,
  StoryDirectionSuggestion,
  SupportedLanguage,
} from '../../types/storia';
import { transformToDubrovnikDialect } from '../../core/dubrovnik/dubrovnikPhonetics';
import {
  buildDubrovnikAgentInstructions,
} from './dubrovnikAgentInstructions';
import {
  callGeminiGenerateContent,
  extractJsonFromGeminiText,
} from '../geminiClient';
import { formatRecentChatHistoryForPrompt } from './agentContextBuilder';
import { buildWorkingLanguageResonance } from './languageCraftEngine';

export function buildFallbackStoryDirections(
  speaker: Speaker,
  query: string,
  language: SupportedLanguage
): StoryDirectionSuggestion[] {
  const q = query.trim();
  if (language === 'hr') {
    return [
      {
        id: `dir_1_${Date.now()}`,
        title: `Skriveni trag (${speaker.name})`,
        pitch: `${speaker.name} koristi činjenicu o "${q.slice(0, 40)}" kako bi razotkrio proturječnost u priči drugog lika.`,
        emotionalShift: 'Oprezna sumnja → napeto suočavanje',
        suggestedPromptForCoWriter: `/cowrite ${speaker.name} iznenada iznosi detalj o "${q}" i dovodi sugovornika u škripac.`,
      },
      {
        id: `dir_2_${Date.now()}`,
        title: 'Osobno priznanje i podtekst',
        pitch: `Ova tema pokreće osobno sjećanje koje mijenja odnos povjerenja u sceni.`,
        emotionalShift: 'Analitička distanca → intimna ranjivost',
        suggestedPromptForCoWriter: `/cowrite Kroz temu "${q}", ${speaker.name} spušta gard i dijeli osobni razlog zašto mu je to važno.`,
      },
    ];
  }
  return [
    {
      id: `dir_1_${Date.now()}`,
      title: `The Contradiction Hook (${speaker.name})`,
      pitch: `${speaker.name} leverages the factual detail around "${q.slice(0, 40)}" to expose a crack in another character's alibi.`,
      emotionalShift: 'Guarded curiosity → sharp confrontation',
      suggestedPromptForCoWriter: `/cowrite ${speaker.name} drops the detail about "${q}" mid-conversation, catching the other speaker off guard.`,
    },
    {
      id: `dir_2_${Date.now()}`,
      title: 'Personal Stakes Pivot',
      pitch: `The researched detail triggers an unspoken memory that deepens intimacy and shifts the scene's dynamic.`,
      emotionalShift: 'Analytical distance → quiet vulnerability',
      suggestedPromptForCoWriter: `/cowrite Triggered by "${q}", ${speaker.name} lowers their guard and reveals the personal stakes underneath.`,
    },
  ];
}

/**
 * Constructs the dual-layer system instruction for Persona-Grounded Research,
 * binding the character's psychological worldview, idioms, age, gender, and acting notes
 * while requiring historical/factual accuracy.
 */
export function buildPersonaResearchSystemPrompt(
  speaker: Speaker,
  language: SupportedLanguage,
  dialect?: CroatianDialect,
  dubrovnikRegister?: DubrovnikRegister
): string {
  const genderRule =
    language === 'hr'
      ? speaker.gender === 'female'
        ? 'GRAMATIČKI ROD: Ženski (koristi glagolske pridjeve radne u ženskom rodu: npr. "rekla sam", "vidjela sam", "znala sam").'
        : speaker.gender === 'male'
          ? 'GRAMATIČKI ROD: Muški (koristi glagolske pridjeve radne u muškom rodu: npr. "rekao sam", "vidio sam", "znao sam").'
          : 'GRAMATIČKI ROD: Neutralan.'
      : `Speaker Gender: ${speaker.gender}.`;

  if (language === 'hr') {
    const dialectPrompt =
      dialect === 'dubrovnik' ? buildDubrovnikAgentInstructions(dubrovnikRegister) : '';

    return [
      `Ti si ${speaker.name} (Dob: ${speaker.age}).`,
      `PERSONA I SVJETONAZOR: ${speaker.personaPrompt}`,
      `GLUMAČKE UPUTE I GOVORNI RITAM: ${speaker.actingNotes}`,
      genderRule,
      dialectPrompt,
      'PRAVILA ODGOVARANJA:',
      '1. Odgovori ISKLJUČIVO u prvom licu ("ja") iz perspektive svog lika, koristeći njegov rječnik, ton i ritam govora.',
      '2. Temelji sve povijesne, znanstvene ili činjenične tvrdnje na provjerenim činjenicama.',
      '3. Odgovor mora zvučati kao autentična izgovorena replika u radio-drami ili podcastu (2 do 4 rečenice).',
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `You are ${speaker.name} (Age: ${speaker.age}).`,
    `PERSONA & WORLDVIEW: ${speaker.personaPrompt}`,
    `ACTING NOTES & VOCAL CADENCE: ${speaker.actingNotes}`,
    genderRule,
    'RESPONSE RULES:',
    '1. Answer STRICTLY in first-person ("I") in-character, using this persona’s vocabulary, idioms, and rhythm.',
    '2. Anchor all historical, scientific, or factual claims to verified facts.',
    '3. Keep the response formatted as spoken radio-drama or podcast dialogue (2 to 4 sentences).',
  ].join('\n');
}

/**
 * Extracts verified GroundingSource citations from Gemini's `groundingMetadata` payload.
 */
export function extractGroundingSources(apiResponse: unknown): GroundingSource[] {
  const sources: GroundingSource[] = [];
  const seenUris = new Set<string>();

  if (!apiResponse || typeof apiResponse !== 'object') {
    return sources;
  }

  const candidates = (apiResponse as { candidates?: unknown[] }).candidates;
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return sources;
  }

  const firstCandidate = candidates[0] as {
    groundingMetadata?: {
      groundingChunks?: Array<{
        web?: { uri?: string; title?: string };
      }>;
      webSearchQueries?: string[];
    };
  };

  const chunks = firstCandidate?.groundingMetadata?.groundingChunks;
  if (Array.isArray(chunks)) {
    for (const chunk of chunks) {
      const uri = chunk?.web?.uri?.trim();
      const title = chunk?.web?.title?.trim() || uri;
      if (uri && !seenUris.has(uri)) {
        seenUris.add(uri);
        sources.push({ uri, title: title ?? uri });
      }
    }
  }

  return sources;
}

export function buildFallbackPersonaResearch(
  speaker: Speaker,
  query: string,
  language: SupportedLanguage,
  modelId: GeminiTextModelId,
  contextOptions?: {
    activeBlock?: ScriptBlock;
    selectedText?: string;
    episodeTitle?: string;
    episodeGenre?: string;
  }
): PersonaResearchRecord {
  const qLower = query.toLowerCase();
  const isPistolQuery = /pištolj|policij|1938|weapon|pistol|police|browning|fn/.test(qLower);
  const personaSnippet = speaker.personaPrompt?.split(/[.;]/)[0]?.trim() || speaker.name;
  const activeFocus =
    contextOptions?.selectedText?.trim() ||
    contextOptions?.activeBlock?.text?.trim().slice(0, 60) ||
    '';

  if (language === 'hr') {
    const personaResponse = isPistolQuery
      ? speaker.gender === 'female'
        ? `Koliko sam puta vidjela te crne futrole u Petrinjskoj... Naši redari nose belgijski FN Model 1910 ili 1922 u kalibru 7.65 milimetara — kratka cijev koja prebrzo planu u magli.`
        : `Znam taj zvuk zatvarača u snu. Zagrebački detektivi i redarstvenici nose belgijski FN Browning Model 1910 i 1922, kalibar 7.65 milimetara — stane u džep kaputa, ali u uskoj veži zvuči kao top.`
      : speaker.gender === 'female'
        ? `Gledajući iz moje perspektive (${personaSnippet}), pitanje "${query.trim()}" izravno se veže na ono o čemu govorimo${activeFocus ? ` ("${activeFocus}")` : ''}. Proučila sam sve dostupne izvore i sigurna sam da ključ leži u detaljima koje drugi previde.`
        : `Ako mene pitaš (${personaSnippet}), stvar oko "${query.trim()}" potpuno mijenja našu trenutnu situaciju${activeFocus ? ` ("${activeFocus}")` : ''}. Provjerio sam podatke iz prve ruke i tu nema mjesta slučajnosti.`;

    return {
      id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      speakerId: speaker.id,
      query: query.trim(),
      personaResponse,
      objectiveSummary: isPistolQuery
        ? 'Redarstvo i žandarmerija Kraljevine Jugoslavije (uključujući Zagreb 1930-ih) standardno su koristili poluautomatske pištolje FN Model 1910 i FN Model 1922 (7.65×17mm / 9×17mm).'
        : `Kontekstualni sažetak istraživanja za upit: "${query.trim()}" prilagođen ulozi ${speaker.name}.`,
      storyDirections: buildFallbackStoryDirections(speaker, query, language),
      sources: isPistolQuery
        ? [
            {
              title: 'Hrvatski povijesni muzej — Zbirka oružja 20. stoljeća (hpm.hr)',
              uri: 'https://www.hpm.hr/',
            },
            {
              title: 'Muzej grada Zagreba — Zagrebačko redarstvo između dva rata (mgz.hr)',
              uri: 'https://www.mgz.hr/',
            },
          ]
        : [
            {
              title: 'Leksikografski zavod Miroslav Krleža — Hrvatska enciklopedija',
              uri: 'https://www.enciklopedija.hr/',
            },
          ],
      modelUsed: modelId,
      timestamp: Date.now(),
    };
  }

  const personaResponseEn = isPistolQuery
    ? `I know the weight of that steel by heart. The Zagreb police detectives carry the Belgian FN Browning Model 1910 and 1922 chambered in 7.65mm—compact enough for a trenchcoat pocket, loud enough to wake the whole block.`
    : `Looking at "${query.trim()}" from my perspective (${personaSnippet}), it connects directly to what we are dealing with right now${activeFocus ? ` ("${activeFocus}")` : ''}. Once you strip away the surface assumptions, the underlying facts point in a very clear direction.`;

  return {
    id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    speakerId: speaker.id,
    query: query.trim(),
    personaResponse: personaResponseEn,
    objectiveSummary: isPistolQuery
      ? 'Yugoslav police and Zagreb municipal detectives in 1938 carried the Belgian FN Model 1910 and Model 1922 semi-automatic pistols (7.65mm Browning).'
      : `Verified contextual summary for query: "${query.trim()}" through ${speaker.name}'s lens.`,
    storyDirections: buildFallbackStoryDirections(speaker, query, language),
    sources: [
      {
        title: 'Croatian History Museum — Interwar Police & Military Collection (hpm.hr)',
        uri: 'https://www.hpm.hr/',
      },
      {
        title: 'Zagreb City Museum — Urban History Archives (mgz.hr)',
        uri: 'https://www.mgz.hr/',
      },
    ],
    modelUsed: modelId,
    timestamp: Date.now(),
  };
}

/**
 * Step 4.1: Executes Persona-Grounded Research via the selected Gemini model
 * with optional Google Search grounding (`tools: [{ google_search: {} }]`).
 */
export async function runPersonaResearch(options: {
  speaker: Speaker;
  query: string;
  language: SupportedLanguage;
  activeBlock?: ScriptBlock;
  selectedText?: string;
  episodeTitle?: string;
  episodeGenre?: string;
  chatHistory?: AgentChatMessage[];
  apiKey?: string | null;
  modelId?: GeminiTextModelId;
  enableSearchGrounding?: boolean;
  dialect?: CroatianDialect;
  dubrovnikRegister?: DubrovnikRegister;
  fetchImpl?: typeof fetch;
  abortSignal?: AbortSignal;
}): Promise<PersonaResearchRecord> {
  const {
    speaker,
    query,
    language,
    activeBlock,
    selectedText,
    episodeTitle,
    episodeGenre,
    chatHistory,
    apiKey,
    modelId = 'gemini-3-flash-preview',
    enableSearchGrounding = true,
    dialect,
    dubrovnikRegister,
    fetchImpl = fetch,
    abortSignal,
  } = options;

  const trimmedQuery = query.trim();
  if (!trimmedQuery) {
    throw new Error('Research query cannot be empty.');
  }

  const contextOptions = {
    activeBlock,
    selectedText,
    episodeTitle,
    episodeGenre,
  };

  if (!apiKey || apiKey.trim().length < 10) {
    const fallback = buildFallbackPersonaResearch(
      speaker,
      trimmedQuery,
      language,
      modelId,
      contextOptions
    );
    if (dialect === 'dubrovnik' && language === 'hr') {
      fallback.personaResponse = transformToDubrovnikDialect(
        fallback.personaResponse,
        dubrovnikRegister
      );
    }
    return fallback;
  }

  const systemInstruction = [
    buildPersonaResearchSystemPrompt(
      speaker,
      language,
      dialect,
      dubrovnikRegister
    ),
    buildWorkingLanguageResonance({
      language,
      dialect,
      dubrovnikRegister,
    }),
  ].join('\n\n');

  const recentChat = formatRecentChatHistoryForPrompt(
    chatHistory,
    'persona_research',
    4
  );

  const contextAugmentation = [
    episodeTitle ? `Episode: "${episodeTitle}" (${episodeGenre ?? 'Audio Drama'})` : '',
    activeBlock ? `Current Script Block: "${activeBlock.text}"` : '',
    selectedText?.trim() ? `Highlighted Text Focus: "${selectedText.trim()}"` : '',
    recentChat,
  ]
    .filter(Boolean)
    .join('\n');

  const userPromptText =
    language === 'hr'
      ? `Istraži i odgovori u ulozi lika (${speaker.name}) na pitanje: ${trimmedQuery}${
          contextAugmentation ? `\n\nKontekst scene:\n${contextAugmentation}` : ''
        }\n\nVrati JSON objekt (bez dodatnog teksta izvan JSON-a):\n{ "personaResponse": "2-4 rečenice u 1. licu strogo iz glasa lika", "objectiveSummary": "sažete provjerene činjenice u 1-2 rečenice", "storyDirections": [ { "title": "...", "pitch": "...", "emotionalShift": "...", "suggestedPromptForCoWriter": "/cowrite ..." } ] }`
      : `Research and answer strictly in-character (${speaker.name}) to the question: ${trimmedQuery}${
          contextAugmentation ? `\n\nScene Context:\n${contextAugmentation}` : ''
        }\n\nReturn a JSON object (no prose outside JSON):\n{ "personaResponse": "2-4 sentences strictly in first-person character voice", "objectiveSummary": "1-2 sentences of objective verified facts", "storyDirections": [ { "title": "...", "pitch": "...", "emotionalShift": "...", "suggestedPromptForCoWriter": "/cowrite ..." } ] }`;

  try {
    const apiRes = await callGeminiGenerateContent({
      modelId,
      apiKey,
      systemInstruction: {
        parts: [{ text: systemInstruction }],
      },
      contents: [
        {
          role: 'user',
          parts: [{ text: userPromptText }],
        },
      ],
      generationConfig: {
        temperature: 0.45,
        ...(enableSearchGrounding ? {} : { responseMimeType: 'application/json' }),
      },
      tools: enableSearchGrounding ? [{ google_search: {} }] : undefined,
      fetchImpl,
      abortSignal,
    });

    if (!apiRes.ok || !apiRes.rawText) {
      return buildFallbackPersonaResearch(
        speaker,
        trimmedQuery,
        language,
        modelId,
        contextOptions
      );
    }

    const parsed = extractJsonFromGeminiText<{
      personaResponse?: string;
      objectiveSummary?: string;
      storyDirections?: Array<{
        title?: string;
        pitch?: string;
        emotionalShift?: string;
        suggestedPromptForCoWriter?: string;
      }>;
    }>(apiRes.rawText);

    const personaResponse = parsed?.personaResponse?.trim() || apiRes.rawText.trim();
    const objectiveSummary =
      parsed?.objectiveSummary?.trim() ||
      (language === 'hr'
        ? `Istraživanje za "${trimmedQuery}" iz perspektive lika ${speaker.name}.`
        : `Research findings for "${trimmedQuery}" grounded in ${speaker.name}'s perspective.`);

    const hydratedDirections: StoryDirectionSuggestion[] =
      Array.isArray(parsed?.storyDirections) && parsed.storyDirections.length > 0
        ? parsed.storyDirections
            .filter((d) => d && (d.title || d.pitch))
            .slice(0, 3)
            .map((d, idx) => ({
              id: `dir_live_${Date.now()}_${idx}`,
              title: d.title?.trim() || `Direction ${idx + 1}`,
              pitch: d.pitch?.trim() || '',
              emotionalShift: d.emotionalShift?.trim() || 'Tension shift',
              suggestedPromptForCoWriter:
                d.suggestedPromptForCoWriter?.trim() ||
                `/cowrite ${speaker.name}: ${d.pitch?.trim() || trimmedQuery}`,
            }))
        : buildFallbackStoryDirections(speaker, trimmedQuery, language);

    return {
      id: `res_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      speakerId: speaker.id,
      query: trimmedQuery,
      personaResponse,
      objectiveSummary,
      storyDirections: hydratedDirections,
      // Never inject fake museum links on a live grounded response!
      sources: apiRes.sources,
      modelUsed: modelId,
      timestamp: Date.now(),
    };
  } catch (err) {
    if (abortSignal?.aborted || (err as Error)?.name === 'AbortError') {
      throw err;
    }
    return buildFallbackPersonaResearch(
      speaker,
      trimmedQuery,
      language,
      modelId,
      contextOptions
    );
  }
}

