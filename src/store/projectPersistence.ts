import {
  AppSettings,
  Project,
  createDefaultMainAuxBus,
  normalizeGeminiVoiceName,
} from '../types/storia';
import {
  AGENT_COMPARTMENT_ORDER,
  AgentConversation,
  AgentTurnMessage,
  createDefaultConversation,
  legacyModeToCompartment,
} from '../types/agent';
import {
  createInitialProjectLibrary,
} from '../i18n/sampleProject';
import { recalculateProjectTimeline } from '../core/pacing/pacingCalculator';
import { createLogger } from '../core/logging';

const log = createLogger('store:persistence');

export const PROJECT_STORAGE_KEY = 'storia_active_project_v1';
export const PROJECTS_LIBRARY_STORAGE_KEY = 'storia_projects_library_v1';
export const SETTINGS_STORAGE_KEY = 'storia_app_settings_v1';

export function migrateOrHydrateAgentConversations(parsed: Project): AgentConversation[] {
  const existing = Array.isArray(parsed.agentConversations)
    ? parsed.agentConversations
    : [];
  const next: AgentConversation[] = [...existing];

  // Ensure every compartment has at least one conversation
  for (const comp of AGENT_COMPARTMENT_ORDER) {
    if (!next.some((c) => c.compartmentId === comp)) {
      next.push(createDefaultConversation(comp, parsed.defaultLanguage ?? 'hr'));
    }
  }

  // Migrate legacy flat chatHistory into compartment conversations when no messages exist yet
  const legacyHistory = Array.isArray(parsed.chatHistory) ? parsed.chatHistory : [];
  if (existing.length === 0 && legacyHistory.length > 0) {
    for (const legacyMsg of legacyHistory) {
      const compId = legacyModeToCompartment(legacyMsg.agentMode);
      const targetConv = next.find((c) => c.compartmentId === compId);
      if (targetConv) {
        const migrated: AgentTurnMessage = {
          id: legacyMsg.id,
          role: legacyMsg.role,
          compartmentId: compId,
          content: legacyMsg.content,
          timestamp: legacyMsg.timestamp,
          toolActions: legacyMsg.toolActions,
          sources: legacyMsg.sources,
        };
        targetConv.messages.push(migrated);
        targetConv.updatedAt = Math.max(targetConv.updatedAt, legacyMsg.timestamp);
      }
    }
  }

  return next;
}

export function hydrateProjectTimeline(parsed: Project): Project {
  const sanitizedSpeakers = Array.isArray(parsed.speakers)
    ? parsed.speakers.map((s) => ({
        ...s,
        voice: {
          ...s.voice,
          baseVoice: normalizeGeminiVoiceName(s.voice?.baseVoice, s.gender),
        },
      }))
    : [];

  const sanitizedBlocks = Array.isArray(parsed.blocks)
    ? parsed.blocks.map((b) => ({
        ...b,
        ttsStatus:
          b.ttsStatus === 'rendering'
            ? b.generatedAudioUrl
              ? ('ok' as const)
              : ('stale' as const)
            : b.ttsStatus,
        lastTtsError: undefined,
        ttsProgressLabel: undefined,
      }))
    : [];

  const { blocks } = recalculateProjectTimeline(
    sanitizedBlocks,
    sanitizedSpeakers,
    parsed.metadata?.targetWpm ?? 140
  );
  const auxBusses =
    parsed.auxBusses && parsed.auxBusses.length > 0
      ? parsed.auxBusses
      : [createDefaultMainAuxBus()];
  const agentConversations = migrateOrHydrateAgentConversations(parsed);
  return {
    ...parsed,
    speakers: sanitizedSpeakers,
    blocks,
    auxBusses,
    agentConversations,
  };
}

export function loadInitialProjectsLibrary(): Project[] {
  try {
    const rawLib = localStorage.getItem(PROJECTS_LIBRARY_STORAGE_KEY);
    if (rawLib) {
      const parsedList = JSON.parse(rawLib) as Project[];
      if (Array.isArray(parsedList) && parsedList.length > 0) {
        const hydrated = parsedList
          .filter((p) => p && p.id && Array.isArray(p.blocks) && Array.isArray(p.speakers))
          .map(hydrateProjectTimeline);
        log.debug('Loaded projects library from localStorage', { count: hydrated.length });
        return hydrated;
      }
    }
  } catch (err) {
    log.warn('Failed to load projects library from localStorage; falling back to sample library', err);
  }
  return createInitialProjectLibrary();
}

