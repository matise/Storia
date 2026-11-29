import {
  AgentCompartmentId,
  AgentContextEnvelope,
  AgentConversation,
  AgentOperationCard,
  AgentSkillId,
  compartmentToLegacyMode,
  DirectorPlanStep,
  ExecutionPlanCardData,
  SkillExecutionResult,
} from '../../types/agent';
import {
  AgentToolAction,
  GeminiTextModelId,
  Project,
  ScriptTextSelection,
} from '../../types/storia';
import {
  buildDubrovnikAgentInstructions,
} from './dubrovnikAgentInstructions';
import {
  callGeminiGenerateContent,
  extractJsonFromGeminiText,
} from '../geminiClient';
import {
  buildAgentContextEnvelope,
} from './agentContextBuilder';
import {
  buildSkillCatalogPrompt,
  getSkillById,
  resolveSlashCommand,
} from './skills/skillRegistry';
import { buildLocalRoleMasterChatTurn } from './studioChatAgent';
import { SkillRuntimeOptions } from '../../types/agent';

export interface UnifiedAgentTurnOptions {
  userMessage: string;
  compartmentId: AgentCompartmentId;
  project: Project;
  conversation: AgentConversation;
  selectedBlockId?: string | null;
  selectedBlockIds?: string[];
  selectedTextRange?: ScriptTextSelection | null;
  apiKey?: string | null;
  modelId?: GeminiTextModelId;
  fetchImpl?: typeof fetch;
  abortSignal?: AbortSignal;
}

function isMultiStepOrPlanRequest(message: string): boolean {
  const lower = message.toLowerCase();
  const hasExplicitPlan = /\b(plan|planiraj|strategij|workflow|korak po korak|step by step|audit|revizij|cijela epizoda|whole episode|full script|sve blokove)\b/i.test(
    lower
  );
  const intentCount = [
    /\b(polish|tighten|shorten|skrati|ispoliraj|ritam|cadence)\b/i.test(lower),
    /\b(dubrovnik|dubrovačk|translate|prevedi|adapt|prilagodi)\b/i.test(lower),
    /\b(sfx|sound|zvuk|rain|wind|bura|korac|door)\b/i.test(lower),
    /\b(beat|continue|nastavi|write|napiši|scenu|story|prič)\b/i.test(lower),
    /\b(research|istraži|fact|činjenic|povijes)\b/i.test(lower),
    /\b(dsp|voice|reverb|eq|glas|cast|uloge)\b/i.test(lower),
  ].filter(Boolean).length;
  return hasExplicitPlan || intentCount >= 2;
}

