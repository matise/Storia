import {
  AgentCompartmentId,
  AgentContextEnvelope,
  AgentConversation,
  AgentOperationCard,
  AgentPipelineProgress,
  AgentRunBlackboard,
  AgentSkillId,
  compartmentToLegacyMode,
  DirectorPlanStep,
  ExecutionPlanCardData,
  SkillExecutionResult,
  SkillRuntimeOptions,
} from '../../types/agent';
import {
  AgentToolAction,
  GeminiTextModelId,
  Project,
  ScriptTextSelection,
} from '../../types/storia';
import {
  callGeminiGenerateContent,
  extractJsonFromGeminiText,
} from '../geminiClient';
import { buildAgentContextEnvelope } from './agentContextBuilder';
import {
  buildSkillCatalogPrompt,
  executeSkillById,
  getSkillById,
  resolveSlashCommand,
} from './skills/skillRegistry';
import { buildLocalRoleMasterChatTurn } from './studioChatAgent';
import { buildUnifiedCraftKernel } from './languageCraftEngine';
import {
  createAgentRunBlackboard,
  formatBlackboardForPrompt,
  recordBlackboardPhase,
  refreshBlackboardNarrativeTree,
} from './agentBlackboard';
import { analyzeDocumentStructure } from './documentIntelligenceAgent';
import { mergeTokenUsage } from './contextChunker';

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
  blackboard?: AgentRunBlackboard;
  onProgress?: (progress: AgentPipelineProgress) => void;
}

