import {
  GeminiTextModelId,
  Project,
  ScriptBlock,
  SfxCategoryPreset,
  SupportedLanguage,
} from '../../types/storia';
import {
  callGeminiGenerateContent,
  extractJsonFromGeminiText,
  GeminiTokenUsage,
} from '../geminiClient';
import { buildNarrativeTree, findSceneForBlock } from './narrativeTreeEngine';

export interface SfxDesignProposal {
  position: 'before' | 'after';
  text: string;
  sfxPrompt: string;
  sfxNegativePrompt: string;
  sfxCategory: SfxCategoryPreset;
  sfxDurationSec: number;
  sfxIntensity: number;
  directorNotes: string;
  pauseAfterMs: number;
  rationale: string;
  executionSource: 'gemini_live' | 'local_fallback';
  modelUsed?: string;
  fallbackReason?: string;
  tokenUsage?: GeminiTokenUsage;
}

const VALID_SFX_CATEGORIES: ReadonlySet<SfxCategoryPreset> = new Set([
  'auto',
  'tram_rail',
  'footsteps',
  'weather_rain',
  'wind_storm',
  'thunder',
  'door_creak',
  'impact_knock',
  'cinematic_drone',
  'radio_static',
  'custom_upload',
]);

function inferLocalSfxCategory(text: string): SfxCategoryPreset {
  const lower = text.toLowerCase();
  if (/tram|tračnic|rail|train/.test(lower)) return 'tram_rail';
  if (/footstep|korac|walk|boot|stone\s+step/.test(lower)) return 'footsteps';
  if (/rain|kiš|pljusak|drizzle|storm\s+water/.test(lower)) return 'weather_rain';
  if (/wind|vjetar|bura|jugo|gale|gust/.test(lower)) return 'wind_storm';
  if (/thunder|grmljav|lightning|munj/.test(lower)) return 'thunder';
  if (/door|vrat|hinge|škrip|latch|lock/.test(lower)) return 'door_creak';
  if (/knock|kucan|slam|impact|hit|udar/.test(lower)) return 'impact_knock';
  if (/radio|static|šum|signal|telemetr|intercom|comms/.test(lower)) return 'radio_static';
  if (/drone|hum|ambien|jingle|music|glazb|pulse|swell/.test(lower)) return 'cinematic_drone';
  return 'auto';
}

export function buildFallbackSfxDesign(options: {
  instruction: string;
  language: SupportedLanguage;
  sceneAcousticSetting?: string;
}): SfxDesignProposal {
  const { instruction, language, sceneAcousticSetting } = options;
  const isHr = language === 'hr';
  const cleaned = instruction.replace(/^\/sfx\s*/i, '').trim();
  const lower = cleaned.toLowerCase();
  const position: 'before' | 'after' = /\b(before|prije|ispred)\b/i.test(lower)
    ? 'before'
    : 'after';

  const description =
    cleaned ||
    sceneAcousticSetting ||
    (isHr
      ? 'Atmosferski prijelaz — suptilan šum prostora i udaljeni koraci po kamenu'
      : 'Atmospheric acoustic transition — subtle room tone and distant footsteps on stone');

  const category = inferLocalSfxCategory(description);

  return {
    position,
    text: description,
    sfxPrompt: `Cinematic broadcast foley sound effect: ${description}, crisp stereo spatial imaging, clean recording`,
    sfxNegativePrompt: 'speech, vocals, distortion, harsh clipping, low quality',
    sfxCategory: category,
    sfxDurationSec: category === 'impact_knock' || category === 'door_creak' ? 2.2 : 4.0,
    sfxIntensity: 0.72,
    directorNotes: isHr ? 'prostorni stereo foley / spatial cue' : 'spatial stereo foley cue',
    pauseAfterMs: 380,
    rationale: isHr
      ? `Postavljen akustički zvučni efekt (${category}) ${position === 'before' ? 'prije' : 'nakon'} aktivnog bloka.`
      : `Staged acoustic SFX (${category}) ${position} the active block.`,
    executionSource: 'local_fallback',
  };
}

/**
 * Live Gemini-powered SFX & Acoustic Staging Director (with Story Tree scene awareness).
 */