function buildLocalDirectorPlan(
  ctx: AgentContextEnvelope,
  instruction: string
): ExecutionPlanCardData {
  const lower = instruction.toLowerCase();
  const isHr = ctx.language === 'hr';
  const targetBlockIds =
    ctx.selectedBlocks.length > 0
      ? ctx.selectedBlocks.map((b) => b.id)
      : ctx.project.blocks.map((b) => b.id);
  const steps: DirectorPlanStep[] = [];

  if (/\b(research|istraži|fact|činjenic|povijes)\b/i.test(lower)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: isHr ? 'Istraživanje činjenica kroz perspektivu lika' : 'Persona-grounded fact research',
      skillId: 'persona_research',
      instruction,
      targetBlockIds,
      status: 'pending',
    });
  }

  if (/\b(beat|continue|nastavi|write|napiši|scenu|story|prič)\b/i.test(lower)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: isHr ? 'Generiranje dramskog nastavka (Co-Writer)' : 'Draft narrative continuation (Co-Writer)',
      skillId: 'scene_cowriter',
      instruction,
      targetBlockIds,
      status: 'pending',
    });
  }

  if (/\b(polish|tighten|shorten|skrati|ispoliraj|ritam|cadence|audit|revizij)\b/i.test(lower)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: isHr
        ? `Skupno poliranje ritma (${targetBlockIds.length} blokova)`
        : `Batch cadence polish (${targetBlockIds.length} blocks)`,
      skillId: 'script_doctor',
      instruction,
      targetBlockIds,
      status: 'pending',
    });
  }

  if (/\b(dubrovnik|dubrovačk|raguz)\b/i.test(lower)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: isHr ? 'Primjena dubrovačkog govora' : 'Apply Dubrovnik dialect',
      skillId: 'dubrovnik_dialect',
      instruction,
      targetBlockIds,
      status: 'pending',
    });
  } else if (/\b(translate|prevedi|adapt|prilagodi|english|englesk|croatian|hrvatsk)\b/i.test(lower)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: isHr ? 'Dvojezična kulturološka adaptacija' : 'Bilingual cultural adaptation',
      skillId: 'bilingual_adapter',
      instruction,
      targetBlockIds,
      status: 'pending',
    });
  }

  if (/\b(sfx|sound|zvuk|rain|wind|bura|korac|door)\b/i.test(lower)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: isHr ? 'Umetanje atmosferskog zvučnog efekta (SFX)' : 'Insert atmospheric sound effect (SFX)',
      skillId: 'sfx_director',
      instruction,
      targetBlockIds: targetBlockIds.slice(0, 1),
      status: 'pending',
    });
  }

  if (/\b(dsp|voice|reverb|eq|glas)\b/i.test(lower)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: isHr ? 'Podešavanje glasa i DSP lanca' : 'Tune speaker voice & DSP stack',
      skillId: 'speaker_dsp_designer',
      instruction,
      targetSpeakerIds: ctx.focusedSpeakers.map((s) => s.id),
      status: 'pending',
    });
  }

  if (steps.length === 0) {
    steps.push(
      {
        id: 'step_1',
        title: isHr
          ? `Revizija i poliranje ritma (${targetBlockIds.length} blokova)`
          : `Audit & polish pacing (${targetBlockIds.length} blocks)`,
        skillId: 'script_doctor',
        instruction,
        targetBlockIds,
        status: 'pending',
      },
      {
        id: 'step_2',
        title: isHr ? 'Predlaganje idućeg dramskog koraka' : 'Propose next dramatic beat',
        skillId: 'scene_cowriter',
        instruction,
        targetBlockIds,
        status: 'pending',
      }
    );
  }

  return {
    goal: instruction,
    rationale: isHr
      ? `Studio Redatelj je razložio tvoj zahtjev na ${steps.length} koordinirana koraka nad ${targetBlockIds.length} blokova koristeći registrirane vještine.`
      : `Studio Director broke your goal into ${steps.length} coordinated skill steps across ${targetBlockIds.length} block(s).`,
    steps,
  };
}