function isMultiStepOrPlanRequest(message: string): boolean {
  const lower = message.toLowerCase();
  const hasExplicitPlan =
    /\b(plan|planiraj|strategij|workflow|korak po korak|step by step|audit|revizij|cijela epizoda|whole episode|full script|sve blokove)\b/i.test(
      lower
    );
  const intentCount = [
    /\b(polish|tighten|shorten|skrati|ispoliraj|ritam|cadence)\b/i.test(lower),
    /\b(dubrovnik|dubrovačk|translate|prevedi|adapt|prilagodi)\b/i.test(lower),
    /\b(sfx|sound|zvuk|rain|wind|bura|korac|door)\b/i.test(lower),
    /\b(beat|continue|nastavi|write|napiši|scenu|story|prič)\b/i.test(lower),
    /\b(research|istraži|fact|činjenic|povijes)\b/i.test(lower),
    /\b(dsp|voice|reverb|eq|glas|cast|uloge)\b/i.test(lower),
    /\b(import|transkript|transcript|dokument|document|izvuci scenarij)\b/i.test(lower),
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

  if (
    ctx.attachments.length > 0 &&
    /\b(import|transkript|transcript|extract|izvuci|dokument|document|script|scenarij)\b/i.test(
      lower
    )
  ) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: isHr
        ? 'Dvofazna analiza dokumenta i ekstrakcija scenarija'
        : 'Two-pass document analysis & script extraction',
      skillId: 'document_ingestor',
      instruction,
      status: 'pending',
    });
  }

  if (/\b(research|istraži|fact|činjenic|povijes)\b/i.test(lower)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: isHr
        ? 'Istraživanje činjenica kroz perspektivu lika'
        : 'Persona-grounded fact research',
      skillId: 'persona_research',
      instruction,
      targetBlockIds,
      status: 'pending',
    });
  }

  if (/\b(beat|continue|nastavi|write|napiši|scenu|story|prič)\b/i.test(lower)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: isHr
        ? 'Generiranje dramskog nastavka (Co-Writer)'
        : 'Draft narrative continuation (Co-Writer)',
      skillId: 'scene_cowriter',
      instruction,
      targetBlockIds,
      status: 'pending',
    });
  }

  if (
    /\b(polish|tighten|shorten|skrati|ispoliraj|ritam|cadence|audit|revizij)\b/i.test(lower)
  ) {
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
  } else if (
    /\b(translate|prevedi|adapt|prilagodi|english|englesk|croatian|hrvatsk)\b/i.test(lower)
  ) {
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
      title: isHr
        ? 'Umetanje atmosferskog zvučnog efekta (SFX)'
        : 'Insert atmospheric sound effect (SFX)',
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

  if (/\b(continuity|kontinuitet|provjeri priču|story health|audit|revizij)\b/i.test(lower)) {
    steps.push({
      id: `step_${steps.length + 1}`,
      title: isHr
        ? 'Završna revizija stabla priče i kontinuiteta'
        : 'Final Story Tree & continuity audit',
      skillId: 'story_auditor',
      instruction,
      targetBlockIds,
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
      ? `Studio Redatelj je razložio tvoj zahtjev na ${steps.length} koordinirana koraka nad ${targetBlockIds.length} blokova koristeći registrirane vještine i dijeljeni kontekst.`
      : `Studio Director broke your goal into ${steps.length} coordinated skill steps across ${targetBlockIds.length} block(s) with shared blackboard context.`,
    steps,
  };
}

export function buildUnifiedSystemPrompt(
  ctx: AgentContextEnvelope,
  blackboard?: AgentRunBlackboard
): string {
  const isHr = ctx.language === 'hr';
  const compartmentPersona = (() => {
    switch (ctx.compartmentId) {
      case 'studio_director':
        return isHr
          ? 'Ti si Glavni Redatelj i Sustavni Planer Studija Storia (Studio Director). Razumiješ cijelo stablo priče, glasovni DNK svakog lika, DSP lance, priložene dokumente i sve registrirane vještine. Prvo intuitivno uzemljiš kontekst, a za složene višefazne ciljeve kreiraš koordinirani plan vještina.'
          : 'You are the Master Studio Director & System-Level Planner for Storia. You understand the entire Storytelling Tree, every character’s Voice DNA, DSP stacks, attached documents, and all registered skills. You ground context before acting and coordinate multi-step skill pipelines.';
      case 'cowriter':
        return isHr
          ? 'Ti si Ko-Scenarist Studija Storia duboko uronjen u stablo priče, emocije, podtekst i glasove likova.'
          : 'You are the Storia Co-Writer deeply grounded in the Storytelling Tree, emotional baton-passing, subtext, and character Voice DNA.';
      case 'dialogue_doctor':
        return isHr
          ? 'Ti si Dijaloški Doktor Studija Storia — kirurški poliraš izričaj, dah, pauze i glumačke upute čuvajući glas svakog lika.'
          : 'You are the Storia Script Doctor — surgically polishing spoken cadence, breath pacing, pauseAfterMs, and directorNotes while preserving each character’s authentic voice.';
      case 'bilingual_adapter':
        return isHr
          ? 'Ti si Dvojezični i Dubrovački Adapter Studija Storia — prevodiš i prilagođavaš s potpunom jezičnom rezonancom, slaganjem gramatičkog roda i autentičnim raguzejskim idiomom.'
          : 'You are the Storia Bilingual & Dialect Adapter — adapting with deep working-language resonance, strict Croatian gender concord, and authentic Dubrovnik Ragusan vernacular.';
      case 'persona_research':
        return isHr
          ? 'Ti si Istraživač Likova i Svijeta Studija Storia — spajaš provjerene činjenice s psihologijom likova i stablom priče.'
          : 'You are the Storia Persona & World Researcher — fusing verified facts with character psychology and Story Tree hooks.';
      case 'cast_dsp_architect':
        return isHr
          ? 'Ti si Arhitekt Glumačke Postave i Zvuka (Cast & DSP Architect) — dizajniraš glasove, persone i kohezivne modularne DSP lance bez preklapanja.'
          : 'You are the Storia Cast & DSP Architect — designing voices, personas, and clash-free ensemble Web Audio DSP chains.';
    }
  })();

  const activeSkillFragments = ctx.conversation.activeSkillIds
    .map((id) => getSkillById(id)?.buildPromptFragment(ctx))
    .filter(Boolean)
    .join('\n');

  const craftKernel = buildUnifiedCraftKernel({
    language: ctx.language,
    dialect: ctx.dialect,
    dubrovnikRegister: ctx.dubrovnikRegister,
    narrativeTree: ctx.narrativeTree ?? blackboard?.narrativeTree,
    speakers: ctx.project.speakers,
    focusedSpeakerIds: ctx.focusedSpeakers.map((s) => s.id),
    includeVoiceDna: true,
  });

  const blackboardSummary = formatBlackboardForPrompt(blackboard);

  return [
    compartmentPersona,
    `Respond in ${isHr ? 'Croatian (Hrvatski)' : 'English'} unless asked otherwise.`,
    craftKernel,
    buildSkillCatalogPrompt(ctx.language),
    activeSkillFragments ? `ACTIVE THREAD SKILLS:\n${activeSkillFragments}` : '',
    blackboardSummary,
    ctx.formattedContextPrompt,
    `AVAILABLE STUDIO TOOLS (emit in "toolActions" when executing direct edits; all edits apply atomically with 1-click Undo):`,
    `- "replace_selected_text": { "id": "t1", "tool": "replace_selected_text", "targetBlockId": "...", "summary": "...", "payload": { "selectedText": "...", "replacementText": "...", "directorNotes": "optional" } }`,
    `- "update_block": { "id": "t1", "tool": "update_block", "targetBlockId": "...", "summary": "...", "payload": { "text": "...", "directorNotes": "...", "speakerId": "...", "type": "...", "pauseAfterMs": 400 } }`,
    `- "batch_update_blocks": { "id": "t1", "tool": "batch_update_blocks", "summary": "...", "payload": { "updates": [{ "blockId": "...", "text": "...", "directorNotes": "...", "pauseAfterMs": 400 }] } }`,
    `- "insert_blocks": { "id": "t1", "tool": "insert_blocks", "targetBlockId": "...", "summary": "...", "payload": { "position": "after"|"before", "blocks": [{ "type": "...", "speakerName": "...", "text": "...", "directorNotes": "...", "pauseAfterMs": 400 }] } }`,
    `- "split_block": { "id": "t1", "tool": "split_block", "targetBlockId": "...", "summary": "...", "payload": { "blocks": [...] } }`,
    `- "merge_blocks": { "id": "t1", "tool": "merge_blocks", "summary": "...", "payload": { "blockIds": ["..."], "text": "optional merged text" } }`,
    `- "reorder_blocks": { "id": "t1", "tool": "reorder_blocks", "summary": "...", "payload": { "blockIds": ["..."] } }`,
    `- "assign_speaker_to_blocks": { "id": "t1", "tool": "assign_speaker_to_blocks", "summary": "...", "payload": { "speakerName": "...", "blockIds": ["..."] } }`,
    `- "update_sfx_block": { "id": "t1", "tool": "update_sfx_block", "targetBlockId": "...", "summary": "...", "payload": { "text": "...", "sfxCategory": "...", "sfxPrompt": "...", "sfxDurationSec": 3.5, "sfxIntensity": 0.7 } }`,
    `- "apply_scene_pacing": { "id": "t1", "tool": "apply_scene_pacing", "summary": "...", "payload": { "updates": [{ "blockId": "...", "pauseAfterMs": 220, "directorNotes": "..." }] } }`,
    `- "reconcile_cast" | "delete_block" | "batch_delete_blocks" | "move_block" | "create_speaker" | "update_speaker" | "update_speaker_dsp" | "update_episode_metadata" | "invoke_skill"`,
    `- NOTE ON "invoke_skill": To delegate directly to a specialized skill (e.g. document_ingestor, story_auditor, script_doctor, dubrovnik_dialect, sfx_director), emit { "tool": "invoke_skill", "payload": { "skillId": "...", "instruction": "...", "executeNow": true } }.`,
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
 * while sharing the AgentRunBlackboard so findings, document maps, research, and glossary flow across steps.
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
  blackboard?: AgentRunBlackboard;
  onProgress?: (progress: AgentPipelineProgress) => void;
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
    blackboard = createAgentRunBlackboard(project),
    onProgress,
  } = options;

  refreshBlackboardNarrativeTree(blackboard, project);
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
    promptText: step.instruction,
  });

  const result = await executeSkillById(step.skillId, ctx, step.instruction, {
    apiKey,
    modelId,
    enableSearchGrounding,
    temperature: project.aiSettings.temperature,
    fetchImpl,
    abortSignal,
    blackboard,
    onProgress,
  });

  return {
    ...result,
    pipelineTrace: result.pipelineTrace ?? { ...blackboard.trace },
  };
}