export function createEmptyPlaceholderProject(): Project {
  return {
    id: 'empty_library_placeholder',
    title: 'No Episode Loaded',
    description: '',
    defaultLanguage: 'hr',
    dialect: 'standard',
    dubrovnikRegister: 'contemporary',
    speakers: [],
    blocks: [],
    researchNotebook: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    metadata: {
      author: '',
      genre: '',
      targetWpm: 140,
    },
    audioConfig: {
      sampleRate: 48000,
      bitDepth: 24,
      dither: 'tpdf',
      targetLufs: -16,
      truePeakLimitDb: -1,
    },
    aiSettings: {
      textModel: 'gemini-2.5-flash',
      ttsModel: 'gemini-2.5-flash-preview-tts',
      ttsProvider: 'gemini_tts',
      enableSearchGrounding: true,
      temperature: 0.7,
      audioOutputFormat: 'pcm_48khz',
    },
    auxBusses: [createDefaultMainAuxBus()],
  };
}

export function loadInitialProject(library: Project[]): Project {
  try {
    const raw = localStorage.getItem(PROJECT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Project;
      if (parsed && parsed.id && Array.isArray(parsed.blocks) && Array.isArray(parsed.speakers)) {
        return hydrateProjectTimeline(parsed);
      }
    }
  } catch {
    // Fallback to first project in library
  }
  return library[0] ?? createEmptyPlaceholderProject();
}

export function loadInitialSettings(defaultProjectId: string): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppSettings;
      if (parsed && (parsed.uiLanguage === 'en' || parsed.uiLanguage === 'hr')) {
        return parsed;
      }
    }
  } catch {
    // Fallback to default settings
  }
  return {
    uiLanguage: 'en',
    theme: 'dark',
    uiProfile: 'auto',
    activeProjectId: defaultProjectId,
    audioBufferSize: 128,
  };
}

function sanitizeContextBlocksForStorage(
  blocks: import('../types/agent').ChatContextBlock[] | undefined
): import('../types/agent').ChatContextBlock[] | undefined {
  if (!Array.isArray(blocks)) return blocks;
  return blocks.map((blk) => {
    if (blk.type !== 'attachment' || !blk.payload.attachment) return blk;
    const { dataUrl: _omitDataUrl, textContent, ...restAtt } = blk.payload.attachment;
    return {
      ...blk,
      payload: {
        ...blk.payload,
        attachment: {
          ...restAtt,
          textContent: textContent ? textContent.slice(0, 8000) : undefined,
        },
      },
    };
  });
}

export function stripPeaksForStorage(project: Project): Project {
  return {
    ...project,
    blocks: project.blocks.map(
      ({
        waveformPeaks: _wp,
        lastTtsError: _err,
        ttsProgressLabel: _prog,
        ...rest
      }) => ({
        ...rest,
        ttsStatus:
          rest.ttsStatus === 'rendering'
            ? rest.generatedAudioUrl
              ? ('ok' as const)
              : ('stale' as const)
            : rest.ttsStatus,
      })
    ),
    agentConversations: project.agentConversations?.map((conv) => ({
      ...conv,
      contextBlocks: sanitizeContextBlocksForStorage(conv.contextBlocks) ?? [],
      messages: conv.messages.map((m) => ({
        ...m,
        attachedContextBlocks: sanitizeContextBlocksForStorage(
          m.attachedContextBlocks
        ),
      })),
    })),
  };
}

export function persistProject(project: Project, library?: Project[]): Project[] {
  const nextLib = library
    ? library.some((p) => p.id === project.id)
      ? library.map((p) => (p.id === project.id ? project : p))
      : [project, ...library]
    : undefined;

  try {
    localStorage.setItem(
      PROJECT_STORAGE_KEY,
      JSON.stringify(stripPeaksForStorage(project))
    );
    if (nextLib) {
      localStorage.setItem(
        PROJECTS_LIBRARY_STORAGE_KEY,
        JSON.stringify(nextLib.map(stripPeaksForStorage))
      );
    }
    log.verbose('Persisted project snapshot', {
      projectId: project.id,
      blockCount: project.blocks.length,
      libraryCount: nextLib?.length,
    });
  } catch (err) {
    log.warn('Failed to persist project to localStorage (quota or restricted env)', err, {
      projectId: project.id,
    });
  }

  return nextLib ?? [project];
}

export function persistSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