export function buildUnifiedSystemPrompt(ctx: AgentContextEnvelope): string {
  const isHr = ctx.language === 'hr';
  const compartmentPersona = (() => {
    switch (ctx.compartmentId) {
      case 'studio_director':
        return isHr
          ? 'Ti si Glavni Redatelj i Sustavni Planer Studija Storia (Studio Director). Imaš pregled cijele epizode, svih govornika, DSP lanaca i svih registriranih vještina. Koordiniraš rad Co-Writera, Doktora, Adaptera, Istraživača i DSP Arhitekta nad cijelim skupom podataka.'
          : 'You are the Master Studio Director & System-Level Planner for Storia. You have full visibility over the entire episode dataset, cast, DSP stacks, and every registered skill. You orchestrate Co-Writer, Script Doctor, Bilingual Adapter, Persona Researcher, and Cast/DSP Architect skills.';
      case 'cowriter':
        return isHr
          ? 'Ti si Ko-Scenarist Studija Storia s punim uvidom u cijeli scenarij i ostale vještine sustava.'
          : 'You are the Storia Co-Writer with full dataset visibility and cross-skill awareness.';
      case 'dialogue_doctor':
        return isHr
          ? 'Ti si Dijaloški Doktor Studija Storia — poliraš pojedinačne fraze, više označenih blokova ili cijelu epizodu.'
          : 'You are the Storia Script Doctor — you polish individual spans, multi-selected blocks, or the entire episode.';
      case 'bilingual_adapter':
        return isHr
          ? 'Ti si Dvojezični i Dubrovački Adapter Studija Storia — prevodiš i prilagođavaš jedan blok, više blokova ili cijelu epizodu uz gramatički rod.'
          : 'You are the Storia Bilingual & Dialect Adapter — you adapt single blocks, multi-selections, or full episodes with grammatical gender concord.';
      case 'persona_research':
        return isHr
          ? 'Ti si Istraživač Likova i Svijeta Studija Storia — spajaš provjerene činjenice s psihologijom likova.'
          : 'You are the Storia Persona & World Researcher — combining verified facts with character psychology.';
      case 'cast_dsp_architect':
        return isHr
          ? 'Ti si Arhitekt Glumačke Postave i Zvuka (Cast & DSP Architect) — dizajniraš glasove, persone i modularne DSP lance.'
          : 'You are the Storia Cast & DSP Architect — designing voices, personas, and modular Web Audio DSP chains.';
    }
  })();

  const activeSkillFragments = ctx.conversation.activeSkillIds
    .map((id) => getSkillById(id)?.buildPromptFragment(ctx))
    .filter(Boolean)
    .join('\n');

  const dubrovnikRules =
    ctx.language === 'hr' && ctx.dialect === 'dubrovnik'
      ? buildDubrovnikAgentInstructions(ctx.dubrovnikRegister)
      : '';

  return [
    compartmentPersona,
    `Respond in ${isHr ? 'Croatian (Hrvatski)' : 'English'} unless asked otherwise.`,
    buildSkillCatalogPrompt(ctx.language),
    activeSkillFragments ? `ACTIVE THREAD SKILLS:\n${activeSkillFragments}` : '',
    ctx.formattedContextPrompt,
    dubrovnikRules,
    `AVAILABLE STUDIO TOOLS (emit in "toolActions" when executing direct edits):`,
    `- "replace_selected_text": { "id": "t1", "tool": "replace_selected_text", "targetBlockId": "...", "summary": "...", "payload": { "selectedText": "...", "replacementText": "...", "directorNotes": "optional" } }`,
    `- "update_block": { "id": "t1", "tool": "update_block", "targetBlockId": "...", "summary": "...", "payload": { "text": "...", "directorNotes": "...", "speakerId": "...", "type": "..." } }`,
    `- "batch_update_blocks": { "id": "t1", "tool": "batch_update_blocks", "summary": "...", "payload": { "updates": [{ "blockId": "...", "text": "...", "directorNotes": "..." }] } }`,
    `- "insert_blocks": { "id": "t1", "tool": "insert_blocks", "targetBlockId": "...", "summary": "...", "payload": { "position": "after"|"before", "blocks": [{ "type": "...", "speakerName": "...", "text": "...", "directorNotes": "..." }] } }`,
    `- "split_block": { "id": "t1", "tool": "split_block", "targetBlockId": "...", "summary": "...", "payload": { "blocks": [...] } }`,
    `- "delete_block" | "batch_delete_blocks" | "move_block" | "create_speaker" | "update_speaker" | "update_speaker_dsp" | "update_episode_metadata" | "invoke_skill"`,
    `Return ONLY valid JSON:`,
    `{`,
    `  "reply": "Clear conversational studio response.",`,
    `  "invokedSkills": ["script_doctor"],`,
    `  "toolActions": [],`,
    `  "executionPlan": { "goal": "optional multi-step goal", "rationale": "...", "steps": [{ "id": "step_1", "title": "...", "skillId": "script_doctor", "instruction": "...", "targetBlockIds": [] }] },`,
    `  "suggestedFollowUps": ["Short follow-up 1", "Short follow-up 2"]`,
    `}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Executes a single step of a Studio Director Execution Plan using its registered skill
 * (with live Gemini API pass-through when apiKey is configured).
 */
export async function executeDirectorPlanStep(options: {
  step: DirectorPlanStep;
  project: Project;
  conversation: AgentConversation;
  selectedBlockId?: string | null;
  selectedTextRange?: ScriptTextSelection | null;
  apiKey?: string | null;
  modelId?: GeminiTextModelId;
  enableSearchGrounding?: boolean;
  fetchImpl?: typeof fetch;
  abortSignal?: AbortSignal;
}): Promise<SkillExecutionResult> {
  const {
    step,
    project,
    conversation,
    selectedBlockId,
    selectedTextRange,
    apiKey,
    modelId = project.aiSettings.textModel,
    enableSearchGrounding = project.aiSettings.enableSearchGrounding,
    fetchImpl,
    abortSignal,
  } = options;
  const skill = getSkillById(step.skillId);
  if (!skill) {
    return {
      reply: `Skill "${step.skillId}" is not registered.`,
      invokedSkills: [],
      toolActions: [],
      operationCards: [],
      suggestedFollowUps: [],
      executionSource: 'local_fallback',
    };
  }
  const ctx = buildAgentContextEnvelope({
    project,
    compartmentId: skill.compartment,
    conversation,
    selectedBlockId: step.targetBlockIds?.[0] ?? selectedBlockId ?? null,
    selectedBlockIds: step.targetBlockIds ?? [],
    selectedTextRange,
  });
  return skill.runLocalFallback(ctx, step.instruction, {
    apiKey,
    modelId,
    enableSearchGrounding,
    temperature: project.aiSettings.temperature,
    fetchImpl,
    abortSignal,
  });
}

/**
 * Main unified entry point for all chat turns across Studio Director and all specialized compartments.
 */
export async function runUnifiedAgentTurn(
  options: UnifiedAgentTurnOptions
): Promise<SkillExecutionResult> {
  const {
    userMessage,
    compartmentId,
    project,
    conversation,
    selectedBlockId = null,
    selectedBlockIds = [],
    selectedTextRange = null,
    apiKey,
    modelId = project.aiSettings.textModel,
    fetchImpl = typeof fetch !== 'undefined' ? fetch : undefined,
    abortSignal,
  } = options;

  const ctx = buildAgentContextEnvelope({
    project,
    compartmentId,
    conversation,
    selectedBlockId,
    selectedBlockIds,
    selectedTextRange,
    promptText: userMessage,
  });

  const runtimeOpts: SkillRuntimeOptions = {
    apiKey,
    modelId,
    enableSearchGrounding: project.aiSettings.enableSearchGrounding,
    temperature: project.aiSettings.temperature,
    fetchImpl,
    abortSignal,
  };

  // 1. Explicit slash-command skill dispatch (with live Gemini API pass-through!)
  const slash = resolveSlashCommand(userMessage);
  if (slash) {
    return slash.skill.runLocalFallback(ctx, slash.rest || userMessage, runtimeOpts);
  }

  let fallbackReason: string | undefined;

  // 2. If API key is configured, call centralized resilient Gemini client with native multi-turn contents[]
  if (apiKey && apiKey.trim().length >= 10 && fetchImpl) {
    const systemPrompt = buildUnifiedSystemPrompt(ctx);

    // Build native multi-turn contents[] from prior conversation history (last 8 messages)
    const priorMessages = conversation.messages.slice(-9, -1);
    const contents: Array<Record<string, unknown>> = priorMessages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }],
      }));

    const currentParts: Array<Record<string, unknown>> = [
      { text: userMessage },
    ];

    for (const att of ctx.attachments) {
      if (att.dataUrl && att.dataUrl.includes(',')) {
        const base64Data = att.dataUrl.split(',')[1];
        currentParts.push({
          inlineData: {
            mimeType: att.mimeType,
            data: base64Data,
          },
        });
      }
    }

    contents.push({ role: 'user', parts: currentParts });

    const useGrounding = Boolean(project.aiSettings.enableSearchGrounding);
    const apiRes = await callGeminiGenerateContent({
      modelId,
      apiKey,
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature:
          typeof project.aiSettings.temperature === 'number'
            ? project.aiSettings.temperature
            : 0.65,
        responseMimeType: 'application/json',
      },
      tools: useGrounding ? [{ google_search: {} }] : undefined,
      fetchImpl,
      abortSignal,
    });

    if (apiRes.ok && apiRes.rawText) {
      const parsed = extractJsonFromGeminiText<{
        reply?: string;
        invokedSkills?: AgentSkillId[];
        toolActions?: AgentToolAction[];
        executionPlan?: {
          goal?: string;
          rationale?: string;
          steps?: Array<{
            id?: string;
            title?: string;
            skillId?: AgentSkillId;
            instruction?: string;
            targetBlockIds?: string[];
          }>;
        };
        suggestedFollowUps?: string[];
      }>(apiRes.rawText);

      if (parsed && typeof parsed.reply === 'string' && parsed.reply.trim()) {
        const toolActions = Array.isArray(parsed.toolActions)
          ? parsed.toolActions.map((a, idx) => ({
              ...a,
              id: a.id || `tool_api_${Date.now()}_${idx}`,
              summary: a.summary || `Applied ${a.tool}`,
              payload: a.payload ?? {},
            }))
          : [];

        const operationCards: AgentOperationCard[] = [];
        if (
          parsed.executionPlan &&
          Array.isArray(parsed.executionPlan.steps) &&
          parsed.executionPlan.steps.length > 0
        ) {
          const hydratedSteps: DirectorPlanStep[] = parsed.executionPlan.steps.map(
            (s, idx) => ({
              id: s.id || `step_${idx + 1}`,
              title: s.title || `Step ${idx + 1}`,
              skillId: getSkillById(s.skillId as AgentSkillId)
                ? (s.skillId as AgentSkillId)
                : 'script_doctor',
              instruction: s.instruction || userMessage,
              targetBlockIds: Array.isArray(s.targetBlockIds)
                ? s.targetBlockIds
                : undefined,
              status: 'pending',
            })
          );
          operationCards.push({
            id: `card_plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind: 'execution_plan',
            skillId: hydratedSteps[0].skillId,
            title:
              ctx.language === 'hr'
                ? 'Plan izvršavanja Redatelja'
                : 'Studio Director Execution Plan',
            status: 'proposed',
            data: {
              plan: {
                goal: parsed.executionPlan.goal || userMessage,
                rationale: parsed.executionPlan.rationale || parsed.reply.trim(),
                steps: hydratedSteps,
              },
            },
          });
        }

        return {
          reply: parsed.reply.trim(),
          invokedSkills: Array.isArray(parsed.invokedSkills)
            ? parsed.invokedSkills
            : conversation.activeSkillIds.slice(0, 1),
          toolActions,
          operationCards,
          sources: apiRes.sources,
          executionSource: 'gemini_live',
          modelUsed: modelId,
          tokenUsage: apiRes.usage,
          suggestedFollowUps: Array.isArray(parsed.suggestedFollowUps)
            ? parsed.suggestedFollowUps.slice(0, 4)
            : [],
        };
      }

      // Valid text response even if model returned plain prose (e.g. grounded reply)
      return {
        reply: apiRes.rawText,
        invokedSkills: conversation.activeSkillIds.slice(0, 1),
        toolActions: [],
        operationCards: [],
        sources: apiRes.sources,
        executionSource: 'gemini_live',
        modelUsed: modelId,
        tokenUsage: apiRes.usage,
        suggestedFollowUps: [],
      };
    }

    fallbackReason =
      apiRes.errorMessage || `Gemini API failed (${apiRes.errorCode ?? apiRes.status})`;
  } else {
    fallbackReason = 'No Gemini API key configured';
  }

  const withFallbackMeta = (res: SkillExecutionResult): SkillExecutionResult => ({
    ...res,
    executionSource: 'local_fallback',
    fallbackReason: res.fallbackReason ?? fallbackReason,
  });

  // 3. Offline / Local Unified Runtime
  // A. Studio Director multi-step planner
  if (compartmentId === 'studio_director' && isMultiStepOrPlanRequest(userMessage)) {
    const plan = buildLocalDirectorPlan(ctx, userMessage);
    const planCard: AgentOperationCard = {
      id: `card_plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'execution_plan',
      skillId: plan.steps[0]?.skillId ?? 'script_doctor',
      title: ctx.language === 'hr' ? 'Plan izvršavanja Redatelja' : 'Studio Director Execution Plan',
      status: 'proposed',
      data: { plan },
    };
    return withFallbackMeta({
      reply: plan.rationale,
      invokedSkills: Array.from(new Set(plan.steps.map((s) => s.skillId))),
      toolActions: [],
      operationCards: [planCard],
      suggestedFollowUps:
        ctx.language === 'hr'
          ? ['Pokreni sve korake plana', '/doctor Ispoliraj označene blokove']
          : ['Run all plan steps', '/doctor Polish selected blocks'],
    });
  }

  // B. Check if multi-block / whole-episode batch operation is requested in Doctor or Bilingual Adapter
  if (
    (compartmentId === 'dialogue_doctor' ||
      (compartmentId === 'studio_director' && /\b(polish|tighten|doctor|skrati|ispoliraj)\b/i.test(userMessage))) &&
    (ctx.selectedBlocks.length > 1 || ctx.includeFullEpisode)
  ) {
    const doctorSkill = getSkillById('script_doctor')!;
    return withFallbackMeta(await doctorSkill.runLocalFallback(ctx, userMessage));
  }

  if (
    (compartmentId === 'bilingual_adapter' ||
      (compartmentId === 'studio_director' && /\b(translate|prevedi|adapt|dubrovnik|dubrovačk)\b/i.test(userMessage))) &&
    (ctx.selectedBlocks.length > 1 || ctx.includeFullEpisode)
  ) {
    const skillId: AgentSkillId = /dubrovnik|dubrovačk|raguz/i.test(userMessage)
      ? 'dubrovnik_dialect'
      : 'bilingual_adapter';
    return withFallbackMeta(await getSkillById(skillId)!.runLocalFallback(ctx, userMessage));
  }

  // C. Cast & DSP Architect direct skill dispatch
  if (compartmentId === 'cast_dsp_architect') {
    const isCast = /\b(cast|bible|uloge|likov|extract|izvuci)\b/i.test(userMessage) || ctx.attachments.length > 0;
    const isEp = /\b(episode|epizod|blueprint|nacrt)\b/i.test(userMessage);
    const skillId: AgentSkillId = isEp
      ? 'episode_blueprint'
      : isCast
        ? 'cast_extractor'
        : 'speaker_dsp_designer';
    return withFallbackMeta(await getSkillById(skillId)!.runLocalFallback(ctx, userMessage));
  }

  // D. Explicit rich card generation triggers in specialized compartments
  const lower = userMessage.toLowerCase();
  if (
    compartmentId === 'cowriter' &&
    (/\b(3|three|tri|beats|nastav|generate|generiraj|story|prič|podcast|transcript|transkript)\b/i.test(lower) ||
      ctx.attachments.length > 0)
  ) {
    const wf = ctx.conversation.coWriterWorkflowMode ?? 'scene_beats';
    const skillId: AgentSkillId =
      wf === 'podcast_episode'
        ? 'podcast_architect'
        : wf === 'complete_story'
          ? 'complete_story'
          : 'scene_cowriter';
    return withFallbackMeta(await getSkillById(skillId)!.runLocalFallback(ctx, userMessage));
  }

  if (
    compartmentId === 'persona_research' &&
    /\b(research|istraži|fact|činjenic|povijes|kakv|što|who|what|when|why|\?)\b/i.test(lower)
  ) {
    return withFallbackMeta(await getSkillById('persona_research')!.runLocalFallback(ctx, userMessage));
  }

  if (
    compartmentId === 'dialogue_doctor' &&
    /\b(options|varijant|predloži|3|three|tri|doctor|doktor)\b/i.test(lower)
  ) {
    return withFallbackMeta(await getSkillById('script_doctor')!.runLocalFallback(ctx, userMessage));
  }

  // E. Direct conversational tool execution (single-block edits, splits, SFX, speaker tuning)
  const localTurn = buildLocalRoleMasterChatTurn({
    userMessage,
    role: compartmentToLegacyMode(compartmentId),
    project,
    blocks: project.blocks,
    speakers: project.speakers,
    selectedBlockId: ctx.activeBlock?.id ?? selectedBlockId,
    selectedTextRange: ctx.selectedTextRange,
    activeSpeakerId: ctx.focusedSpeakers[0]?.id,
    language: ctx.language,
    dialect: ctx.dialect,
    dubrovnikRegister: ctx.dubrovnikRegister,
    attachments: ctx.attachments,
  });

  return withFallbackMeta({
    reply: localTurn.reply,
    invokedSkills: conversation.activeSkillIds.slice(0, 1),
    toolActions: localTurn.toolActions,
    operationCards: [],
    suggestedFollowUps: localTurn.suggestedFollowUps,
  });
}