/**
 * Main unified cognitive entry point for all chat turns across Studio Director and all specialized compartments.
 * Phases: Prepare -> Ground (Story Tree + Callbacks + Doc Recon) -> Smart Split-and-Fuse / Live Orchestration -> Verify.
 */
export async function runUnifiedAgentTurn(
  options: UnifiedAgentTurnOptions
): Promise<SkillExecutionResult> {
  const startedAt = Date.now();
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
    blackboard = createAgentRunBlackboard(project),
    onProgress,
  } = options;

  const isHr = project.defaultLanguage === 'hr';

  recordBlackboardPhase(blackboard, 'preparing');
  onProgress?.({
    phase: 'preparing',
    label: isHr ? 'Priprema konteksta i stabla priče' : 'Preparing context & Story Tree',
  });

  const ctx = buildAgentContextEnvelope({
    project,
    compartmentId,
    conversation,
    selectedBlockId,
    selectedBlockIds,
    selectedTextRange,
    promptText: userMessage,
  });

  if (ctx.groundedCallbacks && ctx.groundedCallbacks.length > 0) {
    blackboard.trace.groundedCallbackBlockOrders = ctx.groundedCallbacks.map(
      (b) => b.order + 1
    );
  }

  const runtimeOpts: SkillRuntimeOptions = {
    apiKey,
    modelId,
    enableSearchGrounding: project.aiSettings.enableSearchGrounding,
    temperature: project.aiSettings.temperature,
    fetchImpl,
    abortSignal,
    blackboard,
    onProgress,
  };

  const finalizeTrace = (res: SkillExecutionResult): SkillExecutionResult => ({
    ...res,
    pipelineTrace: res.pipelineTrace ?? {
      ...blackboard.trace,
      phasesExecuted: Array.from(
        new Set([...blackboard.trace.phasesExecuted, 'completed' as const])
      ),
      durationMs: Date.now() - startedAt,
    },
  });

  // 1. Explicit slash-command skill dispatch (unified live + Split-and-Fuse + verified fallback)
  const slash = resolveSlashCommand(userMessage);
  if (slash) {
    const res = await executeSkillById(
      slash.skill.id,
      ctx,
      slash.rest || userMessage,
      runtimeOpts
    );
    return finalizeTrace(res);
  }

  const lower = userMessage.toLowerCase();

  // 2. Smart Auto-Routing for Split-and-Fuse Multi-Block Operations & Document Ingestion
  // Ensures large multi-block selections (> 1 block in Doctor/Adapter or > 8 blocks anywhere)
  // ALWAYS go through the scene-aligned Split-and-Fuse pipeline rather than overflowing a single chat turn!
  const effectiveBlockCount = ctx.includeFullEpisode
    ? ctx.project.blocks.length
    : ctx.selectedBlocks.length;

  if (
    effectiveBlockCount > 1 &&
    (compartmentId === 'dialogue_doctor' ||
      (effectiveBlockCount > 8 &&
        /\b(polish|tighten|shorten|doctor|skrati|ispoliraj|ritam|cadence)\b/i.test(lower)))
  ) {
    const res = await executeSkillById('script_doctor', ctx, userMessage, runtimeOpts);
    return finalizeTrace(res);
  }

  if (
    effectiveBlockCount > 1 &&
    (compartmentId === 'bilingual_adapter' ||
      (effectiveBlockCount > 8 &&
        /\b(translate|prevedi|adapt|prilagodi|dubrovnik|dubrovačk|raguz)\b/i.test(lower)))
  ) {
    const skillId: AgentSkillId = /dubrovnik|dubrovačk|raguz/i.test(lower)
      ? 'dubrovnik_dialect'
      : 'bilingual_adapter';
    const res = await executeSkillById(skillId, ctx, userMessage, runtimeOpts);
    return finalizeTrace(res);
  }

  // If user attached a document and explicitly asks to import/parse/extract script from it
  if (
    ctx.attachments.length > 0 &&
    /\b(import|parse|extract\s+script|transkript|transcript|izvuci\s+(?:scenarij|dijalog|epizod)|pretvori\s+(?:dokument|u\s+scenarij))\b/i.test(
      lower
    )
  ) {
    const res = await executeSkillById('document_ingestor', ctx, userMessage, runtimeOpts);
    return finalizeTrace(res);
  }

  // Phase 2 Grounding: if a text attachment is present, run fast Pass-1 Document Reconnaissance
  // onto the blackboard so the agent intuitively knows who speaks and how the doc is structured!
  if (ctx.attachments.length > 0) {
    const textAtt = ctx.attachments.find(
      (a) => a.textContent && a.textContent.trim().length >= 80
    );
    if (textAtt) {
      await analyzeDocumentStructure({
        attachment: textAtt,
        existingSpeakers: project.speakers,
        languageHint: ctx.language,
        dialectHint: ctx.dialect,
        dubrovnikRegister: ctx.dubrovnikRegister,
        apiKey,
        modelId,
        fetchImpl,
        abortSignal,
        blackboard,
        onProgress,
      });
    }
  }

  let fallbackReason: string | undefined;

  // 3. Live Gemini Unified Turn with Native Multi-Turn History + Story Tree + Blackboard
  if (apiKey && apiKey.trim().length >= 10 && fetchImpl) {
    recordBlackboardPhase(blackboard, 'executing');
    onProgress?.({
      phase: 'executing',
      label: isHr
        ? 'Studio Agent • Razmišljanje i izvršavanje'
        : 'Studio Agent • Reasoning & executing',
      detail: `${modelId}`,
    });

    const systemPrompt = buildUnifiedSystemPrompt(ctx, blackboard);

    const priorMessages = conversation.messages.slice(-9, -1);
    const contents: Array<Record<string, unknown>> = priorMessages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        parts: [{ text: m.content }],
      }));

    const currentParts: Array<Record<string, unknown>> = [{ text: userMessage }];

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
        const rawToolActions = Array.isArray(parsed.toolActions)
          ? parsed.toolActions.map((a, idx) => ({
              ...a,
              id: a.id || `tool_api_${Date.now()}_${idx}`,
              summary: a.summary || `Applied ${a.tool}`,
              payload: a.payload ?? {},
            }))
          : [];

        const operationCards: AgentOperationCard[] = [];
        const finalToolActions: AgentToolAction[] = [];
        const invokedSkillsSet = new Set<AgentSkillId>(
          Array.isArray(parsed.invokedSkills)
            ? parsed.invokedSkills
            : conversation.activeSkillIds.slice(0, 1)
        );
        let combinedUsage = apiRes.usage;
        const combinedSources = [...apiRes.sources];

        // Real in-pipeline skill delegation when Director/Agent emits `invoke_skill` with `executeNow: true`
        for (const act of rawToolActions) {
          if (
            act.tool === 'invoke_skill' &&
            act.payload?.executeNow === true &&
            typeof act.payload?.skillId === 'string' &&
            getSkillById(act.payload.skillId as AgentSkillId)
          ) {
            const subSkillId = act.payload.skillId as AgentSkillId;
            const subInstruction =
              typeof act.payload.instruction === 'string' && act.payload.instruction.trim()
                ? act.payload.instruction.trim()
                : userMessage;
            const subRes = await executeSkillById(
              subSkillId,
              ctx,
              subInstruction,
              runtimeOpts
            );
            invokedSkillsSet.add(subSkillId);
            operationCards.push(...subRes.operationCards);
            finalToolActions.push(...subRes.toolActions);
            if (subRes.sources) combinedSources.push(...subRes.sources);
            combinedUsage = mergeTokenUsage(combinedUsage, subRes.tokenUsage);
          } else {
            finalToolActions.push(act);
          }
        }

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

        return finalizeTrace({
          reply: parsed.reply.trim(),
          invokedSkills: Array.from(invokedSkillsSet),
          toolActions: finalToolActions,
          operationCards,
          sources: combinedSources,
          executionSource: 'gemini_live',
          modelUsed: modelId,
          tokenUsage: combinedUsage,
          suggestedFollowUps: Array.isArray(parsed.suggestedFollowUps)
            ? parsed.suggestedFollowUps.slice(0, 4)
            : [],
        });
      }

      return finalizeTrace({
        reply: apiRes.rawText,
        invokedSkills: conversation.activeSkillIds.slice(0, 1),
        toolActions: [],
        operationCards: [],
        sources: apiRes.sources,
        executionSource: 'gemini_live',
        modelUsed: modelId,
        tokenUsage: apiRes.usage,
        suggestedFollowUps: [],
      });
    }

    fallbackReason =
      apiRes.errorMessage || `Gemini API failed (${apiRes.errorCode ?? apiRes.status})`;
  } else {
    fallbackReason = 'No Gemini API key configured';
  }

  const withFallbackMeta = (res: SkillExecutionResult): SkillExecutionResult =>
    finalizeTrace({
      ...res,
      executionSource: 'local_fallback',
      fallbackReason: res.fallbackReason ?? fallbackReason,
    });

  // 4. Offline / Local Unified Runtime
  // A. Studio Director multi-step planner
  if (compartmentId === 'studio_director' && isMultiStepOrPlanRequest(userMessage)) {
    const plan = buildLocalDirectorPlan(ctx, userMessage);
    const planCard: AgentOperationCard = {
      id: `card_plan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'execution_plan',
      skillId: plan.steps[0]?.skillId ?? 'script_doctor',
      title:
        ctx.language === 'hr'
          ? 'Plan izvršavanja Redatelja'
          : 'Studio Director Execution Plan',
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
          ? ['Pokreni sve korake plana', '/audit Provjeri stablo priče']
          : ['Run all plan steps', '/audit Audit Story Tree'],
    });
  }

  // B. Cast & DSP Architect direct skill dispatch
  if (compartmentId === 'cast_dsp_architect') {
    const isCast =
      /\b(cast|bible|uloge|likov|extract|izvuci)\b/i.test(userMessage) ||
      ctx.attachments.length > 0;
    const isEp = /\b(episode|epizod|blueprint|nacrt)\b/i.test(userMessage);
    const skillId: AgentSkillId = isEp
      ? 'episode_blueprint'
      : isCast
        ? 'cast_extractor'
        : 'speaker_dsp_designer';
    return withFallbackMeta(await executeSkillById(skillId, ctx, userMessage));
  }

  // C. Explicit rich card generation triggers in specialized compartments
  if (
    compartmentId === 'cowriter' &&
    (/\b(3|three|tri|beats|nastav|generate|generiraj|story|prič|podcast|transcript|transkript)\b/i.test(
      lower
    ) ||
      ctx.attachments.length > 0)
  ) {
    const wf = ctx.conversation.coWriterWorkflowMode ?? 'scene_beats';
    const skillId: AgentSkillId =
      wf === 'podcast_episode'
        ? 'podcast_architect'
        : wf === 'complete_story'
          ? 'complete_story'
          : 'scene_cowriter';
    return withFallbackMeta(await executeSkillById(skillId, ctx, userMessage));
  }

  if (
    compartmentId === 'persona_research' &&
    /\b(research|istraži|fact|činjenic|povijes|kakv|što|who|what|when|why|\?)\b/i.test(
      lower
    )
  ) {
    return withFallbackMeta(await executeSkillById('persona_research', ctx, userMessage));
  }

  if (
    compartmentId === 'dialogue_doctor' &&
    /\b(audit|revizij|kontinuitet|continuity)\b/i.test(lower)
  ) {
    return withFallbackMeta(await executeSkillById('story_auditor', ctx, userMessage));
  }

  if (
    compartmentId === 'dialogue_doctor' &&
    /\b(options|varijant|predloži|3|three|tri|doctor|doktor)\b/i.test(lower)
  ) {
    return withFallbackMeta(await executeSkillById('script_doctor', ctx, userMessage));
  }

  // D. Direct conversational tool execution (single-block edits, splits, SFX, speaker tuning)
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