export async function designSfxCueWithAi(options: {
  project: Project;
  activeBlock?: ScriptBlock;
  beforeNeighbors?: ScriptBlock[];
  afterNeighbors?: ScriptBlock[];
  instruction: string;
  apiKey?: string | null;
  modelId?: GeminiTextModelId;
  fetchImpl?: typeof fetch;
  abortSignal?: AbortSignal;
}): Promise<SfxDesignProposal> {
  const {
    project,
    activeBlock,
    beforeNeighbors = [],
    afterNeighbors = [],
    instruction,
    apiKey,
    modelId = project.aiSettings.textModel,
    fetchImpl = typeof fetch !== 'undefined' ? fetch : undefined,
    abortSignal,
  } = options;

  const tree = buildNarrativeTree(project);
  const scene = findSceneForBlock(tree, activeBlock?.id);
  const fallback = buildFallbackSfxDesign({
    instruction,
    language: project.defaultLanguage,
    sceneAcousticSetting: scene?.acousticSetting,
  });

  if (!apiKey || apiKey.trim().length < 10 || !fetchImpl) {
    return {
      ...fallback,
      fallbackReason: 'No Gemini API key configured',
    };
  }

  const isHr = project.defaultLanguage === 'hr';
  const prompt = [
    `You are an elite Audio Drama Foley & Soundscape Director designing a tactile sound_effect block for Storia.`,
    `Episode: "${project.title}" | Genre: ${project.metadata?.genre ?? 'Audio Drama'} | Tone: ${tree.toneSpectrum.primary}`,
    scene ? `Active Scene: "${scene.title}" | Acoustic Space: ${scene.acousticSetting} | Emotional Arc: ${scene.emotionalArc}` : '',
    beforeNeighbors.length > 0
      ? `BEFORE:\n${beforeNeighbors.slice(-2).map((b) => `[${b.type}] "${b.text}"`).join('\n')}`
      : '',
    activeBlock ? `ACTIVE BLOCK: [${activeBlock.type}] "${activeBlock.text}" (${activeBlock.directorNotes || 'neutral'})` : '',
    afterNeighbors.length > 0
      ? `AFTER:\n${afterNeighbors.slice(0, 2).map((b) => `[${b.type}] "${b.text}"`).join('\n')}`
      : '',
    `USER REQUEST: "${instruction.trim() || 'Design the most dramatically evocative atmospheric SFX cue for this moment.'}"`,
    `Language for script "text" & "directorNotes": ${isHr ? 'Croatian (Hrvatski)' : 'English'}.`,
    `Language for "sfxPrompt" (diffusion audio generator prompt): ALWAYS vivid English audio engineering description.`,
    `Valid sfxCategory values: "auto" | "tram_rail" | "footsteps" | "weather_rain" | "wind_storm" | "thunder" | "door_creak" | "impact_knock" | "cinematic_drone" | "radio_static".`,
    `Return ONLY valid JSON:`,
    `{`,
    `  "position": "before" | "after",`,
    `  "text": "Concise vivid script description of the sound effect",`,
    `  "sfxPrompt": "Rich English audio diffusion prompt describing texture, space, distance, and dynamics",`,
    `  "sfxNegativePrompt": "speech, vocals, distortion, mud",`,
    `  "sfxCategory": "...",`,
    `  "sfxDurationSec": 1.5..8.0,`,
    `  "sfxIntensity": 0.3..0.95,`,
    `  "directorNotes": "Stereo staging / proximity note",`,
    `  "pauseAfterMs": 200..800,`,
    `  "rationale": "1 sentence explaining why this sound elevates the scene"`,
    `}`,
  ]
    .filter(Boolean)
    .join('\n\n');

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
    return {
      ...fallback,
      fallbackReason: apiRes.errorMessage || `Gemini API failed (${apiRes.errorCode})`,
    };
  }

  const parsed = extractJsonFromGeminiText<Partial<SfxDesignProposal>>(apiRes.rawText);
  if (!parsed || typeof parsed.text !== 'string' || !parsed.text.trim()) {
    return {
      ...fallback,
      tokenUsage: apiRes.usage,
      fallbackReason: 'Invalid SFX design JSON response',
    };
  }

  const rawCat = String(parsed.sfxCategory ?? fallback.sfxCategory) as SfxCategoryPreset;
  const sfxCategory: SfxCategoryPreset = VALID_SFX_CATEGORIES.has(rawCat)
    ? rawCat
    : fallback.sfxCategory;

  return {
    position: parsed.position === 'before' ? 'before' : parsed.position === 'after' ? 'after' : fallback.position,
    text: parsed.text.trim(),
    sfxPrompt: parsed.sfxPrompt?.trim() || fallback.sfxPrompt,
    sfxNegativePrompt: parsed.sfxNegativePrompt?.trim() || fallback.sfxNegativePrompt,
    sfxCategory,
    sfxDurationSec: Math.max(0.8, Math.min(15, Number(parsed.sfxDurationSec) || fallback.sfxDurationSec)),
    sfxIntensity: Math.max(0.15, Math.min(1.0, Number(parsed.sfxIntensity) || fallback.sfxIntensity)),
    directorNotes: parsed.directorNotes?.trim() || fallback.directorNotes,
    pauseAfterMs: Math.max(100, Math.min(2000, Math.round(Number(parsed.pauseAfterMs) || fallback.pauseAfterMs))),
    rationale: parsed.rationale?.trim() || fallback.rationale,
    executionSource: 'gemini_live',
    modelUsed: modelId,
    tokenUsage: apiRes.usage,
  };
}
